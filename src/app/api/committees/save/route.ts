import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { 
  collection as clientCollection, 
  getDocs as clientGetDocs, 
  doc as clientDoc, 
  getDoc as clientGetDoc, 
  setDoc as clientSetDoc, 
  deleteDoc as clientDeleteDoc, 
  writeBatch as clientWriteBatch 
} from 'firebase/firestore';

export const runtime = 'nodejs';

function decodeJwtPayload(token: string): any {
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const payloadStr = Buffer.from(parts[1], 'base64').toString('utf8');
      return JSON.parse(payloadStr);
    }
  } catch (_) {}
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const body = await req.json().catch(() => ({}));

    let adminDb: any = null;
    let adminAuth: any = null;
    try {
      adminAuth = getAdminAuth();
      adminDb = getAdminDb();
    } catch (_) {}

    const action = body.action || 'save_item';

    // بث إشعار فوري عند إضافة أو تعديل موقف لجنة من جهة خارجية أو فرع
    if (action === 'broadcast_notification' || body.notification) {
      const notif = body.notification || body.payload || {};
      const bcDocId = `comm_bc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const bcPayload = {
        ...notif,
        id: bcDocId,
        createdAt: new Date().toISOString(),
      };

      if (adminDb) {
        try {
          await adminDb.collection('admin_broadcasts').doc(bcDocId).set({
            ...bcPayload,
            timestamp: FieldValue.serverTimestamp(),
          });
        } catch (bcAdminErr) {
          console.warn('adminDb broadcast notification error:', bcAdminErr);
        }
      }

      try {
        await clientSetDoc(clientDoc(clientDb, 'admin_broadcasts', bcDocId), bcPayload);
      } catch (bcClientErr) {
        console.warn('clientDb broadcast notification error:', bcClientErr);
      }

      if (action === 'broadcast_notification') {
        return NextResponse.json({ success: true, docId: bcDocId });
      }
    }

    // 1. حفظ وتعديل قضية أو أمر في سجل اللجان (committees)
    if (action === 'save_item') {
      const item = body.item || body.payload || {};
      const docId = body.docId || item.id || `comm_${Date.now()}`;
      const payload = {
        ...item,
        id: docId,
        updatedAt: new Date().toISOString(),
      };

      if (adminDb) {
        try {
          await adminDb.collection('committees').doc(docId).set({
            ...payload,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
        } catch (adminErr) {
          console.warn('adminDb committee save warning:', adminErr);
        }
      }

      try {
        await clientSetDoc(clientDoc(clientDb, 'committees', docId), payload, { merge: true });
      } catch (clientErr) {
        console.warn('clientDb committee save warning:', clientErr);
      }

      return NextResponse.json({ success: true, docId });
    }

    // 2. حفظ وتعديل تكوين وإعدادات لجنة تحقيقية دائمية (permanent_committee_configs)
    if (action === 'save_config') {
      const key = body.key || body.configData?.key;
      const configData = body.configData || body.payload || {};
      if (!key) {
        return NextResponse.json({ success: false, error: 'معرف اللجنة الدائمية key مطلوب.' }, { status: 400 });
      }

      const payload = {
        ...configData,
        key,
        updatedAt: new Date().toISOString(),
      };

      if (adminDb) {
        try {
          await adminDb.collection('permanent_committee_configs').doc(key).set({
            ...payload,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
          await adminDb.collection('system_settings').doc(`perm_config_${key}`).set(payload, { merge: true }).catch(() => {});
        } catch (adminErr) {
          console.warn('adminDb perm config save warning:', adminErr);
        }
      }

      try {
        await clientSetDoc(clientDoc(clientDb, 'permanent_committee_configs', key), payload, { merge: true });
        await clientSetDoc(clientDoc(clientDb, 'system_settings', `perm_config_${key}`), payload, { merge: true }).catch(() => {});
      } catch (clientErr) {
        console.warn('clientDb perm config save warning:', clientErr);
      }

      return NextResponse.json({ success: true, key });
    }

    // 3. تعميم تعديل رئيس وبيانات اللجنة الدائمية على كافة قضاياها
    if (action === 'sync_permanent_cases') {
      const { key, caseIds, updatePayload } = body;
      const ids: string[] = Array.isArray(caseIds) ? caseIds : [];
      const updates = updatePayload || {};

      if (adminDb && ids.length > 0) {
        try {
          const batchSize = 400;
          let batch = adminDb.batch();
          let count = 0;
          for (const id of ids) {
            const ref = adminDb.collection('committees').doc(id);
            batch.set(ref, {
              ...updates,
              updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            count++;
            if (count % batchSize === 0) {
              await batch.commit();
              batch = adminDb.batch();
            }
          }
          if (count % batchSize !== 0) {
            await batch.commit();
          }
        } catch (adminBatchErr) {
          console.warn('adminDb sync cases warning:', adminBatchErr);
        }
      }

      try {
        const clientBatch = clientWriteBatch(clientDb);
        let cCount = 0;
        for (const id of ids) {
          clientBatch.set(clientDoc(clientDb, 'committees', id), {
            ...updates,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          cCount++;
          if (cCount >= 400) break;
        }
        if (cCount > 0) {
          await clientBatch.commit();
        }
      } catch (clientBatchErr) {
        console.warn('clientDb sync cases warning:', clientBatchErr);
      }

      return NextResponse.json({ success: true, updatedCount: ids.length });
    }

    // 4. حذف قضية أو أمر إداري
    if (action === 'delete_item') {
      const docId = body.docId;
      if (!docId) {
        return NextResponse.json({ success: false, error: 'معرف المستند مطلوب.' }, { status: 400 });
      }

      if (adminDb) {
        try {
          await adminDb.collection('committees').doc(docId).delete();
        } catch (_) {}
      }
      try {
        await clientDeleteDoc(clientDoc(clientDb, 'committees', docId));
      } catch (_) {}

      return NextResponse.json({ success: true, docId });
    }

    return NextResponse.json({ success: false, error: 'إجراء غير معروف.' }, { status: 400 });
  } catch (err: any) {
    console.error('API /api/committees/save error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'خطأ غير متوقع' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch (_) {}

    let committeesDocs: any[] = [];
    let configsDocs: any[] = [];

    if (adminDb) {
      try {
        const snap = await adminDb.collection('committees').get();
        committeesDocs = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
        const cfgSnap = await adminDb.collection('permanent_committee_configs').get().catch(() => ({ docs: [] }));
        configsDocs = cfgSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      } catch (_) {}
    }

    if (committeesDocs.length === 0) {
      try {
        const snap = await clientGetDocs(clientCollection(clientDb, 'committees'));
        committeesDocs = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      } catch (_) {}
      try {
        const cfgSnap = await clientGetDocs(clientCollection(clientDb, 'permanent_committee_configs'));
        configsDocs = cfgSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      } catch (_) {}
    }

    return NextResponse.json({
      success: true,
      committees: committeesDocs,
      configs: configsDocs,
    });
  } catch (err: any) {
    console.error('GET /api/committees/save error:', err);
    return NextResponse.json({ success: true, committees: [], configs: [] });
  }
}

