import {
  FileText,
  Users,
  Send,
  BookmarkCheck,
  ShieldCheck,
  FileCheck,
  Clock,
  AlertTriangle,
  MessageSquare,
  Scale,
  Stamp,
} from 'lucide-react';
import type { XlsxField } from '@/lib/xlsxReports';
import {
  parseCommitteeOrderDate,
  resolveCommitteeWorkplace,
  extractHeadMemberLine,
  isTemporaryCommitteeDelayed,
  normalizeCommitteeStatus,
  type CommitteeItem,
} from '@/lib/committeesReports';
import seedCommitteesRaw from '@/data/committees_2026_seed.json';

// EXACT_NAZAHA_OFFICIAL_QUOTAS: الحصص الرقمية الدقيقة الرسمية المعتمدة
export const EXACT_NAZAHA_QUOTAS: Record<string, number> = {
  perm_nazaha_1: 5,
  perm_nazaha_2: 10,
  perm_nazaha_3: 4,
  perm_nazaha_4: 7,
  perm_nazaha_5: 9,
  perm_nazaha_6: 12
};

// EXACT_OFFICIAL_QUOTAS_MAP: الحصص الرقمية الرسمية الدقيقة
export const EXACT_OFFICIAL_QUOTAS_MAP: Record<string, number> = {
  perm_nazaha_1: 5,
  perm_nazaha_2: 10,
  perm_nazaha_3: 4,
  perm_nazaha_4: 7,
  perm_nazaha_5: 9,
  perm_nazaha_6: 12
};


// NAZAHA_EXACT_QUOTAS_MAP_STRICT: الحصص المعيارية المعتمدة
export const NAZAHA_EXACT_QUOTAS: Record<string, number> = {
  'perm_nazaha_1': 5,
  'perm_nazaha_2': 10,
  'perm_nazaha_3': 4,
  'perm_nazaha_4': 7,
  'perm_nazaha_5': 9,
  'perm_nazaha_6': 12,
  'أولى نزاهة': 5,
  'ثانية نزاهة': 10,
  'ثالثة نزاهة': 4,
  'رابعة نزاهة': 7,
  'خامسة نزاهة': 9,
  'سادسة نزاهة': 12
};

export const seedCommittees: CommitteeItem[] = seedCommitteesRaw as CommitteeItem[];
export const STORAGE_CACHE_KEY = 'opdc_committees_v2026';
export const DELETED_COMMITTEES_STORAGE_KEY = 'opdc_deleted_committees_v2';
export const DELETED_PERM_KEYS_STORAGE_KEY = 'opdc_deleted_perm_committees_v1';
export const DELETED_RESET_STORAGE_KEY = 'opdc_deleted_committees_reset_v1';

export const getDocTimestampMs = (c: any): number => {
  if (!c) return 0;
  const u = c.updatedAt;
  if (!u) return 0;
  if (typeof u === 'number') return u;
  if (typeof u === 'string') {
    const t = new Date(u).getTime();
    return isNaN(t) ? 0 : t;
  }
  if (typeof u === 'object' && typeof u.seconds === 'number') {
    return u.seconds * 1000 + (typeof u.nanoseconds === 'number' ? Math.floor(u.nanoseconds / 1e6) : 0);
  }
  return 0;
};

export const isCommitteeMarkedDeleted = (c: Partial<CommitteeItem> | null | undefined, deletedSet: Set<string>): boolean => {
  if (!c) return true;
  if ((c as any).isDeleted === true) return true;
  if (c.id && deletedSet.has(String(c.id).trim())) return true;
  if ((c as any).seedId && deletedSet.has(String((c as any).seedId).trim())) return true;
  if ((c as any).firestoreDocId && deletedSet.has(String((c as any).firestoreDocId).trim())) return true;
  // المفاتيح المركّبة (اللجنة + التسلسل) تُطبَّق على سجلات البذور فقط (التي لا تملك مستنداً في قاعدة البيانات).
  // سابقاً كانت تحجب أي قضية جديدة تأخذ نفس التسلسل بعد حذف قضية قديمة، فتختفي القضية بعد إضافتها مباشرة.
  if ((c as any).firestoreDocId) return false;
  if (c.permanentKey && c.seq !== undefined && deletedSet.has(`perm_${c.permanentKey}_${c.seq}`)) return true;
  if (!c.permanentKey && c.sheetName && c.seq !== undefined && deletedSet.has(`sheet_${String(c.sheetName).trim()}_${c.seq}`)) return true;
  return false;
};
export const MONTH_SECTIONS_LIST = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
];

