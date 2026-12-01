import {
  collection,
  deleteField,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { BRANCH_REPORTS } from '@/lib/branchReports';
import { getExactCoordinationDivision, isCoordinationDepartment, isProgrammerRole } from '@/lib/departments';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { cleanPersonName, normalizeArabic } from '@/lib/syncEngine';
import { resolveDivisionNotifMeta } from '@/lib/divisionBroadcasts';

export type DivisionPermBlueprint = {
  divisionKey: string;
  title: string;
  fieldPrefix?: 'south' | 'middle' | 'western' | 'central';
  isVerticalUnit?: boolean;
  /** صلاحيات الشعبة/الوحدة الكاملة لجميع منتسبيها */
  standardKeys: string[];
  /** صلاحيات متابعة موظفي الشعبة/الوحدة — حصرية لمسؤول الشعبة ووكيله أو مسؤول الوحدة الرأسية ووكيله */
  headOnlyKeys: string[];
};

export const DIVISION_PERM_BLUEPRINTS: Record<string, DivisionPermBlueprint> = {
  admin_and_it: {
    divisionKey: 'admin_and_it',
    title: 'شعبة الإدارة والحاسبة',
    standardKeys: [
      'admin_and_it',
      'admin_morning_status',
      'admin_forms',
      'admin_instructions',
      'admin_stationery',
      'admin_archive',
      'admin_incoming_mail',
      'admin_outgoing_mail',
      'u_fingerprint',
      'fp_morning_status',
      'fp_attendance',
      'fp_missions',
      'fp_leaves',
      'fp_time_offs',
      'fp_overtime',
      'fp_work_duties',
      'fp_absences',
      'fp_sick_leaves',
      'fp_staff_table',
      'u_incoming',
      'u_outgoing',
      'u_archive',
      'u_papers',
      'admin_inquiries',
    ],
    headOnlyKeys: [
      'admin_staff_mail',
      'admin_staff_evaluations',
      'admin_staff_activity_log',
    ],
  },
  logistics_follow_up: {
    divisionKey: 'logistics_follow_up',
    title: 'شعبة المتابعة اللوجستية',
    standardKeys: [
      'logistics_follow_up',
      'logistics_morning_status',
      'logistics_incoming_mail',
      'logistics_outgoing_mail',
      'archive',
      'committees',
      'u_investigative_committees',
      'electronic_systems',
      'correspondence',
      'logistics_stationery',
      'minister',
      'deputy',
      'generators',
    ],
    headOnlyKeys: [
      'logistics_staff_mail',
      'logistics_staff_evaluations',
      'logistics_staff_activity_log',
      'logistics_suggestions',
    ],
  },
  southern_follow_up: {
    divisionKey: 'southern_follow_up',
    title: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    fieldPrefix: 'south',
    standardKeys: [
      'southern_follow_up',
      'southern_morning_status',
      'southern_incoming_mail',
      'southern_outgoing_mail',
      'southern_archive',
      'u_depots_south',
      'u_tech_south',
      'southern_positions',
      'southern_admin',
      'southern_products',
      'southern_factories',
      'southern_stations',
      'southern_stationery',
    ],
    headOnlyKeys: [
      'southern_staff_mail',
      'southern_staff_evaluations',
      'southern_staff_activity_log',
      'southern_suggestions',
    ],
  },
  middle_euphrates_follow_up: {
    divisionKey: 'middle_euphrates_follow_up',
    title: 'شعبة متابعة فروع الفرات الأوسط',
    fieldPrefix: 'middle',
    standardKeys: [
      'middle_euphrates_follow_up',
      'middle_euphrates_morning_status',
      'middle_euphrates_incoming_mail',
      'middle_euphrates_outgoing_mail',
      'middle_euphrates_archive',
      'u_depots_middle',
      'u_tech_middle',
      'middle_euphrates_positions',
      'middle_euphrates_admin',
      'middle_euphrates_products',
      'middle_euphrates_factories',
      'middle_euphrates_stations',
      'middle_euphrates_stationery',
    ],
    headOnlyKeys: [
      'middle_euphrates_staff_mail',
      'middle_euphrates_staff_evaluations',
      'middle_euphrates_staff_activity_log',
      'middle_euphrates_suggestions',
    ],
  },
  central_follow_up: {
    divisionKey: 'central_follow_up',
    title: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    fieldPrefix: 'central',
    standardKeys: [
      'central_follow_up',
      'central_morning_status',
      'central_incoming_mail',
      'central_outgoing_mail',
      'central_archive',
      'u_tech_hq',
      'u_tech_baghdad',
      'u_elec_stations',
      'u_depots_private_trans',
      'u_heavy_trans',
      'central_positions',
      'central_admin',
      'central_products',
      'central_factories',
      'central_stations',
      'central_inquiries',
      'central_stationery',
    ],
    headOnlyKeys: [
      'central_staff_mail',
      'central_staff_evaluations',
      'central_staff_activity_log',
      'central_suggestions',
    ],
  },
  western_follow_up: {
    divisionKey: 'western_follow_up',
    title: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    fieldPrefix: 'western',
    standardKeys: [
      'western_follow_up',
      'western_morning_status',
      'western_incoming_mail',
      'western_outgoing_mail',
      'western_archive',
      'u_depots_west',
      'u_tech_west',
      'western_positions',
      'western_admin',
      'western_products',
      'western_factories',
      'western_stations',
      'western_hse',
      'hse_monthly_performance_report',
      'western_stationery',
    ],
    headOnlyKeys: [
      'western_staff_mail',
      'western_staff_evaluations',
      'western_staff_activity_log',
      'western_suggestions',
    ],
  },
  tankers_follow_up: {
    divisionKey: 'tankers_follow_up',
    title: 'شعبة متابعة الحوضيات',
    standardKeys: [
      'tankers_follow_up',
      'tankers_morning_status',
      'tankers_incoming_mail',
      'tankers_outgoing_mail',
      'u_tankers_archive',
      'u_tankers_baghdad',
      'u_tankers_middle',
      'u_tankers_south',
      'u_tankers_west',
      'tankers_system',
      'tankers_chat',
      'tankers_corrections',
      'tankers_stationery',
    ],
    headOnlyKeys: [
      'tankers_staff_mail',
      'tankers_staff_evaluations',
      'tankers_staff_activity_log',
      'tankers_suggestions',
    ],
  },
  private_transport: {
    divisionKey: 'private_transport',
    title: 'شعبة النقل الأهلي',
    standardKeys: [
      'private_transport',
      'private_transport_morning_status',
      'u_admin',
      'u_stats',
      'u_loading_sites',
      'private_transport_reliability',
      'private_transport_accreditation_stations',
      'private_transport_drivers',
      'private_transport_ban_lift',
      'private_transport_incoming_mail',
      'private_transport_outgoing_mail',
      'private_transport_archive',
      'private_transport_tanker_reports',
      'private_transport_stationery',
    ],
    headOnlyKeys: [
      'private_transport_staff_mail',
      'private_transport_staff_evaluations',
      'private_transport_staff_activity_log',
      'private_transport_suggestions',
    ],
  },
  performance_spss: {
    divisionKey: 'performance_spss',
    title: 'وحدة الجودة وتقييم الأداء المؤسسي',
    isVerticalUnit: true,
    standardKeys: [
      'performance_spss',
      'performance_morning_status',
      'performance_org_chart',
      'performance_staff_directory',
      'performance_spss_file',
      'performance_quality',
      'performance_committees',
      'performance_courses',
      'performance_bonuses',
      'performance_archive',
      'performance_stationery',
    ],
    headOnlyKeys: [
      'performance_division_heads_evaluations',
      'performance_staff_mail',
      'performance_staff_evaluations',
      'performance_staff_activity_log',
    ],
  },
  office_unit: {
    divisionKey: 'office_unit',
    title: 'وحدة المكتب',
    isVerticalUnit: true,
    standardKeys: [
      'office_unit',
      'office_unit_morning_status',
    ],
    headOnlyKeys: [
      'office_unit_staff_mail',
      'office_unit_staff_evaluations',
      'office_unit_staff_activity_log',
    ],
  },
  department_followup: {
    divisionKey: 'department_followup',
    title: 'مكتب مدير القسم',
    standardKeys: [
      'department_followup',
      'director_morning_status',
      'director_follow_up',
      'manager_mail',
      'director_incoming_mail',
      'director_outgoing_mail',
      'mail_tracking',
      'national_center_reports',
      'stationery',
      'director_stationery',
    ],
    headOnlyKeys: [
      'evaluations',
      'director_leave_approvals',
      'director_operations_log',
      'director_staff_mail',
      'director_staff_evaluations',
    ],
  },
};

export function isExternalAccountStrict(u: any): boolean {
  if (!u) return false;
  if (u.accountType === 'external' || u.isExternalEntity === true) return true;
  if (u.externalEntity && typeof u.externalEntity === 'string' && !u.externalEntity.includes('التنسيق والمتابعة')) {
    return true;
  }
  if (Array.isArray(u.externalEntities) && u.externalEntities.length > 0) return true;
  if (u.assignedBranch && !isCoordinationDepartment(u.department || u.workplace)) return true;
  return false;
}

/**
 * تحديد ما إذا كان الموظف مسؤول الشعبة أو وكيله (أو مسؤول الوحدة الرأسية ووكيله)
 */
export function isDivisionOrVerticalHeadOrDeputy(u: any, blueprint: DivisionPermBlueprint, rosterMatch?: any): boolean {
  const role = String(u?.role || rosterMatch?.role || '').trim().toLowerCase();
  if (
    role === 'branch_manager' ||
    role === 'deputy_branch_manager' ||
    role === 'supervisor' ||
    role === 'department_manager' ||
    role === 'director' ||
    role === 'deputy_manager_1' ||
    role === 'deputy_manager_2'
  ) {
    return true;
  }

  const posRaw = String(rosterMatch?.position || u?.position || '').trim();
  const posNorm = normalizeArabic(posRaw);

  if (blueprint.isVerticalUnit) {
    if (role === 'unit_manager') return true;
    if (
      posNorm.includes('مسؤول وحده') ||
      posNorm.includes('وكيل مسؤول') ||
      posNorm.includes('وكيل وحده') ||
      posNorm.includes('رئيس وحده')
    ) {
      return true;
    }
    return false;
  }

  if (
    posNorm.includes('مسؤول شعبه') ||
    posNorm.includes('وكيل مسؤول شعبه') ||
    posNorm.includes('وكيل شعبه') ||
    posNorm.includes('مدير القسم') ||
    posNorm.includes('وكيل مدير')
  ) {
    return true;
  }
  return false;
}

/**
 * مطابقة حساب مع سجله في جدول الملاك بدقة — لمنع خلط موظفين متشابهي الأسماء:
 * 1) اسم المستخدم / المعرّف  2) الاسم الكامل المطابق تماماً (وحيد)  3) بداية الاسم فقط إذا كان الاسم ثلاثياً فأكثر
 *    وكان هناك مرشح واحد فقط. عند الالتباس لا تُرجع شيئاً (فتُعتمد شعبة الحساب نفسه).
 */
export function findRosterMatchStrict(u: any, roster: any[]): any | undefined {
  const ids = [u?.username, u?.id, u?.uid, u?.officialId]
    .map((x) => String(x || '').trim().toLowerCase())
    .filter(Boolean);
  if (ids.length) {
    const byId = roster.find((s: any) =>
      [s?.username, s?.id, s?.uid, s?.officialId, s?.firestoreDocId]
        .map((x) => String(x || '').trim().toLowerCase())
        .some((x) => x && ids.includes(x)));
    if (byId) return byId;
  }
  const uName = normalizeArabic(cleanPersonName(String(u?.name || u?.displayName || '')));
  if (!uName) return undefined;
  const nameOf = (s: any) => normalizeArabic(cleanPersonName(String(s?.name || s?.fullName || '')));
  const exact = roster.filter((s: any) => nameOf(s) === uName);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return undefined;
  if (uName.split(' ').filter(Boolean).length < 3) return undefined;
  const prefix = roster.filter((s: any) => {
    const sName = nameOf(s);
    return sName && sName.split(' ').length >= 3 && (sName.startsWith(uName + ' ') || uName.startsWith(sName + ' '));
  });
  return prefix.length === 1 ? prefix[0] : undefined;
}

const DIVISION_PREFIX_RULES: Record<string, string[]> = {
  admin_and_it: ['admin_', 'fp_', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers'],
  logistics_follow_up: ['logistics_'],
  southern_follow_up: ['southern_', 'u_depots_south', 'u_tech_south'],
  middle_euphrates_follow_up: ['middle_euphrates_', 'middle_positions', 'u_depots_middle', 'u_tech_middle'],
  central_follow_up: ['central_', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'],
  western_follow_up: ['western_', 'u_depots_west', 'u_tech_west'],
  tankers_follow_up: ['tankers_', 'u_tankers_', 'tankers'],
  private_transport: ['private_transport_', 'u_loading_sites', 'u_admin', 'u_stats'],
  performance_spss: ['performance_'],
  office_unit: ['office_unit', 'office_morning_status'],
  department_followup: ['department_followup', 'director_', 'manager_mail', 'mail_tracking', 'national_center_reports'],
};

export function matchesDivisionKeyPrefix(permKey: string, divisionKey: string): boolean {
  const rules = DIVISION_PREFIX_RULES[divisionKey];
  if (!rules) return false;
  return rules.some((r) => (r.endsWith('_') ? permKey.startsWith(r) : permKey === r));
}

/**
 * صلاحيات ممنوحة لحساب داخلي من شعب/وحدات غير شعبته — سبب ظهور شعبتين للموظف.
 * تشمل المفاتيح القياسية وأي مفاتيح قديمة/مخفية تبدأ ببادئة شعبة أخرى (مثل tankers_archive أو u_tankers_ban).
 */
export function findForeignDivisionGrants(
  perms: Record<string, any> | null | undefined,
  ownDivision: string
): Array<{ divisionKey: string; title: string; keys: string[] }> {
  const p = perms || {};
  const granted = (v: any) => Boolean(v && v !== 'none' && v !== false);
  const own = resolveBlueprintForUser({ department: ownDivision, workplace: ownDivision });
  if (!own) return [];
  const ownKeys = new Set([...own.standardKeys, ...own.headOnlyKeys]);
  const allGrantedKeys = Object.keys(p).filter((k) => granted(p[k]));
  const out: Array<{ divisionKey: string; title: string; keys: string[] }> = [];
  Object.values(DIVISION_PERM_BLUEPRINTS).forEach((bp) => {
    if (bp.divisionKey === own.divisionKey) return;
    const bpSet = new Set([...bp.standardKeys, ...bp.headOnlyKeys]);
    const keys = allGrantedKeys.filter(
      (k) =>
        !ownKeys.has(k) &&
        !matchesDivisionKeyPrefix(k, own.divisionKey) &&
        (bpSet.has(k) || matchesDivisionKeyPrefix(k, bp.divisionKey))
    );
    if (keys.length) out.push({ divisionKey: bp.divisionKey, title: bp.title, keys: Array.from(new Set(keys)) });
  });
  return out;
}

/**
 * إرجاع أي صلاحيات مخفية/قديمة موجودة في سجل المستخدم ولا تظهر ضمن قائمة صفحات الواجهة المعتمدة.
 */
export function findHiddenLegacyPermissions(
  perms: Record<string, any> | null | undefined,
  knownUiKeys: Set<string>,
  extraAllowedKeys: Set<string> = new Set()
): string[] {
  const p = perms || {};
  return Object.keys(p).filter((k) => {
    const v = p[k];
    if (!v || v === 'none' || v === false) return false;
    if (knownUiKeys.has(k) || extraAllowedKeys.has(k)) return false;
    return true;
  });
}

export function resolveBlueprintForUser(u: any, rosterMatch?: any): DivisionPermBlueprint | null {
  const exactDiv = getExactCoordinationDivision(
    rosterMatch?.department || u?.department,
    rosterMatch?.workplace || u?.workplace,
    rosterMatch?.name || u?.name,
    rosterMatch?.username || u?.username
  );
  const meta =
    resolveDivisionNotifMeta(exactDiv) ||
    resolveDivisionNotifMeta(rosterMatch?.department || u?.department || u?.workplace);
  if (!meta) return null;
  return DIVISION_PERM_BLUEPRINTS[meta.mainPermKey] || null;
}

/**
 * بناء الصلاحيات القياسية النظيفة لحساب موظف داخلي:
 * - صلاحيات كاملة ('delete') على كافة صفحات ومواقف شعبته/وحدته الرأسية
 * - «متابعة موظفي الشعبة / الوحدة» محصورة بمسؤول الشعبة ووكيله أو مسؤول الوحدة الرأسية ووكيله فقط
 * - إزالة كافة الصلاحيات القديمة أو التابعة لشعب أخرى
 * - الحفاظ على أجراس الإشعارات (🔔) المفعّلة للمفاتيح الباقية فقط
 */
export function buildStandardPermissionsForInternalUser(
  u: any,
  rosterMatch?: any,
  options?: { preserveNotifications?: boolean }
): {
  blueprint: DivisionPermBlueprint;
  isHeadOrDeputy: boolean;
  permissions: Record<string, 'delete'>;
  notifications: Record<string, boolean>;
} | null {
  const blueprint = resolveBlueprintForUser(u, rosterMatch);
  if (!blueprint) return null;

  const isHeadOrDeputy = isDivisionOrVerticalHeadOrDeputy(u, blueprint, rosterMatch);
  const permissions: Record<string, 'delete'> = {};

  blueprint.standardKeys.forEach((k) => {
    permissions[k] = 'delete';
  });

  // إضافة كافة مواقف BRANCH_REPORTS التابعة للشعب الميدانية الأربع
  if (blueprint.fieldPrefix) {
    (BRANCH_REPORTS as any[]).forEach((rep) => {
      if (!rep?.key) return;
      if (rep.allowedDivisions && !rep.allowedDivisions.includes(blueprint.fieldPrefix)) return;
      permissions[String(rep.key)] = 'delete';
    });
  }

  // صلاحيات متابعة موظفي الشعبة/الوحدة: لمسؤول الشعبة ووكيله ومسؤول الوحدة الرأسية ووكيله حصراً
  if (isHeadOrDeputy) {
    blueprint.headOnlyKeys.forEach((k) => {
      permissions[k] = 'delete';
    });
  }

  const prevNotifs = (u?.notifications && typeof u.notifications === 'object') ? u.notifications : {};
  const notifications: Record<string, boolean> = {};
  Object.keys(permissions).forEach((k) => {
    notifications[k] = options?.preserveNotifications === false ? false : Boolean(prevNotifs[k]);
  });

  return { blueprint, isHeadOrDeputy, permissions, notifications };
}

/**
 * حفظ مجموعة تعديلات صلاحيات نهائياً في users_login و system_settings/custom_user_perms والكاش المحلي
 * بحيث لا تعود الصلاحيات القديمة ولا ترست بعد التحديث.
 */
export async function persistBulkUserPermissions(
  updates: Array<{
    userObj: any;
    permissions: Record<string, any>;
    notifications: Record<string, boolean>;
    permissionActions?: Record<string, any> | null;
  }>,
  actorUid: string
): Promise<{ updatedCount: number }> {
  if (!updates.length) return { updatedCount: 0 };

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const customPermsPayload: Record<string, any> = {};

  // قراءة كافة الوثائق الموجودة في users_login لضمان تحديث كل نسخة رديفة (UID و username و officialId والاسم) واستبدال خريطة الصلاحيات بالكامل
  const existingDocsList: Array<{ id: string; data: any }> = [];
  const existingDocIds = new Set<string>();
  try {
    const snap = await getDocs(collection(db, 'users_login'));
    snap.docs.forEach((d) => {
      existingDocIds.add(d.id);
      existingDocsList.push({ id: d.id, data: d.data() || {} });
    });
  } catch {
    // نكمل بالمعرّفات المعروفة
  }

  const normUserKey = (x: any) =>
    String(x || '')
      .trim()
      .toLowerCase()
      .split('@')[0]
      .replace(/--k[0-9a-z]+$/i, '')
      .replace(/^ext_/, '')
      .replace(/\./g, '_');

  // دفعات WriteBatch (حد Firestore هو 500 عملية للدفعة)
  const ops: Array<() => Promise<void>> = [];
  let batch = writeBatch(db);
  let batchOps = 0;
  const flushBatch = () => {
    const cur = batch;
    ops.push(() => cur.commit());
    batch = writeBatch(db);
    batchOps = 0;
  };

  let localCustomRegistry: Record<string, any> = {};
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('opdc_custom_user_perms_v4');
      if (raw) localCustomRegistry = JSON.parse(raw) || {};
    } catch {}
  }

  for (const item of updates) {
    const u = item.userObj;
    const uname = String(u?.username || '').trim().toLowerCase();
    const uid = String(u?.uid || '').trim();
    const id = String(u?.id || '').trim();
    const officialId = String(u?.officialId || '').trim();
    const uNormUser = normUserKey(uname || u?.email || officialId || id);
    const uNormName = normalizeArabic(cleanPersonName(String(u?.name || u?.displayName || '')));

    const matchedIds = new Set<string>();
    [id, uid, uname, uname.replace(/\./g, '_'), uname.replace(/_/g, '.'), officialId]
      .map((x) => String(x || '').trim())
      .filter(Boolean)
      .forEach((cand) => {
        if (existingDocIds.size === 0 || existingDocIds.has(cand)) matchedIds.add(cand);
      });

    for (const ed of existingDocsList) {
      const d = ed.data;
      const dNormUser = normUserKey(d.username || d.email || d.authEmail || d.officialId || ed.id);
      const dNormName = normalizeArabic(cleanPersonName(String(d.name || d.displayName || '')));
      if (
        (uid && (ed.id === uid || d.uid === uid)) ||
        (id && (ed.id === id || d.uid === id)) ||
        (officialId && (ed.id === officialId || d.officialId === officialId)) ||
        (uNormUser && dNormUser && uNormUser === dNormUser) ||
        // الاسم وحده لا يكفي (موظفان بنفس الاسم يتبادلان الصلاحيات): يُقبل فقط لوثيقة يتيمة بلا اسم مستخدم/معرّف رسمي
        (uNormName && dNormName && !isExternalAccountStrict(d) && uNormName === dNormName &&
          uNormName.split(' ').filter(Boolean).length >= 3 &&
          !String(d.username || d.officialId || d.authEmail || d.email || '').trim())
      ) {
        matchedIds.add(ed.id);
      }
    }

    const targetDocIds = Array.from(matchedIds);
    if (targetDocIds.length === 0 && (id || uid || uname)) {
      targetDocIds.push(uname || id || uid);
    }

    const cleanActionMap =
      item.permissionActions && Object.keys(item.permissionActions).length > 0
        ? item.permissionActions
        : {};

    const docUpdateExisting: Record<string, any> = {
      permissions: item.permissions,
      notifications: item.notifications,
      permissionActions: Object.keys(cleanActionMap).length > 0 ? cleanActionMap : deleteField(),
      permissionsCustomized: true,
      preservePermissions: true,
      updatedAt: nowIso,
      _localUpdated: nowMs,
      adminUpdatedAt: nowMs,
      updatedBy: actorUid || 'admin',
    };

    const docSetNew: Record<string, any> = {
      ...(uname ? { username: uname } : {}),
      ...(u?.name ? { name: u.name } : {}),
      ...(u?.department ? { department: u.department, workplace: u.workplace || u.department } : {}),
      role: u?.role || 'employee',
      accountType: isExternalAccountStrict(u) ? 'external' : 'internal',
      isExternalEntity: isExternalAccountStrict(u),
      permissions: item.permissions,
      notifications: item.notifications,
      ...(Object.keys(cleanActionMap).length > 0 ? { permissionActions: cleanActionMap } : {}),
      permissionsCustomized: true,
      preservePermissions: true,
      updatedAt: nowIso,
      _localUpdated: nowMs,
      adminUpdatedAt: nowMs,
      updatedBy: actorUid || 'admin',
    };

    for (const docId of targetDocIds) {
      const docRef = doc(db, 'users_login', docId);
      // update يستبدل خريطة permissions/notifications بالكامل فلا تبقى أي صلاحيات قديمة مدمجة
      if (existingDocIds.has(docId)) {
        batch.update(docRef, docUpdateExisting);
      } else {
        batch.set(docRef, docSetNew, { merge: true });
      }
      batchOps++;
      if (batchOps >= 380) flushBatch();
    }

    const customEntry = {
      permissions: item.permissions,
      notifications: item.notifications,
      permissionActions: cleanActionMap,
      permissionsCustomized: true,
      preservePermissions: true,
      role: u?.role || 'employee',
      ...(u?.name ? { name: u.name } : {}),
      ...(uname ? { username: uname } : {}),
      ...(u?.department ? { department: u.department, workplace: u.workplace || u.department } : {}),
      updatedAt: nowIso,
      _localUpdated: nowMs,
      adminUpdatedAt: nowMs,
    };

    const registryKeys = Array.from(
      new Set(
        [
          ...targetDocIds,
          id,
          uid,
          officialId,
          uname,
          uname.includes('.') ? uname.replace(/\./g, '_') : '',
          normalizeArabic(cleanPersonName(String(u?.name || u?.displayName || ''))),
        ]
          .map((k) => String(k || '').trim().toLowerCase())
          .filter((k) => k && !/[./#$\[\]]/.test(k))
      )
    );

    registryKeys.forEach((rk) => {
      customPermsPayload[rk] = customEntry;
      localCustomRegistry[rk] = customEntry;
    });

    if (typeof window !== 'undefined') {
      [...targetDocIds, id, uid, uname].filter(Boolean).forEach((k) => {
        try { localStorage.removeItem(`opdc_profile_${k}`); } catch {}
      });
    }
  }

  if (batchOps > 0) flushBatch();

  for (const run of ops) {
    await run();
  }

  // تثبيت النسخة المركزية في system_settings/custom_user_perms حتى لا تضيع مع أي تحديث
  if (Object.keys(customPermsPayload).length > 0) {
    await setDoc(
      doc(db, 'system_settings', 'custom_user_perms'),
      { ...customPermsPayload, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('opdc_custom_user_perms_v4', JSON.stringify(localCustomRegistry));
    } catch {}
  }

  return { updatedCount: updates.length };
}

/**
 * توحيد وتنظيف صلاحيات كافة كادر القسم الداخليين دفعة واحدة (يستثني الأدمن والمدير والجهات الخارجية)
 */
export async function standardizeAllInternalStaffInFirestore(actorUid: string): Promise<{ updatedCount: number }> {
  const snap = await getDocs(collection(db, 'users_login'));
  const roster = buildQualityStaffRoster(readStaffCache());

  const findRoster = (u: any) => findRosterMatchStrict(u, roster);

  const updates: Array<{ userObj: any; permissions: Record<string, any>; notifications: Record<string, boolean> }> = [];

  snap.docs.forEach((d) => {
    const data: any = { id: d.id, ...d.data() };
    if (data.isDeleted === true) return;
    if (isExternalAccountStrict(data)) return;
    const role = String(data.role || '').toLowerCase();
    if (
      role === 'admin' ||
      role === 'programmer' ||
      role === 'department_manager' ||
      role === 'director' ||
      role === 'deputy_manager_1' ||
      role === 'deputy_manager_2' ||
      isProgrammerRole(data)
    ) {
      return;
    }

    const rMatch = findRoster(data);
    const built = buildStandardPermissionsForInternalUser(data, rMatch, { preserveNotifications: true });
    if (!built) return;

    updates.push({
      userObj: data,
      permissions: built.permissions,
      notifications: built.notifications,
    });
  });

  if (updates.length === 0) return { updatedCount: 0 };
  return persistBulkUserPermissions(updates, actorUid);
}
