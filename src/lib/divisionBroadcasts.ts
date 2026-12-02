import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type DivisionNotifMeta = {
  id: string;
  name: string;
  route: string;
  mainPermKey: string;
  morningPermKey: string;
  positionsPermKey?: string;
};

export const DIVISION_NOTIFICATION_META: Record<string, DivisionNotifMeta> = {
  admin: {
    id: 'admin',
    name: 'شعبة الإدارة والحاسبة',
    route: '/departments/admin',
    mainPermKey: 'admin_and_it',
    morningPermKey: 'admin_morning_status',
  },
  logistics: {
    id: 'logistics',
    name: 'شعبة المتابعة اللوجستية',
    route: '/departments/logistics',
    mainPermKey: 'logistics_follow_up',
    morningPermKey: 'logistics_morning_status',
  },
  southern: {
    id: 'southern',
    name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    route: '/departments/southern',
    mainPermKey: 'southern_follow_up',
    morningPermKey: 'southern_morning_status',
    positionsPermKey: 'southern_positions',
  },
  'middle-euphrates': {
    id: 'middle-euphrates',
    name: 'شعبة متابعة فروع الفرات الأوسط',
    route: '/departments/middle-euphrates',
    mainPermKey: 'middle_euphrates_follow_up',
    morningPermKey: 'middle_euphrates_morning_status',
    positionsPermKey: 'middle_euphrates_positions',
  },
  central: {
    id: 'central',
    name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    route: '/departments/central',
    mainPermKey: 'central_follow_up',
    morningPermKey: 'central_morning_status',
    positionsPermKey: 'central_positions',
  },
  western: {
    id: 'western',
    name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    route: '/departments/western',
    mainPermKey: 'western_follow_up',
    morningPermKey: 'western_morning_status',
    positionsPermKey: 'western_positions',
  },
  tankers: {
    id: 'tankers',
    name: 'شعبة متابعة الحوضيات',
    route: '/departments/tankers',
    mainPermKey: 'tankers_follow_up',
    morningPermKey: 'tankers_morning_status',
  },
  'private-transport': {
    id: 'private-transport',
    name: 'شعبة النقل الأهلي',
    route: '/departments/private-transport',
    mainPermKey: 'private_transport',
    morningPermKey: 'private_transport_morning_status',
  },
  performance: {
    id: 'performance',
    name: 'وحدة الجودة وتقييم الأداء المؤسسي',
    route: '/departments/performance',
    mainPermKey: 'performance_spss',
    morningPermKey: 'performance_morning_status',
  },
  'department-followup': {
    id: 'department-followup',
    name: 'مكتب مدير القسم',
    route: '/departments/department-followup',
    mainPermKey: 'department_followup',
    morningPermKey: 'director_morning_status',
  },
  'office-unit': {
    id: 'office-unit',
    name: 'وحدة المكتب',
    route: '/departments/office-unit',
    mainPermKey: 'office_unit',
    morningPermKey: 'office_unit_morning_status',
  },
};

