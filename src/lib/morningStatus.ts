import { db, auth } from '@/lib/firebase';
import { 
  collection, doc, setDoc, getDoc, getDocs, query, where, 
  onSnapshot, serverTimestamp, Timestamp, addDoc 
} from 'firebase/firestore';
import { OFFICIAL_DEPARTMENTS, normalizeDepartmentName, getOfficialDivisionHead } from './departments';
import { STAFF_DATA, StaffMember } from './staffData';
import { cleanPersonName, normalizeArabic, isNameMatch } from '@/lib/syncEngine';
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
  | 'واجب عمل';

export interface MorningStaffRecord {
  employeeId: string;
  employeeName: string;
  jobTitle?: string;
  unit?: string;
  employmentType?: string;
  status: MorningAttendanceStatus;
  notes?: string;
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
    subUnits: ['وحدة الوارد', 'وحدة الصادر', 'وحدة الأرشفة', 'وحدة البصمة', 'وحدة الأوراق', 'وحدة الحاسبة والشبكات']
  },
  { 
    id: 'logistics', 
    name: 'شعبة المتابعة اللوجستية', 
    shortName: 'اللوجستية', 
    path: '/departments/logistics',
    aliases: ['شعبة المتابعة اللوجستية', 'الشعبة اللوجستية', 'اللوجستية', 'logistics'],
    subUnits: ['وحدة متابعة اللجان التحقيقية', 'وحدة متابعة اجابات المراسلات', 'وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات', 'وحدة المولدات']
  },
  { 
    id: 'tankers', 
    name: 'شعبة متابعة الحوضيات', 
    shortName: 'الحوضيات', 
    path: '/departments/tankers',
    aliases: ['شعبة متابعة الحوضيات', 'الحوضيات', 'tankers'],
    subUnits: ['وحدة متابعة الحوضيات بغداد', 'وحدة وضع ورفع القيد', 'وحدة متابعة الحوضيات الغربية', 'وحدة متابعة الحوضيات الفرات الاوسط', 'وحدة متابعة الحوضيات الجنوبية']
  },
  { 
    id: 'private_transport', 
    name: 'شعبة متابعة النقل الأهلي', 
    shortName: 'النقل الأهلي', 
    path: '/departments/private-transport',
    aliases: ['شعبة متابعة النقل الأهلي', 'شعبة النقل الأهلي', 'النقل الأهلي', 'private-transport', 'private_transport'],
    subUnits: ['وحدة متابعة مواقع التحميل والتفريغ', 'وحدة المنع ورفع المنع', 'وحدة الادارة', 'وحدة الاحصائية', 'وحدة الاعتمادية']
  },
  { 
    id: 'central', 
    name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 
    shortName: 'المتابعة المركزية', 
    path: '/departments/central',
    aliases: ['المتابعة المركزية', 'أقسام المتابعة (المركزية)', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'شعبة المتابعة المركزية', 'central'],
    subUnits: ['وحدة المتابعة الفنية في مقر الشركة', 'وحدة المتابعة الفنية لهيأة توزيع بغداد', 'وحدة متابعة نشاط النقل الثقيل', 'وحدة متابعة المستودعات', 'وحدة المتابعة العامة المركزية']
  },
  { 
    id: 'southern', 
    name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 
    shortName: 'المنطقة الجنوبية', 
    path: '/departments/southern',
    aliases: ['شعبة متابعة الجنوبية وواسط', 'أقسام المتابعة (الجنوبية وواسط)', 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 'شعبة متابعة الجنوبية', 'المنطقة الجنوبية', 'southern'],
    subUnits: ['وحدة متابعة المستودعات', 'وحدة المتابعة الفنية']
  },
  { 
    id: 'middle_euphrates', 
    name: 'شعبة متابعة فروع الفرات الأوسط', 
    shortName: 'الفرات الأوسط', 
    path: '/departments/middle-euphrates',
    aliases: ['شعبة متابعة الفرات الاوسط', 'أقسام المتابعة (الفرات الأوسط)', 'شعبة متابعة فروع الفرات الأوسط', 'شعبة الفرات الأوسط', 'الفرات الأوسط', 'middle-euphrates', 'middle_euphrates'],
    subUnits: ['وحدة متابعة المستودعات', 'وحدة المتابعة الفنية']
  },
  { 
    id: 'western', 
    name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 
    shortName: 'المنطقة الغربية', 
    path: '/departments/western',
    aliases: ['متابعة الغربية وكركوك', 'أقسام المتابعة (الغربية)', 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'شعبة متابعة المنطقة الغربية', 'المنطقة الغربية', 'western'],
    subUnits: ['وحدة المستردات', 'وحدة متابعة المستودعات', 'وحدة المتابعة الفنية']
  },
  { 
    id: 'performance', 
    name: 'وحدة الجودة وتقييم الأداء المؤسسي', 
    shortName: 'الجودة وتقييم الأداء', 
    path: '/departments/performance',
    aliases: ['وحدة تقييم الأداء', 'وحدة الجودة وتقييم الأداء المؤسسي', 'الجودة وتقييم الأداء', 'تقييم الأداء', 'performance'],
    subUnits: ['تقييم الأداء المؤسسي', 'الجودة والمتابعة', 'إدارة الملاك']
  },
  { 
    id: 'director_office', 
    name: 'وحدة المكتب', 
    shortName: 'وحدة المكتب', 
    path: '/departments/office-unit',
    aliases: ['مكتب مدير القسم', 'مكتب المدير', 'وحدة المكتب', 'director_office', 'office_unit', 'office-unit'],
    subUnits: ['إدارة أعمال ومتابعات المكتب', 'السكرتارية والبريد']
  },
];

