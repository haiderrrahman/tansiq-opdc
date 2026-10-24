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

export const MORNING_STATUS_DIVISIONS = [
  { id: 'director_office', name: 'مكتب مدير القسم', shortName: 'مكتب المدير' },
  { id: 'admin', name: 'الإدارة والحاسبة', shortName: 'الإدارة والحاسبة' },
  { id: 'logistics', name: 'شعبة المتابعة اللوجستية', shortName: 'اللوجستية' },
  { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', shortName: 'المتابعة المركزية' },
  { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', shortName: 'المنطقة الجنوبية' },
  { id: 'middle_euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', shortName: 'الفرات الأوسط' },
  { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', shortName: 'المنطقة الغربية' },
  { id: 'tankers', name: 'شعبة متابعة الحوضيات', shortName: 'الحوضيات' },
  { id: 'private_transport', name: 'شعبة متابعة النقل الأهلي', shortName: 'النقل الأهلي' },
  { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', shortName: 'الجودة وتقييم الأداء' },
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
 * جلب كادر الشعبة الافتراضي من بيانات الموظفين
 */
export function getDefaultStaffForDepartment(departmentName: string, firestoreStaff?: any[]): MorningStaffRecord[] {
  const normTarget = normalizeDepartmentName(departmentName);
  const source = Array.isArray(firestoreStaff) && firestoreStaff.length > 0 ? firestoreStaff : STAFF_DATA;

  const filtered = source.filter((s: any) => {
    if (s.isActive === false) return false;
    const st = s.employmentStatus;
    if (st === 'متقاعد' || st === 'منقول' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول') return false;
    const sDept = normalizeDepartmentName(s.department || '');
    return sDept === normTarget || (s.department || '').includes(departmentName) || departmentName.includes(s.department || '');
  });

  return filtered.map((s: any) => ({
    employeeId: s.id || s.firestoreDocId || s.name,
    employeeName: s.name,
    jobTitle: s.jobTitle || '',
    unit: s.unit || '',
    employmentType: s.employmentType || (s.jobTitle?.includes('عقد') ? 'عقد' : 'ملاك'),
    status: 'حضور',
    notes: ''
  }));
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
    submittedBy: userProfile?.name || userProfile?.displayName || statusData.submittedBy || 'مسؤول الموقف',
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
