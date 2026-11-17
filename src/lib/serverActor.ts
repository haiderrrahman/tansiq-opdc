/**
 * هوية المستخدم في مسارات الخادم: الـ middleware يتحقق من رمز الدخول ويمرر المعرّف الموثّق
 * عبر x-opdc-uid. هنا نقرأ ملفه (users_login) لمعرفة دوره.
 */
import { NextRequest } from 'next/server';
import { doc as clientDoc, getDoc as clientGetDoc } from 'firebase/firestore';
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
  let profile = await readProfileDoc(uid);
  if (!profile && email.endsWith('@opdc.local')) {
    const username = email.split('@')[0].replace(/--k[a-z0-9]+$/, '');
    const byName = await readProfileDoc(username);
    // وثيقة اسم المستخدم تُقبل فقط إذا كانت تعود لنفس بريد الدخول
    if (byName) {
      const emails = [byName.email, byName.authEmail, ...(Array.isArray(byName.authEmails) ? byName.authEmails : [])]
        .map((e: any) => String(e || '').toLowerCase());
      if (emails.includes(email) || String(byName.username || '').toLowerCase() === username) profile = byName;
    }
  }
  const role = String(profile?.role || '');
  const isProgrammer = Boolean(profile && (profile.isProgrammer === true || isProgrammerRole(profile)));
  const active = profile ? profile.isActive !== false && profile.accountSuspended !== true : false;
  return {
    uid,
    email,
    profile,
    role,
    isProgrammer: active && isProgrammer,
    isUserAdmin: active && (isProgrammer || ['admin', 'department_manager', 'director'].includes(role)),
  };
}
