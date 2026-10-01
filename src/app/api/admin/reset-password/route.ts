import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) throw new Error('غير مصرح: يرجى تسجيل الدخول');

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const decoded = await adminAuth.verifyIdToken(token);
    
    // Check role in Firestore
    const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
    const userData = userDoc.data();
    
    // Allow only admin, department_manager, or system superadmin
    if (userData?.role !== 'admin' && userData?.role !== 'department_manager' && decoded.email !== 'haider.opdc@gmail.com') {
      throw new Error('صلاحيات غير كافية: العملية تتطلب صلاحية إدارة النظام');
    }

    const { uid, newPassword } = await req.json();
    if (!uid) {
      return NextResponse.json({ error: 'معرف المستخدم (UID) مطلوب' }, { status: 400 });
    }

    const passwordToSet = newPassword ? String(newPassword).trim() : '11112222';
    if (passwordToSet.length < 8) {
      return NextResponse.json({ error: 'كلمة المرور يجب أن تتكون من 8 خانات على الأقل' }, { status: 400 });
    }

    await adminAuth.updateUser(uid, {
      password: passwordToSet,
    });

    return NextResponse.json({ 
      success: true, 
      message: `تم إعادة تعيين كلمة المرور بنجاح إلى: ${passwordToSet}` 
    });

  } catch (error: any) {
    console.error('Error resetting password:', error);
    return NextResponse.json({ error: error.message || 'حدث خطأ أثناء إعادة تعيين كلمة المرور' }, { status: 500 });
  }
}
