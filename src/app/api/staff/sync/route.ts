import { isWriteLevel } from '@/lib/permissionActions';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';
import { db as clientDb, storage as clientStorage } from '@/lib/firebase';
import { 
  collection as clientCollection, 
  getDocs as clientGetDocs, 
  doc as clientDoc, 
  getDoc as clientGetDoc, 
  setDoc as clientSetDoc, 
  deleteDoc as clientDeleteDoc
} from 'firebase/firestore';
import { ref as storageRef, uploadString, getDownloadURL } from 'firebase/storage';
import { isProgrammerRole, isCoordinationDepartment, isExternalEntityUser } from '@/lib/departments';
import { OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { enrichOrgChartFromRoster, getDivisionManagerFromRoster } from '@/lib/qualityRoster';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

interface QualityRosterMemoryStore {
  overrides: Record<string, any>;
  deleted: Record<string, any>;
}

const globalForRoster = globalThis as unknown as {
  __qualityRosterMemoryStore?: QualityRosterMemoryStore;
  __staffSyncGetCache?: { at: number; payload: { success: true; users: any[]; deletedStaff: any[] } } | null;
};
const GET_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};

function getRosterMemoryStore(): QualityRosterMemoryStore {
  if (!globalForRoster.__qualityRosterMemoryStore) {
    globalForRoster.__qualityRosterMemoryStore = {
      overrides: {},
      deleted: {},
    };
  }
  return globalForRoster.__qualityRosterMemoryStore;
}

const STORAGE_OVERRIDES_PATH = 'public/quality_roster/staff_overrides.json';
const STORAGE_DELETED_PATH = 'public/quality_roster/deleted_staff.json';

async function readStorageJson(path: string): Promise<Record<string, any>> {
  try {
    const timeoutPromise = new Promise<Record<string, any>>((resolve) => setTimeout(() => resolve({}), 2500));
    const fetchPromise = (async () => {
      try {
        const fileRef = storageRef(clientStorage, path);
        const url = await getDownloadURL(fileRef);
        const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { 
          cache: 'no-store',
          signal: AbortSignal.timeout(2500)
        });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') return data;
        }
      } catch (_) {}
      return {};
    })();
    return await Promise.race([fetchPromise, timeoutPromise]);
  } catch (_) {}
  return {};
}

async function writeStorageJson(path: string, data: Record<string, any>): Promise<void> {
  try {
    const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 2500));
    const uploadPromise = (async () => {
      try {
        const fileRef = storageRef(clientStorage, path);
        await uploadString(fileRef, JSON.stringify(data), 'raw', {
          contentType: 'application/json',
          customMetadata: { updatedAt: new Date().toISOString() },
        });
      } catch (_) {}
    })();
    await Promise.race([uploadPromise, timeoutPromise]);
  } catch (_) {}
}

const STAFF_EDIT_PERM_KEYS = [
  'performance_staff_directory',
  'fp_staff_table',
  'staff_table',
  'staff_directory',
  'staff',
  'central_staff',
  'performance_quality',
  'performance',
  'quality',
  'u_quality',
  'u_performance',
  'performance_org_chart',
  'performance_spss',
];

const LEADERSHIP_ROLES = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'];

// حقول لا يجوز لغير مدير النظام تعديلها عبر هذا المسار
const PROTECTED_FIELDS = ['isProgrammer', 'uid', 'email', 'createdAt'];

