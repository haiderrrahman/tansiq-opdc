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
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });
  } catch (error) {
    try {
      return initializeFirestore(app, {
        localCache: memoryLocalCache()
      });
    } catch {
      return getFirestore(app);
    }
  }
};

export const db = initDB();

export const auth = getAuth(app);
export const storage = getStorage(app);