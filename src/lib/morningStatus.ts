import { db } from '@/lib/firebase';
import { 
  collection, doc, setDoc, getDoc, getDocs, query, where, 
  onSnapshot, serverTimestamp, Timestamp 
} from 'firebase/firestore';
import { OFFICIAL_DEPARTMENTS, normalizeDepartmentName } from './departments';
import { STAFF_DATA, StaffMember } from './staffData';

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
  submittedAt?: any;
  updatedAt?: any;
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
 * البحث عن تعريف الشعبة من خلال المعرف أو الاسم أو المسار
 */
export function findMorningDivision(identifier: string): MorningDivisionDef | undefined {
  if (!identifier) return undefined;
  const clean = identifier.trim().toLowerCase();
  return MORNING_STATUS_DIVISIONS.find(d => 
    d.id.toLowerCase() === clean ||
    d.name === identifier ||
    d.shortName === identifier ||
    d.path === identifier ||
    d.aliases.some(a => a.toLowerCase() === clean || a === identifier)
  );
}

/**
 * جلب كادر الشعبة والوحدات التابعة لها بدقة من Firestore أو الكادر المعتمد
 */
export function getDefaultStaffForDepartment(
  departmentKeyOrName: string, 
  firestoreStaff?: any[]
): MorningStaffRecord[] {
  const divDef = findMorningDivision(departmentKeyOrName);
  const targetAliases = divDef ? divDef.aliases.map(a => a.toLowerCase()) : [departmentKeyOrName.toLowerCase()];
  const targetSubUnits = divDef ? divDef.subUnits.map(u => u.toLowerCase()) : [];
  
  const source = Array.isArray(firestoreStaff) && firestoreStaff.length > 0 ? firestoreStaff : STAFF_DATA;

  // منع التكرار بناء على الاسم ورقم الهوية
  const seen = new Set<string>();

  const filtered = source.filter((s: any) => {
    if (!s) return false;
    if (s.isActive === false) return false;
    const st = s.employmentStatus;
    if (st === 'متقاعد' || st === 'منقول' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') {
      return false;
    }

    const sDept = (s.department || '').trim().toLowerCase();
    const sUnit = (s.unit || '').trim().toLowerCase();

    // فحص مطابقة الشعبة
    const deptMatches = targetAliases.some(a => 
      sDept === a || sDept.includes(a) || a.includes(sDept)
    );

    // فحص مطابقة الوحدات التابعة للشعبة
    const unitMatches = targetSubUnits.some(u => 
      sUnit === u || sUnit.includes(u) || (u.length > 4 && sUnit.includes(u.slice(0, 6)))
    );

    return deptMatches || unitMatches;
  });

  const records: MorningStaffRecord[] = [];

  for (const s of filtered) {
    const rawName = (s.name || s.fullName || '').trim();
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const empType = s.employmentType === 'عقد' || (s.jobTitle && s.jobTitle.includes('عقد')) ? 'عقد' : 'ملاك';

    records.push({
      employeeId: s.id || s.firestoreDocId || s.uid || rawName,
      employeeName: rawName,
      jobTitle: s.jobTitle || s.position || '',
      unit: s.unit || (divDef ? divDef.shortName : ''),
      employmentType: empType,
      status: 'حضور',
      notes: ''
    });
  }

  // ترتيب: الملاك الدائم أولاً، ثم العقود، وترتيب أبجدي
  records.sort((a, b) => {
    if (a.employmentType === 'ملاك' && b.employmentType !== 'ملاك') return -1;
    if (a.employmentType !== 'ملاك' && b.employmentType === 'ملاك') return 1;
    return a.employeeName.localeCompare(b.employeeName, 'ar');
  });

  return records;
}

/**
 * حفظ أو تحديث الموقف الصباحي لشعبة معينة في تاريخ محدد
 */
export async function saveDivisionMorningStatus(
  statusData: Omit<DivisionMorningStatus, 'id'>,
  userProfile?: any
): Promise<string> {
  const docId = `${statusData.date}_${statusData.departmentId}`;
  const ref = doc(db, 'daily_morning_status', docId);

  // حساب الأعداد بدقة من السجلات
  const records = statusData.records || [];
  const presentCount = records.filter(r => r.status === 'حضور').length;
  const leaveCount = records.filter(r => r.status === 'إجازة').length;
  const sickLeaveCount = records.filter(r => r.status === 'مرضية').length;
  const timeOffCount = records.filter(r => r.status === 'زمنية').length;
  const absenceCount = records.filter(r => r.status === 'غياب').length;
  const missionsCount = records.filter(r => r.status === 'إيفاد').length;

  const payload: DivisionMorningStatus = {
    id: docId,
    ...statusData,
    totalStaff: records.length,
    presentCount,
    leaveCount,
    sickLeaveCount,
    timeOffCount,
    absenceCount,
    missionsCount,
    submittedBy: userProfile?.name || userProfile?.displayName || statusData.submittedBy || 'مسؤول الشعبة',
    submittedByUid: userProfile?.uid || statusData.submittedByUid || '',
    updatedAt: serverTimestamp(),
  };

  const existing = await getDoc(ref);
  if (!existing.exists()) {
    payload.submittedAt = serverTimestamp();
  }

  await setDoc(ref, payload, { merge: true });
  return docId;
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