/**
 * دالة ذكية وشاملة لاستخراج السنة والشهر بدقة من أي حقل أو صيغة تاريخ في سجل اللجنة
 * تدعم كافة الصيغ (DD/MM/YYYY, YYYY/MM/DD, DD/MM/YY, إلخ) والسنوات الحالية والمستقبلية والسابقة
 */
export function extractCommitteeYearAndMonth(c: Partial<CommitteeItem> | null | undefined): {
  year: string;
  monthName: string;
  monthIndex: number;
} {
  if (!c) {
    return { year: '', monthName: '', monthIndex: 0 };
  }

  // 1. إذا كانت السنة مسجلة صراحة
  let detectedYear = c.orderYear && /^\d{4}$/.test(String(c.orderYear).trim())
    ? String(c.orderYear).trim()
    : '';

  let detectedMonthIndex = 0;
  let detectedMonthName = c.orderMonth && MONTH_SECTIONS_LIST.includes(String(c.orderMonth).trim())
    ? String(c.orderMonth).trim()
    : '';

  if (detectedMonthName) {
    detectedMonthIndex = MONTH_SECTIONS_LIST.indexOf(detectedMonthName) + 1;
  }

  // 2. تحليل تاريخ الأمر من الحقول المختلفة
  const rawDate = String(c.orderDate || c.adminOrderDate || '').trim() ||
    (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في')
      ? c.adminOrderNumberAndDate.split('في')[1].trim()
      : '');

  if (rawDate) {
    const cleanDate = rawDate.replace(/[^\d/.-]/g, '');
    const parts = cleanDate.split(/[-/.]/).filter(Boolean);
    if (parts.length >= 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        if (!detectedYear) detectedYear = parts[0];
        const m = parseInt(parts[1], 10);
        if (!detectedMonthIndex && m >= 1 && m <= 12) detectedMonthIndex = m;
      } else if (parts[2].length === 4) {
        // DD/MM/YYYY
        if (!detectedYear) detectedYear = parts[2];
        const m = parseInt(parts[1], 10);
        if (!detectedMonthIndex && m >= 1 && m <= 12) detectedMonthIndex = m;
      } else if (parts[2].length === 2) {
        // DD/MM/YY e.g. 4/1/26 -> 2026
        const yNum = parseInt(parts[2], 10);
        if (!detectedYear) {
          detectedYear = yNum < 50 ? `20${parts[2].padStart(2, '0')}` : `19${parts[2]}`;
        }
        const m = parseInt(parts[1], 10);
        if (!detectedMonthIndex && m >= 1 && m <= 12) detectedMonthIndex = m;
      }
    }
  }

  // 3. احتياط: البحث عن سنة بأربعة أرقام في نص الفترة أو الموضوع أو تاريخ الأمر
  if (!detectedYear) {
    const blob = `${c.monthSection || ''} ${c.orderDate || ''} ${c.adminOrderDate || ''} ${c.adminOrderNumberAndDate || ''} ${c.subject || ''} ${c.name || ''}`;
    const yMatch = blob.match(/\b(20\d{2})\b/);
    if (yMatch) {
      detectedYear = yMatch[1];
    }
  }

  // إذا لم يُعثر على سنة، نعتمد سنة 2026 كافتراضي للسجلات المستوردة السابقة
  if (!detectedYear) {
    detectedYear = '2026';
  }

  // 4. استخراج اسم الشهر العربي
  if (detectedMonthIndex >= 1 && detectedMonthIndex <= 12 && !detectedMonthName) {
    detectedMonthName = MONTH_SECTIONS_LIST[detectedMonthIndex - 1];
  } else if (!detectedMonthName) {
    const ms = `${c.monthSection || ''} ${c.subject || ''} ${c.name || ''}`;
    const matched = MONTH_SECTIONS_LIST.find((m) => {
      if (ms.includes(m)) return true;
      if (m === 'آذار' && ms.includes('اذار')) return true;
      if (m === 'أيار' && ms.includes('ايار')) return true;
      return false;
    });
    if (matched) {
      detectedMonthName = matched;
      detectedMonthIndex = MONTH_SECTIONS_LIST.indexOf(matched) + 1;
    }
  }

  return {
    year: detectedYear,
    monthName: detectedMonthName,
    monthIndex: detectedMonthIndex,
  };
}

