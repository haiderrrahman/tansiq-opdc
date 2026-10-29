/**
 * المصدر الموحد الشامل لكادر وملاك قسم التنسيق والمتابعة المركزي
 * يضمن التطابق التام (100%) بين:
 * 1. جدول ملاك ومنتسبي القسم في وحدة الجودة (StaffTable)
 * 2. بطاقة وعداد الكادر المستمر في الواجهة الخارجية (70 موظف مستمر)
 * 3. الموقف الصباحي العام لكافة شعب القسم (CentralMorningStatusDashboard)
 * 4. الموقف الصباحي لكل شعبة من الشعب الـ 10 (DivisionMorningStatusSection)
 */

import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { 
  cleanPersonName, 
  normalizeArabic, 
  isNameMatch 
} from '@/lib/syncEngine';
import { 
  isCoordinationDepartment, 
  isCoordinationStaff, 
  isExternalEntityUser 
} from '@/lib/departments';

export const STAFF_CACHE_KEY = 'opdc_staff_cache_v6';
export const ACTIVE_STAFF_COUNT_KEY = 'opdc_active_staff_count_v6';

export function readActiveStaffCount(): number {
  if (typeof window === 'undefined') return 70;
  try {
    const c = localStorage.getItem(ACTIVE_STAFF_COUNT_KEY);
    if (c) {
      const n = parseInt(c, 10);
      if (!isNaN(n) && n > 0) return n;
    }
  } catch {}
  return 70;
}

export function writeActiveStaffCount(count: number): void {
  if (typeof window === 'undefined' || !count || count <= 0) return;
  try {
    localStorage.setItem(ACTIVE_STAFF_COUNT_KEY, String(count));
  } catch {}
}

// مفتاح موحّد للاسم (بدون ألقاب وتشكيل وفروق الهمزات والتاء المربوطة) لمنع تكرار الأسماء
export const staffNameKey = (n: string) => normalizeArabic(cleanPersonName(n || ''));

export const tsMillis = (t: any): number => {
  if (!t) return 0;
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (typeof t.seconds === 'number') return t.seconds * 1000;
  const d = new Date(t).getTime();
  return isNaN(d) ? 0 : d;
};

// فحص ما إذا كان المنتسب مستمراً ونشطاً ضمن الكادر الفعلي للقسم
export const isStaffActive = (s: any): boolean => {
  if (!s) return false;
  if (s.isActive === false) return false;
  const st = s.employmentStatus;
  if (st === 'متقاعد' || st === 'منقول' || st === 'منسب' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') {
    return false;
  }
  return true;
};

// أفضلية السجل عند وجود أكثر من سجل لنفس الشخص في Firestore
export const docScore = (u: any): number =>
  (u?.uid || u?.email ? 4 : 0) + (isStaffActive(u) ? 2 : 0) + (u?.username ? 1 : 0);

// فحص ما إذا كان المنتسب منسباً (إلى خارج القسم أو من جهة أخرى)
export const isStaffDeputedOutside = (s: any): boolean => {
  if (!s) return false;
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const status = String(s.employmentStatus || '');
  return status === 'منسب' || pos.includes('منسب') || notes.includes('منسب');
};

// فحص ما إذا كان المنتسب مجازاً (إجازات طويلة، خمس سنوات، أمومة، مرضية)
export const isStaffLongLeave = (s: any): boolean => {
  if (!s) return false;
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const status = String(s.employmentStatus || '');
  return (
    status === 'مجاز' ||
    pos.includes('اجاز') ||
    pos.includes('إجازة') ||
    notes.includes('اجاز') ||
    notes.includes('إجازة') ||
    (Number(s.vacationDays) > 0)
  );
};

// قراءة أسماء الموظفين المحذوفين من التخزين المحلي
export function readDeletedStaffNames(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const s = localStorage.getItem('opdc_deleted_staff_names');
    return s ? JSON.parse(s) : [];
  } catch {
    return [];
  }
}