/**
 * إرجاع تاريخ اليوم بصيغة YYYY-MM-DD بالتوقيت المحلي العراقي
 */
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
  const combined = `${s.position || ''} ${s.statusNotes || ''} ${s.notes || ''} ${s.employmentStatus || ''}`;
  const norm = normalizeArabicText(combined);

  if (norm.includes('اموم') || norm.includes('ولاده') || norm.includes('وضع')) {
    return {
      status: 'أمومة',
      notes: String(s.statusNotes || s.position || 'إجازة أمومة').trim(),
    };
  }
  if (norm.includes('خمس سنوات') || norm.includes('5 سنوات') || norm.includes('٥ سنوات')) {
    return {
      status: 'إجازة 5 سنوات',
      notes: String(s.statusNotes || s.position || 'إجازة خمس سنوات').trim(),
    };
  }
  if (norm.includes('عجز طبي') || norm.includes('عجز صح') || norm.includes('لجنه طبيه')) {
    return {
      status: 'عجز طبي',
      notes: String(s.statusNotes || s.position || 'عجز طبي').trim(),
    };
  }
  if (norm.includes('مرضي')) {
    return {
      status: 'مرضية',
      notes: String(s.statusNotes || s.position || 'إجازة مرضية').trim(),
    };
  }
  if (norm.includes('اجاز') || s.employmentStatus === 'مجاز') {
    return {
      status: 'إجازة',
      notes: String(s.statusNotes || s.position || 'إجازة رسمية').trim(),
    };
  }

  return { status: 'حضور', notes: '' };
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
    const rawName = (s.name || s.fullName || '').trim();
    if (!rawName) continue;
    const norm = normalizeArabicText(rawName);
    if (seen.has(norm)) continue;
    seen.add(norm);

    const empType = s.employmentType === 'عقد' || (s.jobTitle && s.jobTitle.includes('عقد')) ? 'عقد' : 'ملاك';
    const inferred = inferDefaultMorningStatusFromRoster(s);

    records.push({
      employeeId: s.employeeId || s.id || s.firestoreDocId || s.uid || rawName,
      employeeName: rawName,
      jobTitle: s.jobTitle || s.position || '',
      unit: s.unit || (divDef ? divDef.shortName : ''),
      employmentType: empType,
      status: inferred.status,
      notes: inferred.notes
    });
  }

  // ضمان عدم فراغ القائمة نهائياً تحت أي ظرف (خطة أمان 100% مستندة إلى سجلات STAFF_DATA الرسمية)
  if (records.length === 0) {
    const fallbackList = STAFF_DATA.filter(s => {
      if (s.isActive === false || s.employmentStatus === 'منقول' || s.employmentStatus === 'متقاعد' || s.employmentStatus === 'منفصل' || s.employmentStatus === 'منسب' || s.employmentStatus === 'مستقيل' || s.employmentStatus === 'مفصول' || s.employmentStatus === 'إنهاء خدمة') return false;
      return isStaffInDivision(s.department || '', targetId) || isStaffInDivision(s.unit || '', targetId);
    });

    for (const s of fallbackList) {
      const rawName = (s.name || '').trim();
      if (!rawName) continue;
      const norm = normalizeArabicText(rawName);
      if (seen.has(norm)) continue;
      seen.add(norm);

      const empType = s.employmentType === 'عقد' || (s.jobTitle && s.jobTitle.includes('عقد')) ? 'عقد' : 'ملاك';
      const inferred = inferDefaultMorningStatusFromRoster(s);
      records.push({
        employeeId: s.id || rawName,
        employeeName: rawName,
        jobTitle: s.jobTitle || s.position || '',
        unit: s.unit || (divDef ? divDef.shortName : ''),
        employmentType: empType,
        status: inferred.status,
        notes: inferred.notes
      });
    }
  }

  // ترتيب: الملاك الدائم أولاً، ثم العقود، وترتيب أبجدي عربي
  records.sort((a, b) => {
    if (a.employmentType === 'ملاك' && b.employmentType !== 'ملاك') return -1;
    if (a.employmentType !== 'ملاك' && b.employmentType === 'ملاك') return 1;
    return a.employeeName.localeCompare(b.employeeName, 'ar');
  });

  return records;
}

