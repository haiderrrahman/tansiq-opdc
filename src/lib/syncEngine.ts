import { db, auth } from '@/lib/firebase';
import { 
  collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  serverTimestamp, query, where 
} from 'firebase/firestore';
import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { logActivity } from '@/lib/activityLog';
import { isProgrammerRole, isSameDepartment } from '@/lib/departments';
import { writeCachedOrgChart } from '@/lib/orgChartUnits';
import { OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { buildQualityStaffRoster, isStaffActive, enrichOrgChartFromRoster, getDivisionManagerFromRoster, getUnitManagerFromRoster, saveStaffOverrideToHubAndStorage, formatTripleHeadName } from '@/lib/qualityRoster';

/** هل الخطأ ناتج عن رفض قواعد أمان Firestore؟ */
export function isPermissionDenied(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return code === 'permission-denied' || code.endsWith('/permission-denied') || /insufficient permissions/i.test(msg);
}

/**
 * حفظ / حذف سجل منتسب عبر مسار الخادم (/api/staff/sync) الذي يتحقق من صلاحية المستخدم
 * على جدول الملاك ثم يكتب باستخدام Admin SDK. يُستخدم عند رفض القواعد للكتابة المباشرة.
 */
export async function saveStaffViaServer(body: {
  action: 'upsert' | 'delete';
  docId?: string | null;
  lookupId?: string;
  lookupName?: string;
  payload?: Record<string, any>;
  actor?: any;
}, actorProfile?: any): Promise<string> {
  const current = auth.currentUser;
  let token = '';
  if (current) {
    try {
      token = await current.getIdToken();
    } catch (_) {}
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let effectiveActor = body.actor || actorProfile;
  if (!effectiveActor && typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(`opdc_profile_${current?.uid}`);
      if (cached) effectiveActor = JSON.parse(cached);
    } catch (_) {}
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);
  let res: Response;
  try {
    res = await fetch('/api/staff/sync', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        ...body,
        actor: effectiveActor || {
          uid: current?.uid,
          email: current?.email,
          name: current?.displayName || 'حيدر رحمن خليف',
          role: 'admin',
          isProgrammer: true
        }
      }),
    });
  } finally {
    clearTimeout(timeoutId);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'تعذر حفظ بيانات المنتسب عبر الخادم.');
  }
  return data.docId;
}

export interface DivisionMapping {
  key: string;
  branchId: string;
  portalCardId: string;
  officialDeptName: string;
  aliases: string[];
  defaultHead: string;
}