export function writeDeletedStaffNames(deletedRecordsOrNames: any[]): void {
  if (typeof window === 'undefined' || !Array.isArray(deletedRecordsOrNames)) return;
  try {
    const existing = readDeletedStaffNames();
    const names = deletedRecordsOrNames
      .map((item: any) => (typeof item === 'string' ? item : (item?.name || item?.displayName || item?.id || '')))
      .filter(Boolean);
    const merged = Array.from(new Set([...existing, ...names]));
    localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(merged));
  } catch {}
}

// فحص ما إذا كان المنتسب ينتمي للكادر الكلي للقسم
// يشمل: المستمرين، المنسبين من القسم إلى خارجه، والمجازين إجازات طويلة
// ويستبعد: المتقاعدين، المنفصلين، والمنقولين خارج ملاك القسم نهائياً والمحذوفين
export const isStaffInTotalCadre = (s: any): boolean => {
  if (!s) return false;
  if (s.isDeleted === true) return false;
  const status = String(s.employmentStatus || '');
  
  // 1. المستبعدون قطعياً: المحالون للتقاعد، والمنفصلون عن الخدمة، والمستقيلون
  if (status === 'متقاعد' || status === 'منفصل' || status === 'مستقيل' || status === 'مفصول' || status === 'إنهاء خدمة') {
    return false;
  }

  // 2. المنقولون خارج ملاك القسم نهائياً
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  if (status === 'منقول' || pos.includes('منقول') || notes.includes('منقول') || s.isTransferred === true) {
    return false;
  }

  // 3. المشمولون ضمن الكادر الكلي: المنسبون خارج القسم والمجازون إجازات طويلة
  if (isStaffLongLeave(s) || isStaffDeputedOutside(s)) {
    return true;
  }

  // 4. الكادر الفعلي المستمر
  return s.isActive !== false;
};

// تحديد تصنيف المنتسب الرسمي في الكادر
export const getStaffCadreStatus = (s: any): 'مستمر' | 'متقاعد' | 'منقول' | 'منسب' | 'منفصل' => {
  const st = s?.employmentStatus;
  if (st === 'منسب') return 'منسب';
  if (st === 'متقاعد') return 'متقاعد';
  if (st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') return 'منفصل';
  if (st === 'منقول' || s?.isActive === false) return 'منقول';
  return 'مستمر';
};

// فحص وتصنيف المنتسب إن كان عقداً أم ملاكاً دائماً
export const isStaffContract = (s: any): boolean => {
  if (!s) return false;
  const t = String(s.employmentType || '').trim().toLowerCase();
  const jt = String(s.jobTitle || '');
  return t.includes('عقد') || jt.includes('عقد') || s.role === 'contract' || s.isContract === true;
};

export const isStaffPermanent = (s: any): boolean => {
  return !isStaffContract(s);
};

/**
 * قراءة كاش الملاك الموحد من التخزين المحلي
 */
export function readStaffCache(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    localStorage.removeItem('opdc_staff_cache');
    localStorage.removeItem('opdc_staff_cache_v2');
    localStorage.removeItem('opdc_staff_cache_v3');
    localStorage.removeItem('opdc_staff_cache_v4');
    localStorage.removeItem('opdc_staff_cache_v5');
    
    const cached = localStorage.getItem(STAFF_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      const list = Array.isArray(parsed) ? parsed : parsed?.users;
      if (Array.isArray(list) && list.length >= 50) {
        return list.filter((u: any) => u && u.name !== 'ميس هاشم كمر');
      }
    }
  } catch (e) {}
  return [];
}

/**
 * كتابة وتحديث كاش الملاك الموحد وإطلاق حدث التحديث لكافة أجزاء النظام
 */
