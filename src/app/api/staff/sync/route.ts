import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

/**
 * مسار خادم احتياطي لحفظ سجلات جدول الملاك (إضافة / تعديل / إطفاء / تصنيف الخروج من الكادر).
 * يُستخدم تلقائياً عندما ترفض قواعد Firestore الكتابة المباشرة من المتصفح،
 * ويتحقق بنفسه من صلاحية المستخدم على جدول الملاك قبل الحفظ عبر Admin SDK.
 */

const STAFF_EDIT_PERM_KEYS = [
  'performance_staff_directory',
  'fp_staff_table',
  'staff_table',
  'staff_directory',
  'staff',
  'central_staff',
  'performance_quality',
];

const LEADERSHIP_ROLES = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'];

// حقول لا يجوز لغير مدير النظام تعديلها عبر هذا المسار
const PROTECTED_FIELDS = ['isProgrammer', 'uid', 'email', 'createdAt'];

function canManageStaff(profile: any): boolean {
  if (!profile || profile.isActive === false) return false;
  if (profile.isProgrammer === true) return true;
  if (LEADERSHIP_ROLES.includes(profile.role)) return true;

  const perms = profile.permissions || {};
  if (STAFF_EDIT_PERM_KEYS.some(k => perms[k] === 'edit' || perms[k] === 'manager')) return true;

  const name = String(profile.name || profile.displayName || '');
  const username = String(profile.username || '').toLowerCase();
  if (name.includes('عهود') || username.includes('ohoud') || username.includes('ohood')) return true;

  const dept = String(profile.department || profile.workplace || '');
  return dept.includes('جودة') || dept.includes('تقييم') || dept.includes('أداء') || dept.includes('اداء');
}

const normalize = (n: string) => String(n || '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/\s+/g, ' ').trim();

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ error: 'غير مصرح: يرجى تسجيل الدخول مرة ثانية.' }, { status: 401 });
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const decoded = await adminAuth.verifyIdToken(token);
    const actorSnap = await adminDb.collection('users_login').doc(decoded.uid).get();
    const actor = actorSnap.data();

    if (actorSnap.exists && actor?.isActive === false) {
      return NextResponse.json({ error: 'الحساب معطل.' }, { status: 403 });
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
    const decoded = await getAdminAuth().verifyIdToken(token);
    const actorSnap = await adminDb.collection('users_login').doc(decoded.uid).get();
    const actor = actorSnap.data();

    if (!actorSnap.exists || !canManageStaff(actor)) {
      return NextResponse.json({ error: 'ليست لديك صلاحية التعديل على جدول الملاك.' }, { status: 403 });
    }

    const body = await req.json();
    const action = body.action || 'upsert';
    const isActorAdmin = actor?.role === 'admin' || actor?.isProgrammer === true;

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

    return NextResponse.json({ success: true, docId });
  } catch (err: any) {
    console.error('staff sync api error:', err);
    return NextResponse.json({ error: err?.message || 'خطأ غير متوقع في الخادم' }, { status: 500 });
  }
}
