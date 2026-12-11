import { getApps, initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import fs from 'fs';
import os from 'os';
import path from 'path';

function getPrivateKey() {
  const key = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  if (!key) return undefined;
  return key.replace(/\\n/g, '\n');
}

function resolveLocalAdcFile(): string | undefined {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    return process.env.GOOGLE_APPLICATION_CREDENTIALS;
  }
  try {
    const gcloudDir = path.join(os.homedir(), '.config', 'gcloud');
    const candidates = [
      path.join(gcloudDir, 'application_default_credentials.json'),
      path.join(gcloudDir, 'haiderr_rahman_gmail.com_application_default_credentials.json'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = c;
        return c;
      }
    }
  } catch (_) {}
  return undefined;
}

export function hasAdminCredentials(): boolean {
  if (process.env.FIREBASE_ADMIN_CLIENT_EMAIL && getPrivateKey()) return true;
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) return true;
  // على Firebase App Hosting / Cloud Run تتوفر صلاحيات Google Cloud الافتراضية (ADC) تلقائياً
  if (process.env.K_SERVICE) return true;
  return false;
}

export function getAdminApp() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'logsty';
    const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
    const privateKey = getPrivateKey();
    const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'logsty.firebasestorage.app';

    if (projectId && clientEmail && privateKey) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
        storageBucket,
      });
    } else {
      const adc = resolveLocalAdcFile();
      if (adc || process.env.K_SERVICE) {
        initializeApp({
          credential: applicationDefault(),
          projectId,
          storageBucket,
        });
      } else {
        // لا توجد شهادات Admin — نهيئ التطبيق بدون أوراق اعتماد افتراضية لتفادي تعليق metadata server
        initializeApp({
          projectId,
          storageBucket,
        });
      }
    }
  }
  return getApps()[0];
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export function getAdminDb() {
  return getFirestore(getAdminApp());
}

export function getAdminStorage() {
  return getStorage(getAdminApp());
}
