import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import {
  collection as clientCollection,
  doc as clientDoc,
  setDoc as clientSetDoc,
  deleteDoc as clientDeleteDoc,
  deleteField as clientDeleteField,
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
    // حماية: هذا المسار يكتب في مجموعات المواقف فقط — لا يُسمح بتمرير اسم مجموعة حساسة (الحسابات/الإعدادات/السجلات)
    const REPORT_COLLECTION_RE = /^(central|south|southern|middle|middle_euphrates|western|admin|logistics|tankers|private_transport|performance|director_office|office_unit)_[a-z0-9_]{2,80}$/;
    if (!REPORT_COLLECTION_RE.test(collectionName) || /(users|login|system|settings|_logs|perm)/.test(collectionName)) {
      return NextResponse.json({ error: 'مجموعة غير مسموح بها' }, { status: 403 });
    }

    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch (_) { }

    // 0. Purge expired attachment files (after 2 days)
    if (action === 'purge_expired_meta' && metaDocId) {
      const removedAt = new Date().toISOString();
      const purgePayload = {
        fileUrl: FieldValue.delete(),
        fileName: FieldValue.delete(),
        fileType: FieldValue.delete(),
        fileSize: FieldValue.delete(),
        source: FieldValue.delete(),
        lastImport: FieldValue.delete(),
        fileExpiredRemoved: true,
        fileRemovedAt: removedAt,
      };
      if (adminDb) {
        await adminDb.collection(collectionName).doc(metaDocId).update(purgePayload).catch(() => null);
      }
      await clientSetDoc(
        clientDoc(clientDb, collectionName, metaDocId),
        {
          fileUrl: clientDeleteField(),
          fileName: clientDeleteField(),
          fileType: clientDeleteField(),
          fileSize: clientDeleteField(),
          source: clientDeleteField(),
          lastImport: clientDeleteField(),
          fileExpiredRemoved: true,
          fileRemovedAt: removedAt,
        },
        { merge: true }
      ).catch(() => null);
      return NextResponse.json({ success: true, purged: true, metaDocId });
    }

    // 1. Batch save of report items (e.g. from Excel or Word import)
    if (action === 'batch_save' && Array.isArray(items)) {
      const nowIso = new Date().toISOString();
      let dbConfirmed = false;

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
          dbConfirmed = true;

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
        const BATCH_SIZE = 400;
        for (let i = 0; i < items.length; i += BATCH_SIZE) {
          const clientBatch = clientWriteBatch(clientDb);
          const clientChunk = items.slice(i, i + BATCH_SIZE);
          clientChunk.forEach((p: any) => {
            if (p.id) {
              clientBatch.set(clientDoc(clientDb, collectionName, p.id), {
                ...p,
                updatedAt: new Date(),
                _serverUpdated: nowIso,
              }, { merge: true });
            }
          });
          await clientBatch.commit();
        }
        dbConfirmed = true;
      } catch (_) { }

      // If meta attachment was also provided, store data-import receipt only and strip old fileUrl
      if (meta && metaDocId) {
        const safeMeta: any = { ...meta };
        delete safeMeta.fileUrl;
        delete safeMeta.fileSize;
        delete safeMeta.fileType;
        if (adminDb) {
          await adminDb.collection(collectionName).doc(metaDocId).set({
            ...safeMeta,
            fileUrl: FieldValue.delete(),
            fileSize: FieldValue.delete(),
            fileType: FieldValue.delete(),
            source: FieldValue.delete(),
            uploadedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true }).catch(() => null);
        }
        await clientSetDoc(clientDoc(clientDb, collectionName, metaDocId), safeMeta, { merge: true }).catch(() => null);
      }

      if (!dbConfirmed) {
        return NextResponse.json({ success: false, verified: false, error: 'تعذر تأكيد الحفظ في قاعدة البيانات' }, { status: 503 });
      }

      return NextResponse.json({ success: true, verified: true, count: items.length, savedAt: nowIso });
    }

    // 2. Single item save
    if (action === 'save_item' && item && docId) {
      const nowIso = new Date().toISOString();
      const payload = {
        ...item,
        id: docId,
        updatedAt: nowIso,
        _serverUpdated: nowIso,
      };
      let dbConfirmed = false;

      if (adminDb) {
        try {
          await adminDb.collection(collectionName).doc(docId).set({
            ...payload,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
          dbConfirmed = true;
        } catch (adminErr) {
          console.warn('adminDb save_item warning:', adminErr);
        }
      }

      try {
        await clientSetDoc(clientDoc(clientDb, collectionName, docId), payload, { merge: true });
        dbConfirmed = true;
      } catch (_) {}

      if (!dbConfirmed) {
        return NextResponse.json({ success: false, verified: false, error: 'تعذر تأكيد حفظ القيد في قاعدة البيانات' }, { status: 503 });
      }

      return NextResponse.json({ success: true, verified: true, docId, savedAt: nowIso });
    }

    // 3. Save meta doc
    if (action === 'save_meta' && meta && metaDocId) {
      const safeMeta: any = { ...meta };
      const isDataImportDoc =
        safeMeta.source === 'excel_import' ||
        safeMeta.source === 'word_import' ||
        /\.(xlsx?|csv|docx?)$/i.test(String(safeMeta.fileName || ''));
      if (isDataImportDoc) {
        delete safeMeta.fileUrl;
        delete safeMeta.fileSize;
        delete safeMeta.fileType;
        delete safeMeta.source;
      } else if (typeof safeMeta.fileUrl === 'string' && safeMeta.fileUrl.length > 800000) {
        delete safeMeta.fileUrl;
        safeMeta.truncatedUrl = true;
      }
      if (adminDb) {
        await adminDb.collection(collectionName).doc(metaDocId).set({
          ...safeMeta,
          ...(isDataImportDoc ? {
            fileUrl: FieldValue.delete(),
            fileSize: FieldValue.delete(),
            fileType: FieldValue.delete(),
            source: FieldValue.delete(),
          } : {}),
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
