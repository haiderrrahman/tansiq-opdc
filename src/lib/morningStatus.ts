import { baghdadDateString, nowMs } from './serverClock';
import { isWriteLevel, hasExplicitActions, canDo } from '@/lib/permissionActions';
import { db, auth, storage } from '@/lib/firebase';
import { 
  collection, doc, setDoc, getDoc, getDocs, query, where, 
  onSnapshot, serverTimestamp, Timestamp, addDoc,
  getDocFromServer,
} from 'firebase/firestore';
import { ref as storageRef, uploadString, getDownloadURL } from 'firebase/storage';
import { emitMorningStatusBroadcast } from '@/lib/divisionBroadcasts';
import { OFFICIAL_DEPARTMENTS, normalizeDepartmentName, getOfficialDivisionHead } from './departments';
import { STAFF_DATA, StaffMember } from './staffData';
import { cleanPersonName, normalizeArabic, isNameMatch } from '@/lib/syncEngine';
import { logActivity } from '@/lib/activityLog';
import { 
  buildQualityStaffRoster, 
  getActiveStaffByDivisionMap, 
  readStaffCache as readQualityStaffCache 
} from '@/lib/qualityRoster';

export type MorningAttendanceStatus =
  | 'حضور'
  | 'إجازة'
  | 'مرضية'
  | 'زمنية'
  | 'استراحة'
  | 'أمومة'
  | 'إجازة 5 سنوات'
  | 'عجز طبي'
  | 'غياب'
  | 'إيفاد'
  | 'واجب عمل'
  | 'منسب خارج القسم';

export interface MorningStaffRecord {
  employeeId: string;
  employeeName: string;
  jobTitle?: string;
  position?: string;
  education?: string;
  unit?: string;
  employmentType?: string;
  employmentStatus?: string;
  fingerprintNumber?: string;
  grade?: string;
  stage?: string;
  overtimeHours?: string;
  vacationDays?: string;
  absenceDays?: string;
  statusOrderNumber?: string;
  statusDate?: string;
  statusNotes?: string;
  status: MorningAttendanceStatus;
  notes?: string;
  directorApproved?: boolean;
  directorApprovedAt?: string;
  directorApprovedBy?: string;
  directorNotes?: string;
  statusLabel?: string;
}

export interface DivisionMorningStatus {
  id: string; // `${date}_${departmentId}`
  date: string; // "YYYY-MM-DD"
  departmentId: string;
  departmentName: string;
  totalStaff: number;
  presentCount: number;
  leaveCount: number;
  sickLeaveCount: number;
  timeOffCount: number;
  restCount?: number;
  maternityCount?: number;
  fiveYearLeaveCount?: number;
  medicalDisabilityCount?: number;
  absenceCount: number;
  missionsCount: number;
  records: MorningStaffRecord[];
  generalNotes?: string;
  submittedBy: string;
  submittedByUid?: string;
  dataEntryBy?: string;
  dataEntryByUid?: string;
  submittedAt?: any;
  updatedAt?: any;
  lastModifiedBy?: string;
  lastModifiedByUid?: string;
  lastModifiedAt?: any;
  isSubmitted?: boolean;
  isModified?: boolean;
  modificationCount?: number;
}

export interface MorningDivisionDef {
  id: string;
  name: string;
  shortName: string;
  path: string;
  aliases: string[];
  subUnits: string[];
}