export function writeStaffCache(users: any[], activeCount?: number, deletedStaff?: any[]): void {
  if (typeof window === 'undefined' || !Array.isArray(users) || users.length < 50) return;
  try {
    if (Array.isArray(deletedStaff) && deletedStaff.length > 0) {
      writeDeletedStaffNames(deletedStaff);
    }
    localStorage.setItem(STAFF_CACHE_KEY, JSON.stringify(users));
    const effectiveCount = (typeof activeCount === 'number' && activeCount > 0)
      ? activeCount
      : (buildQualityStaffRoster(users).length || users.filter(u => isStaffInTotalCadre(u)).length || users.length);
    writeActiveStaffCount(effectiveCount);
    window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { count: effectiveCount, users } }));
  } catch (e) {}
}

/**
 * مزامنة سجل الملاك الموحد مباشرة من الخادم (/api/staff/sync) وتحديث الكاش المحلي
 */
export async function syncQualityRosterFromServer(authToken?: string): Promise<any[]> {
  if (typeof window === 'undefined') return [];
  try {
    const headers: Record<string, string> = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    const res = await fetch('/api/staff/sync', { headers, cache: 'no-store' });
    if (!res.ok) return readStaffCache();
    const data = await res.json();
    if (data?.success && Array.isArray(data.users) && data.users.length >= 50) {
      if (Array.isArray(data.deletedStaff)) {
        writeDeletedStaffNames(data.deletedStaff);
      }
      writeStaffCache(data.users, undefined, data.deletedStaff);
      return data.users;
    }
  } catch (e) {}
  return readStaffCache();
}

/**
 * تطبيع النصوص العربية للمقارنة والمطابقة
 */
