import { NextRequest, NextResponse } from 'next/server';
import { getServerActor } from '@/lib/serverActor';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { collection as clientCollection, getDocs as clientGetDocs, getDoc as clientGetDoc, doc as clientDoc, setDoc as clientSetDoc, updateDoc as clientUpdateDoc, deleteDoc as clientDeleteDoc } from 'firebase/firestore';
import { isCoordinationDepartment, isProgrammerRole } from '@/lib/departments';
import { STAFF_DATA, OFFICIAL_EXTERNAL_ACCOUNTS, getOfficialStaffUsername, findOfficialExternalAccount } from '@/lib/staffData';
import {
  DEPT_DEFAULT_PERMISSIONS,
  findDivisionMapping,
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
  isNameMatch,
  cleanPersonName,
  normalizeArabic,
} from '@/lib/syncEngine';

export const runtime = 'nodejs';

const DEFAULT_EXTERNAL_ACCOUNTS: any[] = OFFICIAL_EXTERNAL_ACCOUNTS;

function buildSeededUsersFromStaff(): any[] {
  const staff = STAFF_DATA.map((official) => {
    const deptMapping = findDivisionMapping(official.department);
    const officialDept = deptMapping ? deptMapping.officialDeptName : official.department;
    const permsObj = getDefaultPermissionsForStaff(official);
    const isProg = isProgrammerRole(official);
    const loginUsername = getOfficialStaffUsername(official);
    return {
      id: loginUsername,
      uid: loginUsername,
      username: loginUsername,
      officialId: official.id,
      name: official.name,
      email: `${loginUsername}@opdc.local`,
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
  return [...staff, ...DEFAULT_EXTERNAL_ACCOUNTS];
}

class ForbiddenError extends Error {}

/** المنفّذ الموثّق فقط (لم يعد يُقبل actorUid من جسم الطلب، وكان المسار يقبل أي طلب بلا تسجيل دخول) */
async function resolveAdminActor(req: NextRequest, _body?: any, opts: { write?: boolean } = {}): Promise<{ uid: string }> {
  const actor = await getServerActor(req);
  if (!actor) throw new ForbiddenError('غير مصرح: يجب تسجيل الدخول');
  if (opts.write && !actor.isUserAdmin) {
    throw new ForbiddenError('مرفوض: إدارة الحسابات محصورة بإدارة النظام ومدير القسم');
  }
  // منح دور «أدمن/مبرمج» محصور بالمبرمج نفسه
  const b = _body || {};
  if (opts.write && !actor.isProgrammer && (b.role === 'admin' || b.isProgrammer === true || b.data?.role === 'admin' || b.updates?.role === 'admin')) {
    throw new ForbiddenError('مرفوض: منح صلاحية مدير النظام محصور بالمبرمج');
  }
  return { uid: actor.uid };
}

/** إزالة أي كلمة مرور محفوظة نصاً من الردود */
function stripSecrets<T extends Record<string, any>>(u: T): T {
  if (!u || typeof u !== 'object') return u;
  const { customPassword: _a, password: _b, newPassword: _c, tempPassword: _d, ...rest } = u as any;
  return rest as T;
}

function normalizeUsername(username: string) {
  return String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
}

export async function GET(req: NextRequest) {
  try {
    try {
      await resolveAdminActor(req);
    } catch (e: any) {
      return NextResponse.json({ ok: false, error: e?.message }, { status: 401 });
    }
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
            .limit(100)
            .get();
          logs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (_) {
          try {
            const logsSnap = await adminDb
              .collection('developer_chats')
              .doc('activity_logs_hub')
              .collection('messages')
              .limit(100)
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

    // قراءة قائمة الحسابات المحذوفة نهائياً لمنع استرجاعها من البذور
    let deletedUsersMap: Record<string, any> = {};
    try {
      const adminDb = getAdminDb();
      const delSnap = await adminDb.collection('system_settings').doc('deleted_users').get();
      if (delSnap.exists) {
        deletedUsersMap = delSnap.data() || {};
      }
    } catch (_) {
      try {
        const snap = await clientGetDoc(clientDoc(clientDb, 'system_settings', 'deleted_users'));
        if (snap.exists()) {
          deletedUsersMap = snap.data() || {};
        }
      } catch (_) {}
    }

    const isDeletedUser = (u: any): boolean => {
      const uUser = String(u.username || '').toLowerCase().trim();
      const uId = String(u.id || '').toLowerCase().trim();
      const uUid = String(u.uid || '').toLowerCase().trim();
      return Boolean(
        (uUser && deletedUsersMap[uUser]) ||
        (uId && deletedUsersMap[uId]) ||
        (uUid && deletedUsersMap[uUid])
      );
    };

    if (!users || users.length === 0) {
      users = buildSeededUsersFromStaff().filter((u) => !isDeletedUser(u));
    } else {
      // ضمان وجود الحسابات الخارجية الافتراضية إذا لم تكن مسجلة بعد في users_login ولم تكن محذوفة
      DEFAULT_EXTERNAL_ACCOUNTS.forEach((defAcc) => {
        const cleanDef = defAcc.username.toLowerCase();
        if (isDeletedUser(defAcc)) return;
        const exists = users.some((u: any) =>
          String(u.id || '').toLowerCase() === cleanDef ||
          String(u.uid || '').toLowerCase() === cleanDef ||
          String(u.username || '').toLowerCase() === cleanDef
        );
        if (!exists) {
          users.push(defAcc);
        }
      });
      users = users.filter((u) => !isDeletedUser(u));
    }

    const getDocTime = (d: any): number => {
      if (!d) return 0;
      if (typeof d.adminUpdatedAt === 'number' && d.adminUpdatedAt > 0) return d.adminUpdatedAt;
      if (typeof d._localUpdated === 'number') return d._localUpdated;
      if (d.updatedAt?.seconds) return d.updatedAt.seconds * 1000;
      if (d.updatedAt) {
        const t = new Date(d.updatedAt).getTime();
        if (!isNaN(t)) return t;
      }
      if (d.createdAt?.seconds) return d.createdAt.seconds * 1000;
      if (d.createdAt) {
        const t = new Date(d.createdAt).getTime();
        if (!isNaN(t)) return t;
      }
      return 0;
    };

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
      const uTime = getDocTime(u);
      const savedTime = getDocTime(savedCustom);
      const isCustomNewer = savedTime > uTime;
      const isUNewer = uTime >= savedTime && uTime > 0;

      const isActuallyExternal = 
        u.accountType === 'external' || 
        u.isExternalEntity === true || 
        Boolean(u.externalEntity) ||
        savedCustom?.accountType === 'external' ||
        savedCustom?.isExternalEntity === true ||
        Boolean(savedCustom?.externalEntity);

      if (savedCustom && typeof savedCustom === 'object') {
        const sourceForPerms = isUNewer && u.permissions && Object.keys(u.permissions).length > 0 ? u : savedCustom;
        const sourceForEntity = isUNewer ? u : savedCustom;
        const resolvedActive = sourceForEntity.isActive !== undefined
          ? (sourceForEntity.isActive !== false && sourceForEntity.accountSuspended !== true)
          : (merged.isActive !== false && merged.accountSuspended !== true);

        merged = {
          ...merged,
          isActive: resolvedActive,
          accountSuspended: !resolvedActive,
          permissions: (sourceForPerms.permissions && Object.keys(sourceForPerms.permissions).length > 0) ? sourceForPerms.permissions : (merged.permissions || {}),
          notifications: (sourceForPerms.notifications && Object.keys(sourceForPerms.notifications).length > 0) ? sourceForPerms.notifications : (merged.notifications || {}),
          permissionsCustomized: true,
          preservePermissions: true,
          accountType: sourceForEntity.accountType || merged.accountType,
          externalType: sourceForEntity.externalType || merged.externalType,
          externalEntity: sourceForEntity.externalEntity || merged.externalEntity,
          externalEntities: sourceForEntity.externalEntities || merged.externalEntities,
          assignedBranch: sourceForEntity.assignedBranch !== undefined ? sourceForEntity.assignedBranch : merged.assignedBranch,
          department: sourceForEntity.department || merged.department,
          workplace: sourceForEntity.workplace || merged.workplace,
          assignedReportKey: sourceForEntity.assignedReportKey || merged.assignedReportKey,
          reportAccessLevel: sourceForEntity.reportAccessLevel || merged.reportAccessLevel,
          isExternalEntity: sourceForEntity.isExternalEntity !== undefined ? sourceForEntity.isExternalEntity : merged.isExternalEntity,
        };
      }

      if (isActuallyExternal) {
        const activeEntity = String(
          merged.externalEntity || 
          (Array.isArray(merged.externalEntities) && merged.externalEntities[0]) || 
          merged.department || 
          merged.workplace || 
          ''
        ).trim();
        const isBranch = activeEntity.startsWith('فرع ') || activeEntity === 'هيأة توزيع بغداد';
        merged.accountType = 'external';
        merged.isExternalEntity = true;
        merged.externalEntity = activeEntity;
        merged.externalEntities = activeEntity ? [activeEntity] : [];
        merged.department = activeEntity || 'جهة خارجية';
        merged.workplace = activeEntity || 'جهة خارجية';
        merged.assignedBranch = isBranch ? activeEntity : '';
        merged.externalType = isBranch ? 'branch' : 'commission';
      }

      return sanitizeUserRoleAndPermissions(merged);
    });

    // إضافة أي مستخدمين مخصصين مسجلين في customUserPerms إن لم يكونوا مسجلين في users
    Object.entries(customUserPerms).forEach(([k, savedCustom]: [string, any]) => {
      if (isDeletedUser(savedCustom) || !savedCustom || typeof savedCustom !== 'object') return;
      if (savedCustom.name || savedCustom.username) {
        const uName = String(savedCustom.username || k).toLowerCase().trim().replace(/^ext_/, '');
        const normN = normalizeArabic(cleanPersonName(savedCustom.name || ''));
        const exists = users.some((u: any) =>
          String(u.id || '').toLowerCase().replace(/^ext_/, '') === uName ||
          String(u.uid || '').toLowerCase().replace(/^ext_/, '') === uName ||
          String(u.username || '').toLowerCase().replace(/^ext_/, '') === uName ||
          (normN && normalizeArabic(cleanPersonName(u.name || '')) === normN)
        );
        if (!exists) {
          const isExt = savedCustom.accountType === 'external' || savedCustom.isExternalEntity === true || Boolean(savedCustom.externalEntity);
          const effectiveEntity =
            savedCustom.externalEntity ||
            (Array.isArray(savedCustom.externalEntities) && savedCustom.externalEntities[0]) ||
            savedCustom.department ||
            savedCustom.workplace ||
            (isExt ? 'جهة خارجية' : 'الإدارة والحاسبة');
          const isBranchEnt = isExt && (effectiveEntity.startsWith('فرع ') || effectiveEntity === 'هيأة توزيع بغداد');
          users.push({
            id: savedCustom.id || savedCustom.uid || uName,
            uid: savedCustom.uid || savedCustom.id || uName,
            username: savedCustom.username || uName,
            name: savedCustom.name || cleanPersonName(uName) || 'مستخدم مضاف',
            email: savedCustom.email || `${uName}@opdc.local`,
            role: savedCustom.role || 'employee',
            accountType: isExt ? 'external' : (savedCustom.accountType || 'internal'),
            isExternalEntity: isExt,
            externalEntity: isExt ? effectiveEntity : '',
            externalEntities: isExt ? (effectiveEntity ? [effectiveEntity] : []) : [],
            department: effectiveEntity,
            workplace: effectiveEntity,
            unit: savedCustom.unit || '',
            jobTitle: savedCustom.jobTitle || '',
            education: savedCustom.education || '',
            externalType: isExt ? (isBranchEnt ? 'branch' : (savedCustom.externalType || 'commission')) : '',
            assignedBranch: (isExt && isBranchEnt) ? effectiveEntity : '',
            isActive: savedCustom.isActive !== false,
            permissions: savedCustom.permissions || {},
            notifications: savedCustom.notifications || {},
            assignedReportKey: savedCustom.assignedReportKey || 'none',
            reportAccessLevel: savedCustom.reportAccessLevel || 'edit',
            assignedReports: savedCustom.assignedReports || [],
            permissionsCustomized: true,
            preservePermissions: true,
            createdAt: savedCustom.createdAt || savedCustom.updatedAt || new Date().toISOString(),
          });
        }
      }
    });

    users.sort((a: any, b: any) => {
      const aTime = a.createdAt?.seconds || (a.createdAt ? new Date(a.createdAt).getTime() / 1000 : 0) || 0;
      const bTime = b.createdAt?.seconds || (b.createdAt ? new Date(b.createdAt).getTime() / 1000 : 0) || 0;
      return bTime - aTime;
    });

    return NextResponse.json({
      ok: true,
      users: users.map(stripSecrets),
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
    let adminUser: { uid: string };
    try {
      adminUser = await resolveAdminActor(req, body, { write: true });
    } catch (e: any) {
      return NextResponse.json({ ok: false, success: false, message: e?.message, error: e?.message }, { status: 403 });
    }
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
              permissions: data.permissions !== undefined ? data.permissions : (existing.permissions || {}),
              permissionActions: data.permissionActions !== undefined ? data.permissionActions : (existing.permissionActions || {}),
              notifications: data.notifications !== undefined ? data.notifications : (existing.notifications || {}),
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
      const rawUsername = String(body.username || '').trim();
      if (/[\u0600-\u06FF]/.test(rawUsername) || rawUsername.includes('_') || /[^a-zA-Z0-9.-]/.test(rawUsername)) {
        return NextResponse.json(
          { ok: false, success: false, message: 'اسم المستخدم يقبل أحرف إنجليزية وأرقام فقط (لا يقبل اللغة العربية ولا الرمز _).', error: 'اسم المستخدم يقبل أحرف إنجليزية وأرقام فقط (لا يقبل اللغة العربية ولا الرمز _).' },
          { status: 400 }
        );
      }
      const username = rawUsername.toLowerCase().replace(/[^a-z0-9.-]/g, '').trim();
      const password = String(body.password || '');
      if (!username) throw new Error('اسم المستخدم مطلوب.');
      if (password.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 رموز على الأقل.');

      // إزالة اسم المستخدم الجديد من قائمة المحذوفين إن وُجد سابقاً لضمان بقائه وعدم اختفائه
      if (adminDb) {
        try {
          const { FieldValue } = await import('firebase-admin/firestore');
          await adminDb.collection('system_settings').doc('deleted_users').set({
            [username]: FieldValue.delete(),
            [`${username}@opdc.local`]: FieldValue.delete(),
          }, { merge: true }).catch(() => {});
        } catch (_) {}
      }

      const email = `${username}@opdc.local`;
      let created: any = { uid: String(body.uid || username) };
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
            const existingAuth = await adminAuth.getUserByEmail(email).catch(() => null);
            if (existingAuth) {
              await adminAuth.updateUser(existingAuth.uid, {
                password,
                displayName: body.name || username,
                disabled: false,
              }).catch(() => null);
              created = existingAuth;
            } else {
              console.warn('AdminAuth createUser fallback notice:', authCreateErr?.message);
            }
          }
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
          isActive: body.isActive !== false,
          accountSuspended: body.isActive === false,
          webAccountActive: body.isActive !== false,
          email,
          // كلمة المرور لا تُحفظ نصاً في قاعدة البيانات (القواعد تسمح بقراءة الوثائق)
          passwordUpdatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          createdBy: adminUser.uid,
        };

        await saveUserDoc(created.uid, payload);

        if (adminDb) {
          try {
            const sysRef = adminDb.collection('system_settings').doc('custom_user_perms');
            const customEntry = {
              id: created.uid,
              uid: created.uid,
              name: payload.name,
              username: payload.username,
              email: payload.email,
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

    if (action === 'update' || action === 'update_permissions' || action === 'updateUser') {
      const uid = String(body.uid || body.id || body.username || '');
      if (!uid) throw new Error('معرف المستخدم مفقود.');

      const username = normalizeUsername(body.username || uid);
      const email = username ? `${username}@opdc.local` : undefined;
      const newPass = body.password && String(body.password).trim().length >= 6 ? String(body.password).trim() : (body.customPassword && String(body.customPassword).trim().length >= 6 ? String(body.customPassword).trim() : '');
      const authUpdatePayload: any = {};
      if (body.name || username) authUpdatePayload.displayName = body.name || username;
      if (newPass) {
        authUpdatePayload.password = newPass;
      }
      if (body.isActive !== undefined) {
        authUpdatePayload.disabled = body.isActive === false;
      }

      let resolvedAuthUid = uid;
      const dotUsername = username.replace(/_/g, '.');
      const underUsername = username.replace(/\./g, '_');
      const candidateAuthEmails = Array.from(
        new Set([email, dotUsername ? `${dotUsername}@opdc.local` : '', underUsername ? `${underUsername}@opdc.local` : ''].filter(Boolean))
      );
      if (adminAuth) {
        // البحث عن المعرف الحقيقي في التوثيق بكافة صيغ البريد المحتملة (نقطة أو شرطة سفلية)
        for (const candEmail of candidateAuthEmails) {
          try {
            const authUser = await adminAuth.getUserByEmail(candEmail!);
            if (authUser?.uid) {
              resolvedAuthUid = authUser.uid;
              break;
            }
          } catch (_) {}
        }

        if (Object.keys(authUpdatePayload).length > 0) {
          try {
            await adminAuth.updateUser(resolvedAuthUid, authUpdatePayload);
          } catch (authErr: any) {
            console.warn('Auth update non-fatal warning:', authErr?.message);
          }
        }
      }

      const isExternal = 
        body.accountType === 'external' || 
        body.isExternalEntity === true || 
        Boolean(body.externalEntity && !String(body.externalEntity).includes('التنسيق والمتابعة'));

      const accurateWorkplace = String(body.externalEntity || body.department || body.workplace || '').trim() || (isExternal ? 'جهة خارجية' : '');
      const isBranchType = isExternal && (
        accurateWorkplace.startsWith('فرع ') || 
        accurateWorkplace === 'هيأة توزيع بغداد' || 
        (body.externalType === 'branch' && !accurateWorkplace)
      );
      const branchVal = isBranchType ? String(body.assignedBranch || accurateWorkplace || '').trim() : '';

      const updateData: Record<string, any> = {
        ...(body.accountType ? { accountType: body.accountType } : {}),
        ...(body.isExternalEntity !== undefined ? { isExternalEntity: body.isExternalEntity } : {}),
        ...(body.externalType !== undefined ? { externalType: body.externalType } : {}),
        ...(body.externalEntity !== undefined ? { externalEntity: body.externalEntity } : {}),
        ...(body.externalEntities !== undefined ? { externalEntities: body.externalEntities } : {}),
        ...(body.department !== undefined ? { department: body.department } : {}),
        ...(body.workplace !== undefined ? { workplace: body.workplace } : {}),
        assignedBranch: branchVal,
        ...(body.assignedReportKey !== undefined ? { assignedReportKey: body.assignedReportKey } : {}),
        ...(body.reportAccessLevel !== undefined ? { reportAccessLevel: body.reportAccessLevel } : {}),
        ...(body.assignedReports !== undefined ? { assignedReports: body.assignedReports } : {}),
        ...(isExternal ? {
          accountType: 'external',
          isExternalEntity: true,
          externalType: isBranchType ? 'branch' : 'commission',
          assignedBranch: branchVal,
          workplace: accurateWorkplace,
          department: accurateWorkplace,
          externalEntity: accurateWorkplace,
          externalEntities: accurateWorkplace ? [accurateWorkplace] : [],
        } : {}),
        ...(body.permissions !== undefined ? { permissions: body.permissions } : {}),
        ...(body.permissionActions !== undefined ? { permissionActions: body.permissionActions } : {}),
        ...(body.notifications !== undefined ? { notifications: body.notifications } : {}),
        ...(body.committeeEntities !== undefined ? { committeeEntities: body.committeeEntities } : {}),
        ...(body.unit !== undefined ? { unit: body.unit } : {}),
        ...(body.jobTitle !== undefined ? { jobTitle: body.jobTitle } : {}),
        ...(body.education !== undefined ? { education: body.education } : {}),
        ...(body.officialId ? { officialId: body.officialId } : {}),
        ...(body.role ? { role: body.role } : {}),
        ...(body.isActive !== undefined ? {
          isActive: Boolean(body.isActive),
          accountSuspended: !body.isActive,
          webAccountActive: Boolean(body.isActive),
          accountStatus: body.isActive ? 'نشط' : 'موقوف',
          suspensionReason: body.isActive ? '' : String(body.suspensionReason || '').trim(),
        } : {}),
        ...(newPass ? {
          requirePasswordReset: false,
          passwordUpdatedAt: new Date().toISOString(),
        } : {}),
        permissionsCustomized: true,
        preservePermissions: true,
        updatedAt: new Date().toISOString(),
        _localUpdated: Number(body.adminUpdatedAt) || Date.now(),
        adminUpdatedAt: Number(body.adminUpdatedAt) || Date.now()
      };
      if (body.name) updateData.name = body.name;
      if (username) {
        updateData.username = username;
        updateData.email = `${username}@opdc.local`;
      }
      if (resolvedAuthUid) updateData.uid = resolvedAuthUid;
      if (body.phone || body.phoneNumber) {
        updateData.phone = body.phone || body.phoneNumber;
        updateData.phoneNumber = body.phone || body.phoneNumber;
      }
      if (body.externalType !== undefined) updateData.externalType = body.externalType;

      const docIdsToUpdate = new Set<string>();
      if (uid) docIdsToUpdate.add(uid);
      if (resolvedAuthUid) docIdsToUpdate.add(resolvedAuthUid);
      if (username) docIdsToUpdate.add(username);
      if (body.id) docIdsToUpdate.add(String(body.id));
      if (body.officialId) docIdsToUpdate.add(String(body.officialId));
      if (Array.isArray(body.candidateDocIds)) {
        body.candidateDocIds.forEach((id: any) => id && docIdsToUpdate.add(String(id)));
      }

      if (adminDb && username) {
        try {
          const extraUsernames: string[] = Array.isArray(body.mergedUsernames)
            ? body.mergedUsernames.map((x: any) => normalizeUsername(x)).filter(Boolean)
            : [];
          if (body.previousUsername) extraUsernames.push(normalizeUsername(body.previousUsername));
          const userVariants = Array.from(new Set([
            username,
            dotUsername,
            underUsername,
            ...extraUsernames,
            ...extraUsernames.map((u) => u.replace(/_/g, '.')),
            ...extraUsernames.map((u) => u.replace(/\./g, '_')),
          ].filter(Boolean)));
          for (const uv of userVariants) {
            const qSnap = await adminDb.collection('users_login').where('username', '==', uv).get();
            qSnap.docs.forEach((d) => docIdsToUpdate.add(d.id));
          }
          for (const ce of candidateAuthEmails) {
            const qEmail = await adminDb.collection('users_login').where('email', '==', ce).get();
            qEmail.docs.forEach((d) => docIdsToUpdate.add(d.id));
          }
          if (body.officialId) {
            const qOff = await adminDb.collection('users_login').where('officialId', '==', String(body.officialId)).get();
            qOff.docs.forEach((d) => docIdsToUpdate.add(d.id));
          }
        } catch (_) {}
      }

      // تحديث الوثائق الموجودة فعلاً + وثيقة اسم المستخدم ووثيقة الـ UID الحقيقي
      const existingIds = new Set<string>();
      if (adminDb) {
        await Promise.all(Array.from(docIdsToUpdate).map(async (dId) => {
          try {
            const s = await adminDb.collection('users_login').doc(dId).get();
            if (s.exists) existingIds.add(dId);
          } catch (_) {}
        }));
      }
      for (const dId of Array.from(docIdsToUpdate)) {
        if (existingIds.size === 0 || existingIds.has(dId) || dId === username || dId === resolvedAuthUid) {
          await saveUserDoc(dId, updateData);
        }
      }

      const keysPayload: Record<string, any> = {};
      docIdsToUpdate.forEach((k) => {
        const lower = String(k).trim().toLowerCase();
        if (!lower || /[./#$\[\]]/.test(lower)) return;
        keysPayload[lower] = updateData;
      });
      if (underUsername && !/[./#$\[\]]/.test(underUsername)) {
        keysPayload[underUsername.toLowerCase()] = updateData;
      }
      if (body.name) {
        const cleanN = cleanPersonName(body.name);
        const normN = normalizeArabic(cleanN);
        if (normN && !/[./#$\[\]]/.test(normN)) keysPayload[normN] = updateData;
      }

      if (adminDb) {
        try {
          const sysRef = adminDb.collection('system_settings').doc('custom_user_perms');
          await sysRef.set(keysPayload, { merge: true });
        } catch (_) {}
      }
      try {
        await clientSetDoc(clientDoc(clientDb, 'system_settings', 'custom_user_perms'), keysPayload, { merge: true });
      } catch (_) {}

      return NextResponse.json({ ok: true, success: true, user: updateData });
    }

    if (action === 'resetPassword') {
      const uid = String(body.uid || body.id || body.username || '');
      const username = normalizeUsername(body.username || (/^[a-z0-9_.]{2,22}$/i.test(uid) ? uid : ''));
      const password = String(body.password || body.newPassword || '').trim();
      if (!uid && !username) throw new Error('معرف المستخدم مفقود.');
      if (password.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 رموز على الأقل.');

      let userData: Record<string, any> = {};
      if (adminDb && uid) {
        try {
          const userSnap = await adminDb.collection('users_login').doc(uid).get();
          userData = userSnap.data() || {};
        } catch (_) {}
      }
      const effectiveUsername = username || normalizeUsername(userData.username || '');
      const email = body.email || userData.email || (effectiveUsername ? `${effectiveUsername}@opdc.local` : '');

      if (adminAuth) {
        try {
          await adminAuth.updateUser(uid, { password });
        } catch (authErr: any) {
          try {
            if (email) {
              const byEmail = await adminAuth.getUserByEmail(email).catch(() => null);
              if (byEmail) {
                await adminAuth.updateUser(byEmail.uid, { password });
              } else {
                await adminAuth.createUser({
                  ...(uid && uid.length >= 6 ? { uid } : {}),
                  email,
                  password,
                  displayName: body.name || userData.name || effectiveUsername || uid,
                  disabled: false,
                });
              }
            }
          } catch (fallbackErr: any) {
            console.warn('AdminAuth resetPassword non-fatal fallback notice:', fallbackErr?.message || authErr?.message);
          }
        }
      }

      const nowIso = new Date().toISOString();
      const passPayload: Record<string, any> = {
        requirePasswordReset: false,
        passwordUpdatedAt: nowIso,
        passwordUpdatedBy: adminUser.uid,
        updatedAt: nowIso,
        _localUpdated: Date.now(),
      };
      if (effectiveUsername) {
        passPayload.username = effectiveUsername;
        passPayload.email = `${effectiveUsername}@opdc.local`;
      }
      if (body.name || userData.name) {
        passPayload.name = body.name || userData.name;
      }

      const targetIds = new Set<string>([uid, effectiveUsername].filter(Boolean));
      for (const tId of Array.from(targetIds)) {
        await saveUserDoc(tId, passPayload).catch(() => null);
      }

      const keysPayload: Record<string, any> = {};
      targetIds.forEach((k) => {
        const lower = String(k).trim().toLowerCase();
        if (!lower) return;
        keysPayload[lower] = passPayload;
        if (lower.includes('.')) keysPayload[lower.replace(/\./g, '_')] = passPayload;
        if (lower.includes('_')) keysPayload[lower.replace(/_/g, '.')] = passPayload;
      });
      if (passPayload.name) {
        const cleanN = cleanPersonName(passPayload.name);
        if (cleanN) keysPayload[cleanN] = passPayload;
      }
      if (Object.keys(keysPayload).length > 0) {
        if (adminDb) {
          await adminDb.collection('system_settings').doc('custom_user_perms').set(keysPayload, { merge: true }).catch(() => null);
        }
        await clientSetDoc(clientDoc(clientDb, 'system_settings', 'custom_user_perms'), keysPayload, { merge: true }).catch(() => null);
      }

      return NextResponse.json({ ok: true });
    }

    if (action === 'toggleActive' || action === 'setActive') {
      const uid = String(body.uid || '');
      const username = normalizeUsername(body.username || '');
      const email = username ? `${username}@opdc.local` : '';
      const isActive = body.isActive !== false;
      const stampNow = Number(body.adminUpdatedAt) || Date.now();
      if (!uid && !username) throw new Error('معرف المستخدم مفقود.');
      if (uid === adminUser.uid && !isActive) throw new Error('لا يمكن تعطيل حساب المدير المستخدم حالياً.');

      let authUid = uid;
      if (adminAuth) {
        try {
          if (email) {
            const byEmail = await adminAuth.getUserByEmail(email).catch(() => null);
            if (byEmail?.uid) authUid = byEmail.uid;
          }
          await adminAuth.updateUser(authUid, { disabled: !isActive });
        } catch (_) {}
      }

      const targetIds = new Set<string>([uid, authUid, username, username.replace(/\./g, '_'), username.replace(/_/g, '.')].filter(Boolean));
      if (adminDb && username) {
        try {
          const qSnap = await adminDb.collection('users_login').where('username', '==', username).get();
          qSnap.docs.forEach((d: any) => targetIds.add(d.id));
        } catch (_) {}
      }

      const statusPayload = {
        isActive,
        accountSuspended: !isActive,
        webAccountActive: isActive,
        accountStatus: isActive ? 'نشط' : 'موقوف',
        suspensionReason: isActive ? '' : String(body.suspensionReason || '').trim(),
        updatedAt: new Date().toISOString(),
        _localUpdated: stampNow,
        adminUpdatedAt: stampNow,
        updatedBy: adminUser.uid,
      };

      for (const tId of Array.from(targetIds)) {
        try {
          if (adminDb) {
            await adminDb.collection('users_login').doc(tId).set(statusPayload, { merge: true });
          } else {
            await clientSetDoc(clientDoc(clientDb, 'users_login', tId), statusPayload, { merge: true });
          }
        } catch (_) {}
      }

      return NextResponse.json({ ok: true, isActive });
    }

    if (action === 'syncUsernamesFromAuth' || action === 'repairMissingUsernames') {
      if (!adminDb || !adminAuth) {
        return NextResponse.json({ ok: false, error: 'Admin Auth/DB unavailable' }, { status: 503 });
      }
      const isValidU = (v: any) => {
        const s = String(v || '').trim().toLowerCase();
        if (!s || s === '-' || /[\u0600-\u06FF]/.test(s) || s.startsWith('staff_') || s.startsWith('ext_name_')) return false;
        if (/^[a-z0-9]{24,36}$/i.test(s) && !s.includes('.') && !s.includes('_') && !s.includes('-')) return false;
        return /^[a-z0-9][a-z0-9._-]{1,50}$/.test(s);
      };
      const emailToU = (e: any) => {
        const raw = String(e || '').trim().toLowerCase();
        if (!raw.includes('@')) return '';
        const local = raw.split('@')[0].replace(/--k[0-9a-z]+$/i, '').trim();
        return isValidU(local) ? local : '';
      };

      // المصدر الوحيد المعتمد لأسماء الدخول هو Firebase Auth نفسه — ممنوع التخمين من الاسم العربي أو STAFF_DATA
      const authByUid = new Map<string, { username: string; email: string }>();
      let nextPageToken: string | undefined = undefined;
      do {
        const list = await adminAuth.listUsers(1000, nextPageToken);
        list.users.forEach((au) => {
          const u = emailToU(au.email);
          if (u && au.email) {
            authByUid.set(au.uid, { username: u, email: au.email.toLowerCase() });
          }
        });
        nextPageToken = list.pageToken;
      } while (nextPageToken);

      const snap = await adminDb.collection('users_login').get();
      let repairedCount = 0;
      const repairedItems: Array<{ docId: string; oldUsername: string; restoredUsername: string }> = [];

      for (const d of snap.docs) {
        const data = d.data() || {};
        if (data.isDeleted === true) continue;
        const authInfo = authByUid.get(d.id) || (data.uid ? authByUid.get(String(data.uid)) : undefined);
        if (!authInfo) continue;

        const currentU = String(data.username || '').trim().toLowerCase();
        const needsUpdate =
          action === 'syncUsernamesFromAuth'
            ? currentU !== authInfo.username
            : !isValidU(currentU);

        if (needsUpdate) {
          // نحدّث اسم الدخول والبريد فقط بدون أي مساس بالصلاحيات أو الإشعارات أو الشعبة
          await adminDb.collection('users_login').doc(d.id).update({
            username: authInfo.username,
            email: authInfo.email,
            authEmail: authInfo.email,
          }).catch(() => null);
          repairedCount++;
          repairedItems.push({ docId: d.id, oldUsername: currentU, restoredUsername: authInfo.username });
        }
      }

      return NextResponse.json({
        ok: true,
        repairedCount,
        totalAuthUsers: authByUid.size,
        repairedItems: repairedItems.slice(0, 50),
      });
    }

    if (action === 'delete') {
      const userId = String(body.userId || body.uid || body.id || '').trim();
      const username = normalizeUsername(body.username || body.userId || '');
      const userEmail = body.email || (username ? `${username}@opdc.local` : '');

      if (!userId && !username) {
        throw new Error('معرف الحساب أو اسم المستخدم مطلوب للحذف.');
      }

      // 1. حذف الحساب من Firebase Auth إذا كان متاحاً
      if (adminAuth) {
        if (userId) {
          try {
            await adminAuth.deleteUser(userId);
          } catch (err: any) {
            console.warn('[DELETE user] Auth deleteUser by uid error:', err?.message);
          }
        }
        if (userEmail) {
          try {
            const foundUser = await adminAuth.getUserByEmail(userEmail);
            if (foundUser?.uid && foundUser.uid !== userId) {
              await adminAuth.deleteUser(foundUser.uid);
            }
          } catch (err: any) {
            console.warn('[DELETE user] Auth deleteUser by email error:', err?.message);
          }
        }
      }

      // 2. حذف وثائق users_login من Firestore
      if (adminDb) {
        try {
          if (userId) await adminDb.collection('users_login').doc(userId).delete();
          if (username && username !== userId) await adminDb.collection('users_login').doc(username).delete();

          // حذف أي وثائق مسجلة بنفس اسم المستخدم
          if (username) {
            const snap = await adminDb.collection('users_login').where('username', '==', username).get();
            for (const d of snap.docs) {
              await d.ref.delete();
            }
          }
        } catch (dbErr) {
          console.warn('[DELETE user] adminDb delete error:', dbErr);
        }

        // حذف الصلاحيات المخصصة من custom_user_perms
        try {
          const sysRef = adminDb.collection('system_settings').doc('custom_user_perms');
          const snap = await sysRef.get();
          if (snap.exists) {
            const data = snap.data() || {};
            if (username && data[username]) delete data[username];
            if (userId && data[userId]) delete data[userId];
            await sysRef.set(data);
          }
        } catch (_) {}

        // تسجيل الحساب في قائمة الحسابات المحذوفة نهائياً لمنع ظهوره ثانية
        try {
          const delRef = adminDb.collection('system_settings').doc('deleted_users');
          const key = (username || userId).toLowerCase();
          const delPayload: Record<string, any> = {
            [key]: {
              deletedAt: new Date().toISOString(),
              deletedBy: adminUser.uid,
              name: body.name || username,
              uid: userId,
              username: username,
            }
          };
          if (userId && userId.toLowerCase() !== key) {
            delPayload[userId.toLowerCase()] = delPayload[key];
          }
          await delRef.set(delPayload, { merge: true });
        } catch (delErr) {
          console.warn('[DELETE user] Failed to record in deleted_users:', delErr);
        }

        // تسجيل العملية في activity_logs
        try {
          await adminDb.collection('activity_logs').add({
            action: 'delete_user',
            user: adminUser.uid || 'admin',
            userName: adminUser.uid || 'مدير النظام',
            details: `تم حذف حساب المستخدم (${body.name || username || userId}) نهائياً من قاعدة البيانات`,
            createdAt: new Date().toISOString(),
            timestamp: Date.now(),
          });
        } catch (_) {}
      }

      // الحذف المباشر عبر Client SDK كضمان إضافي
      try {
        if (userId) await clientDeleteDoc(clientDoc(clientDb, 'users_login', userId));
        if (username && username !== userId) await clientDeleteDoc(clientDoc(clientDb, 'users_login', username));
      } catch (_) {}

      return NextResponse.json({
        ok: true,
        success: true,
        message: `تم حذف حساب المستخدم «${body.name || username}» نهائياً بنجاح.`,
      });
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

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const url = new URL(req.url);
    const userId = url.searchParams.get('userId') || url.searchParams.get('uid') || body.userId || body.uid || body.id;
    const username = url.searchParams.get('username') || body.username;

    const fakeReq = new NextRequest(req.url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify({
        action: 'delete',
        userId,
        username,
        email: body.email,
        name: body.name,
      }),
    });
    return POST(fakeReq);
  } catch (err: any) {
    return NextResponse.json({ ok: false, message: err?.message || 'فشل حذف الحساب' }, { status: 500 });
  }
}