export const getSafeWorkplace = (c: Partial<CommitteeItem> | null | undefined): string => {
  if (!c) return 'مقر الشركة واللجان المشتركة';
  return resolveCommitteeWorkplace(c);
};

export const COMMITTEES_FIELDS: XlsxField[] = [
  { name: 'seq', label: 'التسلسل', aliases: ['ت', 'التسلسل', 'تسلسل', 'الرقم'] },
  { name: 'name', label: 'اسم اللجنة', aliases: ['اسم اللجنة', 'أسم اللجنة', 'اللجنة', 'اسم اللجنه', 'أسم اللجنه'] },
  { name: 'orderNumber', label: 'رقم الأمر', aliases: ['رقم الامر', 'رقم الأمر', 'العدد', 'رقم الامر الاداري'] },
  { name: 'orderDate', label: 'تاريخ الأمر', aliases: ['تاريخ الامر', 'تاريخ الأمر', 'التاريخ'] },
  {
    name: 'adminOrderNumberAndDate',
    label: 'رقم وتاريخ تشكيل اللجنة',
    aliases: ['رقم وتاريخ تشكيل اللجنة', 'رقم الامر الاداري بتشكيل اللجنة وتاريخه', 'رقم وتاريخ أمر تشكيلها', 'رقم الأمر وتاريخه', 'رقم وتاريخ تشكيل اللجنه'],
  },
  {
    name: 'headAndMembers',
    label: 'اسماء رئيس اللجنة والاعضاء',
    aliases: ['اسماء رئيس اللجنة والاعضاء', 'اسماء رئيس  واعضاء اللجنة', 'اسماء رئيس واعضاء اللجنه', 'رئيس اللجنة والاعضاء', 'رئيس اللجنة', 'الاعضاء', 'اسماء رئيس اللجنه والاعضاء'],
  },
  {
    name: 'type',
    label: 'نوع اللجنة',
    aliases: ['نوع اللجنة', 'النوع', 'نوع اللجنة (تحقيقية / تدقيقية)', 'تحقيقية / تدقيقية', 'دائمية/تحقيقية'],
  },
  {
    name: 'subject',
    label: 'الموضوع ورقم كتاب الاحالة',
    aliases: ['الموضوع ورقم كتاب الاحالة', 'الموضوع ورقم كتاب الإحالة', 'موضوع اللجنة والمهام المكلفة بها', 'موضوع اللجنة (المهام المكلفة بها)', 'موضوع اللجنة', 'الموضوع', 'المهام المكلفة بها'],
  },
  {
    name: 'status',
    label: 'حالة اللجنة',
    aliases: ['حالة اللجنة', 'حالة اللجنه', 'حالة انجاز اللجنة  مستمر / منجز / متاخر', 'حالة انجاز اللجنة', 'حالة اللجنة (منجزة/مستمرة/متأخرة)', 'الحالة'],
  },
  {
    name: 'legalRecommendations',
    label: 'رفع التوصيات الى الهيأة القانونية',
    aliases: ['رفع التوصيات الى الهيأة القانونية', 'رفع التوصيات إلى الهيأة القانونية', 'رفع التوصيات الى القانونية', 'التوصيات', 'رفع التوصيات إلى القانونية'],
  },
  {
    name: 'dgApproval',
    label: 'المصادقة',
    aliases: ['المصادقة', 'المصادقة من قبل المدير العام', 'مصادقة المدير العام', 'المصادقه'],
  },
  {
    name: 'orderIssued',
    label: 'صدر الامر الاداري بالتوصيات',
    aliases: [
      'صدر الامر الاداري بالتوصيات',
      'صدر الأمر الإداري بالتوصيات',
      'صدر الامر الاداري',
      'صدر الأمر الإداري',
      'الامر الاداري بالتوصيات',
      'الأمر الإداري بالتوصيات',
      'صدور الامر الاداري بالتوصيات',
      'صدر الامر بالتوصيات',
      'أمر التوصيات'
    ],
  },
  {
    name: 'followupInquiries',
    label: 'اجراءاتنا',
    aliases: ['اجراءاتنا', 'إجراءاتنا', 'الاستفسارات من قبل المتابعة', 'استفسارات المتابعة', 'الاستفسارات', 'مذكرات المتابعة'],
  },
  {
    name: 'headResponse',
    label: 'اجابات رؤوساء اللجان',
    aliases: ['اجابات رؤوساء اللجان', 'إجابات رؤساء اللجان', 'اجابات رؤساء اللجان', 'اجابة رئيس اللجنة', 'إجابة رئيس اللجنة', 'اجابة رئيس اللجنه'],
  },
  {
    name: 'notes',
    label: 'ملاحظات',
    aliases: ['ملاحظات', 'الملاحظات', 'اسباب التاخير', 'أسباب التأخير', 'ملاحظه'],
  },
  {
    name: 'workplace',
    label: 'اسم الهيأة او الفرع',
    aliases: ['اسم الهيأة او الفرع', 'اسم الهيئة او الفرع', 'الهيأة او الفرع', 'الهيئة أو الفرع', 'اسم الهيئة أو الفرع', 'الجهة', 'مقر العمل', 'مقر عمله'],
  },
];

