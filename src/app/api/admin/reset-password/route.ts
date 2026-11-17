import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ error: 'غير مصرح: يرجى تسجيل الدخول مجدداً' }, { status: 401 });
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const decoded = await adminAuth.verifyIdToken(token);
    
    const body = await req.json().catch(() => ({}));
    const uid = body.uid || decoded.uid;
    const newPassword = body.newPassword;

    if (!uid) {
      return NextResponse.json({ error: 'معرف المستخدم (UID) مطلوب' }, { status: 400 });
    }

    const isSelfChange = decoded.uid === uid;

    // 1. Authorization: Allow user to change their own password, or admin/manager to change other users' passwords
    let isAuthorized = isSelfChange || 
                       decoded.email === 'haider.opdc@gmail.com' || 
                       decoded.email === 'haider@opdc.local' || 
                       decoded.email === 'haider_rahman@opdc.local' || 
                       decoded.email === 'haider.rahman@opdc.local' || 
                       decoded.email?.startsWith('admin');

    if (!isAuthorized) {
      try {
        const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
        const userData = userDoc.data();
        if (userData?.role === 'admin' || userData?.role === 'department_manager' || userData?.role === 'director') {
          isAuthorized = true;
        }
      } catch (dbErr: any) {
        console.warn('Firestore role check warning (possible quota limit):', dbErr?.message);
        if (decoded.email && (decoded.email.includes('admin') || decoded.email.includes('manager'))) {
          isAuthorized = true;
        }
      }
    }

    if (!isAuthorized) {
      return NextResponse.json({ error: 'صلاحيات غير كافية: العملية تتطلب صلاحية إدارة النظام' }, { status: 403 });
    }

    const passwordToSet = newPassword ? String(newPassword).trim() : '11112222';
    if (passwordToSet.length < 6) {
      return NextResponse.json({ error: 'كلمة المرور يجب أن تتكون من 6 خانات على الأقل' }, { status: 400 });
    }

    let authUpdated = false;
    let targetEmail = '';

    // First attempt: direct updateUser by uid
    try {
      await adminAuth.updateUser(uid, {
        password: passwordToSet,
      });
      authUpdated = true;
    } catch (authErr: any) {
      console.warn('Direct updateUser by UID failed:', authErr?.message);
      
      // If user not found by UID, try fetching email or try lookup
      if (authErr?.code === 'auth/user-not-found' || authErr?.message?.includes('user-not-found')) {
        try {
          const uDoc = await adminDb.collection('users_login').doc(uid).get();
          targetEmail = uDoc.data()?.email || `${uDoc.data()?.username}@opdc.local`;
          if (targetEmail) {
            const userRecord = await adminAuth.getUserByEmail(targetEmail);
            await adminAuth.updateUser(userRecord.uid, { password: passwordToSet });
            authUpdated = true;
          }
        } catch (lookupErr: any) {
          console.error('Email lookup fallback failed:', lookupErr?.message);
        }
      } else if (authErr?.message?.includes('RESOURCE_EXHAUSTED') || authErr?.code === 'auth/quota-exceeded') {
        // Retry with a brief delay (exponential backoff)
        await new Promise(r => setTimeout(r, 600));
        try {
          await adminAuth.updateUser(uid, { password: passwordToSet });
          authUpdated = true;
        } catch (retryErr: any) {
          console.error('Retry after quota warning failed:', retryErr);
        }
      }
      
      if (!authUpdated) {
        throw authErr;
      }
    }

    // Attempt to update metadata in Firestore without crashing if quota exhausted
    try {
      await adminDb.collection('users_login').doc(uid).set({
        requirePasswordReset: false,
        passwordUpdatedAt: new Date().toISOString(),
        passwordUpdatedBy: decoded.uid,
      }, { merge: true });
    } catch (fsErr) {
      console.warn('Could not write password reset timestamp to Firestore (quota exhausted), but Auth password succeeded:', fsErr);
    }

    // Log activity to activity_logs directly via adminDb
    try {
      let targetName = '';
      let targetDept = '';
      try {
        const uDoc = await adminDb.collection('users_login').doc(uid).get();
        const uData = uDoc.data();
        targetName = uData?.name || uData?.displayName || uData?.username || '';
        targetDept = uData?.department || '';
      } catch {}

      // اسم المنفّذ الحقيقي (المسؤول أو الموظف نفسه) — لا اسم الموظف المستهدف
      let actorName = decoded.name || '';
      let actorDept = '';
      try {
        const aDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
        const a = aDoc.exists ? aDoc.data() : null;
        if (a?.name) actorName = a.name;
        actorDept = a?.department || '';
      } catch {}
      if (!actorName) actorName = decoded.email ? String(decoded.email).split('@')[0] : 'مستخدم';
      const isSelf = decoded.uid === uid;
      const actionTitle = isSelf ? 'تغيير كلمة المرور' : 'إعادة تعيين كلمة المرور';
      const detailsMsg = isSelf 
        ? `قام الموظف (${targetName || actorName}) بتغيير كلمة المرور لحسابه الشخصي`
        : `قام المسؤول (${actorName}) بإعادة تعيين كلمة المرور للموظف (${targetName || uid})`;

      await adminDb.collection('activity_logs').add({
        uid: decoded.uid,
        userId: decoded.uid,
        actorId: decoded.uid,
        userName: actorName,
        name: actorName,
        actorName,
        targetUserId: uid,
        targetUserName: targetName || uid,
        email: decoded.email || '',
        department: (isSelf ? targetDept : actorDept) || 'عام',
        date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baghdad' }).format(new Date()),
        role: isSelf ? 'موظف' : 'مسؤول النظام',
        action: actionTitle,
        activity: actionTitle,
        details: detailsMsg,
        timestamp: new Date(),
        createdAt: new Date().toISOString(),
        actorUid: decoded.uid,
        isSelfChange: isSelf,
      });
    } catch (logErr) {
      console.warn('Logging password change to activity_logs failed:', logErr);
    }

    return NextResponse.json({ 
      success: true, 
      message: `تمت إعادة تعيين كلمة المرور بنجاح إلى: ${passwordToSet}` 
    });

  } catch (error: any) {
    console.error('Error resetting password:', error);
    return NextResponse.json({ 
      error: error?.message?.includes('RESOURCE_EXHAUSTED') 
        ? 'تم تجاوز حد الاستعلامات اليومي لخطة فايربيس (Quota Limit). يرجى المحاولة بعد قليل أو مراجعة إدارة المشروع.'
        : (error.message || 'حدث خطأ أثناء إعادة تعيين كلمة المرور') 
    }, { status: 500 });
  }
}