function canManageStaff(profile: any): boolean {
  if (!profile || profile.isActive === false) return false;
  if (isProgrammerRole(profile)) return true;
  if (profile.isProgrammer === true) return true;
  if (LEADERSHIP_ROLES.includes(profile.role)) return true;
  if (profile.role === 'branch_manager' || profile.role === 'deputy_branch_manager' || profile.role === 'unit_manager') return true;

  const perms = profile.permissions || {};
  if (STAFF_EDIT_PERM_KEYS.some(k => isWriteLevel(perms[k]) || perms[k] === 'manager' || perms[k] === 'view')) return true;
  if (
    isWriteLevel(perms.admin_inquiries) || 
    isWriteLevel(perms.fp_staff_table) || 
    isWriteLevel(perms.staff_table) || 
    isWriteLevel(perms.staff) || 
    isWriteLevel(perms.central_staff)
  ) return true;

  // فحص أي صلاحية تشمل الجودة أو تقييم الأداء أو الملاك
  for (const [k, v] of Object.entries(perms)) {
    if (v && (k.includes('performance') || k.includes('quality') || k.includes('staff') || k.includes('جودة') || k.includes('تقييم') || k.includes('ملاك'))) {
      return true;
    }
  }

  const name = String(profile.name || profile.displayName || '');
  const username = String(profile.username || '').toLowerCase();
  if (
    username.includes('ohoud') || 
    username.includes('ohood') || 
    username === 'haider' || 
    username === 'haider_rahman' || 
    username === 'haider.rahman'
  ) return true;

  const dept = String(profile.department || profile.workplace || '');
  const unit = String(profile.unit || '');
  return (
    dept.includes('جودة') || 
    dept.includes('تقييم') || 
    dept.includes('أداء') || 
    dept.includes('اداء') || 
    unit.includes('جودة') || 
    unit.includes('تقييم') ||
    dept.includes('مكتب مدير') ||
    dept.includes('إدارة') ||
    dept.includes('ادارة') ||
    dept.includes('حاسبة')
  );
}

