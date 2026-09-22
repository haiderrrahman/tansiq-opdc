import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { STAFF_DATA } from '@/lib/staffData';

export const runtime = 'nodejs';

function normalizeUsername(username: string) {
  return String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) throw new Error('غير مصرح');

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const decoded = await adminAuth.verifyIdToken(token);
    const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
    if (!snap.exists || snap.data()?.role !== 'admin') {
      throw new Error('صلاحية مدير مطلوبة');
    }

    let createdCount = 0;
    let updatedCount = 0;
    let errors: any[] = [];

    for (const staff of STAFF_DATA) {
      const email = `${staff.id}@opdc.local`;
      const password = `${staff.id}12345`; // Default password

      try {
        let userRecord;
        try {
          userRecord = await adminAuth.getUserByEmail(email);
          // Update existing
          await adminAuth.updateUser(userRecord.uid, {
            displayName: staff.name,
          });
          
          await adminDb.collection('users_login').doc(userRecord.uid).set({
            name: staff.name,
            username: staff.id,
            role: staff.role,
            department: staff.department,
            unit: staff.unit,
            jobTitle: staff.jobTitle,
            education: staff.education,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          
          updatedCount++;
        } catch (e: any) {
          if (e.code === 'auth/user-not-found') {
            // Create new
            userRecord = await adminAuth.createUser({
              email,
              password,
              displayName: staff.name,
              disabled: false,
            });

            await adminDb.collection('users_login').doc(userRecord.uid).set({
              name: staff.name,
              username: staff.id,
              role: staff.role,
              department: staff.department,
              unit: staff.unit,
              jobTitle: staff.jobTitle,
              education: staff.education,
              isActive: true,
              email,
              createdAt: new Date().toISOString(),
            });

            createdCount++;
          } else {
            throw e;
          }
        }
      } catch (err: any) {
        errors.push({ id: staff.id, error: err.message });
      }
    }

    return NextResponse.json({ ok: true, createdCount, updatedCount, errors });
  } catch (error: any) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  }
}