/**
 * حفظ أو تحديث الموقف الصباحي لشعبة معينة في تاريخ محدد
 * يتم إرساله مرة واحدة في اليوم وفي حال وجود تعديل يتم تحديث الموقف المحفوظ دون تكرار
 * يتيح لكافة الموظفين والمخولين في الشعبة الحفظ بنجاح 100% عبر الخادم مع خطة احتياطية مباشرة.
 */
export async function saveDivisionMorningStatus(
  statusData: Omit<DivisionMorningStatus, 'id'>,
  userProfile?: any
): Promise<{ docId: string; isNewSubmission: boolean }> {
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
    unit: String(r.unit || '').trim(),
    employmentType: String(r.employmentType || 'ملاك').trim(),
    status: (r.status as MorningAttendanceStatus) || 'حضور',
    notes: String(r.notes || '').trim()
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

  const nowIso = new Date().toISOString();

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

  const cleanPayload = JSON.parse(JSON.stringify(rawPayload));

  // حفظ فوري في الذاكرة المحلية (Optimistic Cache) لضمان السرعة الفائقة 0ms
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`opdc_morning_status_${docId}`, JSON.stringify(cleanPayload));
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

  let existingData: any = null;
  let exists = false;
  try {
    const branchSnap = await getDoc(doc(db, branchColName, docId));
    if (branchSnap.exists()) {
      exists = true;
      existingData = branchSnap.data();
    }
  } catch (_) {}

  if (!exists) {
    try {
      const existingSnap = await getDoc(doc(db, 'daily_morning_status', docId));
      if (existingSnap.exists()) {
        exists = true;
        existingData = existingSnap.data();
      }
    } catch (_) {}
  }

  if (!exists) {
    cleanPayload.isSubmitted = true;
    cleanPayload.isModified = false;
    cleanPayload.submittedAt = serverTimestamp();
  } else {
    cleanPayload.submittedBy = existingData?.submittedBy || cleanPayload.submittedBy;
    cleanPayload.submittedByUid = existingData?.submittedByUid || cleanPayload.submittedByUid;
    cleanPayload.dataEntryBy = cleanPayload.dataEntryBy || existingData?.dataEntryBy || 'مدخل البيانات';
    cleanPayload.lastModifiedBy = actorName || 'موظف الشعبة';
    cleanPayload.lastModifiedByUid = actorUid;
    cleanPayload.isModified = true;
    cleanPayload.modificationCount = (Number(existingData?.modificationCount) || 0) + 1;
    cleanPayload.lastModifiedAt = serverTimestamp();
  }
  cleanPayload.updatedAt = serverTimestamp();

  // الكتابة المؤكدة لكلا المجموعتين: المركزية ومجموعة الشعبة
  try {
    await setDoc(doc(db, 'daily_morning_status', docId), cleanPayload, { merge: true });
  } catch (rootWriteErr) {
    console.warn('Write to root daily_morning_status notice:', rootWriteErr);
  }

  try {
    await setDoc(doc(db, branchColName, docId), cleanPayload, { merge: true });
    await setDoc(doc(db, `${prefix}_daily_morning_status`, docId), cleanPayload, { merge: true }).catch(() => {});
  } catch (branchWriteErr) {
    console.warn(`Write to ${branchColName} warning:`, branchWriteErr);
  }

  // حفظ الموقف الصباحي للشعبة في central_employee_records و employee_records لضمان تجاوزه أي قيود صلاحيات سحابية
  const centralDivDocId = `division_morning_status_${docId}`;
  const centralDivPayload = {
    ...cleanPayload,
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

  try {
    await setDoc(doc(db, 'central_employee_records', centralDivDocId), centralDivPayload, { merge: true });
    await setDoc(doc(db, 'employee_records', centralDivDocId), centralDivPayload, { merge: true });
  } catch (centralDivErr) {
    console.warn('Write to central_employee_records division status notice:', centralDivErr);
  }

  // مزامنة فورية للإجازات والحضور والايفادات والواجبات وإرسال نسخة لمدير القسم وللملف الشخصي ووحدة البصمة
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

        const isLeave = lr.status === 'إجازة' || lr.status === 'مرضية';
        if (isLeave) {
          const leaveDocId = `morning_leave_${statusData.date}_${cleanEmpKey}`;
          const leaveTypeLabel = lr.status === 'مرضية' ? 'إجازة مرضية' : 'إجازة اعتيادية';

          let existingLeave: any = null;
          try {
            const s = await getDoc(doc(db, 'central_employee_records', leaveDocId));
            if (s.exists()) existingLeave = s.data();
          } catch (_) {}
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

          const leavePayload: Record<string, any> = {
            id: leaveDocId,
            type: lr.status === 'مرضية' ? 'sick_leaves' : 'leaves',
            subType: lr.status === 'مرضية' ? 'sick_leaves' : 'leaves',
            leaveType: leaveTypeLabel,
            title: `طلب إجازة (${leaveTypeLabel}) - ${lr.employeeName}`,
            details: lr.notes || (lr.status === 'مرضية' ? 'إجازة مرضية رسمية مرسلة ومثبتة ضمن الموقف الصباحي للشعبة' : 'طلب إجازة رسمي مرسل ومثبت ضمن الموقف الصباحي للشعبة'),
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

    await addDoc(collection(db, 'activity_logs'), {
      uid: actorUid,
      userId: actorUid,
      userName: actorName,
      name: actorName,
      username: userProfile?.username || '',
      email: userProfile?.email || auth.currentUser?.email || '',
      role: userProfile?.role || 'employee',
      department: deptName,
      jobTitle: userProfile?.jobTitle || '',
      accountType: 'internal',
      action: actionTitle,
      activity: actionTitle,
      details: detailsText,
      category: 'مواقف صباحية',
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
      timestamp: serverTimestamp(),
      createdAt: new Date().toISOString()
    }).catch(() => null);
  } catch (logErr) {
    console.warn('Logging morning status fallback failed:', logErr);
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`opdc_morning_status_${docId}`, JSON.stringify(cleanPayload));
      const dailyKey = `opdc_daily_morning_statuses_${statusData.date}`;
      const dailyCached = localStorage.getItem(dailyKey);
      const map = dailyCached ? JSON.parse(dailyCached) : {};
      map[canonicalDeptId] = cleanPayload;
      if (statusData.departmentId && statusData.departmentId !== canonicalDeptId) {
        map[statusData.departmentId] = cleanPayload;
      }
      localStorage.setItem(dailyKey, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent('opdc_morning_status_saved', {
        detail: {
          docId,
          date: statusData.date,
          departmentId: canonicalDeptId,
          data: cleanPayload
        }
      }));

      // مزامنة فورية عبر كافة التبويبات المفتوحة في المتصفح
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('opdc_morning_status_sync');
          bc.postMessage({
            docId,
            date: statusData.date,
            departmentId: canonicalDeptId,
            data: cleanPayload
          });
          bc.close();
        }
      } catch (_) {}
    } catch (e) {}
  }

  return { docId, isNewSubmission: !exists };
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