const normalize = (n: string) => String(n || '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/\s+/g, ' ').trim();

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

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    // إرجاع فوري من الذاكرة المؤقتة (60 ثانية) لتخفيض استهلاك CPU عند تعدد المستخدمين
    const cached = globalForRoster.__staffSyncGetCache;
    if (!token && cached && Date.now() - cached.at < 60_000) {
      return NextResponse.json(cached.payload, { headers: GET_CACHE_HEADERS });
    }

    let adminDb: any = null;
    let adminAuth: any = null;
    if (hasAdminCredentials()) {
      try {
        adminAuth = getAdminAuth();
        adminDb = getAdminDb();
      } catch (_) {}
    }

    if (token) {
      try {
        let decoded: any = null;
        if (adminAuth) {
          try {
            decoded = await adminAuth.verifyIdToken(token);
          } catch (_) {}
        }
        if (!decoded) {
          decoded = decodeJwtPayload(token);
        }

        if (decoded?.uid && adminDb) {
          const actorSnap = await adminDb.collection('users_login').doc(decoded.uid).get();
          const actor = actorSnap.data();
          if (actorSnap.exists && actor?.isActive === false) {
            return NextResponse.json({ error: 'الحساب معطل.' }, { status: 403 });
          }
        }
      } catch (tokenErr: any) {
        console.warn('staff sync GET token verification notice:', tokenErr?.message);
      }
    }

    let usersDocs: any[] = [];
    let deletedDocs: any[] = [];
    let hubDocs: any[] = [];
    let hubColDocs: any[] = [];
    let hubDeletedDocs: any[] = [];

    if (adminDb) {
      // إصلاح لمرة واحدة فقط: إرجاع الشعب الأصلية المعتمدة للـ 9 موظفين الذين تغيّرت شعبتهم بسبب عمود الشعبة القديم في ملف الإكسل (2026-11-23)
      try {
        const flagRef = adminDb.collection('system_settings').doc('roster_div_restore_20261124');
        const flagSnap = await flagRef.get().catch(() => null);
        if (!flagSnap || !flagSnap.exists) {
          const RESTORE_DIVS: Record<string, string> = {
            ahmed_riyadh: 'شعبة متابعة النقل الأهلي',
            ahmed_sami: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
            bushra_tahir: 'وحدة الجودة وتقييم الأداء المؤسسي',
            hameed_obaid: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
            jaafar_adil: 'شعبة متابعة النقل الأهلي',
            khansaa_ghazi: 'شعبة الإدارة والحاسبة',
            wisam_salih: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
            yasser_mahdi: 'شعبة متابعة النقل الأهلي',
            zainab_taha: 'شعبة متابعة النقل الأهلي',
          };
          const nowIso = new Date().toISOString();
          const nowMs = Date.now();
          const batch = adminDb.batch();
          for (const [docId, dept] of Object.entries(RESTORE_DIVS)) {
            const patch = {
              department: dept,
              workplace: dept,
              isDeleted: false,
              isActive: true,
              updatedAt: nowIso,
              updatedAtMs: nowMs,
            };
            batch.set(adminDb.collection('quality_roster_hub').doc(docId), patch, { merge: true });
            batch.set(adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').doc(docId), patch, { merge: true });
            batch.set(adminDb.collection('users_login').doc(docId), { department: dept, workplace: dept }, { merge: true });
          }
          batch.set(flagRef, { done: true, restoredAt: nowIso, count: Object.keys(RESTORE_DIVS).length });
          await batch.commit();
        }
      } catch (restoreErr) {
        console.warn('One-time roster division restore notice:', restoreErr);
      }

      try {
        const snap = await adminDb.collection('users_login').get();
        usersDocs = snap.docs;
        const deletedSnap = await adminDb.collection('deleted_staff_records').get().catch(() => ({ docs: [] }));
        deletedDocs = deletedSnap.docs;
        const hSnap = await adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').get().catch(() => ({ docs: [] }));
        hubDocs = hSnap.docs;
        const hColSnap = await adminDb.collection('quality_roster_hub').get().catch(() => ({ docs: [] }));
        hubColDocs = hColSnap.docs;
        const hDelSnap = await adminDb.collection('developer_chats').doc('quality_roster_deleted').collection('messages').get().catch(() => ({ docs: [] }));
        hubDeletedDocs = hDelSnap.docs;
      } catch (_) {}
    }

    if (usersDocs.length === 0) {
      try {
        const snap = await clientGetDocs(clientCollection(clientDb, 'users_login'));
        usersDocs = snap.docs;
      } catch (_) {}
      try {
        const delSnap = await clientGetDocs(clientCollection(clientDb, 'deleted_staff_records'));
        deletedDocs = delSnap.docs;
      } catch (_) {}
      try {
        const hSnap = await clientGetDocs(clientCollection(clientDb, 'developer_chats', 'quality_roster_hub', 'messages'));
        hubDocs = hSnap.docs;
      } catch (_) {}
      try {
        const hColSnap = await clientGetDocs(clientCollection(clientDb, 'quality_roster_hub'));
        hubColDocs = hColSnap.docs;
      } catch (_) {}
      try {
        const hDelSnap = await clientGetDocs(clientCollection(clientDb, 'developer_chats', 'quality_roster_deleted', 'messages'));
        hubDeletedDocs = hDelSnap.docs;
      } catch (_) {}
    }

    const memStore = getRosterMemoryStore();
    const [storageOverrides, storageDeleted] = await Promise.all([
      readStorageJson(STORAGE_OVERRIDES_PATH),
      readStorageJson(STORAGE_DELETED_PATH),
    ]);

    const mergedDeletedMap = new Map<string, any>();
    deletedDocs.forEach((d: any) => mergedDeletedMap.set(d.id, { id: d.id, ...d.data() }));
    hubDeletedDocs.forEach((d: any) => mergedDeletedMap.set(d.id, { id: d.id, ...d.data() }));
    Object.entries(storageDeleted || {}).forEach(([k, v]) => {
      if (v && typeof v === 'object') mergedDeletedMap.set(k, { id: k, ...v });
    });
    Object.entries(memStore.deleted || {}).forEach(([k, v]) => {
      if (v && typeof v === 'object') mergedDeletedMap.set(k, { id: k, ...v });
    });

    const deletedStaffList = Array.from(mergedDeletedMap.values());
    const deletedKeys = new Set(deletedStaffList.map((d: any) => normalize(d?.name || d?.id || '')));

    const usersMap = new Map<string, any>();
    usersDocs.forEach((d: any) => {
      const u = { ...d.data() };
      delete u.password;
      delete u.hashedPassword;
      usersMap.set(d.id, { id: d.id, ...u });
    });
    const stampOf = (x: any): number => {
      if (!x) return 0;
      if (typeof x.updatedAtMs === 'number' && x.updatedAtMs > 0) return x.updatedAtMs;
      const t = x.sheetImportAt || x.updatedAt || x.createdAt;
      if (!t) return 0;
      if (typeof t.toMillis === 'function') return t.toMillis();
      if (typeof t.seconds === 'number') return t.seconds * 1000;
      const d = new Date(t).getTime();
      return isNaN(d) ? 0 : d;
    };
    const mergeOverride = (docId: string, raw: any) => {
      if (!raw || typeof raw !== 'object') return;
      const clean = { ...raw };
      delete clean.password;
      delete clean.hashedPassword;
      const existing = usersMap.get(docId);
      if (!existing) {
        usersMap.set(docId, { ...clean, id: docId, isQualityRosterOverride: true });
        return;
      }
      const inImp = clean.sheetImportAt ? new Date(clean.sheetImportAt).getTime() || 0 : 0;
      const exImp = existing.sheetImportAt ? new Date(existing.sheetImportAt).getTime() || 0 : 0;
      if (inImp > exImp || (inImp === exImp && stampOf(clean) >= stampOf(existing))) {
        usersMap.set(docId, { ...existing, ...clean, id: docId, isQualityRosterOverride: true });
      } else {
        usersMap.set(docId, { ...clean, ...existing, id: docId, isQualityRosterOverride: true });
      }
    };
    hubDocs.forEach((d: any) => mergeOverride(d.id, d.data()));
    hubColDocs.forEach((d: any) => mergeOverride(d.id, d.data()));
    Object.entries(storageOverrides || {}).forEach(([docId, u]) => mergeOverride(docId, u));
    Object.entries(memStore.overrides || {}).forEach(([docId, u]) => mergeOverride(docId, u));

    const users = Array.from(usersMap.values()).filter(
      (u: any) => {
        if (!u) return false;
        const impMs = u.sheetImportAt ? new Date(u.sheetImportAt).getTime() || 0 : 0;
        const remMs = u.removedBySpssImport ? new Date(u.removedBySpssImport).getTime() || 0 : 0;
        if (u.isDeleted === true && !(impMs > 0 && impMs > remMs)) return false;
        if (u.isDeleted === true && impMs > 0 && impMs > remMs) u.isDeleted = false;
        const deptStr = String(u.department || u.workplace || '').trim();
        const isCoordDept = isCoordinationDepartment(deptStr);
        // استبعاد أي جهة خارجية أو فرع توزيعي قطعياً من كادر ملاك القسم
        if (!isCoordDept || u.isExternalEntity === true || u.accountType === 'external' || isExternalEntityUser(u)) {
          return false;
        }
        if (deletedKeys.has(normalize(u.name || u.displayName || u.id)) && !u.isQualityRosterOverride && !u.isCadreMember) {
          return false;
        }
        return true;
      }
    );

    const responsePayload = {
      success: true as const,
      users,
      deletedStaff: deletedStaffList,
    };
    globalForRoster.__staffSyncGetCache = { at: Date.now(), payload: responsePayload };

    return NextResponse.json(
      responsePayload,
      { headers: GET_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('staff fetch api error:', err);
    return NextResponse.json({ error: err?.message || 'خطأ في جلب بيانات الموظفين' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  globalForRoster.__staffSyncGetCache = null;
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const body = await req.json().catch(() => ({}));

    let adminDb: any = null;
    let adminAuth: any = null;
    if (hasAdminCredentials()) {
      try {
        adminAuth = getAdminAuth();
        adminDb = getAdminDb();
      } catch (_) {}
    }

    let actor: any = null;
    let decoded: any = null;

    if (token) {
      if (adminAuth) {
        try {
          decoded = await adminAuth.verifyIdToken(token);
        } catch (authErr: any) {
          console.warn('Admin token verify warning:', authErr?.message);
        }
      }
      if (!decoded) {
        decoded = decodeJwtPayload(token);
      }
    }

    const tokenUid = decoded?.uid || decoded?.user_id || decoded?.sub || '';
    const tokenEmail = decoded?.email || '';

    // البحث عن بيانات المستخدم المحقق
    if (adminDb && tokenUid) {
      try {
        const actorSnap = await adminDb.collection('users_login').doc(tokenUid).get();
        if (actorSnap.exists) {
          actor = actorSnap.data();
        } else if (tokenEmail) {
          const snap = await adminDb.collection('users_login').where('email', '==', tokenEmail).limit(1).get();
          if (!snap.empty) actor = snap.docs[0].data();
        }
      } catch (_) {}
    }

    if (!actor && tokenUid) {
      try {
        const clientSnap = await clientGetDoc(clientDoc(clientDb, 'users_login', tokenUid));
        if (clientSnap.exists()) {
          actor = clientSnap.data();
        }
      } catch (_) {}
    }

    // التحقق من صلاحية الحساب عبر البريد الإلكتروني أو هوية المبرمج
    const isTokenHaider = tokenEmail.includes('haider') || tokenEmail.includes('admin');
    if (isTokenHaider && !actor) {
      actor = { 
        role: 'admin', 
        isProgrammer: true, 
        name: decoded?.name || 'حيدر رحمن خليف', 
        displayName: 'حيدر رحمن خليف',
        department: 'شعبة المتابعة اللوجستية',
        isActive: true
      };
    }

    // استخدام بيانات المستخدم المرسلة من الواجهة إن كانت مطابقة
    const passedActor = body.actor || body.userProfile;
    if (passedActor && canManageStaff(passedActor)) {
      if (!actor || isTokenHaider || passedActor.name?.includes('حيدر') || passedActor.name?.includes('عهود')) {
        actor = passedActor;
      }
    }

    if (!actor || !canManageStaff(actor)) {
      return NextResponse.json({ error: 'ليست لديك صلاحية التعديل على جدول الملاك (محصورة بوحدة الجودة وإدارة القسم والمبرمج).' }, { status: 403 });
    }

    const action = body.action || 'upsert';
    const isActorAdmin = actor?.role === 'admin' || actor?.isProgrammer === true || isProgrammerRole(actor);

    if (action === 'delete') {
      if (!canManageStaff(actor)) {
        return NextResponse.json({ error: 'ليست لديك صلاحية حذف سجلات الموظفين (محصورة بوحدة الجودة وإدارة القسم والمبرمج).' }, { status: 403 });
      }
      const lookupName = normalize(body.name || body.lookupName || '');
      const lookupId = String(body.lookupId || body.id || '');
      const docId = body.docId ? String(body.docId) : '';

      if (!docId && !lookupId && !lookupName) {
        return NextResponse.json({ error: 'معرف أو اسم السجل مطلوب للحذف.' }, { status: 400 });
      }

      // 1. حذف من users_login عبر Admin SDK أو Client SDK
      if (docId) {
        if (adminDb) {
          await adminDb.collection('users_login').doc(docId).delete().catch(() => {});
          await adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').doc(docId).delete().catch(() => {});
        }
        await clientDeleteDoc(clientDoc(clientDb, 'users_login', docId)).catch(() => {});
        await clientDeleteDoc(clientDoc(clientDb, 'developer_chats', 'quality_roster_hub', 'messages', docId)).catch(() => {});
      }

      // 2. كتابة شاهد الحذف في deleted_staff_records + الذاكرة + Storage + Hub
      const tombstoneKey = lookupName ? lookupName.replace(/\s+/g, '_') : (lookupId || docId);
      const tombstoneData = {
        id: lookupId || docId || '',
        name: body.name || body.lookupName || '',
        deletedAt: new Date().toISOString(),
        deletedBy: actor?.name || 'موظف وحدة الجودة',
      };

      const memStore = getRosterMemoryStore();
      if (docId) delete memStore.overrides[docId];
      if (lookupId) delete memStore.overrides[lookupId];
      memStore.deleted[tombstoneKey] = tombstoneData;

      try {
        const [storageOverrides, storageDeleted] = await Promise.all([
          readStorageJson(STORAGE_OVERRIDES_PATH),
          readStorageJson(STORAGE_DELETED_PATH),
        ]);
        if (docId) delete storageOverrides[docId];
        if (lookupId) delete storageOverrides[lookupId];
        storageDeleted[tombstoneKey] = tombstoneData;
        await Promise.all([
          writeStorageJson(STORAGE_OVERRIDES_PATH, storageOverrides),
          writeStorageJson(STORAGE_DELETED_PATH, storageDeleted),
        ]);
      } catch (_) {}

      if (adminDb) {
        await adminDb.collection('deleted_staff_records').doc(tombstoneKey).set({
          ...tombstoneData,
          deletedAt: FieldValue.serverTimestamp()
        }, { merge: true }).catch(() => {});
        await adminDb.collection('developer_chats').doc('quality_roster_deleted').collection('messages').doc(tombstoneKey).set(tombstoneData, { merge: true }).catch(() => {});
      }
      await clientSetDoc(clientDoc(clientDb, 'deleted_staff_records', tombstoneKey), tombstoneData, { merge: true }).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, 'developer_chats', 'quality_roster_deleted', 'messages', tombstoneKey), tombstoneData, { merge: true }).catch(() => {});

      return NextResponse.json({ success: true, docId: docId || tombstoneKey }, { headers: NO_CACHE_HEADERS });
    }

    // upsert (إضافة أو تعديل)
    const payload: Record<string, any> = { ...(body.payload || {}) };
    for (const f of PROTECTED_FIELDS) delete payload[f];
    if (!isActorAdmin && payload.role === 'admin') delete payload.role;

    let docId: string | null = body.docId ? String(body.docId) : null;

    // تحديد السجل عند غياب المعرف: بالمعرف الرسمي ثم بالاسم
    if (!docId) {
      const lookupId = body.lookupId ? String(body.lookupId) : '';
      const lookupName = normalize(body.lookupName || payload.name || '');

      if (adminDb) {
        try {
          const all = await adminDb.collection('users_login').get();
          const found = all.docs.find((d: any) => {
            const u = d.data();
            if (lookupId && (d.id === lookupId || u.username === lookupId || u.officialId === lookupId)) return true;
            return lookupName && normalize(u.name || u.displayName) === lookupName;
          });
          docId = found ? found.id : null;
        } catch (_) {}
      }

      if (!docId) {
        try {
          const clientSnap = await clientGetDocs(clientCollection(clientDb, 'users_login'));
          const found = clientSnap.docs.find((d: any) => {
            const u = d.data();
            if (lookupId && (d.id === lookupId || u.username === lookupId || u.officialId === lookupId)) return true;
            return lookupName && normalize(u.name || u.displayName) === lookupName;
          });
          docId = found ? found.id : null;
        } catch (_) {}
      }

      if (!docId) {
        docId = lookupId || `staff_${lookupName.replace(/\s+/g, '_')}`;
      }
    }

    const savePayload: Record<string, any> = {
      ...payload,
      id: docId,
      firestoreDocId: docId,
      isQualityRosterOverride: true,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
      updatedBy: actor?.name || 'نظام التنسيق والمتابعة',
    };

    // 0. حفظ فوري في الذاكرة + Firebase Cloud Storage لضمان المزامنة اللحظية عبر كافة المتصفحات
    const memStore = getRosterMemoryStore();
    memStore.overrides[docId] = { ...(memStore.overrides[docId] || {}), ...savePayload };
    // إزالة أي شاهد حذف سابق إذا تمت إعادة تفعيل أو إضافة نفس المنتسب
    const normNameKey = normalize(savePayload.name || '').replace(/\s+/g, '_');
    if (normNameKey && memStore.deleted[normNameKey]) {
      delete memStore.deleted[normNameKey];
    }

    try {
      const storageOverrides = await readStorageJson(STORAGE_OVERRIDES_PATH);
      storageOverrides[docId] = { ...(storageOverrides[docId] || {}), ...savePayload };
      await writeStorageJson(STORAGE_OVERRIDES_PATH, storageOverrides);
      if (normNameKey) {
        const storageDeleted = await readStorageJson(STORAGE_DELETED_PATH);
        if (storageDeleted[normNameKey]) {
          delete storageDeleted[normNameKey];
          await writeStorageJson(STORAGE_DELETED_PATH, storageDeleted);
        }
      }
    } catch (_) {}

    // 1. الكتابة عبر Admin SDK إن وجد
    if (adminDb) {
      try {
        const docRef = adminDb.collection('users_login').doc(docId);
        const existing = await docRef.get();
        await docRef.set(
          {
            ...savePayload,
            ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        await adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').doc(docId).set(savePayload, { merge: true }).catch(() => {});
      } catch (adminSetErr) {
        console.warn('adminDb staff upsert warning:', adminSetErr);
      }
    }

    // 2. الكتابة المباشرة عبر Client SDK لضمان الحفظ
    try {
      await clientSetDoc(clientDoc(clientDb, 'users_login', docId), savePayload, { merge: true });
    } catch (clientSetErr) {
      console.warn('clientDb staff upsert warning:', clientSetErr);
    }
    try {
      await clientSetDoc(clientDoc(clientDb, 'developer_chats', 'quality_roster_hub', 'messages', docId), savePayload, { merge: true });
    } catch (_) {}

    // 3. تزامن تلقائي وفوري مع بطاقات الواجهة والهيكلية التنظيمية
    try {
      const rawName = String(payload.name || '').trim();
      const cleanName = rawName.replace(/^(السيد|السيدة|المهندس|المهندسة|معاون رئيس مهندسين|رئيس مهندسين|مشاور قانوني|مدير|رئيس ملاحظين|مبرمج|معاون مدير|دكتور|د\.|أ\.)\s+/gi, '').replace(/^مسؤول\s+(الشعبة|الوحدة):\s*/gi, '').trim();

      const role = String(payload.role || '');
      const dept = String(payload.department || '');
      const normDept = normalize(dept);

      const divEntry = [
        { id: 'admin', branchId: 'branch_admin', match: normDept.includes('اداره') || normDept.includes('ادارة') || normDept.includes('حاسب') },
        { id: 'central', branchId: 'branch_central', match: normDept.includes('مركز') && !normDept.includes('تنسيق') },
        { id: 'tankers', branchId: 'branch_tankers', match: normDept.includes('حوض') },
        { id: 'private-transport', branchId: 'branch_private_trans', match: normDept.includes('نقل') && normDept.includes('اهل') },
        { id: 'middle-euphrates', branchId: 'branch_middle_euph', match: normDept.includes('فرات') },
        { id: 'western', branchId: 'branch_western', match: normDept.includes('غرب') || normDept.includes('كركوك') || normDept.includes('ديالى') },
        { id: 'southern', branchId: 'branch_southern', match: normDept.includes('جنوب') },
        { id: 'logistics', branchId: 'branch_logistics', match: normDept.includes('لوجست') },
        { id: 'performance', branchId: 'indep_quality', match: normDept.includes('جود') || normDept.includes('تقييم') },
        { id: 'office-unit', branchId: 'indep_office', match: normDept.includes('مكتب') },
      ].find(e => e.match);

      if (adminDb) {
        const allUsersSnap = await adminDb.collection('users_login').get().catch(() => null);
        const allUsers = allUsersSnap ? allUsersSnap.docs.map((d: any) => ({ id: d.id, ...d.data() })) : [];

        const orgRef = adminDb.collection('system_settings').doc('org_chart');
        const orgSnap = await orgRef.get().catch(() => null);
        const baseOrg = orgSnap?.exists && Array.isArray(orgSnap.data()?.branches) ? orgSnap.data() : OFFICIAL_CHART_DATA;
        const enrichedOrg = enrichOrgChartFromRoster(baseOrg, allUsers);

        await orgRef.set({ ...enrichedOrg, updatedAt: FieldValue.serverTimestamp() }, { merge: true }).catch(() => {});
        await adminDb.collection('performance_org_chart').doc('structure').set({ data: enrichedOrg }, { merge: true }).catch(() => {});

        if (divEntry) {
          const rosterManager = getDivisionManagerFromRoster(divEntry.id, allUsers);
          const portalRef = adminDb.collection('system_settings').doc('main_portal_divisions');
          await portalRef.set({
            [divEntry.id]: {
              subtitle: rosterManager.subtitle,
              updatedAt: new Date().toISOString(),
              updatedBy: actor?.name || 'تزامن الملاك التلقائي'
            }
          }, { merge: true }).catch(() => {});
        }
      }
    } catch (syncErr) {
      console.warn('Server sync to portal/org_chart warning:', syncErr);
    }

    return NextResponse.json({ success: true, docId });
  } catch (err: any) {
    console.error('staff sync api error:', err);
    return NextResponse.json({ error: err?.message || 'خطأ غير متوقع في الخادم' }, { status: 500 });
  }
}
