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

    const { uid } = await req.json();
    if (!uid) {
      return NextResponse.json({ error: 'UID is required' }, { status: 400 });
    }

    await adminAuth.updateUser(uid, {
      password: '11112222'
    });

    return NextResponse.json({ success: true, message: 'تم إعادة تعيين كلمة المرور بنجاح إلى 11112222' });

  } catch (error: any) {
    console.error('Error resetting password:', error);
    return NextResponse.json({ error: error.message || 'حدث خطأ أثناء إعادة تعيين كلمة المرور' }, { status: 500 });
  }
}