export const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
// توحيد الأرقام العربية (٠-٩) والفارسية مع اللاتينية حتى يعمل البحث برقم الإحالة أو الأمر بأي صيغة
export const normalizeSearchDigits = (v: any) => String(v ?? '')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .toLowerCase()
  .trim();

export const safeStringIncludes = (source: any, query: any) => {
  if (source == null) return false;
  if (query == null || query === '') return true;
  return normalizeSearchDigits(source).includes(normalizeSearchDigits(query));
};

export const normalizeStatus = (status: any, committee?: CommitteeItem) => {
  const s = String(status || '').trim();
  if (s === 'ملغاة' || s === 'ملغى') return 'ملغاة';

  // إذا قام المستخدم بتعديل حالة اللجنة يدوياً، نحترم اختياره الصريح فوراً
  if (committee && (committee as any)._statusManuallyEdited) {
    if (s.includes('منجز') || s.includes('مكتمل')) return 'منجز';
    if (s.includes('متأخر') || s.includes('متاخر')) return 'متأخر';
    if (s.includes('ملغاة') || s.includes('ملغاه') || s.includes('ملغى') || s.includes('الغاء')) return 'ملغاة';
    if (s) return s;
  }

  // فحص ذكي ضمني لحالة الإلغاء أو الإنجاز من كافة حقول وسياق اللجنة
  if (committee) {
    const raw = String(committee.statusRaw || '').trim();
    const notes = String(committee.notes || '').trim();
    const rep = String(committee.headResponse || '').trim();
    const full = `${s} ${raw} ${notes} ${rep}`;

    if (
      full.includes('ملغاة') ||
      full.includes('ملغاه') ||
      full.includes('ملغي') ||
      full.includes('ملغى') ||
      full.includes('الغاء اللجنة') ||
      full.includes('إلغاء اللجنة') ||
      full.includes('تم الغاء التحقيق') ||
      full.includes('تم إلغاء التحقيق') ||
      full.includes('تم الغاء اللجنتين') ||
      full.includes('تم إلغاء اللجنتين') ||
      full.includes('الغاء اللجنتين بموجب') ||
      full.includes('الغاء اللجنة بموجب') ||
      full.includes('تم الغاء اللجنة التحقيقية') ||
      full.includes('الطلب لالغاء الامر الاداري') ||
      full.includes('الطلب لإلغاء الامر الاداري') ||
      full.includes('انتفاء الحاجة للجنة') ||
      full.includes('انتفاء الحاجة للقضية') ||
      full.includes('حفظ وانتفاء الحاجة') ||
      full.includes('الغاء التحقيق') ||
      (committee.seq === 98 && !(committee as any).updatedByName)
    ) {
      return 'ملغاة';
    }

    // فحص الإنجاز الذكي (مع استثناء عبارات «قيد المصادقة / بانتظار المصادقة / لم تصادق» حتى لا تُحتسب منجزة خطأً)
    const recs = String(committee.legalRecommendations || '').trim();
    const app = String(committee.dgApproval || '').trim();
    const isPendingApprovalText = /قيد\s+المصادق|بانتظار\s+المصادق|لم\s+تصادق|عدم\s+المصادق/.test(app);
    if (
      s.includes('منجز') ||
      s.includes('مكتمل') ||
      s.includes('منجزة') ||
      raw.includes('منجز') ||
      raw.includes('منجزة') ||
      recs.includes('تم رفع التوصيات') ||
      recs.includes('رفع التوصيات') ||
      (app.includes('مصادقة') && !isPendingApprovalText) ||
      rep.includes('منجز') ||
      rep.includes('تم انجاز المهمة')
    ) {
      return 'منجز';
    }

    // فحص التأخير التلقائي للجان المؤقتة التي تجاوزت شهرين (60 يوماً) من تاريخ الأمر
    if (isTemporaryCommitteeDelayed(committee)) {
      return 'متأخر';
    }

    if (full.includes('قيد التحقيق')) return 'قيد التحقيق';
  }

  if (s.includes('منجز') || s.includes('مكتمل')) return 'منجز';
  if (s.includes('متأخر') || s.includes('متاخر')) return 'متأخر';
  if (committee && isTemporaryCommitteeDelayed(committee)) return 'متأخر';
  if (s.includes('ملغاة') || s.includes('ملغاه') || s.includes('الغاء')) return 'ملغاة';
  return 'مستمر';
};