export const MORNING_STATUS_DIVISIONS: MorningDivisionDef[] = [
  { 
    id: 'admin', 
    name: 'شعبة الإدارة والحاسبة', 
    shortName: 'الإدارة والحاسبة', 
    path: '/departments/admin',
    aliases: ['الإدارة والحاسبة', 'شعبة الإدارة والحاسبة', 'شعبة الادارة والحاسبة', 'الإدارة', 'admin'],
    subUnits: ['وحدة البصمة', 'وحدة الوارد والصادر', 'وحدة الارشفة', 'وحدة الابراق', 'مقر الشعبة']
  },
  { 
    id: 'logistics', 
    name: 'شعبة المتابعة اللوجستية', 
    shortName: 'اللوجستية', 
    path: '/departments/logistics',
    aliases: ['شعبة المتابعة اللوجستية', 'الشعبة اللوجستية', 'اللوجستية', 'logistics'],
    subUnits: ['وحدة متابعة اللجان التحقيقية', 'وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات', 'وحدة متابعة البريد والارشفة الالكترونية', 'وحدة التنسيق اللوجستي والمتابعة الميدانية', 'مقر الشعبة']
  },
  { 
    id: 'tankers', 
    name: 'شعبة متابعة الحوضيات', 
    shortName: 'الحوضيات', 
    path: '/departments/tankers',
    aliases: ['شعبة متابعة الحوضيات', 'الحوضيات', 'tankers'],
    subUnits: ['وحدة متابعة الحوضيات / بغداد-كركوك - ديالى -واسط', 'وحدة متابعة الحوضيات/الفرات الاوسط', 'وحدة متابعة الحوضيات / الجنوبية', 'وحدة متابعة الحوضيات / الغربية', 'وحدة إدارة الارشفة', 'مقر الشعبة']
  },
  { 
    id: 'private_transport', 
    name: 'شعبة متابعة النقل الأهلي', 
    shortName: 'النقل الأهلي', 
    path: '/departments/private-transport',
    aliases: ['شعبة متابعة النقل الأهلي', 'شعبة النقل الأهلي', 'النقل الأهلي', 'نقل اهلي', 'private-transport', 'private_transport', 'private-trans', 'private_trans'],
    subUnits: ['وحدة متابعة مواقع التحميل والتفريغ', 'وحدة الادارة', 'وحدة منع ورفع المنع الخاصة بالسائقين والحوضيات', 'وحدة الاعتمادية', 'مقر الشعبة']
  },
  { 
    id: 'central', 
    name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 
    shortName: 'المتابعة المركزية', 
    path: '/departments/central',
    aliases: ['المتابعة المركزية', 'أقسام المتابعة (المركزية)', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'شعبة المتابعة المركزية', 'المتابعة المركزية لمقر الشركة', 'central'],
    subUnits: ['وحدة المتابعة العامة في مقر الشركة', 'وحدة المتابعة الفنية لهيأة توزيع بغداد', 'وحدة متابعة محطات الكهرباء', 'وحدة متابعة المستودعات والشركات الناقلة الاهلية', 'وحدة متابعة نشاط النقل والتكبيل', 'مقر الشعبة']
  },
  { 
    id: 'southern', 
    name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 
    shortName: 'المنطقة الجنوبية', 
    path: '/departments/southern',
    aliases: ['شعبة متابعة الجنوبية وواسط', 'أقسام المتابعة (الجنوبية وواسط)', 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 'شعبة متابعة الجنوبية', 'المنطقة الجنوبية', 'الجنوبية', 'southern', 'south'],
    subUnits: ['وحدة متابعة المستودعات', 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط', 'مقر الشعبة']
  },
  { 
    id: 'middle_euphrates', 
    name: 'شعبة متابعة فروع الفرات الأوسط', 
    shortName: 'الفرات الأوسط', 
    path: '/departments/middle-euphrates',
    aliases: ['شعبة متابعة الفرات الاوسط', 'أقسام المتابعة (الفرات الأوسط)', 'شعبة متابعة فروع الفرات الأوسط', 'شعبة الفرات الأوسط', 'الفرات الأوسط', 'middle-euphrates', 'middle_euphrates', 'middle-euph', 'middle_euph'],
    subUnits: ['وحدة متابعة المستودعات', 'وحدة المتابعة الفنية لهيأة توزيع الفرات الاوسط', 'مقر الشعبة']
  },
  { 
    id: 'western', 
    name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 
    shortName: 'المنطقة الغربية', 
    path: '/departments/western',
    aliases: ['متابعة الغربية وكركوك', 'أقسام المتابعة (الغربية)', 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'شعبة متابعة المنطقة الغربية', 'المنطقة الغربية', 'الغربية', 'western'],
    subUnits: ['وحدة المستودعات والشركات الناقلة الاهلية', 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربيه وفرعي كركوك وديالى', 'مقر الشعبة']
  },
  { 
    id: 'performance', 
    name: 'وحدة الجودة وتقييم الأداء المؤسسي', 
    shortName: 'الجودة وتقييم الأداء', 
    path: '/departments/performance',
    aliases: ['وحدة تقييم الأداء', 'وحدة الجودة وتقييم الأداء المؤسسي', 'الجودة وتقييم الأداء', 'تقييم الأداء', 'الجودة', 'وحدة الجودة', 'performance', 'quality', 'indep-quality', 'indep_quality'],
    subUnits: ['تقييم الأداء المؤسسي', 'الجودة والمتابعة', 'إدارة الملاك', 'مقر الوحدة']
  },
  { 
    id: 'director_office', 
    name: 'وحدة المكتب', 
    shortName: 'وحدة المكتب', 
    path: '/departments/office-unit',
    aliases: ['مكتب مدير القسم', 'مكتب المدير', 'وحدة المكتب', 'director_office', 'office_unit', 'office-unit', 'director-office', 'indep-office', 'indep_office'],
    subUnits: ['وحدة المكتب الرأسية', 'إدارة أعمال ومتابعات المكتب', 'السكرتارية والبريد']
  },
];

/**
 * المسار الموحد والدائم لكافة المواقف الصباحية:
 * daily_morning_status/{YYYY-MM-DD}/departments/{department_id}
 */
export function unifiedDateDocRef(date: string) {
  return doc(db, 'daily_morning_status', date);
}
export function unifiedDeptDocRef(date: string, departmentId: string) {
  const div = findMorningDivision(departmentId);
  return doc(db, 'daily_morning_status', date, 'departments', div ? div.id : departmentId);
}
export function unifiedDeptCollectionRef(date: string) {
  return collection(db, 'daily_morning_status', date, 'departments');
}

/**
 * إرجاع تاريخ اليوم بصيغة YYYY-MM-DD بالتوقيت المحلي العراقي
 */
export function getTodayDateString(): string {
  // وقت الخادم بتوقيت بغداد — لا يتأثر بجهاز ساعته أو تاريخه أو منطقته الزمنية غير مضبوطة
  return baghdadDateString();
}

/**
 * فحص ما إذا كان اليوم هو يوم عمل رسمي (أحد إلى خميس - عدا الجمعة والسبت)
 */
export function isOfficialWorkday(dateObj: Date = new Date()): boolean {
  const day = dateObj.getDay();
  // 0: Sunday, 1: Monday, 2: Tuesday, 3: Wednesday, 4: Thursday (Working days)
  // 5: Friday, 6: Saturday (Weekend in Iraq)
  return day >= 0 && day <= 4;
}

/**
 * فحص ما إذا كان التوقيت الحالي بعد الساعة 8:00 صباحاً
 */
export function isAfter8AM(dateObj: Date = new Date()): boolean {
  const hours = dateObj.getHours();
  return hours >= 8;
}

/**
 * فحص ما إذا كان التوقيت الحالي يقع ضمن نافذة التنبيه الصباحي الإلزامي:
 * من الساعة 7:45 صباحاً إلى الساعة 8:15 صباحاً يومياً (مدة نصف ساعة)
 */
export function isWithinMorningAlertWindow(dateObj: Date = new Date()): boolean {
  const hours = dateObj.getHours();
  const minutes = dateObj.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  const startMinutes = 7 * 60 + 45; // 7:45 AM (465 دقيقة)
  const endMinutes = 8 * 60 + 15;   // 8:15 AM (495 دقيقة)

  return totalMinutes >= startMinutes && totalMinutes <= endMinutes;
}

/**
 * تطبيع النصوص العربية للمقارنة الدقيقة والمطابقة الصارمة
 */
export function normalizeArabicText(str: string): string {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // إزالة التشكيل والتنوين
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

/**
 * فحص صارم وموثوق لتبعية المنتسب إلى شعبة محددة بناءً على حقل الشعبة في سجله
 */
export function isStaffInDivision(staffDepartment: string, targetDivisionId: string): boolean {
  if (!staffDepartment || !targetDivisionId) return false;
  const norm = normalizeArabicText(staffDepartment);
  const target = targetDivisionId.trim().toLowerCase().replace(/_/g, '-');

  switch (target) {
    case 'admin':
      return norm.includes('اداره') || norm.includes('ادارة') || norm.includes('حاسب') || norm.includes('بصم') || norm.includes('ذاتي') || norm.includes('ارشيف') || norm.includes('اضابير') || norm.includes('شؤون') || norm.includes('خدمات');
    case 'logistics':
      return norm.includes('لوجست') || norm.includes('ميدان') || norm.includes('منظوم') || norm.includes('صيان') || norm.includes('كهربا');
    case 'tankers':
      return norm.includes('حوض') || norm.includes('عداد') || norm.includes('تفريغ') || norm.includes('سائق') || norm.includes('سواق');
    case 'private-transport':
      return norm.includes('نقل') || norm.includes('اهل') || norm.includes('أهل') || norm.includes('خاص') || norm.includes('عقود');
    case 'central':
      return (
        norm.includes('متابعه مركزيه') ||
        norm.includes('متابعة مركزية') ||
        norm.includes('شعبة المتابعة المركزية') ||
        norm.includes('شعبه المتابعه المركزيه') ||
        (norm.includes('مقر الشركه') && (norm.includes('متابعة') || norm.includes('شعبة') || norm.includes('تنسيق'))) ||
        (norm.includes('مقر الشركة') && (norm.includes('متابعة') || norm.includes('شعبة') || norm.includes('تنسيق'))) ||
        norm.includes('المتابعة الفنية لبغداد') ||
        norm.includes('المتابعة الفنية لهيأة توزيع بغداد') ||
        (norm.includes('توزيع بغداد') && (norm.includes('متابعة') || norm.includes('شعبة'))) ||
        (norm.includes('مستودع') && (norm.includes('متابعة') || norm.includes('شعبة')))
      );
    case 'southern':
      return norm.includes('جنوب') || norm.includes('بصر') || norm.includes('ميسان') || norm.includes('ذي قار') || norm.includes('ناصر');
    case 'middle-euphrates':
      return norm.includes('فرات') || norm.includes('بابل') || norm.includes('كربل') || norm.includes('نجف') || norm.includes('ديوان') || norm.includes('مثنى') || norm.includes('سماو');
    case 'western':
      return norm.includes('غرب') || norm.includes('انبار') || norm.includes('أنبار') || norm.includes('نينوى') || norm.includes('موصل') || norm.includes('صلاح الدين') || norm.includes('كركوك') || norm.includes('ديالى') || norm.includes('ديالي');
    case 'performance':
      return norm.includes('جود') || norm.includes('تقييم') || norm.includes('اداء') || norm.includes('أداء') || norm.includes('تخطيط') || norm.includes('احصاء') || norm.includes('إحصاء') || norm.includes('ملاك');
    case 'director-office':
    case 'office-unit':
      return norm.includes('مكتب') || norm.includes('مدير') || norm.includes('سكرت');
    default:
      return norm.includes(normalizeArabicText(targetDivisionId));
  }
}

/**
 * قراءة كاش الملاك الموحد لوحدة الجودة
 */
export function readStaffCache(): any[] {
  return readQualityStaffCache();
}

/**
 * دمج موظفي الملاك المعتمد (STAFF_DATA) مع مستخدمي Firestore (users_login)
 * بنفس الآلية الدقيقة المعتمدة في جدول الملاك بوحدة الجودة لضمان التطابق الكامل (الكادر الفعلي 70 منتسباً مستمراً)
 */
export function getCanonicalQualityRoster(firestoreUsers?: any[]): any[] {
  return buildQualityStaffRoster(firestoreUsers);
}

/**
 * البحث عن تعريف الشعبة من خلال المعرف أو الاسم أو المسار
 */
export function findMorningDivision(identifier: string): MorningDivisionDef | undefined {
  if (!identifier) return undefined;
  const clean = identifier.trim().toLowerCase();
  const norm = normalizeArabicText(identifier);

  return MORNING_STATUS_DIVISIONS.find(d => 
    d.id.toLowerCase() === clean ||
    d.id.toLowerCase() === norm ||
    normalizeArabicText(d.name) === norm ||
    normalizeArabicText(d.shortName) === norm ||
    d.path === identifier ||
    d.aliases.some(a => normalizeArabicText(a) === norm || a.toLowerCase() === clean) ||
    isStaffInDivision(identifier, d.id)
  );
}

/**
 * استنتاج الحالة الصباحية الافتراضية للمنتسب تلقائياً من سجله في جدول الملاك بوحدة الجودة
 * (أمومة، إجازة 5 سنوات، عجز طبي، مرضية، أو حضور)
 */
export function inferDefaultMorningStatusFromRoster(s: any): {
  status: MorningAttendanceStatus;
  notes: string;
} {
  if (!s) return { status: 'حضور', notes: '' };
  // حالة مؤقتة انتهت مدتها (منسب/مجاز لغاية تاريخ): يرجع حضور تلقائياً
  if (s.statusExpiredFrom) return { status: 'حضور', notes: '' };
  const until = s.statusUntil ? ` لغاية ${String(s.statusUntil).replace(/-/g, '/')}` : '';
  const empSt = String(s.employmentStatus || '').trim();
  const depEntity = String(s.deputationEntity || s.statusNotes || '').trim();
  const isDepIn = empSt === 'منسب إلى القسم' || empSt === 'منسب الى القسم' || s.deputationType === 'in';
  const isDepOut = empSt === 'منسب خارج القسم' || s.deputationType === 'out' || (empSt === 'منسب' && !isDepIn);
  if (isDepOut) {
    return { status: 'منسب خارج القسم', notes: `منسب خارج القسم${depEntity ? ` إلى: ${depEntity}` : ''}${until}` };
  }
  if (isDepIn) {
    return { status: 'حضور', notes: `منسب إلى القسم${depEntity ? ` من: ${depEntity}` : ''}${until}` };
  }
  const combined = `${s.leaveType || ''} ${s.statusNotes || ''} ${s.position || ''} ${s.notes || ''} ${s.employmentStatus || ''}`;
  const norm = normalizeArabicText(combined);

  // فحص نوع الإجازة الطويلة بدقة قبل الفحص العام لكلمة "مجاز" حتى لا تتحول الأمومة أو الـ 5 سنوات إلى "إجازة" عامة
  if (norm.includes('اموم') || norm.includes('ولاده') || norm.includes('وضع')) {
    const base = String(s.statusNotes || s.leaveType || s.position || 'إجازة أمومة').trim();
    return {
      status: 'أمومة',
      notes: until && !base.includes('لغاية') ? `${base}${until}` : base,
    };
  }
  if (norm.includes('خمس سنوات') || norm.includes('5 سنوات') || norm.includes('٥ سنوات')) {
    const base = String(s.statusNotes || s.leaveType || s.position || 'إجازة خمس سنوات').trim();
    return {
      status: 'إجازة 5 سنوات',
      notes: until && !base.includes('لغاية') ? `${base}${until}` : base,
    };
  }
  if (norm.includes('عجز طبي') || norm.includes('عجز صح') || norm.includes('لجنه طبيه')) {
    const base = String(s.statusNotes || s.leaveType || s.position || 'عجز طبي').trim();
    return {
      status: 'عجز طبي',
      notes: until && !base.includes('لغاية') ? `${base}${until}` : base,
    };
  }
  if (norm.includes('منسب') && !norm.includes('منسب الى القسم') && !norm.includes('منسب إلى القسم')) {
    const base = String(s.statusNotes || s.position || 'منسب خارج القسم').trim();
    return {
      status: 'منسب خارج القسم',
      notes: until && !base.includes('لغاية') ? `${base}${until}` : base,
    };
  }
  if (norm.includes('مرضي')) {
    const base = String(s.statusNotes || s.leaveType || s.position || 'إجازة مرضية').trim();
    return {
      status: 'مرضية',
      notes: until && !base.includes('لغاية') ? `${base}${until}` : base,
    };
  }
  if (s.employmentStatus === 'مجاز' && until) {
    return { status: 'إجازة', notes: `مجاز${s.statusNotes ? ` - ${String(s.statusNotes).trim()}` : ''}${until}` };
  }
  if (norm.includes('اجاز') || s.employmentStatus === 'مجاز') {
    return {
      status: 'إجازة',
      notes: String(s.statusNotes || s.position || 'إجازة رسمية').trim(),
    };
  }

  return { status: 'حضور', notes: '' };
}

export function getStaffAdministrativeRank(s: any): number {
  const pos = String(s.position || '').toLowerCase();
  const jt = String(s.jobTitle || '').toLowerCase();
  const role = String(s.role || '').toLowerCase();

  // 1. مسؤول شعبة / مدير قسم / وكيل مدير قسم
  if (pos.includes('مسؤول شعبة') || pos.includes('مدير') || role === 'branch_manager' || role === 'admin' || role === 'manager') return 1;
  // 2. وكيل مسؤول شعبة
  if (pos.includes('وكيل مسؤول') || pos.includes('وكيل شعبة') || role === 'deputy_branch_manager') return 2;
  // 3. مسؤول وحدة / منسق وحدة
  if (pos.includes('مسؤول وحدة') || pos.includes('منسق') || role === 'unit_manager') return 3;
  // 4. موظف ملاك دائم
  const isContract = s.employmentType === 'عقد' || jt.includes('عقد');
  if (!isContract) return 4;
  // 5. عقد وزاري
  return 5;
}

export function getStaffDisplayUnit(unit?: string, deptName?: string, position?: string): string {
  const u = (unit || '').trim();
  const d = (deptName || '').trim();
  if (u && u !== d && !u.startsWith('شعبة') && u !== 'الحوضيات' && u !== 'النقل الأهلي' && u !== 'الفرات الأوسط' && u !== 'المنطقة الجنوبية' && u !== 'المنطقة الغربية' && u !== 'المتابعة المركزية' && u !== 'الإدارة والحاسبة' && u !== 'اللوجستية') {
    return u;
  }
  if (position?.includes('مسؤول شعبة') || position?.includes('مدير') || position?.includes('وكيل')) {
    return 'مقر الشعبة';
  }
  return u || 'مقر الشعبة';
}

/**
 * جلب كادر الشعبة الحصري الفعلي المستمر متزامناً مع جدول الملاك في وحدة الجودة
 * يضمن توزيع الكادر الكلي المعتمد في وحدة الجودة على شعب القسم بدقة متناهية ودون فقدان أي منتسب
 */
export function getDefaultStaffForDepartment(
  departmentKeyOrName: string, 
  firestoreStaff?: any[]
): MorningStaffRecord[] {
  const divDef = findMorningDivision(departmentKeyOrName);
  const targetId = divDef ? divDef.id : departmentKeyOrName;

  // جلب التوزيع المعتمد لكادر القسم من وحدة الجودة
  const { byDivision } = getActiveStaffByDivisionMap(MORNING_STATUS_DIVISIONS, firestoreStaff);
  const divisionStaff = byDivision[targetId] || [];

  const records: MorningStaffRecord[] = [];
  const seen = new Set<string>();

  for (const s of divisionStaff) {
    if (!s) continue;
    if (s.isDeleted === true || s.isTransferred === true) continue;
    const st = normalizeArabicText(s.employmentStatus || '');
    if (st.includes('منقول') || st.includes('متقاعد') || st.includes('تقاعد') || st.includes('منفصل') || st.includes('مستقيل') || st.includes('مفصول') || st.includes('انهاء خدمه') || st.includes('انفكاك')) continue;
    const notesStr = normalizeArabicText(`${s.statusNotes || ''} ${s.notes || ''} ${s.position || ''}`);
    if (notesStr.includes('منقول') || notesStr.includes('انفكاك') || notesStr.includes('تقاعد') || notesStr.includes('متقاعد') ||
        s.id === 'salima_khidhir' ||
        s.id === 'abduladhim_raheem' ||
        s.id === 'anwar_subhi' ||
        s.id === 'murtadha_niema' ||
        s.id === 'mohammed_khalid') continue;

    const rawName = (s.name || s.fullName || '').trim();
    if (!rawName) continue;
    const norm = normalizeArabicText(rawName);
    if (seen.has(norm)) continue;
    seen.add(norm);

    const empType = s.employmentType === 'عقد' || (s.jobTitle && s.jobTitle.includes('عقد')) ? 'عقد' : 'ملاك';
    const inferred = inferDefaultMorningStatusFromRoster(s);
    const officialUnit = getStaffDisplayUnit(s.unit, divDef?.name || divDef?.shortName, s.position);

    records.push({
      employeeId: s.employeeId || s.id || s.firestoreDocId || s.uid || rawName,
      employeeName: rawName,
      jobTitle: s.jobTitle || s.position || '',
      position: s.position || '',
      education: s.education || '',
      unit: officialUnit,
      employmentType: empType,
      employmentStatus: s.employmentStatus || 'مستمر',
      fingerprintNumber: s.fingerprintNumber ? String(s.fingerprintNumber) : '',
      grade: s.grade || '',
      stage: s.stage || '',
      overtimeHours: s.overtimeHours ? String(s.overtimeHours) : '',
      vacationDays: s.vacationDays ? String(s.vacationDays) : '',
      absenceDays: s.absenceDays ? String(s.absenceDays) : '',
      statusOrderNumber: s.statusOrderNumber ? String(s.statusOrderNumber) : '',
      statusDate: s.statusDate ? String(s.statusDate) : '',
      statusNotes: s.statusNotes ? String(s.statusNotes) : '',
      status: inferred.status,
      notes: inferred.notes
    });
  }

  // ضمان عدم فراغ القائمة نهائياً تحت أي ظرف (خطة أمان 100% مستندة إلى سجلات وحدة الجودة الرسمية)
  if (records.length === 0) {
    const fullRoster = buildQualityStaffRoster(firestoreStaff);
    const fallbackList = fullRoster.filter(s => {
      if (s.isDeleted || s.employmentStatus === 'منقول' || s.isTransferred || s.employmentStatus === 'متقاعد' || s.employmentStatus === 'منفصل' || s.employmentStatus === 'مستقيل' || s.employmentStatus === 'مفصول' || s.employmentStatus === 'إنهاء خدمة') return false;
      return isStaffInDivision(s.department || '', targetId) || isStaffInDivision(s.unit || '', targetId);
    });

    for (const s of fallbackList) {
      const rawName = (s.name || s.fullName || '').trim();
      if (!rawName) continue;
      const norm = normalizeArabicText(rawName);
      if (seen.has(norm)) continue;
      seen.add(norm);

      const empType = s.employmentType === 'عقد' || (s.jobTitle && s.jobTitle.includes('عقد')) ? 'عقد' : 'ملاك';
      const inferred = inferDefaultMorningStatusFromRoster(s);
      const officialUnit = getStaffDisplayUnit(s.unit, divDef?.name || divDef?.shortName, s.position);
      records.push({
        employeeId: s.employeeId || s.id || s.firestoreDocId || s.uid || rawName,
        employeeName: rawName,
        jobTitle: s.jobTitle || s.position || '',
        position: s.position || '',
        education: s.education || '',
        unit: officialUnit,
        employmentType: empType,
        employmentStatus: s.employmentStatus || 'مستمر',
        fingerprintNumber: s.fingerprintNumber ? String(s.fingerprintNumber) : '',
        grade: s.grade || '',
        stage: s.stage || '',
        status: inferred.status,
        notes: inferred.notes
      });
    }
  }

  // ترتيب هرمي إداري رسمي: مسؤول الشعبة أولاً، ثم الوكيل، ثم مسؤولو الوحدات، ثم الموظفون، ثم العقود
  records.sort((a, b) => {
    const rankA = getStaffAdministrativeRank(a);
    const rankB = getStaffAdministrativeRank(b);
    if (rankA !== rankB) return rankA - rankB;
    return String(a?.employeeName ?? '').localeCompare(String(b?.employeeName ?? ''), 'ar');
  });

  return records;
}

/**
 * حفظ أو تحديث الموقف الصباحي لشعبة معينة في تاريخ محدد
 * يتم إرساله مرة واحدة في اليوم وفي حال وجود تعديل يتم تحديث الموقف المحفوظ دون تكرار
 * يتيح لكافة الموظفين والمخولين في الشعبة الحفظ بنجاح 100% عبر الخادم مع خطة احتياطية مباشرة.
 */
/** علامة «حُفظ على هذا الجهاز ولم يصل للسحابة بعد» */
export const pendingKeyFor = (docId: string) => `opdc_morning_status_pending_${docId}`;

export async function saveDivisionMorningStatus(
  statusData: Omit<DivisionMorningStatus, 'id'>,
  userProfile?: any
): Promise<{ docId: string; isNewSubmission: boolean; confirmed: boolean; detail?: string }> {
  // مطابقة وتوحيد معرف واسم الشعبة مع التعريفات القياسية للشعب الـ 10
  const matchedDiv = findMorningDivision(statusData.departmentId) || findMorningDivision(statusData.departmentName);
  const canonicalDeptId = matchedDiv ? matchedDiv.id : statusData.departmentId;
  const canonicalDeptName = matchedDiv ? matchedDiv.name : statusData.departmentName;
  const docId = `${statusData.date}_${canonicalDeptId}`;

  // حساب الأعداد بدقة من السجلات مع تعقيم وتنظيف الحقول لمنع أخطاء undefined في Firestore
  const records: MorningStaffRecord[] = (statusData.records || []).map(r => ({
    employeeId: String(r.employeeId || '').trim(),
    employeeName: String(r.employeeName || '').trim(),
    jobTitle: String(r.jobTitle || '').trim(),
    position: String(r.position || '').trim(),
    education: String(r.education || '').trim(),
    unit: String(r.unit || '').trim(),
    employmentType: String(r.employmentType || 'ملاك').trim(),
    fingerprintNumber: String(r.fingerprintNumber || '').trim(),
    status: (r.status as MorningAttendanceStatus) || 'حضور',
    notes: String(r.notes || '').trim(),
    // إبقاء موافقة مدير القسم إذا أعادت الشعبة حفظ الموقف ولم تتغير حالة الموظف
    ...((r as any).directorApproved && ((r.status as any) === 'إجازة' || (r.status as any) === 'مرضية')
      ? { directorApproved: true, directorApprovedAt: String((r as any).directorApprovedAt || ''), directorApprovedBy: String((r as any).directorApprovedBy || '') }
      : {}),
  }));

  const presentCount = records.filter(r => r.status === 'حضور').length;
  const leaveCount = records.filter(r => r.status === 'إجازة').length;
  const sickLeaveCount = records.filter(r => r.status === 'مرضية').length;
  const timeOffCount = records.filter(r => r.status === 'زمنية').length;
  const restCount = records.filter(r => r.status === 'استراحة').length;
  const maternityCount = records.filter(r => r.status === 'أمومة').length;
  const fiveYearLeaveCount = records.filter(r => r.status === 'إجازة 5 سنوات').length;
  const medicalDisabilityCount = records.filter(r => r.status === 'عجز طبي').length;
  const absenceCount = records.filter(r => r.status === 'غياب').length;
  const missionsCount = records.filter(r => r.status === 'إيفاد').length;

  const actorName = String(userProfile?.name || userProfile?.displayName || userProfile?.username || '').trim();
  const actorUid = String(userProfile?.uid || userProfile?.id || auth.currentUser?.uid || '').trim();
  const authenticHead = getOfficialDivisionHead(canonicalDeptId || canonicalDeptName);

  const nowIso = new Date(nowMs()).toISOString();

  // تجميع الحقول بأمان تام بدون أي قيمة undefined
  const rawPayload: any = {
    id: docId,
    date: statusData.date,
    departmentId: canonicalDeptId,
    departmentName: canonicalDeptName,
    totalStaff: records.length,
    presentCount,
    leaveCount,
    sickLeaveCount,
    timeOffCount,
    restCount,
    maternityCount,
    fiveYearLeaveCount,
    medicalDisabilityCount,
    absenceCount,
    missionsCount,
    records,
    generalNotes: String(statusData.generalNotes || '').trim(),
    submittedBy: (statusData.submittedBy && statusData.submittedBy.trim()) 
      ? statusData.submittedBy.trim() 
      : authenticHead,
    submittedByUid: statusData.submittedByUid || '',
    dataEntryBy: (statusData.dataEntryBy && statusData.dataEntryBy.trim()) 
      ? statusData.dataEntryBy.trim() 
      : (actorName || 'مدخل البيانات'),
    dataEntryByUid: statusData.dataEntryByUid || actorUid,
    isSubmitted: true,
    submittedAt: statusData.submittedAt || nowIso,
  };

  const clientSaveId = `ms_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanPayload = JSON.parse(JSON.stringify(rawPayload));
  cleanPayload.updatedAt = nowIso;
  cleanPayload.updatedAtIso = nowIso;
  cleanPayload.clientSaveId = clientSaveId;

  // حفظ فوري في الذاكرة المحلية (Optimistic Cache) لضمان السرعة الفائقة 0ms
  // النسخة السابقة على هذا الجهاز تُقرأ قبل الكتابة فوقها (لمعرفة هل هذا إرسال أول أم تعديل)
  let cachedBefore: any = null;
  if (typeof window !== 'undefined') {
    try { cachedBefore = JSON.parse(localStorage.getItem(`opdc_morning_status_${docId}`) || 'null'); } catch { /* */ }
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`opdc_morning_status_${docId}`, JSON.stringify(cleanPayload));
      localStorage.setItem(pendingKeyFor(docId), '1');
      const dailyKey = `opdc_daily_morning_statuses_${statusData.date}`;
      const dailyCached = localStorage.getItem(dailyKey);
      const map = dailyCached ? JSON.parse(dailyCached) : {};
      map[canonicalDeptId] = cleanPayload;
      if (statusData.departmentId && statusData.departmentId !== canonicalDeptId) {
        map[statusData.departmentId] = cleanPayload;
      }
      localStorage.setItem(dailyKey, JSON.stringify(map));
    } catch (e) {}
  }

  // 1. الكتابة المباشرة عبر Client Firestore SDK لضمان الحفظ اللحظي والتسجيل الفوري
  const prefix = getDepartmentMorningCollectionPrefix(canonicalDeptId);
  const branchColName = `${prefix}_morning_status`;

  // التحقق السريع من وجود حفظ مسبق (من الذاكرة المحلية أولاً لسرعة 0ms أو فحص سريع بمهلة قصوى)
  let existingData: any = null;
  let exists = false;
  if (cachedBefore && Array.isArray(cachedBefore.records) && cachedBefore.records.length > 0) {
    existingData = cachedBefore;
    exists = true;
  }

  if (!exists) {
    try {
      const quickCheck = await Promise.race([
        getDoc(doc(db, 'daily_morning_status', docId)),
        new Promise<null>((r) => setTimeout(() => r(null), 300))
      ]);
      if (quickCheck && (quickCheck as any).exists?.()) {
        exists = true;
        existingData = (quickCheck as any).data();
      }
    } catch (_) {}
  }

  if (!exists) {
    cleanPayload.isSubmitted = true;
    cleanPayload.isModified = false;
    cleanPayload.modificationCount = 0;
    cleanPayload.submittedAt = nowIso;
  } else {
    cleanPayload.submittedBy = existingData?.submittedBy || cleanPayload.submittedBy;
    cleanPayload.submittedByUid = existingData?.submittedByUid || cleanPayload.submittedByUid;
    cleanPayload.dataEntryBy = cleanPayload.dataEntryBy || existingData?.dataEntryBy || 'مدخل البيانات';
    cleanPayload.lastModifiedBy = actorName || 'موظف الشعبة';
    cleanPayload.lastModifiedByUid = actorUid;
    cleanPayload.isModified = true;
    cleanPayload.modificationCount = (Number(existingData?.modificationCount) || 0) + 1;
    cleanPayload.lastModifiedAt = nowIso;
  }
  cleanPayload.updatedAt = nowIso;

  // نسخة خاصة بـ Firestore تتضمن الطابع الزمني للخادم بالإضافة للتاريخ النصي
  const firestorePayload = {
    ...cleanPayload,
    serverUpdatedAt: serverTimestamp(),
  };

  const centralDivDocId = `division_morning_status_${docId}`;
  const centralDivPayload = {
    ...firestorePayload,
    id: centralDivDocId,
    type: 'division_morning_status',
    subType: 'morning_status',
    category: 'موقف صباحي',
    morningStatusDate: statusData.date,
    date: statusData.date,
    department: canonicalDeptName,
    departmentId: canonicalDeptId,
    statusData: cleanPayload,
    isCentral: true,
    visibleToAdmin: true,
    source: 'morning_status',
    sourceLabel: 'الموقف الصباحي للشعبة (وحدة البصمة)',
    timestamp: serverTimestamp(),
  };

  // أ) الكتابة المتوازية الفورية السريعة لكافة مسارات Firestore الأساسية لضمان الاستجابة خلال أجزاء من الثانية (<200ms)
  const aliasDocIds = [docId];
  if (canonicalDeptId === 'performance') {
    aliasDocIds.push(`${statusData.date}_quality`, `${statusData.date}_indep-quality`);
  } else if (canonicalDeptId === 'director_office') {
    aliasDocIds.push(`${statusData.date}_office_unit`, `${statusData.date}_office-unit`);
  } else if (canonicalDeptId === 'private_transport') {
    aliasDocIds.push(`${statusData.date}_private-transport`);
  } else if (canonicalDeptId === 'middle_euphrates') {
    aliasDocIds.push(`${statusData.date}_middle-euphrates`);
  }

  // 1. إرسال موثوق وأساسي لمسار الخادم API (/api/morning-status/save) بصلاحيات firebase-admin الإدارية الكاملة
  const sendToServerApi = async (): Promise<{ ok: boolean; data?: any; error?: string }> => {
    try {
      let token = '';
      if (auth.currentUser) {
        token = await auth.currentUser.getIdToken().catch(() => '');
      } else if (typeof userProfile?.getIdToken === 'function') {
        token = await userProfile.getIdToken().catch(() => '');
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 25000) : null;

      try {
        const res = await fetch('/api/morning-status/save', {
          method: 'POST',
          headers,
          signal: controller?.signal,
          body: JSON.stringify({
            docId,
            statusData: cleanPayload,
            userProfile: {
              uid: actorUid,
              name: actorName,
              email: userProfile?.email || auth.currentUser?.email || '',
              role: userProfile?.role || 'employee',
              department: userProfile?.department || '',
              unit: userProfile?.unit || '',
            },
          }),
        });
        if (timeoutId) clearTimeout(timeoutId);

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          return { ok: false, error: errJson.error || `HTTP ${res.status}` };
        }
        const data = await res.json().catch(() => ({ success: true }));
        return { ok: true, data };
      } catch (fetchErr: any) {
        if (timeoutId) clearTimeout(timeoutId);
        const isAbort = fetchErr?.name === 'AbortError' || String(fetchErr?.message || '').includes('aborted');
        return { 
          ok: false, 
          error: isAbort ? 'استغرق مسار الخادم وقتاً أطول من المعتاد' : (fetchErr?.message || 'تعذر الاتصال بمسار الخادم') 
        };
      }
    } catch (e: any) {
      return { ok: false, error: e?.message || 'خطأ غير متوقع' };
    }
  };

  // 2. بالتوازي: تنفيذ محاولات الحفظ المباشر من المتصفح (Client-side) مع احتواء أخطاء الصلاحيات
  const clientWrites = Promise.allSettled([
    setDoc(unifiedDeptDocRef(statusData.date, canonicalDeptId), firestorePayload, { merge: true }),
    setDoc(unifiedDateDocRef(statusData.date), { date: statusData.date, updatedAt: nowIso, lastDepartmentId: canonicalDeptId }, { merge: true }),
    setDoc(doc(db, 'developer_chats', 'morning_status_hub', 'messages', docId), firestorePayload, { merge: true }),
    setDoc(doc(db, 'central_employee_records', centralDivDocId), centralDivPayload, { merge: true }),
    setDoc(doc(db, 'employee_records', centralDivDocId), centralDivPayload, { merge: true }),
  ]);

  // ننتظر استجابة الخادم كمرجع أساسي، أو نجاح الكتابة المباشرة
  const [serverResult] = await Promise.all([
    sendToServerApi(),
    Promise.race([
      clientWrites,
      new Promise<any[]>((r) => setTimeout(() => r([]), 3500)),
    ]),
  ]);

  // النجاح الحقيقي = وصول مستند الموقف نفسه (لا يكفي نجاح كتابة جانبية مثل فهرس التاريخ أو سجل الموظفين)
  const settledClient: any[] = await Promise.race([
    clientWrites as Promise<any[]>,
    new Promise<any[]>((r) => setTimeout(() => r([]), 9000)),
  ]);
  const mainWriteOk = settledClient[0]?.status === 'fulfilled';
  const hubWriteOk = settledClient[2]?.status === 'fulfilled';
  const firstReject = settledClient.find((r) => r?.status === 'rejected');
  const clientErrMsg = String(firstReject?.reason?.code || firstReject?.reason?.message || '');

  if (!serverResult.ok && !mainWriteOk && !hubWriteOk) {
    // يبقى محفوظاً على الجهاز وبانتظار إعادة الإرسال التلقائية
    throw new Error(
      'تعذر إرسال الموقف الصباحي إلى وحدة البصمة (حُفظ على هذا الجهاز وسيُعاد إرساله تلقائياً): ' +
        (serverResult.error || clientErrMsg || 'تحقق من الاتصال بالشبكة وتسجيل الدخول')
    );
  }

  // تأكيد الوصول الفعلي لقاعدة البيانات: نقرأ المستند من الخادم كما ستقرؤه وحدة البصمة
  const expectedTimeMs = getMorningStatusTimestampMillis(cleanPayload.updatedAt);
  const matchesSavedCloudDoc = (cloud: any): boolean => {
    if (!cloud || !Array.isArray(cloud.records) || cloud.records.length === 0) return false;
    if (cloud.clientSaveId && cloud.clientSaveId === clientSaveId) return true;
    const cloudMs = Math.max(
      getMorningStatusTimestampMillis(cloud.updatedAtIso),
      getMorningStatusTimestampMillis(cloud.updatedAt),
      getMorningStatusTimestampMillis(cloud.serverUpdatedAt),
      getMorningStatusTimestampMillis(cloud.lastModifiedAt),
      getMorningStatusTimestampMillis(cloud.submittedAt)
    );
    return cloudMs >= expectedTimeMs - 10000 && cloud.records.length === records.length;
  };

  const verifyArrived = async (): Promise<boolean> => {
    // 1. إذا أكد الخادم الرسمي عبر Admin SDK كتابة المستند في المسار الموحد الدائم
    if (serverResult.ok && serverResult.data?.verified === true && Number(serverResult.data?.recordsCount) === records.length) {
      return true;
    }
    // 2. فحص مباشر من خادم Firestore للمسار الموحد الدائم
    try {
      const snap: any = await Promise.race([
        getDocFromServer(unifiedDeptDocRef(statusData.date, canonicalDeptId)),
        new Promise<null>((r) => setTimeout(() => r(null), 7000)),
      ]);
      if (snap && snap.exists?.()) {
        const d: any = snap.data();
        const cloud = d?.statusData || d;
        if (matchesSavedCloudDoc(cloud)) return true;
      }
    } catch { /* */ }
    // 3. فحص مباشر من قناة المزامنة المركزية في خادم Firestore
    try {
      const snap2: any = await Promise.race([
        getDocFromServer(doc(db, 'developer_chats', 'morning_status_hub', 'messages', docId)),
        new Promise<null>((r) => setTimeout(() => r(null), 5000)),
      ]);
      if (snap2 && snap2.exists?.()) {
        const d2: any = snap2.data();
        const cloud2 = d2?.statusData || d2;
        if (matchesSavedCloudDoc(cloud2)) return true;
      }
    } catch { /* */ }
    // 4. فحص القراءة عبر مسار الخادم (GET /api/morning-status/save)
    try {
      const checkRes = await fetch(`/api/morning-status/save?date=${statusData.date}&departmentId=${canonicalDeptId}&_t=${Date.now()}`, {
        cache: 'no-store',
      }).then((r) => r.json()).catch(() => null);
      if (checkRes?.success && matchesSavedCloudDoc(checkRes.data)) return true;
    } catch { /* */ }
    return false;
  };

  let confirmed = await verifyArrived();
  if (!confirmed) {
    // محاولة ثانية مباشرة + عبر مسار الخادم ثم إعادة التحقق
    try {
      await Promise.allSettled([
        setDoc(unifiedDeptDocRef(statusData.date, canonicalDeptId), firestorePayload, { merge: true }),
        setDoc(doc(db, 'developer_chats', 'morning_status_hub', 'messages', docId), firestorePayload, { merge: true }),
        sendToServerApi(),
      ]);
    } catch { /* */ }
    confirmed = await verifyArrived();
  }
  const deliveryDetail = confirmed ? '' : (clientErrMsg || serverResult.error || 'لم يتأكد وصول الموقف من قاعدة البيانات');

  // ب) إطلاق التحديث الفوري الموضعي وعبر النوافذ المفتوحة فوراً (0ms)
  if (typeof window !== 'undefined') {
    // علامة «بانتظار الإرسال» لا تُرفع إلا بعد تأكيد الوصول — وإلا يعيد النظام الإرسال تلقائياً
    if (confirmed) { try { localStorage.removeItem(pendingKeyFor(docId)); } catch { /* */ } }
    try {
      localStorage.setItem(`opdc_morning_status_${docId}`, JSON.stringify(cleanPayload));
      const dailyKey = `opdc_daily_morning_statuses_${statusData.date}`;
      const dailyCached = localStorage.getItem(dailyKey);
      const map = dailyCached ? JSON.parse(dailyCached) : {};
      map[canonicalDeptId] = cleanPayload;
      if (statusData.departmentId && statusData.departmentId !== canonicalDeptId) {
        map[statusData.departmentId] = cleanPayload;
      }
      aliasDocIds.forEach(aid => {
        const pureDeptId = aid.replace(`${statusData.date}_`, '');
        map[pureDeptId] = cleanPayload;
      });
      localStorage.setItem(dailyKey, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent('opdc_morning_status_saved', {
        detail: {
          docId,
          date: statusData.date,
          departmentId: canonicalDeptId,
          data: cleanPayload
        }
      }));

      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel('opdc_morning_status_sync');
        bc.postMessage({
          docId,
          date: statusData.date,
          departmentId: canonicalDeptId,
          data: cleanPayload
        });
        setTimeout(() => {
          try { bc.close(); } catch (_) {}
        }, 1500);
      }
    } catch (_) {}
  }

  // ج) مزامنة الحركات الفردية وسحابة التخزين ومسار الخادم وسجل النشاطات في الخلفية دون تعطيل واجهة المستخدم نهائياً
  (async () => {
    // 0. بث إشعار فوري لمن فعّل جرس الموقف الصباحي أو جرس الشعبة أو جرس البصمة
    void emitMorningStatusBroadcast({
      divisionId: canonicalDeptId,
      divisionName: canonicalDeptName,
      date: statusData.date,
      submittedBy: actorName || cleanPayload.dataEntryBy || cleanPayload.submittedBy || 'موظف الشعبة',
      submittedByUid: actorUid,
      presentCount,
      totalStaff: records.length,
    });

    // 1. رفع خلفي سريع لسحابة Firebase Cloud Storage
    try {
      const fileRef = storageRef(storage, `public/morning_status/${statusData.date}/${canonicalDeptId}.json`);
      await uploadString(fileRef, JSON.stringify(cleanPayload), 'raw', {
        contentType: 'application/json',
        cacheControl: 'no-store, no-cache, must-revalidate',
      });
    } catch (_) {}

    // 2. مزامنة حركات الإجازات والحضور والايفادات والواجبات الفردية لوحدة البصمة وسجلات الموظفين المركزية
    try {
      const cachedStaff = readQualityStaffCache() || [];
    const findMatchedStaff = (empName: string, fallbackId: string) => {
      const norm = normalizeArabicText(empName || '');
      const found = cachedStaff.find((s: any) => normalizeArabicText(s.name || s.fullName || '') === norm);
      const uid = found?.id || found?.uid || found?.firestoreDocId || fallbackId;
      return { found, uid };
    };

    const getDayNameArabic = (dateStr: string): string => {
      try {
        const d = new Date(dateStr);
        return ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()] || '';
      } catch {
        return '';
      }
    };

    for (const lr of records) {
      try {
        const cleanEmpKey = (lr.employeeId || lr.employeeName || '').replace(/[\s/\\.]+/g, '_');
        const normName = normalizeArabicText(lr.employeeName || '');
        const { found: matchedUser, uid: matchedUid } = findMatchedStaff(lr.employeeName, lr.employeeId || cleanEmpKey);
        const targetEmployees = Array.from(new Set([matchedUid, lr.employeeId, cleanEmpKey, lr.employeeName, normName])).filter(Boolean);

        const isLeave = lr.status === 'إجازة' || lr.status === 'مرضية' || lr.status === 'إجازة 5 سنوات' || lr.status === 'أمومة' || lr.status === 'عجز طبي' || String(lr.status).includes('إجازة') || String(lr.status).includes('مرضية');
        if (isLeave) {
          const leaveDocId = `morning_leave_${statusData.date}_${cleanEmpKey}`;
          const isSick = lr.status === 'مرضية' || String(lr.status).includes('مرضية');
          const leaveTypeLabel = isSick ? 'إجازة مرضية' : (lr.status === 'أمومة' ? 'إجازة أمومة' : (lr.status === 'إجازة 5 سنوات' ? 'إجازة 5 سنوات' : 'إجازة اعتيادية'));

          let existingLeave: any = null;
          try {
            const sHub = await getDoc(doc(db, 'developer_chats', 'morning_status_records', 'messages', leaveDocId));
            if (sHub.exists()) existingLeave = sHub.data();
          } catch (_) {}
          if (!existingLeave) {
            try {
              const s = await getDoc(doc(db, 'central_employee_records', leaveDocId));
              if (s.exists()) existingLeave = s.data();
            } catch (_) {}
          }
          if (!existingLeave) {
            try {
              const s2 = await getDoc(doc(db, 'employee_records', leaveDocId));
              if (s2.exists()) existingLeave = s2.data();
            } catch (_) {}
          }

          const isAlreadyDecided = existingLeave?.stage === 'completed' || 
            existingLeave?.status === 'approved' || 
            existingLeave?.status === 'approved_by_director' ||
            Boolean(existingLeave?.directorApproved);

          if (isAlreadyDecided) {
            lr.directorApproved = true;
            lr.directorApprovedAt = existingLeave.decidedAt || existingLeave.approvedAt;
            lr.directorApprovedBy = existingLeave.decidedBy || existingLeave.approvedBy;
            lr.directorNotes = existingLeave.directorNotes || '';
            lr.statusLabel = 'معتمدة بموافقة مدير القسم';
          }

          const leavePayload: Record<string, any> = {
            id: leaveDocId,
            type: isSick ? 'sick_leaves' : 'leaves',
            subType: 'leaves',
            leaveType: leaveTypeLabel,
            title: `طلب إجازة (${leaveTypeLabel}) - ${lr.employeeName}`,
            details: lr.notes || (isSick ? 'إجازة مرضية رسمية مرسلة ومثبتة ضمن الموقف الصباحي للشعبة' : 'طلب إجازة رسمي مرسل ومثبت ضمن الموقف الصباحي للشعبة'),
            startDate: statusData.date,
            endDate: statusData.date,
            daysCount: '1',
            circumstances: lr.notes || 'عائلية / خاصة (مرسلة بالموقف الصباحي)',
            startDayName: getDayNameArabic(statusData.date),
            endDayName: getDayNameArabic(statusData.date),
            employeeName: lr.employeeName,
            employeeId: matchedUid,
            jobTitle: lr.jobTitle || matchedUser?.jobTitle || '',
            unit: lr.unit || matchedUser?.unit || '',
            department: canonicalDeptName || '',
            departmentId: canonicalDeptId || '',
            date: statusData.date,
            morningStatusDate: statusData.date,
            notes: lr.notes || 'مرسلة ضمن الموقف الصباحي اليومي',
            source: 'morning_status',
            sourceLabel: 'الموقف الصباحي اليومي (وحدة البصمة)',
            submittedBy: cleanPayload.submittedBy || 'مسؤول الشعبة',
            submittedBySupervisor: true,
            forwardedToDirector: true,
            visibleToAdmin: true,
            isCentral: true,
            targetEmployees,
            updatedAt: new Date().toISOString(),
            timestamp: serverTimestamp(),
            branchHeadNotes: 'معتمدة ومحالة ضمن الموقف الصباحي للشعبة إلى الإدارة ووحدة البصمة ومدير القسم للموافقة',
            ...(isAlreadyDecided ? {
              stage: existingLeave.stage || 'completed',
              status: existingLeave.status || 'approved_by_director',
              statusLabel: existingLeave.statusLabel || 'معتمدة بموافقة مدير القسم',
              directorApproved: true,
              directorNotes: existingLeave.directorNotes || '',
              decidedBy: existingLeave.decidedBy || 'مدير قسم التنسيق والمتابعة المركزي',
              decidedAt: existingLeave.decidedAt || new Date().toISOString(),
            } : {
              stage: 'director_review',
              status: 'forwarded_to_director',
              statusLabel: 'موافقة مسؤول الشعبة (تمت بالموقف الصباحي) - بانتظار موافقة مدير القسم',
              directorApproved: false,
            })
          };

          await setDoc(doc(db, 'developer_chats', 'morning_status_records', 'messages', leaveDocId), leavePayload, { merge: true }).catch(() => {});
          await setDoc(doc(db, 'central_employee_records', leaveDocId), leavePayload, { merge: true }).catch(() => {});
          await setDoc(doc(db, 'employee_records', leaveDocId), leavePayload, { merge: true }).catch(() => {});
        } else {
          // مزامنة الحضور والايفادات والواجبات والزمنيات والغياب إلى الملف الشخصي وسجلات وحدة البصمة
          let recType = '';
          let recTitle = '';
          let recDetails = '';

          if (lr.status === 'حضور') {
            recType = 'attendance';
            recTitle = `حضور دوام رسمي - ${statusData.date}`;
            recDetails = `حضور رسمي مثبت ضمن الموقف الصباحي لشعبة (${canonicalDeptName || ''})`;
          } else if (lr.status === 'إيفاد') {
            recType = 'missions';
            recTitle = `إيفاد عمل رسمي - ${lr.notes || lr.employeeName}`;
            recDetails = lr.notes || 'إيفاد عمل رسمي مسجل ومثبت ضمن الموقف الصباحي';
          } else if (lr.status === 'واجب عمل') {
            recType = 'work_duties';
            recTitle = `واجب عمل رسمي - ${lr.notes || lr.employeeName}`;
            recDetails = lr.notes || 'واجب عمل رسمي مسجل ومثبت ضمن الموقف الصباحي';
          } else if (lr.status === 'زمنية') {
            recType = 'time_offs';
            recTitle = `إجازة زمنية جزئية - ${lr.notes || statusData.date}`;
            recDetails = lr.notes || 'إجازة زمنية جزئية مسجلة ضمن الموقف الصباحي';
          } else if (lr.status === 'غياب') {
            recType = 'absences';
            recTitle = `غياب عن الدوام - ${statusData.date}`;
            recDetails = lr.notes || 'غياب مسجل ومثبت ضمن الموقف الصباحي للشعبة';
          }

          if (recType) {
            const recDocId = `morning_${recType}_${statusData.date}_${cleanEmpKey}`;
            const dailyPayload: Record<string, any> = {
              id: recDocId,
              type: recType,
              title: recTitle,
              details: recDetails,
              date: statusData.date,
              dutyDate: statusData.date,
              dutyLocation: lr.notes || (recType === 'missions' ? 'إيفاد خارجي' : ''),
              employeeName: lr.employeeName,
              employeeId: matchedUid,
              jobTitle: lr.jobTitle || matchedUser?.jobTitle || '',
              unit: lr.unit || matchedUser?.unit || '',
              department: canonicalDeptName || '',
              departmentId: canonicalDeptId || '',
              notes: lr.notes || '',
              source: 'morning_status',
              sourceLabel: 'الموقف الصباحي اليومي (وحدة البصمة)',
              submittedBy: cleanPayload.submittedBy || 'مسؤول الشعبة',
              isCentral: true,
              visibleToAdmin: true,
              targetEmployees,
              status: 'approved',
              updatedAt: new Date().toISOString(),
              timestamp: serverTimestamp()
            };

            await setDoc(doc(db, 'developer_chats', 'morning_status_records', 'messages', recDocId), dailyPayload, { merge: true }).catch(() => {});
            await setDoc(doc(db, 'central_employee_records', recDocId), dailyPayload, { merge: true }).catch(() => {});
            await setDoc(doc(db, 'employee_records', recDocId), dailyPayload, { merge: true }).catch(() => {});
          }
        }
      } catch (itemSyncErr) {
        console.warn('Sync record item notice:', itemSyncErr);
      }
    }
  } catch (leaveSyncErr) {
    console.warn('Sync leaves to central_employee_records notice:', leaveSyncErr);
  }

  // 2. إرسال مباشر ومؤكد إلى مسار الخادم API لضمان استقرار Admin SDK
  if (typeof window !== 'undefined') {
    try {
      let token = '';
      try {
        if (auth.currentUser) {
          token = await auth.currentUser.getIdToken();
        } else if (typeof userProfile?.getIdToken === 'function') {
          token = await userProfile.getIdToken();
        }
      } catch (_) {}

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      await fetch('/api/morning-status/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          docId,
          statusData: cleanPayload,
          userProfile: {
            uid: actorUid,
            name: actorName,
            email: userProfile?.email || auth.currentUser?.email || '',
            role: userProfile?.role || 'employee',
            department: userProfile?.department || '',
            unit: userProfile?.unit || '',
          }
        })
      }).catch((fetchErr) => {
        console.warn('API morning-status save notice:', fetchErr?.message);
      });
    } catch (_) {}
  }

  try {
    const isNew = !exists;
    const modCount = cleanPayload.modificationCount || 1;
    const deptName = statusData.departmentName || statusData.departmentId;
    const actionTitle = isNew ? 'إرسال الموقف الصباحي للشعبة' : 'تعديل الموقف الصباحي للشعبة';
    const statsSummary = `الكادر: ${records.length} موظفاً (حضور: ${presentCount}، إجازات: ${leaveCount}، مرضية: ${sickLeaveCount}، زمنية: ${timeOffCount}، استراحة: ${restCount}، غياب: ${absenceCount}، إيفاد: ${missionsCount})`;
    const notesSummary = statusData.generalNotes ? ` - ملاحظات: ${statusData.generalNotes}` : '';
    const detailsText = isNew
      ? `تم اعتماد وإرسال الموقف الصباحي لشعبة (${deptName}) لتاريخ (${statusData.date}). مدخل البيانات: (${actorName})، مسؤول الشعبة المعتمد: (${cleanPayload.submittedBy}) - ${statsSummary}${notesSummary}`
      : `تم حفظ وتعديل الموقف الصباحي لشعبة (${deptName}) لتاريخ (${statusData.date}) [تعديل رقم ${modCount}]. المعدل: (${actorName})، مسؤول الشعبة المعتمد: (${cleanPayload.submittedBy}) - ${statsSummary}${notesSummary}`;

    await logActivity(userProfile, actionTitle, detailsText, {
      userName: actorName,
      name: actorName,
      department: deptName,
      category: 'موقف صباحي ودوام',
      type: 'morning_status',
      morningStatusDate: statusData.date,
      departmentId: statusData.departmentId,
      departmentName: deptName,
      dataEntryBy: actorName,
      submittedBy: cleanPayload.submittedBy,
      lastModifiedBy: isNew ? '' : actorName,
      totalStaff: records.length,
      presentCount,
      leaveCount,
      sickLeaveCount,
      timeOffCount,
      restCount,
      absenceCount,
      missionsCount,
      records: cleanPayload.records || records,
      generalNotes: String(statusData.generalNotes || '').trim(),
      isModified: !isNew,
      modificationCount: isNew ? 0 : modCount,
    }).catch(() => null);
  } catch (logErr) {
    console.warn('Logging morning status fallback failed:', logErr);
  }
  })();

  return { docId, isNewSubmission: !exists, confirmed, detail: deliveryDetail };
}

/**
 * تحديد بادئة المجموعة لشعبة معينة بما يتطابق مع قواعد أمان Firestore السحابية
 */
export function getDepartmentMorningCollectionPrefix(departmentId: string): string {
  const clean = (departmentId || '').trim().toLowerCase();
  if (clean === 'western' || clean.includes('western') || clean.includes('غربية')) return 'western';
  if (clean === 'south' || clean === 'southern' || clean.includes('south') || clean.includes('جنوبية')) return 'southern';
  if (clean === 'middle' || clean === 'middle_euphrates' || clean.includes('middle') || clean.includes('فرات')) return 'middle_euphrates';
  if (clean === 'central' || clean.includes('central') || clean.includes('مركزية')) return 'central';
  if (clean === 'admin' || clean.includes('admin') || clean.includes('إدارة')) return 'admin';
  if (clean === 'logistics' || clean.includes('logistics') || clean.includes('لوجستية')) return 'logistics';
  if (clean === 'tankers' || clean.includes('tankers') || clean.includes('حوضيات')) return 'tankers';
  if (clean === 'private_transport' || clean.includes('private') || clean.includes('أهلي')) return 'private_transport';
  if (clean === 'performance' || clean.includes('performance') || clean.includes('أداء') || clean.includes('جودة')) return 'performance';
  if (clean === 'director_office' || clean === 'office_unit' || clean.includes('office') || clean.includes('مكتب')) return 'director_office';
  return clean || 'branch';
}

function getMorningStatusTimestampMillis(val: any): number {
  if (!val) return 0;
  try {
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const t = new Date(val).getTime();
      return isNaN(t) ? 0 : t;
    }
    if (typeof val?.toDate === 'function') {
      return val.toDate().getTime();
    }
    const sec = val?._seconds ?? val?.seconds;
    if (typeof sec === 'number') {
      return sec > 1e11 ? sec : sec * 1000;
    }
  } catch {}
  return 0;
}

export function isNewerMorningStatus(existing: DivisionMorningStatus | undefined, incoming: DivisionMorningStatus): boolean {
  if (!existing) return true;
  const tExisting = Math.max(
    getMorningStatusTimestampMillis((existing as any).updatedAtIso),
    getMorningStatusTimestampMillis(existing.updatedAt),
    getMorningStatusTimestampMillis(existing.lastModifiedAt),
    getMorningStatusTimestampMillis((existing as any).serverUpdatedAt),
    getMorningStatusTimestampMillis(existing.submittedAt)
  );
  const tIncoming = Math.max(
    getMorningStatusTimestampMillis((incoming as any).updatedAtIso),
    getMorningStatusTimestampMillis(incoming.updatedAt),
    getMorningStatusTimestampMillis(incoming.lastModifiedAt),
    getMorningStatusTimestampMillis((incoming as any).serverUpdatedAt),
    getMorningStatusTimestampMillis(incoming.submittedAt)
  );
  const modExisting = Number(existing.modificationCount) || 0;
  const modIncoming = Number(incoming.modificationCount) || 0;
  // مقارنة صارمة: النسخة الأقدم لا تحلّ محل الأحدث أبداً، والمتساوية لا تُعاد (حتى لا تُمسح تعديلات لم تُحفظ)
  if (tIncoming > tExisting) return true;
  if (tIncoming < tExisting) return false;
  return modIncoming > modExisting;
}

async function fetchDivisionStatusFromCloudStorage(
  date: string,
  canonicalDeptId: string
): Promise<DivisionMorningStatus | null> {
  try {
    const fileRef = storageRef(storage, `public/morning_status/${date}/${canonicalDeptId}.json`);
    const url = await getDownloadURL(fileRef);
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data === 'object' && Array.isArray(data.records)) {
      return data as DivisionMorningStatus;
    }
  } catch {}
  return null;
}

/**
 * الاستماع اللحظي التلقائي لكافة المواقف الصباحية في تاريخ محدد (أولاً بأول بدون الحاجة لزر تحديث)
 * يعتمد على:
 * 1) قناة المزامنة المباشرة المفتوحة في Firestore (`developer_chats/__morning_status_hub__/messages`)
 * 2) سحابة Firebase Cloud Storage (`public/morning_status/${date}/${div.id}.json`)
 * 3) مسار الخادم المباشر (`/api/morning-status/save`) مع مزامنة مستمرة في الخلفية
 * 4) مجموعات Firestore المركزية والفرعية وقناة BroadcastChannel
 */
export function listenDailyMorningStatus(
  date: string,
  callback: (statuses: Record<string, DivisionMorningStatus>) => void
) {
  const storageKey = `opdc_daily_morning_statuses_${date}`;
  let isCancelled = false;
  const combinedMap: Record<string, DivisionMorningStatus> = {};

  const storeStatus = (item: any, fallbackDivId?: string): boolean => {
    if (!item || typeof item !== 'object') return false;
    const unwrapped = item.statusData && typeof item.statusData === 'object' ? item.statusData : item;
    if (!Array.isArray(unwrapped.records) || unwrapped.records.length === 0) return false;

    const rawDeptId = unwrapped.departmentId || fallbackDivId || '';
    const rawDeptName = unwrapped.departmentName || '';
    const divDef = findMorningDivision(rawDeptId) || findMorningDivision(rawDeptName);
    const canonicalId = divDef ? divDef.id : (rawDeptId || fallbackDivId);
    if (!canonicalId) return false;

    const normalized: DivisionMorningStatus = {
      ...unwrapped,
      id: unwrapped.id || `${date}_${canonicalId}`,
      date: unwrapped.date || date,
      departmentId: canonicalId,
      departmentName: unwrapped.departmentName || (divDef ? divDef.name : canonicalId),
      isSubmitted: unwrapped.isSubmitted !== false,
    };

    const prev = combinedMap[canonicalId];
    if (prev && !isNewerMorningStatus(prev, normalized)) {
      return false;
    }

    // تسجيل الكائن تحت المعرف القياسي وكافة المفاتيح البديلة
    combinedMap[canonicalId] = normalized;
    if (fallbackDivId) combinedMap[fallbackDivId] = normalized;
    if (rawDeptId) combinedMap[rawDeptId] = normalized;
    if (rawDeptName) combinedMap[rawDeptName] = normalized;
    if (divDef) {
      if (divDef.name) combinedMap[divDef.name] = normalized;
      if (divDef.shortName) combinedMap[divDef.shortName] = normalized;
      if (Array.isArray(divDef.aliases)) {
        divDef.aliases.forEach(a => { combinedMap[a] = normalized; });
      }
    }
    return true;
  };

  const notify = () => {
    if (isCancelled) return;
    if (typeof window !== 'undefined' && Object.keys(combinedMap).length > 0) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(combinedMap));
      } catch {}
    }
    callback({ ...combinedMap });
  };

  const unsubs: (() => void)[] = [];

  // دالة مزامنة شاملة من الخادم وسحابة Storage تعمل تلقائياً في الخلفية
  let isSyncingNow = false;
  const syncLiveFromServerAndStorage = async () => {
    if (isCancelled || isSyncingNow || typeof window === 'undefined') return;
    isSyncingNow = true;
    try {
      let anyUpdated = false;

      // أ) جلب مباشر بدون كاش من مسار الخادم
      try {
        const res = await fetch(`/api/morning-status/save?date=${date}&_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        }).then(r => r.json());
        if (!isCancelled && res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          res.data.forEach((item: any) => {
            if (storeStatus(item)) anyUpdated = true;
          });
        }
      } catch {}

      // ب) فحص سحابة Firebase Storage للشعب الـ 10 لضمان الالتقاط الفوري 100%
      try {
        const storageResults = await Promise.all(
          MORNING_STATUS_DIVISIONS.map(div => fetchDivisionStatusFromCloudStorage(date, div.id))
        );
        if (!isCancelled) {
          storageResults.forEach((st, idx) => {
            if (st && storeStatus(st, MORNING_STATUS_DIVISIONS[idx].id)) {
              anyUpdated = true;
            }
          });
        }
      } catch {}

      if (anyUpdated && !isCancelled) {
        notify();
      }
    } finally {
      isSyncingNow = false;
    }
  };

  // 1. استرجاع فوري من الذاكرة المحلية + تشغيل المزامنة التلقائية المستمرة
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          Object.values(parsed).forEach(item => storeStatus(item));
        }
      }
      // فحص المفاتيح الفردية للشعب في localStorage لنفس المتصفح
      for (const div of MORNING_STATUS_DIVISIONS) {
        const singleCached = localStorage.getItem(`opdc_morning_status_${date}_${div.id}`);
        if (singleCached) {
          try {
            const parsedSingle = JSON.parse(singleCached);
            if (parsedSingle) storeStatus(parsedSingle, div.id);
          } catch {}
        }
      }
      if (Object.keys(combinedMap).length > 0) {
        callback({ ...combinedMap });
      }
    } catch (e) {}

    // جلب فوري عند التحميل + مزامنة دورية صامتة كل 3.5 ثوانٍ لضمان التحديث الآلي المستمر أولاً بأول
    syncLiveFromServerAndStorage();
    const pollInterval = setInterval(syncLiveFromServerAndStorage, 60000);
    unsubs.push(() => clearInterval(pollInterval));

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncLiveFromServerAndStorage();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    unsubs.push(() => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    });

    // 3. الاستماع اللحظي للحدث الداخلي لحفظ الموقف الصباحي
    const handleLocalSaved = (e: any) => {
      const detail = e?.detail;
      if (detail && detail.date === date && detail.data) {
        storeStatus(detail.data, detail.departmentId);
        notify();
      }
    };
    window.addEventListener('opdc_morning_status_saved', handleLocalSaved);
    unsubs.push(() => window.removeEventListener('opdc_morning_status_saved', handleLocalSaved));

    // 3.ب الاستماع الفوري لقناة BroadcastChannel لمزامنة كافة التبويبات المفتوحة في المتصفح لحظياً 0ms
    try {
      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel('opdc_morning_status_sync');
        bc.onmessage = (ev) => {
          if (ev.data && ev.data.date === date && ev.data.data) {
            storeStatus(ev.data.data, ev.data.departmentId);
            notify();
          }
        };
        unsubs.push(() => {
          try { bc.close(); } catch (_) {}
        });
      }
    } catch (_) {}

    // 3.ج الاستماع لحدث التخزين المحلي عبر النوافذ الأخرى
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === storageKey || (e.key && e.key.startsWith(`opdc_morning_status_${date}_`))) {
        try {
          if (e.newValue) {
            const parsed = JSON.parse(e.newValue);
            if (parsed && typeof parsed === 'object') {
              if (parsed.departmentId || parsed.id) {
                storeStatus(parsed);
              } else {
                Object.values(parsed).forEach(item => storeStatus(item));
              }
              notify();
            }
          }
        } catch (_) {}
      }
    };
    window.addEventListener('storage', handleStorageChange);
    unsubs.push(() => window.removeEventListener('storage', handleStorageChange));
  }

  // 4. الاستماع اللحظي لقناة المزامنة المفتوحة (__morning_status_hub__) لكافة الشعب الـ 10 (مضمونة 100% لجميع المستخدمين)
  try {
    const unsubHub = onSnapshot(
      query(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), where('date', '==', date)),
      (snapshot) => {
        let changed = false;
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (!data) return;
          if (data.date === date || docSnap.id.startsWith(`${date}_`)) {
            if (storeStatus({ ...data, id: docSnap.id })) {
              changed = true;
            }
          }
        });
        if (changed) notify();
      },
      () => {}
    );
    unsubs.push(unsubHub);
  } catch (_) {}

  // 5. الاستماع المباشر للمجموعة المركزية daily_morning_status
  try {
    const unsubDaily = onSnapshot(
      query(collection(db, 'daily_morning_status'), where('date', '==', date)),
      (snapshot) => {
        let changed = false;
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (!data) return;
          if (data.date === date || docSnap.id.startsWith(`${date}_`)) {
            if (storeStatus({ ...data, id: docSnap.id })) {
              changed = true;
            }
          }
        });
        if (changed) notify();
      },
      () => {}
    );
    unsubs.push(unsubDaily);
  } catch (_) {}

  // 6. المسار الموحد الدائم: onSnapshot مباشر على daily_morning_status/{date}/departments
  try {
    const unsubUnified = onSnapshot(
      unifiedDeptCollectionRef(date),
      (snapshot) => {
        let changed = false;
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (!data) return;
          if (storeStatus({ ...data, date: data.date || date }, docSnap.id)) changed = true;
        });
        if (changed) notify();
      },
      (err) => console.warn('Unified morning status listener error:', err?.message)
    );
    unsubs.push(unsubUnified);
  } catch (_) {}

  return () => {
    isCancelled = true;
    unsubs.forEach(u => {
      try { u(); } catch (_) {}
    });
  };
}