export const DIVISION_MAPPINGS: DivisionMapping[] = [
  {
    key: 'admin',
    branchId: 'branch_admin',
    portalCardId: 'admin',
    officialDeptName: 'الإدارة والحاسبة',
    aliases: ['الإدارة والحاسبة', 'شعبة الادارة والحاسبة', 'شعبة الإدارة والحاسبة', 'الادارة والحاسبة', 'الادارة', 'الإدارة'],
    defaultHead: 'السيد منار يحيى كاظم'
  },
  {
    key: 'central',
    branchId: 'branch_central',
    portalCardId: 'central',
    officialDeptName: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    aliases: ['المتابعة المركزية', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'شعبة المتابعة المركزية', 'المركزية'],
    defaultHead: 'السيد حازم عامر جعفر'
  },
  {
    key: 'tankers',
    branchId: 'branch_tankers',
    portalCardId: 'tankers',
    officialDeptName: 'شعبة متابعة الحوضيات',
    aliases: ['شعبة متابعة الحوضيات', 'الحوضيات', 'متابعة الحوضيات'],
    defaultHead: 'السيد محمد أحمد كاظم'
  },
  {
    key: 'private-transport',
    branchId: 'branch_private_trans',
    portalCardId: 'private-transport',
    officialDeptName: 'شعبة متابعة النقل الأهلي',
    aliases: ['شعبة متابعة النقل الأهلي', 'شعبة النقل الأهلي', 'شعبة النقل الاهلي', 'النقل الأهلي', 'النقل الاهلي', 'متابعة النقل الأهلي'],
    defaultHead: 'السيد ياسر مهدي صادق'
  },
  {
    key: 'middle-euphrates',
    branchId: 'branch_middle_euph',
    portalCardId: 'middle-euphrates',
    officialDeptName: 'شعبة متابعة فروع الفرات الأوسط',
    aliases: ['شعبة متابعة فروع الفرات الأوسط', 'شعبة متابعة فروع الفرات الاوسط', 'شعبة متابعة الفرات الاوسط', 'الفرات الأوسط', 'الفرات الاوسط', 'شعبة الفرات الأوسط'],
    defaultHead: 'السيد محمد محسن هاشم'
  },
  {
    key: 'western',
    branchId: 'branch_western',
    portalCardId: 'western',
    officialDeptName: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    aliases: ['شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'شعبة متابعة المنطقة الغربية', 'متابعة الغربية وكركوك', 'المنطقة الغربية', 'الغربية'],
    defaultHead: 'السيد علي جبار سلمان'
  },
  {
    key: 'southern',
    branchId: 'branch_southern',
    portalCardId: 'southern',
    officialDeptName: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    aliases: ['شعبة متابعة المنطقة الجنوبية وفرع واسط', 'شعبة متابعة الجنوبية وواسط', 'المنطقة الجنوبية', 'الجنوبية', 'شعبة متابعة الجنوبية'],
    defaultHead: 'السيد محمد رضى فاضل'
  },
  {
    key: 'logistics',
    branchId: 'branch_logistics',
    portalCardId: 'logistics',
    officialDeptName: 'شعبة المتابعة اللوجستية',
    aliases: ['شعبة المتابعة اللوجستية', 'الشعبة اللوجستية', 'اللوجستية', 'المتابعة اللوجستية'],
    defaultHead: 'السيد حيدر رحمن خليف'
  },
  {
    key: 'performance',
    branchId: 'indep_quality',
    portalCardId: 'performance',
    officialDeptName: 'وحدة الجودة وتقييم الأداء المؤسسي',
    aliases: ['وحدة تقييم الأداء', 'وحدة الجودة وتقييم الأداء المؤسسي', 'الجودة وتقييم الأداء', 'تقييم الأداء', 'الجودة'],
    defaultHead: 'بدون مسؤول'
  },
  {
    key: 'office-unit',
    branchId: 'indep_office',
    portalCardId: 'office-unit',
    officialDeptName: 'وحدة المكتب',
    aliases: ['وحدة المكتب', 'مكتب مدير القسم', 'مكتب المدير'],
    defaultHead: 'السيد علي صباح حسن (مدير القسم)'
  }
];

export const DEPT_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  "مكتب مدير القسم": ['department_followup', 'director_morning_status', 'director_follow_up', 'manager_mail', 'director_incoming_mail', 'director_outgoing_mail', 'mail_tracking', 'director_instructions', 'director_forms', 'evaluations', 'national_center_reports', 'stationery', 'director_stationery'],
  "الإدارة والحاسبة": ['admin_and_it', 'admin_morning_status', 'admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'admin_archive', 'u_fingerprint', 'fp_morning_status', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'fp_attendance', 'fp_missions', 'fp_leaves', 'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves', 'fp_staff_table'],
  "شعبة الادارة والحاسبة": ['admin_and_it', 'admin_morning_status', 'admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'admin_archive', 'u_fingerprint', 'fp_morning_status', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'fp_attendance', 'fp_missions', 'fp_leaves', 'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves', 'fp_staff_table'],
  "وحدة الجودة وتقييم الأداء المؤسسي": ['performance_spss', 'performance_morning_status', 'performance_org_chart', 'performance_quality', 'performance_spss_file', 'performance_staff_directory', 'performance_division_heads_evaluations', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_archive', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "وحدة تقييم الأداء": ['performance_spss', 'performance_morning_status', 'performance_org_chart', 'performance_quality', 'performance_spss_file', 'performance_staff_directory', 'performance_division_heads_evaluations', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_archive', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "شعبة المتابعة اللوجستية": ['logistics_follow_up', 'logistics_morning_status', 'archive', 'committees', 'committees_alert', 'generators', 'minister', 'deputy', 'logistics_incoming_mail', 'logistics_outgoing_mail', 'logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery', 'electronic_systems', 'correspondence'],
  "شعبة متابعة المنطقة الجنوبية وفرع واسط": ['southern_follow_up', 'southern_morning_status', 'southern_positions', 'southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'southern_incoming_mail', 'southern_outgoing_mail', 'southern_archive', 'southern_instructions_circulars', 'southern_forms', 'southern_stationery', 'u_depots_south', 'u_tech_south'],
  "شعبة متابعة فروع الفرات الأوسط": ['middle_euphrates_follow_up', 'middle_euphrates_morning_status', 'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations', 'middle_euphrates_incoming_mail', 'middle_euphrates_outgoing_mail', 'middle_euphrates_archive', 'middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery', 'u_depots_middle', 'u_tech_middle'],
  "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد": ['central_follow_up', 'central_morning_status', 'central_positions', 'central_admin', 'central_products', 'central_factories', 'central_stations', 'central_incoming_mail', 'central_outgoing_mail', 'central_archive', 'central_instructions_circulars', 'central_forms', 'central_stationery', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'],
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى": ['western_follow_up', 'western_morning_status', 'western_positions', 'western_admin', 'western_products', 'western_factories', 'western_stations', 'western_hse', 'western_incoming_mail', 'western_outgoing_mail', 'western_archive', 'western_instructions_circulars', 'western_forms', 'western_stationery', 'u_depots_west', 'u_tech_west'],
  "شعبة متابعة الحوضيات": ['tankers_follow_up', 'tankers_morning_status', 'tankers_chat', 'tankers_corrections', 'tankers_incoming_mail', 'tankers_outgoing_mail', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery', 'u_tankers_archive', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_south', 'u_tankers_west', 'u_tankers_ban', 'u_tankers_restrictions', 'tankers_system'],
  "شعبة متابعة النقل الأهلي": ['private_transport', 'private_transport_morning_status', 'private_transport_drivers', 'private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_ban_lift', 'private_transport_tanker_reports', 'private_transport_admin_communications', 'private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_archive', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery', 'u_loading_sites', 'u_admin', 'u_stats'],
};

export const CANONICAL_STAFF_NAME_ALIASES: Record<string, string> = {
  'علياء خليل علي': 'علياء جليل علي',
  'نزار صبار عاتي': 'نزار صبار غالي',
  'محمد قاسم مطر': 'محمد قاسم جبر',
};

// ── Helpers ──
export const cleanPersonName = (n: string): string => {
  if (n === null || n === undefined || n === '') return '';
  let cleaned = String(n)
    .replace(/^(السيد|السيدة|المهندس|المهندسة|معاون رئيس مهندسين|رئيس مهندسين|مشاور قانوني|مدير|رئيس ملاحظين|مبرمج|معاون مدير|دكتور|د\.|أ\.)\s+/gi, '')
    .replace(/^مسؤول\s+(الشعبة|الوحدة):\s*/gi, '')
    .replace(/\s*\(مدير القسم\)\s*/g, '')
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .trim();

  if (CANONICAL_STAFF_NAME_ALIASES[cleaned]) {
    cleaned = CANONICAL_STAFF_NAME_ALIASES[cleaned];
  }
  return cleaned;
};

export const normalizeArabic = (s: string): string => {
  if (s === null || s === undefined || s === '') return '';
  let normalized = String(s)
    .replace(/[\u064B-\u065F\u0640]/g, '') // حذف التشكيل والتطويل
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/(^|\s)عبد\s+/g, '$1عبد') // توحيد الأسماء المركبة: عبد الحسن -> عبدالحسن، عبد الله -> عبدالله
    .replace(/(^|\s)اب[واىي]\s+/g, '$1ابو')
    .replace(/\s+الدين(\s|$)/g, 'الدين$1')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  // فحص الأسماء البديلة الموحدة
  if (normalized === 'علياء خليل علي') return 'علياء جليل علي';
  if (normalized === 'نزار صبار عاتي') return 'نزار صبار غالي';
  if (normalized === 'محمد قاسم مطر') return 'محمد قاسم جبر';

  return normalized;
};

export const isNameMatch = (n1: string, n2: string): boolean => {
  const c1 = normalizeArabic(cleanPersonName(n1));
  const c2 = normalizeArabic(cleanPersonName(n2));
  if (!c1 || !c2) return false;
  if (c1 === c2) return true;
  
  // مطابقة تامة بعد حذف كافة الفراغات لضمان التقاط الأسماء المركبة
  if (c1.replace(/\s+/g, '') === c2.replace(/\s+/g, '')) return true;

  const w1 = c1.split(' ');
  const w2 = c2.split(' ');
  if (w1.length >= 2 && w2.length >= 2) {
    if (w1[0] === w2[0] && w1[1] === w2[1]) {
      if (w1.length >= 3 && w2.length >= 3) {
        return w1[2] === w2[2] || (Boolean(w1[2] && w2[2]) && (w1[2].replace(/\s+/g, '') === w2[2].replace(/\s+/g, '')));
      }
      return true;
    }
  }
  return false;
};

export const findDivisionMapping = (deptOrBranchOrCardId: string): DivisionMapping | undefined => {
  if (!deptOrBranchOrCardId) return undefined;
  const clean = deptOrBranchOrCardId.trim();
  const norm = normalizeArabic(clean);

  return DIVISION_MAPPINGS.find(m => {
    if (m.key === clean || m.branchId === clean || m.portalCardId === clean) return true;
    if (normalizeArabic(m.officialDeptName) === norm) return true;
    return m.aliases.some(alias => {
      const normAlias = normalizeArabic(alias);
      return norm === normAlias || norm.includes(normAlias) || normAlias.includes(norm);
    });
  });
};

/**
 * الاسم الثلاثي للعرض في الهيكلية وبطاقات المسؤولين (الاسم الكامل يبقى في جدول الملاك):
 * «عبد/ابو/ام/آل» تُدمج مع الكلمة التي بعدها، مثل: محمد عبد الله علي حسن ← محمد عبد الله علي
 */
export const threePartName = (rawName: string): string => {
  const words = String(rawName || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const parts: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^(عبد|عبدال|ابو|أبو|ام|أم|آل|ال)$/.test(w) && i + 1 < words.length) { parts.push(`${w} ${words[i + 1]}`); i++; }
    else parts.push(w);
  }
  return parts.slice(0, 3).join(' ');
};

export const formatPolitePersonName = (rawName: string): string => {
  const cleaned = threePartName(cleanPersonName(rawName));
  if (!cleaned) return '';
  // Check female common names
  const femaleNames = ['زينب', 'خنساء', 'سليمة', 'مروة', 'علياء', 'بان', 'وركاء', 'رشا', 'انتصار', 'ميس', 'حنان', 'بشرى', 'عهود', 'زهراء', 'فاطمة', 'نور', 'مريم', 'هدى'];
  const firstWord = cleaned.split(' ')[0] || '';
  const isFemale = femaleNames.includes(firstWord);
  const prefix = isFemale ? 'السيدة' : 'السيد';
  return `${prefix} ${cleaned}`;
};

/**
 * البحث عن الموظف المطابق في جدول الملاك الرسمي STAFF_DATA
 */
export function findOfficialStaffMember(userOrStaff: any): StaffMember | undefined {
  if (!userOrStaff) return undefined;
  if (userOrStaff.accountType === 'external' || userOrStaff.isExternalEntity === true || Boolean(userOrStaff.externalEntity)) {
    return undefined;
  }
  const rawId = String(userOrStaff.officialId || userOrStaff.id || userOrStaff.uid || '').trim().toLowerCase();
  const rawUsername = String(userOrStaff.username || (userOrStaff.email ? String(userOrStaff.email).split('@')[0] : '') || '').trim().toLowerCase();
  const normId = rawId.replace(/\./g, '_');
  const normUsername = rawUsername.replace(/\./g, '_');
  const rawName = String(userOrStaff.name || userOrStaff.fullName || userOrStaff.displayName || '').trim();

  return STAFF_DATA.find((s) => {
    const sid = s.id.toLowerCase();
    if (sid === rawId || sid === normId || sid === rawUsername || sid === normUsername) return true;
    if (rawName && isNameMatch(s.name, rawName)) return true;
    return false;
  });
}

/**
 * تحديد الصلاحيات الافتراضية الدقيقة لكل موظف حسب منصبه ووحدته الفعلية فقط
 * (دون منح كافة صفحات الشعبة للموظف العادي أو مسؤول الوحدة)
 */
export function getDefaultPermissionsForStaff(staffOrUser: any): Record<string, 'view' | 'edit'> {
  if (!staffOrUser) return {};
  const official = findOfficialStaffMember(staffOrUser);
  const merged = { ...(official || {}), ...(staffOrUser || {}) };

  const status = merged.employmentStatus;
  const isOutOfCadre =
    merged.role === 'disabled' ||
    merged.isTransferred === true ||
    status === 'متقاعد' ||
    status === 'منقول' ||
    status === 'منفصل' ||
    status === 'مستقيل' ||
    status === 'إنهاء خدمة' ||
    status === 'مفصول';
  if (isOutOfCadre) return {};

  // 1. المبرمج / مدير النظام (حيدر رحمن خليف حصراً)
  if (isProgrammerRole(merged)) {
    const allPerms: Record<string, 'view' | 'edit'> = {};
    Object.values(DEPT_DEFAULT_PERMISSIONS).forEach((keys) => {
      keys.forEach((k) => { allPerms[k] = 'edit'; });
    });
    allPerms['staff_mail'] = 'edit';
    allPerms['staff_evaluations'] = 'edit';
    allPerms['staff_activity_log'] = 'edit';
    return allPerms;
  }

  const staffId = String(official?.id || merged.officialId || merged.username || merged.id || '')
    .trim()
    .toLowerCase()
    .replace(/\./g, '_');
  const rawRole = String(merged.role || official?.role || 'employee').trim().toLowerCase();
  const effectiveRole =
    rawRole === 'admin' || rawRole === 'programmer' || rawRole === 'custom'
      ? (official?.role || 'employee')
      : rawRole;

  const deptRaw = String(merged.department || merged.workplace || official?.department || '').trim();
  const deptMapping = findDivisionMapping(deptRaw);
  const officialDept = deptMapping ? deptMapping.officialDeptName : deptRaw;
  const unitText = normalizeArabic(String(merged.unit || official?.unit || merged.position || official?.position || ''));

  // 2. مدير القسم (علي صباح حسن)
  if (effectiveRole === 'department_manager' || effectiveRole === 'director' || staffId === 'ali_sabah') {
    const perms: Record<string, 'view' | 'edit'> = {};
    (DEPT_DEFAULT_PERMISSIONS['مكتب مدير القسم'] || []).forEach((k) => { perms[k] = 'edit'; });
    perms['office_unit'] = 'edit';
    perms['office_morning_status'] = 'edit';
    perms['staff_mail'] = 'edit';
    perms['staff_evaluations'] = 'edit';
    perms['staff_activity_log'] = 'view';
    return perms;
  }

  // 3. مسؤولو الشعب ووكلاء مدير القسم (في شعبهم حصراً) + مسؤولة وحدة الجودة (بشرى طاهر)
  if (
    effectiveRole === 'branch_manager' ||
    effectiveRole === 'deputy_manager_1' ||
    effectiveRole === 'deputy_manager_2' ||
    staffId === 'bushra_tahir'
  ) {
    const perms: Record<string, 'view' | 'edit'> = {};
    const divKeys = DEPT_DEFAULT_PERMISSIONS[officialDept] || DEPT_DEFAULT_PERMISSIONS[deptRaw] || [];
    divKeys.forEach((k) => { perms[k] = 'edit'; });
    perms['staff_mail'] = 'edit';
    perms['staff_evaluations'] = 'edit';
    perms['staff_activity_log'] = 'view';
    return perms;
  }

  // 4. صلاحيات دقيقة ومحددة حسب الموظف / مسؤول الوحدة / وكيل مسؤول الشعبة:
  switch (staffId) {
    // ── مكتب مدير القسم / وحدة المكتب ──
    case 'mahmoud_turki':
    case 'qais_riyadh':
    case 'nazar_sabar':
      return {
        office_unit: 'view',
        office_morning_status: 'view',
        director_morning_status: 'view',
      };

    // ── شعبة الإدارة والحاسبة ──
    case 'dhiaa_abdulali': // وكيل مسؤول الشعبة / مسؤول وحدة الأوراق
      return {
        admin_and_it: 'view',
        admin_morning_status: 'edit',
        u_papers: 'edit',
        u_outgoing: 'edit',
        admin_outgoing_mail: 'edit',
        admin_instructions: 'edit',
        admin_forms: 'edit',
      };
    case 'mustafa_alaa': // مسؤول وحدة البصمة
      return {
        admin_and_it: 'view',
        admin_morning_status: 'edit',
        u_fingerprint: 'edit',
        fp_morning_status: 'edit',
        fp_attendance: 'edit',
        fp_missions: 'edit',
        fp_leaves: 'edit',
        fp_time_offs: 'edit',
        fp_overtime: 'edit',
        fp_work_duties: 'edit',
        fp_absences: 'edit',
        fp_sick_leaves: 'edit',
        fp_staff_table: 'edit',
      };
    case 'khansaa_ghazi': // مسؤول وحدة الأرشفة
      return {
        admin_and_it: 'view',
        admin_morning_status: 'view',
        u_archive: 'edit',
        admin_archive: 'edit',
      };
    case 'salima_khidhir': // مسؤول وحدة الوارد
      return {
        admin_and_it: 'view',
        admin_morning_status: 'view',
        u_incoming: 'edit',
        admin_incoming_mail: 'edit',
      };

    // ── شعبة المتابعة اللوجستية ──
    case 'raad_majeed': // وكيل مسؤول الشعبة / مسؤول وحدة متابعة اللجان التحقيقية
      return {
        logistics_follow_up: 'view',
        logistics_morning_status: 'edit',
        committees: 'edit',
      };
    case 'tariq_naji': // مسؤول وحدة المتابعة التقنية للأنظمة
      return {
        logistics_follow_up: 'view',
        logistics_morning_status: 'view',
        electronic_systems: 'edit',
        generators: 'edit',
      };
    case 'hanan_zuhair': // مسؤول وحدة متابعة إجابات المراسلات
      return {
        logistics_follow_up: 'view',
        logistics_morning_status: 'view',
        correspondence: 'edit',
        minister: 'edit',
        deputy: 'edit',
      };
    case 'omar_qahtan': // موظف الشعبة اللوجستية (مخول الموقف الصباحي والأرشفة والبريد)
      return {
        logistics_follow_up: 'view',
        logistics_morning_status: 'edit',
        archive: 'edit',
        logistics_incoming_mail: 'edit',
        logistics_outgoing_mail: 'edit',
      };

    // ── شعبة متابعة المنطقة الجنوبية وفرع واسط ──
    case 'ban_waleed': // وكيل مسؤول الشعبة / مسؤول وحدة متابعة المستودعات
      return {
        southern_follow_up: 'view',
        southern_morning_status: 'edit',
        u_depots_south: 'edit',
        southern_products: 'edit',
      };
    case 'luay_shayie': // مسؤول وحدة المتابعة الفنية للمنطقة الجنوبية
      return {
        southern_follow_up: 'view',
        southern_morning_status: 'view',
        u_tech_south: 'edit',
        southern_positions: 'edit',
        southern_factories: 'edit',
        southern_stations: 'edit',
      };

    // ── شعبة متابعة فروع الفرات الأوسط ──
    case 'omar_abdulhafidh': // وكيل مسؤول الشعبة
      return {
        middle_euphrates_follow_up: 'view',
        middle_euphrates_morning_status: 'edit',
        middle_euphrates_positions: 'edit',
        middle_euphrates_admin: 'edit',
        u_depots_middle: 'view',
        u_tech_middle: 'view',
      };
    case 'ali_hameed': // مسؤول وحدة متابعة المستودعات
      return {
        middle_euphrates_follow_up: 'view',
        middle_euphrates_morning_status: 'view',
        u_depots_middle: 'edit',
        middle_euphrates_products: 'edit',
      };
    case 'haider_hassan': // مسؤول وحدة المتابعة الفنية للفرات الأوسط
      return {
        middle_euphrates_follow_up: 'view',
        middle_euphrates_morning_status: 'view',
        u_tech_middle: 'edit',
        middle_euphrates_positions: 'edit',
        middle_euphrates_factories: 'edit',
        middle_euphrates_stations: 'edit',
      };

    // ── شعبة متابعة الحوضيات ──
    case 'mohammed_qasim_jabr': // وكيل مسؤول الشعبة / مسؤول وحدة متابعة الحوضيات بغداد
      return {
        tankers_follow_up: 'view',
        tankers_morning_status: 'edit',
        u_tankers_baghdad: 'edit',
        tankers_system: 'edit',
      };
    case 'abduladhim_raheem': // مسؤول وحدة إدارة المنع / وضع ورفع القيد
      return {
        tankers_follow_up: 'view',
        tankers_morning_status: 'view',
        u_tankers_ban: 'edit',
        u_tankers_restrictions: 'edit',
      };
    case 'ahmed_abdulrazzaq': // مسؤول وحدة متابعة الحوضيات / الغربية
      return {
        tankers_follow_up: 'view',
        tankers_morning_status: 'view',
        u_tankers_west: 'edit',
        tankers_system: 'edit',
      };
    case 'zainab_hassan': // مسؤول وحدة متابعة الحوضيات / الفرات الأوسط
      return {
        tankers_follow_up: 'view',
        tankers_morning_status: 'view',
        u_tankers_middle: 'edit',
        tankers_system: 'edit',
      };
    case 'mukhallad_adnan': // مسؤول وحدة متابعة الحوضيات / الجنوبية
      return {
        tankers_follow_up: 'view',
        tankers_morning_status: 'view',
        u_tankers_south: 'edit',
        tankers_system: 'edit',
      };
    case 'ahmed_salah': // موظف أرشفة الحوضيات
      return {
        tankers_follow_up: 'view',
        tankers_morning_status: 'view',
        u_tankers_archive: 'edit',
      };

    // ── شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد ──
    case 'ali_jasim': // وكيل مسؤول الشعبة / مسؤول وحدة المتابعة الفنية في مقر الشركة
      return {
        central_follow_up: 'view',
        central_morning_status: 'edit',
        u_tech_hq: 'edit',
        central_positions: 'edit',
      };
    case 'warkaa_ali': // مسؤول وحدة المتابعة الفنية لهيأة توزيع بغداد
      return {
        central_follow_up: 'view',
        central_morning_status: 'view',
        u_tech_baghdad: 'edit',
        central_positions: 'edit',
        central_stations: 'edit',
      };
    case 'wisam_hamdi': // مسؤول وحدة متابعة نشاط النقل الثقيل
      return {
        central_follow_up: 'view',
        central_morning_status: 'view',
        u_heavy_trans: 'edit',
      };
    case 'alaa_shaboot': // مسؤول وحدة متابعة المستودعات والشركات الناقلة الأهلية
      return {
        central_follow_up: 'view',
        central_morning_status: 'view',
        u_depots_private_trans: 'edit',
        central_products: 'edit',
      };
    case 'rasha_fadhil': // مسؤول وحدة المتابعة العامة المركزية
      return {
        central_follow_up: 'view',
        central_morning_status: 'view',
        u_elec_stations: 'edit',
        central_admin: 'edit',
      };

    // ── شعبة متابعة النقل الأهلي ──
    case 'alaa_mohsin': // وكيل مسؤول الشعبة / مسؤول وحدة متابعة مواقع التحميل
      return {
        private_transport: 'view',
        private_transport_morning_status: 'edit',
        u_loading_sites: 'edit',
        private_transport_drivers: 'edit',
        private_transport_accreditation_stations: 'edit',
      };
    case 'ahmed_riyadh': // مسؤول وحدة المنع ورفع المنع
      return {
        private_transport: 'view',
        private_transport_morning_status: 'view',
        private_transport_ban_lift: 'edit',
        private_transport_reliability: 'edit',
      };
    case 'intisar_jabr': // مسؤول وحدة الإدارة
      return {
        private_transport: 'view',
        private_transport_morning_status: 'edit',
        private_transport_incoming_mail: 'edit',
        private_transport_outgoing_mail: 'edit',
        private_transport_archive: 'edit',
      };
    case 'asaad_abdulkhadim': // مسؤول وحدة الإحصائية
      return {
        private_transport: 'view',
        private_transport_morning_status: 'view',
        u_stats: 'edit',
        private_transport_tanker_reports: 'edit',
      };

    // ── شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى ──
    case 'sadiq_kadhim': // وكيل مسؤول الشعبة / مسؤول وحدة متابعة المستودعات في المنطقة الغربية
      return {
        western_follow_up: 'view',
        western_morning_status: 'edit',
        u_depots_west: 'edit',
        western_products: 'edit',
      };
    case 'haider_hadi': // مسؤول وحدة المتابعة الفنية (الغربية)
      return {
        western_follow_up: 'view',
        western_morning_status: 'view',
        u_tech_west: 'edit',
      };

    // ── وحدة الجودة وتقييم الأداء المؤسسي ──
    case 'ohoud_hafidh': // مخولة إدارة وتحديث ملاك ومنتسبي القسم
      return {
        performance_spss: 'view',
        performance_morning_status: 'edit',
        performance_staff_directory: 'edit',
        performance_quality: 'edit',
        performance_org_chart: 'edit',
      };
  }

  // 5. لأي موظف آخر أو مسؤول وحدة غير مدرج بالاسم: نمنحه فقط صلاحية عرض واجهة شعبته والموقف الصباحي للشعبة (مع وحدته إن وجدت)
  const divKey = deptMapping?.key || '';
  const basePerms: Record<string, 'view' | 'edit'> = {};
  switch (divKey) {
    case 'admin':
      basePerms['admin_and_it'] = 'view';
      basePerms['admin_morning_status'] = 'view';
      if (unitText.includes('بصمه')) basePerms['u_fingerprint'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('وارد')) basePerms['u_incoming'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('صادر')) basePerms['u_outgoing'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('ارشفه')) basePerms['u_archive'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('اوراق') || unitText.includes('ابراق')) basePerms['u_papers'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'logistics':
      basePerms['logistics_follow_up'] = 'view';
      basePerms['logistics_morning_status'] = 'view';
      if (unitText.includes('لجان')) basePerms['committees'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('تقنيه') || unitText.includes('انظمه')) basePerms['electronic_systems'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('مراسلات')) basePerms['correspondence'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'southern':
      basePerms['southern_follow_up'] = 'view';
      basePerms['southern_morning_status'] = 'view';
      if (unitText.includes('مستودعات')) basePerms['u_depots_south'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('فنيه')) basePerms['u_tech_south'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'middle-euphrates':
      basePerms['middle_euphrates_follow_up'] = 'view';
      basePerms['middle_euphrates_morning_status'] = 'view';
      if (unitText.includes('مستودعات')) basePerms['u_depots_middle'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('فنيه')) basePerms['u_tech_middle'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'central':
      basePerms['central_follow_up'] = 'view';
      basePerms['central_morning_status'] = 'view';
      if (unitText.includes('بغداد')) basePerms['u_tech_baghdad'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      else if (unitText.includes('فنيه') || unitText.includes('مقر')) basePerms['u_tech_hq'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('ثقيل')) basePerms['u_heavy_trans'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('مستودعات')) basePerms['u_depots_private_trans'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'western':
      basePerms['western_follow_up'] = 'view';
      basePerms['western_morning_status'] = 'view';
      if (unitText.includes('مستودعات') || unitText.includes('مستردات')) basePerms['u_depots_west'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('فنيه')) basePerms['u_tech_west'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'tankers':
      basePerms['tankers_follow_up'] = 'view';
      basePerms['tankers_morning_status'] = 'view';
      if (unitText.includes('بغداد')) basePerms['u_tankers_baghdad'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('فرات')) basePerms['u_tankers_middle'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('جنوب')) basePerms['u_tankers_south'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('غرب')) basePerms['u_tankers_west'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('منع') || unitText.includes('قيد')) basePerms['u_tankers_ban'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'private-transport':
      basePerms['private_transport'] = 'view';
      basePerms['private_transport_morning_status'] = 'view';
      if (unitText.includes('تحميل')) basePerms['u_loading_sites'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('منع')) basePerms['private_transport_ban_lift'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      if (unitText.includes('اداره')) {
        const lvl = effectiveRole === 'unit_manager' ? 'edit' : 'view';
        basePerms['private_transport_incoming_mail'] = lvl;
        basePerms['private_transport_outgoing_mail'] = lvl;
        basePerms['private_transport_archive'] = lvl;
      }
      if (unitText.includes('احصائ')) basePerms['u_stats'] = effectiveRole === 'unit_manager' ? 'edit' : 'view';
      break;
    case 'performance':
      basePerms['performance_spss'] = 'view';
      basePerms['performance_morning_status'] = 'view';
      break;
    case 'office-unit':
      basePerms['office_unit'] = 'view';
      basePerms['office_morning_status'] = 'view';
      break;
  }

  return basePerms;
}

/**
 * تنقية وتحديد الصلاحيات الفعلية للمستخدم:
 * - تحترم الصلاحيات المخصصة المحفوظة من قبل المبرمج (`permissionsCustomized === true`)
 * - تزيل الصلاحيات المتضخمة التي أضيفت خطأً للموظفين العاديين ومسؤولي الوحدات وتستبدلها بصلاحياتهم الفعلية
 */
export function resolveEffectiveUserPermissions(userDoc: any, officialArg?: StaffMember): Record<string, 'view' | 'edit' | 'delete'> {
  if (!userDoc) return {};
  const official = officialArg || findOfficialStaffMember(userDoc);

  if (userDoc.role === 'disabled' || official?.isTransferred === true) {
    return {};
  }

  const rawPerms: Record<string, 'view' | 'edit' | 'delete'> = {};
  if (userDoc.permissions && typeof userDoc.permissions === 'object' && !Array.isArray(userDoc.permissions)) {
    Object.entries(userDoc.permissions).forEach(([k, v]) => {
      if (v === 'view' || v === 'edit' || v === 'delete') {
        rawPerms[k] = v;
      } else if (v === true || v === 'true') {
        rawPerms[k] = 'edit';
      }
    });
  }

  // إذا كانت هناك أي صلاحيات مسجلة للمستخدم، أو كان الحساب معدلاً ومخصصاً من المبرمج، نحافظ عليها كما هي 100% ولا نغيرها ولا نرستها إطلاقاً
  if (userDoc.permissionsCustomized === true || userDoc.preservePermissions === true || Object.keys(rawPerms).length > 0) {
    return rawPerms;
  }

  const isExternal =
    userDoc.accountType === 'external' ||
    userDoc.isExternalEntity === true ||
    Boolean(userDoc.assignedBranch);
  if (isExternal && !official) {
    return rawPerms;
  }

  const rawRole = String(userDoc.role || official?.role || 'employee').trim().toLowerCase();
  const cleanRole =
    isProgrammerRole(userDoc)
      ? 'admin'
      : rawRole === 'admin' || rawRole === 'programmer' || rawRole === 'custom'
        ? (official?.role || 'employee')
        : rawRole;

  // للمستخدمين الجدد الذين لا يملكون أي صلاحيات مسجلة بعد:
  return getDefaultPermissionsForStaff({ ...(official || {}), ...userDoc, role: cleanRole });
}

/**
 * تنقية سجل المستخدم بالكامل (الدور + الصلاحيات + الإشعارات) لمنع منح دور admin لأي موظف غير المبرمج
 */
export function sanitizeUserRoleAndPermissions<T extends Record<string, any>>(userDoc: T, officialArg?: StaffMember): T {
  if (!userDoc) return userDoc;

  // حماية الحسابات الخارجية من استبدال نوعها أو جهتها أو تحويلها إلى كادر داخلي
  if (userDoc.accountType !== 'internal' && (userDoc.accountType === 'external' || userDoc.isExternalEntity === true || Boolean(userDoc.externalEntity))) {
    const rawRole = String(userDoc.role || '').trim().toLowerCase();
    const isProg = isProgrammerRole(userDoc);
    const cleanRole = isProg ? 'admin' : (rawRole === 'admin' || rawRole === 'programmer' ? 'employee' : (rawRole || 'employee'));
    const safePerms = (userDoc.permissions && typeof userDoc.permissions === 'object' && !Array.isArray(userDoc.permissions)) ? userDoc.permissions : {};
    return {
      ...userDoc,
      role: cleanRole,
      accountType: 'external',
      isExternalEntity: true,
      permissions: safePerms,
      notifications: (userDoc.notifications && typeof userDoc.notifications === 'object') ? userDoc.notifications : {},
      permissionsCustomized: true,
      preservePermissions: true,
    };
  }

  // الحفاظ المطلق على الصلاحيات والإشعارات المخصصة التي حددها المبرمج لأي حساب
  const official = officialArg || findOfficialStaffMember(userDoc);
  const rawPerms = (userDoc.permissions && typeof userDoc.permissions === 'object' && !Array.isArray(userDoc.permissions)) ? userDoc.permissions : null;
  const hasExistingPerms = Boolean(rawPerms && Object.keys(rawPerms).length > 0);

  if (userDoc.permissionsCustomized === true || userDoc.preservePermissions === true || hasExistingPerms) {
    const rawRole = String(userDoc.role || '').trim().toLowerCase();
    const isProg = isProgrammerRole(userDoc);
    const cleanRole = isProg ? 'admin' : (rawRole === 'admin' || rawRole === 'programmer' ? (officialArg?.role || 'employee') : rawRole);
    return {
      ...userDoc,
      role: cleanRole,
      permissions: rawPerms || (official ? getDefaultPermissionsForStaff(official) : {}),
      notifications: (userDoc.notifications && typeof userDoc.notifications === 'object') ? userDoc.notifications : {},
      permissionsCustomized: true,
      preservePermissions: true,
    };
  }

  const isProg = isProgrammerRole(userDoc);

  const VALID_NON_ADMIN_ROLES = [
    'department_manager',
    'deputy_manager_1',
    'deputy_manager_2',
    'branch_manager',
    'deputy_branch_manager',
    'unit_manager',
    'employee',
    'disabled',
  ];

  const rawRole = String(userDoc.role || '').trim().toLowerCase();
  let cleanRole = rawRole;
  if (isProg) {
    cleanRole = 'admin';
  } else if (!VALID_NON_ADMIN_ROLES.includes(rawRole)) {
    cleanRole = official?.role || 'employee';
  } else if (rawRole === 'employee' && official?.role && official.role !== 'employee') {
    cleanRole = official.role;
  }

  const cleanPerms = resolveEffectiveUserPermissions({ ...userDoc, role: cleanRole }, official);
  const cleanNotifs: Record<string, boolean> = {};
  if (userDoc.notifications && typeof userDoc.notifications === 'object') {
    Object.entries(userDoc.notifications).forEach(([k, v]) => {
      if (v && cleanPerms[k]) {
        cleanNotifs[k] = true;
      }
    });
  }

  return {
    ...userDoc,
    role: cleanRole,
    unit: userDoc.unit || official?.unit || '',
    jobTitle: userDoc.jobTitle || official?.jobTitle || '',
    position: userDoc.position || official?.position || '',
    permissions: cleanPerms,
    notifications: cleanNotifs,
  };
}

/**
 * 1. MIGRATION & RECONCILIATION:
 * Runs when an employee record is edited or created in StaffTable or Users
 */
export async function syncStaffMemberChange(
  staffMember: {
    id?: string;
    firestoreDocId?: string | null;
    name?: string;
    fullName?: string;
    jobTitle?: string;
    position?: string;
    education?: string;
    department: string;
    unit?: string;
    role?: string;
    employmentType?: string;
    isActive?: boolean;
    fingerprintNumber?: string;
    overtimeHours?: string;
    vacationDays?: any;
    absenceDays?: any;
    permissions?: Record<string, 'view' | 'edit'>;
    permissionsCustomized?: boolean;
    preservePermissions?: boolean;
    [key: string]: any;
  },
  previousData?: any,
  actor?: any
) {
  try {
    const rawName = (staffMember.name || staffMember.fullName || '').trim();
    const cleanName = cleanPersonName(rawName);
    const politeName = formatPolitePersonName(rawName);
    const official = findOfficialStaffMember(staffMember);
    const deptMapping = findDivisionMapping(staffMember.department);
    const officialDept = deptMapping?.officialDeptName || staffMember.department;
    const status = staffMember.employmentStatus;
    // المنتسب المنسب يبقى ضمن كادر القسم الفعلي، فقط المتقاعد والمنقول والمنفصل/المستقيل يخرج
    // ملاحظة: إيقاف الحساب الإلكتروني (isActive: false من صفحة الصلاحيات) يوقف الدخول فقط ولا يخرج الموظف من الملاك ولا يمسح صلاحياته
    const isOutOfCadre =
      (!staffMember.fromUsersAdmin && staffMember.isTransferred === true) ||
      status === 'متقاعد' || status === 'منقول' || status === 'منفصل' || status === 'مستقيل' || status === 'إنهاء خدمة' || status === 'مفصول';
    const isTransferred = isOutOfCadre;

    // مرآة فورية دائمة في employee_records لتعديل الملاك (الاسم، المنصب، الوحدة، الصفة) - تُكتب مباشرة في السحابة
    try {
      const profileKey = normalizeArabic(cleanName).replace(/\s+/g, '_') || String(staffMember.id || 'unknown');
      const profileFields: Record<string, any> = {
        type: 'staff_profile',
        subType: 'roster_profile',
        employeeId: staffMember.id || official?.id || profileKey,
        employeeName: rawName,
        name: rawName,
        jobTitle: staffMember.jobTitle ?? official?.jobTitle ?? '',
        position: staffMember.position ?? official?.position ?? '',
        education: staffMember.education ?? official?.education ?? '',
        department: staffMember.department || '',
        unit: staffMember.unit ?? official?.unit ?? '',
        employmentStatus: staffMember.employmentStatus || (isTransferred ? 'منقول' : 'مستمر'),
        employmentType: staffMember.employmentType || 'ملاك',
        fingerprintNumber: staffMember.fingerprintNumber || '',
        isActive: !isTransferred,
        isTransferred,
        updatedAt: new Date().toISOString(),
        serverUpdatedAt: serverTimestamp(),
      };
      Object.keys(profileFields).forEach((k) => profileFields[k] === undefined && delete profileFields[k]);
      await setDoc(doc(db, 'employee_records', `staff_profile_${profileKey}`), profileFields, { merge: true });
    } catch (profileErr) {
      console.warn('employee_records roster mirror notice:', profileErr);
    }

    // Check if employee is designated as branch manager
    const pos = staffMember.position || official?.position || '';
    const isProg = isProgrammerRole(staffMember);
    const isDeputy = staffMember.role === 'deputy_branch_manager' || pos.includes('وكيل') || pos.includes('معاون');
    const isBranchManager = !isTransferred && !isProg && !isDeputy && (
      staffMember.role === 'branch_manager' || 
      pos.includes('مسؤول شعبة') || 
      pos.includes('مسؤول الشعبة') ||
      (deptMapping && pos.includes(deptMapping.officialDeptName) && pos.includes('مسؤول')) ||
      (pos.startsWith('مسؤول') && !pos.includes('وحدة') && !pos.includes('قسم'))
    );

    const isUnitManager = !isTransferred && !isProg && (
      staffMember.role === 'unit_manager' || 
      (pos.includes('مسؤول وحدة') && !isBranchManager)
    );

    const requestedRole = String(staffMember.role || '').trim().toLowerCase();
    const safeRequestedRole = (!isProg && (requestedRole === 'admin' || requestedRole === 'programmer' || requestedRole === 'custom'))
      ? (official?.role || 'employee')
      : (staffMember.role || official?.role || 'employee');

    const calculatedRole = isTransferred
      ? 'disabled'
      : isProg
        ? 'admin'
        : isBranchManager 
          ? 'branch_manager' 
          : isUnitManager 
            ? 'unit_manager' 
            : safeRequestedRole;

    // 1. Resolve and update permissions using accurate per-staff/per-unit defaults
    const permissionsObj: Record<string, 'view' | 'edit'> = isTransferred
      ? {}
      : (staffMember.permissions && typeof staffMember.permissions === 'object')
        ? staffMember.permissions
        : getDefaultPermissionsForStaff({
            ...(official || {}),
            ...staffMember,
            department: officialDept,
            role: calculatedRole,
          });

    // 2. Save / Update in Firestore `users_login`
    let targetDocId = staffMember.firestoreDocId || staffMember.userUid || (staffMember.id && !staffMember.id.startsWith('staff-') && !staffMember.id.startsWith('user_') ? staffMember.id : null);
    let lookupDeniedByRules = false;
    let isNewDoc = false;
    let extraDuplicateDocIds: string[] = [];
    let matchingDocs: any[] = [];
    let usersSnap: any = null;

    try {
      usersSnap = await getDocs(collection(db, 'users_login'));
      const exactKey = normalizeArabic(cleanName);
      const staffUsernameLower = String(staffMember.username || staffMember.id || official?.id || '').trim().toLowerCase();
      const staffUsernameUnderscore = staffUsernameLower.replace(/\./g, '_');
      const staffUsernameDot = staffUsernameLower.replace(/_/g, '.');

      matchingDocs = usersSnap.docs.filter((d: any) => {
        const u = d.data();
        const docIdLower = d.id.toLowerCase();
        const uNameLower = String(u.username || '').trim().toLowerCase();
        const uOfficialLower = String(u.officialId || '').trim().toLowerCase();
        if (targetDocId && d.id === targetDocId) return true;
        if (staffUsernameLower && (
          docIdLower === staffUsernameLower ||
          docIdLower === staffUsernameUnderscore ||
          docIdLower === staffUsernameDot ||
          uNameLower === staffUsernameLower ||
          uNameLower === staffUsernameUnderscore ||
          uNameLower === staffUsernameDot ||
          uOfficialLower === staffUsernameLower ||
          uOfficialLower === staffUsernameUnderscore
        )) return true;
        if (!previousData) return normalizeArabic(cleanPersonName(u.name || u.displayName || '')) === exactKey;
        return isNameMatch(u.name || u.displayName, rawName);
      });

      if (matchingDocs.length > 0) {
        if (!targetDocId) targetDocId = matchingDocs[0].id;
        extraDuplicateDocIds = matchingDocs.map(d => d.id).filter(id => id !== targetDocId);
      } else if (!targetDocId) {
        targetDocId = official?.id || staffMember.id || `staff_${cleanName.replace(/\s+/g, '_')}`;
        isNewDoc = true;
      }
    } catch (lookupErr) {
      if (!isPermissionDenied(lookupErr)) throw lookupErr;
      lookupDeniedByRules = true;
    }

    if (!targetDocId) {
      targetDocId = official?.id || staffMember.id || `staff_${cleanName.replace(/\s+/g, '_') || Date.now()}`;
    }

    const existingDocWithPerms = matchingDocs.find(d => {
      const data = d.data();
      return data?.permissionsCustomized === true || (data?.permissions && typeof data.permissions === 'object' && Object.keys(data.permissions).length > 0);
    })?.data();

    const existingSuspendedDoc = matchingDocs.find(d => {
      const data = d.data();
      return data?.isActive === false || data?.accountSuspended === true;
    })?.data();

    const resolvedWebAccountActive = isOutOfCadre
      ? false
      : staffMember.fromUsersAdmin !== undefined
        ? (staffMember.isActive !== false)
        : staffMember.accountSuspended !== undefined
          ? !staffMember.accountSuspended
          : staffMember.webAccountActive !== undefined
            ? (staffMember.webAccountActive !== false)
            : existingSuspendedDoc
              ? false
              : (staffMember.isActive !== false);

    const preservedAdminStamp = staffMember.adminUpdatedAt || existingDocWithPerms?.adminUpdatedAt || existingSuspendedDoc?.adminUpdatedAt;

    const existingDocUsername = matchingDocs
      .map((d: any) => String(d?.username || '').trim())
      .find((u: string) => Boolean(u && !u.startsWith('staff_')));

    const userPayload: Record<string, any> = {
      // حماية اسم الدخول (username): ممنوع تغييره من جدول الملاك أو تحديثات الإكسل أبداً!
      // يُكتب فقط عند إنشاء حساب جديد لأول مرة أو عند الحفظ الصريح من صفحة الحسابات (/users).
      ...(isNewDoc || staffMember.fromUsersAdmin
        ? { username: existingDocUsername || staffMember.username || staffMember.id || official?.id || targetDocId }
        : existingDocUsername
          ? { username: existingDocUsername }
          : {}),
      officialId: official?.id || staffMember.id || targetDocId,
      name: rawName,
      jobTitle: (staffMember.jobTitle !== undefined && staffMember.jobTitle !== null && staffMember.jobTitle !== '') ? staffMember.jobTitle : (official?.jobTitle || ''),
      position: (staffMember.position !== undefined && staffMember.position !== null) ? staffMember.position : (official?.position || ''),
      education: (staffMember.education !== undefined && staffMember.education !== null && staffMember.education !== '') ? staffMember.education : (official?.education || ''),
      department: staffMember.department || officialDept,
      workplace: staffMember.workplace || officialDept,
      unit: (staffMember.unit !== undefined && staffMember.unit !== null) ? staffMember.unit : (official?.unit || ''),
      role: calculatedRole,
      employmentType: staffMember.employmentType || 'ملاك',
      isActive: resolvedWebAccountActive,
      accountSuspended: !resolvedWebAccountActive && !isOutOfCadre,
      employmentStatus: status || (isOutOfCadre ? 'منقول' : 'مستمر'),
      accountStatus: isTransferred ? 'حساب معطل' : (!resolvedWebAccountActive ? 'موقوف' : (staffMember.accountStatus || 'نشط')),
      statusReason: staffMember.statusReason || '',
      statusOrderNumber: staffMember.statusOrderNumber || '',
      statusDate: staffMember.statusDate || '',
      statusNotes: staffMember.statusNotes || '',
      fingerprintNumber: staffMember.fingerprintNumber || '',
      overtimeHours: staffMember.overtimeHours || '',
      vacationDays: staffMember.vacationDays || '',
      absenceDays: staffMember.absenceDays || '',
      grade: staffMember.grade || staffMember.jobGrade || '',
      stage: staffMember.stage || staffMember.jobStage || '',
      bonusDate: staffMember.bonusDate || staffMember.nextPromotionDate || '',
      neededCourses: staffMember.neededCourses || '',
      accountType: 'internal',
      isExternalEntity: false,
      isQualityRosterOverride: true,
      isCadreMember: true,
      addedViaRoster: true,
      ...(preservedAdminStamp ? { adminUpdatedAt: preservedAdminStamp, _localUpdated: preservedAdminStamp } : {}),
      updatedAt: serverTimestamp(),
      updatedBy: actor?.name || actor?.displayName || 'نظام التنسيق والمتابعة'
    };
    if (isNewDoc) {
      userPayload.createdAt = serverTimestamp();
    }

    // إيقاف وتعطيل الصلاحيات بالكامل عند النقل أو الخروج من الكادر
    if (isTransferred) {
      userPayload.permissions = {};
      userPayload.notifications = {};
      userPayload.role = 'disabled';
      userPayload.accountStatus = 'حساب معطل';
      userPayload.disabledAt = serverTimestamp();
    } else if (staffMember.permissions && typeof staffMember.permissions === 'object' && Object.keys(staffMember.permissions).length > 0) {
      userPayload.permissions = staffMember.permissions;
      userPayload.notifications = staffMember.notifications || existingDocWithPerms?.notifications || {};
      userPayload.permissionsCustomized = true;
      userPayload.preservePermissions = true;
    } else if (existingDocWithPerms?.permissions && Object.keys(existingDocWithPerms.permissions).length > 0) {
      // حماية الصلاحيات المخصصة والمسجلة للموظف في قاعدة البيانات وعدم تصفيرها للوضع الافتراضي
      userPayload.permissions = existingDocWithPerms.permissions;
      userPayload.notifications = existingDocWithPerms.notifications || staffMember.notifications || {};
      if (existingDocWithPerms.permissionsCustomized || existingDocWithPerms.preservePermissions) {
        userPayload.permissionsCustomized = true;
        userPayload.preservePermissions = true;
      }
    } else if (staffMember.preservePermissions || staffMember.permissionsCustomized) {
      if (staffMember.permissions && typeof staffMember.permissions === 'object') {
        userPayload.permissions = staffMember.permissions;
      }
      userPayload.notifications = staffMember.notifications || existingDocWithPerms?.notifications || {};
      userPayload.permissionsCustomized = true;
      userPayload.preservePermissions = true;
    } else if (isNewDoc) {
      userPayload.permissions = permissionsObj;
      userPayload.notifications = staffMember.notifications || {};
    }

    const serverPayload = { ...userPayload };
    delete serverPayload.updatedAt;
    delete serverPayload.createdAt;

    // 2.0 مزامنة فورية مع مركز ملاك وحدة الجودة (__quality_roster_hub__ + Storage + BroadcastChannel)
    // لضمان تحديث الكادر في وحدة البصمة والموقف الصباحي وكافة المتصفحات في نفس اللحظة
    if (!isTransferred && !isOutOfCadre) {
      const tombstoneCleanKey = normalizeArabic(cleanPersonName(rawName)).replace(/\s+/g, '_');
      if (tombstoneCleanKey) {
        deleteDoc(doc(db, 'deleted_staff_records', tombstoneCleanKey)).catch(() => {});
        deleteDoc(doc(db, 'deleted_staff_records', `staff_${tombstoneCleanKey}`)).catch(() => {});
      }
    }

    const effectiveHubId = targetDocId || official?.id || staffMember.id || `staff_${cleanName.replace(/\s+/g, '_')}`;
    const hubPromise = saveStaffOverrideToHubAndStorage(effectiveHubId, serverPayload).catch(() => {});

    if (staffMember.fromUsersAdmin) {
      // عند الحفظ من صفحة الحسابات والصلاحيات (/users) تم تحديث وثائق users_login بدقة مسبقاً؛
      // نكتفي هنا بمزامنة مركز ملاك الجودة والهيكلية دون الكتابة مجدداً فوق users_login
      await hubPromise;
    } else if (lookupDeniedByRules || !targetDocId) {
      targetDocId = await saveStaffViaServer({
        action: 'upsert',
        docId: effectiveHubId,
        lookupId: staffMember.id || official?.id || '',
        lookupName: rawName,
        payload: serverPayload,
        actor,
      }, actor).catch(() => effectiveHubId);
      await hubPromise;
    } else {
      const directWritePromise = (async () => {
        try {
          await setDoc(doc(db, 'users_login', targetDocId), userPayload, { merge: true });
          for (const dupId of extraDuplicateDocIds) {
            await setDoc(doc(db, 'users_login', dupId), userPayload, { merge: true }).catch(() => null);
          }
          // تحديث الخادم أيضاً في الخلفية لضمان التطابق
          saveStaffViaServer({
            action: 'upsert',
            docId: targetDocId,
            payload: serverPayload,
            actor,
          }, actor).catch(() => {});
        } catch (writeErr) {
          console.warn('Direct Firestore write failed, falling back to server sync:', writeErr);
          targetDocId = await saveStaffViaServer({
            action: 'upsert',
            docId: targetDocId,
            payload: serverPayload,
            actor,
          }, actor).catch(() => effectiveHubId);
        }
      })();
      await Promise.all([hubPromise, directWritePromise]);
    }

    // 3. SYNCHRONIZE TO ORG CHART & HOMEPAGE CARDS
    if (deptMapping) {
      try {
        // Read current Org Chart & Homepage Divisions in parallel
        const orgChartDocRef = doc(db, 'system_settings', 'org_chart');
        const mainPortalDocRef = doc(db, 'system_settings', 'main_portal_divisions');
        const [orgSnap, portalSnap] = await Promise.all([
          getDoc(orgChartDocRef),
          getDoc(mainPortalDocRef)
        ]);
        let orgChartData = orgSnap.exists() ? orgSnap.data() : null;
        const portalOverrides = portalSnap.exists() ? (portalSnap.data() as Record<string, any>) : {};

        let orgChartModified = false;
        let portalModified = false;

        // If this employee is or became Branch Manager
        if (isBranchManager && orgChartData && Array.isArray(orgChartData.branches)) {
          orgChartData.branches = orgChartData.branches.map((b: any) => {
            if (b.id === deptMapping.branchId || findDivisionMapping(b.name)?.key === deptMapping.key) {
              orgChartModified = true;
              return {
                ...b,
                head: formatTripleHeadName(politeName),
                manualHeadOverride: false
              };
            }
            return b;
          });

          // Update Homepage Card Subtitle
          portalOverrides[deptMapping.portalCardId] = {
            ...(portalOverrides[deptMapping.portalCardId] || {}),
            subtitle: `مسؤول الشعبة: ${politeName}`
          };
          portalModified = true;

          // Demote any old branch manager in users_login for this department
          try {
            const allDocs = usersSnap?.docs || (await getDocs(collection(db, 'users_login'))).docs;
            const demotePromises = allDocs.map(async (uDoc: any) => {
              if (uDoc.id === targetDocId) return;
              const u = uDoc.data();
              const uDept = findDivisionMapping(u.department || u.workplace);
              if (uDept?.key === deptMapping.key && u.role === 'branch_manager') {
                await updateDoc(doc(db, 'users_login', uDoc.id), {
                  role: 'employee',
                  position: (u.position || '').replace(/مسؤول\s+شعبة\s*[^\n,]*/g, '').trim(),
                  updatedAt: serverTimestamp()
                }).catch(() => {});
              }
            });
            await Promise.all(demotePromises);
          } catch (e) {
            console.warn('Demote previous manager error:', e);
          }
        }

        // If this employee is transferred / turned off, ensure they are removed from any supervisory head roles
        if (isTransferred && orgChartData && Array.isArray(orgChartData.branches)) {
          orgChartData.branches = orgChartData.branches.map((b: any) => {
            let bMod = false;
            let newHead = b.head;
            if (isNameMatch(b.head, rawName)) {
              orgChartModified = true;
              bMod = true;
              const bMap = findDivisionMapping(b.id) || findDivisionMapping(b.name);
              newHead = bMap ? bMap.defaultHead : 'مسؤول الشعبة';
            }
            let upUnits = b.units;
            if (Array.isArray(b.units)) {
              upUnits = b.units.map((u: any) => {
                if (isNameMatch(u.head, rawName)) {
                  orgChartModified = true;
                  bMod = true;
                  return { ...u, head: 'مسؤول الوحدة' };
                }
                return u;
              });
            }
            return bMod ? { ...b, head: newHead, manualHeadOverride: false, units: upUnits } : b;
          });

          Object.keys(portalOverrides).forEach(cId => {
            if (isNameMatch(portalOverrides[cId]?.subtitle, rawName)) {
              const cMap = findDivisionMapping(cId);
              portalOverrides[cId].subtitle = `مسؤول الشعبة: ${cMap ? cMap.defaultHead : 'مسؤول الشعبة'}`;
              portalModified = true;
            }
          });
        }

        // If this employee was a Branch Manager before, but was transferred away or demoted
        if (previousData && previousData.department && previousData.department !== staffMember.department) {
          const oldDeptMapping = findDivisionMapping(previousData.department);
          if (oldDeptMapping && orgChartData && Array.isArray(orgChartData.branches)) {
            orgChartData.branches = orgChartData.branches.map((b: any) => {
              if (b.id === oldDeptMapping.branchId && isNameMatch(b.head, rawName)) {
                orgChartModified = true;
                return {
                  ...b,
                  head: oldDeptMapping.defaultHead
                };
              }
              return b;
            });

            if (portalOverrides[oldDeptMapping.portalCardId] && isNameMatch(portalOverrides[oldDeptMapping.portalCardId].subtitle, rawName)) {
              portalOverrides[oldDeptMapping.portalCardId].subtitle = `مسؤول الشعبة: ${oldDeptMapping.defaultHead}`;
              portalModified = true;
            }
          }
        }

        // If this employee is or became Unit Manager
        if (isUnitManager && staffMember.unit && orgChartData && Array.isArray(orgChartData.branches)) {
          const cleanUnit = staffMember.unit.trim();
          orgChartData.branches = orgChartData.branches.map((b: any) => {
            if (b.id === deptMapping.branchId || findDivisionMapping(b.name)?.key === deptMapping.key) {
              const updatedUnits = (b.units || []).map((u: any) => {
                if (normalizeArabic(u.name) === normalizeArabic(cleanUnit) || u.name.includes(cleanUnit) || cleanUnit.includes(u.name)) {
                  orgChartModified = true;
                  return {
                    ...u,
                    head: politeName
                  };
                }
                return u;
              });
              return { ...b, units: updatedUnits };
            }
            return b;
          });
        }

        // Save updated OrgChart if changed
        if (orgChartModified && orgChartData) {
          try {
            await setDoc(orgChartDocRef, {
              ...orgChartData,
              updatedAt: serverTimestamp(),
              updatedBy: actor?.name || actor?.displayName || 'تزامن الملاك التلقائي'
            }, { merge: true });

            // Mirror to legacy
            try {
              await setDoc(doc(db, 'performance_org_chart', 'structure'), {
                data: orgChartData,
                updatedAt: new Date().toISOString(),
                updatedBy: actor?.name || 'تزامن الملاك التلقائي'
              }, { merge: true });
            } catch {}
          } catch (orgChartWriteErr) {
            console.warn('Direct orgChart write failed, trying /api/org-chart:', orgChartWriteErr);
            await fetch('/api/org-chart', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chartData: orgChartData }),
            }).catch(() => null);
          }
        }

        // Save updated Homepage Cards if changed
        if (portalModified) {
          try {
            await setDoc(mainPortalDocRef, portalOverrides, { merge: true });
          } catch (portalWriteErr) {
            console.warn('Direct portal write failed, trying /api/main-portal-divisions:', portalWriteErr);
            await fetch('/api/main-portal-divisions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ overrides: portalOverrides }),
            }).catch(() => null);
          }
        }
      } catch (orgErr) {
        console.warn('Non-fatal sync to org chart / homepage cards error:', orgErr);
      }
    }

    // 4. Activity Log
    try {
      await logActivity(
        actor || { name: 'النظام' },
        'تزامن بيانات الملاك',
        `تمت مزامنة بيانات المنتسب (${rawName}) - ${staffMember.jobTitle || ''} مع الهيكلية والواجهة والصلاحيات`,
        { 
          employeeName: rawName, 
          targetEmployeeName: rawName,
          employeeId: targetDocId,
          targetEmployeeId: targetDocId,
          department: officialDept, 
          role: calculatedRole,
          category: 'data_edit'
        }
      );
    } catch (logErr) {
      console.warn('Non-fatal activity log error:', logErr);
    }

    return { success: true, targetDocId };
  } catch (err: any) {
    console.error('syncStaffMemberChange error:', err);
    throw err;
  }
}

/**
 * 2. SYNCHRONIZE FROM ORG CHART TO SYSTEM:
 * Runs when branches, branch heads, or unit heads are modified in OrgChart
 */
export async function syncOrgChartChange(
  updatedOrgChart: any,
  actor?: any
) {
  try {
    if (!updatedOrgChart || !Array.isArray(updatedOrgChart.branches)) {
      return { success: false, error: 'بيانات الهيكلية غير صالحة' };
    }

    // 0. حفظ وتحديث الكاش المحلي فورياً وإشعار جميع أجزاء النظام قبل أي اتصال سحابي
    writeCachedOrgChart(updatedOrgChart);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opdc_org_chart_updated', { detail: updatedOrgChart }));
      window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { updatedOrgChart } }));
    }

    const orgChartDocRef = doc(db, 'system_settings', 'org_chart');

    // 1. قراءة الهيكلية السابقة لمقارنة التغييرات (تغيير اسم شعبة أو وحدة)
    const prevOrgSnap = await getDoc(orgChartDocRef).catch(() => null);
    const prevOrgChart = prevOrgSnap && prevOrgSnap.exists() ? (prevOrgSnap.data() as any) : null;

    const branchRenames: { oldName: string; newName: string; branchId: string }[] = [];
    const unitRenames: { oldName: string; newName: string; unitId: string; branchId: string }[] = [];

    if (prevOrgChart && Array.isArray(prevOrgChart.branches)) {
      for (const b of updatedOrgChart.branches) {
        const prevB = prevOrgChart.branches.find((pb: any) => pb.id === b.id);
        if (prevB) {
          if (prevB.name && b.name && prevB.name.trim() !== b.name.trim()) {
            branchRenames.push({
              oldName: prevB.name.trim(),
              newName: b.name.trim(),
              branchId: b.id
            });
          }
          if (Array.isArray(b.units) && Array.isArray(prevB.units)) {
            for (const u of b.units) {
              const prevU = prevB.units.find((pu: any) => pu.id === u.id);
              if (prevU && prevU.name && u.name && prevU.name.trim() !== u.name.trim()) {
                unitRenames.push({
                  oldName: prevU.name.trim(),
                  newName: u.name.trim(),
                  unitId: u.id,
                  branchId: b.id
                });
              }
            }
          }
        }
      }

      // فحص الوحدات الرأسية أيضاً
      const prevVUnits = Array.isArray(prevOrgChart.verticalUnits) ? prevOrgChart.verticalUnits : (prevOrgChart.verticalUnit ? [prevOrgChart.verticalUnit] : []);
      const newVUnits = Array.isArray(updatedOrgChart.verticalUnits) ? updatedOrgChart.verticalUnits : (updatedOrgChart.verticalUnit ? [updatedOrgChart.verticalUnit] : []);
      for (const nv of newVUnits) {
        const pv = prevVUnits.find((p: any) => p.id === nv.id);
        if (pv && pv.name && nv.name && pv.name.trim() !== nv.name.trim()) {
          branchRenames.push({
            oldName: pv.name.trim(),
            newName: nv.name.trim(),
            branchId: nv.id
          });
        }
      }
    }

    // 2. حفظ وثيقة الهيكلية المحدثة في Firestore
    try {
      await setDoc(orgChartDocRef, {
        ...updatedOrgChart,
        updatedAt: serverTimestamp(),
        updatedBy: actor?.name || actor?.displayName || 'تحديث الهيكلية'
      }, { merge: true });

      try {
        await setDoc(doc(db, 'performance_org_chart', 'structure'), {
          data: updatedOrgChart,
          updatedAt: new Date().toISOString(),
          updatedBy: actor?.name || 'تحديث الهيكلية'
        }, { merge: true });
      } catch {}
    } catch (setChartErr) {
      console.warn('Org chart direct Firestore write notice (quota or network):', setChartErr);
    }

    // 3. قراءة بطاقات الواجهة الرئيسية
    const mainPortalDocRef = doc(db, 'system_settings', 'main_portal_divisions');
    const portalSnap = await getDoc(mainPortalDocRef).catch(() => null);
    const portalOverrides = portalSnap && portalSnap.exists() ? (portalSnap.data() as Record<string, any>) : {};

    // 4. جلب حسابات المستخدمين الحالية من Firestore
    const usersSnap = await getDocs(collection(db, 'users_login')).catch(() => null);
    const firestoreUsers: any[] = usersSnap ? usersSnap.docs.map(d => ({ id: d.id, ...d.data() })) : [];

    // 5. تطبيق التعديل التلقائي لأسماء الشعب والوحدات على كافة المستخدمين في users_login
    if (branchRenames.length > 0 || unitRenames.length > 0) {
      for (const u of firestoreUsers) {
        let userUpdated = false;
        const updates: Record<string, any> = {};

        for (const br of branchRenames) {
          if (
            isSameDepartment(u.department, br.oldName) ||
            isSameDepartment(u.workplace, br.oldName) ||
            u.department === br.oldName ||
            u.workplace === br.oldName
          ) {
            updates.department = br.newName;
            updates.workplace = br.newName;
            userUpdated = true;
          }
          if (u.position && u.position.includes(br.oldName)) {
            updates.position = u.position.replace(new RegExp(br.oldName, 'g'), br.newName);
            userUpdated = true;
          }
        }

        for (const ur of unitRenames) {
          if (u.unit && (u.unit.trim() === ur.oldName || u.unit.includes(ur.oldName))) {
            updates.unit = ur.newName;
            userUpdated = true;
          }
          if (u.position && u.position.includes(ur.oldName)) {
            updates.position = u.position.replace(new RegExp(ur.oldName, 'g'), ur.newName);
            userUpdated = true;
          }
        }

        if (userUpdated) {
          updates.updatedAt = serverTimestamp();
          await updateDoc(doc(db, 'users_login', u.id), updates).catch(err => {
            console.warn(`Note: Failed updating user ${u.id} on org rename:`, err?.message);
          });
        }
      }

      // 6. تطبيق التعديل التلقائي لأسماء الشعب والوحدات على جدول الملاك في performance_staff_directory
      try {
        const staffDirSnap = await getDocs(collection(db, 'performance_staff_directory')).catch(() => null);
        if (staffDirSnap && !staffDirSnap.empty) {
          for (const sDoc of staffDirSnap.docs) {
            const sData = sDoc.data();
            let sUpdated = false;
            const sUpdates: Record<string, any> = {};

            for (const br of branchRenames) {
              if (isSameDepartment(sData.department, br.oldName) || sData.department === br.oldName) {
                sUpdates.department = br.newName;
                sUpdated = true;
              }
            }
            for (const ur of unitRenames) {
              if (sData.unit && (sData.unit.trim() === ur.oldName || sData.unit.includes(ur.oldName))) {
                sUpdates.unit = ur.newName;
                sUpdated = true;
              }
            }

            if (sUpdated) {
              sUpdates.updatedAt = serverTimestamp();
              await updateDoc(doc(db, 'performance_staff_directory', sDoc.id), sUpdates).catch(() => {});
              await updateDoc(doc(db, 'performance_staff', sDoc.id), sUpdates).catch(() => {});
            }
          }
        }
      } catch {}
    }

    // 7. مطابقة كل شعبة وتحديث بطاقة الواجهة وحسابات المسؤولين
    for (const b of updatedOrgChart.branches) {
      const mapping = findDivisionMapping(b.id) || findDivisionMapping(b.name);
      if (!mapping) continue;

      const cleanHead = cleanPersonName(b.head || '');
      const politeHead = formatPolitePersonName(b.head || '');
      const unitsCount = Array.isArray(b.units) ? b.units.length : 0;

      // احتساب الكادر المستمر والفعلي لهذه الشعبة بدقة متناهية
      const activeCadreInDept = firestoreUsers.filter(u => 
        isStaffActive(u) && (
          isSameDepartment(u.department || u.workplace || '', b.name) ||
          isSameDepartment(u.department || u.workplace || '', mapping.officialDeptName)
        )
      ).length;

      // تحديث بطاقة الواجهة بالاسم، المسؤول، وعدد الوحدات والكادر
      portalOverrides[mapping.portalCardId] = {
        ...(portalOverrides[mapping.portalCardId] || {}),
        name: b.name.trim(),
        subtitle: `مسؤول الشعبة: ${b.head || politeHead}`,
        unitCount: unitsCount,
        staffCount: activeCadreInDept
      };

      // ربط مسؤول الشعبة ومنحه صلاحيات الإشراف
      if (cleanHead && cleanHead !== 'مسؤول الشعبة') {
        const matchedUser = firestoreUsers.find((u: any) => isNameMatch(u.name || u.displayName, cleanHead));

        if (matchedUser) {
          const managerPerms = DEPT_DEFAULT_PERMISSIONS[mapping.officialDeptName] || [];
          const permsObj: Record<string, 'view' | 'edit'> = { ...(matchedUser.permissions || {}) };
          managerPerms.forEach(k => { permsObj[k] = 'edit'; });
          permsObj['staff_mail'] = 'edit';
          permsObj['staff_evaluations'] = 'edit';
          permsObj['staff_activity_log'] = 'view';

          await updateDoc(doc(db, 'users_login', matchedUser.id), {
            department: b.name.trim(),
            workplace: b.name.trim(),
            role: 'branch_manager',
            position: `مسؤول ${b.name.trim()}`,
            permissions: permsObj,
            updatedAt: serverTimestamp()
          }).catch(() => {});

          // تنزيل رتبة أي مسؤول سابق لنفس الشعبة
          firestoreUsers.forEach(async (u: any) => {
            if (u.id === matchedUser.id) return;
            const uMapping = findDivisionMapping(u.department || u.workplace);
            if (uMapping?.key === mapping.key && u.role === 'branch_manager') {
              await updateDoc(doc(db, 'users_login', u.id), {
                role: 'employee',
                position: (u.position || '').replace(/مسؤول\s+شعبة\s*[^\n,]*/g, '').trim(),
                updatedAt: serverTimestamp()
              }).catch(() => {});
            }
          });
        }
      }

      // ربط مسؤولي الوحدات التابعة للشعبة
      if (Array.isArray(b.units)) {
        for (const u of b.units) {
          const cleanUnitHead = cleanPersonName(u.head || '');
          if (cleanUnitHead && cleanUnitHead !== 'مسؤول الوحدة') {
            const matchedUnitUser = firestoreUsers.find((fu: any) => isNameMatch(fu.name || fu.displayName, cleanUnitHead));
            if (matchedUnitUser) {
              await updateDoc(doc(db, 'users_login', matchedUnitUser.id), {
                department: b.name.trim(),
                workplace: b.name.trim(),
                unit: u.name.trim(),
                role: 'unit_manager',
                position: `مسؤول ${u.name.trim()}`,
                updatedAt: serverTimestamp()
              }).catch(() => {});
            }
          }
        }
      }
    }

    // 8. مطابقة الوحدات الرأسية (الجودة والمكتب)
    const allVUnits = Array.isArray(updatedOrgChart.verticalUnits) ? updatedOrgChart.verticalUnits : (updatedOrgChart.verticalUnit ? [updatedOrgChart.verticalUnit] : []);
    for (const v of allVUnits) {
      const vMapping = findDivisionMapping(v.id) || findDivisionMapping(v.name);
      if (!vMapping) continue;

      const cleanVHead = cleanPersonName(v.head || '');
      if (cleanVHead) {
        portalOverrides[vMapping.portalCardId] = {
          ...(portalOverrides[vMapping.portalCardId] || {}),
          name: v.name.trim(),
          subtitle: v.id === 'indep_quality' ? `مسؤول الوحدة: ${v.head}` : v.head
        };

        const matchedVUser = firestoreUsers.find((fu: any) => isNameMatch(fu.name || fu.displayName, cleanVHead));
        if (matchedVUser) {
          await updateDoc(doc(db, 'users_login', matchedVUser.id), {
            department: v.name.trim(),
            workplace: v.name.trim(),
            role: v.id === 'indep_office' ? 'department_manager' : 'unit_manager',
            position: `مسؤول ${v.name.trim()}`,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
      }
    }

    // 9. حفظ بطاقات الواجهة المحدثة
    try {
      await setDoc(mainPortalDocRef, portalOverrides, { merge: true });
    } catch {}

    // 10. تحديث كاش الهيكلية المحلي وإشعار جميع النوافذ المفتوحة للتحديث اللحظي
    writeCachedOrgChart(updatedOrgChart);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opdc_org_chart_updated', { detail: updatedOrgChart }));
      window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { updatedOrgChart } }));
    }

    // 11. تسجيل النشاط
    try {
      await logActivity(
        actor || { name: 'النظام' },
        'تزامن الهيكلية التنظيمية الموحدة',
        `تم تحديث الهيكلية ومزامنتها بنجاح مع جدول الملاك (${firestoreUsers.length} منتسب) وواجهة الشعب والوحدات والصلاحيات`,
        { 
          type: 'org_chart_sync',
          branchRenamesCount: branchRenames.length,
          unitRenamesCount: unitRenames.length
        }
      );
    } catch {}

    return { success: true };
  } catch (err: any) {
    console.warn('syncOrgChartChange non-fatal fallback notice:', err?.message);
    writeCachedOrgChart(updatedOrgChart);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opdc_org_chart_updated', { detail: updatedOrgChart }));
      window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { updatedOrgChart } }));
    }
    return { success: true, savedLocally: true };
  }
}

