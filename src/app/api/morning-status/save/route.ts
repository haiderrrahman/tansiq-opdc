import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb, getAdminStorage, hasAdminCredentials } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import {
  doc as clientDoc,
  getDoc as clientGetDoc,
  setDoc as clientSetDoc,
  collection as clientCollection,
  getDocs as clientGetDocs,
  query as clientQuery,
  where as clientWhere,
} from 'firebase/firestore';
import { getOfficialDivisionHead } from '@/lib/departments';
import { findMorningDivision, MORNING_STATUS_DIVISIONS } from '@/lib/morningStatus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

interface MorningMemoryStore {
  byDocId: Map<string, any>; // `${date}_${canonicalDeptId}` -> DivisionMorningStatus
  recordsByDate: Map<string, Map<string, any>>; // `${date}` -> Map<recordId, record>
}

const globalForMorningStatus = globalThis as unknown as {
  __morningStatusMemoryStore?: MorningMemoryStore;
};

function getMemoryStore(): MorningMemoryStore {
  if (!globalForMorningStatus.__morningStatusMemoryStore) {
    globalForMorningStatus.__morningStatusMemoryStore = {
      byDocId: new Map<string, any>(),
      recordsByDate: new Map<string, Map<string, any>>(),
    };
  }
  return globalForMorningStatus.__morningStatusMemoryStore;
}

function getDepartmentCollectionPrefix(departmentId: string): string {
  const clean = (departmentId || '').trim().toLowerCase();
  if (clean === 'western' || clean.includes('western') || clean.includes('غربية')) return 'western';
  if (clean === 'south' || clean === 'southern' || clean.includes('south') || clean.includes('جنوبية')) return 'southern';
  if (clean === 'middle' || clean === 'middle_euphrates' || clean.includes('middle') || clean.includes('فرات')) return 'middle_euphrates';
  if (clean === 'central' || clean.includes('central') || clean.includes('مركزية')) return 'central';
  if (clean === 'admin' || clean.includes('admin') || clean.includes('إدارة')) return 'admin';
  if (clean === 'logistics' || clean.includes('logistics') || clean.includes('لوجستية')) return 'logistics';
  if (clean === 'tankers' || clean.includes('tankers') || clean.includes('حوضيات')) return 'tankers';
  if (clean === 'private_transport' || clean.includes('private') || clean.includes('أهلي')) return 'private_transport';
  if (clean === 'performance' || clean.includes('performance') || clean.includes('أداء') || clean.includes('جودة')) return 'performance';
  if (clean === 'director_office' || clean === 'office_unit' || clean.includes('office') || clean.includes('مكتب')) return 'director_office';
  return clean || 'branch';
}

function resolveCanonicalDept(deptId?: string, deptName?: string): { id: string; name: string } {
  const matched = findMorningDivision(deptId || '') || findMorningDivision(deptName || '');
  if (matched) {
    return { id: matched.id, name: matched.name };
  }
  const fallbackId = getDepartmentCollectionPrefix(deptId || deptName || '');
  const matchedByPrefix = findMorningDivision(fallbackId);
  if (matchedByPrefix) {
    return { id: matchedByPrefix.id, name: matchedByPrefix.name };
  }
  return {
    id: (deptId || 'admin').trim(),
    name: (deptName || deptId || 'الشعبة').trim(),
  };
}

function getTimestampMillis(val: any): number {
  if (!val) return 0;
  try {
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const t = new Date(val).getTime();
      return isNaN(t) ? 0 : t;
    }
    if (typeof val?.toDate === 'function') {
      return val.toDate().getTime();
    }
    const sec = val?._seconds ?? val?.seconds;
    if (typeof sec === 'number') {
      return sec > 1e11 ? sec : sec * 1000;
    }
  } catch {}
  return 0;
}

function pickNewerStatus(existing: any, incoming: any): any {
  if (!existing) return incoming;
  if (!incoming) return existing;
  const tExisting = Math.max(
    getTimestampMillis(existing.updatedAt),
    getTimestampMillis(existing.lastModifiedAt),
    getTimestampMillis(existing.submittedAt)
  );
  const tIncoming = Math.max(
    getTimestampMillis(incoming.updatedAt),
    getTimestampMillis(incoming.lastModifiedAt),
    getTimestampMillis(incoming.submittedAt)
  );
  const modExisting = Number(existing.modificationCount) || 0;
  const modIncoming = Number(incoming.modificationCount) || 0;
  if (tIncoming > tExisting) return incoming;
  if (tExisting > tIncoming) return existing;
  if (modIncoming >= modExisting) return incoming;
  return existing;
}

