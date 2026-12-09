import { isWriteLevel } from '@/lib/permissionActions';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';
import { isProgrammerRole } from '@/lib/departments';
import { OFFICIAL_CHART_DATA, OrgChartData } from '@/lib/orgChartData';
import { enrichOrgChartFromRoster, mergeQualityRosterOverrides } from '@/lib/qualityRoster';

async function loadMergedRosterUsers(adminDb: FirebaseFirestore.Firestore): Promise<any[]> {
  const [usersSnap, hubColSnap, hubMsgSnap] = await Promise.all([
    adminDb.collection('users_login').get().catch(() => null),
    adminDb.collection('quality_roster_hub').get().catch(() => null),
    adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').get().catch(() => null),
  ]);
  const baseUsers = usersSnap ? usersSnap.docs.map(d => ({ id: d.id, ...d.data() })) : [];
  const overridesMap: Record<string, any> = {};
  const ingest = (snap: FirebaseFirestore.QuerySnapshot | null) => {
    if (!snap) return;
    snap.docs.forEach(d => {
      const data = { id: d.id, firestoreDocId: d.id, ...d.data(), isQualityRosterOverride: true };
      const prev = overridesMap[d.id];
      const inTs = new Date((data as any).updatedAt || (data as any).sheetImportAt || 0).getTime() || 0;
      const prTs = prev ? (new Date((prev as any).updatedAt || (prev as any).sheetImportAt || 0).getTime() || 0) : -1;
      if (!prev || inTs >= prTs) {
        overridesMap[d.id] = data;
      }
    });
  };
  ingest(hubMsgSnap);
  ingest(hubColSnap);
  return mergeQualityRosterOverrides(baseUsers, overridesMap);
}

export const runtime = 'nodejs';

const CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' };

export async function GET(req: NextRequest) {
  try {
    if (!hasAdminCredentials()) {
      return NextResponse.json({ success: true, data: OFFICIAL_CHART_DATA }, { headers: CACHE_HEADERS });
    }
    const adminDb = getAdminDb();
    const docRef = adminDb.collection('system_settings').doc('org_chart');
    const snap = await docRef.get();

    // Fetch users_login + quality_roster_hub so new employees & managers reflect immediately
    const firestoreUsers = await loadMergedRosterUsers(adminDb);

    let baseData: any = snap.exists ? snap.data() : null;
    if (!baseData || !Array.isArray(baseData.branches) || baseData.branches.length === 0) {
      baseData = OFFICIAL_CHART_DATA;
    }

    // Always enrich from the authoritative staff table roster
    const enriched = enrichOrgChartFromRoster<OrgChartData>(baseData, firestoreUsers);

    return NextResponse.json({ success: true, data: enriched }, { headers: CACHE_HEADERS });
  } catch (error: any) {
    console.warn('GET /api/org-chart warning:', error?.message);
    return NextResponse.json({ success: true, data: OFFICIAL_CHART_DATA }, { headers: CACHE_HEADERS });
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
      isWriteLevel(perms.performance_org_chart) || 
      perms.performance_org_chart === 'view' ||
      isWriteLevel(perms.performance_quality) || 
      isWriteLevel(perms.performance_spss) || 
      isWriteLevel(perms.performance_staff_directory);

    if (!isProgrammer && !isLeader && !isQuality && !hasPerm) {
      return NextResponse.json({ success: false, error: 'عذراً، ليست لديك صلاحية لتعديل أو حفظ الهيكلية التنظيمية' }, { status: 403 });
    }

    const body = await req.json();

    // Check if this is a reset to official roster request
    const isReset = body.action === 'reset' || body.reset === true;

    // Fetch users_login + quality_roster_hub to ensure latest staff table synchronization
    const firestoreUsers = await loadMergedRosterUsers(adminDb);

    let targetData: any = isReset ? OFFICIAL_CHART_DATA : (body.chartData || body);
    if (!targetData || !Array.isArray(targetData.branches)) {
      targetData = OFFICIAL_CHART_DATA;
    }

    // Always enrich from the official staff table roster
    const enrichedData = enrichOrgChartFromRoster<OrgChartData>(targetData, firestoreUsers);
    const cleanData = JSON.parse(JSON.stringify(enrichedData));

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
        action: isReset ? 'إعادة ضبط الهيكلية من جدول الملاك' : 'تعديل وتزامن الهيكلية التنظيمية',
        details: `قام ${updaterName} (${profile.jobTitle || 'موظف'}) ${isReset ? 'بإعادة ضبط ومزامنة الهيكلية التنظيمية بالكامل من جدول الملاك المعتمد' : 'بتحديث بيانات الهيكلية التنظيمية لقسم التنسيق والمتابعة المركزي'}`,
        user: updaterName,
        userId: decoded.uid,
        department: dept || 'وحدة الجودة وتقييم الأداء المؤسسي',
        timestamp: nowIso,
        type: 'org_chart_update'
      });
    } catch {}

    return NextResponse.json({ 
      success: true, 
      data: cleanData,
      message: isReset ? 'تمت إعادة ضبط الهيكلية ومزامنتها بنجاح مع جدول الملاك الرسمي' : 'تم حفظ وتحديث الهيكلية التنظيمية بنجاح' 
    });
  } catch (error: any) {
    console.error('POST /api/org-chart error:', error);
    const isQuota = String(error?.message || '').includes('Quota') || String(error?.message || '').includes('RESOURCE_EXHAUSTED') || String(error?.code || '') === '8';
    if (isQuota) {
      return NextResponse.json({ success: true, savedLocally: true, warning: 'quota_exceeded' });
    }
    return NextResponse.json({ success: false, error: error?.message || 'حدث خطأ أثناء حفظ الهيكلية' }, { status: 500 });
  }
}
