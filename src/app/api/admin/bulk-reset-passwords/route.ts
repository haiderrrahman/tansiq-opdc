import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) throw new Error('غير مصرح');

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const decoded = await adminAuth.verifyIdToken(token);
    
    // Check role in Firestore
    const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
    const userData = userDoc.data();
    
    // Allow only admin
    if (userData?.role !== 'admin' && decoded.email !== 'haider.opdc@gmail.com' && decoded.uid !== '1') {
      throw new Error('صلاحيات غير كافية');
    }

    let resetCount = 0;
    let nextPageToken;

    // Loop through all users
    do {
      const listUsersResult = await adminAuth.listUsers(1000, nextPageToken);
      
      for (const userRecord of listUsersResult.users) {
        // Skip admin user (The Programmer account)
        const isProgrammer = userRecord.customClaims?.role === 'admin' 
                           || userRecord.email?.includes('haider') 
                           || userRecord.email === 'admin@logsty.com';
                           
        if (isProgrammer) {
          continue;
        }

        // Check if user has never logged in.
        // In Firebase Auth, lastSignInTime is usually equal to creationTime if never logged in,
        // or undefined/null.
        const neverLoggedIn = 
          !userRecord.metadata.lastSignInTime || 
          userRecord.metadata.lastSignInTime === userRecord.metadata.creationTime;

        if (neverLoggedIn) {
          try {
            await adminAuth.updateUser(userRecord.uid, {
              password: '11112222'
            });
            resetCount++;
          } catch (e) {
            console.error(`Failed to reset password for ${userRecord.uid}:`, e);
          }
        }
      }

      nextPageToken = listUsersResult.pageToken;
    } while (nextPageToken);

    return NextResponse.json({ success: true, message: `تم تصفير كلمة المرور لـ ${resetCount} حساب (الحسابات التي لم تسجل دخول).` });

  } catch (error: any) {
    console.error('Error in bulk reset:', error);
    return NextResponse.json({ error: error.message || 'حدث خطأ أثناء تصفير الحسابات' }, { status: 500 });
  }
}
