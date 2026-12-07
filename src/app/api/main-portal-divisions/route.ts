import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';
import { isProgrammerRole } from '@/lib/departments';

export const runtime = 'nodejs';

const CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' };

export async function GET() {
  try {
    if (!hasAdminCredentials()) {
      return NextResponse.json({ success: true, data: null }, { headers: CACHE_HEADERS });
    }
    const adminDb = getAdminDb();
    const docRef = adminDb.collection('system_settings').doc('main_portal_divisions');
    const snap = await docRef.get();
    if (snap.exists) {
      const data = snap.data() || {};
      let modified = false;

      // تصحيح فوري لأي أخطاء موروثة لضمان التطابق مع جدول الملاك
      if (data.admin?.subtitle?.includes('محمد قاسم')) {
        data.admin.subtitle = 'مسؤول الشعبة: السيد منار يحيى كاظم';
        modified = true;
      }
      if (data.logistics?.subtitle?.includes('رعد مجيد')) {
        data.logistics.subtitle = 'مسؤول الشعبة: السيد حيدر رحمن خليف';
        modified = true;
      }
      if (data.western?.subtitle?.includes('صادق كاظم')) {
        data.western.subtitle = 'مسؤول الشعبة: السيد علي جبار سلمان';
        modified = true;
      }

      if (modified) {
        await docRef.set(data, { merge: true }).catch(() => {});
      }

      return NextResponse.json({ success: true, data }, { headers: CACHE_HEADERS });
    }
    return NextResponse.json({ success: true, data: null }, { headers: CACHE_HEADERS });
  } catch (error: any) {
    console.warn('GET /api/main-portal-divisions warning:', error?.message);
    return NextResponse.json({ success: true, data: null }, { headers: CACHE_HEADERS });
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
    const isProgrammer = profile.isProgrammer === true || isProgrammerRole(profile);
    const isLeader = [
      'admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2',
      'director', 'branch_manager'
    ].includes(role);

    if (!isProgrammer && !isLeader && role !== 'admin') {
      return NextResponse.json({ success: false, error: 'عذراً، لا تمتلك صلاحية لتعديل بيانات بطاقات الواجهة' }, { status: 403 });
    }

    const body = await req.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'البيانات غير صالحة' }, { status: 400 });
    }

    const cleanData = JSON.parse(JSON.stringify(body));
    const nowIso = new Date().toISOString();
    const updaterName = profile.name || decoded.name || decoded.email || 'مدير النظام';

    cleanData.updatedAt = nowIso;
    cleanData.updatedBy = updaterName;

    await adminDb.collection('system_settings').doc('main_portal_divisions').set(cleanData, { merge: true });

    return NextResponse.json({ success: true, data: cleanData });
  } catch (error: any) {
    console.error('POST /api/main-portal-divisions error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'فشل الحفظ' }, { status: 500 });
  }
}