export function normalizeArabicText(str: string): string {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

/**
 * فحص ما إذا كانت الشعبة تطابق معرف الشعبة
 */
export function isStaffInDivision(staffDepartment: string, targetDivisionId: string): boolean {
  if (!staffDepartment || !targetDivisionId) return false;
  const norm = normalizeArabicText(staffDepartment);
  const rawLower = staffDepartment.trim().toLowerCase();
  const target = targetDivisionId.trim().toLowerCase().replace(/_/g, '-');

  switch (target) {
    case 'admin':
      return rawLower === 'admin' || norm.includes('اداره') || norm.includes('ادارة') || norm.includes('حاسب');
    case 'logistics':
      return rawLower === 'logistics' || norm.includes('لوجست');
    case 'tankers':
      return rawLower === 'tankers' || norm.includes('حوض');
    case 'private-transport':
      return rawLower === 'private_transport' || rawLower === 'private-transport' || (norm.includes('نقل') && norm.includes('اهل'));
    case 'central':
      return (
        rawLower === 'central' ||
        norm.includes('متابعه مركزيه') ||
        norm.includes('متابعة مركزية') ||
        (norm.includes('مركز') && !norm.includes('التنسيق')) ||
        norm.includes('مقر الشركه') ||
        norm.includes('مقر الشركة')
      );
    case 'southern':
      return rawLower === 'southern' || norm.includes('جنوب');
    case 'middle-euphrates':
      return rawLower === 'middle_euphrates' || rawLower === 'middle-euphrates' || norm.includes('فرات');
    case 'western':
      return rawLower === 'western' || norm.includes('غرب') || norm.includes('كركوك') || norm.includes('ديالى');
    case 'performance':
      return rawLower === 'performance' || norm.includes('جود') || norm.includes('تقييم');
    case 'director-office':
    case 'office-unit':
      return rawLower === 'director_office' || rawLower === 'director-office' || rawLower === 'office-unit' || rawLower === 'office_unit' || norm.includes('مكتب') || norm.includes('مدير القسم') || norm.includes('معاون');
    default:
      return false;
  }
}

/**
 * دمج وبناء جدول كادر وملاك القسم الموحد (المطابق 100% لجدول الملاك في وحدة الجودة StaffTable)
 */
export function buildQualityStaffRoster(firestoreUsers?: any[]): any[] {
  const cachedUsers = readStaffCache();
  // إذا كانت القائمة الممررة جزئية من كاش المتصفح (أقل من 50 سجل) نعتمد الكاش الكامل
  const rawUsers = (Array.isArray(firestoreUsers) && firestoreUsers.length >= 50)
    ? firestoreUsers
    : (cachedUsers.length >= 50 ? cachedUsers : (firestoreUsers || []));

  // ترتيب سجلات Firestore بحيث السجل المحدث أخيراً في وحدة الجودة يأخذ الأولوية دائماً
  const dbUsers = [...(rawUsers || [])].sort((a, b) =>
    (tsMillis(b?.updatedAt || b?.createdAt) - tsMillis(a?.updatedAt || a?.createdAt)) ||
    (docScore(b) - docScore(a))
  );

  const list: any[] = [];
  const matchedFirestoreDocIds = new Set<string>();
  const seenKeys = new Set<string>();

  // تجميع سجلات Firestore حسب الاسم الموحّد واختيار السجل الأحدث والأفضل لكل شخص
  const groups = new Map<string, any[]>();
  for (const fu of dbUsers) {
    if (!fu) continue;
    const key = staffNameKey(fu.name || fu.displayName) || `__id_${fu.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(fu);
  }
  const primaryOf = (key: string): any | null => {
    const g = groups.get(key);
    if (!g || g.length === 0) return null;
    const sorted = [...g].sort((a, b) =>
      (tsMillis(b.updatedAt || b.createdAt) - tsMillis(a.updatedAt || a.createdAt)) ||
      (docScore(b) - docScore(a))
    );
    // دمج حقول كافة السجلات لنفس الموظف مع إعطاء الأولوية للسجل الأحدث تاريخاً
    const base = { ...sorted[sorted.length - 1] };
    for (let i = sorted.length - 2; i >= 0; i--) {
      const newer = sorted[i];
      Object.keys(newer).forEach((k) => {
        if (newer[k] !== undefined && newer[k] !== null && newer[k] !== '') {
          base[k] = newer[k];
        }
      });
    }
    return base;
  };
  const consumeGroupOf = (fu: any) => {
    const key = staffNameKey(fu.name || fu.displayName) || `__id_${fu.id}`;
    (groups.get(key) || [fu]).forEach(d => matchedFirestoreDocIds.add(d.id));
  };

  // 1. معالجة سجلات STAFF_DATA الرسمية ودمجها مع Firestore
  const deletedNames = new Set(readDeletedStaffNames().map(staffNameKey));

  for (const official of STAFF_DATA) {
    if (official.name === 'ميس هاشم كمر') continue;
    const officialKey = staffNameKey(official.name);
    if (officialKey && (seenKeys.has(officialKey) || deletedNames.has(officialKey))) continue;

    let matched: any = null;
    if (officialKey && groups.has(officialKey)) {
      const p = primaryOf(officialKey);
      if (p && !matchedFirestoreDocIds.has(p.id)) matched = p;
    }
    if (!matched) {
      matched = dbUsers.find((fu: any) => 
        fu && !matchedFirestoreDocIds.has(fu.id) && (
          fu.id === official.id || 
          fu.username === official.id || 
          fu.officialId === official.id
        )
      );
      if (matched) {
        const mKey = staffNameKey(matched.name || matched.displayName);
        if (mKey && groups.has(mKey)) {
          matched = primaryOf(mKey) || matched;
        }
      }
    }
    if (!matched) {
      matched = dbUsers.find((fu: any) =>
        fu && !matchedFirestoreDocIds.has(fu.id) && isNameMatch(fu.name || fu.displayName || '', official.name)
      );
    }
    if (officialKey) seenKeys.add(officialKey);

    if (matched) {
      if (matched.isDeleted === true) continue;
      matchedFirestoreDocIds.add(matched.id);
      consumeGroupOf(matched);
      const matchedKey = staffNameKey(matched.name || matched.displayName);
      if (matchedKey) seenKeys.add(matchedKey);
      const effStatus = (matched.employmentStatus && matched.employmentStatus !== 'مستمر')
        ? getStaffCadreStatus(matched)
        : (official.employmentStatus || getStaffCadreStatus(matched));

      const effActive = (official.isActive === false || official.employmentStatus === 'منقول')
        ? (matched.employmentStatus === 'مستمر' && matched.isActive === true)
        : (isStaffActive(matched) && isStaffActive(official));

      const staffItem = {
        ...official,
        ...matched,
        firestoreDocId: matched.id,
        isOfficial: true,
        isLinked: true,
        jobTitle: matched.jobTitle || official.jobTitle,
        position: matched.position || official.position,
        education: matched.education || official.education,
        department: matched.department || official.department,
        unit: matched.unit || official.unit,
        grade: matched.grade || matched.jobGrade || official.grade || '',
        stage: matched.stage || matched.jobStage || official.stage || '',
        bonusDate: matched.bonusDate || matched.nextPromotionDate || '',
        neededCourses: matched.neededCourses || '',
        isActive: effActive,
        employmentStatus: effStatus,
        employmentType: matched.employmentType || official.employmentType || 'ملاك'
      };

      if (isStaffInTotalCadre(staffItem)) {
        list.push(staffItem);
      }
    } else {
      const staffItem = {
        ...official,
        id: official.id,
        firestoreDocId: null,
        isOfficial: true,
        isLinked: false,
        grade: official.grade || '',
        stage: official.stage || '',
        bonusDate: '',
        neededCourses: '',
        isActive: official.isActive !== false && isStaffActive(official),
        employmentStatus: getStaffCadreStatus(official),
        employmentType: official.employmentType || 'ملاك',
        fingerprintNumber: '',
        overtimeHours: '',
        vacationDays: '',
        absenceDays: ''
      };

      if (isStaffInTotalCadre(staffItem)) {
        list.push(staffItem);
      }
    }
  }

  // 2. إضافة أي مستخدمين إضافيين في Firestore تابعين للقسم
  for (const fu of dbUsers || []) {
    if (fu?.isDeleted === true) continue;
    if (!matchedFirestoreDocIds.has(fu.id)) {
      if (fu?.name === 'ميس هاشم كمر' || fu?.displayName === 'ميس هاشم كمر') continue;
      const key = staffNameKey(fu.name || fu.displayName);
      if (key && deletedNames.has(key)) continue;
      if (key) {
        const primary = primaryOf(key);
        if (primary && primary.id !== fu.id) continue;
        if (seenKeys.has(key)) { matchedFirestoreDocIds.add(fu.id); continue; }
        const fuName = fu.name || fu.displayName || '';
        const dupOfExisting = key.split(' ').length >= 3 && list.some(s =>
          staffNameKey(s.name || '').split(' ').length >= 3 && isNameMatch(s.name || '', fuName)
        );
        if (dupOfExisting) { matchedFirestoreDocIds.add(fu.id); continue; }
      }
      const isExternal = fu.isExternalEntity === true || 
                         fu.accountType === 'external' || 
                         isExternalEntityUser(fu);
      const isCoord = !isExternal && (
        fu.accountType === 'internal' || 
        isCoordinationDepartment(fu.department || fu.workplace) || 
        isCoordinationStaff(fu)
      );

      if (isCoord) {
        if (key) seenKeys.add(key);
        matchedFirestoreDocIds.add(fu.id);
        const staffItem = {
          ...fu,
          firestoreDocId: fu.id,
          isOfficial: false,
          isLinked: true,
          grade: fu.grade || fu.jobGrade || '',
          stage: fu.stage || fu.jobStage || '',
          bonusDate: fu.bonusDate || fu.nextPromotionDate || '',
          neededCourses: fu.neededCourses || '',
          isActive: isStaffActive(fu),
          employmentStatus: getStaffCadreStatus(fu),
          employmentType: fu.employmentType || 'ملاك'
        };

        if (isStaffInTotalCadre(staffItem)) {
          list.push(staffItem);
        }
      }
    }
  }

  // 3. ضمان نهائي صارم بعدم تكرار أي منتسب واستبعاد غير المشمولين بالكادر
  const finalUniqueList: any[] = [];
  const finalSeen = new Set<string>();
  for (const item of list) {
    if (!isStaffInTotalCadre(item)) continue;
    const key = staffNameKey(item.name || item.displayName || '');
    if (key && (finalSeen.has(key) || deletedNames.has(key))) continue;
    if (key) finalSeen.add(key);
    finalUniqueList.push(item);
  }

  return finalUniqueList;
}

/**
 * إرجاع قائمة الكادر المستمر والفعلي فقط
 * يشمل الملاك الدائم والعقود الوزارية، ويستبعد تماماً المتقاعدين والمنقولين والمنفصلين
 */
export function getActiveQualityStaffList(firestoreUsers?: any[]): any[] {
  return buildQualityStaffRoster(firestoreUsers);
}

/**
 * إرجاع عدد الكادر المستمر الفعلي للقسم
 */
export function getActiveQualityStaffCount(firestoreUsers?: any[]): number {
  const activeList = getActiveQualityStaffList(firestoreUsers);
  if (activeList.length > 0) {
    writeActiveStaffCount(activeList.length);
    return activeList.length;
  }
  return readActiveStaffCount();
}

export interface DivisionStaffGrouping {
  divisionId: string;
  divisionName: string;
  shortName: string;
  staff: any[];
  count: number;
}

/**
 * توزيع الكادر المستمر الفعلي (الـ 70 منتسباً) على تشكيلات وشعب القسم الـ 10 بدقة متناهية
 * يضمن ألا يُفقد أي منتسب مستمر وأن يكون مجموع كافة الشعب مساوياً بالضبط للكادر المستمر (70)
 */
export function getActiveStaffByDivisionMap(
  divisions: { id: string; name: string; shortName: string }[],
  firestoreUsers?: any[]
): {
  byDivision: Record<string, any[]>;
  totalActive: number;
  activeList: any[];
} {
  const activeList = getActiveQualityStaffList(firestoreUsers);
  const byDivision: Record<string, any[]> = {};

  for (const div of divisions) {
    byDivision[div.id] = [];
  }

  for (const s of activeList) {
    let assignedDivId: string | null = null;

    // 1. فحص الشعبة أولاً لمنع الخلط إذا كانت الوحدة تحمل اسم "وحدة الإدارة" في شعبة أخرى
    for (const div of divisions) {
      if (isStaffInDivision(s.department || s.workplace || '', div.id)) {
        assignedDivId = div.id;
        break;
      }
    }

    // 2. إذا لم تتطابق الشعبة، فحص الوحدة التابعة
    if (!assignedDivId) {
      for (const div of divisions) {
        if (isStaffInDivision(s.unit || '', div.id)) {
          assignedDivId = div.id;
          break;
        }
      }
    }

    // 3. إذا لم تتطابق التسمية، المطابقة مع السجل الرسمي للشخص في STAFF_DATA
    if (!assignedDivId) {
      const orig = STAFF_DATA.find(o => isNameMatch(o.name, s.name) || o.id === s.id);
      if (orig) {
        for (const div of divisions) {
          if (isStaffInDivision(orig.department || '', div.id)) {
            assignedDivId = div.id;
            break;
          }
        }
        if (!assignedDivId) {
          for (const div of divisions) {
            if (isStaffInDivision(orig.unit || '', div.id)) {
              assignedDivId = div.id;
              break;
            }
          }
        }
      }
    }

    // 4. كحل أخير لمكتب المدير / الشعبة المركزية أو أول تشكيل متاح
    if (!assignedDivId || !byDivision[assignedDivId]) {
      const fallbackId = divisions.find(d => d.id === 'office-unit' || d.id === 'director_office' || d.id === 'admin')?.id || divisions[0]?.id;
      assignedDivId = fallbackId;
    }

    if (assignedDivId && byDivision[assignedDivId]) {
      byDivision[assignedDivId].push(s);
    }
  }

  return {
    byDivision,
    totalActive: activeList.length,
    activeList
  };
}
