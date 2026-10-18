import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { isCoordinationDepartment } from '@/lib/departments';

export const runtime = 'nodejs';

async function requireAdmin(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) throw new Error('غير مصرح: يرجى تسجيل الدخول مرة ثانية.');

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();

  const decoded = await adminAuth.verifyIdToken(token);
  const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
  const profile = snap.data();

  if (!snap.exists || profile?.role !== 'admin' || profile?.isActive === false) {
    throw new Error('هذه العملية تحتاج صلاحية مدير نظام.');
  }

  return decoded;
}

function normalizeUsername(username: string) {
  return String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
}

export async function POST(req: NextRequest) {
  try {
    const adminUser = await requireAdmin(req);
    const body = await req.json();
    const action = body.action || 'create';

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    if (action === 'create') {
      const username = normalizeUsername(body.username);
      const password = String(body.password || '');
      if (!username) throw new Error('اسم المستخدم مطلوب.');
      if (password.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 رموز على الأقل.');

      const email = `${username}@opdc.local`;
      let created: any = null;
      try {
        created = await adminAuth.createUser({
          email,
          password,
          displayName: body.name || username,
          disabled: false,
        });

        const isInternalExplicit = body.accountType === 'internal';
        const isExternalExplicit = body.accountType === 'external';
        const isExternalUser = isExternalExplicit ? true : (isInternalExplicit ? false : ((Array.isArray(body.externalEntities) && body.externalEntities.length > 0) || (body.isExternalEntity === true) || Boolean(body.assignedBranch)));
        
        let createPermissions: Record<string, string> = {};
        if (body.permissions && typeof body.permissions === 'object') {
          for (const [k, v] of Object.entries(body.permissions)) {
            if (v && v !== 'none' && v !== false) createPermissions[k] = String(v);
          }
          if (isExternalUser) delete createPermissions['central_follow_up'];
        }

        let createNotifications: Record<string, boolean> = {};
        if (body.notifications && typeof body.notifications === 'object') {
          for (const [k, v] of Object.entries(body.notifications)) {
            if (createPermissions[k] && createPermissions[k] !== 'none') {
              createNotifications[k] = Boolean(v);
            }
          }
        }

        const payload = {
          name: body.name || username,
          username,
          role: body.role || 'custom',
          accountType: isExternalUser ? 'external' : 'internal',
          department: body.department || '',
          unit: body.unit || '',
          jobTitle: body.jobTitle || '',
          education: body.education || '',
          workTraining: body.workTraining || '',
          permissions: createPermissions,
          notifications: createNotifications,
          workplace: body.workplace || body.department || (Array.isArray(body.workplace) ? body.workplace[0] : '') || '',
          allowedScope: body.role === 'admin' ? ['all'] : (Array.isArray(body.allowedScope) && body.allowedScope.length ? body.allowedScope : []),
          assignedBranch: isExternalUser ? (body.assignedBranch || '') : '',
          assignedReportKey: body.assignedReportKey || 'none',
          assignedReports: Array.isArray(body.assignedReports) ? body.assignedReports : (body.assignedReportKey && body.assignedReportKey !== 'none' ? [body.assignedReportKey] : []),
          reportAccessLevel: body.reportAccessLevel || 'edit',
          isExternalEntity: isExternalUser,
          externalEntity: isExternalUser ? (body.externalEntity || (Array.isArray(body.externalEntities) ? body.externalEntities.join('، ') : '')) : '',
          externalEntities: isExternalUser ? (Array.isArray(body.externalEntities) ? body.externalEntities : []) : [],
          isActive: true,
          email,
          createdAt: new Date().toISOString(),
          createdBy: adminUser.uid,
        };

        await adminDb.collection('users_login').doc(created.uid).set(payload, { merge: true });
        return NextResponse.json({ ok: true, uid: created.uid });
      } catch (innerErr: any) {
        if (created?.uid) {
          await adminAuth.deleteUser(created.uid).catch(() => {});
        }
        throw innerErr;
      }
    }

    if (action === 'update') {
      const uid = String(body.uid || '');
      if (!uid) throw new Error('معرف المستخدم مفقود.');

      const username = normalizeUsername(body.username);
      const email = username ? `${username}@opdc.local` : undefined;
      const authUpdatePayload: any = {};
      if (body.name || username) authUpdatePayload.displayName = body.name || username;
      if (body.password && String(body.password).trim().length >= 6) {
        authUpdatePayload.password = String(body.password).trim();
      }

      // Try updating Auth, but do not block Firestore updates if Auth user is absent or unchanged
      if (Object.keys(authUpdatePayload).length > 0) {
        try {
          await adminAuth.updateUser(uid, authUpdatePayload);
        } catch (authErr: any) {
          console.warn('Auth update non-fatal warning for uid:', uid, authErr?.message);
          if (body.password && String(body.password).trim().length >= 6) {
            // Password change specifically requested - bubble up password error
            throw authErr;
          }
        }
      }

      const isInternalExplicit = body.accountType === 'internal';
      const isExternalExplicit = body.accountType === 'external';
      const hasExplicitExt = isExternalExplicit ? true : (isInternalExplicit ? false : ((Array.isArray(body.externalEntities) && body.externalEntities.length > 0) || (body.isExternalEntity === true) || Boolean(body.assignedBranch)));
      const isCoord = !hasExplicitExt && isCoordinationDepartment(body.department || body.workplace);

      // Clean permissions thoroughly: remove null/undefined/'none'/false
      let cleanPermissions: Record<string, string> = {};
      if (body.permissions && typeof body.permissions === 'object') {
        for (const [key, val] of Object.entries(body.permissions)) {
          if (val && val !== 'none' && val !== false) {
            cleanPermissions[key] = String(val);
          }
        }
        // If account is external, remove central_follow_up and internal coordination permissions
        if (hasExplicitExt || !isCoord) {
          delete cleanPermissions['central_follow_up'];
        }
      }

      let cleanNotifications: Record<string, boolean> = {};
      if (body.notifications && typeof body.notifications === 'object') {
        for (const [key, val] of Object.entries(body.notifications)) {
          if (cleanPermissions[key] && cleanPermissions[key] !== 'none') {
            cleanNotifications[key] = Boolean(val);
          }
        }
      }

      const updateData: Record<string, any> = {
        name: body.name,
        username,
        role: body.role || 'custom',
        accountType: hasExplicitExt ? 'external' : 'internal',
        department: body.department || '',
        unit: body.unit || '',
        jobTitle: body.jobTitle || '',
        education: body.education || '',
        workTraining: body.workTraining || '',
        permissions: cleanPermissions,
        notifications: cleanNotifications,
        workplace: body.workplace || body.department || (Array.isArray(body.workplace) ? body.workplace[0] : '') || '',
        allowedScope: body.role === 'admin' ? ['all'] : (Array.isArray(body.allowedScope) && body.allowedScope.length ? body.allowedScope : []),
        ...(isInternalExplicit ? { assignedBranch: '', externalEntity: '', externalEntities: [] } : {
          ...(body.assignedBranch !== undefined ? { assignedBranch: body.assignedBranch } : {}),
          ...(body.externalEntity !== undefined ? { externalEntity: hasExplicitExt ? (body.externalEntity || (Array.isArray(body.externalEntities) ? body.externalEntities.join('، ') : '')) : '' } : {}),
          ...(body.externalEntities !== undefined ? { externalEntities: hasExplicitExt ? (Array.isArray(body.externalEntities) ? body.externalEntities : []) : [] } : {}),
        }),
        ...(body.assignedReportKey !== undefined ? { assignedReportKey: body.assignedReportKey } : {}),
        ...(body.assignedReports !== undefined ? { assignedReports: body.assignedReports } : {}),
        ...(body.reportAccessLevel !== undefined ? { reportAccessLevel: body.reportAccessLevel } : {}),
        isExternalEntity: hasExplicitExt,
        isActive: body.isActive !== false,
        ...(email ? { email } : {}),
        updatedAt: new Date().toISOString(),
        updatedBy: adminUser.uid,
      };

      try {
        await adminDb.collection('users_login').doc(uid).update(updateData);
      } catch (updErr: any) {
        await adminDb.collection('users_login').doc(uid).set(updateData);
      }

      return NextResponse.json({ ok: true });
    }

    if (action === 'resetPassword') {
      const uid = String(body.uid || '');
      const password = String(body.password || '');
      if (!uid) throw new Error('معرف المستخدم مفقود.');
      if (password.length < 8) throw new Error('كلمة المرور يجب أن تكون 8 رموز على الأقل.');

      await adminAuth.updateUser(uid, { password });
      await adminDb.collection('users_login').doc(uid).set({
        requirePasswordReset: false,
        passwordUpdatedAt: new Date().toISOString(),
        passwordUpdatedBy: adminUser.uid,
      }, { merge: true });
      return NextResponse.json({ ok: true });
    }

    if (action === 'toggleActive' || action === 'setActive') {
      const uid = String(body.uid || '');
      const isActive = body.isActive !== false;
      if (!uid) throw new Error('معرف المستخدم مفقود.');
      if (uid === adminUser.uid && !isActive) throw new Error('لا يمكن تعطيل حساب المدير المستخدم حالياً.');

      await adminAuth.updateUser(uid, { disabled: !isActive });
      await adminDb.collection('users_login').doc(uid).set({
        isActive,
        updatedAt: new Date().toISOString(),
        updatedBy: adminUser.uid,
      }, { merge: true });
      return NextResponse.json({ ok: true });
    }

    throw new Error('نوع العملية غير معروف.');
  } catch (error: any) {
    let message = error?.message || 'حدث خطأ غير معروف.';
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('Quota exceeded')) {
      message = 'تم تجاوز الحصة اليومية المجانية لمشروع Firebase (Quota Exceeded). يرجى ترقية مشروع Firebase إلى خطة Blaze (Pay as you go) من لوحة تحكم Firebase لإلغاء القيود فوراً وبدء إنشاء الحسابات.';
    } else if (message.includes('EMAIL_EXISTS') || message.includes('email address is already in use')) {
      message = 'اسم المستخدم مسجل مسبقاً في النظام، يرجى اختيار اسم مستخدم آخر.';
    }
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}