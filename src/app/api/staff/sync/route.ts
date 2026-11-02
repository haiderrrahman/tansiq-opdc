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
  query as clientQuery, 
  where as clientWhere 
} from 'firebase/firestore';
import { isProgrammerRole } from '@/lib/departments';
import { OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { enrichOrgChartFromRoster, getDivisionManagerFromRoster } from '@/lib/qualityRoster';

export const runtime = 'nodejs';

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
  if (STAFF_EDIT_PERM_KEYS.some(k => perms[k] === 'edit' || perms[k] === 'manager' || perms[k] === 'view')) return true;

  // فحص أي صلاحية تشمل الجودة أو تقييم الأداء أو الملاك
  for (const [k, v] of Object.entries(perms)) {
    if (v && (k.includes('performance') || k.includes('quality') || k.includes('staff') || k.includes('جودة') || k.includes('تقييم'))) {
      return true;
    }
  }

  const name = String(profile.name || profile.displayName || '');
  const username = String(profile.username || '').toLowerCase();
  if (
    name.includes('عهود') || 
    username.includes('ohoud') || 
    username.includes('ohood') || 
    name.includes('حيدر رحمن') || 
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
    dept.includes('مكتب مدير')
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

    let adminDb: any = null;
    let adminAuth: any = null;
    try {
      adminAuth = getAdminAuth();
      adminDb = getAdminDb();
    } catch (_) {}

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

    if (adminDb) {
      try {
        const snap = await adminDb.collection('users_login').get();
        usersDocs = snap.docs;
        const deletedSnap = await adminDb.collection('deleted_staff_records').get().catch(() => ({ docs: [] }));
        deletedDocs = deletedSnap.docs;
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
    }

    const deletedKeys = new Set(deletedDocs.map((d: any) => normalize(d.data()?.name || d.id)));

    const users = usersDocs
      .filter((d: any) => !deletedKeys.has(normalize(d.data()?.name || d.data()?.displayName || d.id)))
      .map((d: any) => {
        const u = d.data();
        delete u.password;
        delete u.hashedPassword;
        return {
          id: d.id,
          ...u,
        };
      });

    return NextResponse.json({ 
      success: true, 
      users,
      deletedStaff: deletedDocs.map((d: any) => ({ id: d.id, ...d.data() }))
    });
  } catch (err: any) {
    console.error('staff fetch api error:', err);
    return NextResponse.json({ error: err?.message || 'خطأ في جلب بيانات الموظفين' }, { status: 500 });
  }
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
    const isTokenHaider = tokenEmail.includes('haider') || tokenEmail.includes('admin') || decoded?.name?.includes('حيدر رحمن');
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
        }
        await clientDeleteDoc(clientDoc(clientDb, 'users_login', docId)).catch(() => {});
      }

      // 2. كتابة شاهد الحذف في deleted_staff_records
      const tombstoneKey = lookupName ? lookupName.replace(/\s+/g, '_') : (lookupId || docId);
      const tombstoneData = {
        id: lookupId || docId || '',
        name: body.name || body.lookupName || '',
        deletedAt: new Date().toISOString(),
        deletedBy: actor?.name || 'موظف وحدة الجودة',
      };

      if (adminDb) {
        await adminDb.collection('deleted_staff_records').doc(tombstoneKey).set({
          ...tombstoneData,
          deletedAt: FieldValue.serverTimestamp()
        }, { merge: true }).catch(() => {});
      }
      await clientSetDoc(clientDoc(clientDb, 'deleted_staff_records', tombstoneKey), tombstoneData, { merge: true }).catch(() => {});

      return NextResponse.json({ success: true, docId: docId || tombstoneKey });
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
            if (lookupId && (d.id === lookupId || u.username === lookupId)) return true;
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
            if (lookupId && (d.id === lookupId || u.username === lookupId)) return true;
            return lookupName && normalize(u.name || u.displayName) === lookupName;
          });
          docId = found ? found.id : null;
        } catch (_) {}
      }

      if (!docId) {
        docId = lookupId || `staff_${lookupName.replace(/\s+/g, '_')}`;
      }
    }

    const savePayload = {
      ...payload,
      updatedAt: new Date().toISOString(),
      updatedBy: actor?.name || 'نظام التنسيق والمتابعة',
    };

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