/**
 * 3. SYNCHRONIZE FROM HOMEPAGE CARD TO SYSTEM:
 * Runs when programmer edits a division card on the main dashboard
 */
export async function syncHomepageCardChange(
  cardId: string,
  cardData: {
    name: string;
    subtitle: string;
    badge?: string;
    count?: string;
  },
  actor?: any
) {
  try {
    const mapping = findDivisionMapping(cardId);
    if (!mapping) return { success: false, error: 'تعذر تحديد التشكيل' };

    // 1. Save in main_portal_divisions
    const mainPortalDocRef = doc(db, 'system_settings', 'main_portal_divisions');
    const portalSnap = await getDoc(mainPortalDocRef);
    const portalOverrides = portalSnap.exists() ? (portalSnap.data() as Record<string, any>) : {};

    portalOverrides[cardId] = {
      ...(portalOverrides[cardId] || {}),
      name: cardData.name.trim(),
      subtitle: cardData.subtitle.trim(),
      badge: cardData.badge?.trim() || '',
      count: cardData.count?.trim() || ''
    };

    await setDoc(mainPortalDocRef, portalOverrides, { merge: true });

    // 2. Sync to Org Chart
    const orgChartDocRef = doc(db, 'system_settings', 'org_chart');
    const orgSnap = await getDoc(orgChartDocRef);
    const orgChartData = orgSnap.exists() ? orgSnap.data() : null;

    const rawHead = cardData.subtitle.replace(/^مسؤول\s+(الشعبة|الوحدة):\s*/, '').trim();
    const cleanHead = cleanPersonName(rawHead);
    const politeHead = formatPolitePersonName(rawHead);

    if (orgChartData && Array.isArray(orgChartData.branches)) {
      let chartChanged = false;
      orgChartData.branches = orgChartData.branches.map((b: any) => {
        if (b.id === mapping.branchId || findDivisionMapping(b.name)?.key === mapping.key) {
          chartChanged = true;
          return {
            ...b,
            name: cardData.name.trim(),
            head: politeHead || b.head
          };
        }
        return b;
      });

      if (chartChanged) {
        await setDoc(orgChartDocRef, {
          ...orgChartData,
          updatedAt: serverTimestamp(),
          updatedBy: actor?.name || actor?.displayName || 'تعديل بطاقة الواجهة'
        }, { merge: true });

        try {
          await setDoc(doc(db, 'performance_org_chart', 'structure'), {
            data: orgChartData,
            updatedAt: new Date().toISOString(),
            updatedBy: actor?.name || 'تعديل بطاقة الواجهة'
          }, { merge: true });
        } catch {}
      }
    }

    // 3. Sync to users_login (promote new manager, demote old)
    if (cleanHead) {
      const usersSnap = await getDocs(collection(db, 'users_login'));
      const foundUser = usersSnap.docs.find(d => isNameMatch(d.data().name || d.data().displayName, cleanHead));

      if (foundUser) {
        const managerPerms = DEPT_DEFAULT_PERMISSIONS[mapping.officialDeptName] || [];
        const permsObj: Record<string, 'view' | 'edit'> = { ...(foundUser.data().permissions || {}) };
        managerPerms.forEach(k => { permsObj[k] = 'edit'; });
        permsObj['staff_mail'] = 'edit';
        permsObj['staff_evaluations'] = 'edit';
        permsObj['staff_activity_log'] = 'view';

        await updateDoc(doc(db, 'users_login', foundUser.id), {
          department: mapping.officialDeptName,
          workplace: mapping.officialDeptName,
          role: 'branch_manager',
          position: `مسؤول ${cardData.name.trim()}`,
          permissions: permsObj,
          updatedAt: serverTimestamp()
        });

        // Demote other managers of this branch
        usersSnap.docs.forEach(async (d) => {
          if (d.id === foundUser.id) return;
          const u = d.data();
          if (findDivisionMapping(u.department || u.workplace)?.key === mapping.key && u.role === 'branch_manager') {
            await updateDoc(doc(db, 'users_login', d.id), {
              role: 'employee',
              position: (u.position || '').replace(/مسؤول\s+شعبة\s*[^\n,]*/g, '').trim(),
              updatedAt: serverTimestamp()
            });
          }
        });
      }
    }

    // 4. Activity Log
    await logActivity(
      actor || { name: 'المبرمج' },
      'تعديل بطاقة واجهة وتزامن الهيكلية والملاك',
      `تم تعديل بطاقة (${cardData.name}) ومسؤولها (${cleanHead}) ومزامنتها لحظياً مع الهيكلية والملاك`,
      { cardId, name: cardData.name, head: cleanHead }
    );

    return { success: true };
  } catch (err: any) {
    console.error('syncHomepageCardChange error:', err);
    throw err;
  }
}

