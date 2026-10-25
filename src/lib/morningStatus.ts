import { db } from '@/lib/firebase';
import { 
  collection, doc, setDoc, getDoc, getDocs, query, where, 
  onSnapshot, serverTimestamp, Timestamp 
} from 'firebase/firestore';
import { OFFICIAL_DEPARTMENTS, normalizeDepartmentName } from './departments';
import { STAFF_DATA, StaffMember } from './staffData';
import { cleanPersonName, normalizeArabic, isNameMatch } from '@/lib/syncEngine';

export type MorningAttendanceStatus = 'حضور' | 'إجازة' | 'مرضية' | 'زمنية' | 'غياب' | 'إيفاد';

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

  switch (targetDivisionId) {
    case 'admin':
      return norm.includes('اداره') || norm.includes('ادارة') || norm.includes('حاسب');
    case 'logistics':
      return norm.includes('لوجست');
    case 'tankers':
      return norm.includes('حوض');
    case 'private_transport':
      return norm.includes('نقل') && norm.includes('اهل');
    case 'central':
      return (
        norm.includes('متابعه مركزيه') ||
        norm.includes('متابعة مركزية') ||
        (norm.includes('مركز') && !norm.includes('التنسيق')) ||
        norm.includes('مقر الشركه') ||
        norm.includes('مقر الشركة')
      );
    case 'southern':
      return norm.includes('جنوب');
    case 'middle_euphrates':
      return norm.includes('فرات');
    case 'western':
      return norm.includes('غرب') || norm.includes('كركوك') || norm.includes('ديالى');
    case 'performance':
      return norm.includes('جود') || norm.includes('تقييم');
    case 'director_office':
      return norm.includes('مكتب');
    default:
      return false;
  }
}

/**
 * قراءة كاش الملاك الموحد لوحدة الجودة
 */
export function readStaffCache(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    const cached = localStorage.getItem('opdc_staff_cache_v4');
    if (cached) {
      const parsed = JSON.parse(cached);
      const list = Array.isArray(parsed) ? parsed : parsed?.users;
      if (Array.isArray(list) && list.length >= 70) {
        return list;
      }
    }
  } catch (e) {}
  return [];
}

/**
 * دمج موظفي الملاك المعتمد (STAFF_DATA) مع مستخدمي Firestore (users_login)
 * بنفس الآلية الدقيقة المعتمدة في جدول الملاك بوحدة الجودة لضمان التطابق الكامل (الكادر الفعلي 70 منتسباً مستمراً)
 */