export const isIntegrityCase = (c: CommitteeItem) => {
  const text = (
    (c.type || '') +
    ' ' +
    (c.subject || '') +
    ' ' +
    (c.name || '') +
    ' ' +
    (c.followupInquiries || '') +
    ' ' +
    (c.headResponse || '')
  ).toLowerCase();
  return text.includes('نزاهة') || text.includes('نزاهه');
};

export interface WorkflowStage {
  id: number;
  key: string;
  title: string;
  subtitle: string;
  details: string;
  status: 'completed' | 'active' | 'pending';
  icon: any;
  isWarning?: boolean;
}

export function isNonResponseText(resp?: string | null): boolean {
  if (!resp) return true;
  const clean = resp.trim().toLowerCase();
  if (!clean || clean === '-' || clean === 'لا يوجد' || clean === 'لايوجد') return true;
  return (
    clean.includes('عدم الاجابة') ||
    clean.includes('عدم الإجابة') ||
    clean.includes('لم ترد') ||
    clean.includes('لم يرد') ||
    clean.includes('لم تجب') ||
    clean.includes('لم نحصل') ||
    clean.includes('بانتظار') ||
    clean.includes('قيد المتابعة') ||
    clean.includes('لا يوجد إجابة') ||
    clean.includes('لا توجد إجابة') ||
    clean.includes('لم تردنا') ||
    clean.includes('عدم ورود')
  );
}