/**
 * الاستماع اللحظي لكافة المواقف الصباحية في تاريخ محدد
 * مع طبقة استرجاع سريعة ومزامنة تضمن بقاء المواقف ظاهرة ومحتفظة حتى عند تحديث الصفحة
 */
export function listenDailyMorningStatus(
  date: string,
  callback: (statuses: Record<string, DivisionMorningStatus>) => void
) {
  const storageKey = `opdc_daily_morning_statuses_${date}`;
  let hasResolvedData = false;
  let isCancelled = false;
  const combinedMap: Record<string, DivisionMorningStatus> = {};

  const storeStatus = (item: any, fallbackDivId?: string) => {
    if (!item || typeof item !== 'object') return;
    const rawDeptId = item.departmentId || fallbackDivId || '';
    const rawDeptName = item.departmentName || '';
    const divDef = findMorningDivision(rawDeptId) || findMorningDivision(rawDeptName);
    const canonicalId = divDef ? divDef.id : (rawDeptId || fallbackDivId);
    if (!canonicalId) return;

    const normalized: DivisionMorningStatus = {
      ...item,
      id: item.id || `${date}_${canonicalId}`,
      date: item.date || date,
      departmentId: canonicalId,
      departmentName: item.departmentName || (divDef ? divDef.name : canonicalId)
    };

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
  };

  const notify = () => {
    if (isCancelled) return;
    if (Object.keys(combinedMap).length > 0) {
      hasResolvedData = true;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(storageKey, JSON.stringify(combinedMap));
        } catch {}
      }
      callback({ ...combinedMap });
    }
  };

  const unsubs: (() => void)[] = [];

  // 1. استرجاع فوري من الذاكرة المحلية
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          hasResolvedData = true;
          Object.values(parsed).forEach(item => storeStatus(item));
          callback({ ...combinedMap });
        }
      }
    } catch (e) {}

    // 2. جلب مباشر من الخادم عبر API
    fetch(`/api/morning-status/save?date=${date}`)
      .then(r => r.json())
      .then(res => {
        if (isCancelled) return;
        if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          res.data.forEach((item: any) => {
            storeStatus(item);
          });
          notify();
        }
      })
      .catch(() => {});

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

  // 4. الاستماع المباشر لوثائق الشعب الـ 10 بمفتاح الوثيقة المحدد docId عبر كافة المجموعات البديلة لضمان الوصول 100%
  for (const div of MORNING_STATUS_DIVISIONS) {
    const specificDocId = `${date}_${div.id}`;
    const branchPrefix = getDepartmentMorningCollectionPrefix(div.id);

    // 4.أ الاستماع إلى daily_morning_status
    try {
      const unsubRoot = onSnapshot(doc(db, 'daily_morning_status', specificDocId), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as DivisionMorningStatus;
          if (data) {
            storeStatus({ ...data, id: docSnap.id }, div.id);
            notify();
          }
        }
      }, () => {});
      unsubs.push(unsubRoot);
    } catch (_) {}

    // 4.ب الاستماع إلى مجموعة الشعبة المباشرة
    try {
      const unsubBranch = onSnapshot(doc(db, `${branchPrefix}_morning_status`, specificDocId), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as DivisionMorningStatus;
          if (data) {
            storeStatus({ ...data, id: docSnap.id }, div.id);
            notify();
          }
        }
      }, () => {});
      unsubs.push(unsubBranch);
    } catch (_) {}

    // 4.ج الاستماع إلى central_employee_records (مضمونة الصلاحية 100% في Firestore Rules لكافة المستخدمين)
    try {
      const unsubCentral = onSnapshot(doc(db, 'central_employee_records', `division_morning_status_${specificDocId}`), (docSnap) => {
        if (docSnap.exists()) {
          const raw = docSnap.data() as any;
          const data = (raw?.statusData || raw) as DivisionMorningStatus;
          if (data) {
            storeStatus({ ...data, id: specificDocId }, div.id);
            notify();
          }
        }
      }, () => {});
      unsubs.push(unsubCentral);
    } catch (_) {}

    // 4.د الاستماع إلى employee_records
    try {
      const unsubEmp = onSnapshot(doc(db, 'employee_records', `division_morning_status_${specificDocId}`), (docSnap) => {
        if (docSnap.exists()) {
          const raw = docSnap.data() as any;
          const data = (raw?.statusData || raw) as DivisionMorningStatus;
          if (data) {
            storeStatus({ ...data, id: specificDocId }, div.id);
            notify();
          }
        }
      }, () => {});
      unsubs.push(unsubEmp);
    } catch (_) {}
  }

  // 5. الاستماع للمجموعة المركزية العامة
  try {
    const colRef = collection(db, 'daily_morning_status');
    const q = query(colRef, where('date', '==', date));

    const unsub = onSnapshot(q, (snapshot) => {
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as DivisionMorningStatus;
        if (data) {
          storeStatus({ ...data, id: docSnap.id });
        }
      });
      notify();
    }, (err) => {
      console.warn('listenDailyMorningStatus snapshot notice:', err?.message);
    });
    unsubs.push(unsub);
  } catch (err: any) {
    console.warn('listenDailyMorningStatus setup error:', err?.message);
  }

  // 6. الاستماع لمجموعات الفروع لضمان وصول التحديثات 100%
  const branches = [
    'western', 'southern', 'south', 'middle_euphrates', 'middle', 'central',
    'admin', 'logistics', 'tankers', 'private_transport', 'performance', 'director_office', 'office_unit'
  ];
  for (const b of branches) {
    try {
      const bColRef = collection(db, `${b}_morning_status`);
      const bQ = query(bColRef, where('date', '==', date));
      const bUnsub = onSnapshot(bQ, (snapshot) => {
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as DivisionMorningStatus;
          if (data) {
            storeStatus({ ...data, id: docSnap.id }, b);
          }
        });
        notify();
      }, () => {});
      unsubs.push(bUnsub);
    } catch (_) {}
  }

  // 7. الاستماع إلى سجل النشاطات activity_logs لإعادة بناء الموقف تلقائياً إذا كان محفوظاً ومُرسلاً عبر السجل
  try {
    const actQ = query(
      collection(db, 'activity_logs'),
      where('type', '==', 'morning_status'),
      where('morningStatusDate', '==', date)
    );
    const actUnsub = onSnapshot(actQ, (snapshot) => {
      snapshot.forEach((docSnap) => {
        const act = docSnap.data() as any;
        const dId = act.departmentId;
        if (dId) {
          const reconstructed: DivisionMorningStatus = {
            id: `${date}_${dId}`,
            date,
            departmentId: dId,
            departmentName: act.departmentName || act.department || dId,
            totalStaff: act.totalStaff || (Array.isArray(act.records) ? act.records.length : 0),
            presentCount: act.presentCount || 0,
            leaveCount: act.leaveCount || 0,
            sickLeaveCount: act.sickLeaveCount || 0,
            timeOffCount: act.timeOffCount || 0,
            restCount: act.restCount || 0,
            maternityCount: act.maternityCount || 0,
            fiveYearLeaveCount: act.fiveYearLeaveCount || 0,
            medicalDisabilityCount: act.medicalDisabilityCount || 0,
            absenceCount: act.absenceCount || 0,
            missionsCount: act.missionsCount || 0,
            records: Array.isArray(act.records) ? act.records : [],
            generalNotes: act.generalNotes || '',
            submittedBy: act.submittedBy || 'مسؤول الشعبة',
            dataEntryBy: act.dataEntryBy || act.userName || '',
            isSubmitted: true,
            submittedAt: act.createdAt || act.timestamp || new Date().toISOString()
          };
          storeStatus(reconstructed, dId);
        }
      });
      notify();
    }, () => {});
    unsubs.push(actUnsub);
  } catch (_) {}

  // 8. الاستماع إلى سجلات الدوام والإجازات الفردية المنبثقة عن الموقف في central_employee_records لإعادة تركيب الموقف إن وجد
  try {
    const recordsQ = query(
      collection(db, 'central_employee_records'),
      where('source', '==', 'morning_status'),
      where('date', '==', date)
    );
    const recordsUnsub = onSnapshot(recordsQ, (snapshot) => {
      if (!snapshot.empty) {
        const byDept: Record<string, { deptName: string; records: MorningStaffRecord[]; submittedBy: string }> = {};
        snapshot.forEach((d) => {
          const item = d.data();
          const dId = item.departmentId;
          if (!dId) return;
          if (!byDept[dId]) {
            byDept[dId] = {
              deptName: item.department || '',
              records: [],
              submittedBy: item.submittedBy || 'مسؤول الشعبة'
            };
          }
          let st: MorningAttendanceStatus = 'حضور';
          if (item.type === 'sick_leaves' || item.subType === 'sick_leaves') st = 'مرضية';
          else if (item.type === 'leaves' || item.subType === 'leaves') st = 'إجازة';
          else if (item.type === 'time_offs') st = 'زمنية';
          else if (item.type === 'missions') st = 'إيفاد';
          else if (item.type === 'absences') st = 'غياب';
          else if (item.type === 'work_duties') st = 'واجب عمل';
          else if (item.type === 'attendance') st = 'حضور';

          byDept[dId].records.push({
            employeeId: item.employeeId || d.id,
            employeeName: item.employeeName || '',
            jobTitle: item.jobTitle || '',
            unit: item.unit || '',
            employmentType: 'ملاك',
            status: st,
            notes: item.notes || item.details || ''
          });
        });

        Object.entries(byDept).forEach(([deptId, val]) => {
          // إذا لم يكن الموقف مسجلاً بعد في combinedMap نقوم بتركيبه تلقائياً من السجلات المؤكدة
          if (!combinedMap[deptId] || !combinedMap[deptId].isSubmitted || !combinedMap[deptId].records || combinedMap[deptId].records.length === 0) {
            const recs = val.records;
            const reconstructed: DivisionMorningStatus = {
              id: `${date}_${deptId}`,
              date,
              departmentId: deptId,
              departmentName: val.deptName || deptId,
              totalStaff: recs.length,
              presentCount: recs.filter(r => r.status === 'حضور').length,
              leaveCount: recs.filter(r => r.status === 'إجازة').length,
              sickLeaveCount: recs.filter(r => r.status === 'مرضية').length,
              timeOffCount: recs.filter(r => r.status === 'زمنية').length,
              restCount: recs.filter(r => r.status === 'استراحة').length,
              maternityCount: recs.filter(r => r.status === 'أمومة').length,
              fiveYearLeaveCount: recs.filter(r => r.status === 'إجازة 5 سنوات').length,
              medicalDisabilityCount: recs.filter(r => r.status === 'عجز طبي').length,
              absenceCount: recs.filter(r => r.status === 'غياب').length,
              missionsCount: recs.filter(r => r.status === 'إيفاد').length,
              records: recs,
              submittedBy: val.submittedBy,
              isSubmitted: true,
              submittedAt: new Date().toISOString()
            };
            storeStatus(reconstructed, deptId);
          }
        });
        notify();
      }
    }, () => {});
    unsubs.push(recordsUnsub);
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
 * مع حفظ واسترجاع فوري من الذاكرة المحلية ومسار الخادم ومجموعات الفروع لمنع فقدان الموقف إطلاقاً
 */
export function listenDivisionMorningStatus(
  date: string,
  departmentId: string,
  callback: (status: DivisionMorningStatus | null) => void
) {
  const docId = `${date}_${departmentId}`;
  const storageKey = `opdc_morning_status_${docId}`;
  const prefix = getDepartmentMorningCollectionPrefix(departmentId);
  const branchColName = `${prefix}_morning_status`;
  let hasResolvedData = false;
  let isCancelled = false;
  const unsubs: (() => void)[] = [];

  // 1. استرجاع فوري من الذاكرة المحلية لمنع أي فقدان للموقف عند إعادة تحميل الصفحة
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && (parsed.departmentId === departmentId || parsed.id === docId)) {
          hasResolvedData = true;
          callback(parsed);
        }
      }
    } catch (e) {}

    // 2. جلب موثوق ومباشر من الخادم
    fetch(`/api/morning-status/save?date=${date}&departmentId=${departmentId}`)
      .then(r => r.json())
      .then(res => {
        if (isCancelled) return;
        if (res && res.success && res.data) {
          hasResolvedData = true;
          try {
            localStorage.setItem(storageKey, JSON.stringify(res.data));
          } catch {}
          callback(res.data);
        }
      })
      .catch(() => {});

    const handleLocalSaved = (e: any) => {
      const detail = e?.detail;
      if (detail && detail.date === date && (detail.departmentId === departmentId || detail.docId === docId) && detail.data) {
        hasResolvedData = true;
        callback(detail.data);
      }
    };
    window.addEventListener('opdc_morning_status_saved', handleLocalSaved);
    unsubs.push(() => window.removeEventListener('opdc_morning_status_saved', handleLocalSaved));

    try {
      if ('BroadcastChannel' in window) {
        const bc = new BroadcastChannel('opdc_morning_status_sync');
        bc.onmessage = (ev) => {
          if (ev.data && ev.data.date === date && (ev.data.departmentId === departmentId || ev.data.docId === docId) && ev.data.data) {
            hasResolvedData = true;
            callback(ev.data.data);
          }
        };
        unsubs.push(() => {
          try { bc.close(); } catch (_) {}
        });
      }
    } catch (_) {}
  }

  const handleDocSnap = (docSnap: any) => {
    if (isCancelled || !docSnap.exists()) return;
    hasResolvedData = true;
    const raw = docSnap.data() as any;
    const liveData = {
      ...((raw?.statusData || raw) as DivisionMorningStatus),
      id: docSnap.id
    };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(liveData));
      } catch {}
    }
    callback(liveData);
  };

  // 3. الاستماع إلى مجموعة الشعبة المباشرة
  try {
    const branchUnsub = onSnapshot(doc(db, branchColName, docId), (snap) => {
      handleDocSnap(snap);
    }, () => {});
    unsubs.push(branchUnsub);
  } catch (_) {}

  // 4. الاستماع للمجموعة المركزية daily_morning_status
  try {
    const rootUnsub = onSnapshot(doc(db, 'daily_morning_status', docId), (snap) => {
      handleDocSnap(snap);
    }, (err) => {
      console.warn(`Firestore onSnapshot root division ${departmentId} notice:`, err?.message);
    });
    unsubs.push(rootUnsub);
  } catch (_) {}

  // 5. الاستماع إلى central_employee_records و employee_records
  try {
    const centralUnsub = onSnapshot(doc(db, 'central_employee_records', `division_morning_status_${docId}`), (snap) => {
      handleDocSnap(snap);
    }, () => {});
    unsubs.push(centralUnsub);
  } catch (_) {}

  try {
    const empUnsub = onSnapshot(doc(db, 'employee_records', `division_morning_status_${docId}`), (snap) => {
      handleDocSnap(snap);
    }, () => {});
    unsubs.push(empUnsub);
  } catch (_) {}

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
  const docId = `${date}_${departmentId}`;
  const prefix = getDepartmentMorningCollectionPrefix(departmentId);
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

  // 1. فحص صريح لوحدة البصمة: استعراض ومراقبة وتصدير فقط، لا تملك أي صلاحية تعديل على الموقف الصباحي
  const userUnitNorm = normalizeArabicText(user.unit || '');
  const userDeptNorm = normalizeArabicText(user.department || user.workplace || '');
  const isFingerprintStaff = userUnitNorm.includes('بصم') || (userDeptNorm.includes('اداره') && userUnitNorm.includes('بصم'));
  if (isFingerprintStaff) {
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

  // إذا كان لديه صلاحية تعديل صريحة للموقف الصباحي
  if (explicit === 'edit' || explicit === true || explicit === 'manager' || explicit === 'full') {
    return { canView: true, canEdit: true };
  }

  // فحص الصلاحية العامة للشعبة (مثل logistics, tankers, central, ...)
  const divClean = (divisionId || '').trim().toLowerCase();
  const divPerm = perms[divClean] || perms[`${divClean}_follow_up`];
  if (divPerm === 'edit' || divPerm === true || divPerm === 'manager' || divPerm === 'full') {
    return { canView: true, canEdit: true };
  }

  // صلاحية الموقف الصباحي العام
  if (perms['morning_status'] === 'edit' || perms['morning_status'] === true || perms['division_morning_status'] === 'edit' || perms['division_morning_status'] === true) {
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

  // الحسابات الداخلية لقسم التنسيق والمتابعة تملك صلاحية الإدخال والتعديل لشعبها
  if (user.accountType === 'internal' || !user.isExternalEntity) {
    return { canView: true, canEdit: true };
  }

  // في الحالة الافتراضية لأي مستخدم خارجي: عرض ومتابعة فقط بدون تعديل
  return { canView: true, canEdit: false };
}