export function resolveDivisionNotifMeta(raw?: string | null): DivisionNotifMeta | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const low = s.toLowerCase();

  if (DIVISION_NOTIFICATION_META[low]) return DIVISION_NOTIFICATION_META[low];
  if (low === 'south' || low === 'southern_follow_up') return DIVISION_NOTIFICATION_META.southern;
  if (low === 'middle' || low === 'middle_euphrates' || low === 'middle_euphrates_follow_up') return DIVISION_NOTIFICATION_META['middle-euphrates'];
  if (low === 'central_follow_up') return DIVISION_NOTIFICATION_META.central;
  if (low === 'west' || low === 'western_follow_up') return DIVISION_NOTIFICATION_META.western;
  if (low === 'admin_and_it') return DIVISION_NOTIFICATION_META.admin;
  if (low === 'logistics_follow_up') return DIVISION_NOTIFICATION_META.logistics;
  if (low === 'tankers_follow_up') return DIVISION_NOTIFICATION_META.tankers;
  if (low === 'private_transport') return DIVISION_NOTIFICATION_META['private-transport'];
  if (low === 'performance_spss') return DIVISION_NOTIFICATION_META.performance;
  if (low === 'director' || low === 'director-office' || low === 'director_office' || low === 'department_followup') {
    return DIVISION_NOTIFICATION_META['department-followup'];
  }
  if (low === 'office' || low === 'office_unit') return DIVISION_NOTIFICATION_META['office-unit'];

  const norm = s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  if (norm.includes('جنوب') || norm.includes('واسط') || norm.includes('بصره')) return DIVISION_NOTIFICATION_META.southern;
  if (norm.includes('فرات') || norm.includes('اوسط')) return DIVISION_NOTIFICATION_META['middle-euphrates'];
  if (norm.includes('غرب') || norm.includes('كركوك') || norm.includes('ديال')) return DIVISION_NOTIFICATION_META.western;
  if (norm.includes('مركزيه') || norm.includes('بغداد')) return DIVISION_NOTIFICATION_META.central;
  if (norm.includes('لوجست') || norm.includes('لجان')) return DIVISION_NOTIFICATION_META.logistics;
  if (norm.includes('حوضيات')) return DIVISION_NOTIFICATION_META.tankers;
  if (norm.includes('اهلي') || norm.includes('نقل اهلي')) return DIVISION_NOTIFICATION_META['private-transport'];
  if (norm.includes('جوده') || norm.includes('تقييم') || norm.includes('اداء')) return DIVISION_NOTIFICATION_META.performance;
  if (norm.includes('اداره والحاسب') || norm.includes('الاداره') || norm.includes('بصمه')) return DIVISION_NOTIFICATION_META.admin;
  if (norm.includes('وحده المكتب')) return DIVISION_NOTIFICATION_META['office-unit'];
  if (norm.includes('مكتب المدير') || norm.includes('مكتب مدير')) return DIVISION_NOTIFICATION_META['department-followup'];

  return null;
}

export function resolveDeptRouteSafe(dept?: string | null): string {
  return resolveDivisionNotifMeta(dept)?.route || '/';
}

/**
 * بث إشعار فوري عند إرسال أو تحديث الموقف الصباحي لشعبة
 */