export function getElapsedDaysSinceAdded(c: CommitteeItem): { days: number; text: string; dateLabel: string; dateStr: string } {
  let date: Date | null = null;
  let dateLabel = 'تاريخ الإضافة';
  let dateStr = '';

  if (c.createdAt) {
    if (typeof (c.createdAt as any)?.toDate === 'function') {
      const d = (c.createdAt as any).toDate();
      if (d) {
        date = d;
        dateStr = d.toLocaleDateString('ar-IQ');
      }
    } else if (typeof c.createdAt === 'string') {
      const parsed = new Date(c.createdAt);
      if (!isNaN(parsed.getTime())) {
        date = parsed;
        dateStr = parsed.toLocaleDateString('ar-IQ');
      }
    } else if (typeof (c.createdAt as any)?.seconds === 'number') {
      date = new Date((c.createdAt as any).seconds * 1000);
      dateStr = date.toLocaleDateString('ar-IQ');
    }
  }

  if (!date && (c.orderDate || c.adminOrderDate)) {
    const raw = String(c.orderDate || c.adminOrderDate || '').trim();
    dateStr = raw;
    const parts = raw.split(/[-/.]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (!isNaN(d.getTime())) { date = d; dateLabel = 'تاريخ الأمر'; }
      } else if (parts[2].length === 4) {
        const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        if (!isNaN(d.getTime())) { date = d; dateLabel = 'تاريخ الأمر'; }
      }
    }
  }

  if (!date) {
    return { days: 0, text: 'اليوم', dateLabel: 'تاريخ الإضافة', dateStr: 'اليوم' };
  }

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const text = days === 0 ? 'اليوم (جديدة)' : days === 1 ? 'يوم واحد' : days === 2 ? 'يومان' : days <= 10 ? `${days} أيام` : `${days} يوماً`;
  return { days, text, dateLabel, dateStr: dateStr || date.toLocaleDateString('ar-IQ') };
}