export function getCanonicalQualityRoster(firestoreUsers?: any[]): any[] {
  const cachedUsers = readStaffCache();
  const usersList = (Array.isArray(firestoreUsers) && firestoreUsers.length > 0)
    ? firestoreUsers
    : cachedUsers;
  const list: any[] = [];
  const matchedFirestoreDocIds = new Set<string>();
  const seenNames = new Set<string>();

  // 1. معالجة سجلات STAFF_DATA الرسمية ودمجها مع Firestore
  for (const official of STAFF_DATA) {
    const rawName = (official.name || '').trim();
    const normName = normalizeArabicText(rawName);
    if (!normName || seenNames.has(normName)) continue;
    seenNames.add(normName);

    // البحث في Firestore بالمطابقة الذكية والأسماء
    const matched = usersList.find((fu: any) => {
      if (!fu) return false;
      const docId = fu.id || fu.firestoreDocId;
      if (docId && matchedFirestoreDocIds.has(docId)) return false;
      if (fu.username === official.id) return true;
      const fuName = fu.name || fu.displayName || '';
      return normalizeArabicText(fuName) === normName || isNameMatch(fuName, rawName);
    });

    if (matched) {
      const docId = matched.id || matched.firestoreDocId;
      if (docId) matchedFirestoreDocIds.add(docId);
      const isOutOfCadre = (matched as any).isActive === false || 
        (official as any).isActive === false ||
        ['متقاعد', 'منقول', 'منفصل', 'مستقيل', 'إنهاء خدمة', 'مفصول'].includes((matched as any).employmentStatus) ||
        ['متقاعد', 'منقول', 'منفصل', 'مستقيل', 'إنهاء خدمة', 'مفصول'].includes((official as any).employmentStatus);
      list.push({
        ...official,
        ...matched,
        employeeId: docId || official.id,
        name: rawName,
        jobTitle: matched.jobTitle || official.jobTitle || '',
        position: matched.position || official.position || '',
        department: matched.department || official.department || '',
        unit: matched.unit || official.unit || '',
        employmentType: matched.employmentType || official.employmentType || 'ملاك',
        isActive: !isOutOfCadre,
        employmentStatus: matched.employmentStatus || (isOutOfCadre ? (matched.employmentStatus || official.employmentStatus) : 'مستمر')
      });
    } else {
      const isOutOfCadre = (official as any).isActive === false || 
        ['متقاعد', 'منقول', 'منفصل', 'مستقيل', 'إنهاء خدمة', 'مفصول'].includes((official as any).employmentStatus);
      list.push({
        ...official,
        employeeId: official.id,
        name: rawName,
        jobTitle: official.jobTitle || '',
        position: official.position || '',
        department: official.department || '',
        unit: official.unit || '',
        employmentType: official.employmentType || 'ملاك',
        isActive: !isOutOfCadre,
        employmentStatus: official.employmentStatus || (isOutOfCadre ? official.employmentStatus : 'مستمر')
      });
    }
  }

  // 2. إضافة أي مستخدمين إضافيين مسجلين في users_login تابعين للقسم
  for (const fu of usersList) {
    const docId = fu.id || fu.firestoreDocId;
    if (docId && !matchedFirestoreDocIds.has(docId)) {
      const rawName = (fu.name || fu.displayName || '').trim();
      const normName = normalizeArabicText(rawName);
      if (!normName || seenNames.has(normName)) continue;

      // استبعاد الحسابات الخارجية
      if (fu.isExternalEntity === true || fu.accountType === 'external') continue;

      seenNames.add(normName);
      matchedFirestoreDocIds.add(docId);
      const isOutOfCadre = fu.isActive === false || 
        ['متقاعد', 'منقول', 'منفصل', 'مستقيل', 'إنهاء خدمة', 'مفصول'].includes(fu.employmentStatus);
      list.push({
        ...fu,
        employeeId: docId,
        name: rawName,
        jobTitle: fu.jobTitle || fu.position || '',
        position: fu.position || '',
        department: fu.department || '',
        unit: fu.unit || '',
        employmentType: fu.employmentType || 'ملاك',
        isActive: !isOutOfCadre,
        employmentStatus: fu.employmentStatus || (isOutOfCadre ? fu.employmentStatus : 'مستمر')
      });
    }
  }

  return list;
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
 * جلب كادر الشعبة الحصري الفعلي المستمر متزامناً مع جدول الملاك في وحدة الجودة
 */
export function getDefaultStaffForDepartment(
  departmentKeyOrName: string, 
  firestoreStaff?: any[]
): MorningStaffRecord[] {
  const divDef = findMorningDivision(departmentKeyOrName);
  const targetId = divDef ? divDef.id : departmentKeyOrName;

  // جلب الكادر الكامل الموحد المطابق لجدول الملاك في وحدة الجودة
  const fullRoster = getCanonicalQualityRoster(firestoreStaff);

  // تصفية الكادر: المنتسبون الفعليون المستمرون التابعون حصراً لهذه الشعبة
  const divisionStaff = fullRoster.filter((s: any) => {
    if (!s) return false;
    
    // فحص الفعالية: استبعاد المتقاعدين والمنقولين والمنفصلين وغير الفعالين
    if (s.isActive === false) return false;
    const st = s.employmentStatus;
    if (st === 'متقاعد' || st === 'منقول' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') {
      return false;
    }

    // فحص الانتماء الحصري للشعبة بناءً على قسم/شعبة المنتسب فقط
    return isStaffInDivision(s.department, targetId);
  });

  const records: MorningStaffRecord[] = [];
  const seen = new Set<string>();

  for (const s of divisionStaff) {
    const rawName = (s.name || s.fullName || '').trim();
    if (!rawName) continue;
    const norm = normalizeArabicText(rawName);
    if (seen.has(norm)) continue;
    seen.add(norm);

    const empType = s.employmentType === 'عقد' || (s.jobTitle && s.jobTitle.includes('عقد')) ? 'عقد' : 'ملاك';

    records.push({
      employeeId: s.employeeId || s.id || s.firestoreDocId || s.uid || rawName,
      employeeName: rawName,
      jobTitle: s.jobTitle || s.position || '',
      unit: s.unit || (divDef ? divDef.shortName : ''),
      employmentType: empType,
      status: 'حضور',
      notes: ''
    });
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
 */
export async function saveDivisionMorningStatus(
  statusData: Omit<DivisionMorningStatus, 'id'>,
  userProfile?: any
): Promise<{ docId: string; isNewSubmission: boolean }> {
  const docId = `${statusData.date}_${statusData.departmentId}`;
  const ref = doc(db, 'daily_morning_status', docId);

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
  const absenceCount = records.filter(r => r.status === 'غياب').length;
  const missionsCount = records.filter(r => r.status === 'إيفاد').length;

  const existingSnap = await getDoc(ref);
  const exists = existingSnap.exists();
  const existingData = exists ? existingSnap.data() : null;

  const actorName = String(userProfile?.name || userProfile?.displayName || userProfile?.username || '').trim();
  const actorUid = String(userProfile?.uid || userProfile?.id || '').trim();

  // تجميع الحقول بأمان تام بدون أي قيمة undefined
  const rawPayload: any = {
    id: docId,
    date: statusData.date,
    departmentId: statusData.departmentId,
    departmentName: statusData.departmentName,
    totalStaff: records.length,
    presentCount,
    leaveCount,
    sickLeaveCount,
    timeOffCount,
    absenceCount,
    missionsCount,
    records,
    generalNotes: String(statusData.generalNotes || '').trim(),
  };

  if (!exists) {
    // إرسال جديد لأول مرة لهذا اليوم
    rawPayload.submittedBy = (statusData.submittedBy && statusData.submittedBy.trim()) 
      ? statusData.submittedBy.trim() 
      : (actorName || 'مسؤول الشعبة');
    rawPayload.submittedByUid = statusData.submittedByUid || actorUid;
    rawPayload.dataEntryBy = (statusData.dataEntryBy && statusData.dataEntryBy.trim()) 
      ? statusData.dataEntryBy.trim() 
      : (actorName || 'مدخل البيانات');
    rawPayload.dataEntryByUid = statusData.dataEntryByUid || actorUid;
    rawPayload.isSubmitted = true;
    rawPayload.isModified = false;
  } else {
    // تعديل موقف مرسل سابقاً: الحفاظ على بيانات ووقت الإرسال الأصلي
    rawPayload.submittedBy = existingData?.submittedBy || statusData.submittedBy || actorName || 'مسؤول الشعبة';
    rawPayload.submittedByUid = existingData?.submittedByUid || statusData.submittedByUid || actorUid;
    rawPayload.dataEntryBy = (statusData.dataEntryBy && statusData.dataEntryBy.trim())
      ? statusData.dataEntryBy.trim()
      : (actorName || existingData?.dataEntryBy || 'مدخل البيانات');
    rawPayload.dataEntryByUid = statusData.dataEntryByUid || actorUid || existingData?.dataEntryByUid || '';
    rawPayload.lastModifiedBy = actorName || (statusData.dataEntryBy ? statusData.dataEntryBy.trim() : 'موظف الشعبة');
    rawPayload.lastModifiedByUid = actorUid;
    rawPayload.isModified = true;
    rawPayload.modificationCount = (Number(existingData?.modificationCount) || 0) + 1;
  }

  // تنظيف أي حقل قد يحتوي على undefined لضمان عدم حدوث خطأ Unsupported field value: undefined
  const cleanPayload = JSON.parse(JSON.stringify(rawPayload));

  // إضافة الحقول اللحظية (serverTimestamp)
  cleanPayload.updatedAt = serverTimestamp();
  if (!exists) {
    cleanPayload.submittedAt = serverTimestamp();
  } else {
    cleanPayload.lastModifiedAt = serverTimestamp();
  }

  await setDoc(ref, cleanPayload, { merge: true });
  return { docId, isNewSubmission: !exists };
}

/**
 * الاستماع اللحظي لكافة المواقف الصباحية في تاريخ محدد
 */
export function listenDailyMorningStatus(
  date: string,
  callback: (statuses: Record<string, DivisionMorningStatus>) => void
) {
  const colRef = collection(db, 'daily_morning_status');
  const q = query(colRef, where('date', '==', date));

  return onSnapshot(q, (snapshot) => {
    const map: Record<string, DivisionMorningStatus> = {};
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as DivisionMorningStatus;
      if (data.departmentId) {
        map[data.departmentId] = {
          ...data,
          id: docSnap.id
        };
      }
    });
    callback(map);
  }, (err) => {
    console.error('Error listening to morning status:', err);
    callback({});
  });
}

/**
 * الاستماع اللحظي لموقف شعبة محددة في تاريخ معين
 */
export function listenDivisionMorningStatus(
  date: string,
  departmentId: string,
  callback: (status: DivisionMorningStatus | null) => void
) {
  const docId = `${date}_${departmentId}`;
  const ref = doc(db, 'daily_morning_status', docId);

  return onSnapshot(ref, (docSnap) => {
    if (docSnap.exists()) {
      callback({
        ...docSnap.data() as DivisionMorningStatus,
        id: docSnap.id
      });
    } else {
      callback(null);
    }
  }, (err) => {
    console.error(`Error listening to division ${departmentId} status:`, err);
    callback(null);
  });
}

/**
 * جلب الموقف الصباحي لشعبة محددة في تاريخ معين
 */
export async function getDivisionMorningStatus(
  date: string,
  departmentId: string
): Promise<DivisionMorningStatus | null> {
  const docId = `${date}_${departmentId}`;
  const ref = doc(db, 'daily_morning_status', docId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as DivisionMorningStatus;
  }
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

  // 2. مطابقة اسم المستخدم أو معرفه مع كادر الشعبة الرسمي المعتمد
  const userNameNorm = normalizeArabicText(user.name || user.displayName || '');
  const username = String(user.username || '').toLowerCase().trim();
  const userId = String(user.id || user.uid || user.employeeId || '').trim();

  const divisionStaff = getDefaultStaffForDepartment(targetDivisionId);
  const matched = divisionStaff.some(s => {
    const sNameNorm = normalizeArabicText(s.employeeName);
    if (userNameNorm && sNameNorm === userNameNorm) return true;
    const sId = String(s.employeeId || '').toLowerCase().trim();
    if (sId && (sId === username || sId === userId)) return true;
    return false;
  });

  return matched;
}

/**
 * فحص صلاحية المستخدم للموقف الصباحي (عرض فقط أم عرض وإضافة)
 * جميع أفراد ومنتسبي الشعبة يمنحون تلقائياً صلاحية العرض والإضافة والإرسال والتعديل لموقف شعبتهم
 */
export function canUserManageMorningStatus(
  user: any,
  divisionId: string
): { canView: boolean; canEdit: boolean } {
  if (!user) return { canView: false, canEdit: false };

  const role = user.role || '';
  // 1. الإدارة العليا والمسؤولون العامون
  const isSuper = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(role);
  if (isSuper) {
    return { canView: true, canEdit: true };
  }

  const permKey = getDivisionMorningStatusPermissionKey(divisionId);
  const perms = (user.permissions && typeof user.permissions === 'object') ? user.permissions : {};
  const explicit = perms[permKey];

  // 2. إذا كانت الصلاحية محددة صراحة كـ none
  if (explicit === 'none') {
    return { canView: false, canEdit: false };
  }

  // 3. إذا كانت الصلاحية محددة صراحة للموقف الصباحي
  if (explicit === 'edit') {
    return { canView: true, canEdit: true };
  }

  // 4. "خلي ارسال الموظف الصباحي لجميع افراد الشعبة الموجود ضمنه"
  // أي موظف أو منتسب ينتمي إلى هذه الشعبة يُمنح صلاحية العرض والإضافة والإرسال والتعديل لموقف شعبته تلقائياً
  if (isUserInDivision(user, divisionId)) {
    return { canView: true, canEdit: true };
  }

  // 5. فحص ما إذا كان لدى المستخدم أي صلاحية إضافة متعلقة بهذه الشعبة
  const hasEditInDivision = Object.entries(perms).some(([k, v]) => {
    if (v !== 'edit') return false;
    if (k.startsWith(divisionId)) return true;
    if (divisionId === 'admin' && (k.startsWith('admin_') || k.startsWith('fp_') || k.startsWith('u_'))) return true;
    if (divisionId === 'logistics' && (k.startsWith('logistics_') || k === 'committees' || k === 'generators' || k === 'archive')) return true;
    if (divisionId === 'tankers' && (k.startsWith('tankers_') || k.startsWith('u_tankers_'))) return true;
    if (divisionId === 'private_transport' && (k.startsWith('private_transport_') || k.startsWith('hdr_'))) return true;
    if (divisionId === 'southern' && (k.startsWith('southern_') || k.startsWith('u_') || k.includes('south'))) return true;
    if (divisionId === 'middle_euphrates' && (k.startsWith('middle_euphrates_') || k.includes('middle'))) return true;
    if (divisionId === 'western' && (k.startsWith('western_') || k.includes('west'))) return true;
    if (divisionId === 'central' && (k.startsWith('central_') || k.includes('tech_hq') || k.includes('tech_baghdad'))) return true;
    if (divisionId === 'performance' && (k.startsWith('performance_') || k.includes('quality'))) return true;
    if (divisionId === 'director_office' && (k.startsWith('director_') || k.startsWith('manager_') || k === 'mail_tracking')) return true;
    return false;
  });

  if (hasEditInDivision) {
    return { canView: true, canEdit: true };
  }

  // 6. صلاحية العرض الصريحة
  if (explicit === 'view') {
    return { canView: true, canEdit: false };
  }

  const hasViewInDivision = Object.entries(perms).some(([k, v]) => {
    if (v !== 'view' && v !== 'edit') return false;
    return k.startsWith(divisionId) || (divisionId === 'admin' && (k.startsWith('admin_') || k.startsWith('fp_') || k.startsWith('u_')));
  });

  if (hasViewInDivision) {
    return { canView: true, canEdit: false };
  }

  return { canView: false, canEdit: false };
}