export async function emitMorningStatusBroadcast(params: {
  divisionId: string;
  divisionName?: string;
  date: string;
  submittedBy: string;
  submittedByUid?: string;
  presentCount: number;
  totalStaff: number;
}): Promise<void> {
  try {
    const meta = resolveDivisionNotifMeta(params.divisionId);
    const divId = meta?.id || params.divisionId;
    const divName = params.divisionName || meta?.name || divId;
    const notifPermKeys = Array.from(
      new Set(
        [
          meta?.morningPermKey,
          meta?.mainPermKey,
          `${divId.replace(/-/g, '_')}_morning_status`,
          'fp_morning_status',
          'u_fingerprint',
        ].filter(Boolean) as string[]
      )
    );
    const bcId = `morning_bc_${params.date}_${divId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const nowMs = Date.now();
    await setDoc(
      doc(db, 'admin_broadcasts', bcId),
      {
        type: 'morning_status_update',
        broadcastType: 'morning_status_update',
        departmentId: divId,
        department: divName,
        dept: divName,
        date: params.date,
        submittedBy: params.submittedBy || 'موظف الشعبة',
        submittedByUid: params.submittedByUid || '',
        presentCount: params.presentCount,
        totalStaff: params.totalStaff,
        notifPermKeys,
        tab: 'morning_status',
        targetUrl: `${meta?.route || `/departments/${divId}`}?tab=morning_status`,
        centralTargetUrl: '/departments/admin?tab=morning_status&mode=central',
        title: `الموقف الصباحي: ${divName}`,
        message: `قام (${params.submittedBy || 'موظف الشعبة'}) بإرسال/تحديث الموقف الصباحي لـ (${divName}) لتاريخ ${params.date} — الحضور: ${params.presentCount} من ${params.totalStaff}.`,
        timestamp: serverTimestamp(),
        timestampMs: nowMs,
        createdAt: new Date(nowMs).toISOString(),
      },
      { merge: true }
    );
  } catch {
    // لا نوقف حفظ الموقف في حال تعذر بث الإشعار
  }
}

/**
 * بث إشعار فوري عند إدخال أو تحديث أي موقف من مواقف الشعبة
 * يستخدم معرّفاً مجمّعاً كل دقيقتين لنفس الموقف والشعبة لمنع إغراق الجرس عند الحفظ المتتالي.
 */
export async function emitDivisionReportBroadcast(params: {
  divisionKey: string;
  reportKey: string;
  reportTitle: string;
  tab?: string;
  targetUrl?: string;
  extraPermKeys?: string[];
  entityOrBranch?: string;
  actorName?: string;
  actorUid?: string;
  summary?: string;
}): Promise<void> {
  try {
    const meta = resolveDivisionNotifMeta(params.divisionKey);
    const divId = meta?.id || params.divisionKey;
    const divName = meta?.name || params.divisionKey;
    const tab = params.tab || 'positions';
    const targetUrl =
      params.targetUrl ||
      `${meta?.route || `/departments/${divId}`}?tab=${encodeURIComponent(tab)}${params.reportKey ? `&report=${encodeURIComponent(params.reportKey)}` : ''}`;

    const notifPermKeys = Array.from(
      new Set(
        [
          params.reportKey,
          meta?.mainPermKey,
          meta?.positionsPermKey,
          'national_center_reports',
          ...(params.extraPermKeys || []),
        ].filter(Boolean) as string[]
      )
    );

    // تجميع خلال نافذة دقيقتين لكل (شعبة + موقف + فرع) لمنع تكرار الإشعارات المزعج
    const bucket = Math.floor(Date.now() / 120_000);
    const safeSlug = `${divId}_${params.reportKey}_${params.entityOrBranch || 'all'}_${bucket}`
      .replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '_')
      .slice(0, 140);
    const bcId = `rep_bc_${safeSlug}`;
    const nowMs = Date.now();
    const actor = String(params.actorName || 'موظف الشعبة').trim();
    const entityPart = params.entityOrBranch ? ` (${params.entityOrBranch})` : '';

    await setDoc(
      doc(db, 'admin_broadcasts', bcId),
      {
        type: 'report_update',
        broadcastType: 'report_update',
        departmentId: divId,
        department: divName,
        dept: divName,
        entityName: params.entityOrBranch || '',
        reportKey: params.reportKey,
        divisionPerm: meta?.mainPermKey || '',
        notifPermKeys,
        tab,
        targetUrl,
        submittedBy: actor,
        submittedByUid: params.actorUid || '',
        title: `تحديث موقف: ${params.reportTitle}${entityPart}`,
        message:
          params.summary ||
          `قام (${actor}) بإدخال/تحديث بيانات موقف (${params.reportTitle})${entityPart} ضمن ${divName}.`,
        timestamp: serverTimestamp(),
        timestampMs: nowMs,
        createdAt: new Date(nowMs).toISOString(),
      },
      { merge: true }
    );
  } catch {
    // لا نوقف عملية الحفظ الأصلية
  }
}

/**
 * تحديد الرابط الصحيح الدقيق عند النقر على أي إشعار (في نافذة الجرس أو الشريط المنبثق)
 * يمنع التحويل الخاطئ إلى شعبة الإدارة أو مسار فارغ.
 */
export function resolveNotificationTarget(
  n: any,
  userObj?: any
): { url?: string; openInbox?: boolean } {
  if (!n) return {};
  const perms = userObj?.permissions || {};
  const notifs = userObj?.notifications || {};
  const role = String(userObj?.role || '').toLowerCase();
  const isAdminOrProg = role === 'admin' || role === 'programmer' || userObj?.isProgrammer === true;

  // 1. إشعار تحديث الموقف الصباحي
  if (n.type === 'morning_status_update' || n.broadcastType === 'morning_status_update') {
    const meta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
    const userDivMeta = resolveDivisionNotifMeta(userObj?.department || userObj?.workplace);
    const hasCentralFpBell = Boolean(notifs['fp_morning_status'] || notifs['u_fingerprint']);
    const isMemberOfTargetDiv = Boolean(meta && userDivMeta && meta.id === userDivMeta.id);
    if (hasCentralFpBell && !isMemberOfTargetDiv) {
      return { url: n.centralTargetUrl || '/departments/admin?tab=morning_status&mode=central' };
    }
    if (meta) return { url: `${meta.route}?tab=morning_status` };
    if (n.targetUrl) return { url: n.targetUrl };
    return { url: '/departments/admin?tab=morning_status&mode=central' };
  }

  // 2. إشعار تذكير الموقف الصباحي (8 صباحاً)
  if (n.type === 'morning_theatrical') {
    if (n.targetUrl) return { url: n.targetUrl };
    const userDivMeta = resolveDivisionNotifMeta(userObj?.department || userObj?.workplace);
    if (notifs['fp_morning_status'] || notifs['u_fingerprint']) {
      return { url: '/departments/admin?tab=morning_status&mode=central' };
    }
    if (userDivMeta) return { url: `${userDivMeta.route}?tab=morning_status` };
    return { url: '/' };
  }

  // 3. إشعار اللجان التحقيقية والدائمية (تحديث أو تذكير دوري)
  if (
    n.broadcastType === 'committee_update' ||
    n.type === 'committee_update' ||
    n.type === 'committee_reminder' ||
    n.type === 'committee_alert' ||
    n.type === 'committees_theatrical'
  ) {
    if (n.type === 'committee_reminder' || n.type === 'committees_theatrical') {
      return { url: '/departments/logistics?tab=committees&smartCategory=uncompleted' };
    }
    // إذا كان الموظف في شعبة إقليمية مشرفة ولا يملك صلاحية اللوجستية/اللجان العامة نوجّهه لتبويب لجان شعبته
    const hasLogisticsCommittees =
      isAdminOrProg ||
      Boolean(perms['committees'] && perms['committees'] !== 'none') ||
      Boolean(perms['logistics_follow_up'] && perms['logistics_follow_up'] !== 'none');
    if (!hasLogisticsCommittees) {
      const supMeta = resolveDivisionNotifMeta(n.supervisingDivisionKey || n.dept || userObj?.department);
      if (supMeta && ['southern', 'middle-euphrates', 'western', 'central'].includes(supMeta.id)) {
        return { url: `${supMeta.route}?tab=committees` };
      }
    }
    return { url: n.targetUrl || '/departments/logistics?tab=committees' };
  }

  // 4. إشعار تحديث مواقف وتقارير الشعب (اليومية/الأسبوعية/الشهرية)
  if (
    n.type === 'report_update' ||
    n.broadcastType === 'report_update' ||
    n.type === 'weekly' ||
    n.type === 'monthly'
  ) {
    // إذا كان المستلم مفعلاً جرس «الموقف الكلي للشعب» فقط دون صلاحية الشعبة نفسها نفتح له الموقف الكلي
    const meta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
    const hasOnlyNationalBell =
      Boolean(notifs['national_center_reports']) &&
      !(meta && (notifs[meta.mainPermKey] || (meta.positionsPermKey && notifs[meta.positionsPermKey]))) &&
      !(n.reportKey && notifs[n.reportKey]);
    if (hasOnlyNationalBell && (n.type === 'report_update' || n.broadcastType === 'report_update')) {
      return { url: `/departments/fuel-reports${n.reportKey ? `?report=${encodeURIComponent(n.reportKey)}` : ''}` };
    }
    if (n.targetUrl) return { url: n.targetUrl };
    if (meta) {
      const tab = n.tab || 'positions';
      return {
        url: `${meta.route}?tab=${encodeURIComponent(tab)}${n.reportKey ? `&report=${encodeURIComponent(n.reportKey)}` : ''}`,
      };
    }
    return { url: '/departments/fuel-reports' };
  }

  // 5. إشعارات البريد والتهميش والعهدة
  if (n.type === 'dept_margin') {
    const canSeeManagerMail =
      isAdminOrProg ||
      ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(role) ||
      Boolean(perms['manager_mail'] && perms['manager_mail'] !== 'none') ||
      Boolean(perms['department_followup'] && perms['department_followup'] !== 'none');
    if (canSeeManagerMail) {
      return { url: n.targetUrl || '/departments/department-followup?tab=manager_mail' };
    }
    return { url: '/employee-profile?tab=employee_forwarded_mail' };
  }
  if (n.type === 'emp_assigned') {
    return { url: n.targetUrl || '/employee-profile?tab=employee_forwarded_mail' };
  }
  if (n.type === 'staff_draft_submitted') {
    if (n.targetUrl) return { url: n.targetUrl };
    const meta = resolveDivisionNotifMeta(n.dept || n.department || userObj?.department || userObj?.workplace);
    return { url: meta ? `${meta.route}?tab=staff_mail` : '/' };
  }
  if (n.type === 'mail' || n.type === 'mail_theatrical') {
    if (n.targetUrl) return { url: n.targetUrl };
    if (String(n.id || '').startsWith('exec_mail_')) {
      return { url: '/departments/department-followup?tab=incoming_mail' };
    }
    const meta = resolveDivisionNotifMeta(n.dept || n.department || userObj?.department || userObj?.workplace);
    if (meta) {
      // شعب الإدارة والنقل الأهلي واللوجستية تستخدم تبويب incoming_mail، بينما باقي الشعب تستخدم تبويب archive
      const mailTab = (meta.id === 'admin' || meta.id === 'private-transport' || meta.id === 'logistics') ? 'incoming_mail' : 'archive';
      return { url: `${meta.route}?tab=${mailTab}` };
    }
    return { url: '/employee-profile?tab=employee_forwarded_mail' };
  }

  // 6. إشعارات مصادقة الإجازات (البصمة / الشعبة)
  if (n.type === 'leave_approval_fp') {
    return { url: n.targetUrl || '/departments/admin?tab=fingerprint' };
  }
  if (n.type === 'leave_approval_division') {
    if (n.targetUrl) return { url: n.targetUrl };
    const meta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
    return { url: meta ? `${meta.route}?tab=morning_status` : '/' };
  }

  // 7. الاستعلامات ومنع ورفع المنع
  if (n.type === 'inquiry') {
    if (n.targetUrl) return { url: n.targetUrl };
    if (notifs['admin_inquiries'] && !notifs['central_inquiries']) {
      return { url: '/departments/admin?tab=inquiries' };
    }
    return { url: '/departments/central?tab=inquiries' };
  }
  if (n.type === 'ban_lift') {
    return { url: n.targetUrl || '/departments/private-transport?tab=ban_lift' };
  }

  // 8. الملف الشخصي والاستمارات والتعاميم والاحتياجات (broadcast)
  if (n.type === 'profile_theatrical') {
    return { url: n.targetUrl || '/employee-profile' };
  }
  if (n.broadcastType === 'form' || n.tab === 'forms') {
    return { url: n.targetUrl || '/employee-profile?tab=forms' };
  }
  if (n.broadcastType === 'circular' || n.tab === 'instructions_circulars') {
    return { url: n.targetUrl || '/employee-profile?tab=instructions_circulars' };
  }
  if (n.broadcastType === 'stationery' || n.tab === 'stationery') {
    if (n.targetUrl) return { url: n.targetUrl };
    const meta = resolveDivisionNotifMeta(n.dept || n.department);
    return { url: meta ? `${meta.route}?tab=stationery` : '/departments/admin?tab=stationery' };
  }

  // 9. أي رابط مباشر صريح محفوظ على الإشعار
  if (n.targetUrl) return { url: n.targetUrl };
  if (n.link) return { url: n.link };

  // 10. ملاذ آمن حسب القسم المذكور في الإشعار (وليس شعبة الإدارة عشوائياً)
  const fallbackMeta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
  if (fallbackMeta) {
    return { url: n.tab ? `${fallbackMeta.route}?tab=${encodeURIComponent(n.tab)}` : fallbackMeta.route };
  }
  return { url: '/' };
}
