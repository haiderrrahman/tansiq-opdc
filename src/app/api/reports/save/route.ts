import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import {
  collection as clientCollection,
  doc as clientDoc,
  setDoc as clientSetDoc,
  deleteDoc as clientDeleteDoc,
  writeBatch as clientWriteBatch,
} from 'firebase/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action, collectionName, items, item, docId, deleteDocIds, meta, metaDocId } = body;

    if (!collectionName || typeof collectionName !== 'string') {
      return NextResponse.json({ error: 'Missing collectionName' }, { status: 400 });
    }

    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch (_) { }

    // 1. Batch save of report items (e.g. from Excel or Word import)
    if (action === 'batch_save' && Array.isArray(items)) {
      const nowIso = new Date().toISOString();

      if (adminDb) {
        try {
          const BATCH_SIZE = 400;
          for (let i = 0; i < items.length; i += BATCH_SIZE) {
            const batch = adminDb.batch();
            const chunk = items.slice(i, i + BATCH_SIZE);
            chunk.forEach((p: any) => {
              const dId = String(p.id || '').trim();
              if (dId) {
                const docRef = adminDb.collection(collectionName).doc(dId);
                batch.set(docRef, {
                  ...p,
                  updatedAt: FieldValue.serverTimestamp(),
                  _serverUpdated: nowIso,
                }, { merge: true });
              }
            });
            await batch.commit();
          }

          // Delete superseded doc IDs if requested
          if (Array.isArray(deleteDocIds) && deleteDocIds.length > 0) {
            for (let i = 0; i < deleteDocIds.length; i += BATCH_SIZE) {
              const delBatch = adminDb.batch();
              const delChunk = deleteDocIds.slice(i, i + BATCH_SIZE);
              delChunk.forEach((delId: string) => {
                if (delId) {
                  const delRef = adminDb.collection(collectionName).doc(delId);
                  delBatch.delete(delRef);
                }
              });
              await delBatch.commit().catch(() => null);
            }
          }
        } catch (adminBatchErr) {
          console.warn('adminDb batch_save error:', adminBatchErr);
        }
      }

      // Also ensure client-side Firestore is updated if adminDb was not available or as fallback
      try {
        const clientBatch = clientWriteBatch(clientDb);
        const clientChunk = items.slice(0, 100);
        clientChunk.forEach((p: any) => {
          if (p.id) {
            clientBatch.set(clientDoc(clientDb, collectionName, p.id), {
              ...p,
              updatedAt: new Date(),
            }, { merge: true });
          }
        });
        await clientBatch.commit().catch(() => null);
      } catch (_) { }

      // If meta attachment was also provided, save it
      if (meta && metaDocId) {
        const safeMeta = { ...meta };
        // If fileUrl is massive base64, prevent memory crash
        if (typeof safeMeta.fileUrl === 'string' && safeMeta.fileUrl.length > 800000) {
          delete safeMeta.fileUrl;
          safeMeta.truncatedUrl = true;
        }
        if (adminDb) {
          await adminDb.collection(collectionName).doc(metaDocId).set({
            ...safeMeta,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true }).catch(() => null);
        }
        await clientSetDoc(clientDoc(clientDb, collectionName, metaDocId), safeMeta, { merge: true }).catch(() => null);
      }

      return NextResponse.json({ success: true, count: items.length });
    }

    // 2. Single item save
    if (action === 'save_item' && item && docId) {
      const payload = {
        ...item,
        id: docId,
        updatedAt: new Date().toISOString(),
      };

      if (adminDb) {
        try {
          await adminDb.collection(collectionName).doc(docId).set({
            ...payload,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
        } catch (adminErr) {
          console.warn('adminDb save_item warning:', adminErr);
        }
      }

      await clientSetDoc(clientDoc(clientDb, collectionName, docId), payload, { merge: true }).catch(() => null);
      return NextResponse.json({ success: true, docId });
    }

    // 3. Save meta doc
    if (action === 'save_meta' && meta && metaDocId) {
      const safeMeta = { ...meta };
      if (typeof safeMeta.fileUrl === 'string' && safeMeta.fileUrl.length > 800000) {
        delete safeMeta.fileUrl;
        safeMeta.truncatedUrl = true;
      }
      if (adminDb) {
        await adminDb.collection(collectionName).doc(metaDocId).set({
          ...safeMeta,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true }).catch(() => null);
      }
      await clientSetDoc(clientDoc(clientDb, collectionName, metaDocId), safeMeta, { merge: true }).catch(() => null);
      return NextResponse.json({ success: true, metaDocId });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    console.error('API /api/reports/save error:', error);
    return NextResponse.json({ error: error?.message || 'Server error' }, { status: 500 });
  }
}
