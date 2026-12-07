import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';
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
import {
  resolveCanonicalPermanentKey,
  getCanonicalPermanentTitle,
  getCanonicalPermanentSheet,
} from '@/lib/committeesReports';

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
      const docId = String(body.docId || item.id || `comm_${Date.now()}`).trim();
      const firestoreDocId = String(body.firestoreDocId || item.firestoreDocId || '').trim();
      const seedId = String(body.seedId || item.seedId || item.id || docId).trim();

      const syncedFollowup = item.followupInquiries ?? item.ourActions ?? '';
      const syncedResponse = item.headResponse ?? item.responses ?? '';

      const payload: Record<string, any> = {
        ...item,
        id: docId,
        seedId,
        firestoreDocId: docId,
        followupInquiries: syncedFollowup,
        ourActions: syncedFollowup,
        headResponse: syncedResponse,
        responses: syncedResponse,
        isDeleted: false,
        updatedAt: new Date().toISOString(),
      };

      // تنظيف أي حقول مساعدة مؤقتة لا داعي لتخزينها كنسخ مكررة
      delete payload._mergedGroupIds;

      if (adminDb) {
        try {
          await adminDb.collection('committees').doc(docId).set({
            ...payload,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });

          // حذف أي مستند مكرر قديم يحمل نفس المعرف الداخلي (id / seedId) ولكن بمعرف مستند عشوائي مختلف
          if (firestoreDocId && firestoreDocId !== docId) {
            await adminDb.collection('committees').doc(firestoreDocId).delete().catch(() => {});
          }
          const dupByIdSnap = await adminDb.collection('committees').where('id', '==', docId).get().catch(() => ({ docs: [] }));
          for (const d of dupByIdSnap.docs) {
            if (d.id !== docId) {
              await d.ref.delete().catch(() => {});
            }
          }
          if (seedId && seedId !== docId) {
            const dupBySeedSnap = await adminDb.collection('committees').where('id', '==', seedId).get().catch(() => ({ docs: [] }));
            for (const d of dupBySeedSnap.docs) {
              if (d.id !== docId) {
                await d.ref.delete().catch(() => {});
              }
            }
          }
        } catch (adminErr) {
          console.warn('adminDb committee save warning:', adminErr);
        }
      }

      try {
        await clientSetDoc(clientDoc(clientDb, 'committees', docId), payload, { merge: true });
        if (firestoreDocId && firestoreDocId !== docId) {
          await clientDeleteDoc(clientDoc(clientDb, 'committees', firestoreDocId)).catch(() => {});
        }
      } catch (clientErr) {
        console.warn('clientDb committee save warning:', clientErr);
      }

      // توثيق الإجراء في subcollection: committees/{docId}/actions
      if (body.actionPayload) {
        try {
          if (adminDb) {
            await adminDb.collection('committees').doc(docId).collection('actions').add({
              ...body.actionPayload,
              timestamp: FieldValue.serverTimestamp(),
            }).catch(() => {});
          }
          await clientSetDoc(clientDoc(clientCollection(clientDb, 'committees', docId, 'actions')), {
            ...body.actionPayload,
            timestamp: new Date(),
          }).catch(() => {});
        } catch (_) {}
      }

      // توثيق الحدث في activity_logs
      if (body.logActivity) {
        try {
          if (adminDb) {
            await adminDb.collection('activity_logs').add({
              ...body.logActivity,
              timestamp: FieldValue.serverTimestamp(),
            }).catch(() => {});
          }
          await clientSetDoc(clientDoc(clientCollection(clientDb, 'activity_logs')), {
            ...body.logActivity,
            timestamp: new Date(),
          }).catch(() => {});
        } catch (_) {}
      }

      // بث إشعار فوري في admin_broadcasts
      if (body.broadcastNotification || body.notification) {
        try {
          const notif = body.broadcastNotification || body.notification;
          const bcDocId = `comm_bc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          const bcPayload = {
            ...notif,
            id: bcDocId,
            createdAt: new Date().toISOString(),
            timestampMs: Date.now(),
          };
          if (adminDb) {
            await adminDb.collection('admin_broadcasts').doc(bcDocId).set({
              ...bcPayload,
              timestamp: FieldValue.serverTimestamp(),
            }).catch(() => {});
          }
          await clientSetDoc(clientDoc(clientDb, 'admin_broadcasts', bcDocId), {
            ...bcPayload,
            timestamp: new Date(),
          }).catch(() => {});
        } catch (_) {}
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
      const rawIds: string[] = Array.isArray(caseIds) ? caseIds : [];
      const updates = { ...(updatePayload || {}) };

      // حماية صارمة: استبعاد أي قضية تتبع بذرة لجنة دائمية أخرى لمنع تداخل القضايا
      const ids = rawIds.filter((id) => {
        const idMatch = String(id).match(/comm_perm_(perm_[a-zA-Z0-9_]+)__?\d+/);
        if (idMatch && idMatch[1] && idMatch[1] !== key) {
          return false;
        }
        return true;
      });

      if (adminDb && ids.length > 0) {
        try {
          const batchSize = 400;
          let batch = adminDb.batch();
          let count = 0;
          for (const id of ids) {
            const ref = adminDb.collection('committees').doc(id);
            batch.set(ref, {
              ...updates,
              id,
              permanentKey: key,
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
            id,
            permanentKey: key,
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

    // 3-أ. إصلاح وترميم قضايا لجان النزاهة الدائمية وتثبيت حصصها الرسمية
    if (action === 'repair_nazaha_quotas') {
      let repaired = 0;
      if (adminDb) {
        try {
          const snap = await adminDb.collection('committees').get();
          let batch = adminDb.batch();
          let count = 0;
          for (const docSnap of snap.docs) {
            const data = docSnap.data();
            const idStr = String(data.seedId || data.id || docSnap.id);
            const m = idStr.match(/comm_perm_(perm_[a-zA-Z0-9_]+)__?\d+/);
            if (m && m[1] && m[1].includes('nazaha')) {
              const canonKey = m[1];
              const canonSheet = getCanonicalPermanentSheet(canonKey);
              const canonTitle = getCanonicalPermanentTitle(canonKey);
              if (data.permanentKey !== canonKey || data.sheetName !== canonSheet) {
                batch.update(docSnap.ref, {
                  permanentKey: canonKey,
                  sheetName: canonSheet,
                  permanentTitle: canonTitle,
                  updatedAt: FieldValue.serverTimestamp(),
                });
                count++;
                repaired++;
                if (count % 400 === 0) {
                  await batch.commit();
                  batch = adminDb.batch();
                }
              }
            }
          }
          if (count % 400 !== 0) {
            await batch.commit();
          }
        } catch (repairErr) {
          console.warn('adminDb repair_nazaha_quotas warning:', repairErr);
        }
      }
      return NextResponse.json({ success: true, repaired });
    }

    // 3-ب. تحديث وتصحيح دفعة من القضايا (batch_update) لإصلاح أي تداخلات أو مزامنة فورية
    if (action === 'batch_update') {
      const cases: any[] = Array.isArray(body.cases) ? body.cases : [];
      if (adminDb && cases.length > 0) {
        try {
          const batchSize = 400;
          let batch = adminDb.batch();
          let count = 0;
          for (const item of cases) {
            const id = String(item.id || item.docId || '').trim();
            if (!id) continue;
            const ref = adminDb.collection('committees').doc(id);
            batch.set(ref, {
              ...item,
              id,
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
        } catch (bErr) {
          console.warn('adminDb batch_update warning:', bErr);
        }
      }

      try {
        const clientBatch = clientWriteBatch(clientDb);
        let cCount = 0;
        for (const item of cases) {
          const id = String(item.id || item.docId || '').trim();
          if (!id) continue;
          clientBatch.set(clientDoc(clientDb, 'committees', id), {
            ...item,
            id,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          cCount++;
          if (cCount >= 400) break;
        }
        if (cCount > 0) {
          await clientBatch.commit();
        }
      } catch (cbErr) {
        console.warn('clientDb batch_update warning:', cbErr);
      }

      return NextResponse.json({ success: true, count: cases.length });
    }

    // 4. حذف قضية أو أمر إداري (مع منع عودة السجل من بيانات البذور أو المستندات المكررة)
    if (action === 'delete_item') {
      const docId = String(body.docId || '').trim();
      const firestoreDocId = String(body.firestoreDocId || '').trim();
      const seedId = String(body.seedId || '').trim();
      const mergedDocIds: string[] = Array.isArray(body.mergedDocIds) ? body.mergedDocIds.map((x: any) => String(x || '').trim()).filter(Boolean) : [];
      const permanentKey = String(body.permanentKey || '').trim();
      const sheetName = String(body.sheetName || '').trim();
      const seq = body.seq !== undefined && body.seq !== null ? String(body.seq).trim() : '';
      const subject = String(body.subject || '').trim();

      const targetIds = new Set<string>(
        [docId, firestoreDocId, seedId, ...mergedDocIds].filter(Boolean)
      );

      if (targetIds.size === 0 && !seq) {
        return NextResponse.json({ success: false, error: 'معرف المستند مطلوب.' }, { status: 400 });
      }

      const deletedKeysToRecord = new Set<string>(Array.from(targetIds));
      if (permanentKey && seq) {
        deletedKeysToRecord.add(`perm_${permanentKey}_${seq}`);
      }
      if (sheetName && seq) {
        deletedKeysToRecord.add(`sheet_${sheetName}_${seq}`);
      }

      const targetIdsList = Array.from(targetIds);

      if (adminDb) {
        try {
          // 1. حذف مباشر لكل المعرفات المعروفة
          for (const tid of targetIdsList) {
            await adminDb.collection('committees').doc(tid).delete().catch(() => {});
          }

          // 2. مسح أي مستندات تحمل نفس المعرف داخل الحقل الداخلي id أو seedId أو تطابق نفس القضية
          const allSnap = await adminDb.collection('committees').get().catch(() => ({ docs: [] }));
          for (const d of allSnap.docs) {
            const data = d.data() || {};
            const internalId = String(data.id || '').trim();
            const internalSeedId = String(data.seedId || '').trim();
            const dPermKey = String(data.permanentKey || '').trim();
            const dSheet = String(data.sheetName || '').trim();
            const dSeq = data.seq !== undefined && data.seq !== null ? String(data.seq).trim() : '';
            const dSubj = String(data.subject || '').trim();

            const matchesId =
              targetIds.has(d.id) ||
              (internalId && targetIds.has(internalId)) ||
              (internalSeedId && targetIds.has(internalSeedId));

            const matchesPermCase =
              Boolean(permanentKey && seq && dPermKey === permanentKey && dSeq === seq && (!subject || !dSubj || dSubj === subject));

            const matchesTempRow =
              Boolean(!permanentKey && sheetName && seq && dSheet === sheetName && dSeq === seq && (!subject || !dSubj || dSubj === subject));

            if (matchesId || matchesPermCase || matchesTempRow) {
              deletedKeysToRecord.add(d.id);
              if (internalId) deletedKeysToRecord.add(internalId);
              if (internalSeedId) deletedKeysToRecord.add(internalSeedId);
              await d.ref.delete().catch(() => {});
            }
          }

          // 3. توثيق المعرفات المحذوفة في system_settings/deleted_committees لمنع ظهورها مجدداً من seedCommittees
          const keysArr = Array.from(deletedKeysToRecord).filter(Boolean);
          if (keysArr.length > 0) {
            await adminDb.collection('system_settings').doc('deleted_committees').set({
              ids: FieldValue.arrayUnion(...keysArr),
              updatedAt: new Date().toISOString(),
            }, { merge: true }).catch(() => {});
          }
        } catch (adminDelErr) {
          console.warn('adminDb delete_item warning:', adminDelErr);
        }
      }

      try {
        for (const tid of targetIdsList) {
          await clientDeleteDoc(clientDoc(clientDb, 'committees', tid)).catch(() => {});
        }
        const snap = await clientGetDocs(clientCollection(clientDb, 'committees')).catch(() => ({ docs: [] as any[] }));
        for (const d of snap.docs) {
          const data = d.data() || {};
          const internalId = String(data.id || '').trim();
          const internalSeedId = String(data.seedId || '').trim();
          if (
            targetIds.has(d.id) ||
            (internalId && targetIds.has(internalId)) ||
            (internalSeedId && targetIds.has(internalSeedId))
          ) {
            deletedKeysToRecord.add(d.id);
            if (internalId) deletedKeysToRecord.add(internalId);
            await clientDeleteDoc(clientDoc(clientDb, 'committees', d.id)).catch(() => {});
          }
        }
        const keysArr = Array.from(deletedKeysToRecord).filter(Boolean);
        if (keysArr.length > 0) {
          const existingDelSnap = await clientGetDoc(clientDoc(clientDb, 'system_settings', 'deleted_committees')).catch(() => null);
          const existingIds: string[] = existingDelSnap && existingDelSnap.exists() && Array.isArray(existingDelSnap.data()?.ids)
            ? existingDelSnap.data()!.ids
            : [];
          const mergedDeletedIds = Array.from(new Set([...existingIds, ...keysArr]));
          await clientSetDoc(clientDoc(clientDb, 'system_settings', 'deleted_committees'), {
            ids: mergedDeletedIds,
            updatedAt: new Date().toISOString(),
          }, { merge: true }).catch(() => {});
        }
      } catch (_) {}

      return NextResponse.json({
        success: true,
        docId: docId || Array.from(targetIds)[0],
        deletedIds: Array.from(deletedKeysToRecord),
      });
    }

    // 5. حذف لجنة تحقيقية دائمية بالكامل مع كافة قضاياها وتعميم الحذف على جميع المستخدمين
    if (action === 'delete_permanent_committee') {
      const key = String(body.key || '').trim();
      const rawCaseIds: string[] = Array.isArray(body.caseIds)
        ? body.caseIds.map((x: any) => String(x || '').trim()).filter(Boolean)
        : [];
      const rawExtraDeleteKeys: string[] = Array.isArray(body.extraDeleteKeys)
        ? body.extraDeleteKeys.map((x: any) => String(x || '').trim()).filter(Boolean)
        : [];

      if (!key) {
        return NextResponse.json({ success: false, error: 'معرف اللجنة الدائمية key مطلوب.' }, { status: 400 });
      }

      const caseIdSet = new Set<string>(rawCaseIds);
      const deletedKeysToRecord = new Set<string>([...rawCaseIds, ...rawExtraDeleteKeys]);

      if (adminDb) {
        try {
          // 1. حذف إعداد اللجنة الدائمية من permanent_committee_configs ومن system_settings
          await adminDb.collection('permanent_committee_configs').doc(key).delete().catch(() => {});
          await adminDb.collection('system_settings').doc(`perm_config_${key}`).delete().catch(() => {});

          // 2. حذف كافة القضايا التابعة لهذه اللجنة الدائمية من committees
          const allSnap = await adminDb.collection('committees').get().catch(() => ({ docs: [] }));
          let batch = adminDb.batch();
          let count = 0;
          for (const d of allSnap.docs) {
            const data = d.data() || {};
            const internalId = String(data.id || '').trim();
            const internalSeedId = String(data.seedId || '').trim();
            const dPermKey = String(data.permanentKey || '').trim();
            const dCanonKey = resolveCanonicalPermanentKey(data) || '';
            const dSeq = data.seq !== undefined && data.seq !== null ? String(data.seq).trim() : '';

            const belongsToPerm =
              dPermKey === key ||
              dCanonKey === key ||
              caseIdSet.has(d.id) ||
              (internalId && caseIdSet.has(internalId)) ||
              (internalSeedId && caseIdSet.has(internalSeedId));

            if (belongsToPerm) {
              deletedKeysToRecord.add(d.id);
              if (internalId) deletedKeysToRecord.add(internalId);
              if (internalSeedId) deletedKeysToRecord.add(internalSeedId);
              if (dSeq) deletedKeysToRecord.add(`perm_${key}_${dSeq}`);
              batch.delete(d.ref);
              count++;
              if (count % 400 === 0) {
                await batch.commit();
                batch = adminDb.batch();
              }
            }
          }
          if (count % 400 !== 0) {
            await batch.commit();
          }

          // 3. تسجيل مفتاح اللجنة الدائمية وكافة معرفات قضاياها في system_settings/deleted_committees لتعميم الحذف على الجميع
          const keysArr = Array.from(deletedKeysToRecord).filter(Boolean);
          const delUpdate: Record<string, any> = {
            deletedPermanentKeys: FieldValue.arrayUnion(key),
            updatedAt: new Date().toISOString(),
          };
          if (keysArr.length > 0) {
            delUpdate.ids = FieldValue.arrayUnion(...keysArr);
          }
          await adminDb.collection('system_settings').doc('deleted_committees').set(delUpdate, { merge: true }).catch(() => {});

          if (body.logActivity) {
            await adminDb.collection('activity_logs').add({
              ...body.logActivity,
              timestamp: FieldValue.serverTimestamp(),
            }).catch(() => {});
          }
        } catch (adminDelPermErr) {
          console.warn('adminDb delete_permanent_committee warning:', adminDelPermErr);
        }
      }

      try {
        await clientDeleteDoc(clientDoc(clientDb, 'permanent_committee_configs', key)).catch(() => {});
        await clientDeleteDoc(clientDoc(clientDb, 'system_settings', `perm_config_${key}`)).catch(() => {});
        for (const cid of Array.from(caseIdSet)) {
          await clientDeleteDoc(clientDoc(clientDb, 'committees', cid)).catch(() => {});
        }
        const existingDelSnap = await clientGetDoc(clientDoc(clientDb, 'system_settings', 'deleted_committees')).catch(() => null);
        const existingData = existingDelSnap && existingDelSnap.exists() ? (existingDelSnap.data() || {}) : {};
        const existingIds: string[] = Array.isArray(existingData.ids) ? existingData.ids : [];
        const existingPermKeys: string[] = Array.isArray(existingData.deletedPermanentKeys) ? existingData.deletedPermanentKeys : [];
        await clientSetDoc(clientDoc(clientDb, 'system_settings', 'deleted_committees'), {
          ids: Array.from(new Set([...existingIds, ...Array.from(deletedKeysToRecord).filter(Boolean)])),
          deletedPermanentKeys: Array.from(new Set([...existingPermKeys, key])),
          updatedAt: new Date().toISOString(),
        }, { merge: true }).catch(() => {});
      } catch (_) {}

      return NextResponse.json({
        success: true,
        deletedKey: key,
        deletedIds: Array.from(deletedKeysToRecord),
      });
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
    if (hasAdminCredentials()) {
      try {
        adminDb = getAdminDb();
      } catch (_) {}
    }

    let committeesDocs: any[] = [];
    let configsDocs: any[] = [];
    let deletedIds: string[] = [];
    let deletedPermanentKeys: string[] = [];

    const sanitizeDoc = (data: any, dId: string) => {
      const canonicalId = data.id || dId;
      const cKey = resolveCanonicalPermanentKey(data);
      const cSheet = cKey ? getCanonicalPermanentSheet(cKey) : undefined;
      const cTitle = cKey ? getCanonicalPermanentTitle(cKey) : undefined;
      return {
        ...data,
        id: canonicalId,
        seedId: data.seedId || data.id || dId,
        firestoreDocId: dId,
        permanentKey: cKey || data.permanentKey,
        sheetName: cSheet || data.sheetName,
        permanentTitle: (cKey && cKey === data.permanentKey) ? (data.permanentTitle || cTitle) : (cTitle || data.permanentTitle),
        followupInquiries: data.followupInquiries ?? data.ourActions ?? '',
        ourActions: data.ourActions ?? data.followupInquiries ?? '',
        headResponse: data.headResponse ?? data.responses ?? '',
        responses: data.responses ?? data.headResponse ?? '',
      };
    };

    if (adminDb) {
      try {
        const snap = await adminDb.collection('committees').get();
        committeesDocs = snap.docs.map((d: any) => sanitizeDoc(d.data() || {}, d.id));
        const cfgSnap = await adminDb.collection('permanent_committee_configs').get().catch(() => ({ docs: [] }));
        configsDocs = cfgSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
        const delSnap = await adminDb.collection('system_settings').doc('deleted_committees').get().catch(() => null);
        if (delSnap && delSnap.exists) {
          const delData = delSnap.data() || {};
          if (Array.isArray(delData.ids)) deletedIds = delData.ids;
          if (Array.isArray(delData.deletedPermanentKeys)) deletedPermanentKeys = delData.deletedPermanentKeys;
        }
      } catch (_) {}
    }

    if (committeesDocs.length === 0) {
      try {
        const snap = await clientGetDocs(clientCollection(clientDb, 'committees'));
        committeesDocs = snap.docs.map((d: any) => sanitizeDoc(d.data() || {}, d.id));
      } catch (_) {}
      try {
        const cfgSnap = await clientGetDocs(clientCollection(clientDb, 'permanent_committee_configs'));
        configsDocs = cfgSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      } catch (_) {}
      try {
        const delSnap = await clientGetDoc(clientDoc(clientDb, 'system_settings', 'deleted_committees'));
        if (delSnap && delSnap.exists()) {
          const delData = delSnap.data() || {};
          if (Array.isArray(delData.ids)) deletedIds = delData.ids;
          if (Array.isArray(delData.deletedPermanentKeys)) deletedPermanentKeys = delData.deletedPermanentKeys;
        }
      } catch (_) {}
    }

    const delIdSet = new Set(deletedIds.map((x) => String(x || '').trim()).filter(Boolean));
    const delPermSet = new Set(deletedPermanentKeys.map((x) => String(x || '').trim()).filter(Boolean));

    const activeCommittees = committeesDocs.filter((c) => {
      if (!c || c.isDeleted === true) return false;
      if (c.id && delIdSet.has(String(c.id).trim())) return false;
      if (c.seedId && delIdSet.has(String(c.seedId).trim())) return false;
      if (c.firestoreDocId && delIdSet.has(String(c.firestoreDocId).trim())) return false;
      if (c.permanentKey && delPermSet.has(String(c.permanentKey).trim())) return false;
      return true;
    });
    const activeConfigs = configsDocs.filter((cfg) => cfg && !delPermSet.has(String(cfg.id || cfg.key || '').trim()));

    return NextResponse.json(
      {
        success: true,
        committees: activeCommittees,
        configs: activeConfigs,
        deletedIds,
        deletedPermanentKeys,
      },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' } }
    );
  } catch (err: any) {
    console.error('GET /api/committees/save error:', err);
    return NextResponse.json({ success: true, committees: [], configs: [], deletedIds: [], deletedPermanentKeys: [] });
  }
}
