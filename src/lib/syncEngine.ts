import { db, auth } from '@/lib/firebase';
import { 
  collection, doc, getDoc, getDocs, setDoc, updateDoc, 
  serverTimestamp, query, where 
} from 'firebase/firestore';
import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { logActivity } from '@/lib/activityLog';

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
}): Promise<string> {
  const current = auth.currentUser;
  if (!current) throw new Error('انتهت جلسة الدخول، يرجى تسجيل الدخول مرة ثانية.');
  const token = await current.getIdToken();
  const res = await fetch('/api/staff/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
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
    defaultHead: 'السيدة بشرى طاهر عبدالله'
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
  "مكتب مدير القسم": ['director_follow_up', 'director_incoming_mail', 'director_outgoing_mail', 'director_instructions', 'director_forms', 'director_stationery'],
  "الإدارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'fp_attendance', 'fp_missions', 'fp_leaves', 'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves', 'fp_staff_table'],
  "شعبة الادارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'fp_attendance', 'fp_missions', 'fp_leaves', 'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves', 'fp_staff_table'],
  "وحدة الجودة وتقييم الأداء المؤسسي": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "وحدة تقييم الأداء": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "شعبة المتابعة اللوجستية": ['archive', 'committees', 'generators', 'minister', 'deputy', 'logistics_incoming_mail', 'logistics_outgoing_mail', 'logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery', 'electronic_systems', 'correspondence'],
  "شعبة متابعة المنطقة الجنوبية وفرع واسط": ['southern_follow_up', 'southern_positions', 'southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'southern_incoming_mail', 'southern_outgoing_mail', 'southern_instructions_circulars', 'southern_forms', 'southern_stationery', 'u_depots_south', 'u_tech_south'],
  "شعبة متابعة فروع الفرات الأوسط": ['middle_euphrates_follow_up', 'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations', 'middle_euphrates_incoming_mail', 'middle_euphrates_outgoing_mail', 'middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery', 'u_depots_middle', 'u_tech_middle'],
  "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد": ['central_follow_up', 'central_positions', 'admin_inquiries', 'central_admin', 'central_products', 'central_factories', 'central_stations', 'central_incoming_mail', 'central_outgoing_mail', 'central_instructions_circulars', 'central_forms', 'central_stationery', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'],
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى": ['western_follow_up', 'western_positions', 'western_admin', 'western_products', 'western_factories', 'western_stations', 'western_incoming_mail', 'western_outgoing_mail', 'western_instructions_circulars', 'western_forms', 'western_stationery', 'u_returns_private', 'u_tech_western'],
  "شعبة متابعة الحوضيات": ['tankers_follow_up', 'tankers_chat', 'tankers_corrections', 'tankers_incoming_mail', 'tankers_outgoing_mail', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_ban', 'u_tankers_restrictions'],
  "شعبة متابعة النقل الأهلي": ['private_transport', 'private_transport_drivers', 'private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_ban_lift', 'private_transport_tanker_reports', 'private_transport_admin_communications', 'private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery', 'u_loading_sites', 'u_admin', 'u_stats'],
};

export const CANONICAL_STAFF_NAME_ALIASES: Record<string, string> = {
  'علياء خليل علي': 'علياء جليل علي',
  'نزار صبار عاتي': 'نزار صبار غالي',
  'محمد قاسم مطر': 'محمد قاسم جبر',
};

// ── Helpers ──
export const cleanPersonName = (n: string): string => {
  if (!n) return '';
  let cleaned = n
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
  if (!s) return '';
  let normalized = s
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

export const formatPolitePersonName = (rawName: string): string => {
  const cleaned = cleanPersonName(rawName);
  if (!cleaned) return '';
  // Check female common names
  const femaleNames = ['زينب', 'خنساء', 'سليمة', 'مروة', 'علياء', 'بان', 'وركاء', 'رشا', 'انتصار', 'ميس', 'حنان', 'بشرى', 'عهود', 'زهراء', 'فاطمة', 'نور', 'مريم', 'هدى'];
  const firstWord = cleaned.split(' ')[0] || '';
  const isFemale = femaleNames.includes(firstWord);
  const prefix = isFemale ? 'السيدة' : 'السيد';
  return `${prefix} ${cleaned}`;
};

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
    [key: string]: any;
  },
  previousData?: any,
  actor?: any
) {
  try {
    const rawName = (staffMember.name || staffMember.fullName || '').trim();
    const cleanName = cleanPersonName(rawName);
    const politeName = formatPolitePersonName(rawName);
    const deptMapping = findDivisionMapping(staffMember.department);
    const officialDept = deptMapping?.officialDeptName || staffMember.department;
    const status = staffMember.employmentStatus;
    // المنتسب المنسب يبقى ضمن كادر القسم الفعلي، فقط المتقاعد والمنقول والمنفصل/المستقيل يخرج
    const isOutOfCadre = staffMember.isActive === false || 
      status === 'متقاعد' || status === 'منقول' || status === 'منفصل' || status === 'مستقيل' || status === 'إنهاء خدمة' || status === 'مفصول';
    const isTransferred = isOutOfCadre;

    // Check if employee is designated as branch manager
    const pos = staffMember.position || '';
    const isBranchManager = !isTransferred && (
      staffMember.role === 'branch_manager' || 
      pos.includes('مسؤول شعبة') || 
      pos.includes('مسؤول الشعبة') ||
      (deptMapping && pos.includes(deptMapping.officialDeptName) && pos.includes('مسؤول')) ||
      (pos.startsWith('مسؤول') && !pos.includes('وحدة') && !pos.includes('قسم'))
    );

    const isUnitManager = !isTransferred && (
      staffMember.role === 'unit_manager' || 
      (pos.includes('مسؤول وحدة') && !isBranchManager)
    );

    const calculatedRole = isTransferred
      ? 'disabled'
      : isBranchManager 
        ? 'branch_manager' 
        : isUnitManager 
          ? 'unit_manager' 
          : staffMember.role || 'employee';

    // 1. Resolve and update permissions
    const defaultPermKeys = DEPT_DEFAULT_PERMISSIONS[officialDept] || DEPT_DEFAULT_PERMISSIONS[staffMember.department] || [];
    const permissionsObj: Record<string, 'view' | 'edit'> = {};
    if (!isTransferred) {
      defaultPermKeys.forEach(k => {
        // Branch manager gets edit on their tools, regular staff gets view/edit appropriately
        permissionsObj[k] = isBranchManager ? 'edit' : 'view';
      });

      // Special permissions based on role
      if (isBranchManager) {
        permissionsObj['staff_mail'] = 'edit';
        permissionsObj['staff_evaluations'] = 'edit';
        permissionsObj['staff_activity_log'] = 'view';
      }
    }

    // 2. Save / Update in Firestore `users_login`
    let targetDocId = staffMember.firestoreDocId || (staffMember.id && !staffMember.id.startsWith('staff-') && !staffMember.id.startsWith('user_') ? staffMember.id : null);
    let lookupDeniedByRules = false;
    let isNewDoc = false;
    if (!targetDocId) {
      // Find matching user in users_login
      try {
        const usersSnap = await getDocs(collection(db, 'users_login'));
        const exactKey = normalizeArabic(cleanName);
        const found = usersSnap.docs.find(d => {
          const u = d.data();
          if (staffMember.id && (u.username === staffMember.id || d.id === staffMember.id || u.officialId === staffMember.id)) return true;
          if (staffMember.officialId && (u.officialId === staffMember.officialId || u.username === staffMember.officialId || d.id === staffMember.officialId)) return true;
          // عند الإضافة الجديدة نطابق الاسم تماماً فقط حتى لا يُستبدل سجل شخص آخر يشابهه بالاسم
          if (!previousData) return normalizeArabic(cleanPersonName(u.name || u.displayName || '')) === exactKey;
          return isNameMatch(u.name || u.displayName, rawName);
        });
        if (found) {
          targetDocId = found.id;
        } else {
          // Fallback to official id or sanitized name
          targetDocId = staffMember.id || `staff_${cleanName.replace(/\s+/g, '_')}`;
          isNewDoc = true;
        }
      } catch (lookupErr) {
        if (!isPermissionDenied(lookupErr)) throw lookupErr;
        // سيتولى الخادم تحديد السجل
        lookupDeniedByRules = true;
      }
    }

    const userPayload: Record<string, any> = {
      username: staffMember.id || staffMember.username || targetDocId,
      officialId: staffMember.id || '',
      name: rawName,
      jobTitle: staffMember.jobTitle || '',
      position: staffMember.position || '',
      education: staffMember.education || '',
      department: officialDept,
      workplace: officialDept,
      unit: staffMember.unit || '',
      role: calculatedRole,
      employmentType: staffMember.employmentType || 'ملاك',
      isActive: !isOutOfCadre,
      employmentStatus: status || (isOutOfCadre ? 'منقول' : 'مستمر'),
      accountStatus: isTransferred ? 'حساب معطل' : (staffMember.accountStatus || 'نشط'),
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
      updatedAt: serverTimestamp(),
      updatedBy: actor?.name || actor?.displayName || 'نظام التنسيق والمتابعة'
    };
    if (isNewDoc) {
      userPayload.createdAt = serverTimestamp();
    }

    // إيقاف وتعطيل الصلاحيات بالكامل عند النقل أو الخروج من الكادر
    if (isTransferred) {
      userPayload.permissions = {};
      userPayload.role = 'disabled';
      userPayload.accountStatus = 'حساب معطل';
      userPayload.disabledAt = serverTimestamp();
    } else if (!previousData || previousData.department !== staffMember.department || previousData.role !== calculatedRole) {
      userPayload.permissions = permissionsObj;
    }

    const serverPayload = { ...userPayload };
    delete serverPayload.updatedAt;
    delete serverPayload.createdAt;

    if (lookupDeniedByRules || !targetDocId) {
      targetDocId = await saveStaffViaServer({
        action: 'upsert',
        docId: null,
        lookupId: staffMember.id || '',
        lookupName: rawName,
        payload: serverPayload,
      });
    } else {
      try {
        await setDoc(doc(db, 'users_login', targetDocId), userPayload, { merge: true });
      } catch (writeErr) {
        console.warn('Direct Firestore write failed, falling back to server sync:', writeErr);
        // قواعد Firestore رفضت الكتابة المباشرة أو حدث خطأ → الحفظ عبر الخادم بعد التحقق من الصلاحية
        targetDocId = await saveStaffViaServer({
          action: 'upsert',
          docId: targetDocId,
          payload: serverPayload,
        });
      }
    }

    // 3. SYNCHRONIZE TO ORG CHART & HOMEPAGE CARDS
    if (deptMapping) {
      try {
        // Read current Org Chart
        const orgChartDocRef = doc(db, 'system_settings', 'org_chart');
        const orgSnap = await getDoc(orgChartDocRef);
        let orgChartData = orgSnap.exists() ? orgSnap.data() : null;

        // Read current Homepage Divisions overrides
        const mainPortalDocRef = doc(db, 'system_settings', 'main_portal_divisions');
        const portalSnap = await getDoc(mainPortalDocRef);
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
                head: politeName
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
            const allUsersSnap = await getDocs(collection(db, 'users_login'));
            allUsersSnap.docs.forEach(async (uDoc) => {
              if (uDoc.id === targetDocId) return;
              const u = uDoc.data();
              const uDept = findDivisionMapping(u.department || u.workplace);
              if (uDept?.key === deptMapping.key && u.role === 'branch_manager') {
                await updateDoc(doc(db, 'users_login', uDoc.id), {
                  role: 'employee',
                  position: (u.position || '').replace(/مسؤول\s+شعبة\s*[^\n,]*/g, '').trim(),
                  updatedAt: serverTimestamp()
                });
              }
            });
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
            return bMod ? { ...b, head: newHead, units: upUnits } : b;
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

    // 1. Save Org Chart doc
    const orgChartDocRef = doc(db, 'system_settings', 'org_chart');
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

    // 2. Read Homepage Divisions Overrides
    const mainPortalDocRef = doc(db, 'system_settings', 'main_portal_divisions');
    const portalSnap = await getDoc(mainPortalDocRef);
    const portalOverrides = portalSnap.exists() ? (portalSnap.data() as Record<string, any>) : {};

    // 3. Fetch all current Firestore users
    const usersSnap = await getDocs(collection(db, 'users_login'));
    const firestoreUsers: any[] = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    // 4. Reconcile each branch
    for (const b of updatedOrgChart.branches) {
      const mapping = findDivisionMapping(b.id) || findDivisionMapping(b.name);
      if (!mapping) continue;

      const cleanHead = cleanPersonName(b.head || '');
      const politeHead = formatPolitePersonName(b.head || '');

      // Update Homepage card
      portalOverrides[mapping.portalCardId] = {
        ...(portalOverrides[mapping.portalCardId] || {}),
        name: b.name.trim(),
        subtitle: `مسؤول الشعبة: ${b.head || politeHead}`
      };

      // Find user in users_login or official roster
      if (cleanHead && cleanHead !== 'مسؤول الشعبة') {
        const matchedUser = firestoreUsers.find((u: any) => isNameMatch(u.name || u.displayName, cleanHead));

        if (matchedUser) {
          // Grant manager position and role
          const managerPerms = DEPT_DEFAULT_PERMISSIONS[mapping.officialDeptName] || [];
          const permsObj: Record<string, 'view' | 'edit'> = { ...(matchedUser.permissions || {}) };
          managerPerms.forEach(k => { permsObj[k] = 'edit'; });
          permsObj['staff_mail'] = 'edit';
          permsObj['staff_evaluations'] = 'edit';
          permsObj['staff_activity_log'] = 'view';

          await updateDoc(doc(db, 'users_login', matchedUser.id), {
            department: mapping.officialDeptName,
            workplace: mapping.officialDeptName,
            role: 'branch_manager',
            position: `مسؤول ${b.name.trim()}`,
            permissions: permsObj,
            updatedAt: serverTimestamp()
          });

          // Demote any other previous manager of this department
          firestoreUsers.forEach(async (u: any) => {
            if (u.id === matchedUser.id) return;
            const uMapping = findDivisionMapping(u.department || u.workplace);
            if (uMapping?.key === mapping.key && u.role === 'branch_manager') {
              await updateDoc(doc(db, 'users_login', u.id), {
                role: 'employee',
                position: (u.position || '').replace(/مسؤول\s+شعبة\s*[^\n,]*/g, '').trim(),
                updatedAt: serverTimestamp()
              });
            }
          });
        }
      }

      // Reconcile units under this branch
      if (Array.isArray(b.units)) {
        for (const u of b.units) {
          const cleanUnitHead = cleanPersonName(u.head || '');
          if (cleanUnitHead && cleanUnitHead !== 'مسؤول الوحدة') {
            const matchedUnitUser = firestoreUsers.find((fu: any) => isNameMatch(fu.name || fu.displayName, cleanUnitHead));
            if (matchedUnitUser) {
              await updateDoc(doc(db, 'users_login', matchedUnitUser.id), {
                department: mapping.officialDeptName,
                workplace: mapping.officialDeptName,
                unit: u.name.trim(),
                role: 'unit_manager',
                position: `مسؤول ${u.name.trim()}`,
                updatedAt: serverTimestamp()
              });
            }
          }
        }
      }
    }

    // 5. Reconcile vertical units (Quality & Office)
    if (Array.isArray(updatedOrgChart.verticalUnits)) {
      for (const v of updatedOrgChart.verticalUnits) {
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
              department: vMapping.officialDeptName,
              workplace: vMapping.officialDeptName,
              role: v.id === 'indep_office' ? 'department_manager' : 'unit_manager',
              position: `مسؤول ${v.name.trim()}`,
              updatedAt: serverTimestamp()
            });
          }
        }
      }
    }

    // 6. Save updated Homepage cards
    await setDoc(mainPortalDocRef, portalOverrides, { merge: true });

    // 7. Activity Log
    await logActivity(
      actor || { name: 'النظام' },
      'تزامن الهيكلية التنظيمية',
      'تم تحديث الهيكلية ومزامنتها بنجاح مع كادر الملاك وواجهة النظام والصلاحيات',
      { type: 'org_chart_sync' }
    );

    return { success: true };
  } catch (err: any) {
    console.error('syncOrgChartChange error:', err);
    throw err;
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

    // B. Reconcile STAFF_DATA with users_login
    for (const official of STAFF_DATA) {
      const existingUser = firestoreUsers.find((u: any) => {
        if (u.username === official.id || u.id === official.id) return true;
        return isNameMatch(u.name || u.displayName, official.name);
      });

      const deptMapping = findDivisionMapping(official.department);
      const officialDept = deptMapping ? deptMapping.officialDeptName : official.department;
      const defaultPerms = DEPT_DEFAULT_PERMISSIONS[officialDept] || [];
      const permsObj: Record<string, 'view' | 'edit'> = {};
      defaultPerms.forEach(k => { permsObj[k] = official.role === 'branch_manager' ? 'edit' : 'view'; });

      if (existingUser) {
        // Update user
        await setDoc(doc(db, 'users_login', existingUser.id), {
          name: official.name,
          username: existingUser.username || official.id,
          jobTitle: existingUser.jobTitle || official.jobTitle,
          position: existingUser.position || official.position || '',
          education: existingUser.education || official.education,
          department: existingUser.department || officialDept,
          unit: existingUser.unit || official.unit || '',
          employmentType: existingUser.employmentType || 'ملاك',
          isActive: existingUser.isActive !== false,
          employmentStatus: existingUser.employmentStatus || (existingUser.isActive === false ? 'منقول' : 'مستمر'),
          statusReason: existingUser.statusReason || '',
          statusOrderNumber: existingUser.statusOrderNumber || '',
          statusDate: existingUser.statusDate || '',
          statusNotes: existingUser.statusNotes || '',
          role: existingUser.role || official.role || 'employee',
          updatedAt: serverTimestamp()
        }, { merge: true });
        updatedRoster++;
      } else {
        // Create user with deterministic ID
        await setDoc(doc(db, 'users_login', official.id), {
          name: official.name,
          username: official.id,
          jobTitle: official.jobTitle,
          position: official.position || '',
          education: official.education,
          department: officialDept,
          workplace: officialDept,
          unit: official.unit || '',
          role: official.role || 'employee',
          employmentType: 'ملاك',
          isActive: true,
          permissions: permsObj,
          accountType: 'internal',
          isExternalEntity: false,
          createdAt: serverTimestamp()
        });
        createdAccounts++;
      }
    }

    // C. Reconcile Org Chart Branches with Homepage Cards & Division Managers
    if (orgChartData && Array.isArray(orgChartData.branches)) {
      for (const b of orgChartData.branches) {
        const mapping = findDivisionMapping(b.id) || findDivisionMapping(b.name);
        if (!mapping) continue;

        // Ensure card matches branch
        portalOverrides[mapping.portalCardId] = {
          ...(portalOverrides[mapping.portalCardId] || {}),
          name: b.name.trim(),
          subtitle: `مسؤول الشعبة: ${b.head || mapping.defaultHead}`
        };
        syncedBranches++;
      }

      // Vertical units
      if (Array.isArray(orgChartData.verticalUnits)) {
        for (const v of orgChartData.verticalUnits) {
          const vMapping = findDivisionMapping(v.id) || findDivisionMapping(v.name);
          if (vMapping) {
            portalOverrides[vMapping.portalCardId] = {
              ...(portalOverrides[vMapping.portalCardId] || {}),
              name: v.name.trim(),
              subtitle: v.id === 'indep_quality' ? `مسؤول الوحدة: ${v.head}` : v.head
            };
          }
        }
      }

      await setDoc(mainPortalDocRef, portalOverrides, { merge: true });
    }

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