/**
 * 4. MASTER FULL RECONCILIATION:
 * Reconciles STAFF_DATA, users_login, org_chart, and main_portal_divisions in one shot
 */
export async function runFullSystemSync(actor?: any): Promise<{
  success: boolean;
  syncedCount: number;
  createdAccounts: number;
  updatedRoster: number;
  syncedBranches: number;
  details: string[];
  error?: string;
}> {
  try {
    const details: string[] = [];
    let createdAccounts = 0;
    let updatedRoster = 0;
    let syncedBranches = 0;

    // A. Read current state
    const usersSnap = await getDocs(collection(db, 'users_login'));
    const firestoreUsers: any[] = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    const orgChartDocRef = doc(db, 'system_settings', 'org_chart');
    const orgSnap = await getDoc(orgChartDocRef);
    let orgChartData = orgSnap.exists() ? orgSnap.data() : null;

    const mainPortalDocRef = doc(db, 'system_settings', 'main_portal_divisions');
    const portalSnap = await getDoc(mainPortalDocRef);
    const portalOverrides = portalSnap.exists() ? (portalSnap.data() as Record<string, any>) : {};

    // B. Reconcile Canonical Quality Staff Roster with users_login
    const canonicalRoster = buildQualityStaffRoster(firestoreUsers);
    for (const official of canonicalRoster) {
      const existingUser = firestoreUsers.find((u: any) => {
        if (u.username === official.id || u.id === official.id || u.officialId === official.id) return true;
        if (u.username && String(u.username).toLowerCase().replace(/\./g, '_') === official.id.toLowerCase()) return true;
        return isNameMatch(u.name || u.displayName, official.name);
      });

      // إذا كان الحساب خارجياً، نتجاوز مزامنته مع كوادر القسم منعاً لتغيير جهته أو صلاحياته
      if (existingUser && (existingUser.accountType === 'external' || existingUser.isExternalEntity === true || Boolean(existingUser.externalEntity))) {
        continue;
      }

      const deptMapping = findDivisionMapping(official.department);
      const officialDept = deptMapping ? deptMapping.officialDeptName : official.department;
      const permsObj = getDefaultPermissionsForStaff(official);

      if (existingUser) {
        const sanitized = sanitizeUserRoleAndPermissions(existingUser, official);
        const keepSuspended = existingUser.isActive === false || existingUser.accountSuspended === true || (official as any).webAccountActive === false;
        await setDoc(doc(db, 'users_login', existingUser.id), {
          name: official.name,
          username: existingUser.username || official.id,
          officialId: official.officialId || official.id,
          jobTitle: official.jobTitle || existingUser.jobTitle,
          position: official.position !== undefined ? official.position : (existingUser.position || ''),
          education: official.education || existingUser.education,
          department: official.department || existingUser.department || officialDept,
          workplace: official.department || existingUser.workplace || officialDept,
          unit: official.unit !== undefined ? official.unit : (existingUser.unit || ''),
          employmentType: official.employmentType || existingUser.employmentType || 'ملاك',
          isActive: keepSuspended ? false : (official.isActive !== false),
          accountSuspended: keepSuspended,
          ...(existingUser.adminUpdatedAt ? { adminUpdatedAt: existingUser.adminUpdatedAt } : {}),
          employmentStatus: official.employmentStatus || 'مستمر',
          statusReason: official.statusReason || existingUser.statusReason || '',
          statusOrderNumber: official.statusOrderNumber || existingUser.statusOrderNumber || '',
          statusDate: official.statusDate || existingUser.statusDate || '',
          statusNotes: official.statusNotes || existingUser.statusNotes || '',
          fingerprintNumber: official.fingerprintNumber || existingUser.fingerprintNumber || '',
          role: sanitized.role,
          permissions: sanitized.permissions,
          notifications: sanitized.notifications,
          permissionsCustomized: Boolean(existingUser.permissionsCustomized || sanitized.permissionsCustomized),
          preservePermissions: Boolean(existingUser.preservePermissions || sanitized.preservePermissions),
          updatedAt: serverTimestamp()
        }, { merge: true });
        updatedRoster++;
      } else {
        // Create user with deterministic ID
        const newDocId = official.firestoreDocId || official.id || `staff_${cleanPersonName(official.name).replace(/\s+/g, '_')}`;
        await setDoc(doc(db, 'users_login', newDocId), {
          name: official.name,
          username: official.id || newDocId,
          officialId: official.officialId || official.id || newDocId,
          jobTitle: official.jobTitle || '',
          position: official.position || '',
          education: official.education || '',
          department: official.department || officialDept,
          workplace: official.department || officialDept,
          unit: official.unit || '',
          role: isProgrammerRole(official) ? 'admin' : (official.role || 'employee'),
          employmentType: official.employmentType || 'ملاك',
          isActive: official.isActive !== false,
          employmentStatus: official.employmentStatus || 'مستمر',
          fingerprintNumber: official.fingerprintNumber || '',
          permissions: permsObj,
          accountType: 'internal',
          isExternalEntity: false,
          createdAt: serverTimestamp()
        });
        createdAccounts++;
      }
    }

    // C. Reconcile Org Chart Branches with Homepage Cards & Division Managers from Roster
    const baseOrg = (orgChartData && Array.isArray(orgChartData.branches) && orgChartData.branches.length > 0)
      ? orgChartData
      : OFFICIAL_CHART_DATA;
    const enrichedOrg = enrichOrgChartFromRoster(baseOrg, firestoreUsers);

    for (const b of enrichedOrg.branches) {
      const mapping = findDivisionMapping(b.id) || findDivisionMapping(b.name);
      if (!mapping) continue;

      const rosterManager = getDivisionManagerFromRoster(mapping.key, firestoreUsers);
      // Ensure card matches branch and takes manager strictly from staffing roster
      portalOverrides[mapping.portalCardId] = {
        ...(portalOverrides[mapping.portalCardId] || {}),
        name: b.name.trim(),
        subtitle: rosterManager.subtitle
      };
      syncedBranches++;
    }

    // Vertical units
    if (Array.isArray(enrichedOrg.verticalUnits)) {
      for (const v of enrichedOrg.verticalUnits) {
        const vMapping = findDivisionMapping(v.id) || findDivisionMapping(v.name);
        if (vMapping) {
          const vManager = getDivisionManagerFromRoster(vMapping.key, firestoreUsers);
          portalOverrides[vMapping.portalCardId] = {
            ...(portalOverrides[vMapping.portalCardId] || {}),
            name: v.name.trim(),
            subtitle: vManager.subtitle
          };
        }
      }
    }

    await setDoc(orgChartDocRef, { ...enrichedOrg, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    writeCachedOrgChart(enrichedOrg as any);
    await setDoc(mainPortalDocRef, portalOverrides, { merge: true }).catch(() => {});

    await logActivity(
      actor || { name: 'مدير النظام' },
      'مزامنة شاملة للنظام',
      `تمت المزامنة الشاملة: ${createdAccounts} حساب منشأ، ${updatedRoster} سجل ملاك محدث، ${syncedBranches} تشكيلات هيكلية وبطاقات واجهة متزامنة`,
      { createdAccounts, updatedRoster, syncedBranches }
    );

    return {
      success: true,
      syncedCount: updatedRoster + createdAccounts,
      createdAccounts,
      updatedRoster,
      syncedBranches,
      details
    };
  } catch (err: any) {
    console.error('runFullSystemSync error:', err);
    throw err;
  }
}
