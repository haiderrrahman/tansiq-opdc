import { NextRequest } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { isProgrammerRole } from '@/lib/departments';

export class ApiAuthError extends Error {
  status: number;
  constructor(message: string, status: number = 401) {
    super(message);
    this.status = status;
    this.name = 'ApiAuthError';
  }
}

export interface AdminActor {
  uid: string;
  email?: string;
  role: string;
  profile: Record<string, any>;
}

/**
 * دالة مركزية صارمة للتحقق من هوية وصلاحية المدير قبل تنفيذ أي مسار API إداري
 * ترفض تماماً أي طلب بدون Bearer Token موثق أو حساب معطل أو دور غير إداري
 * ولا تقبل مطلقاً أي تلاعب عبر actorUid في body أو query
 */
export async function requireAdmin(req: NextRequest): Promise<AdminActor> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token || token === 'null' || token === 'undefined') {
    throw new ApiAuthError('غير مصرح: يجب تسجيل الدخول وإرفاق رمز التوثيق (Bearer Token).', 401);
  }

  let decoded: any;
  try {
    const adminAuth = getAdminAuth();
    decoded = await adminAuth.verifyIdToken(token);
  } catch (err: any) {
    throw new ApiAuthError('غير مصرح: رمز التوثيق غير صالح أو منتهي الصلاحية.', 401);
  }

  if (!decoded?.uid) {
    throw new ApiAuthError('غير مصرح: تعذر قراءة هوية المستخدم من رمز التوثيق.', 401);
  }

  const adminDb = getAdminDb();
  let profile: Record<string, any> | null = null;

  try {
    const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
    if (snap.exists) {
      profile = snap.data() || null;
    } else if (decoded.email) {
      const q = await adminDb.collection('users_login').where('email', '==', decoded.email).limit(1).get();
      if (!q.empty) {
        profile = q.docs[0].data() || null;
      }
    }
  } catch (err: any) {
    console.error('[requireAdmin] Database fetch error:', err);
    throw new ApiAuthError('حدث خطأ أثناء التحقق من بيانات المستخدم في الخادم.', 500);
  }

  if (!profile) {
    throw new ApiAuthError('مرفوض: حساب المستخدم غير مسجل في النظام.', 403);
  }

  if (profile.isActive === false) {
    throw new ApiAuthError('مرفوض: تم تعطيل هذا الحساب من قبل إدارة النظام.', 403);
  }

  const role = String(profile.role || '').trim();
  const isAdminOrDeptManager = role === 'admin' || role === 'department_manager' || isProgrammerRole(profile);

  if (!isAdminOrDeptManager) {
    throw new ApiAuthError('مرفوض: هذه العملية تتطلب صلاحيات إدارة النظام أو إدارة القسم حصراً.', 403);
  }

  return {
    uid: decoded.uid,
    email: decoded.email,
    role,
    profile,
  };
}

/**
 * دالة للتحقق من أن المستخدم مسجل ونشط ومصادق برمز صالح (Bearer Token)
 * مخصصة للمسارات التي يحتاجها الموظفون العاديون والجهات الخارجية (مثل حفظ التقارير)
 */
export async function requireActiveUser(req: NextRequest): Promise<AdminActor> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token || token === 'null' || token === 'undefined') {
    throw new ApiAuthError('غير مصرح: يجب تسجيل الدخول وإرفاق رمز التوثيق (Bearer Token).', 401);
  }

  let decoded: any;
  try {
    const adminAuth = getAdminAuth();
    decoded = await adminAuth.verifyIdToken(token);
  } catch (err: any) {
    throw new ApiAuthError('غير مصرح: رمز التوثيق غير صالح أو منتهي الصلاحية.', 401);
  }

  if (!decoded?.uid) {
    throw new ApiAuthError('غير مصرح: تعذر قراءة هوية المستخدم من رمز التوثيق.', 401);
  }

  const adminDb = getAdminDb();
  let profile: Record<string, any> | null = null;

  try {
    const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
    if (snap.exists) {
      profile = snap.data() || null;
    } else if (decoded.email) {
      const q = await adminDb.collection('users_login').where('email', '==', decoded.email).limit(1).get();
      if (!q.empty) {
        profile = q.docs[0].data() || null;
      } else {
        // كثير من حسابات الموظفين محفوظة في users_login باسم المستخدم (مع نقطة أو شرطة سفلية) وليس بالـ UID
        const rawUser = String(decoded.email).split('@')[0].split('--')[0].trim().toLowerCase();
        const candUsernames = Array.from(
          new Set([rawUser, rawUser.replace(/\./g, '_'), rawUser.replace(/_/g, '.')].filter(Boolean))
        );
        for (const cu of candUsernames) {
          const uDoc = await adminDb.collection('users_login').doc(cu).get().catch(() => null);
          if (uDoc?.exists) {
            profile = uDoc.data() || null;
            break;
          }
        }
        if (!profile) {
          for (const cu of candUsernames) {
            const uq = await adminDb.collection('users_login').where('username', '==', cu).limit(1).get().catch(() => null);
            if (uq && !uq.empty) {
              profile = uq.docs[0].data() || null;
              break;
            }
          }
        }
      }
    }
  } catch (err: any) {
    console.error('[requireActiveUser] Database fetch error:', err);
    throw new ApiAuthError('حدث خطأ أثناء التحقق من بيانات المستخدم في الخادم.', 500);
  }

  if (!profile) {
    throw new ApiAuthError('مرفوض: حساب المستخدم غير مسجل في النظام.', 403);
  }

  if (profile.isActive === false) {
    throw new ApiAuthError('مرفوض: تم تعطيل هذا الحساب من قبل إدارة النظام.', 403);
  }

  return {
    uid: decoded.uid,
    email: decoded.email,
    role: String(profile.role || 'employee'),
    profile,
  };
}


