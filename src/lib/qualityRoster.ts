
  // STRICT_INTERNAL_CADRE_ONLY: جدول الملاك حصري للقسم والتشكيلات الـ 10
  const isExternalEntity = (user: any) => {
    if (!user) return false;
    if (user.role === 'external' || user.isExternal) return true;
    if (user.externalEntity && user.externalEntity !== 'قسم التنسيق والمتابعة المركزي') return true;
    const dept = (user.department || user.workplace || '').trim();
    if (dept.includes('هيأة') || dept.includes('هياة') || dept.includes('النزاهة') || dept.includes('خارجي')) {
      if (!dept.includes('قسم التنسيق') && !dept.includes('المقر')) return true;
    }
    return false;
  };

/**
 * المصدر الموحد الشامل لكادر وملاك قسم التنسيق والمتابعة المركزي
 * يضمن التطابق التام (100%) بين:
 * 1. جدول ملاك ومنتسبي القسم في وحدة الجودة (StaffTable)
 * 2. بطاقة وعداد الكادر المستمر في الواجهة الخارجية (70 موظف مستمر)
 * 3. الموقف الصباحي العام لكافة شعب القسم (CentralMorningStatusDashboard)
 * 4. الموقف الصباحي لكل شعبة من الشعب الـ 10 (DivisionMorningStatusSection)
 */

import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { db, auth, storage } from '@/lib/firebase';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  writeBatch
} from 'firebase/firestore';
import {
  ref as storageRef,
  getDownloadURL,
  uploadString
} from 'firebase/storage';
import { 
  cleanPersonName, 
  normalizeArabic, 
  isNameMatch,
  formatPolitePersonName 
} from '@/lib/syncEngine';
import { 
  isCoordinationDepartment, 
  isCoordinationStaff, 
  isExternalEntityUser 
} from '@/lib/departments';

export const STAFF_CACHE_KEY = 'opdc_staff_cache_v7';
export const STAFF_OVERRIDES_CACHE_KEY = 'opdc_staff_overrides_v7';
export const ACTIVE_STAFF_COUNT_KEY = 'opdc_active_staff_count_v7';
export const STAFF_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 ساعة كحد أقصى للقطة الكاش المحلية
export const QUALITY_ROSTER_CHANNEL_NAME = 'opdc_quality_roster_sync';

/**
 * التحقق مما إذا كانت توجد لقطة سحابية حديثة وموثّقة زمنياً لكادر القسم في التخزين المحلي
 */
export function hasFreshStaffCloudCache(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(STAFF_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed && !Array.isArray(parsed) && typeof parsed.cachedAt === 'number' && Array.isArray(parsed.users) && parsed.users.length > 0) {
      return (Date.now() - parsed.cachedAt) <= STAFF_CACHE_TTL_MS;
    }
  } catch {}
  return false;
}
export const QUALITY_ROSTER_STORAGE_PATH = 'public/quality_roster/staff_overrides.json';
export const QUALITY_DELETED_STORAGE_PATH = 'public/quality_roster/deleted_staff.json';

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
import { parseLooseDate } from '@/lib/staffSheet';
export const staffNameKey = (n: string) => normalizeArabic(cleanPersonName(n || ''));

export const tsMillis = (t: any, u?: any): number => {
  if (u && typeof u.updatedAtMs === 'number' && u.updatedAtMs > 0) return u.updatedAtMs;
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
  const st = String(s.employmentStatus || '').trim();
  if (st === 'متقاعد' || st === 'منقول' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') {
    return false;
  }
  return true;
};

// أفضلية السجل عند وجود أكثر من سجل لنفس الشخص في Firestore
export const docScore = (u: any): number =>
  (u?.isQualityRosterOverride ? 8 : 0) + (u?.uid || u?.email ? 4 : 0) + (isStaffActive(u) ? 2 : 0) + (u?.username ? 1 : 0);

// فحص ما إذا كان المنتسب منسباً (إلى خارج القسم أو من جهة أخرى)
/** حالة مؤقتة (منسب/مجاز) انتهت مدتها: الموظف يرجع «مستمر» تلقائياً بعد تاريخ «لغاية» */
export const isTemporaryStatusExpired = (s: any): boolean => {
  if (!s || !s.statusUntil) return false;
  const st = String(s.employmentStatus || '').trim();
  // يشمل «منسب خارج القسم» و«منسب إلى القسم» حتى ينتهي التنسيب تلقائياً بعد تاريخ «لغاية»
  if (st && !st.startsWith('منسب') && st !== 'مجاز') return false;
  const d = parseLooseDate(s.statusUntil);
  if (!d) return false;
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
  return Date.now() > end.getTime();
};

export const isStaffDeputedInside = (s: any): boolean => {
  if (!s) return false;
  if (isTemporaryStatusExpired(s)) return false;
  if (s.deputationType === 'in') return true;
  const status = String(s.employmentStatus || '').trim();
  if (status === 'منسب إلى القسم' || status === 'منسب الى القسم') return true;
  const text = `${s.position || ''} ${s.statusNotes || ''} ${s.notes || ''}`;
  return text.includes('منسب إلى القسم') || text.includes('منسب الى القسم') || text.includes('منسب من ');
};

export const isStaffDeputedOutside = (s: any): boolean => {
  if (!s) return false;
  if (isTemporaryStatusExpired(s)) return false;
  if (isStaffDeputedInside(s)) return false;
  if (s.deputationType === 'out') return true;
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const status = String(s.employmentStatus || '').trim();
  return status === 'منسب خارج القسم' || status === 'منسب' || pos.includes('منسب') || notes.includes('منسب');
};

export const isStaffDeputed = (s: any): boolean => isStaffDeputedOutside(s) || isStaffDeputedInside(s);

// فحص ما إذا كان المنتسب مجازاً (إجازات طويلة، خمس سنوات، أمومة، مرضية)
export const isStaffLongLeave = (s: any): boolean => {
  if (!s) return false;
  if (isTemporaryStatusExpired(s)) return false;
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

/**
 * فك وإلغاء علامة الحذف لمنتسب أعيدت إضافته أو تفعيله لضمان بقائه في الكادر
 */
export function unmarkStaffDeleted(nameOrKey: string): void {
  if (typeof window === 'undefined' || !nameOrKey) return;
  try {
    const key = staffNameKey(nameOrKey);
    const existing = readDeletedStaffNames();
    const filtered = existing.filter(k => staffNameKey(k) !== key && k !== nameOrKey);
    localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(filtered));
  } catch {}
}

// فحص ما إذا كان المنتسب ينتمي للكادر الكلي للقسم
// يشمل: المستمرين، المنسبين من القسم إلى خارجه، والمجازين إجازات طويلة
// ويستبعد: المتقاعدين، المنفصلين، والمنقولين خارج ملاك القسم نهائياً والمحذوفين
export const isStaffInTotalCadre = (s: any): boolean => {
  if (!s) return false;
  if (s.isDeleted === true) return false;
  const status = String(s.employmentStatus || '').trim();
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const rawName = String(s.name || s.fullName || '').trim();

  // 1. المستبعدون قطعياً: المحالون للتقاعد، والمنفصلون عن الخدمة، والمستقيلون، والمنقولون
  const isRetired = status === 'متقاعد' || status === 'تقاعد' || pos.includes('تقاعد') || notes.includes('تقاعد');
  const isTransferred = status === 'منقول' || s.isTransferred === true || pos.includes('منقول') || notes.includes('منقول');
  const isExcludedByName = 
    s.id === 'salima_khidhir' ||
    s.id === 'abduladhim_raheem' ||
    s.id === 'anwar_subhi' ||
    s.id === 'murtadha_niema' ||
    s.id === 'mohammed_khalid';

  if (isRetired || isTransferred || status === 'منفصل' || status === 'مستقيل' || status === 'مفصول' || status === 'إنهاء خدمة' || isExcludedByName) {
    const isExplicitOverrideActive = s.isQualityRosterOverride && s.isActive !== false && (status === 'مستمر' || status === 'منسب' || status === 'منسب خارج القسم' || status === 'منسب إلى القسم' || status === 'منسب الى القسم' || status === 'مجاز') && s.isDeleted !== true && !isExcludedByName;
    if (!isExplicitOverrideActive) {
      return false;
    }
  }

  // 2. إذا تم تحديد الحالة صراحة كـ "مستمر" أو منسب (خارج/داخل القسم) أو وجد تعديل معتمد
  const isExplicitlyContinuing = status === 'مستمر' || ((s.isQualityRosterOverride || s.addedViaRoster) && s.isActive !== false);
  if (isExplicitlyContinuing) {
    return true;
  }

  // 3. المشمولون ضمن الكادر الكلي: المنسبون (خارج القسم وإلى القسم) والمجازون إجازات طويلة
  if (isStaffLongLeave(s) || isStaffDeputedOutside(s) || isStaffDeputedInside(s) || status === 'منسب' || status === 'منسب خارج القسم' || status === 'منسب إلى القسم' || status === 'منسب الى القسم') {
    return true;
  }

  // 5. الموظف الرسمي ضمن ملاك وكادر القسم (STAFF_DATA أو isOfficial أو عضو كادر معتمد)
  // يبقى محسوباً ومثبتاً في كادر ملاك القسم طالما لم ينقل أو يتقاعد أو ينفصل
  if (s.isOfficial === true || s.isCadreMember === true) {
    return true;
  }

  // 6. الكادر الفعلي المستمر للحسابات الإضافية
  return s.isActive !== false;
};

// تحديد تصنيف المنتسب الرسمي في الكادر
export const getStaffCadreStatus = (s: any): 'مستمر' | 'متقاعد' | 'منقول' | 'منسب' | 'منسب خارج القسم' | 'منسب إلى القسم' | 'منفصل' => {
  const st = String(s?.employmentStatus || '').trim();
  if (st === 'منسب خارج القسم') return 'منسب خارج القسم';
  if (st === 'منسب إلى القسم' || st === 'منسب الى القسم') return 'منسب إلى القسم';
  if (st === 'منسب') return s?.deputationType === 'in' ? 'منسب إلى القسم' : 'منسب خارج القسم';
  if (st === 'متقاعد') return 'متقاعد';
  if (st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') return 'منفصل';
  if (st === 'منقول') return 'منقول';
  return 'مستمر';
};

// فحص وتصنيف المنتسب إن كان عقداً أم ملاكاً دائماً
export const isStaffContract = (s: any): boolean => {
  if (!s) return false;
  const t = String(s.employmentType || '').trim().toLowerCase();
  const jt = String(s.jobTitle || '');
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const hasContractWord = (v: string) => v.includes('عقد') || v.includes('عقود') || v.includes('اجر يومي') || v.includes('أجر يومي');
  return hasContractWord(t) || hasContractWord(jt) || hasContractWord(pos) || notes.includes('موظف عقد') || notes.includes('موظفة عقد') || s.role === 'contract' || s.isContract === true;
};

export const isStaffPermanent = (s: any): boolean => {
  return !isStaffContract(s);
};

/**
 * كاش ذاكرة لحظي لمنع إعادة JSON.parse و buildQualityStaffRoster عشرات المرات في كل رندر
 */
let _memOverridesVersion = 0;
let _memOverridesRaw: string | null = null;
let _memOverridesParsed: Record<string, any> = {};

let _memStaffCacheVersion = 0;
let _memStaffCacheRaw: string | null = null;
let _memStaffCacheOverridesVer = -1;
let _memStaffCacheParsed: any[] = [];

let _memRosterInputRef: any[] | undefined = undefined;
let _memRosterCacheVer = -1;
let _memRosterOverridesVer = -1;
let _memRosterResult: any[] | null = null;

export function invalidateQualityRosterMemo(): void {
  _memOverridesVersion++;
  _memStaffCacheVersion++;
  _memRosterResult = null;
}

/**
 * قراءة كاش التعديلات الفورية لجدول الملاك في وحدة الجودة
 */
export function readStaffOverridesCache(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STAFF_OVERRIDES_CACHE_KEY);
    if (raw === _memOverridesRaw) return _memOverridesParsed;
    _memOverridesRaw = raw;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        _memOverridesParsed = parsed;
        _memOverridesVersion++;
        return parsed;
      }
    }
    _memOverridesParsed = {};
    _memOverridesVersion++;
  } catch (_) {}
  return {};
}