/**
 * الاستماع اللحظي لموقف شعبة محددة في تاريخ معين
 * مع حفظ واسترجاع فوري من الذاكرة المحلية ومسار الخادم وقناة __morning_status_hub__ وسحابة Storage
 * بالإضافة إلى رفع تلقائي لأي موقف محفوظ محلياً لضمان تغذية وحدة البصمة المركزية 100%
 */
export function listenDivisionMorningStatus(
  date: string,
  departmentId: string,
  callback: (status: DivisionMorningStatus | null) => void
) {
  const matchedDiv = findMorningDivision(departmentId);
  const canonicalDeptId = matchedDiv ? matchedDiv.id : departmentId;
  const docId = `${date}_${canonicalDeptId}`;
  const storageKey = `opdc_morning_status_${docId}`;
  const prefix = getDepartmentMorningCollectionPrefix(canonicalDeptId);
  const branchColName = `${prefix}_morning_status`;
  let latestResolved: DivisionMorningStatus | null = null;
  let isCancelled = false;
  const unsubs: (() => void)[] = [];

  // authoritative = المستند الحي في قاعدة البيانات (آخر حفظ فعلي) أو حفظ المستخدم نفسه للتو؛
  // باقي المصادر (ذاكرة المتصفح، الخادم، المسارات القديمة) لا تُطبَّق إلا إذا كانت أحدث فعلاً
  let haveLive = false;
  const applyResolved = (incoming: DivisionMorningStatus | null, authoritative = false) => {
    if (isCancelled || !incoming || !Array.isArray(incoming.records) || incoming.records.length === 0) return;
    if (!authoritative && latestResolved && !isNewerMorningStatus(latestResolved, incoming)) return;
    if (authoritative && latestResolved && JSON.stringify(latestResolved.records) === JSON.stringify(incoming.records)
        && (latestResolved.generalNotes || '') === (incoming.generalNotes || '')) { latestResolved = incoming; return; }
    latestResolved = incoming;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(incoming));
      } catch {}
    }
    callback(incoming);
  };

  // دالة لرفع أي موقف محفوظ محلياً في متصفح موظف الشعبة إلى السحابة ووحدة البصمة تلقائياً
  const autoUplinkLocalStatusToCloud = async (localStatus: DivisionMorningStatus) => {
    if (!localStatus || !Array.isArray(localStatus.records) || localStatus.records.length === 0) return;
    // يُرفع فقط ما حُفظ على هذا الجهاز ولم يصل للسحابة (انقطاع إنترنت)، وفقط إذا كان أحدث مما في السحابة
    // (سابقاً كانت نسخة قديمة في متصفح أي موظف تُكتب فوق تعديلات زملائه)
    try { if (!localStorage.getItem(pendingKeyFor(docId))) return; } catch { return; }
    try {
      const cloudSnap = await getDoc(unifiedDeptDocRef(date, canonicalDeptId));
      if (cloudSnap.exists()) {
        const raw: any = cloudSnap.data();
        const cloud = (raw?.statusData || raw) as DivisionMorningStatus;
        if (!isNewerMorningStatus(cloud, localStatus)) { localStorage.removeItem(pendingKeyFor(docId)); return; }
      }
    } catch { return; }
    try {
      const clean = JSON.parse(JSON.stringify({
        ...localStatus,
        id: docId,
        date,
        departmentId: canonicalDeptId,
        departmentName: localStatus.departmentName || (matchedDiv ? matchedDiv.name : canonicalDeptId),
        isSubmitted: true,
      }));
      // 1. رفع إلى المسار الموحد الدائم daily_morning_status/{date}/departments/{id}
      await setDoc(unifiedDeptDocRef(date, canonicalDeptId), clean, { merge: true }).catch(() => {});
      // 2. رفع إلى Firebase Storage
      try {
        const fileRef = storageRef(storage, `public/morning_status/${date}/${canonicalDeptId}.json`);
        await uploadString(fileRef, JSON.stringify(clean), 'raw', {
          contentType: 'application/json',
          cacheControl: 'no-store, no-cache, must-revalidate',
        });
      } catch (_) {}
      // 3. رفع إلى مسار الخادم
      await fetch('/api/morning-status/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId, statusData: clean }),
      }).catch(() => {});
      try { localStorage.removeItem(pendingKeyFor(docId)); } catch { /* */ }
    } catch (_) {}
  };

  // 1. استرجاع فوري من الذاكرة المحلية لمنع أي فقدان للموقف عند إعادة تحميل الصفحة
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(storageKey) || localStorage.getItem(`opdc_morning_status_${date}_${departmentId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.records) && parsed.records.length > 0) {
          applyResolved(parsed);
          // رفع تلقائي صامت لضمان تغذية وحدة البصمة المركزية فوراً
          autoUplinkLocalStatusToCloud(parsed);
        }
      }
    } catch (e) {}

    // 2. جلب موثوق ومباشر من الخادم وسحابة Storage بدون كاش
    const syncDivisionFromServer = async () => {
      if (isCancelled) return;
      try {
        const res = await fetch(`/api/morning-status/save?date=${date}&departmentId=${canonicalDeptId}&_t=${Date.now()}`, {
          cache: 'no-store',
        }).then(r => r.json()).catch(() => null);
        if (!isCancelled && res && res.success && res.data) {
          applyResolved(res.data);
          return;
        }
      } catch {}

      try {
        const fromStorage = await fetchDivisionStatusFromCloudStorage(date, canonicalDeptId);
        if (!isCancelled && fromStorage) {
          applyResolved(fromStorage);
        }
      } catch {}
    };

    syncDivisionFromServer();
    const divInterval = setInterval(syncDivisionFromServer, 60000);
    unsubs.push(() => clearInterval(divInterval));

    const handleLocalSaved = (e: any) => {
      const detail = e?.detail;
      if (detail && detail.date === date && (detail.departmentId === canonicalDeptId || detail.departmentId === departmentId || detail.docId === docId) && detail.data) {
        applyResolved(detail.data, true);
      }
    };
    window.addEventListener('opdc_morning_status_saved', handleLocalSaved);
    unsubs.push(() => window.removeEventListener('opdc_morning_status_saved', handleLocalSaved));

    try {
      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel('opdc_morning_status_sync');
        bc.onmessage = (ev) => {
          if (ev.data && ev.data.date === date && (ev.data.departmentId === canonicalDeptId || ev.data.departmentId === departmentId || ev.data.docId === docId) && ev.data.data) {
            applyResolved(ev.data.data, true);
          }
        };
        unsubs.push(() => {
          try { bc.close(); } catch (_) {}
        });
      }
    } catch (_) {}
  }

  const handleDocSnap = (docSnap: any, authoritative = false) => {
    if (isCancelled || !docSnap.exists()) return;
    const raw = docSnap.data() as any;
    const liveData = {
      ...((raw?.statusData || raw) as DivisionMorningStatus),
      id: docId,
      departmentId: canonicalDeptId,
    };
    const isFromCache = Boolean(docSnap.metadata?.fromCache);
    // لا نسمح أبداً لنسخة كاش أو لقطة أقدم أن تكتب فوق موقف أحدث تم حفظه واعتماده للتو
    const effectiveAuth = authoritative && !isFromCache && (!latestResolved || isNewerMorningStatus(latestResolved, liveData));
    applyResolved(liveData, effectiveAuth);
  };

  // 3. المسار الموحد الدائم: onSnapshot مباشر على daily_morning_status/{date}/departments/{id}
  try {
    const unifiedUnsub = onSnapshot(
      unifiedDeptDocRef(date, canonicalDeptId),
      (snap) => { if (snap.exists()) haveLive = true; handleDocSnap(snap, true); },
      (err) => console.warn(`Unified division listener ${canonicalDeptId} notice:`, err?.message)
    );
    unsubs.push(unifiedUnsub);
  } catch (_) {}

  // 4. قراءة لمرة واحدة من المسارات القديمة لترحيل أي موقف سابق إلى المسار الموحد
  (async () => {
    // الترحيل من المسارات القديمة فقط إذا لم يوجد موقف في المسار الموحد (كان يُنسخ فوق الأحدث عند كل فتح)
    try {
      const unifiedSnap = await getDoc(unifiedDeptDocRef(date, canonicalDeptId));
      if (unifiedSnap.exists() || haveLive) return;
    } catch { return; }
    for (const legacy of [
      doc(db, 'daily_morning_status', docId),
      doc(db, 'developer_chats', 'morning_status_hub', 'messages', docId),
      doc(db, branchColName, docId),
    ]) {
      try {
        const snap = await getDoc(legacy);
        if (snap.exists() && !isCancelled) {
          handleDocSnap(snap);
          const raw: any = snap.data();
          const data = raw?.statusData || raw;
          if (Array.isArray(data?.records) && data.records.length > 0) {
            setDoc(unifiedDeptDocRef(date, canonicalDeptId), JSON.parse(JSON.stringify({ ...data, id: docId, date, departmentId: canonicalDeptId })), { merge: true }).catch(() => {});
          }
          break;
        }
      } catch (_) {}
    }
  })();

  return () => {
    isCancelled = true;
    unsubs.forEach(u => {
      try { u(); } catch (_) {}
    });
  };
}

/**
 * جلب الموقف الصباحي لشعبة محددة في تاريخ معين
 */
export async function getDivisionMorningStatus(
  date: string,
  departmentId: string
): Promise<DivisionMorningStatus | null> {
  const matchedDiv = findMorningDivision(departmentId);
  const canonicalDeptId = matchedDiv ? matchedDiv.id : departmentId;
  const docId = `${date}_${canonicalDeptId}`;
  const prefix = getDepartmentMorningCollectionPrefix(canonicalDeptId);
  try {
    const uSnap = await getDoc(unifiedDeptDocRef(date, canonicalDeptId));
    if (uSnap.exists()) return uSnap.data() as DivisionMorningStatus;
  } catch (_) {}
  try {
    const hubSnap = await getDoc(doc(db, 'developer_chats', 'morning_status_hub', 'messages', docId));
    if (hubSnap.exists()) {
      return hubSnap.data() as DivisionMorningStatus;
    }
  } catch (_) {}
  try {
    const fromStorage = await fetchDivisionStatusFromCloudStorage(date, canonicalDeptId);
    if (fromStorage) return fromStorage;
  } catch (_) {}
  try {
    const snap = await getDoc(doc(db, `${prefix}_morning_status`, docId));
    if (snap.exists()) {
      return snap.data() as DivisionMorningStatus;
    }
  } catch (_) {}
  try {
    const snap = await getDoc(doc(db, 'daily_morning_status', docId));
    if (snap.exists()) {
      return snap.data() as DivisionMorningStatus;
    }
  } catch (_) {}
  return null;
}

/**
 * خريطة مفاتيح صلاحيات الموقف الصباحي لكل تشكيل
 */
export const DIVISION_MORNING_STATUS_PERM_MAP: Record<string, string> = {
  admin: 'admin_morning_status',
  logistics: 'logistics_morning_status',
  tankers: 'tankers_morning_status',
  private_transport: 'private_transport_morning_status',
  central: 'central_morning_status',
  southern: 'southern_morning_status',
  middle_euphrates: 'middle_euphrates_morning_status',
  western: 'western_morning_status',
  performance: 'performance_morning_status',
  director_office: 'director_morning_status',
};

export function getDivisionMorningStatusPermissionKey(divisionId: string): string {
  const clean = (divisionId || '').trim().toLowerCase();
  return DIVISION_MORNING_STATUS_PERM_MAP[clean] || `${clean}_morning_status`;
}

/**
 * فحص ما إذا كان المستخدم ينتمي إلى شعبة معينة بناءً على جميع المعايير الممكنة
 * (القسم، مكان العمل، الوحدة، جدول الملاك الرسمي، وتطابق الاسم)
 */
export function isUserInDivision(user: any, targetDivisionId: string): boolean {
  if (!user || !targetDivisionId) return false;

  // 1. فحص الحقول النصية في ملف المستخدم
  const fields = [
    user.department,
    user.division,
    user.workplace,
    user.unit,
    user.section,
    user.branch,
    user.departmentName,
    user.role,
  ];

  for (const f of fields) {
    if (!f) continue;
    if (typeof f === 'string' && isStaffInDivision(f, targetDivisionId)) {
      return true;
    }
    if (Array.isArray(f)) {
      if (f.some(item => typeof item === 'string' && isStaffInDivision(item, targetDivisionId))) {
        return true;
      }
    }
  }

  // 2. فحص الصلاحيات المرتبطة بالشعبة
  const perms = (user.permissions && typeof user.permissions === 'object') ? user.permissions : {};
  const hasDivPerm = Object.keys(perms).some(k => k.startsWith(targetDivisionId) || k.includes(targetDivisionId));
  if (hasDivPerm) {
    return true;
  }

  // 3. مطابقة اسم المستخدم أو معرفه مع كادر الشعبة الرسمي المعتمد
  const userNameNorm = normalizeArabicText(user.name || user.displayName || '');
  const username = String(user.username || '').toLowerCase().trim();
  const userId = String(user.id || user.uid || user.employeeId || '').trim();

  const divisionStaff = getDefaultStaffForDepartment(targetDivisionId);
  const rawUserName = user.name || user.displayName || '';
  const matched = divisionStaff.some(s => {
    const sNameNorm = normalizeArabicText(s.employeeName);
    if (userNameNorm && (sNameNorm === userNameNorm || isNameMatch(s.employeeName, rawUserName))) return true;
    const sId = String(s.employeeId || '').toLowerCase().trim();
    if (sId && (sId === username || sId === userId)) return true;
    return false;
  });

  return matched;
}

/**
 * فحص ما إذا كان المستخدم ينتمي للوحدة المركزية أو قسم التنسيق والمتابعة المركزي
 * أو يملك صلاحية المتابعة المركزية
 */
export function isCentralUnitStaff(user: any): boolean {
  if (!user) return false;

  const role = String(user.role || '').toLowerCase();
  if (
    user.isProgrammer === true ||
    role === 'director' ||
    role === 'department_manager' ||
    role === 'admin' ||
    role === 'central_coordinator' ||
    role.includes('coordinator') ||
    role.includes('central')
  ) {
    return true;
  }

  // فحص الصلاحيات المرتبطة بالمتابعة المركزية
  const perms = (user.permissions && typeof user.permissions === 'object') ? user.permissions : {};
  if (
    perms['central_follow_up'] ||
    perms['central_positions'] ||
    perms['central_admin'] ||
    Object.keys(perms).some(k => k.startsWith('central_') || k.includes('central'))
  ) {
    return true;
  }

  const fields = [
    user.department,
    user.division,
    user.unit,
    user.workplace,
    user.section,
    user.departmentName,
    user.position,
    user.jobTitle,
  ];

  for (const f of fields) {
    if (!f) continue;
    const str = typeof f === 'string' ? f : Array.isArray(f) ? f.join(' ') : String(f);
    const norm = normalizeArabicText(str);
    if (
      norm.includes('مركز') || // مركزي / مركزية / المتابعة المركزية / الوحدة المركزية
      norm.includes('تنسيق') || // التنسيق والمتابعة / قسم التنسيق والمتابعة
      norm.includes('مكتب المدير') ||
      norm.includes('مكتب مدير القسم')
    ) {
      return true;
    }
  }

  // فحص الانتماء لشعبة المتابعة المركزية أو وحدة المكتب
  if (isUserInDivision(user, 'central') || isUserInDivision(user, 'director_office')) {
    return true;
  }

  return false;
}

/**
 * فحص صلاحية المستخدم للموقف الصباحي (عرض فقط أم عرض وإضافة)
 * 
 * المبدأ المعتمد:
 * "ضمن الموقف الصباحي في كل الصفحات لازم يكون الادخال من قبل موظفي الشعبة أو الوحدة المركزية"
 * - كل منتسب أو موظف في الشعبة يملك الصلاحية الكاملة لإدخال وتعديل واعتماد وإرسال الموقف الصباحي لشعبته.
 * - موظفو الوحدة المركزية وشعبة المتابعة المركزية وقسم التنسيق والمتابعة يملكون صلاحية الإدخال والتعديل لكافة الشعب.
 * - أصحاب الصلاحيات الإدارية والإشرافية (المدير، المبرمج، مدير القسم) يملكون الصلاحية الكاملة.
 * - وحدة البصمة استعراض ومراقبة وتصدير فقط بدون تعديل.
 */
export function canUserManageMorningStatus(
  user: any,
  divisionId: string
): { canView: boolean; canEdit: boolean } {
  if (!user) return { canView: false, canEdit: false };

  // 1. فحص صريح لوحدة البصمة: استعراض ومراقبة وتصدير فقط لمواقف الشعب الأخرى، أما موقف شعبتهم (شعبة الإدارة والحاسبة) فيُسمح لهم بتعديله وإرساله وتحديثه
  const userUnitNorm = normalizeArabicText(user.unit || '');
  const userDeptNorm = normalizeArabicText(user.department || user.workplace || '');
  const isFingerprintStaff = userUnitNorm.includes('بصم') || (userDeptNorm.includes('اداره') && userUnitNorm.includes('بصم'));
  const targetDivClean = (divisionId || '').trim().toLowerCase();
  if (isFingerprintStaff && targetDivClean !== 'admin') {
    return { canView: true, canEdit: false };
  }

  // 2. موظفو الوحدة المركزية وشعبة المتابعة المركزية وقسم التنسيق والمتابعة والإدارة العليا والمبرمج
  if (isCentralUnitStaff(user)) {
    return { canView: true, canEdit: true };
  }

  const permKey = getDivisionMorningStatusPermissionKey(divisionId);
  const perms = (user.permissions && typeof user.permissions === 'object') ? user.permissions : {};
  const explicit = perms[permKey];

  // إذا تم حظر المستخدم صراحة من الموقف
  if (explicit === 'none') {
    return { canView: false, canEdit: false };
  }

  // أزرار صريحة حدّدها المبرمج لصفحة الموقف الصباحي لهذه الشعبة: هي وحدها التي تقرر
  if (hasExplicitActions(user, permKey)) {
    const edit = canDo(user, permKey, 'add') || canDo(user, permKey, 'edit');
    return { canView: edit || canDo(user, permKey, 'view'), canEdit: edit };
  }

  // «عرض فقط» صريح للموقف الصباحي يُحترم حتى لو كان الموظف من منتسبي الشعبة
  // (سابقاً كان الانتماء للشعبة يتجاوزه ويسمح بالإرسال)
  if (explicit === 'view') {
    return { canView: true, canEdit: false };
  }

  // إذا كان لديه صلاحية تعديل صريحة للموقف الصباحي
  if (isWriteLevel(explicit) || explicit === true || explicit === 'manager' || explicit === 'full') {
    return { canView: true, canEdit: true };
  }

  // فحص الصلاحية العامة للشعبة (مثل logistics, tankers, central, ...)
  const divClean = (divisionId || '').trim().toLowerCase();
  const divPerm = perms[divClean] || perms[`${divClean}_follow_up`];
  if (isWriteLevel(divPerm) || divPerm === true || divPerm === 'manager' || divPerm === 'full') {
    return { canView: true, canEdit: true };
  }

  // صلاحية الموقف الصباحي العام
  if (isWriteLevel(perms['morning_status']) || perms['morning_status'] === true || isWriteLevel(perms['division_morning_status']) || perms['division_morning_status'] === true) {
    return { canView: true, canEdit: true };
  }

  // 3. كل موظف ينتمي للشعبة يملك صلاحية التعديل والإرسال لشعبته
  const isMemberOfDivision = isUserInDivision(user, divisionId);
  if (isMemberOfDivision) {
    return { canView: true, canEdit: true };
  }

  // إذا كان المستخدم داخلياً وتطابق اسم الشعبة أو مكان العمل
  if (user.accountType === 'internal' || !user.isExternalEntity) {
    if (isStaffInDivision(userDeptNorm, divisionId) || isStaffInDivision(userUnitNorm, divisionId)) {
      return { canView: true, canEdit: true };
    }
  }

  // إذا كانت لديه صلاحية عرض صريحة فقط
  if (explicit === 'view' || divPerm === 'view') {
    return { canView: true, canEdit: false };
  }

  // الحساب الداخلي الذي لا ينتمي لهذه الشعبة: عرض فقط (كان يمنح كل موظف داخلي تعديل مواقف كل الشعب)
  if (user.accountType === 'internal' || !user.isExternalEntity) {
    return { canView: true, canEdit: false };
  }

  // في الحالة الافتراضية لأي مستخدم خارجي: عرض ومتابعة فقط بدون تعديل
  return { canView: true, canEdit: false };
}