export function getCommitteeWorkflow(c: CommitteeItem): {
  stages: WorkflowStage[];
  currentStageNumber: number;
  currentStageTitle: string;
  isCompleted: boolean;
  orderNo: string;
  orderDt: string;
  headName: string;
} {
  const normStatus = normalizeCommitteeStatus(c.status || '');
  const isFinalDone = normStatus === 'منجز' || normStatus === 'مكتمل' || Boolean(c.notes && c.notes.includes('منجز'));

  const orderNo = c.orderNumber || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[0].trim() : (c.adminOrderNumber || c.adminOrderNumberAndDate || '-'));
  const orderDt = c.orderDate || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[1].trim() : (c.adminOrderDate || '-'));
  const headName = c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0].trim() : '-');

  const isResponsePending = isNonResponseText(c.headResponse);
  const hasFollowup = Boolean(c.followupInquiries && c.followupInquiries.trim() && c.followupInquiries !== '-' && c.followupInquiries !== 'لا يوجد' && !c.followupInquiries.includes('بانتظار'));
  const hasResponse = Boolean(c.headResponse && !isResponsePending);
  const hasLegalRec = Boolean(c.legalRecommendations && c.legalRecommendations.trim() && c.legalRecommendations !== '-' && c.legalRecommendations !== 'لا يوجد');
  const hasApproval = Boolean((c.dgApproval && c.dgApproval.trim() && c.dgApproval !== '-' && c.dgApproval !== 'لا يوجد') || normStatus === 'مصادق عليها');
  const hasOrderIssued = Boolean(c.orderIssued && c.orderIssued.trim() && c.orderIssued !== '-' && c.orderIssued !== 'لا يوجد');

  // تحديد رقم المرحلة النشطة (من 1 إلى 6) وفق مسار أعمدة الإكسل والجدول المعتمدة
  let activeIndex = 2;
  if (isFinalDone || (hasOrderIssued && hasApproval)) {
    activeIndex = 6;
  } else if (hasOrderIssued) {
    activeIndex = 6;
  } else if (hasApproval) {
    activeIndex = 6; // المرحلة 6: بانتظار صدور الأمر الإداري بالتوصيات
  } else if (hasLegalRec && !isResponsePending) {
    activeIndex = 5; // المرحلة 5: بانتظار المصادقة
  } else if (hasResponse) {
    activeIndex = 4; // المرحلة 4: بانتظار رفع التوصيات إلى القانونية
  } else if (hasFollowup || isResponsePending) {
    activeIndex = 3; // المرحلة 3: بانتظار إجابات رؤساء اللجان
  } else {
    activeIndex = 2; // المرحلة 2: بانتظار إجراءاتنا
  }

  const truncate = (val: string, len: number = 26) => (val && val.length > len ? val.slice(0, len) + '...' : (val || ''));

  // رقم وتاريخ الأمر الإداري
  const hasOrderNo = Boolean(orderNo && orderNo !== '-');
  const hasOrderDt = Boolean(orderDt && orderDt !== '-');
  const orderSubtitle = hasOrderNo && hasOrderDt
    ? (orderDt.includes(orderNo) ? orderDt : `${orderNo} في ${orderDt}`)
    : (hasOrderNo ? `أمر ${orderNo}` : (hasOrderDt ? orderDt : 'الأمر الإداري'));

  // رقم وتاريخ المصادقة
  const formatApprovalSubtitle = (): string => {
    if (c.approvalNumber && c.approvalNumber.trim() && c.approvalNumber !== '-') {
      const num = c.approvalNumber.trim();
      const dt = (c.approvalDate || '').trim();
      return dt && dt !== '-' ? `${num} في ${dt}` : `مصادقة ${num}`;
    }

    const raw = (c.dgApproval || '').trim();
    if (raw && raw !== '-' && raw !== 'لا يوجد') {
      const clean = raw.replace(/\s+/g, ' ');
      if (/\d+/.test(clean)) {
        const stripped = clean.replace(/^(تمت\s+المصادقة|مصادق\s+عليها|مصادقة\s+المدير\s+العام|المصادقة)\s*/i, '').trim();
        if (stripped) {
          return stripped;
        }
      }
      return truncate(clean, 24);
    }

    if (hasApproval || isFinalDone) {
      return 'تمت المصادقة';
    }

    return activeIndex === 5 ? 'عرض للمصادقة' : 'بانتظار المصادقة';
  };

  // رقم وتاريخ أمر صدور التوصيات
  const formatOrderIssuedSubtitle = (): string => {
    const raw = (c.orderIssued || '').trim();
    if (raw && raw !== '-' && raw !== 'لا يوجد') {
      const clean = raw.replace(/\s+/g, ' ');
      if (/\d+/.test(clean)) {
        const stripped = clean.replace(/^(صدر\s+الأمر\s+الإداري|صدر\s+الامر\s+الاداري|صدر\s+الأمر|صدر\s+الامر)\s*(بالتوصيات)?\s*/i, '').trim();
        if (stripped) {
          return stripped;
        }
      }
      return truncate(clean, 24);
    }
    return activeIndex === 6 ? 'إصدار الأمر' : 'بانتظار صدور الأمر';
  };

  const stages: WorkflowStage[] = [
    {
      id: 1,
      key: 'order',
      title: 'الأمر الإداري',
      subtitle: orderSubtitle,
      details: `الأمر الإداري: ${hasOrderNo ? `رقم (${orderNo})` : 'غير محدد'} • تاريخ الصدور: ${orderDt} ${c.commDuration ? `• مدة الإنجاز: ${c.commDuration}` : ''}`,
      status: 'completed',
      icon: Clock,
    },
    {
      id: 2,
      key: 'followup',
      title: 'إجراءاتنا',
      subtitle: hasFollowup ? truncate(c.followupInquiries!) : (activeIndex === 2 ? 'مخاطبة الجهات' : 'لم تسجل إجراءات'),
      details: c.followupInquiries && c.followupInquiries.trim() && c.followupInquiries !== '-' ? c.followupInquiries : 'لم تسجل إجراءات ومخاطبات رسمية من الشعبة بعد',
      status: isFinalDone || hasFollowup || activeIndex > 2 ? 'completed' : (activeIndex === 2 ? 'active' : 'pending'),
      icon: Send,
    },
    {
      id: 3,
      key: 'response',
      title: 'إجابات رؤساء اللجان',
      subtitle: isResponsePending
        ? (c.headResponse && c.headResponse.trim() !== '-' && c.headResponse.trim() !== 'لا يوجد'
            ? truncate(c.headResponse!)
            : 'بانتظار الإجابة (عدم الإجابة)')
        : truncate(c.headResponse!),
      details: c.headResponse && c.headResponse.trim() && c.headResponse !== '-' ? c.headResponse : 'قيد المتابعة والتنسيق المستمر مع رئيس وأعضاء اللجنة',
      status: isFinalDone
        ? 'completed'
        : (!isResponsePending && (hasResponse || activeIndex > 3)
            ? 'completed'
            : (activeIndex >= 3 ? 'active' : 'pending')),
      icon: isResponsePending ? AlertTriangle : MessageSquare,
      isWarning: isResponsePending && !isFinalDone,
    },
    {
      id: 4,
      key: 'legal',
      title: 'رفع التوصيات إلى القانونية',
      subtitle: hasLegalRec ? truncate(c.legalRecommendations!) : (activeIndex === 4 ? 'إعداد المحضر' : 'بانتظار التوصيات'),
      details: c.legalRecommendations && c.legalRecommendations.trim() && c.legalRecommendations !== '-' ? c.legalRecommendations : 'لم يتم رفع محضر وتوصيات اللجنة إلى الهيأة القانونية بعد',
      status: isFinalDone || hasLegalRec || activeIndex > 4 ? 'completed' : (activeIndex === 4 ? 'active' : 'pending'),
      icon: Scale,
    },
    {
      id: 5,
      key: 'approval',
      title: 'المصادقة',
      subtitle: formatApprovalSubtitle(),
      details: c.dgApproval && c.dgApproval.trim() && c.dgApproval !== '-' ? `بيانات ورقم المصادقة: ${c.dgApproval}` : (isFinalDone ? 'تمت المصادقة على التوصيات أصولياً' : 'بانتظار مصادقة السيد المدير العام والإدارة العليا'),
      status: isFinalDone || hasApproval || activeIndex > 5 ? 'completed' : (activeIndex === 5 ? 'active' : 'pending'),
      icon: Stamp,
    },
    {
      id: 6,
      key: 'orderIssued',
      title: 'صدر أمر إداري بالتوصيات',
      subtitle: hasOrderIssued ? formatOrderIssuedSubtitle() : (isFinalDone ? 'صدر الأمر (منجز)' : (activeIndex === 6 ? 'إصدار الأمر' : 'بانتظار صدور الأمر')),
      details: c.orderIssued && c.orderIssued.trim() && c.orderIssued !== '-' ? `صدور الأمر الإداري بالتوصيات: ${c.orderIssued}` : (isFinalDone ? 'تم صدور الأمر الإداري الخاص بالتوصيات وحسم ملف اللجنة وأرشفتها رسمياً' : 'بانتظار صدور وتعميم الأمر الإداري الخاص بتوصيات اللجنة'),
      status: isFinalDone || (hasOrderIssued && (activeIndex >= 6 || isFinalDone)) ? 'completed' : (activeIndex === 6 ? 'active' : 'pending'),
      icon: FileCheck,
    },
  ];

  const currentStageTitle = stages.find(s => s.id === activeIndex)?.title || 'قيد الإجراء';

  return {
    stages,
    currentStageNumber: activeIndex,
    currentStageTitle,
    isCompleted: isFinalDone || (hasOrderIssued && hasApproval && !isResponsePending),
    orderNo,
    orderDt,
    headName,
  };
}

