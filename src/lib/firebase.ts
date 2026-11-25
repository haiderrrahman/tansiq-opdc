import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager, 
  memoryLocalCache 
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "logsty.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "logsty",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "logsty.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "316817883279",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:316817883279:web:598eed53666499edb670fa"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export async function clearFirestoreIndexedDbCache() {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const idb = window.indexedDB as any;
    if (typeof idb.databases === 'function') {
      const dbs = await idb.databases();
      await Promise.all(
        (dbs || [])
          .filter((d: any) => d?.name && String(d.name).includes('firestore'))
          .map((d: any) => new Promise<void>((resolve) => {
            try {
              const req = window.indexedDB.deleteDatabase(d.name);
              req.onsuccess = () => resolve();
              req.onerror = () => resolve();
              req.onblocked = () => resolve();
            } catch {
              resolve();
            }
          }))
      );
    }
  } catch {}
}

const initDB = () => {
  try {
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      experimentalAutoDetectLongPolling: true,
      // كاش دائم مشترك بين التبويبات: عند التحديث تُجلب التغييرات فقط بدل إعادة تنزيل كل الوثائق
      localCache: (() => {
        try { return persistentLocalCache({ tabManager: persistentMultipleTabManager() }); }
        catch { return memoryLocalCache(); }
      })()
    });
  } catch (error) {
    try {
      return getFirestore(app);
    } catch {
      return getFirestore(app);
    }
  }
};

export const db = initDB();

export const auth = getAuth(app);
export const storage = getStorage(app);
/**
 * إرفاق رمز الدخول تلقائياً بكل طلب لمسارات الخادم /api من نفس الموقع.
 * مسارات الخادم صارت ترفض أي طلب بلا رمز دخول صالح، فيُضاف الرمز هنا مرة واحدة لكل الاستدعاءات.
 */
function installApiAuthFetch() {
  if (typeof window === 'undefined') return;
  const w = window as any;
  if (w.__opdcApiAuthFetch) return;
  w.__opdcApiAuthFetch = true;
  const originalFetch = window.fetch.bind(window);

  const isApiUrl = (url: string) => {
    try {
      const u = new URL(url, window.location.href);
      return u.origin === window.location.origin && u.pathname.startsWith('/api/');
    } catch {
      return false;
    }
  };

  const currentToken = async (): Promise<string> => {
    try {
      if (!auth.currentUser) {
        await Promise.race([
          (auth as any).authStateReady ? (auth as any).authStateReady() : Promise.resolve(),
          new Promise((r) => setTimeout(r, 5000)),
        ]);
      }
      const u = auth.currentUser;
      if (!u || u.isAnonymous) return '';
      // مهلة لتجديد الرمز حتى لا يعلق الطلب على شبكة بطيئة
      return await Promise.race([u.getIdToken(), new Promise<string>((r) => setTimeout(() => r(''), 6000))]);
    } catch {
      return '';
    }
  };

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (!isApiUrl(url)) return originalFetch(input as any, init);
    // نقاط الفحص العامة لا تحتاج رمز دخول (تجديد الرمز البطيء كان يُفشل فحص الاتصال)
    if (/\/api\/(time|version)(\?|$)/.test(new URL(url, window.location.href).pathname + (url.includes('?') ? '?' : ''))) return originalFetch(input as any, init);

    const baseHeaders = new Headers(
      init?.headers || (typeof input !== 'string' && !(input instanceof URL) ? (input as Request).headers : undefined)
    );
    const existing = baseHeaders.get('Authorization') || '';
    if (!existing.startsWith('Bearer ') || existing.length < 20) {
      const token = await currentToken();
      if (token) baseHeaders.set('Authorization', `Bearer ${token}`);
    }
    let res = await originalFetch(input as any, { ...(init || {}), headers: baseHeaders });
    // رمز منتهي: نجدده مرة واحدة ونعيد المحاولة
    if (res.status === 401 && auth.currentUser && !auth.currentUser.isAnonymous && !(init?.body instanceof ReadableStream)) {
      try {
        const fresh = await auth.currentUser.getIdToken(true);
        baseHeaders.set('Authorization', `Bearer ${fresh}`);
        res = await originalFetch(input as any, { ...(init || {}), headers: baseHeaders });
      } catch { /* */ }
    }
    return res;
  };
}

installApiAuthFetch();
