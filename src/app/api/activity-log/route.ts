import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';
import { db as clientDb, storage as clientStorage } from '@/lib/firebase';
import {
  collection as clientCollection,
  doc as clientDoc,
  getDocs as clientGetDocs,
  setDoc as clientSetDoc,
  query as clientQuery,
  limit as clientLimit,
} from 'firebase/firestore';
import { ref as storageRef, uploadString, getDownloadURL } from 'firebase/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

interface ActivityLogsMemoryStore {
  logs: Record<string, any>;
  lastHydratedAt: number;
}

const globalForActivity = globalThis as unknown as {
  __activityLogsMemoryStore?: ActivityLogsMemoryStore;
};

function getActivityMemoryStore(): ActivityLogsMemoryStore {
  if (!globalForActivity.__activityLogsMemoryStore) {
    globalForActivity.__activityLogsMemoryStore = {
      logs: {},
      lastHydratedAt: 0,
    };
  }
  return globalForActivity.__activityLogsMemoryStore;
}

const STORAGE_LOGS_PATH = 'public/activity_logs/logs_archive.json';

async function readStorageLogs(): Promise<Record<string, any>> {
  try {
    const fileRef = storageRef(clientStorage, STORAGE_LOGS_PATH);
    const url = await getDownloadURL(fileRef);
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return data;
      }
      if (Array.isArray(data)) {
        const map: Record<string, any> = {};
        data.forEach((item: any) => {
          if (item && item.id) map[item.id] = item;
        });
        return map;
      }
    }
  } catch (_) {}
  return {};
}

async function writeStorageLogs(logsMap: Record<string, any>): Promise<void> {
  try {
    // Keep up to 1500 most recent logs in Cloud Storage archive
    const entries = Object.values(logsMap)
      .filter((x: any) => x && (x.action || x.activity))
      .sort((a: any, b: any) => {
        const tA = new Date(a.createdAt || a.updatedAt || a.date || 0).getTime() || 0;
        const tB = new Date(b.createdAt || b.updatedAt || b.date || 0).getTime() || 0;
        return tB - tA;
      })
      .slice(0, 1500);

    const trimmedMap: Record<string, any> = {};
    entries.forEach((item: any) => {
      if (item.id) trimmedMap[item.id] = item;
    });

    const fileRef = storageRef(clientStorage, STORAGE_LOGS_PATH);
    await uploadString(fileRef, JSON.stringify(trimmedMap), 'raw', {
      contentType: 'application/json',
      customMetadata: { updatedAt: new Date().toISOString() },
    });
  } catch (_) {}
}

function sanitizeForJson(obj: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v === undefined || typeof v === 'function') return;
    // Skip Firestore FieldValue sentinel objects when serializing to JSON/REST
    if (v && typeof v === 'object' && ('_methodName' in v || 'isEqual' in v)) return;
    clean[k] = v;
  });
  return clean;
}

const GET_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
};

export async function GET() {
  try {
    const store = getActivityMemoryStore();
    if (store.lastHydratedAt > 0 && Date.now() - store.lastHydratedAt < 60_000 && Object.keys(store.logs).length > 0) {
      const cachedList = Object.values(store.logs).sort((a: any, b: any) => {
        const tA = new Date(a.createdAt || a.updatedAt || a.date || 0).getTime() || 0;
        const tB = new Date(b.createdAt || b.updatedAt || b.date || 0).getTime() || 0;
        return tB - tA;
      });
      return NextResponse.json({ success: true, count: cachedList.length, logs: cachedList }, { headers: GET_CACHE_HEADERS });
    }
    const merged: Record<string, any> = { ...store.logs };

    // 1. Read from Cloud Storage archive
    try {
      const storageLogs = await readStorageLogs();
      Object.entries(storageLogs).forEach(([id, item]) => {
        if (item && (item.action || item.activity)) {
          merged[id] = { ...(merged[id] || {}), ...item, id };
        }
      });
    } catch (_) {}

    // 2. Read from Firestore open hub (developer_chats/__activity_logs_hub__/messages)
    try {
      const hubSnap = await clientGetDocs(
        clientQuery(
          clientCollection(clientDb, 'developer_chats', 'activity_logs_hub', 'messages'),
          clientLimit(1500)
        )
      );
      hubSnap.forEach((d) => {
        const data = d.data();
        if (data && (data.action || data.activity)) {
          merged[d.id] = { ...(merged[d.id] || {}), ...data, id: d.id };
        }
      });
    } catch (_) {}

    // 3. Read from adminDb if available
    if (hasAdminCredentials()) {
      try {
        const adminDb = getAdminDb();
        if (adminDb) {
          const snap = await adminDb.collection('activity_logs').limit(1500).get();
          snap.forEach((d: any) => {
            const data = d.data();
            if (data && (data.action || data.activity)) {
              merged[d.id] = { ...(merged[d.id] || {}), ...data, id: d.id };
            }
          });
        }
      } catch (_) {}
    }

    store.logs = merged;
    store.lastHydratedAt = Date.now();

    const list = Object.values(merged).sort((a: any, b: any) => {
      const tA = new Date(a.createdAt || a.updatedAt || a.date || 0).getTime() || 0;
      const tB = new Date(b.createdAt || b.updatedAt || b.date || 0).getTime() || 0;
      return tB - tA;
    });

    return NextResponse.json({ success: true, count: list.length, logs: list }, { headers: GET_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, logs: [], error: err?.message || 'Error reading activity logs' },
      { status: 200, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!body || (!body.action && !body.activity)) {
      return NextResponse.json({ success: false, error: 'Action is required' }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const nowIso = new Date().toISOString();
    const logId = String(body.id || `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

    const cleanBody = sanitizeForJson(body);
    // Avoid bloating Cloud Storage archive with large nested records arrays if present
    const { records: _omitRecords, ...lightBody } = cleanBody;

    const payload: Record<string, any> = {
      ...lightBody,
      id: logId,
      action: String(cleanBody.action || cleanBody.activity || '').trim(),
      activity: String(cleanBody.activity || cleanBody.action || '').trim(),
      createdAt: cleanBody.createdAt || nowIso,
      date: cleanBody.date || nowIso.split('T')[0],
      updatedAt: nowIso,
    };

    // 1. Save in memory store immediately
    const store = getActivityMemoryStore();
    store.logs[logId] = payload;

    // 2. Save in Firestore open hub (developer_chats/__activity_logs_hub__/messages/{logId})
    try {
      await clientSetDoc(
        clientDoc(clientDb, 'developer_chats', 'activity_logs_hub', 'messages', logId),
        payload,
        { merge: true }
      );
    } catch (_) {}

    // 3. Save in Cloud Storage archive
    try {
      const existingStorage = await readStorageLogs();
      existingStorage[logId] = payload;
      store.logs = { ...existingStorage, ...store.logs };
      await writeStorageLogs(store.logs);
    } catch (_) {}

    // 4. Save in adminDb if available
    try {
      const adminDb = getAdminDb();
      if (adminDb) {
        await adminDb.collection('activity_logs').doc(logId).set(
          {
            ...payload,
            timestamp: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        await adminDb
          .collection('developer_chats')
          .doc('activity_logs_hub')
          .collection('messages')
          .doc(logId)
          .set(payload, { merge: true });
      }
    } catch (_) {}

    return NextResponse.json({ success: true, id: logId }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error('Error in POST /api/activity-log:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Server error' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
