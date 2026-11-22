const CACHE_NAME = 'opdc-pwa-cache-v32';
const DYNAMIC_CACHE = 'opdc-dynamic-v32';

const ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/manifest.json',
  '/logo.svg',
  '/logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS).catch((err) => {
        console.warn('SW pre-caching partial fail (safe to ignore):', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter(key => key !== CACHE_NAME && key !== DYNAMIC_CACHE)
          .map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // التجربة المحلية (npm run dev): لا كاش إطلاقاً، لأن ملفات وضع التطوير بلا أرقام نسخ
  // وتقديمها من الكاش يخلط القديم بالجديد ويسبب خطأ (reading 'call')
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') {
    return;
  }
  
  // لا نعمل Cache لطلبات الـ API أو Firebase أو Firestore أو Google APIs
  if (
    url.pathname.startsWith('/api') || 
    url.hostname.includes('firestore') || 
    url.hostname.includes('firebase') || 
    url.hostname.includes('googleapis') ||
    url.hostname.includes('identitytoolkit')
  ) {
    return;
  }

  // تسريع فائق: حزم الـ JavaScript والـ CSS والخطوط والأيقونات تعتمد Cache-First الفوري
  const isStaticAsset = (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.css')
  );

  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          // ملفات /_next/static ذات أرقام نسخ ثابتة لا تتغير أبداً: تُقدَّم من الكاش فوراً بدون إعادة تنزيلها بالخلفية
          // (إعادة التنزيل كانت تستهلك الشبكة عند كل فتح وتبطئ تحميل البيانات)
          if (url.pathname.startsWith('/_next/static/')) return cachedResponse;
          // استجابة فورية من الكاش وتحديث صامت في الخلفية
          fetch(event.request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              caches.open(DYNAMIC_CACHE).then((cache) => {
                cache.put(event.request, networkResponse).catch(() => {});
              });
            }
          }).catch(() => {});
          return cachedResponse;
        }

        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(DYNAMIC_CACHE).then((cache) => {
              cache.put(event.request, clone).catch(() => {});
            });
          }
          return networkResponse;
        }).catch(() => caches.match(event.request));
      })
    );
    return;
  }

  // طلبات بيانات الصفحات الداخلية (RSC) لا تُخزَّن أبداً: تخزينها يخلط نسخة قديمة من النظام مع الجديدة
  if (url.searchParams.has('_rsc') || event.request.headers.get('RSC') === '1' || event.request.headers.get('Next-Router-Prefetch')) {
    return;
  }

  // الصفحات: من الشبكة دائماً، والنسخة المخزنة فقط عند انقطاع الإنترنت تماماً
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(DYNAMIC_CACHE).then((cache) => cache.put(event.request, responseToCache).catch(() => {}));
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || new Response('Offline', { status: 503 })))
  );
});