export function writeStaffOverridesCache(overrides: Record<string, any>): void {
  if (typeof window === 'undefined' || !overrides || typeof overrides !== 'object') return;
  try {
    const current = readStaffOverridesCache();
    const merged = { ...current, ...overrides };
    const serialized = JSON.stringify(merged);
    localStorage.setItem(STAFF_OVERRIDES_CACHE_KEY, serialized);
    _memOverridesRaw = serialized;
    _memOverridesParsed = merged;
    _memOverridesVersion++;
    _memRosterResult = null;
  } catch (_) {}
}

/**
 * دمج سجلات الموظفين مع التعديلات اللحظية من وحدة الجودة
 */
/** حقول يملكها جدول الملاك (لا تغلبها وثيقة حساب الدخول) */
const ROSTER_OWNED_FIELDS = ['name', 'previousName', 'department', 'unit', 'position', 'jobTitle', 'education', 'grade', 'employmentType', 'employmentStatus', 'deputationType', 'deputationEntity', 'statusNotes', 'hireDate', 'employeeNumber',
  'unifiedJobNumber', 'fingerprintNumber', 'sheet', 'hrFile', 'hrForm', 'hrFileSource', 'hrFileUpdatedAt', 'sheetImportAt', 'sheetOrder', 'statusUntil'];

/** هل السجل محذوف فعلاً؟ إذا وُجد استيراد ملف أحدث من تاريخ الإزالة بالاستيراد (removedBySpssImport) فعلامة الحذف القديمة ملغاة، أما الحذف اليدوي الصريح فيبقى سارياً دائماً */
export const isEffectivelyDeletedRosterDoc = (u: any): boolean => {
  if (!u || u.isDeleted !== true) return false;
  const del = tsMillis(u.deletedAt);
  const imp = tsMillis(u.sheetImportAt);
  const rem = tsMillis(u.removedBySpssImport);
  if (del > 0 && del >= imp) return true;
  if (rem > 0 && imp > rem) return false;
  return true;
};

export function mergeQualityRosterOverrides(baseUsers: any[], overrideUsersOrMap?: any[] | Record<string, any>): any[] {
  const map = new Map<string, any>();
  const deletedSet = new Set(readDeletedStaffNames().map(staffNameKey));

  const addRecord = (u: any, isOverride = false) => {
    if (!u || typeof u !== 'object') return;
    if (u.name === 'ميس هاشم كمر' || u.displayName === 'ميس هاشم كمر') return;
    const docId = String(u.id || u.firestoreDocId || u.officialId || u.username || u.name || '').trim();
    if (!docId) return;
    const effDeleted = isEffectivelyDeletedRosterDoc(u);
    const cleanedU = (!effDeleted && u.isDeleted === true) ? { ...u, isDeleted: false } : u;
    const nKey = staffNameKey(cleanedU.name || cleanedU.displayName || '');
    if (effDeleted || (nKey && deletedSet.has(nKey))) {
      map.delete(docId);
      return;
    }
    const existing = map.get(docId);
    if (!existing) {
      map.set(docId, { ...cleanedU, id: docId, ...(isOverride ? { isQualityRosterOverride: true } : {}) });
    } else {
      const existingTime = tsMillis(existing.updatedAt || existing.createdAt, existing);
      const incomingTime = tsMillis(cleanedU.updatedAt || cleanedU.createdAt, cleanedU);
      // الأحدث يغلب: تعديل الملاك القديم لا يلغي تعديلاً أحدث جرى على الحساب (والعكس)
      if (incomingTime >= existingTime || existingTime === 0) {
        map.set(docId, { ...existing, ...cleanedU, id: docId, ...(isOverride || cleanedU.isQualityRosterOverride ? { isQualityRosterOverride: true } : {}) });
      } else {
        map.set(docId, { ...cleanedU, ...existing, id: docId });
      }
    }
  };

  (baseUsers || []).forEach(u => addRecord(u, Boolean(u?.isQualityRosterOverride)));

  const localOverrides = readStaffOverridesCache();
  Object.values(localOverrides).forEach(u => addRecord(u, true));

  if (Array.isArray(overrideUsersOrMap)) {
    overrideUsersOrMap.forEach(u => addRecord(u, true));
  } else if (overrideUsersOrMap && typeof overrideUsersOrMap === 'object') {
    Object.values(overrideUsersOrMap).forEach(u => addRecord(u, true));
  }

  // بيانات جدول الملاك (الاسم الرباعي واللقب وتفاصيل ملف الملاك) تبقى من سجل الملاك نفسه حتى لو كانت وثيقة
  // حساب الدخول بنفس المعرف أحدث (تتحدث مع كل دخول) — وإلا يرجع الاسم الثلاثي والبيانات القديمة بعد الاستيراد
  const overrideById = new Map<string, any>();
  const collect = (u: any) => {
    if (!u || typeof u !== 'object') return;
    const id = String(u.id || u.firestoreDocId || u.officialId || u.username || u.name || '').trim();
    if (!id || isEffectivelyDeletedRosterDoc(u)) return;
    if (!(u.sheetImportAt || u.isCadreMember || u.addedViaRoster)) return;
    const prev = overrideById.get(id);
    const uTime = Math.max(tsMillis(u.updatedAt || u.createdAt, u), tsMillis(u.sheetImportAt));
    const pTime = prev ? Math.max(tsMillis(prev.updatedAt || prev.createdAt, prev), tsMillis(prev.sheetImportAt)) : -1;
    if (!prev || uTime >= pTime) overrideById.set(id, u);
  };
  (baseUsers || []).filter((u: any) => u?.isQualityRosterOverride).forEach(collect);
  Object.values(localOverrides).forEach(collect);
  if (Array.isArray(overrideUsersOrMap)) overrideUsersOrMap.forEach(collect);
  else if (overrideUsersOrMap && typeof overrideUsersOrMap === 'object') Object.values(overrideUsersOrMap).forEach(collect);
  overrideById.forEach((ovr, id) => {
    const cur = map.get(id);
    if (!cur) return;
    const fixed = { ...cur };
    ROSTER_OWNED_FIELDS.forEach((k) => {
      const v = ovr[k];
      if (v !== undefined && v !== null && v !== '') fixed[k] = v;
    });
    map.set(id, fixed);
  });

  return Array.from(map.values());
}

/**
 * قراءة كاش الملاك الموحد من التخزين المحلي (مع كاش ذاكرة فوري لتسريع الواجهة)
 */
let _legacyCachesCleaned = false;
export function readStaffCache(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    if (!_legacyCachesCleaned) {
      _legacyCachesCleaned = true;
      localStorage.removeItem('opdc_staff_cache');
      localStorage.removeItem('opdc_staff_cache_v2');
      localStorage.removeItem('opdc_staff_cache_v3');
      localStorage.removeItem('opdc_staff_cache_v4');
      localStorage.removeItem('opdc_staff_cache_v5');
      localStorage.removeItem('opdc_staff_cache_v6');
      localStorage.removeItem('opdc_staff_overrides_v6');
      localStorage.removeItem('opdc_active_staff_count_v6');
    }

    // تحديث نسخة overrides إن تغيّرت
    readStaffOverridesCache();
    const cached = localStorage.getItem(STAFF_CACHE_KEY);
    if (cached === _memStaffCacheRaw && _memStaffCacheOverridesVer === _memOverridesVersion) {
      return _memStaffCacheParsed;
    }

    let baseList: any[] = [];
    if (cached) {
      const parsed = JSON.parse(cached);
      const isEnvelope = parsed && !Array.isArray(parsed) && typeof parsed.cachedAt === 'number';
      const isExpired = isEnvelope && (Date.now() - parsed.cachedAt > STAFF_CACHE_TTL_MS);
      const list = isExpired ? [] : (Array.isArray(parsed) ? parsed : parsed?.users);
      if (Array.isArray(list)) {
        baseList = list.filter((u: any) => u && u.name !== 'ميس هاشم كمر');
      }
    }
    const merged = mergeQualityRosterOverrides(baseList);
    _memStaffCacheRaw = cached;
    _memStaffCacheOverridesVer = _memOverridesVersion;
    _memStaffCacheParsed = merged;
    _memStaffCacheVersion++;
    return merged;
  } catch (e) {}
  return [];
}

/**
 * كتابة وتحديث كاش الملاك الموحد وإطلاق حدث التحديث لكافة أجزاء النظام
 */
export function writeStaffCache(users: any[], activeCount?: number, deletedStaff?: any[]): void {
  if (typeof window === 'undefined' || !Array.isArray(users)) return;
  try {
    if (Array.isArray(deletedStaff) && deletedStaff.length > 0) {
      writeDeletedStaffNames(deletedStaff);
    }
    const existing = readStaffCache();
    const merged = users.length >= 50
      ? mergeQualityRosterOverrides(users)
      : mergeQualityRosterOverrides(existing, users);

    if (merged.length > 0) {
      const serialized = JSON.stringify({ users: merged, cachedAt: Date.now() });
      localStorage.setItem(STAFF_CACHE_KEY, serialized);
      _memStaffCacheRaw = serialized;
      _memStaffCacheOverridesVer = _memOverridesVersion;
      _memStaffCacheParsed = merged;
      _memStaffCacheVersion++;
      _memRosterResult = null;
    }
    const effectiveCount = (typeof activeCount === 'number' && activeCount > 0)
      ? activeCount
      : (buildQualityStaffRoster(merged).length || merged.filter(u => isStaffInTotalCadre(u)).length || 70);
    writeActiveStaffCount(effectiveCount);
    window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { count: effectiveCount, users: merged } }));
  } catch (e) {}
}

/**
 * حفظ تعديل أو إضافة منتسب في مركز المزامنة اللحظي لوحدة الجودة + Firebase Storage + BroadcastChannel
 * لضمان وصول التحديث فوراً لوحدة البصمة وكافة الشعب والوحدات حتى مع القيود القديمة لقواعد الأمان
 */
/**
 * حفظ مجموعة تعديلات للملاك دفعة واحدة (مثل التحديث من ملف SPSS):
 * كتابة مجمّعة في Firestore + تحديث واحد لملف التخزين بدل قراءة وكتابة الملف لكل موظف (كانت تتسابق وتضيع تعديلات).
 * ترجع عدد السجلات التي وصلت لقاعدة البيانات فعلاً.
 */
export let lastRosterSaveError = '';

function commitWithTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'deadline-exceeded' })), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export function describeFirestoreError(err: any): string {
  const code = String(err?.code || '').replace('firestore/', '');
  const msg = String(err?.message || '');
  if (code === 'resource-exhausted' || /quota|RESOURCE_EXHAUSTED/i.test(msg)) {
    return 'نفدت الحصة اليومية لقاعدة البيانات (Firestore Quota) — لن تُحفظ التعديلات حتى تتجدد الحصة أو تتم ترقية الخطة';
  }
  if (code === 'permission-denied') return 'ليست لديك صلاحية الحفظ في قاعدة البيانات';
  if (code === 'deadline-exceeded' || code === 'unavailable') {
    return 'لم يؤكد الخادم الحفظ خلال المهلة — قد تكون الحصة اليومية نفدت أو الاتصال ضعيف';
  }
  return 'تعذر الحفظ في قاعدة البيانات — تحقق من الاتصال والصلاحية';
}

export async function saveStaffOverridesBulk(
  records: Record<string, Record<string, any>>,
  options?: { remoteRecords?: Record<string, Record<string, any>> }
): Promise<{ saved: number; failed: number }> {
  const now = new Date().toISOString();
  const full: Record<string, any> = {};
  Object.entries(records || {}).forEach(([docId, payload]) => {
    if (!docId || !payload) return;
    full[docId] = { ...payload, id: docId, firestoreDocId: docId, isQualityRosterOverride: true, updatedAt: now, updatedAtMs: Date.now() };
  });
  const ids = Object.keys(full);
  if (ids.length === 0) return { saved: 0, failed: 0 };

  if (typeof window !== 'undefined') {
    writeStaffOverridesCache(full);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(QUALITY_ROSTER_CHANNEL_NAME);
        ids.forEach((docId) => bc.postMessage({ type: 'STAFF_UPDATED', docId, record: full[docId], ts: Date.now() }));
        bc.close();
      }
    } catch (_) {}
  }

  // الكتابة للسحابة بالحقول المتغيرة فقط (دمج) — مستندات أصغر = حفظ أسرع
  const remote: Record<string, any> = {};
  ids.forEach((docId) => {
    const r = options?.remoteRecords?.[docId];
    remote[docId] = r ? { ...r, id: docId, firestoreDocId: docId, isQualityRosterOverride: true, updatedAt: now, updatedAtMs: full[docId].updatedAtMs } : full[docId];
  });
  let saved = 0;
  let failed = 0;
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200));
  await Promise.all(chunks.map(async (chunk) => {
    const batch = writeBatch(db);
    chunk.forEach((docId) => batch.set(doc(db, 'quality_roster_hub', docId), remote[docId], { merge: true }));
    const mirrorBatch = writeBatch(db);
    chunk.forEach((docId) => mirrorBatch.set(doc(db, 'developer_chats', 'quality_roster_hub', 'messages', docId), remote[docId], { merge: true }));
    let ok = false;
    try {
      // عند نفاد حصة Firestore يعيد SDK المحاولة بصمت إلى ما لا نهاية — نحدد مهلة حتى يظهر الفشل للمستخدم
      await commitWithTimeout(batch.commit(), 45000);
      saved += chunk.length;
      ok = true;
    } catch (err) {
      console.warn('saveStaffOverridesBulk batch failed:', err);
      failed += chunk.length;
      lastRosterSaveError = describeFirestoreError(err);
    }
    // تحديث المرآة فقط عند نجاح الحفظ الأساسي (يوفر نصف عمليات الكتابة عند الفشل)
    if (ok) await mirrorBatch.commit().catch((err) => console.warn('saveStaffOverridesBulk mirror batch note:', err));
  }));

  // ملف التخزين يُحدَّث في الخلفية بدون انتظار (حتى لا يؤخر رسالة الإنجاز)
  void (async () => {
  try {
    const fileRef = storageRef(storage, QUALITY_ROSTER_STORAGE_PATH);
    let currentObj: Record<string, any> = {};
    try {
      const url = await getDownloadURL(fileRef);
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json && typeof json === 'object') currentObj = json;
      }
    } catch (_) {}
    ids.forEach((docId) => { currentObj[docId] = { ...(currentObj[docId] || {}), ...remote[docId] }; });
    await uploadString(fileRef, JSON.stringify(currentObj), 'raw', {
      contentType: 'application/json',
      customMetadata: { updatedAt: now },
    });
  } catch (_) {}
  })();

  return { saved, failed };
}

export async function saveStaffOverrideToHubAndStorage(docId: string, payload: Record<string, any>): Promise<void> {
  if (!docId || !payload) return;
  const fullRecord = {
    ...payload,
    id: docId,
    firestoreDocId: docId,
    isQualityRosterOverride: true,
    updatedAt: new Date().toISOString(),
    updatedAtMs: Date.now(),
  };

  if (typeof window !== 'undefined') {
    writeStaffOverridesCache({ [docId]: fullRecord });
    writeStaffCache([fullRecord]);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(QUALITY_ROSTER_CHANNEL_NAME);
        bc.postMessage({ type: 'STAFF_UPDATED', docId, record: fullRecord, ts: Date.now() });
        bc.close();
      }
    } catch (_) {}
  }

  // 1. الكتابة المباشرة فائقة السرعة في Firestore (developer_chats + quality_roster_hub)
  try {
    await Promise.allSettled([
      setDoc(doc(db, 'quality_roster_hub', docId), fullRecord, { merge: true }),
      setDoc(doc(db, 'developer_chats', 'quality_roster_hub', 'messages', docId), fullRecord, { merge: true })
    ]);
  } catch (_) {}

  // 2. مزامنة الـ Cloud Storage في الخلفية دون حظر واجهة المستخدم
  (async () => {
    try {
      const fileRef = storageRef(storage, QUALITY_ROSTER_STORAGE_PATH);
      let currentObj: Record<string, any> = {};
      try {
        const url = await getDownloadURL(fileRef);
        const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json && typeof json === 'object') currentObj = json;
        }
      } catch (_) {}
      currentObj[docId] = { ...(currentObj[docId] || {}), ...fullRecord };
      await uploadString(fileRef, JSON.stringify(currentObj), 'raw', {
        contentType: 'application/json',
        customMetadata: { updatedAt: new Date().toISOString() },
      });
    } catch (_) {}
  })();
}

/**
 * تسجيل حذف منتسب في مركز المزامنة اللحظي لوحدة الجودة + Firebase Storage
 */
export async function deleteStaffFromHubAndStorage(docId: string, staffName: string, actorName?: string): Promise<void> {
  const cleanNameKey = staffNameKey(staffName || docId).replace(/\s+/g, '_') || docId;
  const tombstone = {
    id: docId || cleanNameKey,
    name: staffName || docId,
    deletedAt: new Date().toISOString(),
    deletedBy: actorName || 'وحدة الجودة',
  };

  if (typeof window !== 'undefined') {
    writeDeletedStaffNames([tombstone]);
    try {
      const currentOverrides = readStaffOverridesCache();
      let changed = false;
      const targetNameKey = staffNameKey(staffName || '');
      if (docId && currentOverrides[docId]) {
        delete currentOverrides[docId];
        changed = true;
      }
      if (targetNameKey) {
        Object.keys(currentOverrides).forEach((k) => {
          const rec = currentOverrides[k];
          if (rec && staffNameKey(rec.name || rec.displayName || '') === targetNameKey) {
            delete currentOverrides[k];
            changed = true;
          }
        });
      }
      if (changed) {
        localStorage.setItem(STAFF_OVERRIDES_CACHE_KEY, JSON.stringify(currentOverrides));
      }
    } catch (_) {}
    writeStaffCache(readStaffCache());
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(QUALITY_ROSTER_CHANNEL_NAME);
        bc.postMessage({ type: 'STAFF_DELETED', docId, name: staffName, ts: Date.now() });
        bc.close();
      }
    } catch (_) {}
  }

  try {
    if (docId) {
      await deleteDoc(doc(db, 'developer_chats', 'quality_roster_hub', 'messages', docId)).catch(() => {});
      await deleteDoc(doc(db, 'quality_roster_hub', docId)).catch(() => {});
    }
    await setDoc(doc(db, 'developer_chats', 'quality_roster_deleted', 'messages', cleanNameKey), tombstone, { merge: true }).catch(() => {});
  } catch (_) {}

  // إزالة المنتسب المحذوف أيضاً من ملف JSON المخزّن في Firebase Storage حتى لا يعود عند المزامنة
  try {
    const rosterRef = storageRef(storage, QUALITY_ROSTER_STORAGE_PATH);
    const url = await getDownloadURL(rosterRef);
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json && typeof json === 'object') {
        let mutated = false;
        const targetNameKey = staffNameKey(staffName || '');
        if (docId && json[docId]) {
          delete json[docId];
          mutated = true;
        }
        if (targetNameKey) {
          Object.keys(json).forEach((k) => {
            const rec = json[k];
            if (rec && staffNameKey(rec.name || rec.displayName || '') === targetNameKey) {
              delete json[k];
              mutated = true;
            }
          });
        }
        if (mutated) {
          await uploadString(rosterRef, JSON.stringify(json), 'raw', {
            contentType: 'application/json',
            customMetadata: { updatedAt: new Date().toISOString() },
          });
        }
      }
    }
  } catch (_) {}

  try {
    const delRef = storageRef(storage, QUALITY_DELETED_STORAGE_PATH);
    let currentDel: Record<string, any> = {};
    try {
      const url = await getDownloadURL(delRef);
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json && typeof json === 'object') currentDel = json;
      }
    } catch (_) {}
    currentDel[cleanNameKey] = tombstone;
    await uploadString(delRef, JSON.stringify(currentDel), 'raw', {
      contentType: 'application/json',
      customMetadata: { updatedAt: new Date().toISOString() },
    });
  } catch (_) {}
}

/**
 * مزامنة سجل الملاك الموحد مباشرة من الخادم (/api/staff/sync) + Firebase Storage وتحديث الكاش المحلي
 */
