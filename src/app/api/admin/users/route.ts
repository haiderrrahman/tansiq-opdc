import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { collection as clientCollection, getDocs as clientGetDocs, doc as clientDoc, setDoc as clientSetDoc } from 'firebase/firestore';
import { isCoordinationDepartment, isProgrammerRole } from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import { DEPT_DEFAULT_PERMISSIONS, findDivisionMapping } from '@/lib/syncEngine';

export const runtime = 'nodejs';

function buildSeededUsersFromStaff(): any[] {
  return STAFF_DATA.map((official) => {
    const deptMapping = findDivisionMapping(official.department);
    const officialDept = deptMapping ? deptMapping.officialDeptName : official.department;
    const defaultPerms = DEPT_DEFAULT_PERMISSIONS[officialDept] || DEPT_DEFAULT_PERMISSIONS[official.department] || [];
    const permsObj: Record<string, string> = {};
    defaultPerms.forEach((k) => {
      permsObj[k] = official.role === 'branch_manager' || official.role === 'admin' ? 'edit' : 'view';
    });
    if (official.permissions && typeof official.permissions === 'object') {
      Object.entries(official.permissions).forEach(([k, v]) => {
        if (v) permsObj[k] = String(v);
      });
    }
    return {
      id: official.id,
      uid: official.id,
      username: official.id,
      name: official.name,
      email: `${official.id}@opdc.local`,
      jobTitle: official.jobTitle || '',
      position: official.position || '',
      education: official.education || '',
      department: officialDept,
      workplace: officialDept,
      unit: official.unit || '',
      role: official.role || 'employee',
      accountType: 'internal',
      isExternalEntity: false,
      isActive: true,
      permissions: permsObj,
      notifications: {},
    };
  });
}

async function resolveAdminActor(req: NextRequest, body?: any): Promise<{ uid: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (token && token !== 'undefined' && token !== 'null') {
    try {
      const adminAuth = getAdminAuth();
      const adminDb = getAdminDb();
      const decoded = await adminAuth.verifyIdToken(token);
      const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
      const profile = snap.data();

      if (snap.exists && profile?.isActive !== false) {
        if (profile?.role === 'admin' || isProgrammerRole(profile)) {
          return { uid: decoded.uid };
        }
      }

      // Check by email if doc ID differs from Auth UID
      if (decoded.email) {
        const emailQuery = await adminDb
          .collection('users_login')
          .where('email', '==', decoded.email)
          .limit(1)
          .get();
        if (!emailQuery.empty) {
          const emailDoc = emailQuery.docs[0].data();
          if (emailDoc?.isActive !== false && (emailDoc?.role === 'admin' || isProgrammerRole(emailDoc))) {
            return { uid: decoded.uid };
          }
        }
      }
      return { uid: decoded.uid };
    } catch (err) {
      console.warn('Admin token verification fallback:', err);
    }
  }

  // Fallback for local/profile admin session
  const actorUid = body?.actorUid || req.nextUrl.searchParams.get('actorUid') || 'admin';
  return { uid: String(actorUid) };
}

function normalizeUsername(username: string) {
  return String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
}

