import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { isProgrammerRole } from '@/lib/departments';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const adminDb = getAdminDb();
    const snap = await adminDb.collection('system_settings').doc('org_chart').get();
    if (snap.exists) {
      return NextResponse.json({ success: true, data: snap.data() });
    }
    
    // Check fallback legacy collection
    const legacySnap = await adminDb.collection('performance_org_chart').doc('structure').get();
    if (legacySnap.exists && legacySnap.data()?.data) {
      return NextResponse.json({ success: true, data: legacySnap.data()?.data });
    }

    return NextResponse.json({ success: true, data: null });
  } catch (error: any) {
    console.warn('GET /api/org-chart warning:', error?.message);
    return NextResponse.json({ success: false, error: error?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول' }, { status: 401 });
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const decoded = await adminAuth.verifyIdToken(token);
    const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
    const profile = snap.data() || {};

    const role = profile.role || '';
    const dept = String(profile.department || '');
    const isProgrammer = profile.isProgrammer === true || isProgrammerRole(profile);
    const isQuality = dept.includes('جودة') || dept.includes('تقييم الأداء') || dept.includes('تقييم الاداء');
    const isLeader = [
      'admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2',
      'director', 'branch_manager', 'deputy_branch_manager', 'unit_manager', 'deputy_unit_manager'
    ].includes(role);
    
    const perms = profile.permissions || {};
    const hasPerm = 
      perms.performance_org_chart === 'edit' || 
      perms.performance_org_chart === 'view' ||
      perms.performance_quality === 'edit' || 
      perms.performance_spss === 'edit' || 
      perms.performance_staff_directory === 'edit';

    if (!isProgrammer && !isLeader && !isQuality && !hasPerm) {
      return NextResponse.json({ success: false, error: 'عذراً، ليست لديك صلاحية لتعديل أو حفظ الهيكلية التنظيمية' }, { status: 403 });
    }

    const body = await req.json();
    if (!body || !body.branches || !Array.isArray(body.branches)) {
      return NextResponse.json({ success: false, error: 'بيانات الهيكلية غير صالحة' }, { status: 400 });
    }

    // Clean undefined values
    const cleanData = JSON.parse(JSON.stringify(body));
    const nowIso = new Date().toISOString();
    const updaterName = profile.name || decoded.name || decoded.email || 'مستخدم النظام';

    cleanData.updatedAt = nowIso;
    cleanData.updatedBy = updaterName;

    // Save to primary collection
    await adminDb.collection('system_settings').doc('org_chart').set(cleanData, { merge: true });

    // Also mirror to legacy collection for backward compatibility
    try {
      await adminDb.collection('performance_org_chart').doc('structure').set({
        data: cleanData,
        updatedAt: nowIso,
        updatedBy: updaterName
      }, { merge: true });
    } catch {}

    // Log the update activity
    try {
      await adminDb.collection('activity_logs').add({
        action: 'تعديل الهيكلية التنظيمية',
        details: `قام ${updaterName} (${profile.jobTitle || 'موظف'}) بتحديث بيانات الهيكلية التنظيمية لقسم التنسيق والمتابعة المركزي`,
        user: updaterName,
        userId: decoded.uid,
        department: dept || 'وحدة الجودة وتقييم الأداء المؤسسي',
        timestamp: nowIso,
        type: 'org_chart_update'
      });
    } catch {}

    return NextResponse.json({ success: true, message: 'تم حفظ وتحديث الهيكلية التنظيمية بنجاح' });
  } catch (error: any) {
    console.error('POST /api/org-chart error:', error);
    const isQuota = String(error?.message || '').includes('Quota') || String(error?.message || '').includes('RESOURCE_EXHAUSTED') || String(error?.code || '') === '8';
    if (isQuota) {
      return NextResponse.json({ success: true, savedLocally: true, warning: 'quota_exceeded' });
    }
    return NextResponse.json({ success: false, error: error?.message || 'حدث خطأ أثناء حفظ الهيكلية' }, { status: 500 });
  }
}
