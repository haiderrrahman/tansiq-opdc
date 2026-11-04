import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { collection as clientCollection, getDocs as clientGetDocs, getDoc as clientGetDoc, doc as clientDoc, setDoc as clientSetDoc, updateDoc as clientUpdateDoc } from 'firebase/firestore';
import { isCoordinationDepartment, isProgrammerRole } from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import {
  DEPT_DEFAULT_PERMISSIONS,
  findDivisionMapping,
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
  isNameMatch,
  cleanPersonName,
} from '@/lib/syncEngine';

export const runtime = 'nodejs';

function buildSeededUsersFromStaff(): any[] {
  return STAFF_DATA.map((official) => {
    const deptMapping = findDivisionMapping(official.department);
    const officialDept = deptMapping ? deptMapping.officialDeptName : official.department;
    const permsObj = getDefaultPermissionsForStaff(official);
    const isProg = isProgrammerRole(official);
    return {
      id: official.id,
      uid: official.id,
      username: official.id,
      officialId: official.id,
      name: official.name,
      email: `${official.id}@opdc.local`,
      jobTitle: official.jobTitle || '',
      position: official.position || '',
      education: official.education || '',
      department: officialDept,
      workplace: officialDept,
      unit: official.unit || '',
      role: isProg ? 'admin' : (official.role || 'employee'),
      accountType: 'internal',
      isExternalEntity: false,
      isActive: official.isActive !== false,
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
            .limit(1500)
            .get();
          logs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (_) {
          try {
            const logsSnap = await adminDb
              .collection('developer_chats')
              .doc('__activity_logs_hub__')
              .collection('messages')
              .limit(1500)
              .get();
            logs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
          } catch (_) {}
        }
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

    // قراءة السجل الدائم المركزي system_settings/custom_user_perms لدمج الصلاحيات والإشعارات المخصصة
    let customUserPerms: Record<string, any> = {};
    try {
      const adminDb = getAdminDb();
      const sysSnap = await adminDb.collection('system_settings').doc('custom_user_perms').get();
      if (sysSnap.exists) {
        customUserPerms = sysSnap.data() || {};
      }
    } catch (_) {
      try {
        const snap = await clientGetDoc(clientDoc(clientDb, 'system_settings', 'custom_user_perms'));
        if (snap.exists()) {
          customUserPerms = snap.data() || {};
        }
      } catch (_) {}
    }

    if (!users || users.length === 0) {
      users = buildSeededUsersFromStaff();
    }

    users = users.map((u: any) => {
      const uId = String(u.id || '').trim().toLowerCase();
      const uUid = String(u.uid || '').trim().toLowerCase();
      const uUser = String(u.username || '').trim().toLowerCase();
      const uOff = String(u.officialId || '').trim().toLowerCase();
      const uCleanName = cleanPersonName(u.name || u.displayName || '');
      
      const savedCustom = 
        customUserPerms[uId] || 
        customUserPerms[uUid] || 
        customUserPerms[uUser] || 
        customUserPerms[uUser.replace(/\./g, '_')] || 
        customUserPerms[uUser.replace(/_/g, '.')] || 
        customUserPerms[uOff] || 
        (uCleanName ? customUserPerms[uCleanName] : undefined);

      let merged = { ...u };
      if (savedCustom && typeof savedCustom === 'object') {
        merged = {
          ...merged,
          permissions: (savedCustom.permissions && Object.keys(savedCustom.permissions).length > 0) ? savedCustom.permissions : merged.permissions,
          notifications: (savedCustom.notifications && Object.keys(savedCustom.notifications).length > 0) ? savedCustom.notifications : (merged.notifications || {}),
          permissionsCustomized: true,
          preservePermissions: true,
          accountType: savedCustom.accountType || merged.accountType,
          externalType: savedCustom.externalType || merged.externalType,
          externalEntity: savedCustom.externalEntity || merged.externalEntity,
          externalEntities: savedCustom.externalEntities || merged.externalEntities,
          assignedBranch: savedCustom.assignedBranch !== undefined ? savedCustom.assignedBranch : merged.assignedBranch,
          department: savedCustom.department || merged.department,
          workplace: savedCustom.workplace || merged.workplace,
          assignedReportKey: savedCustom.assignedReportKey || merged.assignedReportKey,
          reportAccessLevel: savedCustom.reportAccessLevel || merged.reportAccessLevel,
          isExternalEntity: savedCustom.isExternalEntity !== undefined ? savedCustom.isExternalEntity : merged.isExternalEntity,
        };
      }
      return sanitizeUserRoleAndPermissions(merged);
    });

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
          const docRef = adminDb.collection('users_login').doc(docId);
          const snap = await docRef.get();
          if (snap.exists) {
            const existing = snap.data() || {};
            await docRef.set({
              ...existing,
              ...data,
              permissions: data.permissions || {},
              notifications: data.notifications || {}
            }, { merge: false });
          } else {
            await docRef.set(data);
          }
          return;
        } catch (err) {
          console.warn('[POST /api/admin/users] adminDb write fallback to clientDb:', err);
        }
      }
      try {
        await clientUpdateDoc(clientDoc(clientDb, 'users_login', docId), data);
      } catch (clientErr) {
        await clientSetDoc(clientDoc(clientDb, 'users_login', docId), data, { merge: true });
      }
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

        const official = findOfficialStaffMember({ name: body.name, username });
        const isProg = isProgrammerRole({ name: body.name, username });
        const reqRole = String(body.role || '').trim().toLowerCase();
        const safeRole = isProg
          ? 'admin'
          : (!reqRole || reqRole === 'admin' || reqRole === 'programmer' || reqRole === 'custom')
            ? (official?.role || 'employee')
            : reqRole;

        const payload = {
          name: body.name || username,
          username,
          officialId: official?.id || username,
          role: safeRole,
          accountType: isExternalUser ? 'external' : 'internal',
          externalType: isExternalUser ? (body.externalType || (body.assignedBranch ? 'branch' : 'commission')) : '',
          department: body.department || '',
          unit: body.unit || '',
          jobTitle: body.jobTitle || '',
          education: body.education || '',
          phone: body.phone || body.phoneNumber || '',
          phoneNumber: body.phoneNumber || body.phone || '',
          workTraining: body.workTraining || '',
          permissions: createPermissions,
          permissionsCustomized: true,
          notifications: createNotifications,
          workplace: body.workplace || body.department || (Array.isArray(body.workplace) ? body.workplace[0] : '') || '',
          allowedScope: safeRole === 'admin' ? ['all'] : (Array.isArray(body.allowedScope) && body.allowedScope.length ? body.allowedScope : []),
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

        if (adminDb) {
          try {
            const sysRef = adminDb.collection('system_settings').doc('custom_user_perms');
            const customEntry = {
              permissions: createPermissions,
              notifications: createNotifications,
              permissionsCustomized: true,
              preservePermissions: true,
              phone: payload.phone,
              phoneNumber: payload.phoneNumber,
              accountType: payload.accountType,
              externalType: payload.externalType,
              department: payload.department,
              workplace: payload.workplace,
              externalEntity: payload.externalEntity,
              externalEntities: payload.externalEntities,
              assignedBranch: payload.assignedBranch,
              assignedReportKey: payload.assignedReportKey,
              reportAccessLevel: payload.reportAccessLevel,
              isExternalEntity: payload.isExternalEntity,
              updatedAt: payload.createdAt,
              _localUpdated: Date.now()
            };
            const keysPayload: Record<string, any> = { [created.uid]: customEntry };
            if (username) {
              keysPayload[username.toLowerCase()] = customEntry;
              keysPayload[username.toLowerCase().replace(/\./g, '_')] = customEntry;
              keysPayload[username.toLowerCase().replace(/_/g, '.')] = customEntry;
            }
            if (official?.id) keysPayload[official.id.toLowerCase()] = customEntry;
            if (body.name) {
              const n = cleanPersonName(body.name);
              if (n) keysPayload[n] = customEntry;
            }
            await sysRef.set(keysPayload, { merge: true }).catch(() => null);
          } catch (_) {}
        }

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

      const official = findOfficialStaffMember({ id: uid, name: body.name, username });
      const isProg = isProgrammerRole({ id: uid, name: body.name, username });
      const reqRole = String(body.role || '').trim().toLowerCase();
      const safeRole = isProg
        ? 'admin'
        : (!reqRole || reqRole === 'admin' || reqRole === 'programmer' || reqRole === 'custom')
          ? (official?.role || 'employee')
          : reqRole;

      const updateData: Record<string, any> = {
        name: body.name,
        username,
        ...(official?.id ? { officialId: official.id } : {}),
        role: safeRole,
        accountType: hasExplicitExt ? 'external' : 'internal',
        ...(body.externalType !== undefined ? { externalType: body.externalType } : {}),
        department: hasExplicitExt && body.externalEntity ? body.externalEntity : (body.department || ''),
        unit: body.unit || '',
        jobTitle: body.jobTitle || '',
        education: body.education || '',
        phone: body.phone || body.phoneNumber || '',
        phoneNumber: body.phoneNumber || body.phone || '',
        workTraining: body.workTraining || '',
        permissions: cleanPermissions,
        permissionsCustomized: true,
        notifications: cleanNotifications,
        workplace: hasExplicitExt && body.externalEntity ? body.externalEntity : (body.workplace || body.department || (Array.isArray(body.workplace) ? body.workplace[0] : '') || ''),
        allowedScope: safeRole === 'admin' ? ['all'] : (Array.isArray(body.allowedScope) && body.allowedScope.length ? body.allowedScope : []),
        ...(isInternalExplicit || body.externalType === 'commission' || body.externalType === 'custom' ? {
          assignedBranch: '',
          externalEntity: body.externalEntity || body.workplace || body.department || '',
          externalEntities: Array.isArray(body.externalEntities) && body.externalEntities.length > 0 ? body.externalEntities : [body.externalEntity || body.workplace || body.department || '']
        } : {
          assignedBranch: body.assignedBranch || '',
          externalEntity: hasExplicitExt ? (body.externalEntity || (Array.isArray(body.externalEntities) ? body.externalEntities.join('، ') : '')) : '',
          externalEntities: hasExplicitExt ? (Array.isArray(body.externalEntities) ? body.externalEntities : []) : [],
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
      updateData._localUpdated = Date.now();

      await saveUserDoc(uid, updateData);

      // Sync any duplicate docs in users_login for the same employee (e.g. haider.hadi vs haider_hadi vs Auth UID)
      let resolvedAuthUid = '';
      try {
        const uLower = username.toLowerCase();
        const uUnder = uLower.replace(/\./g, '_');
        const uDot = uLower.replace(/_/g, '.');
        const offId = String(official?.id || '').toLowerCase();

        // فحص ومزامنة حساب Firebase Auth المباشر بالبريد الإلكتروني
        if (adminAuth) {
          try {
            const authRecord = await adminAuth.getUserByEmail(`${uLower}@opdc.local`).catch(() => null);
            if (authRecord && authRecord.uid) {
              resolvedAuthUid = authRecord.uid;
              await saveUserDoc(authRecord.uid, updateData);
            }
          } catch (_) {}
        }

        if (adminDb) {
          const allSnap = await adminDb.collection('users_login').get();
          for (const d of allSnap.docs) {
            if (d.id === uid || d.id === resolvedAuthUid) continue;
            const dData = d.data();
            const dId = d.id.toLowerCase();
            const dUser = String(dData.username || '').trim().toLowerCase();
            const dOff = String(dData.officialId || '').trim().toLowerCase();
            const matched =
              (uLower && (dId === uLower || dId === uUnder || dId === uDot || dUser === uLower || dUser === uUnder || dUser === uDot)) ||
              (offId && (dId === offId || dUser === offId || dOff === offId)) ||
              (resolvedAuthUid && d.id === resolvedAuthUid) ||
              (body.name && isNameMatch(dData.name || dData.displayName || '', body.name));
            if (matched) {
              const existD = d.data() || {};
              await d.ref.set({
                ...existD,
                ...updateData,
                permissions: cleanPermissions,
                notifications: cleanNotifications
              }, { merge: false }).catch(() => null);
            }
          }
        }
      } catch (_) {}

      if (adminDb) {
        try {
          const sysRef = adminDb.collection('system_settings').doc('custom_user_perms');
          const customEntry = {
            permissions: cleanPermissions,
            notifications: cleanNotifications,
            permissionsCustomized: true,
            preservePermissions: true,
            phone: updateData.phone,
            phoneNumber: updateData.phoneNumber,
            accountType: updateData.accountType,
            externalType: updateData.externalType,
            department: updateData.department,
            workplace: updateData.workplace,
            externalEntity: updateData.externalEntity,
            externalEntities: updateData.externalEntities,
            assignedBranch: updateData.assignedBranch,
            assignedReportKey: updateData.assignedReportKey,
            reportAccessLevel: updateData.reportAccessLevel,
            isExternalEntity: updateData.isExternalEntity,
            updatedAt: updateData.updatedAt,
            _localUpdated: Date.now()
          };
          const keysPayload: Record<string, any> = { [uid]: customEntry };
          if (resolvedAuthUid) {
            keysPayload[resolvedAuthUid] = customEntry;
          }
          if (username) {
            keysPayload[username.toLowerCase()] = customEntry;
            keysPayload[username.toLowerCase().replace(/\./g, '_')] = customEntry;
            keysPayload[username.toLowerCase().replace(/_/g, '.')] = customEntry;
          }
          if (official?.id) keysPayload[official.id.toLowerCase()] = customEntry;
          if (body.name) {
            const n = cleanPersonName(body.name);
            if (n) keysPayload[n] = customEntry;
          }
          await sysRef.set(keysPayload, { merge: true }).catch(() => null);
        } catch (_) {}
      }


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
