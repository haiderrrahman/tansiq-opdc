/**
 * هوية المستخدم في مسارات الخادم: الـ middleware يتحقق من رمز الدخول ويمرر المعرّف الموثّق
 * عبر x-opdc-uid. هنا نقرأ ملفه (users_login) لمعرفة دوره.
 */
import { NextRequest } from 'next/server';
import { doc as clientDoc, getDoc as clientGetDoc, getDocs as clientGetDocs, query as clientQuery, where as clientWhere, collection as clientCollection, limit as clientLimit } from 'firebase/firestore';
import { db as clientDb } from '@/lib/firebase';
import { hasAdminCredentials, getAdminDb } from '@/lib/firebaseAdmin';
import { isProgrammerRole } from '@/lib/departments';
import { bearerFrom, verifyFirebaseIdToken } from '@/lib/idTokenVerify';

export type ServerActor = {
  uid: string;
  email: string;
  profile: Record<string, any> | null;
  role: string;
  isProgrammer: boolean;
  isUserAdmin: boolean; // إدارة الحسابات: المبرمج/الأدمن/مدير القسم
};

async function readProfileDoc(id: string): Promise<Record<string, any> | null> {
  if (!id) return null;
  if (hasAdminCredentials()) {
    try {
      const snap = await getAdminDb().collection('users_login').doc(id).get();
      if (snap.exists) return snap.data() || null;
    } catch { /* */ }
  }
  try {
    const snap = await clientGetDoc(clientDoc(clientDb, 'users_login', id));
    if (snap.exists()) return snap.data() || null;
  } catch { /* */ }
  return null;
}

// حساب المبرمج بالبريد الحرفي الكامل (حساب موجود فعلاً في Firebase Auth)
const PROGRAMMER_EMAILS = ['haider.rahman@opdc.local'];

async function findProfileByField(field: string, value: string): Promise<Record<string, any> | null> {
  if (!value) return null;
  if (hasAdminCredentials()) {
    try {
      const snap = await getAdminDb().collection('users_login').where(field, '==', value).limit(1).get();
      if (!snap.empty) return snap.docs[0].data() || null;
    } catch { /* */ }
  }
  try {
    const snap = await clientGetDocs(clientQuery(clientCollection(clientDb, 'users_login'), clientWhere(field, '==', value), clientLimit(1)));
    if (!snap.empty) return snap.docs[0].data() || null;
  } catch { /* */ }
  return null;
}

export async function getServerActor(req: NextRequest): Promise<ServerActor | null> {
  let uid = req.headers.get('x-opdc-uid') || '';
  let email = req.headers.get('x-opdc-email') || '';
  if (!uid) {
    // احتياط إذا استُدعي المسار دون المرور بالـ middleware
    const v = await verifyFirebaseIdToken(bearerFrom(req.headers.get('authorization')));
    if (!v || v.anonymous) return null;
    uid = v.uid;
    email = v.email;
  }
  // وثيقة الحساب قد تكون باسم الـ UID أو باسم المستخدم (بنقطة أو شخطة) أو بمعرّف آخر يحمل البريد/الـ UID
  let profile = await readProfileDoc(uid);
  if (!profile && email.endsWith('@opdc.local')) {
    const username = email.split('@')[0].replace(/--k[a-z0-9]+$/, '');
    for (const id of Array.from(new Set([username, username.replace(/\./g, '_'), username.replace(/_/g, '.')]))) {
      profile = await readProfileDoc(id);
      if (profile) break;
    }
    if (!profile) profile = await findProfileByField('authEmail', email);
    if (!profile) profile = await findProfileByField('email', email);
    if (!profile) profile = await findProfileByField('username', username);
  }
  if (!profile) profile = await findProfileByField('uid', uid);
  const role = String(profile?.role || '');
  const isProgrammer = PROGRAMMER_EMAILS.includes(email) ||
    Boolean(profile && (profile.isProgrammer === true || isProgrammerRole(profile)));
  const active = PROGRAMMER_EMAILS.includes(email) ||
    (profile ? profile.isActive !== false && profile.accountSuspended !== true : false);
  return {
    uid,
    email,
    profile,
    role,
    isProgrammer: active && isProgrammer,
    isUserAdmin: active && (isProgrammer || ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager', 'unit_manager'].includes(role)),
  };
}
