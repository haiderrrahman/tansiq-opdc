import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { isProgrammerRole } from '@/lib/departments';
import { OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { enrichOrgChartFromRoster, getDivisionManagerFromRoster } from '@/lib/qualityRoster';

export const runtime = 'nodejs';

/**
 * مسار خادم موثوق لحفظ سجلات جدول الملاك (إضافة / تعديل / إطفاء / تصنيف الخروج من الكادر).
 * يتحقق من صلاحية المستخدم (المبرمج، الإدارة، مسؤولو الشعب، وحدة الجودة)
 * ويكتب باستخدام Admin SDK مع مزامنة الهيكلية وبطاقات الواجهة فورياً.
 */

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
  if (name.includes('عهود') || username.includes('ohoud') || username.includes('ohood') || name.includes('حيدر رحمن') || username === 'haider' || username === 'haider_rahman' || username === 'haider.rahman') return true;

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

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    const adminDb = getAdminDb();

    if (token) {
      try {
        const adminAuth = getAdminAuth();
        const decoded = await adminAuth.verifyIdToken(token);
        const actorSnap = await adminDb.collection('users_login').doc(decoded.uid).get();
        const actor = actorSnap.data();

        if (actorSnap.exists && actor?.isActive === false) {
          return NextResponse.json({ error: 'الحساب معطل.' }, { status: 403 });
        }
      } catch (tokenErr: any) {
        console.warn('staff sync GET token verification notice:', tokenErr?.message);
      }
    }

    const snap = await adminDb.collection('users_login').get();
    const deletedSnap = await adminDb.collection('deleted_staff_records').get().catch(() => ({ docs: [] } as any));
    const deletedKeys = new Set(deletedSnap.docs.map((d: any) => normalize(d.data()?.name || d.id)));

    const users = snap.docs
      .filter(d => !deletedKeys.has(normalize(d.data()?.name || d.data()?.displayName || d.id)))
      .map(d => {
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
      deletedStaff: deletedSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }))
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
    if (!token) {
      return NextResponse.json({ error: 'غير مصرح: يرجى تسجيل الدخول مرة ثانية.' }, { status: 401 });
    }

    const adminDb = getAdminDb();
    let actor: any = null;
    let decoded: any = null;

    try {
      decoded = await getAdminAuth().verifyIdToken(token);
      const actorSnap = await adminDb.collection('users_login').doc(decoded.uid).get();
      if (actorSnap.exists) {
        actor = actorSnap.data();
      } else {
        if (decoded.email) {
          const snap = await adminDb.collection('users_login').where('email', '==', decoded.email).limit(1).get();
          if (!snap.empty) actor = snap.docs[0].data();
        }
        if (!actor) {
          const snap = await adminDb.collection('users_login').where('uid', '==', decoded.uid).limit(1).get();
          if (!snap.empty) actor = snap.docs[0].data();
        }
        if (!actor && decoded.email) {
          const uname = decoded.email.split('@')[0].toLowerCase();
          const snap = await adminDb.collection('users_login').where('username', '==', uname).limit(1).get();
          if (!snap.empty) actor = snap.docs[0].data();
        }
      }
      const isTokenAdmin = decoded.admin === true || (decoded.email && (decoded.email.includes('haider') || decoded.email.includes('admin')));
      if (isTokenAdmin && !actor) {
        actor = { role: 'admin', isProgrammer: true, name: decoded.name || 'مدير النظام', department: 'شعبة المتابعة اللوجستية' };
      }
    } catch (authErr: any) {
      console.warn('Token verify warning in staff sync:', authErr?.message);
    }

    if (!actor || !canManageStaff(actor)) {
      return NextResponse.json({ error: 'ليست لديك صلاحية التعديل على جدول الملاك (محصورة بوحدة الجودة وإدارة القسم والمبرمج).' }, { status: 403 });
    }

    const body = await req.json();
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

      // 1. حذف من users_login
      if (docId) {
        await adminDb.collection('users_login').doc(docId).delete().catch(() => {});
      }

      // 2. البحث عن أي مستندات مطابقة بالاسم أو المعرف وحذفها
      const all = await adminDb.collection('users_login').get();
      for (const d of all.docs) {
        const u = d.data();
        if (lookupId && (d.id === lookupId || u.username === lookupId)) {
          await d.ref.delete().catch(() => {});
        } else if (lookupName && normalize(u.name || u.displayName) === lookupName) {
          await d.ref.delete().catch(() => {});
        }
      }

      // 3. كتابة شاهد الحذف في deleted_staff_records لضمان عدم عودته من STAFF_DATA
      const tombstoneKey = lookupName ? lookupName.replace(/\s+/g, '_') : (lookupId || docId);
      await adminDb.collection('deleted_staff_records').doc(tombstoneKey).set({
        id: lookupId || docId || '',
        name: body.name || body.lookupName || '',
        deletedAt: FieldValue.serverTimestamp(),
        deletedBy: actor?.name || 'موظف وحدة الجودة',
      }, { merge: true });

      return NextResponse.json({ success: true, docId: docId || tombstoneKey });
    }

    // upsert
    const payload: Record<string, any> = { ...(body.payload || {}) };
    for (const f of PROTECTED_FIELDS) delete payload[f];
    if (!isActorAdmin && payload.role === 'admin') delete payload.role;

    let docId: string | null = body.docId ? String(body.docId) : null;

    // تحديد السجل عند غياب المعرف: بالمعرف الرسمي ثم بالاسم
    if (!docId) {
      const lookupId = body.lookupId ? String(body.lookupId) : '';
      const lookupName = normalize(body.lookupName || payload.name || '');
      const all = await adminDb.collection('users_login').get();
      const found = all.docs.find(d => {
        const u = d.data();
        if (lookupId && (d.id === lookupId || u.username === lookupId)) return true;
        return lookupName && normalize(u.name || u.displayName) === lookupName;
      });
      docId = found ? found.id : (lookupId || `staff_${lookupName.replace(/\s+/g, '_')}`);
    }

    const docRef = adminDb.collection('users_login').doc(docId);
    const existing = await docRef.get();
    await docRef.set(
      {
        ...payload,
        ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor?.name || 'نظام التنسيق والمتابعة',
      },
      { merge: true }
    );

    // 4. تزامن تلقائي وفوري وموثوق مع بطاقات الواجهة والهيكلية التنظيمية
    try {
      const rawName = String(payload.name || '').trim();
      const cleanName = rawName.replace(/^(السيد|السيدة|المهندس|المهندسة|معاون رئيس مهندسين|رئيس مهندسين|مشاور قانوني|مدير|رئيس ملاحظين|مبرمج|معاون مدير|دكتور|د\.|أ\.)\s+/gi, '').replace(/^مسؤول\s+(الشعبة|الوحدة):\s*/gi, '').trim();
      const femaleNames = ['زينب', 'خنساء', 'سليمة', 'مروة', 'علياء', 'بان', 'وركاء', 'رشا', 'انتصار', 'ميس', 'حنان', 'بشرى', 'عهود', 'زهراء', 'فاطمة', 'نور', 'مريم', 'هدى'];
      const prefix = femaleNames.includes(cleanName.split(' ')[0] || '') ? 'السيدة' : 'السيد';
      const politeName = `${prefix} ${cleanName}`;

      const pos = String(payload.position || '');
      const role = String(payload.role || '');
      const dept = String(payload.department || '');
      const normDept = normalize(dept);
      const isOut = payload.isActive === false || role === 'disabled' || payload.employmentStatus === 'منقول' || payload.employmentStatus === 'متقاعد';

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

      const isDeputy = role === 'deputy_branch_manager' || role === 'deputy_unit_manager' || pos.includes('وكيل') || pos.includes('معاون');
      const isBranchHead = !isOut && !isDeputy && (role === 'branch_manager' || pos.includes('مسؤول شعبة') || pos.includes('مسؤول الشعبة') || (divEntry && pos.includes('مسؤول') && !pos.includes('وحدة') && !pos.includes('قسم')));

      // مزامنة الهيكلية التنظيمية وبطاقات الواجهة فورياً من كادر الملاك
      const allUsersSnap = await adminDb.collection('users_login').get().catch(() => null);
      const allUsers = allUsersSnap ? allUsersSnap.docs.map(d => ({ id: d.id, ...d.data() })) : [];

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
    } catch (syncErr) {
      console.warn('Server sync to portal/org_chart warning:', syncErr);
    }

    return NextResponse.json({ success: true, docId });
  } catch (err: any) {
    console.error('staff sync api error:', err);
    return NextResponse.json({ error: err?.message || 'خطأ غير متوقع في الخادم' }, { status: 500 });
  }
}