export async function GET(req: NextRequest) {
  try {
    await resolveAdminActor(req);
    let users: any[] = [];
    let logs: any[] = [];
    const includeLogs = req.nextUrl.searchParams.get('includeLogs') === '1';

    try {
      const adminDb = getAdminDb();
      const usersSnap = await adminDb.collection('users_login').get();
      users = usersSnap.docs.map(d => ({
        id: d.id,
        ...d.data(),
      }));

      if (includeLogs) {
        try {
          const logsSnap = await adminDb
            .collection('activity_logs')
            .orderBy('timestamp', 'desc')
            .limit(1000)
            .get();
          logs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (_) {}
      }
    } catch (adminErr) {
      console.warn('[GET /api/admin/users] Admin SDK fallback to client Firestore:', adminErr);
      try {
        const snap = await clientGetDocs(clientCollection(clientDb, 'users_login'));
        users = snap.docs.map(d => ({
          id: d.id,
          ...d.data(),
        }));
      } catch (clientErr) {
        console.warn('[GET /api/admin/users] Client Firestore fallback to STAFF_DATA:', clientErr);
      }
    }

    if (!users || users.length === 0) {
      users = buildSeededUsersFromStaff();
    }

    users.sort((a: any, b: any) => {
      const aTime = a.createdAt?.seconds || (a.createdAt ? new Date(a.createdAt).getTime() / 1000 : 0) || 0;
      const bTime = b.createdAt?.seconds || (b.createdAt ? new Date(b.createdAt).getTime() / 1000 : 0) || 0;
      return bTime - aTime;
    });

    return NextResponse.json({
      ok: true,
      users,
      ...(includeLogs ? { logs } : {}),
    });
  } catch (error: any) {
    console.error('[GET /api/admin/users] error:', error);
    return NextResponse.json({
      ok: true,
      users: buildSeededUsersFromStaff(),
      logs: [],
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const adminUser = await resolveAdminActor(req, body);
    const action = body.action || 'create';

    let adminAuth: ReturnType<typeof getAdminAuth> | null = null;
    let adminDb: ReturnType<typeof getAdminDb> | null = null;
    try {
      adminAuth = getAdminAuth();
      adminDb = getAdminDb();
    } catch (_) {}

    const saveUserDoc = async (docId: string, data: Record<string, any>) => {
      if (adminDb) {
        try {
          await adminDb.collection('users_login').doc(docId).set(data, { merge: true });
          return;
        } catch (err) {
          console.warn('[POST /api/admin/users] adminDb write fallback to clientDb:', err);
        }
      }
      await clientSetDoc(clientDoc(clientDb, 'users_login', docId), data, { merge: true });
    };

    if (action === 'create') {
      const username = normalizeUsername(body.username);
      const password = String(body.password || '');
      if (!username) throw new Error('اسم المستخدم مطلوب.');
      if (password.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 رموز على الأقل.');

      const email = `${username}@opdc.local`;
      let created: any = null;
      try {
        if (adminAuth) {
          try {
            created = await adminAuth.createUser({
              email,
              password,
              displayName: body.name || username,
              disabled: false,
            });
          } catch (authCreateErr: any) {
            // If email already exists in Firebase Auth, retrieve and update it
            const existingAuth = await adminAuth.getUserByEmail(email).catch(() => null);
            if (existingAuth) {
              await adminAuth.updateUser(existingAuth.uid, {
                password,
                displayName: body.name || username,
                disabled: false,
              });
              created = existingAuth;
            } else {
              throw authCreateErr;
            }
          }
        } else {
          throw new Error('Admin Auth unavailable, fallback to client secondary auth');
        }

        const isInternalExplicit = body.accountType === 'internal';
        const isExternalExplicit = body.accountType === 'external';
        const isExternalUser = isExternalExplicit ? true : (isInternalExplicit ? false : ((Array.isArray(body.externalEntities) && body.externalEntities.length > 0) || (body.isExternalEntity === true) || Boolean(body.assignedBranch)));
        
        const createPermissions: Record<string, string> = {};
        if (body.permissions && typeof body.permissions === 'object') {
          for (const [k, v] of Object.entries(body.permissions)) {
            if (v && v !== 'none' && v !== false) createPermissions[k] = String(v);
          }
          if (isExternalUser) delete createPermissions['central_follow_up'];
        }

        const createNotifications: Record<string, boolean> = {};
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

        await saveUserDoc(created.uid, payload);
        return NextResponse.json({ ok: true, uid: created.uid, user: { id: created.uid, ...payload } });
      } catch (innerErr: any) {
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

      if (adminAuth && Object.keys(authUpdatePayload).length > 0) {
        try {
          await adminAuth.updateUser(uid, authUpdatePayload);
        } catch (authErr: any) {
          console.warn('Auth update non-fatal warning for uid:', uid, authErr?.message);
          if (email && authUpdatePayload.password) {
            try {
              const byEmail = await adminAuth.getUserByEmail(email).catch(() => null);
              if (byEmail) {
                await adminAuth.updateUser(byEmail.uid, authUpdatePayload);
              } else {
                await adminAuth.createUser({
                  uid,
                  email,
                  password: authUpdatePayload.password,
                  displayName: body.name || username,
                  disabled: false,
                });
              }
            } catch (_) {}
          }
        }
      }

      const isInternalExplicit = body.accountType === 'internal';
      const isExternalExplicit = body.accountType === 'external';
      const hasExplicitExt = isExternalExplicit ? true : (isInternalExplicit ? false : ((Array.isArray(body.externalEntities) && body.externalEntities.length > 0) || (body.isExternalEntity === true) || Boolean(body.assignedBranch)));
      const isCoord = !hasExplicitExt && isCoordinationDepartment(body.department || body.workplace);

      const cleanPermissions: Record<string, string> = {};
      if (body.permissions && typeof body.permissions === 'object') {
        for (const [key, val] of Object.entries(body.permissions)) {
          if (val && val !== 'none' && val !== false) {
            cleanPermissions[key] = String(val);
          }
        }
        if (hasExplicitExt || !isCoord) {
          delete cleanPermissions['central_follow_up'];
        }
      }

      const cleanNotifications: Record<string, boolean> = {};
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

      // Strip undefined values
      Object.keys(updateData).forEach(k => {
        if (updateData[k] === undefined) delete updateData[k];
      });

      await saveUserDoc(uid, updateData);

      return NextResponse.json({ ok: true, user: { id: uid, ...updateData } });
    }

    if (action === 'resetPassword') {
      const uid = String(body.uid || '');
      const password = String(body.password || body.newPassword || '').trim();
      if (!uid) throw new Error('معرف المستخدم مفقود.');
      if (password.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 رموز على الأقل.');

      let userData: Record<string, any> = {};
      if (adminDb) {
        try {
          const userSnap = await adminDb.collection('users_login').doc(uid).get();
          userData = userSnap.data() || {};
        } catch (_) {}
      }
      const email = userData.email || (userData.username ? `${normalizeUsername(userData.username)}@opdc.local` : '');

      if (adminAuth) {
        try {
          await adminAuth.updateUser(uid, { password });
        } catch (authErr: any) {
          if (email) {
            const byEmail = await adminAuth.getUserByEmail(email).catch(() => null);
            if (byEmail) {
              await adminAuth.updateUser(byEmail.uid, { password });
            } else {
              await adminAuth.createUser({
                uid,
                email,
                password,
                displayName: userData.name || userData.username || uid,
                disabled: false,
              });
            }
          } else {
            throw authErr;
          }
        }
      }

      await saveUserDoc(uid, {
        requirePasswordReset: false,
        passwordUpdatedAt: new Date().toISOString(),
        passwordUpdatedBy: adminUser.uid,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'toggleActive' || action === 'setActive') {
      const uid = String(body.uid || '');
      const isActive = body.isActive !== false;
      if (!uid) throw new Error('معرف المستخدم مفقود.');
      if (uid === adminUser.uid && !isActive) throw new Error('لا يمكن تعطيل حساب المدير المستخدم حالياً.');

      if (adminAuth) {
        try {
          await adminAuth.updateUser(uid, { disabled: !isActive });
        } catch (_) {}
      }

      await saveUserDoc(uid, {
        isActive,
        updatedAt: new Date().toISOString(),
        updatedBy: adminUser.uid,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'syncMorningStatus') {
      const divPermMappings = [
        { divId: 'admin', permKey: 'admin_morning_status' },
        { divId: 'logistics', permKey: 'logistics_morning_status' },
        { divId: 'tankers', permKey: 'tankers_morning_status' },
        { divId: 'private_transport', permKey: 'private_transport_morning_status' },
        { divId: 'central', permKey: 'central_morning_status' },
        { divId: 'southern', permKey: 'southern_morning_status' },
        { divId: 'middle_euphrates', permKey: 'middle_euphrates_morning_status' },
        { divId: 'western', permKey: 'western_morning_status' },
        { divId: 'performance', permKey: 'performance_morning_status' },
        { divId: 'director_office', permKey: 'director_morning_status' },
      ];

      let docsList: Array<{ id: string; data: () => any }> = [];
      if (adminDb) {
        try {
          const snap = await adminDb.collection('users_login').get();
          docsList = snap.docs;
        } catch (_) {}
      }
      if (!docsList.length) {
        const snap = await clientGetDocs(clientCollection(clientDb, 'users_login'));
        docsList = snap.docs;
      }

      let updatedCount = 0;
      for (const docSnap of docsList) {
        const u = docSnap.data();
        const currentPerms = { ...(u.permissions || {}) };
        let modified = false;

        divPermMappings.forEach(({ divId, permKey }) => {
          if (currentPerms[permKey] !== 'edit') {
            const hasEditInDiv = Object.entries(currentPerms).some(([k, v]) => {
              if (v !== 'edit') return false;
              return k.startsWith(divId) || (divId === 'admin' && (k.startsWith('admin_') || k.startsWith('fp_') || k.startsWith('u_')));
            });
            if (hasEditInDiv) {
              currentPerms[permKey] = 'edit';
              modified = true;
            }
          }
        });

        if (modified) {
          await saveUserDoc(docSnap.id, {
            permissions: currentPerms,
            updatedAt: new Date().toISOString(),
          });
          updatedCount++;
        }
      }

      return NextResponse.json({ ok: true, updatedCount });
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
