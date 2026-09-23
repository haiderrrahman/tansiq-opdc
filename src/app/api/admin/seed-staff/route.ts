import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { STAFF_DATA } from '@/lib/staffData';

export const runtime = 'nodejs';

function getFirstTwoWords(name: string) {
  if (!name) return '';
  return name.trim().split(/\s+/).slice(0, 2).join(' ');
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

    // Fetch all existing users to match by name
    const allUsersSnap = await adminDb.collection('users_login').get();
    const existingUsers: any[] = allUsersSnap.docs.map(doc => ({ uid: doc.id, ...doc.data() }));

    for (const staff of STAFF_DATA) {
      const email = `${staff.id}@opdc.local`;
      const password = `${staff.id}12345`; // Default password

      try {
        const staffFirstTwo = getFirstTwoWords(staff.name);
        
        // Find existing user by matching first two names
        let matchedUser: any = existingUsers.find((u: any) => getFirstTwoWords(u.name) === staffFirstTwo);
        
        // Fallback to email/username if name didn't match
        if (!matchedUser) {
          matchedUser = existingUsers.find((u: any) => u.username === staff.id || u.email === email);
        }

        if (matchedUser) {
          // Update existing
          // Only update name and missing fields, keep their role and previous input
          await adminAuth.updateUser(matchedUser.uid, {
            displayName: staff.name,
          });
          
          await adminDb.collection('users_login').doc(matchedUser.uid).set({
            name: staff.name, // Update to full name
            department: matchedUser.department || staff.department || '',
            unit: matchedUser.unit || staff.unit || '',
            jobTitle: matchedUser.jobTitle || staff.jobTitle || '',
            education: matchedUser.education || staff.education || '',
            // We intentionally do not overwrite their `role` to preserve previous input unless it's missing
            role: matchedUser.role || staff.role,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          
          updatedCount++;
        } else {
          // Create new
          const userRecord = await adminAuth.createUser({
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

          // Add to local array so subsequent matching in same batch works
          existingUsers.push({
            uid: userRecord.uid,
            name: staff.name,
            username: staff.id,
            email,
            role: staff.role,
          });

          createdCount++;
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
