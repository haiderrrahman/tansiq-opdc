const CACHE_NAME = 'opdc-pwa-cache-v28';
const DYNAMIC_CACHE = 'opdc-dynamic-v28';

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

  // لبقية الصفحات: Network First مع مهلة سريعة للرجوع للكاش إذا كان النت ضعيفاً
  event.respondWith(
    new Promise((resolve) => {
      let resolved = false;
      const timeoutTimer = setTimeout(() => {
        if (!resolved) {
          caches.match(event.request).then((cached) => {
            if (cached && !resolved) {
              resolved = true;
              resolve(cached);
            }
          });
        }
      }, 1500); // إذا تأخر الاتصال أكثر من 1.5 ثانية، يُعرض الكاش فوراً

      fetch(event.request)
        .then((networkResponse) => {
          clearTimeout(timeoutTimer);
          if (!resolved) {
            resolved = true;
            if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
              const responseToCache = networkResponse.clone();
              caches.open(DYNAMIC_CACHE).then((cache) => {
                if (event.request.method === 'GET' && !url.pathname.startsWith('/api')) {
                  cache.put(event.request, responseToCache).catch(() => {});
                }
              });
            }
            resolve(networkResponse);
          }
        })
        .catch(() => {
          clearTimeout(timeoutTimer);
          if (!resolved) {
            resolved = true;
            caches.match(event.request).then((cached) => {
              if (cached) resolve(cached);
              else resolve(new Response('Offline', { status: 503 }));
            });
          }
        });
    })
  );
});