async function persistStatusToStorage(date: string, canonicalDeptId: string, payload: any) {
  if (!hasAdminCredentials()) return;
  try {
    const storage = getAdminStorage();
    const bucket = storage.bucket();

    // 1. حفظ ملف الشعبة الفردي
    const deptFile = bucket.file(`public/morning_status/${date}/${canonicalDeptId}.json`);
    await deptFile.save(JSON.stringify(payload), {
      contentType: 'application/json',
      resumable: false,
      metadata: {
        cacheControl: 'no-store, no-cache, must-revalidate',
      },
    });

    // 2. تحديث الملف التجميعي لليوم _all.json لسرعة الجلب الفوري
    const allFile = bucket.file(`public/morning_status/${date}/_all.json`);
    let allMap: Record<string, any> = {};
    try {
      const [exists] = await allFile.exists();
      if (exists) {
        const [buf] = await allFile.download();
        const parsed = JSON.parse(buf.toString('utf-8'));
        if (parsed && typeof parsed === 'object') {
          allMap = parsed;
        }
      }
    } catch {}

    allMap[canonicalDeptId] = pickNewerStatus(allMap[canonicalDeptId], payload);

    // دمج أي مواقف أخرى موجودة في الذاكرة لنفس التاريخ
    const mem = getMemoryStore();
    for (const [k, v] of Array.from(mem.byDocId.entries())) {
      if (k.startsWith(`${date}_`) && v && v.departmentId) {
        allMap[v.departmentId] = pickNewerStatus(allMap[v.departmentId], v);
      }
    }

    await allFile.save(JSON.stringify(allMap), {
      contentType: 'application/json',
      resumable: false,
      metadata: {
        cacheControl: 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (err: any) {
    console.warn('Storage persist morning status notice:', err?.message);
  }
}

async function loadDivisionStatusFromStorage(date: string, canonicalDeptId: string): Promise<any | null> {
  if (!hasAdminCredentials()) return null;
  try {
    const storage = getAdminStorage();
    const bucket = storage.bucket();
    const file = bucket.file(`public/morning_status/${date}/${canonicalDeptId}.json`);
    const [exists] = await file.exists();
    if (!exists) return null;
    const [buf] = await file.download();
    return JSON.parse(buf.toString('utf-8'));
  } catch {
    return null;
  }
}

async function loadAllStatusesFromStorage(date: string): Promise<Record<string, any>> {
  const map: Record<string, any> = {};
  if (!hasAdminCredentials()) return map;
  try {
    const storage = getAdminStorage();
    const bucket = storage.bucket();

    try {
      const allFile = bucket.file(`public/morning_status/${date}/_all.json`);
      const [exists] = await allFile.exists();
      if (exists) {
        const [buf] = await allFile.download();
        const parsed = JSON.parse(buf.toString('utf-8'));
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            if (v && typeof v === 'object') {
              map[k] = v;
            }
          });
        }
      }
    } catch {}

    // فحص ملفات الشعب الـ 10 بالتوازي لضمان التقاط أي ملف رُفع مباشرة من المتصفح عبر Client Storage SDK
    await Promise.all(
      MORNING_STATUS_DIVISIONS.map(async (div) => {
        try {
          const f = bucket.file(`public/morning_status/${date}/${div.id}.json`);
          const [ex] = await f.exists();
          if (ex) {
            const [buf] = await f.download();
            const item = JSON.parse(buf.toString('utf-8'));
            if (item && typeof item === 'object') {
              map[div.id] = pickNewerStatus(map[div.id], item);
            }
          }
        } catch {}
      })
    );
  } catch {}
  return map;
}

/**
 * مسار خادم لحفظ واعتماد وتحديث الموقف الصباحي اليومي لكافة الشعب والوحدات.
 * يدعم كلاً من:
 * 1) الذاكرة الفورية للخادم (In-Memory Store)
 * 2) سحابة Firebase Storage (مفتوحة الصلاحية 100%)
 * 3) قناة المزامنة اللحظية في Firestore (`developer_chats/__morning_status_hub__/messages`) المفتوحة لكافة المسجلين `isSignedIn()`
 * 4) مجموعات Firestore المركزية والفرعية (`daily_morning_status` و `*_morning_status` و `central_employee_records`)
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    let callerUid = '';
    let callerName = '';

    let adminAuth: ReturnType<typeof getAdminAuth> | null = null;
    let adminDb: ReturnType<typeof getAdminDb> | null = null;
    if (hasAdminCredentials()) {
      try {
        adminAuth = getAdminAuth();
        adminDb = getAdminDb();
      } catch (_) {}
    }

    if (token && adminAuth) {
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        callerUid = decoded.uid || '';
        callerName = decoded.name || decoded.email || '';
      } catch (tokenErr: any) {
        console.warn('Morning status save token verification notice:', tokenErr?.message);
      }
    }

    // المعرّف الموثّق من بوابة الحماية (middleware) — لا يُعتمد على ما يرسله المتصفح
    if (!callerUid) callerUid = req.headers.get('x-opdc-uid') || '';
    if (!callerName) callerName = req.headers.get('x-opdc-email') || '';

    const body = await req.json();
    const { statusData, userProfile } = body || {};

    if (!statusData || (!statusData.departmentId && !statusData.departmentName) || !statusData.date) {
      return NextResponse.json(
        { success: false, error: 'بيانات الموقف الصباحي غير مكتملة (التاريخ ومعرف الشعبة مطلوبان).' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const { id: canonicalDeptId, name: canonicalDeptName } = resolveCanonicalDept(
      statusData.departmentId,
      statusData.departmentName
    );
    const docId = `${statusData.date}_${canonicalDeptId}`;
    const actorUid = callerUid || userProfile?.uid || statusData.dataEntryByUid || '';
    const actorName = String(
      userProfile?.name || userProfile?.displayName || callerName || statusData.dataEntryBy || 'موظف الشعبة'
    ).trim();

    // تعقيم وتنسيق سجلات الكادر مع الحفاظ على المنصب والتحصيل الدراسي ورقم البصمة من جدول الملاك
    const records = (statusData.records || []).map((r: any) => ({
      employeeId: String(r.employeeId || '').trim(),
      employeeName: String(r.employeeName || '').trim(),
      jobTitle: String(r.jobTitle || '').trim(),
      position: String(r.position || '').trim(),
      education: String(r.education || '').trim(),
      unit: String(r.unit || '').trim(),
      employmentType: String(r.employmentType || 'ملاك').trim(),
      fingerprintNumber: String(r.fingerprintNumber || '').trim(),
      status: String(r.status || 'حضور').trim(),
      notes: String(r.notes || '').trim(),
      // الحفاظ على اعتماد مدير القسم للإجازات (كان يُحذف عند كل حفظ/تعديل للموقف)
      ...(r.directorApproved && (r.status === 'إجازة' || r.status === 'مرضية')
        ? {
            directorApproved: true,
            directorApprovedAt: String(r.directorApprovedAt || ''),
            directorApprovedBy: String(r.directorApprovedBy || ''),
            directorNotes: String(r.directorNotes || ''),
            statusLabel: String(r.statusLabel || 'معتمدة بموافقة مدير القسم'),
          }
        : {}),
    }));

    const presentCount = records.filter((r: any) => r.status === 'حضور').length;
    const leaveCount = records.filter((r: any) => r.status === 'إجازة').length;
    const sickLeaveCount = records.filter((r: any) => r.status === 'مرضية').length;
    const timeOffCount = records.filter((r: any) => r.status === 'زمنية').length;
    const restCount = records.filter((r: any) => r.status === 'استراحة').length;
    const maternityCount = records.filter((r: any) => r.status === 'أمومة').length;
    const fiveYearLeaveCount = records.filter((r: any) => r.status === 'إجازة 5 سنوات').length;
    const medicalDisabilityCount = records.filter((r: any) => r.status === 'عجز طبي').length;
    const absenceCount = records.filter((r: any) => r.status === 'غياب').length;
    const missionsCount = records.filter((r: any) => r.status === 'إيفاد').length;

    const memStore = getMemoryStore();
    let existingData: any = memStore.byDocId.get(docId) || null;
    let exists = Boolean(existingData);

    if (!exists && adminDb) {
      try {
        const unifiedSnap = await adminDb
          .collection('daily_morning_status')
          .doc(statusData.date)
          .collection('departments')
          .doc(canonicalDeptId)
          .get();
        if (unifiedSnap.exists) {
          exists = true;
          existingData = unifiedSnap.data();
        }
      } catch (_) {}

      if (!exists) {
        try {
          const hubSnap = await adminDb
            .collection('developer_chats')
            .doc('morning_status_hub')
            .collection('messages')
            .doc(docId)
            .get();
          if (hubSnap.exists) {
            exists = true;
            existingData = hubSnap.data();
          }
        } catch (_) {}
      }

      if (!exists) {
        try {
          const docRef = adminDb.collection('daily_morning_status').doc(docId);
          const snap = await docRef.get();
          exists = snap.exists;
          existingData = exists ? snap.data() : null;
        } catch (_) {}
      }
    }

    if (!exists) {
      try {
        const hubClientSnap = await clientGetDoc(
          clientDoc(clientDb, 'developer_chats', 'morning_status_hub', 'messages', docId)
        );
        if (hubClientSnap.exists()) {
          exists = true;
          existingData = hubClientSnap.data();
        }
      } catch (_) {}
    }

    if (!exists) {
      try {
        const fromStorage = await loadDivisionStatusFromStorage(statusData.date, canonicalDeptId);
        if (fromStorage) {
          exists = true;
          existingData = fromStorage;
        }
      } catch (_) {}
    }

    const authenticHead = getOfficialDivisionHead(canonicalDeptId || canonicalDeptName);
    const nowIso = new Date().toISOString();

    const payload: Record<string, any> = {
      id: docId,
      date: statusData.date,
      departmentId: canonicalDeptId,
      departmentName: canonicalDeptName,
      totalStaff: records.length,
      presentCount,
      leaveCount,
      sickLeaveCount,
      timeOffCount,
      restCount,
      maternityCount,
      fiveYearLeaveCount,
      medicalDisabilityCount,
      absenceCount,
      missionsCount,
      records,
      generalNotes: String(statusData.generalNotes || '').trim(),
      updatedAt: statusData.updatedAt || nowIso,
      updatedAtIso: statusData.updatedAt || nowIso,
      clientSaveId: statusData.clientSaveId || '',
    };

    if (!exists) {
      payload.submittedBy =
        statusData.submittedBy && statusData.submittedBy.trim() ? statusData.submittedBy.trim() : authenticHead;
      payload.submittedByUid = statusData.submittedByUid || '';
      payload.dataEntryBy =
        statusData.dataEntryBy && statusData.dataEntryBy.trim() ? statusData.dataEntryBy.trim() : actorName;
      payload.dataEntryByUid = actorUid;
      payload.isSubmitted = true;
      payload.isModified = false;
      payload.modificationCount = 0;
      payload.submittedAt = statusData.submittedAt || nowIso;
    } else {
      const oldHead = existingData?.submittedBy || '';
      const isOldHeadTransferred = oldHead === 'محمد خالد هلال' || !oldHead;
      payload.submittedBy =
        statusData.submittedBy && statusData.submittedBy.trim() && statusData.submittedBy !== oldHead
          ? statusData.submittedBy.trim()
          : isOldHeadTransferred
          ? authenticHead
          : oldHead;
      payload.submittedByUid = statusData.submittedByUid || existingData?.submittedByUid || '';
      payload.dataEntryBy =
        statusData.dataEntryBy && statusData.dataEntryBy.trim()
          ? statusData.dataEntryBy.trim()
          : existingData?.dataEntryBy || actorName;
      payload.dataEntryByUid = statusData.dataEntryByUid || existingData?.dataEntryByUid || actorUid;
      payload.submittedAt =
        typeof existingData?.submittedAt === 'string'
          ? existingData.submittedAt
          : existingData?.submittedAt?.toDate?.()
          ? existingData.submittedAt.toDate().toISOString()
          : nowIso;
      payload.lastModifiedBy = actorName;
      payload.lastModifiedByUid = actorUid;
      payload.isSubmitted = true;
      payload.isModified = true;
      payload.modificationCount = (Number(existingData?.modificationCount) || 0) + 1;
      payload.lastModifiedAt = nowIso;
    }

    // 0. حفظ فوري في ذاكرة الخادم + جدولة سحابة Firebase Storage في الخلفية دون تعطيل الاستجابة
    memStore.byDocId.set(docId, payload);
    persistStatusToStorage(statusData.date, canonicalDeptId, payload).catch((e: any) => {
      console.warn('Storage persist background notice:', e?.message);
    });

    const branchPrefix = getDepartmentCollectionPrefix(canonicalDeptId);
    const branchColName = `${branchPrefix}_morning_status`;

    // تتبع نجاح الكتابة الفعلية في المسار الموحد الدائم (مصدر الحقيقة)
    let primaryWritten = false;
    let primaryWriteError = '';

    // 1. الكتابة عبر Admin SDK إن وجد (بما فيها قناة المزامنة المفتوحة __morning_status_hub__)
    if (adminDb) {
      try {
        await adminDb
          .collection('developer_chats')
          .doc('morning_status_hub')
          .collection('messages')
          .doc(docId)
          .set(payload, { merge: true })
          .catch(() => {});

        const adminPayload = {
          ...payload,
          updatedAt: FieldValue.serverTimestamp(),
        };
        // 1. مسار الوثيقة التقليدي
        await adminDb.collection('daily_morning_status').doc(docId).set(adminPayload, { merge: true }).catch(() => {});
        // 2. المسار الموحد الدائم: daily_morning_status/{YYYY-MM-DD}/departments/{department_id}
        await adminDb
          .collection('daily_morning_status')
          .doc(statusData.date)
          .collection('departments')
          .doc(canonicalDeptId)
          .set(adminPayload, { merge: true })
          .then(() => {
            primaryWritten = true;
          })
          .catch((e: any) => {
            primaryWriteError = e?.message || String(e);
          });
        // 3. وثيقة التاريخ الأب
        await adminDb
          .collection('daily_morning_status')
          .doc(statusData.date)
          .set(
            {
              date: statusData.date,
              updatedAt: FieldValue.serverTimestamp(),
              lastDepartmentId: canonicalDeptId,
            },
            { merge: true }
          )
          .catch(() => {});
        // 4. مجموعات الشعب والمجاميع التاريخية
        await adminDb.collection(branchColName).doc(docId).set(adminPayload, { merge: true }).catch(() => {});
        await adminDb.collection(`${branchPrefix}_daily_morning_status`).doc(docId).set(adminPayload, { merge: true }).catch(() => {});
        await adminDb
          .collection('central_employee_records')
          .doc(`division_morning_status_${docId}`)
          .set(
            {
              ...adminPayload,
              id: `division_morning_status_${docId}`,
              type: 'division_morning_status',
              morningStatusDate: statusData.date,
            },
            { merge: true }
          )
          .catch(() => {});
        await adminDb
          .collection('employee_records')
          .doc(`division_morning_status_${docId}`)
          .set(
            {
              ...adminPayload,
              id: `division_morning_status_${docId}`,
              type: 'division_morning_status',
              morningStatusDate: statusData.date,
            },
            { merge: true }
          )
          .catch(() => {});
      } catch (adminSetErr) {
        console.warn('adminDb set notice:', adminSetErr);
      }
    }

    // 2. الكتابة المباشرة عبر Client SDK (بما فيها developer_chats/__morning_status_hub__/messages)
    try {
      await clientSetDoc(
        clientDoc(clientDb, 'developer_chats', 'morning_status_hub', 'messages', docId),
        payload,
        { merge: true }
      ).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, branchColName, docId), payload, { merge: true }).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, `${branchPrefix}_daily_morning_status`, docId), payload, { merge: true }).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, 'daily_morning_status', docId), payload, { merge: true }).catch(() => {});
      // المسار الموحد الدائم: daily_morning_status/{date}/departments/{id}
      if (!primaryWritten) {
        await clientSetDoc(
          clientDoc(clientDb, 'daily_morning_status', statusData.date, 'departments', canonicalDeptId),
          payload,
          { merge: true }
        )
          .then(() => {
            primaryWritten = true;
          })
          .catch((e: any) => {
            primaryWriteError = e?.message || String(e);
          });
      }
      // وثيقة التاريخ الأب
      await clientSetDoc(
        clientDoc(clientDb, 'daily_morning_status', statusData.date),
        { date: statusData.date, updatedAt: nowIso, lastDepartmentId: canonicalDeptId },
        { merge: true }
      ).catch(() => {});
      await clientSetDoc(
        clientDoc(clientDb, 'central_employee_records', `division_morning_status_${docId}`),
        {
          ...payload,
          id: `division_morning_status_${docId}`,
          type: 'division_morning_status',
          morningStatusDate: statusData.date,
        },
        { merge: true }
      ).catch(() => {});
      await clientSetDoc(
        clientDoc(clientDb, 'employee_records', `division_morning_status_${docId}`),
        {
          ...payload,
          id: `division_morning_status_${docId}`,
          type: 'division_morning_status',
          morningStatusDate: statusData.date,
        },
        { merge: true }
      ).catch(() => {});
    } catch (clientWriteErr) {
      console.warn('clientDb write notice:', clientWriteErr);
    }

    // لا نُعلن النجاح إلا بعد التأكد من كتابة الموقف فعلياً في Firestore
    if (!primaryWritten) {
      memStore.byDocId.delete(docId);
      const reason = adminDb
        ? primaryWriteError || 'تعذر الكتابة عبر Admin SDK'
        : `بيانات اعتماد firebase-admin غير مضبوطة على الخادم (FIREBASE_ADMIN_CLIENT_EMAIL / FIREBASE_ADMIN_PRIVATE_KEY)${primaryWriteError ? ' — ' + primaryWriteError : ''}`;
      return NextResponse.json(
        { success: false, error: `لم يُحفظ الموقف في قاعدة البيانات: ${reason}` },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }

    // 2.5 توثيق الحدث في سجل النشاطات ومزامنة الإجازات الفردية بالخلفية دون تعطيل استجابة الخادم إطلاقاً
    (async () => {
      try {
      const isNew = !exists;
      const modCount = Number(payload.modificationCount) || (isNew ? 0 : 1);
      const actionTitle = isNew ? 'إرسال الموقف الصباحي للشعبة' : 'تعديل الموقف الصباحي للشعبة';
      const statsSummary = `الكادر: ${records.length} موظفاً (حضور: ${presentCount}، إجازات: ${leaveCount}، مرضية: ${sickLeaveCount}، زمنية: ${timeOffCount}، استراحة: ${restCount}، غياب: ${absenceCount}، إيفاد: ${missionsCount})`;
      const notesSummary = statusData.generalNotes ? ` - ملاحظات: ${statusData.generalNotes}` : '';
      const detailsText = isNew
        ? `تم اعتماد وإرسال الموقف الصباحي لشعبة (${canonicalDeptName}) لتاريخ (${statusData.date}). مدخل البيانات: (${actorName})، مسؤول الشعبة المعتمد: (${payload.submittedBy}) - ${statsSummary}${notesSummary}`
        : `تم حفظ وتعديل الموقف الصباحي لشعبة (${canonicalDeptName}) لتاريخ (${statusData.date}) [تعديل رقم ${modCount}]. المعدل: (${actorName})، مسؤول الشعبة المعتمد: (${payload.submittedBy}) - ${statsSummary}${notesSummary}`;

      const logRecord: Record<string, any> = {
        action: actionTitle,
        activity: actionTitle,
        details: detailsText,
        userName: actorName,
        name: actorName,
        performedBy: actorName,
        department: canonicalDeptName,
        departmentId: canonicalDeptId,
        category: 'موقف صباحي ودوام',
        type: 'morning_status',
        module: 'موقف صباحي ودوام',
        morningStatusDate: statusData.date,
        date: statusData.date,
        totalStaff: records.length,
        presentCount,
        leaveCount,
        sickLeaveCount,
        timeOffCount,
        restCount,
        absenceCount,
        missionsCount,
        isModified: !isNew,
        modificationCount: modCount,
        generalNotes: String(statusData.generalNotes || '').trim(),
        dataEntryBy: actorName,
        submittedBy: payload.submittedBy,
        uid: actorUid,
        userId: actorUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (adminDb) {
        await adminDb.collection('activity_logs').add({
          ...logRecord,
          timestamp: FieldValue.serverTimestamp(),
        }).catch((e: any) => console.warn('adminDb activity_log error:', e));
      }
      await clientSetDoc(clientDoc(clientCollection(clientDb, 'activity_logs')), {
        ...logRecord,
        timestamp: new Date(),
      }).catch(() => {});
    } catch (logErr) {
      console.warn('Server activity_logs write notice:', logErr);
    }

    // 3. إرسال نسخة من كافة الإجازات والمرضيات والحضور والواجبات لمدير القسم والملف الشخصي ووحدة البصمة
    try {
      const getDayNameArabic = (dateStr: string): string => {
        try {
          const d = new Date(dateStr);
          return ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()] || '';
        } catch {
          return '';
        }
      };

      if (!memStore.recordsByDate.has(statusData.date)) {
        memStore.recordsByDate.set(statusData.date, new Map<string, any>());
      }
      const dateRecordMap = memStore.recordsByDate.get(statusData.date)!;

      for (const lr of records) {
        const cleanEmpKey = (lr.employeeId || lr.employeeName || '').replace(/[\s/\\.]+/g, '_');
        const targetEmployees = [lr.employeeId, cleanEmpKey, lr.employeeName].filter(Boolean);

        const isLeave = lr.status === 'إجازة' || lr.status === 'مرضية' || lr.status === 'إجازة 5 سنوات' || lr.status === 'أمومة' || lr.status === 'عجز طبي' || String(lr.status).includes('إجازة') || String(lr.status).includes('مرضية');
        if (isLeave) {
          const leaveDocId = `morning_leave_${statusData.date}_${cleanEmpKey}`;
          const isSick = lr.status === 'مرضية' || String(lr.status).includes('مرضية');
          const leaveTypeLabel = isSick ? 'إجازة مرضية' : (lr.status === 'أمومة' ? 'إجازة أمومة' : (lr.status === 'إجازة 5 سنوات' ? 'إجازة 5 سنوات' : 'إجازة اعتيادية'));

          let existingLeave: any = dateRecordMap.get(leaveDocId) || null;
          if (!existingLeave && adminDb) {
            try {
              const prevSnap = await adminDb.collection('central_employee_records').doc(leaveDocId).get();
              if (prevSnap.exists) existingLeave = prevSnap.data();
            } catch (_) {}
          }
          if (!existingLeave) {
            try {
              const prevHubSnap = await clientGetDoc(
                clientDoc(clientDb, 'developer_chats', 'morning_status_records', 'messages', leaveDocId)
              );
              if (prevHubSnap.exists()) existingLeave = prevHubSnap.data();
            } catch (_) {}
          }

          const isAlreadyDecided =
            existingLeave?.stage === 'completed' ||
            existingLeave?.status === 'approved' ||
            existingLeave?.status === 'approved_by_director' ||
            Boolean(existingLeave?.directorApproved);

          if (isAlreadyDecided) {
            lr.directorApproved = true;
            lr.directorApprovedAt = existingLeave.decidedAt || existingLeave.approvedAt;
            lr.directorApprovedBy = existingLeave.decidedBy || existingLeave.approvedBy;
            lr.directorNotes = existingLeave.directorNotes || '';
            lr.statusLabel = 'معتمدة بموافقة مدير القسم';
          }

          const leavePayload: Record<string, any> = {
            id: leaveDocId,
            type: isSick ? 'sick_leaves' : 'leaves',
            subType: 'leaves',
            leaveType: leaveTypeLabel,
            title: `طلب إجازة (${leaveTypeLabel}) - ${lr.employeeName}`,
            details:
              lr.notes ||
              (lr.status === 'مرضية'
                ? 'إجازة مرضية رسمية مرسلة ومثبتة ضمن الموقف الصباحي للشعبة'
                : 'طلب إجازة رسمي مرسل ومثبت ضمن الموقف الصباحي للشعبة'),
            startDate: statusData.date,
            endDate: statusData.date,
            daysCount: '1',
            circumstances: lr.notes || 'عائلية / خاصة (مرسلة بالموقف الصباحي)',
            startDayName: getDayNameArabic(statusData.date),
            endDayName: getDayNameArabic(statusData.date),
            employeeName: lr.employeeName,
            employeeId: lr.employeeId || '',
            jobTitle: lr.jobTitle || '',
            unit: lr.unit || '',
            department: canonicalDeptName || '',
            departmentId: canonicalDeptId || '',
            date: statusData.date,
            morningStatusDate: statusData.date,
            notes: lr.notes || 'مرسلة ضمن الموقف الصباحي اليومي',
            source: 'morning_status',
            sourceLabel: 'الموقف الصباحي اليومي (وحدة البصمة)',
            submittedBy: payload.submittedBy || 'مسؤول الشعبة',
            submittedBySupervisor: true,
            forwardedToDirector: true,
            visibleToAdmin: true,
            isCentral: true,
            targetEmployees,
            updatedAt: nowIso,
            timestamp: nowIso,
            branchHeadNotes: 'معتمدة ومحالة ضمن الموقف الصباحي للشعبة إلى الإدارة ووحدة البصمة ومدير القسم للموافقة',
            ...(isAlreadyDecided
              ? {
                  stage: existingLeave.stage || 'completed',
                  status: existingLeave.status || 'approved_by_director',
                  statusLabel: existingLeave.statusLabel || 'معتمدة بموافقة مدير القسم',
                  directorApproved: true,
                  directorNotes: existingLeave.directorNotes || '',
                  decidedBy: existingLeave.decidedBy || 'مدير القسم',
                  decidedAt: existingLeave.decidedAt || nowIso,
                }
              : {
                  stage: 'director_review',
                  status: 'forwarded_to_director',
                  statusLabel: 'موافقة مسؤول الشعبة (تمت بالموقف الصباحي) - بانتظار موافقة مدير القسم',
                  directorApproved: false,
                }),
          };

          dateRecordMap.set(leaveDocId, leavePayload);

          if (adminDb) {
            try {
              await adminDb
                .collection('developer_chats')
                .doc('morning_status_records')
                .collection('messages')
                .doc(leaveDocId)
                .set(leavePayload, { merge: true })
                .catch(() => {});
              await adminDb.collection('central_employee_records').doc(leaveDocId).set(leavePayload, { merge: true }).catch(() => {});
              await adminDb.collection('employee_records').doc(leaveDocId).set(leavePayload, { merge: true }).catch(() => {});
            } catch (_) {}
          }
          try {
            await clientSetDoc(
              clientDoc(clientDb, 'developer_chats', 'morning_status_records', 'messages', leaveDocId),
              leavePayload,
              { merge: true }
            ).catch(() => {});
            await clientSetDoc(clientDoc(clientDb, 'central_employee_records', leaveDocId), leavePayload, { merge: true }).catch(() => {});
            await clientSetDoc(clientDoc(clientDb, 'employee_records', leaveDocId), leavePayload, { merge: true }).catch(() => {});
          } catch (_) {}
        } else {
          let recType = '';
          let recTitle = '';
          let recDetails = '';

          if (lr.status === 'حضور') {
            recType = 'attendance';
            recTitle = `حضور دوام رسمي - ${statusData.date}`;
            recDetails = `حضور رسمي مثبت ضمن الموقف الصباحي لشعبة (${canonicalDeptName || ''})`;
          } else if (lr.status === 'إيفاد') {
            recType = 'missions';
            recTitle = `إيفاد عمل رسمي - ${lr.notes || lr.employeeName}`;
            recDetails = lr.notes || 'إيفاد عمل رسمي مسجل ومثبت ضمن الموقف الصباحي';
          } else if (lr.status === 'واجب عمل') {
            recType = 'work_duties';
            recTitle = `واجب عمل رسمي - ${lr.notes || lr.employeeName}`;
            recDetails = lr.notes || 'واجب عمل رسمي مسجل ومثبت ضمن الموقف الصباحي';
          } else if (lr.status === 'زمنية') {
            recType = 'time_offs';
            recTitle = `إجازة زمنية جزئية - ${lr.notes || statusData.date}`;
            recDetails = lr.notes || 'إجازة زمنية جزئية مسجلة ضمن الموقف الصباحي';
          } else if (lr.status === 'غياب') {
            recType = 'absences';
            recTitle = `غياب عن الدوام - ${statusData.date}`;
            recDetails = lr.notes || 'غياب مسجل ومثبت ضمن الموقف الصباحي للشعبة';
          }

          if (recType) {
            const recDocId = `morning_${recType}_${statusData.date}_${cleanEmpKey}`;
            const dailyPayload: Record<string, any> = {
              id: recDocId,
              type: recType,
              title: recTitle,
              details: recDetails,
              date: statusData.date,
              dutyDate: statusData.date,
              dutyLocation: lr.notes || (recType === 'missions' ? 'إيفاد خارجي' : ''),
              employeeName: lr.employeeName,
              employeeId: lr.employeeId || '',
              jobTitle: lr.jobTitle || '',
              unit: lr.unit || '',
              department: canonicalDeptName || '',
              departmentId: canonicalDeptId || '',
              notes: lr.notes || '',
              source: 'morning_status',
              sourceLabel: 'الموقف الصباحي اليومي (وحدة البصمة)',
              submittedBy: payload.submittedBy || 'مسؤول الشعبة',
              isCentral: true,
              visibleToAdmin: true,
              targetEmployees,
              status: 'approved',
              updatedAt: nowIso,
              timestamp: nowIso,
            };

            dateRecordMap.set(recDocId, dailyPayload);

            if (adminDb) {
              try {
                await adminDb
                  .collection('developer_chats')
                  .doc('morning_status_records')
                  .collection('messages')
                  .doc(recDocId)
                  .set(dailyPayload, { merge: true })
                  .catch(() => {});
                await adminDb.collection('central_employee_records').doc(recDocId).set(dailyPayload, { merge: true }).catch(() => {});
                await adminDb.collection('employee_records').doc(recDocId).set(dailyPayload, { merge: true }).catch(() => {});
              } catch (_) {}
            }
            try {
              await clientSetDoc(
                clientDoc(clientDb, 'developer_chats', 'morning_status_records', 'messages', recDocId),
                dailyPayload,
                { merge: true }
              ).catch(() => {});
              await clientSetDoc(clientDoc(clientDb, 'central_employee_records', recDocId), dailyPayload, { merge: true }).catch(() => {});
              await clientSetDoc(clientDoc(clientDb, 'employee_records', recDocId), dailyPayload, { merge: true }).catch(() => {});
            } catch (_) {}
          }
        }
      }
    } catch (serverLeaveErr) {
      console.warn('Server sync morning status records notice:', serverLeaveErr);
    }
  })();

    return NextResponse.json(
      {
        success: true,
        verified: true,
        docId,
        departmentId: canonicalDeptId,
        isNewSubmission: !exists,
        submittedAt: payload.submittedAt,
        savedAt: nowIso,
        recordsCount: records.length,
        clientSaveId: payload.clientSaveId || '',
        data: payload,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('API /api/morning-status/save error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'حدث خطأ في الخادم أثناء حفظ الموقف الصباحي' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

function serializeMorningDoc(docSnap: any) {
  if (!docSnap) return null;
  if (typeof docSnap.exists === 'boolean' && !docSnap.exists) return null;
  if (typeof docSnap.exists === 'function' && !docSnap.exists()) return null;
  const raw = typeof docSnap.data === 'function' ? docSnap.data() : docSnap;
  if (!raw) return null;
  const data = raw.statusData && typeof raw.statusData === 'object' ? raw.statusData : raw;

  const formatTs = (ts: any) => {
    if (!ts) return undefined;
    if (typeof ts === 'string') return ts;
    if (typeof ts?.toDate === 'function') return ts.toDate().toISOString();
    if (ts?._seconds || ts?.seconds) return new Date((ts._seconds || ts.seconds) * 1000).toISOString();
    return ts;
  };

  const { id: canonicalDeptId, name: canonicalDeptName } = resolveCanonicalDept(
    data.departmentId,
    data.departmentName
  );

  return {
    ...data,
    id: data.id || docSnap.id || `${data.date}_${canonicalDeptId}`,
    departmentId: canonicalDeptId,
    departmentName: data.departmentName || canonicalDeptName,
    submittedAt: formatTs(data.submittedAt),
    updatedAt: formatTs(data.updatedAt),
    lastModifiedAt: formatTs(data.lastModifiedAt),
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const departmentId = searchParams.get('departmentId');

    if (!date) {
      return NextResponse.json(
        { success: false, error: 'معلمة التاريخ date مطلوبة' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const memStore = getMemoryStore();
    let adminDb: ReturnType<typeof getAdminDb> | null = null;
    if (hasAdminCredentials()) {
      try {
        adminDb = getAdminDb();
      } catch (_) {}
    }

    if (departmentId) {
      const { id: canonicalDeptId } = resolveCanonicalDept(departmentId);
      const docId = `${date}_${canonicalDeptId}`;
      const branchCol = `${getDepartmentCollectionPrefix(canonicalDeptId)}_morning_status`;

      let best: any = memStore.byDocId.get(docId) || null;

      // فحص Firebase Storage
      const fromStorage = await loadDivisionStatusFromStorage(date, canonicalDeptId);
      if (fromStorage) {
        best = pickNewerStatus(best, serializeMorningDoc(fromStorage));
      }

      if (adminDb) {
        try {
          const unifiedSnap = await adminDb
            .collection('daily_morning_status')
            .doc(date)
            .collection('departments')
            .doc(canonicalDeptId)
            .get();
          if (unifiedSnap.exists) {
            best = pickNewerStatus(best, serializeMorningDoc(unifiedSnap));
          }
          const hubSnap = await adminDb
            .collection('developer_chats')
            .doc('morning_status_hub')
            .collection('messages')
            .doc(docId)
            .get();
          if (hubSnap.exists) {
            best = pickNewerStatus(best, serializeMorningDoc(hubSnap));
          }
          const snap = await adminDb.collection('daily_morning_status').doc(docId).get();
          if (snap.exists) {
            best = pickNewerStatus(best, serializeMorningDoc(snap));
          }
          const branchSnap = await adminDb.collection(branchCol).doc(docId).get();
          if (branchSnap.exists) {
            best = pickNewerStatus(best, serializeMorningDoc(branchSnap));
          }
        } catch (_) {}
      }

      try {
        const uSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', date, 'departments', canonicalDeptId));
        if (uSnap.exists()) best = pickNewerStatus(best, serializeMorningDoc(uSnap));
      } catch (_) {}

      try {
        const hubClientSnap = await clientGetDoc(
          clientDoc(clientDb, 'developer_chats', 'morning_status_hub', 'messages', docId)
        );
        if (hubClientSnap.exists()) {
          best = pickNewerStatus(best, serializeMorningDoc(hubClientSnap));
        }
      } catch (_) {}

      try {
        const clientSnap = await clientGetDoc(clientDoc(clientDb, branchCol, docId));
        if (clientSnap.exists()) {
          best = pickNewerStatus(best, serializeMorningDoc(clientSnap));
        }
        const rootSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', docId));
        if (rootSnap.exists()) {
          best = pickNewerStatus(best, serializeMorningDoc(rootSnap));
        }
      } catch (_) {}

      if (best) {
        memStore.byDocId.set(docId, best);
      }

      return NextResponse.json({ success: true, data: best }, { headers: NO_CACHE_HEADERS });
    } else {
      // جلب كافة مواقف الشعب لليوم المحدد من جميع المصادر المتاحة ودمج الأحدث
      const byDeptMap = new Map<string, any>();

      const addCandidate = (item: any) => {
        const serialized = serializeMorningDoc(item);
        if (!serialized || !serialized.departmentId) return;
        const { id: canonicalId } = resolveCanonicalDept(serialized.departmentId, serialized.departmentName);
        serialized.departmentId = canonicalId;
        const prev = byDeptMap.get(canonicalId);
        const winner = pickNewerStatus(prev, serialized);
        byDeptMap.set(canonicalId, winner);
        memStore.byDocId.set(`${date}_${canonicalId}`, winner);
      };

      // 0. من الذاكرة الفورية للخادم
      for (const [k, v] of Array.from(memStore.byDocId.entries())) {
        if (k.startsWith(`${date}_`) && v) {
          addCandidate(v);
        }
      }

      // 1. من Firebase Storage (_all.json وملفات الشعب الـ 10)
      try {
        const storageStatuses = await loadAllStatusesFromStorage(date);
        Object.values(storageStatuses).forEach((st) => addCandidate(st));
      } catch (_) {}

      const targetDivs = MORNING_STATUS_DIVISIONS.map((d) => d.id);

      // 2. من Admin SDK
      if (adminDb) {
        try {
          const unifiedAllSnap = await adminDb
            .collection('daily_morning_status')
            .doc(date)
            .collection('departments')
            .get();
          unifiedAllSnap.docs.forEach((d) => addCandidate(d));
        } catch (_) {}

        try {
          const hubSnaps = await Promise.all(
            targetDivs.map((divId) =>
              adminDb!
                .collection('developer_chats')
                .doc('morning_status_hub')
                .collection('messages')
                .doc(`${date}_${divId}`)
                .get()
                .catch(() => null)
            )
          );
          hubSnaps.forEach((d) => {
            if (d && d.exists) addCandidate(d);
          });
        } catch (_) {}

        try {
          const snap = await adminDb.collection('daily_morning_status').where('date', '==', date).get();
          snap.docs.forEach((d) => addCandidate(d));
        } catch (_) {}

        try {
          const directSnaps = await Promise.all(
            targetDivs.map((divId) =>
              adminDb!.collection('daily_morning_status').doc(`${date}_${divId}`).get().catch(() => null)
            )
          );
          directSnaps.forEach((d) => {
            if (d && d.exists) addCandidate(d);
          });
        } catch (_) {}

        for (const b of targetDivs) {
          try {
            const bDoc = await adminDb.collection(`${b}_morning_status`).doc(`${date}_${b}`).get().catch(() => null);
            if (bDoc && bDoc.exists) addCandidate(bDoc);
          } catch (_) {}
        }
      }

      // 2.5 المسار الموحد الدائم: daily_morning_status/{date}/departments
      try {
        const uSnap = await clientGetDocs(clientCollection(clientDb, 'daily_morning_status', date, 'departments'));
        uSnap.docs.forEach((d) => addCandidate(d));
      } catch (_) {}

      // 3. من قناة المزامنة المفتوحة developer_chats/__morning_status_hub__/messages عبر Client SDK
      await Promise.all(
        targetDivs.map(async (divId) => {
          const tryDocIds = [`${date}_${divId}`];
          if (divId === 'performance') tryDocIds.push(`${date}_quality`, `${date}_indep-quality`);
          if (divId === 'director_office') tryDocIds.push(`${date}_office_unit`, `${date}_office-unit`);
          if (divId === 'private_transport') tryDocIds.push(`${date}_private-transport`);
          if (divId === 'middle_euphrates') tryDocIds.push(`${date}_middle-euphrates`);

          for (const specificDocId of tryDocIds) {
            try {
              const hubSnap = await clientGetDoc(
                clientDoc(clientDb, 'developer_chats', 'morning_status_hub', 'messages', specificDocId)
              );
              if (hubSnap.exists()) {
                addCandidate(hubSnap);
                break;
              }
            } catch (_) {}
            try {
              const rootSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', specificDocId));
              if (rootSnap.exists()) {
                addCandidate(rootSnap);
                break;
              }
            } catch (_) {}
          }
        })
      );

      // 4. خطة احتياطية شاملة عبر Client SDK للمجموعات الأخرى
      for (const divId of targetDivs) {
        if (byDeptMap.has(divId)) continue;
        const specificDocId = `${date}_${divId}`;
        try {
          const centralSnap = await clientGetDoc(
            clientDoc(clientDb, 'central_employee_records', `division_morning_status_${specificDocId}`)
          );
          if (centralSnap.exists()) {
            addCandidate(centralSnap);
            continue;
          }
        } catch (_) {}

        try {
          const empSnap = await clientGetDoc(
            clientDoc(clientDb, 'employee_records', `division_morning_status_${specificDocId}`)
          );
          if (empSnap.exists()) {
            addCandidate(empSnap);
            continue;
          }
        } catch (_) {}

        try {
          const rootSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', specificDocId));
          if (rootSnap.exists()) {
            addCandidate(rootSnap);
            continue;
          }
        } catch (_) {}

        const branchPrefix = getDepartmentCollectionPrefix(divId);
        try {
          const bSnap = await clientGetDoc(clientDoc(clientDb, `${branchPrefix}_morning_status`, specificDocId));
          if (bSnap.exists()) {
            addCandidate(bSnap);
            continue;
          }
        } catch (_) {}
      }

      // 5. استعلام activity_logs لمواقف اليوم كخطة أمان إضافية
      try {
        const actSnap = await clientGetDocs(
          clientQuery(
            clientCollection(clientDb, 'activity_logs'),
            clientWhere('type', '==', 'morning_status'),
            clientWhere('morningStatusDate', '==', date)
          )
        );
        actSnap.docs.forEach((d) => {
          const actData = d.data();
          const deptId = actData.departmentId;
          if (deptId && Array.isArray(actData.records) && actData.records.length > 0) {
            addCandidate({
              id: `${date}_${deptId}`,
              date,
              departmentId: deptId,
              departmentName: actData.departmentName || actData.department || deptId,
              totalStaff: actData.totalStaff || actData.records.length,
              presentCount: actData.presentCount || 0,
              leaveCount: actData.leaveCount || 0,
              sickLeaveCount: actData.sickLeaveCount || 0,
              timeOffCount: actData.timeOffCount || 0,
              restCount: actData.restCount || 0,
              maternityCount: actData.maternityCount || 0,
              fiveYearLeaveCount: actData.fiveYearLeaveCount || 0,
              medicalDisabilityCount: actData.medicalDisabilityCount || 0,
              absenceCount: actData.absenceCount || 0,
              missionsCount: actData.missionsCount || 0,
              records: actData.records,
              generalNotes: actData.generalNotes || '',
              submittedBy: actData.submittedBy || 'مسؤول الشعبة',
              dataEntryBy: actData.dataEntryBy || actData.userName || '',
              isSubmitted: true,
              submittedAt: actData.createdAt || actData.timestamp || new Date().toISOString(),
              updatedAt: actData.createdAt || new Date().toISOString(),
            });
          }
        });
      } catch (_) {}

      const results = Array.from(byDeptMap.values());
      return NextResponse.json({ success: true, data: results }, { headers: NO_CACHE_HEADERS });
    }
  } catch (err: any) {
    console.error('GET /api/morning-status/save error:', err);
    return NextResponse.json({ success: true, data: [] }, { headers: NO_CACHE_HEADERS });
  }
}