export async function syncQualityRosterFromServer(authToken?: string): Promise<any[]> {
  if (typeof window === 'undefined') return [];
  try {
    const headers: Record<string, string> = {};
    let token = authToken || '';
    if (!token && auth.currentUser) {
      token = await auth.currentUser.getIdToken().catch(() => '');
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const [apiRes, storageOverrides, storageDeleted] = await Promise.all([
      fetch('/api/staff/sync', { headers }).then(r => r.ok ? r.json() : null).catch(() => null),
      (async () => {
        try {
          const url = await getDownloadURL(storageRef(storage, QUALITY_ROSTER_STORAGE_PATH));
          const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
          return r.ok ? await r.json() : null;
        } catch {
          return null;
        }
      })(),
      (async () => {
        try {
          const url = await getDownloadURL(storageRef(storage, QUALITY_DELETED_STORAGE_PATH));
          const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
          return r.ok ? await r.json() : null;
        } catch {
          return null;
        }
      })(),
    ]);

    if (storageDeleted && typeof storageDeleted === 'object') {
      writeDeletedStaffNames(Object.values(storageDeleted));
    }
    if (storageOverrides && typeof storageOverrides === 'object') {
      writeStaffOverridesCache(storageOverrides);
    }

    if (apiRes?.success) {
      if (Array.isArray(apiRes.deletedStaff) && apiRes.deletedStaff.length > 0) {
        writeDeletedStaffNames(apiRes.deletedStaff);
      }
      if (Array.isArray(apiRes.users) && apiRes.users.length > 0) {
        const merged = mergeQualityRosterOverrides(
          apiRes.users.length >= 50 ? apiRes.users : readStaffCache(),
          apiRes.users
        );
        writeStaffCache(merged, undefined, apiRes.deletedStaff);
        return merged;
      }
    }

    const fallbackMerged = mergeQualityRosterOverrides(readStaffCache());
    if (fallbackMerged.length > 0) {
      writeStaffCache(fallbackMerged);
    }
    return fallbackMerged;
  } catch (e) {}
  return readStaffCache();
}

const ROSTER_SYNC_KEY = 'opdc_roster_server_sync_at';
const ROSTER_SYNC_MAX_AGE_MS = 10 * 60 * 1000;
let rosterSyncInflight: Promise<any[]> | null = null;

/** نسخة مقيدة من المزامنة: تمنع الجلب الكامل المتكرر عند كل فتح صفحة */
export function throttledRosterServerSync(force = false): Promise<any[]> {
  if (typeof window === 'undefined') return Promise.resolve([]);
  if (rosterSyncInflight) return rosterSyncInflight;
  let last = 0;
  try { last = Number(sessionStorage.getItem(ROSTER_SYNC_KEY) || 0) || 0; } catch {}
  if (!force && Date.now() - last < ROSTER_SYNC_MAX_AGE_MS && readStaffCache().length > 0) {
    return Promise.resolve(readStaffCache());
  }
  rosterSyncInflight = syncQualityRosterFromServer()
    .then((r) => {
      try { sessionStorage.setItem(ROSTER_SYNC_KEY, String(Date.now())); } catch {}
      return r;
    })
    .finally(() => { rosterSyncInflight = null; });
  return rosterSyncInflight;
}

/**
 * اشتراك لحظي مباشر (Real-Time Listener) لجدول ملاك وحدة الجودة
 * يربط وحدة البصمة والموقف الصباحي وكافة واجهات النظام بجدول الملاك في وحدة الجودة لحظياً 100%
 */
export function listenQualityStaffRoster(
  onUpdate: (canonicalRoster: any[], rawUsers: any[]) => void
): () => void {
  if (typeof window === 'undefined') {
    const initial = buildQualityStaffRoster([]);
    onUpdate(initial, []);
    return () => {};
  }

  let isDisposed = false;
  let usersLoginDocs: any[] = readStaffCache();
  let hubOverrideDocs: Record<string, any> = readStaffOverridesCache();

  const emit = () => {
    if (isDisposed) return;
    const merged = mergeQualityRosterOverrides(usersLoginDocs, hubOverrideDocs);
    const canonical = buildQualityStaffRoster(merged);
    onUpdate(canonical, merged);
  };

  // 1. بث فوري أولي
  emit();

  // 2. جلب مباشر من الخادم وStorage — مرة واحدة كل 10 دقائق كحد أقصى لكل متصفح
  // (المستمعات اللحظية أدناه تغطي التحديثات؛ تكرار الجلب الكامل عند كل تنقل كان يستنزف حصة القراءة)
  throttledRosterServerSync().then((serverUsers) => {
    if (isDisposed) return;
    if (Array.isArray(serverUsers) && serverUsers.length > 0) {
      usersLoginDocs = serverUsers;
    }
    emit();
  }).catch(() => {});

  // 3. الاستماع الحي لمجموعة users_login
  let unsubUsers: (() => void) | null = null;
  try {
    unsubUsers = onSnapshot(collection(db, 'users_login'), (snap) => {
      if (isDisposed) return;
      const list = snap.docs.map(d => ({ firestoreDocId: d.id, id: d.id, ...d.data() }));
      if (snap.metadata.fromCache && list.length < 50 && usersLoginDocs.length >= 50) {
        return;
      }
      if (list.length > 0) {
        usersLoginDocs = mergeQualityRosterOverrides(list, hubOverrideDocs);
        writeStaffCache(usersLoginDocs);
        emit();
      }
    }, () => {});
  } catch (_) {}

  // 4. الاستماع الحي لمركز مزامنة الملاك الفوري لوحدة الجودة (__quality_roster_hub__)
  const isIncomingOverrideNewer = (incoming: any, prev: any): boolean => {
    if (!prev) return true;
    const inImp = tsMillis(incoming?.sheetImportAt);
    const prImp = tsMillis(prev?.sheetImportAt);
    if (inImp !== prImp && (inImp > 0 || prImp > 0)) {
      if (inImp > prImp) return true;
      if (prImp > inImp && tsMillis(incoming?.updatedAt, incoming) <= prImp + 5000) return false;
    }
    return tsMillis(incoming?.updatedAt, incoming) >= tsMillis(prev?.updatedAt, prev);
  };

  let unsubHub: (() => void) | null = null;
  try {
    unsubHub = onSnapshot(collection(db, 'developer_chats', 'quality_roster_hub', 'messages'), (snap) => {
      if (isDisposed) return;
      const nextOverrides: Record<string, any> = { ...readStaffOverridesCache(), ...hubOverrideDocs };
      snap.docs.forEach(d => {
        const incoming: any = { id: d.id, firestoreDocId: d.id, ...d.data(), isQualityRosterOverride: true };
        const prev = nextOverrides[d.id];
        if (isIncomingOverrideNewer(incoming, prev)) {
          nextOverrides[d.id] = incoming;
        }
      });
      hubOverrideDocs = nextOverrides;
      writeStaffOverridesCache(nextOverrides);
      writeStaffCache(mergeQualityRosterOverrides(usersLoginDocs, hubOverrideDocs));
      emit();
    }, () => {});
  } catch (_) {}

  // 4.1 الاستماع لمجموعة quality_roster_hub الرئيسية (هنا تُحفظ تعديلات جدول الملاك فعلياً)
  let unsubHubCol: (() => void) | null = null;
  try {
    unsubHubCol = onSnapshot(collection(db, 'quality_roster_hub'), (snap) => {
      if (isDisposed) return;
      const nextOverrides: Record<string, any> = { ...readStaffOverridesCache(), ...hubOverrideDocs };
      snap.docs.forEach(d => {
        const incoming: any = { id: d.id, firestoreDocId: d.id, ...d.data(), isQualityRosterOverride: true };
        const prev = nextOverrides[d.id];
        if (isIncomingOverrideNewer(incoming, prev)) {
          nextOverrides[d.id] = incoming;
        }
      });
      hubOverrideDocs = nextOverrides;
      writeStaffOverridesCache(nextOverrides);
      writeStaffCache(mergeQualityRosterOverrides(usersLoginDocs, hubOverrideDocs));
      emit();
    }, () => {});
  } catch (_) {}

  // 5. الاستماع الحي لسجلات الحذف (__quality_roster_deleted__ + deleted_staff_records)
  let unsubDelHub: (() => void) | null = null;
  let unsubDelCol: (() => void) | null = null;
  try {
    unsubDelHub = onSnapshot(collection(db, 'developer_chats', 'quality_roster_deleted', 'messages'), (snap) => {
      if (isDisposed) return;
      const delItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (delItems.length > 0) {
        writeDeletedStaffNames(delItems);
        emit();
      }
    }, () => {});
  } catch (_) {}
  try {
    unsubDelCol = onSnapshot(collection(db, 'deleted_staff_records'), (snap) => {
      if (isDisposed) return;
      const delItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (delItems.length > 0) {
        writeDeletedStaffNames(delItems);
        emit();
      }
    }, () => {});
  } catch (_) {}

  // 6. الاستماع لأحداث النافذة و BroadcastChannel
  const handleCacheUpdated = () => {
    if (isDisposed) return;
    hubOverrideDocs = readStaffOverridesCache();
    emit();
  };
  window.addEventListener('opdc_staff_cache_updated', handleCacheUpdated);

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(QUALITY_ROSTER_CHANNEL_NAME);
      bc.onmessage = () => {
        if (isDisposed) return;
        hubOverrideDocs = readStaffOverridesCache();
        emit();
      };
    }
  } catch (_) {}

  return () => {
    isDisposed = true;
    window.removeEventListener('opdc_staff_cache_updated', handleCacheUpdated);
    try { if (unsubUsers) unsubUsers(); } catch (_) {}
    try { if (unsubHub) unsubHub(); } catch (_) {}
    try { if (unsubHubCol) unsubHubCol(); } catch (_) {}
    try { if (unsubDelHub) unsubDelHub(); } catch (_) {}
    try { if (unsubDelCol) unsubDelCol(); } catch (_) {}
    try { if (bc) bc.close(); } catch (_) {}
  };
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
  const target = targetDivisionId.trim().toLowerCase().replace(/^branch[_-]/, '').replace(/_/g, '-');

  switch (target) {
    case 'admin':
      return rawLower === 'admin' || norm.includes('اداره') || norm.includes('ادارة') || norm.includes('حاسب');
    case 'logistics':
      return rawLower === 'logistics' || norm.includes('لوجست');
    case 'tankers':
      return rawLower === 'tankers' || norm.includes('حوض');
    case 'private-transport':
    case 'private-trans':
      return rawLower === 'private_transport' || rawLower === 'private-transport' || rawLower === 'private_trans' || rawLower === 'private-trans' || (norm.includes('نقل') && norm.includes('اهل'));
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
    case 'middle-euph':
      return rawLower === 'middle_euphrates' || rawLower === 'middle-euphrates' || rawLower === 'middle_euph' || rawLower === 'middle-euph' || norm.includes('فرات');
    case 'western':
      return rawLower === 'western' || norm.includes('غرب') || norm.includes('كركوك') || norm.includes('ديالى');
    case 'performance':
    case 'quality':
    case 'indep-quality':
    case 'indep_quality':
      return rawLower === 'performance' || rawLower === 'quality' || norm.includes('جود') || norm.includes('تقييم');
    case 'director-office':
    case 'office-unit':
    case 'indep-office':
    case 'indep_office':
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
  if (
    _memRosterResult &&
    _memRosterInputRef === firestoreUsers &&
    _memRosterCacheVer === _memStaffCacheVersion &&
    _memRosterOverridesVer === _memOverridesVersion
  ) {
    return _memRosterResult;
  }
  // إذا كانت القائمة الممررة جزئية من كاش المتصفح (أقل من 50 سجل) نعتمد الكاش الكامل مع دمج أي تعديلات أحدث
  const baseRawUsers = (Array.isArray(firestoreUsers) && firestoreUsers.length >= 50)
    ? firestoreUsers
    : (cachedUsers.length >= 50 ? cachedUsers : (firestoreUsers || []));
  const rawUsers = mergeQualityRosterOverrides(baseRawUsers, Array.isArray(firestoreUsers) ? firestoreUsers : undefined);

  // ترتيب سجلات Firestore بحيث السجل المحدث أخيراً في وحدة الجودة يأخذ الأولوية دائماً
  const dbUsers = [...(rawUsers || [])].sort((a, b) =>
    (tsMillis(b?.updatedAt || b?.createdAt, b) - tsMillis(a?.updatedAt || a?.createdAt, a)) ||
    (docScore(b) - docScore(a))
  );

  const list: any[] = [];
  const matchedFirestoreDocIds = new Set<string>();
  const seenKeys = new Set<string>();

  const mergeRecordsGroup = (records: any[]): any | null => {
    if (!records || records.length === 0) return null;
    const sorted = [...records].sort((a, b) =>
      (tsMillis(b.updatedAt || b.createdAt, b) - tsMillis(a.updatedAt || a.createdAt, a)) ||
      (docScore(b) - docScore(a))
    );
    // دمج حقول كافة السجلات لنفس الموظف مع إعطاء الأولوية المطلقة للسجل الأحدث تاريخاً في وحدة الجودة
    const base = { ...sorted[sorted.length - 1] };
    const CLEARABLE_FIELDS = new Set([
      'position', 'unit', 'statusNotes', 'statusOrderNumber', 'statusDate', 'statusReason',
      'fingerprintNumber', 'overtimeHours', 'vacationDays', 'absenceDays', 'neededCourses', 'bonusDate'
    ]);
    for (let i = sorted.length - 2; i >= 0; i--) {
      const newer = sorted[i];
      Object.keys(newer).forEach((k) => {
        if (newer[k] !== undefined && newer[k] !== null) {
          if (newer[k] !== '' || (newer.isQualityRosterOverride && CLEARABLE_FIELDS.has(k))) {
            base[k] = newer[k];
          }
        }
      });
    }
    base.id = sorted[0].id || base.id;
    // بيانات جدول الملاك (ومنها ما يأتي من ملف الملاك: الاسم الرباعي واللقب، العنوان، التحصيل، الدرجة...)
    // يعتمد فيها آخر تعديل من جدول الملاك نفسه، لا وثيقة حساب الدخول — لأن وثائق الحساب تتحدث باستمرار
    // (دخول/صلاحيات) فكانت تُرجع الاسم الثلاثي والبيانات القديمة بعد استيراد الملف
    const rosterRecs = sorted.filter((r) => r && r.isQualityRosterOverride && !isEffectivelyDeletedRosterDoc(r) && (r.sheetImportAt || r.isCadreMember || r.addedViaRoster));
    if (rosterRecs.length) {
      const sheetImportedRecs = rosterRecs
        .filter((r) => Boolean(r.sheetImportAt))
        .sort((a, b) => tsMillis(b.sheetImportAt) - tsMillis(a.sheetImportAt));
      const auth = sheetImportedRecs[0] || rosterRecs[0];
      ['name', 'department', 'unit', 'position', 'jobTitle', 'education', 'grade', 'employmentType', 'employmentStatus', 'hireDate', 'employeeNumber', 'unifiedJobNumber', 'fingerprintNumber',
        'hrFile', 'hrForm', 'sheetImportAt', 'sheetOrder', 'previousName', 'hrFileSource', 'hrFileUpdatedAt'].forEach((k) => {
        const v = auth[k];
        if (v !== undefined && v !== null && v !== '') base[k] = v;
      });
      // دمج خريطة sheet بذكاء: نبدأ بـ auth.sheet ثم ندمج فوقها أي حقول مملوءة من سجلات أحدث (مثل إكمال النواقص من ملف الموظف selfFilledAt)
      const mergedSheet: Record<string, any> = {
        ...(base.sheet && typeof base.sheet === 'object' ? base.sheet : {}),
        ...(auth.sheet && typeof auth.sheet === 'object' ? auth.sheet : {}),
      };
      const authImportMs = tsMillis(auth.sheetImportAt);
      const byOldest = [...sorted].reverse();
      byOldest.forEach((rec) => {
        if (!rec?.sheet || typeof rec.sheet !== 'object') return;
        const recStamp = Math.max(tsMillis(rec.selfFilledAt), Number(rec.updatedAtMs) || 0, tsMillis(rec.updatedAt, rec));
        const isNewerSelfFill = Boolean(rec.selfFilledAt) || recStamp > authImportMs;
        Object.entries(rec.sheet).forEach(([sk, sv]) => {
          if (sv === undefined || sv === null || String(sv).trim() === '' || String(sv).trim() === '#NULL!') return;
          const cur = mergedSheet[sk];
          const curEmpty = cur === undefined || cur === null || String(cur).trim() === '' || String(cur).trim() === '#NULL!';
          if (curEmpty || isNewerSelfFill) {
            mergedSheet[sk] = sv;
          }
        });
      });
      if (Object.keys(mergedSheet).length > 0) base.sheet = mergedSheet;
      base.sheetDocId = auth.id || base.id;
      // سجل فعّال من جدول الملاك / آخر استيراد ملف: لا يرث علامة حذف قديمة أو حالة غير نشطة من مستند سابق
      base.isDeleted = false;
      base.isQualityRosterOverride = true;
      if (base.isActive === false && auth.isActive !== false) base.isActive = true;
    } else if (base.name) {
      // الاسم الأطول الذي يكمّل الاسم الحالي (رباعي بدل ثلاثي) يغلب
      const cur = normalizeArabic(cleanPersonName(base.name));
      let best = base.name;
      sorted.forEach((r) => {
        const n = String(r?.name || '');
        const c = normalizeArabic(cleanPersonName(n));
        if (c && c.length > normalizeArabic(cleanPersonName(best)).length && c.startsWith(cur + ' ')) best = n;
      });
      base.name = best;
    }
    return base;
  };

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
    return g ? mergeRecordsGroup(g) : null;
  };

  // 1. معالجة سجلات STAFF_DATA الرسمية ودمجها مع Firestore وتعديلات وحدة الجودة
  const deletedNames = new Set(readDeletedStaffNames().map(staffNameKey));

  for (const official of STAFF_DATA) {
    if (official.name === 'ميس هاشم كمر') continue;
    const officialKey = staffNameKey(official.name);
    if (officialKey && seenKeys.has(officialKey)) continue;

    const isOfficialExcluded = 
      official.employmentStatus === 'منقول' || 
      official.employmentStatus === 'متقاعد' || 
      official.isTransferred === true || 
      official.isDeleted === true ||
      official.id === 'salima_khidhir' ||
      official.id === 'abduladhim_raheem' ||
      official.id === 'anwar_subhi' ||
      official.id === 'murtadha_niema' ||
      official.id === 'mohammed_khalid';
    const isOfficialTransferred = isOfficialExcluded;

    // جمع كافة السجلات المطابقة للمنتسب (بالمعرف الرسمي أو اسم المستخدم أو الاسم) لضمان أخذ أحدث تعديل من جدول الملاك في وحدة الجودة
    const matchingDocsForOfficial = dbUsers.filter((fu: any) => {
      if (!fu || matchedFirestoreDocIds.has(fu.id)) return false;
      const fuKey = staffNameKey(fu.name || fu.displayName || '');
      if (officialKey && fuKey === officialKey) return true;
      if (fu.id === official.id || fu.username === official.id || fu.officialId === official.id) return true;
      return isNameMatch(fu.name || fu.displayName || '', official.name);
    });

    const matched = mergeRecordsGroup(matchingDocsForOfficial);
    const matchedStatus = String(matched?.employmentStatus || '').trim();
    const isMatchedTerminated = ['متقاعد', 'تقاعد', 'منقول', 'منفصل', 'مستقيل', 'مفصول', 'إنهاء خدمة'].includes(matchedStatus);
    const isExplicitOverrideActive = Boolean(
      matched &&
      (matched.isQualityRosterOverride || matched.sheetImportAt || matched.addedViaRoster) &&
      !isEffectivelyDeletedRosterDoc(matched) &&
      matched.isDeleted !== true &&
      matched.isActive !== false &&
      !isMatchedTerminated
    );

    // استبعاد أي منتسب محذوف أو منقول أو متقاعد رسمياً من جدول الملاك
    if (officialKey && deletedNames.has(officialKey) && !isExplicitOverrideActive) continue;
    if (isOfficialExcluded && !isExplicitOverrideActive) continue;

    if (officialKey) seenKeys.add(officialKey);

    if (matched) {
      if ((matched.isDeleted === true || matched.employmentStatus === 'منقول' || matched.employmentStatus === 'متقاعد' || matched.isTransferred === true) && !isExplicitOverrideActive) continue;
      matchingDocsForOfficial.forEach((d: any) => {
        matchedFirestoreDocIds.add(d.id);
        const dk = staffNameKey(d.name || d.displayName || '');
        if (dk) seenKeys.add(dk);
      });
      const matchedKey = staffNameKey(matched.name || matched.displayName);
      if (matchedKey && deletedNames.has(matchedKey) && !isExplicitOverrideActive) continue;
      if (matchedKey) seenKeys.add(matchedKey);
      // اعتماد حالة المنتسب وتفاصيله المعدلة في جدول الملاك بوحدة الجودة كأولوية قصوى
      // للموظفين المنقولين رسمياً (مثل مرتضى نعمه، احمد صلاح، محمد خالد) يتم الحفاظ على حالتهم كمنقولين إلا إذا وجد تعديل معتمد ومقصود من وحدة الجودة
      const effStatus = (matched.isQualityRosterOverride && matched.employmentStatus)
        ? matched.employmentStatus
        : (isOfficialTransferred ? 'منقول' : (matched.employmentStatus || official.employmentStatus || 'مستمر'));

      const isNowContinuing = effStatus === 'مستمر';
      // المنتسب الرسمي في كادر القسم يبقى نشطاً في الكادر دائماً إلا إذا كان منقولاً
      // أما حالة تفعيل الحساب الإلكتروني users_login فتسجل بشكل منفصل
      const effActive = isNowContinuing ? true : (isOfficialTransferred && !matched.isQualityRosterOverride ? false : true);
      const effTransferred = isNowContinuing ? false : (matched.isTransferred !== undefined ? matched.isTransferred : isOfficialTransferred);
      const cleanPosition = isNowContinuing && official.isTransferred && (!matched.position || matched.position.includes('منقول'))
        ? ''
        : ((matched.position !== undefined && matched.position !== null) ? matched.position : (official.position || ''));
      const cleanNotes = isNowContinuing && official.isTransferred && (!matched.statusNotes || matched.statusNotes.includes('منقول'))
        ? ''
        : ((matched.statusNotes !== undefined && matched.statusNotes !== null) ? matched.statusNotes : (official.statusNotes || ''));

      const staffItem = {
        ...official,
        ...matched,
        firestoreDocId: matched.sheetDocId || matched.id,
        sheetDocId: matched.sheetDocId || matched.id,
        isOfficial: true,
        isCadreMember: true,
        isLinked: true,
        isTransferred: effTransferred,
        statusNotes: cleanNotes,
        position: cleanPosition,
        name: matched.name || official.name,
        jobTitle: (matched.jobTitle !== undefined && matched.jobTitle !== null && matched.jobTitle !== '') ? matched.jobTitle : official.jobTitle,
        education: (matched.education !== undefined && matched.education !== null && matched.education !== '') ? matched.education : official.education,
        department: matched.department || official.department,
        unit: (matched.unit !== undefined && matched.unit !== null) ? matched.unit : (official.unit || ''),
        grade: matched.grade || matched.jobGrade || official.grade || '',
        stage: matched.stage || matched.jobStage || official.stage || '',
        bonusDate: matched.bonusDate || matched.nextPromotionDate || '',
        neededCourses: matched.neededCourses || '',
        fingerprintNumber: matched.fingerprintNumber || (official as any).fingerprintNumber || '',
        overtimeHours: matched.overtimeHours || (official as any).overtimeHours || '',
        vacationDays: matched.vacationDays || (official as any).vacationDays || '',
        absenceDays: matched.absenceDays || (official as any).absenceDays || '',
        isActive: effActive,
        webAccountActive: matched.isActive !== undefined ? matched.isActive : true,
        // موظف كان منقولاً/محذوفاً بالبيانات الأصلية ثم أُعيد رسمياً (من جدول الملاك أو ملف SPSS):
        // لا يُورَّث منه حذف السجل الأصلي ولا ملاحظة النقل القديمة
        isDeleted: isExplicitOverrideActive ? false : (matched.isDeleted ?? (official as any).isDeleted),
        notes: isNowContinuing && official.isTransferred && (!matched.notes || String(matched.notes).includes('منقول'))
          ? ''
          : (matched.notes ?? (official as any).notes ?? ''),
        status: isNowContinuing && official.isTransferred ? (matched.status && matched.status !== 'transferred' ? matched.status : 'active') : (matched.status ?? (official as any).status),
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
        isCadreMember: true,
        isLinked: false,
        grade: official.grade || '',
        stage: official.stage || '',
        bonusDate: '',
        neededCourses: '',
        isActive: !isOfficialTransferred,
        webAccountActive: true,
        employmentStatus: getStaffCadreStatus(official),
        employmentType: official.employmentType || 'ملاك',
        fingerprintNumber: (official as any).fingerprintNumber || '',
        overtimeHours: (official as any).overtimeHours || '',
        vacationDays: (official as any).vacationDays || '',
        absenceDays: (official as any).absenceDays || ''
      };

      if (isStaffInTotalCadre(staffItem)) {
        list.push(staffItem);
      }
    }
  }

  // 2. إضافة أي مستخدمين إضافيين معتمدين رسمياً في ملاك القسم تم إنشاؤهم عبر وحدة الجودة
  for (const fu of dbUsers || []) {
    if (!fu || fu.isDeleted === true) continue;
    if (matchedFirestoreDocIds.has(fu.id)) continue;
    if (fu?.name === 'ميس هاشم كمر' || fu?.displayName === 'ميس هاشم كمر') continue;

    // استبعاد حسابات النظام والبرمجة والحسابات الفنية
    if (fu.id === 'admin' || fu.username === 'admin' || fu.role === 'admin' || fu.isProgrammer === true) {
      continue;
    }

    const rawFuName = (fu.name || fu.displayName || '').trim();
    if (!rawFuName) continue;
    const key = staffNameKey(rawFuName);
    const isOverrideOrAdded = fu.isQualityRosterOverride === true || fu.addedViaRoster === true || fu.isCadreMember === true;
    if (!key || (deletedNames.has(key) && !isOverrideOrAdded)) continue;

    // فحص ما إذا كان هذا السجل مطابقاً لأحد المنتسبين الموجودين مسبقاً في القائمة لمنع التكرار نهائياً
    const alreadyExists = list.some(s => isNameMatch(s.name || '', rawFuName) || (s.id && s.id === fu.id));
    if (alreadyExists) {
      matchedFirestoreDocIds.add(fu.id);
      continue;
    }

    if (key) {
      const primary = primaryOf(key);
      if (primary && primary.id !== fu.id) continue;
      if (seenKeys.has(key)) { matchedFirestoreDocIds.add(fu.id); continue; }
    }

    // قاعدة ذهبية صارمة: كادر وملاك القسم مخصص حصراً لقسم التنسيق والمتابعة المركزي
    // أي جهة خارجية أو فرع توزيعي أو هيأة يُستبعد قطعياً ولا يدخل في جدول الملاك نهائياً
    const fuDept = String(fu.department || fu.workplace || '').trim();
    const isCoordDept = isCoordinationDepartment(fuDept);
    const isExternal = fu.isExternalEntity === true || 
                       fu.accountType === 'external' || 
                       Boolean(fu.assignedBranch && !isCoordDept) ||
                       isExternalEntityUser(fu) ||
                       !isCoordDept;

    if (isExternal) {
      continue;
    }

    if (key) seenKeys.add(key);
    matchedFirestoreDocIds.add(fu.id);
    const staffItem = {
      ...fu,
      firestoreDocId: fu.id,
      isOfficial: false,
      isCadreMember: true,
      isLinked: true,
      name: rawFuName,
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

  // 3. ضمان نهائي صارم بعدم تكرار أي منتسب واستبعاد غير المشمولين بالكادر أو الجهات الخارجية
  const finalUniqueList: any[] = [];
  const finalSeen = new Set<string>();
  for (const item of list) {
    if (!isStaffInTotalCadre(item)) continue;
    const itemDept = String(item.department || item.workplace || '').trim();
    if (!item.isOfficial && !isCoordinationDepartment(itemDept)) continue;

    const key = staffNameKey(item.name || item.displayName || '');
    const isTransferred = item.employmentStatus === 'منقول' || item.isTransferred === true;
    const itemSt = String(item.employmentStatus || '').trim();
    const isTerminated = ['متقاعد', 'تقاعد', 'منقول', 'منفصل', 'مستقيل', 'مفصول', 'إنهاء خدمة'].includes(itemSt);
    const isOverrideOrAdded = (item.isQualityRosterOverride === true || item.addedViaRoster === true || Boolean(item.sheetImportAt)) && item.isActive !== false && !isTerminated && item.isDeleted !== true;
    if (key && (finalSeen.has(key) || (deletedNames.has(key) && !isOverrideOrAdded))) continue;
    if (key) finalSeen.add(key);
    finalUniqueList.push(item);
  }

  // الحالات المؤقتة المنتهية (منسب/مجاز لغاية تاريخ) ترجع «مستمر» تلقائياً في كل النظام (الجدول، الموقف الصباحي، الهيكلية...)
  const built = finalUniqueList.map((u: any) => (isTemporaryStatusExpired(u)
    ? { ...u, employmentStatus: 'مستمر', statusExpiredFrom: u.employmentStatus, isActive: true }
    : u));
  _memRosterInputRef = firestoreUsers;
  _memRosterCacheVer = _memStaffCacheVersion;
  _memRosterOverridesVer = _memOverridesVersion;
  _memRosterResult = built;
  return built;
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
  const rawActiveList = getActiveQualityStaffList(firestoreUsers);
  // اعتماد الكادر المستمر الفعلي وفق فحص الكادر المعتمد لوحدة الجودة
  const activeList = rawActiveList.filter(s => {
    if (!s || s.isDeleted === true) return false;
    const st = String(s.employmentStatus || '').trim();
    if (st === 'منقول' || st === 'متقاعد' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') return false;
    return isStaffInTotalCadre(s);
  });

  const byDivision: Record<string, any[]> = {};

  for (const div of divisions) {
    byDivision[div.id] = [];
  }

  for (const s of activeList) {
    let assignedDivId: string | null = null;

    // 1. فحص الشعبة الأساسية التابع لها المنتسب أولاً كأولوية قصوى ومطلقة
    const deptText = (s.department || s.workplace || '').trim();
    if (deptText) {
      for (const div of divisions) {
        if (isStaffInDivision(deptText, div.id)) {
          assignedDivId = div.id;
          break;
        }
      }
    }

    // 2. إذا لم تتطابق الشعبة (مثلاً الشعبة غير محددة أو عامة)، فحص الوحدة (مثل وحدة البصمة، وحدة الأرشفة تتبع الإدارة والحاسبة)
    if (!assignedDivId) {
      const unitText = (s.unit || '').trim();
      if (unitText) {
        for (const div of divisions) {
          if (isStaffInDivision(unitText, div.id)) {
            assignedDivId = div.id;
            break;
          }
        }
      }
    }

    // 3. إذا لم تتطابق التسمية، المطابقة مع السجل الرسمي للشخص في STAFF_DATA (الشعبة أولاً ثم الوحدة)
    if (!assignedDivId) {
      const orig = STAFF_DATA.find(o => isNameMatch(o.name, s.name) || o.id === s.id);
      if (orig) {
        if (orig.department) {
          for (const div of divisions) {
            if (isStaffInDivision(orig.department, div.id)) {
              assignedDivId = div.id;
              break;
            }
          }
        }
        if (!assignedDivId && orig.unit) {
          for (const div of divisions) {
            if (isStaffInDivision(orig.unit, div.id)) {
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

  // فهرسة بديلة لكافة التسميات والمفاتيح القياسية (hyphens, underscores, shortName, name)
  for (const div of divisions) {
    const list = byDivision[div.id] || [];
    if (div.id.includes('_')) byDivision[div.id.replace(/_/g, '-')] = list;
    if (div.id.includes('-')) byDivision[div.id.replace(/-/g, '_')] = list;
    if (div.shortName) byDivision[div.shortName] = list;
    if (div.name) byDivision[div.name] = list;
  }
  // ربط خاص لوحدة المكتب / مكتب مدير القسم
  const officeList = byDivision['director_office'] || byDivision['office-unit'] || [];
  byDivision['director_office'] = officeList;
  byDivision['office-unit'] = officeList;
  byDivision['director-office'] = officeList;
  byDivision['office_unit'] = officeList;

  return {
    byDivision,
    totalActive: activeList.length,
    activeList
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// دوال الاستخراج والمزامنة اللحظية لمسؤولي الشعب والوحدات من جدول الملاك
// المصدر الرئيسي المعتمد (Single Source of Truth) لتغذية الهيكلية والواجهة والبصمة
// ─────────────────────────────────────────────────────────────────────────────

export interface DivisionManagerResult {
  name: string;
  politeName: string;
  subtitle: string;
  role: string;
  position: string;
  isDefault: boolean;
  rawMember?: any;
}

export interface UnitManagerResult {
  name: string;
  politeName: string;
  unitHeadLabel: string;
  isDefault: boolean;
  rawMember?: any;
}

export const CANONICAL_DIVISION_DEFAULTS: Record<string, { head: string; title: string }> = {
  admin: { head: 'منار يحيى كاظم', title: 'مسؤول الشعبة' },
  'branch-admin': { head: 'منار يحيى كاظم', title: 'مسؤول الشعبة' },
  logistics: { head: 'حيدر رحمن خليف', title: 'مسؤول الشعبة' },
  'branch-logistics': { head: 'حيدر رحمن خليف', title: 'مسؤول الشعبة' },
  tankers: { head: 'محمد أحمد كاظم', title: 'مسؤول الشعبة' },
  'branch-tankers': { head: 'محمد أحمد كاظم', title: 'مسؤول الشعبة' },
  'private-transport': { head: 'ياسر مهدي صادق', title: 'مسؤول الشعبة' },
  'private-trans': { head: 'ياسر مهدي صادق', title: 'مسؤول الشعبة' },
  'branch-private-trans': { head: 'ياسر مهدي صادق', title: 'مسؤول الشعبة' },
  central: { head: 'حازم عامر جعفر', title: 'مسؤول الشعبة' },
  'branch-central': { head: 'حازم عامر جعفر', title: 'مسؤول الشعبة' },
  western: { head: 'علي جبار سلمان', title: 'مسؤول الشعبة' },
  'branch-western': { head: 'علي جبار سلمان', title: 'مسؤول الشعبة' },
  'middle-euphrates': { head: 'محمد محسن هاشم', title: 'مسؤول الشعبة' },
  'middle-euph': { head: 'محمد محسن هاشم', title: 'مسؤول الشعبة' },
  'branch-middle-euph': { head: 'محمد محسن هاشم', title: 'مسؤول الشعبة' },
  southern: { head: 'محمد رضى فاضل', title: 'مسؤول الشعبة' },
  'branch-southern': { head: 'محمد رضى فاضل', title: 'مسؤول الشعبة' },
  performance: { head: 'بدون مسؤول', title: 'مسؤول الوحدة' },
  'indep-quality': { head: 'بدون مسؤول', title: 'مسؤول الوحدة' },
  indep_quality: { head: 'بدون مسؤول', title: 'مسؤول الوحدة' },
  quality: { head: 'بدون مسؤول', title: 'مسؤول الوحدة' },
  'office-unit': { head: 'محمود تركي دباش', title: 'مسؤول الوحدة' },
  'indep-office': { head: 'محمود تركي دباش', title: 'مسؤول الوحدة' },
  indep_office: { head: 'محمود تركي دباش', title: 'مسؤول الوحدة' },
  'department-followup': { head: 'علي صباح حسن', title: 'مدير القسم' },
};

export const CANONICAL_UNIT_DEFAULTS: Record<string, string> = {
  // الإدارة والحاسبة
  u_fingerprint: 'مصطفى علاء عبد الكريم',
  u_incoming_outgoing: '',
  u_incoming: '',
  u_outgoing: '',
  u_archive: 'خنساء غازي شنتة',
  u_telegraph: 'ضياء عبد علي سيد',
  u_papers: 'ضياء عبد علي سيد',

  // اللوجستية
  u_committees_invest: 'رعد مجيد كزار',
  u_tech_tankers: 'طارق ناجي سعيد',
  u_correspondence: 'حنان زهير جواد',

  // الحوضيات
  u_tankers_baghdad: 'محمد قاسم جبر',
  u_tankers_middle: 'زينب حسن مجيد',
  u_tankers_south: 'مخلد عدنان سبع',
  u_tankers_west: 'احمد عبدالرزاق عجيل',
  u_archive_mgmt: '',

  // النقل الأهلي
  u_loading_sites: 'علاء محسن علي',
  u_admin: 'انتصار جبر شريف',
  u_ban_remove_ban: 'احمد رياض قاسم',
  u_accreditation: 'اسعد عبد الكاظم سلطان',

  // المركزية وبغداد
  u_general_hq: 'رشا فاضل حريز',
  u_tech_baghdad: 'وركاء علي عبد الحسن',
  u_tech_hq: 'علي جاسم محمد',
  u_elec_stations: 'وسام حمدي هارون',
  u_depots_private_trans: 'علاء شبوط كاظم',
  u_transport_cabling: 'علي مؤيد كاظم',

  // الغربية وكركوك وديالى
  u_depots_western: 'صادق كاظم حسن',
  u_depots_west: 'صادق كاظم حسن',
  u_tech_western: 'حيدر هادي طعمه',
  u_tech_west: 'حيدر هادي طعمه',

  // الفرات الأوسط
  u_depots_middle: 'علي حميد جاسم',
  u_tech_middle: 'حيدر حسن محمد',

  // الجنوبية وواسط
  u_depots_southern: 'بان وليد غني',
  u_depots_south: 'بان وليد غني',
  u_tech_southern: 'لؤي شايع شبرم',
  u_tech_south: 'لؤي شايع شبرم',
};

const getManagerPosText = (s: any): string => {
  if (!s) return '';
  const sheetVals = s.sheet && typeof s.sheet === 'object'
    ? Object.entries(s.sheet)
        .filter(([k]) => /المنصب|المسؤوليه|المسؤولية|المهمة|التكليف/.test(k))
        .map(([, v]) => v)
    : [];
  return [s.position, s.jobTitle, ...sheetVals].map((v) => String(v || '').trim()).filter(Boolean).join(' ');
};

const getManagerRecencyScore = (s: any): number => {
  if (!s) return 0;
  const t = Math.max(
    tsMillis(s.updatedAt, s),
    tsMillis(s._updatedAt),
    tsMillis(s.lastModified),
    tsMillis(s.sheetImportAt),
    Number(s.updatedAtMs) || 0,
    Number(s._localUpdated) || 0
  );
  // إعطاء أولوية واضحة لسجلات جدول الملاك المحدّثة فعلياً على السجلات الثابتة القديمة
  return t + (s.isQualityRosterOverride || s.addedViaRoster ? 1_000_000 : 0);
};

const pickBestManager = (candidates: any[]): any => {
  if (!candidates || candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];
  return [...candidates].sort((a, b) => getManagerRecencyScore(b) - getManagerRecencyScore(a))[0];
};

/**
 * استخراج المسؤول المعتمد للشعبة أو الوحدة حصرياً من جدول الملاك الرسمي المحدث بوحدة الجودة
 */
export function getDivisionManagerFromRoster(
  divisionId: string,
  firestoreUsers?: any[]
): DivisionManagerResult {
  let normDivId = (divisionId || '').toLowerCase().trim().replace(/^branch[_-]/, '').replace(/_/g, '-');
  if (normDivId === 'private-trans') normDivId = 'private-transport';
  if (normDivId === 'middle-euph') normDivId = 'middle-euphrates';
  if (normDivId === 'indep-quality') normDivId = 'performance';
  if (normDivId === 'indep-office') normDivId = 'office-unit';

  const roster = getActiveQualityStaffList(firestoreUsers);

  // 1. معالجة خاصة لمدير القسم المركزي العام
  if (normDivId === 'department-followup') {
    const directors = roster.filter(s => {
      if (!isStaffActive(s)) return false;
      const role = String(s.role || '').toLowerCase();
      const pos = getManagerPosText(s);
      return role === 'department_manager' || role === 'director' || pos.includes('مدير قسم') || pos.includes('مدير القسم');
    });
    const director = pickBestManager(directors);

    const rawName = director?.name || 'علي صباح حسن';
    const polite = formatPolitePersonName(rawName) || `السيد ${rawName}`;
    return {
      name: rawName,
      politeName: polite,
      subtitle: `${polite} (مدير القسم)`,
      role: director?.role || 'department_manager',
      position: director?.position || 'مدير قسم التنسيق والمتابعة المركزي',
      isDefault: !director,
      rawMember: director,
    };
  }

  // 2. معالجة خاصة لوحدة المكتب الرأسية
  if (normDivId === 'office-unit' || normDivId === 'director-office' || normDivId === 'indep_office') {
    const officeStaff = roster.filter(s => 
      isStaffActive(s) && (
        isStaffInDivision(s.department || '', 'office-unit') ||
        isStaffInDivision(s.workplace || '', 'office-unit') ||
        isStaffInDivision(s.unit || '', 'office-unit')
      )
    );

    // البحث عن مسؤول وحدة المكتب (مدير القسم مستبعد نهائياً حتى بالاحتياط)
    const isDirector = (s: any) => {
      const role = String(s.role || '').toLowerCase();
      const pos = getManagerPosText(s);
      return role === 'department_manager' || role === 'director' || pos.includes('مدير قسم') || pos.includes('مدير القسم') || isNameMatch(s.name, 'علي صباح حسن');
    };
    const candidates = officeStaff.filter((s) => !isDirector(s));
    const explicitManagers = candidates.filter((s) => {
      const role = String(s.role || '').toLowerCase();
      const pos = getManagerPosText(s);
      if (pos.includes('وكيل') || pos.includes('معاون') || pos.includes('سابق') || pos.includes('منقول')) return false;
      return role === 'unit_manager' || role === 'branch_manager' || /مسؤول/.test(pos);
    });
    const oHead = pickBestManager(explicitManagers)
      || candidates.find((s) => isNameMatch(s.name, 'محمود تركي'))
      || candidates[0];

    const rawName = oHead?.name || CANONICAL_DIVISION_DEFAULTS['office-unit'].head;
    const polite = formatPolitePersonName(rawName) || `السيد ${rawName}`;
    return {
      name: rawName,
      politeName: polite,
      subtitle: `مسؤول الوحدة: ${polite}`,
      role: oHead?.role || 'unit_manager',
      position: oHead?.position || 'مسؤول وحدة المكتب الرأسية',
      isDefault: !oHead,
      rawMember: oHead,
    };
  }

  // 3. معالجة خاصة لوحدة الجودة وتقييم الأداء المؤسسي
  if (normDivId === 'performance' || normDivId === 'indep_quality' || normDivId === 'quality') {
    const qualityStaff = roster.filter(s => 
      isStaffActive(s) && (
        isStaffInDivision(s.department || '', 'performance') ||
        isStaffInDivision(s.workplace || '', 'performance') ||
        isStaffInDivision(s.unit || '', 'performance')
      )
    );

    // البحث عن المسؤول الصريح لوحدة الجودة في جدول الملاك حصراً (بأسبقية أحدث تحديث)
    const qHeadCandidates = qualityStaff.filter(s => {
      const role = String(s.role || '').toLowerCase();
      const pos = getManagerPosText(s);
      if (pos.includes('سابق') || pos.includes('منقول') || pos.includes('وكيل')) return false;
      return role === 'unit_manager' || role === 'branch_manager' || pos.includes('مسؤول وحدة') || pos.includes('مسؤول الوحدة') || pos.includes('مسؤول');
    });
    const qHead = pickBestManager(qHeadCandidates);

    const rawName = qHead?.name || CANONICAL_DIVISION_DEFAULTS.performance.head;
    const polite = rawName === 'بدون مسؤول' ? 'بدون مسؤول' : (formatPolitePersonName(rawName) || `السيد ${rawName}`);
    return {
      name: rawName,
      politeName: polite,
      subtitle: `مسؤول الوحدة: ${polite}`,
      role: qHead?.role || 'unit_manager',
      position: qHead?.position || 'مسؤول وحدة الجودة وتقييم الأداء المؤسسي',
      isDefault: !qHead,
      rawMember: qHead,
    };
  }

  // 4. مسؤولو الشعب الـ 8
  const divStaff = roster.filter(s => 
    isStaffActive(s) && (
      isStaffInDivision(s.department || '', normDivId) ||
      isStaffInDivision(s.workplace || '', normDivId) ||
      (s.unit && isStaffInDivision(s.unit, normDivId))
    )
  );

  // الأولوية 1أ: من يحمل في جدول الملاك (المنصب أو اسم المسؤولية) صفة «مسؤول شعبة / مسؤول الشعبة» صراحةً (بأسبقية أحدث تحديث في جدول الملاك)
  const isExcludedDeputyOrUnit = (s: any, pos: string): boolean => {
    const role = String(s.role || '').toLowerCase();
    if (role === 'deputy_branch_manager' || role === 'deputy_unit_manager') return true;
    if (pos.includes('وكيل') || pos.includes('معاون') || pos.includes('سابق') || pos.includes('منقول')) return true;
    if (normDivId === 'private-transport' && isNameMatch(s.name, 'علاء محسن علي')) return true;
    return false;
  };

  const explicitDivisionHeads = divStaff.filter((s) => {
    const pos = getManagerPosText(s);
    if (isExcludedDeputyOrUnit(s, pos)) return false;
    return (
      pos.includes('مسؤول شعبة') ||
      pos.includes('مسؤول الشعبة') ||
      pos.includes('مسؤول شعبه') ||
      pos.includes('مسؤول الشعبه')
    );
  });
  let manager = pickBestManager(explicitDivisionHeads);

  // الأولوية 1ب: إذا لم يوجد من يحمل عبارة «مسؤول شعبة» الصريحة، نبحث عن أصحاب دور branch_manager/division_head
  // مع استبعاد مسؤولي الوحدات (unit_manager أو من يحمل «وحدة» أو «لجان» في منصبه مثل رعد مجيد كزار في اللوجستية)
  if (!manager) {
    const roleManagers = divStaff.filter((s) => {
      const role = String(s.role || '').toLowerCase();
      const pos = getManagerPosText(s);
      if (isExcludedDeputyOrUnit(s, pos)) return false;
      if (role === 'unit_manager') return false;
      if (pos.includes('وحدة') || pos.includes('وحده') || pos.includes('لجان') || pos.includes('قسم')) return false;
      return (
        role === 'branch_manager' ||
        role === 'division_head' ||
        (pos.includes('مسؤول') && !pos.includes('وحدة') && !pos.includes('وحده'))
      );
    });
    manager = pickBestManager(roleManagers);
  }

  // معالجة خاصة لمسؤولي الشعب الأصيلين عند عدم وجود مسؤول أصيل محدد في جدول الملاك:
  if (!manager || (normDivId === 'private-transport' && isNameMatch(manager.name, 'علاء محسن علي'))) {
    if (normDivId === 'middle-euphrates') {
      manager = divStaff.find(s => s.role === 'deputy_manager_1' || getManagerPosText(s).includes('مسؤول شعبة الفرات') || isNameMatch(s.name, 'محمد محسن هاشم'));
    } else if (normDivId === 'central') {
      manager = divStaff.find(s => s.role === 'deputy_manager_2' || getManagerPosText(s).includes('مسؤول شعبة المتابعة المركزية') || isNameMatch(s.name, 'حازم عامر جعفر'));
    } else if (normDivId === 'private-transport') {
      manager =
        divStaff.find(s => isNameMatch(s.name, 'ياسر مهدي صادق')) ||
        roster.find(s => isStaffActive(s) && isNameMatch(s.name, 'ياسر مهدي صادق'));
    }
  }

  const defaultInfo = CANONICAL_DIVISION_DEFAULTS[normDivId] || { head: 'مسؤول الشعبة', title: 'مسؤول الشعبة' };

  // الأولوية 2: عدم القفز أبداً إلى اسم الوكيل (مثل رعد أو محمد قاسم) إذا كان للشعبة مسؤول أصيل معتمد في السجل القياسي
  if (!manager && (!defaultInfo.head || defaultInfo.head === 'مسؤول الشعبة' || defaultInfo.head === 'بدون مسؤول')) {
    const deputies = divStaff.filter(s => {
      const role = String(s.role || '').toLowerCase();
      const pos = getManagerPosText(s);
      return role === 'deputy_branch_manager' || pos.includes('وكيل مسؤول الشعبة') || pos.includes('وكيل شعبة');
    });
    manager = pickBestManager(deputies);
  }

  const rawName = manager?.name || defaultInfo.head;
  const polite = formatPolitePersonName(rawName) || `السيد ${rawName}`;

  return {
    name: rawName,
    politeName: polite,
    subtitle: `${defaultInfo.title}: ${polite}`,
    role: manager?.role || 'branch_manager',
    position: manager?.position || defaultInfo.title,
    isDefault: !manager,
    rawMember: manager,
  };
}

/**
 * استخراج المسؤول المعتمد للوحدة داخل الشعبة من جدول الملاك الرسمي المحدث
 * (أولوية مطلقة للمسؤول المعيّن فعلياً في جدول الملاك قبل القيم الافتراضية الثابتة)
 */
export function getUnitManagerFromRoster(
  unitId: string,
  unitName: string,
  divisionId: string,
  firestoreUsers?: any[]
): UnitManagerResult {
  const normUnitId = (unitId || '').toLowerCase().trim();
  const normUnitName = normalizeArabicText(unitName || '');
  let normDivId = (divisionId || '').toLowerCase().trim().replace(/^branch[_-]/, '').replace(/_/g, '-');
  if (normDivId === 'private-trans') normDivId = 'private-transport';
  if (normDivId === 'middle-euph') normDivId = 'middle-euphrates';

  const roster = getActiveQualityStaffList(firestoreUsers);

  // تصفية موظفي الشعبة المحددة إن وُجدت
  const divStaff = roster.filter(s => 
    isStaffActive(s) && (
      !normDivId ||
      isStaffInDivision(s.department || '', normDivId) ||
      isStaffInDivision(s.workplace || '', normDivId) ||
      (s.unit && isStaffInDivision(s.unit, normDivId))
    )
  );

  // 1. البحث الفوري والأول في جدول الملاك المحدث عن المسؤول المعيّن حالياً لهذه الوحدة (بأسبقية أحدث تحديث)
  const liveUnitManagers = divStaff.filter(s => {
    const sUnit = normalizeArabicText(s.unit || '');
    const sPos = normalizeArabicText(getManagerPosText(s));
    const sRole = String(s.role || '').toLowerCase();

    if (sPos.includes('سابق') || sPos.includes('منقول')) return false;

    // تمييز دقيق للوحدات الفنية التي قد تشترك بجزء من الاسم
    if (normUnitName.includes('بغداد') && !sPos.includes('بغداد') && !sUnit.includes('بغداد')) return false;
    if (normUnitName.includes('تكبيل') && !sPos.includes('تكبيل') && !sUnit.includes('تكبيل') && !sPos.includes('نقل')) return false;

    const unitMatch = 
      (sUnit && normUnitName && (sUnit.includes(normUnitName) || normUnitName.includes(sUnit))) ||
      (normUnitId && s.unit && String(s.unit).toLowerCase().includes(normUnitId));

    const posMatch = normUnitName && sPos.includes(normUnitName);

    if (unitMatch || posMatch) {
      if (sRole === 'unit_manager' || sRole === 'deputy_branch_manager' || sPos.includes('مسؤول') || sPos.includes('تولي مهام')) {
        return true;
      }
    }
    return false;
  });

  let matchedStaff: any = pickBestManager(liveUnitManagers) || null;

  // 2. الاحتياط فقط عند عدم وجود مسؤول معيّن للوحدة في جدول الملاك المحدث: القيم المعيارية الافتراضية
  let fallbackName = CANONICAL_UNIT_DEFAULTS[normUnitId];
  if (!fallbackName) {
    for (const [k, v] of Object.entries(CANONICAL_UNIT_DEFAULTS)) {
      if (normUnitId.includes(k) || k.includes(normUnitId)) {
        fallbackName = v;
        break;
      }
    }
  }

  if (!fallbackName && normUnitName) {
    if (normUnitName.includes('بصم')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_fingerprint;
    else if (normUnitName.includes('وارد') || normUnitName.includes('صادر')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_incoming_outgoing;
    else if (normUnitName.includes('ارشف') || normUnitName.includes('أرشف')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_archive;
    else if (normUnitName.includes('ابراق') || normUnitName.includes('اوراق')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_telegraph;
    else if (normUnitName.includes('لجان') || normUnitName.includes('تحقيق')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_committees_invest;
    else if (normUnitName.includes('تقني') && normUnitName.includes('حوض')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_tech_tankers;
    else if (normUnitName.includes('مراسل') || normUnitName.includes('اجابات')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_correspondence;
    else if (normUnitName.includes('منع') && normUnitName.includes('رفع')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_ban_remove_ban;
    else if (normUnitName.includes('تحميل') || normUnitName.includes('تفريغ')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_loading_sites;
    else if (normUnitName.includes('اعتماد') || normUnitName.includes('احصائ')) fallbackName = CANONICAL_UNIT_DEFAULTS.u_accreditation;
  }

  if (!matchedStaff && fallbackName) {
    matchedStaff = divStaff.find(s => isNameMatch(s.name, fallbackName)) ||
                   roster.find(s => isStaffActive(s) && isNameMatch(s.name, fallbackName));
  }

  const finalRawName = matchedStaff?.name || fallbackName || 'مسؤول الوحدة';
  const polite = formatPolitePersonName(finalRawName) || `السيد ${finalRawName}`;

  return {
    name: finalRawName,
    politeName: polite,
    unitHeadLabel: polite,
    isDefault: !matchedStaff,
    rawMember: matchedStaff,
  };
}

/**
 * تحديث وتغذية بيانات مخطط الهيكلية التنظيمية كاملاً من جدول الملاك الرسمي
 * يضمن تحديث رؤساء الشعب، ورؤساء كافة الوحدات والتشكيلات الرأسية تلقائياً
 */
export function enrichOrgChartFromRoster<T = any>(
  chartData: T,
  firestoreUsers?: any[]
): T {
  if (!chartData || !Array.isArray((chartData as any).branches)) return chartData;
  const roster = getActiveQualityStaffList(firestoreUsers);

  const updatedBranches = (chartData as any).branches.map((b: any) => {
    const divId = (b.id || '').replace(/^branch_/, '');
    const branchHead = getDivisionManagerFromRoster(divId, roster);

    const updatedUnits = (b.units || []).map((u: any) => {
      if (u.manualHeadOverride && u.head) return u;
      const uHead = getUnitManagerFromRoster(u.id, u.name, divId, roster);
      return {
        ...u,
        head: uHead.politeName
      };
    });

    return {
      ...b,
      head: (b.manualHeadOverride && b.head) ? b.head : branchHead.politeName,
      units: updatedUnits
    };
  });

  const rawVertical = Array.isArray((chartData as any).verticalUnits) && (chartData as any).verticalUnits.length > 0
    ? (chartData as any).verticalUnits
    : ((chartData as any).verticalUnit ? [(chartData as any).verticalUnit] : []);

  const updatedVertical = rawVertical.map((v: any) => {
    if (v.manualHeadOverride && v.head) return v;
    const vId = (v.id || '').toLowerCase();
    const vName = (v.name || '');
    if (vId === 'indep_quality' || vId === 'indep-quality' || vName.includes('الجودة')) {
      const qHead = getDivisionManagerFromRoster('performance', roster);
      return { ...v, head: qHead.politeName };
    }
    if (vId === 'indep_office' || vId === 'indep-office' || vName.includes('المكتب')) {
      const oHead = getDivisionManagerFromRoster('office-unit', roster);
      return { ...v, head: oHead.politeName };
    }
    return v;
  });

  return {
    ...chartData,
    branches: updatedBranches,
    verticalUnits: updatedVertical,
    verticalUnit: updatedVertical[0]
  } as T;
}

/**
 * تنسيق اسم المسؤول ليظهر بالاسم الثلاثي فقط مع الحفاظ على الصفة (السيد / السيدة / مسؤول الشعبة: ...)
 * يراعي الأسماء المركبة الشائعة مثل (عبد الله، عبد الحسين، علاء الدين، أبو ...) كجزء اسم واحد.
 */
export function formatTripleHeadName(raw?: string): string {
  const input = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!input) return '';

  // فصل بادئة مثل "مسؤول الشعبة:" أو "مسؤول الوحدة:"
  let rolePrefix = '';
  let rest = input;
  const colonIdx = rest.indexOf(':');
  if (colonIdx !== -1 && colonIdx <= 22) {
    rolePrefix = rest.slice(0, colonIdx + 1).trim();
    rest = rest.slice(colonIdx + 1).trim();
  }

  // فصل اللقب مثل "السيد/ة" أو "السيد" أو "السيدة"
  let honorific = '';
  const honorificMatch = rest.match(/^(السيد\/ة|السيد|السيدة|الأستاذ|الاستاذ|الدكتور|الدكتورة|المهندس|المهندسة)\s+(.+)$/);
  if (honorificMatch) {
    honorific = honorificMatch[1];
    rest = honorificMatch[2].trim();
  }

  const words = rest.split(' ').filter(Boolean);
  if (words.length <= 3) {
    const joined = [honorific, words.join(' ')].filter(Boolean).join(' ');
    return rolePrefix ? `${rolePrefix} ${joined}` : joined;
  }

  const COMPOUND_FIRST = new Set(['عبد', 'أبو', 'ابو', 'أبي', 'ابي', 'آل', 'ال', 'بنت', 'ابن', 'أم', 'ام']);
  const COMPOUND_SECOND = new Set(['الدين', 'الله', 'الهدى', 'الهدي', 'العابدين', 'الزهراء', 'النبي', 'الرسول', 'الحق', 'الإسلام', 'الاسلام']);

  const parts: string[] = [];
  let i = 0;
  while (i < words.length && parts.length < 3) {
    const w = words[i];
    const next = words[i + 1];
    if (next && (COMPOUND_FIRST.has(w) || COMPOUND_SECOND.has(next))) {
      parts.push(`${w} ${next}`);
      i += 2;
    } else {
      parts.push(w);
      i += 1;
    }
  }

  const triple = parts.join(' ');
  const fullName = [honorific, triple].filter(Boolean).join(' ');
  return rolePrefix ? `${rolePrefix} ${fullName}` : fullName;
}


