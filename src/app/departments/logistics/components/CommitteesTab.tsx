"use client";


import { getCommitteeScope, scopeIncludesHq, HQ_SCOPE_ENTITY } from '@/lib/committeeScope';
import { enrichErrorMessage } from '@/lib/smartErrors';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';

// EXACT_NAZAHA_OFFICIAL_QUOTAS: الحصص الرقمية الدقيقة الرسمية المعتمدة
const EXACT_NAZAHA_QUOTAS: Record<string, number> = {
  perm_nazaha_1: 5,
  perm_nazaha_2: 10,
  perm_nazaha_3: 4,
  perm_nazaha_4: 7,
  perm_nazaha_5: 9,
  perm_nazaha_6: 12
};

// EXACT_OFFICIAL_QUOTAS_MAP: الحصص الرقمية الرسمية الدقيقة
const EXACT_OFFICIAL_QUOTAS_MAP: Record<string, number> = {
  perm_nazaha_1: 5,
  perm_nazaha_2: 10,
  perm_nazaha_3: 4,
  perm_nazaha_4: 7,
  perm_nazaha_5: 9,
  perm_nazaha_6: 12
};


// NAZAHA_EXACT_QUOTAS_MAP_STRICT: الحصص المعيارية المعتمدة
const NAZAHA_EXACT_QUOTAS: Record<string, number> = {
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

import { db, auth } from '@/lib/firebase';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  setDoc,
  serverTimestamp,
  query,
  orderBy,
  deleteDoc,
  doc,
  getDocs,
  writeBatch,
  arrayUnion,
  where,
  limit,
} from 'firebase/firestore';
import {
  Users,
  User,
  Search,
  Trash2,
  Edit,
  Edit3,
  CheckCircle2,
  AlertCircle,
  FileText,
  Plus,
  X,
  Printer,
  ChevronRight,
  ChevronLeft,
  Layers,
  Zap,
  Download,
  Clock,
  Upload,
  FileDown,
  ShieldAlert,
  AlertTriangle,
  Eye,
  RefreshCw,
  FileCheck,
  Building,
  CheckCircle,
  XCircle,
  Sliders,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  Link2,
  PlusCircle,
  FolderPlus,
  Send,
  CornerDownLeft,
  Sparkles,
  MoveHorizontal,
  BookmarkCheck,
  RotateCcw,
  Copy,
  Check,
  Scale,
  Stamp,
  ShieldCheck,
  MessageSquare,
  Calendar,
  Activity,
  GitCommit,
  Save,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import {
  exportComprehensiveCommitteesXlsx,
  exportFinancialAuditXlsx,
  exportOfficialAuditDocx,
  exportMultiSheetCommitteesXlsx,
  exportCurrentTabCommitteesXlsx,
  exportSampleCommitteesXlsx,
  printFinancialAuditReport,
  printComprehensiveCommitteesReport,
  printSmartDashboardReport,
  printSynchronizedPdfReport,
  parseCommitteesExcelFile,
  normalizeCommitteeStatus,
  detectCommitteeEntity,
  extractHeadMemberLine,
  detectEntityFromHeadLineOnly,
  extractReferralInfo,
  parseCommitteeOrderDate,
  isTemporaryCommitteeDelayed,
  PERM_COMMITTEE_DEFINITIONS,
  resolveCanonicalPermanentKey,
  resolveCommitteeWorkplace,
  getCanonicalPermanentTitle,
  getCanonicalPermanentSheet,
  isHqEntity,
  parseBranchPermKey,
  makeBranchPermKey,
  isRealBranchEntity,
  caseBranchOwner,
  normalizePermanentKey,
  type PermCommitteeDefinition,
  type CommitteeItem,
  type CommitteeSubCase,
} from '@/lib/committeesReports';
import { 
  isProgrammerRole, 
  isExternalEntityUser, 
  getUserExternalEntity, 
  getUserExternalEntities, 
  getMatchedExternalEntity, 
  normalizeEntityString,
  isCommitteeInDivision,
  getBranchesForDivisionScope,
  getDivisionKeyFromWorkplace,
  getSupervisingDivision,
  DIVISION_BRANCH_MAP,
  normalizeDivisionKey
} from '@/lib/departments';
import { logActivity, logActivityEvent } from '@/lib/activityLog';
import { OPDC_LOGO_DATA_URL } from '@/lib/opdcLogoBase64';
import seedCommitteesRaw from '@/data/committees_2026_seed.json';
import CommitteesChartsModule from './CommitteesChartsModule';

const seedCommittees: CommitteeItem[] = seedCommitteesRaw as CommitteeItem[];
export const STORAGE_CACHE_KEY = 'opdc_committees_v2026';
export const DELETED_COMMITTEES_STORAGE_KEY = 'opdc_deleted_committees_v2';
export const DELETED_PERM_KEYS_STORAGE_KEY = 'opdc_deleted_perm_committees_v1';
const DELETED_RESET_STORAGE_KEY = 'opdc_deleted_committees_reset_v1';

const getDocTimestampMs = (c: any): number => {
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

const isCommitteeMarkedDeleted = (c: Partial<CommitteeItem> | null | undefined, deletedSet: Set<string>): boolean => {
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

const COMMITTEES_FIELDS: XlsxField[] = [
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

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
// توحيد الأرقام العربية (٠-٩) والفارسية مع اللاتينية حتى يعمل البحث برقم الإحالة أو الأمر بأي صيغة
const normalizeSearchDigits = (v: any) => String(v ?? '')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .toLowerCase()
  .trim();

const safeStringIncludes = (source: any, query: any) => {
  if (source == null) return false;
  if (query == null || query === '') return true;
  return normalizeSearchDigits(source).includes(normalizeSearchDigits(query));
};

const normalizeStatus = (status: any, committee?: CommitteeItem) => {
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

const isIntegrityCase = (c: CommitteeItem) => {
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

interface WorkflowStage {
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

function getCommitteeWorkflow(c: CommitteeItem): {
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

export default function CommitteesTab({
  user,
  dbUser,
  DEPARTMENTS = [],
  divisionScope,
  divisionName,
}: {
  user: any;
  dbUser: any;
  DEPARTMENTS?: string[];
  divisionScope?: 'logistics' | 'central' | 'middle' | 'middle_euphrates' | 'south' | 'southern' | 'western' | string;
  divisionName?: string;
}) {
  const normDivisionScope = useMemo(() => {
    return normalizeDivisionKey(divisionScope);
  }, [divisionScope]);

  const isDivisionView = Boolean(divisionScope && normDivisionScope !== 'logistics');
  const divisionBranches = useMemo(() => {
    return isDivisionView ? getBranchesForDivisionScope(normDivisionScope) : [];
  }, [isDivisionView, normDivisionScope]);

  // إمكانية التبديل بين عرض لجان الشعبة أو كافة اللجان المركزية (لمسؤولي الإدارة والمبرمج)
  const [scopeFilterMode, setScopeFilterMode] = useState<'division' | 'all'>(() => {
    return isDivisionView ? 'division' : 'all';
  });

  useEffect(() => {
    if (isDivisionView) {
      setScopeFilterMode('division');
    }
  }, [isDivisionView, normDivisionScope]);
  const [firestoreCommittees, setFirestoreCommittees] = useState<CommitteeItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(STORAGE_CACHE_KEY) || localStorage.getItem('opdc_committees_cache_v10');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (e) {
        console.warn('Failed to parse localStorage cache for committees:', e);
      }
    }
    return seedCommittees;
  });
  const [useFallbackSeed, setUseFallbackSeed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(STORAGE_CACHE_KEY) || localStorage.getItem('opdc_committees_cache_v10');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return false;
        }
      } catch (e) {}
    }
    return false;
  });
  const [deletedCommitteeIds, setDeletedCommitteeIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cachedDel = localStorage.getItem(DELETED_COMMITTEES_STORAGE_KEY);
        if (cachedDel) {
          const parsedDel = JSON.parse(cachedDel);
          if (Array.isArray(parsedDel)) return parsedDel;
        }
      } catch (e) {}
    }
    return [];
  });
  const [deletedPermanentKeys, setDeletedPermanentKeys] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cachedPermDel = localStorage.getItem(DELETED_PERM_KEYS_STORAGE_KEY);
        if (cachedPermDel) {
          const parsedPermDel = JSON.parse(cachedPermDel);
          if (Array.isArray(parsedPermDel)) return parsedPermDel;
        }
      } catch (e) {}
    }
    return [];
  });
  const [isSyncingSeed, setIsSyncingSeed] = useState(false);

  // الفلاتر والبحث
  const searchParams = useSearchParams();
  const urlCategory = searchParams?.get('smartCategory') || (searchParams?.get('filter') === 'incomplete' ? 'uncompleted' : null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [entityFilter, setEntityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [smartCategory, setSmartCategory] = useState<string>(urlCategory || 'all');
  const [activeSheetFilter, setActiveSheetFilter] = useState('all');
  const [onlyIntegrity, setOnlyIntegrity] = useState(false);
  const [onlyDelayed, setOnlyDelayed] = useState(false);

  // نمط العرض: 1- اللجان التحقيقية المؤقتة (الأوامر الإدارية)، 2- اللجان التحقيقية الدائمية (16 لجنة في بغداد)، 3- السجل المركزي الموحد
  const [committeesViewMode, setCommitteesViewMode] = useState<'investigative' | 'permanent' | 'unified'>('investigative');
  const [selectedPermanentKey, setSelectedPermanentKey] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonthSection, setSelectedMonthSection] = useState<string>('all');

  // قائمة التصدير والتدقيق المنبثقة
  const [showExportDropdown, setShowExportDropdown] = useState(false);
  const [showAuditDiffModal, setShowAuditDiffModal] = useState(false);
  const [excelAuditResult, setExcelAuditResult] = useState<any>(null);

  // نوافذ إضافة اللجان الدائمية والقضايا الجديدة
  const [showAddPermanentModal, setShowAddPermanentModal] = useState(false);
  const [showAddCaseToPermModal, setShowAddCaseToPermModal] = useState(false);
  const [targetPermKeyForCase, setTargetPermKeyForCase] = useState<string>('');

  // تعديل بيانات ورئيس اللجنة التحقيقية الدائمية
  const [editingPermanentGroup, setEditingPermanentGroup] = useState<{
    key: string;
    title: string;
    headName: string;
    members: string;
    orderNo: string;
    orderDate: string;
    entity: string;
  } | null>(null);

  // تخزين وتزامن إعدادات وبيانات رؤوساء اللجان الدائمية المخصصة
  const [permanentConfigs, setPermanentConfigs] = useState<Record<string, {
    key: string;
    title: string;
    headName: string;
    members: string;
    orderNo: string;
    orderDate: string;
    entity: string;
    updatedAt?: string;
    updatedBy?: string;
  }>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('opdc_permanent_configs_v2');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return {};
  });

  // التحقق التلقائي الفوري من سلامة كاش المتصفح وتطهير أي بيانات تالفة قديمة خاصة باللجان حصراً
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        // حصر التطهير بمفاتيح اللجان القديمة فقط وتجنب أي مسح عام للـ localStorage
        const staleCommitteeKeys = [
          'opdc_committees_cache_v7',
          'opdc_committees_cache_v8',
          'opdc_committees_cache_v9',
        ];
        staleCommitteeKeys.forEach((k) => localStorage.removeItem(k));

        const cachedRaw = localStorage.getItem(STORAGE_CACHE_KEY) || localStorage.getItem('opdc_committees_cache_v10');
        if (cachedRaw) {
          const list = JSON.parse(cachedRaw);
          if (Array.isArray(list) && list.length > 0) {
            setFirestoreCommittees(list);
            localStorage.setItem(STORAGE_CACHE_KEY, cachedRaw);
          }
        }
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'repair_nazaha_quotas' }),
        }).catch(() => {});
      } catch (_) {}
    }
  }, []);

  useEffect(() => {
    if (urlCategory) {
      setSmartCategory(urlCategory);
    }
  }, [urlCategory]);

  // نموذج كتاب مخاطبة رئيس اللجنة (دوري كل 10 أيام)
  const [selectedLetterItem, setSelectedLetterItem] = useState<CommitteeItem | null>(null);
  const [letterCopied, setLetterCopied] = useState(false);

  const generateOfficialLetterText = (item: CommitteeItem) => {
    const headName = item.headName || (item.headAndMembers ? item.headAndMembers.split('/')[0] : 'المحترم');
    const orderInfo = item.adminOrderNumberAndDate || (item.adminOrderNumber ? `المرقم (${item.adminOrderNumber})` : 'الصادر بحق تشكيل لجنتكم');
    const workplace = item.workplace || 'مقر عمله';
    const subject = item.subject || item.name || 'أعمال وموضوع اللجنة';

    return `وزارة النفط\nشركة توزيع المنتجات النفطية\nقسم التنسيق والمتابعة المركزي\nشعبة المتابعة اللوجستية / وحدة اللجان\n\nالعدد: م.ل /                    \nالتاريخ:    /    / ${new Date().getFullYear()}\n\nإلى / السيد رئيس اللجنة المحترم (${headName} / ${workplace})\nم / متابعة دورية لأعمال اللجنة (كل 10 أيام)\n\nتحية طيبة...\nإشارةً إلى الأمر الإداري الخاص بتشكيل لجنتكم الموقرة ${orderInfo}، وموضوعها:\n(${subject}).\n\nبالنظر لمرور مدة (10 أيام) على متابعة أعمال اللجنة دون استكمال الإجراءات وحسم الموضوع، ولمقتضيات العمل الرقابي وضرورة الالتزام بالتوقيتات المحددة في إنجاز اللجان التحقيقية والدائمية؛\nيرجى التفضل ببيان الموقف النهائي لما توصلت إليه أعمال لجنتكم، وموافاتنا بتقرير الإنجاز النهائي أو الأسباب والمعوقات الموجبة لتأخير الحسم بالسرعة الممكنة ليتسنى لنا عرض الموقف أمام أنظار الإدارة العليا لاتخاذ التوجيه اللازم أصولياً.\n\nشاكرين تعاونكم... مع التقدير.\n\n\n\nمسؤول وحدة اللجان التحقيقية\nشعبة المتابعة اللوجستية\nقسم التنسيق والمتابعة المركزي`;
  };

  const handleCopyOfficialLetter = (item: CommitteeItem) => {
    const text = generateOfficialLetterText(item);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setLetterCopied(true);
      setTimeout(() => setLetterCopied(false), 2500);
    }
  };

  const handlePrintOfficialLetter = (item: CommitteeItem) => {
    const text = generateOfficialLetterText(item).replace(/\n/g, '<br/>');
    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>كتاب مخاطبة رئيس اللجنة</title>
  <style>
    @page { size: A4 portrait; margin: 20mm; }
    body { direction: rtl; font-family: 'Traditional Arabic', 'Arial', sans-serif; font-size: 16px; line-height: 1.8; color: #000; padding: 20px; }
    .content { white-space: normal; text-align: justify; font-size: 16px; }
  </style>
</head>
<body>
  <div class="content">${text}</div>
  <script>
    window.onload = function() { window.print(); window.close(); };
  </script>
</body>
</html>`;
    const w = window.open('', '_blank', 'width=800,height=900');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    }
  };

  // ترقيم الصفحات
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // النوافذ المنبثقة
  const [showCommitteeForm, setShowCommitteeForm] = useState(false);
  const [editingItem, setEditingItem] = useState<CommitteeItem | null>(null);
  // البريد الوارد لشعبة المتابعة اللوجستية (متاح حصراً لموظفي شعبة اللوجستية ومقر القسم، وممنوع عن فروع وهيئات الخارج)
  const [logisticsIncomingMails, setLogisticsIncomingMails] = useState<any[]>([]);
  const [logisticsMailSearch, setLogisticsMailSearch] = useState('');
  const [selectedLogisticsMailId, setSelectedLogisticsMailId] = useState('');
  const [loadingLogisticsMails, setLoadingLogisticsMails] = useState(false);
  // ربط رقم الأمر الإداري (وكتاب الإحالة) تلقائياً بمرفق الـ PDF من البريد الوارد أو الصادر أو الأرشيف
  const [orderAttachmentsMap, setOrderAttachmentsMap] = useState<
    Record<string, { url: string; downloadUrl: string; label: string; type: string; fileName?: string; subject?: string; bookDate?: string; bookNo?: string; verifiedBy?: string[]; matchScore?: number }>
  >({});
  // ربط مدقّق لكل لجنة (بالمعرّف) حسب رقم الأمر + اسم رئيس اللجنة + أوليات الموضوع + التاريخ
  const [committeeAttachmentsMap, setCommitteeAttachmentsMap] = useState<
    Record<string, { url: string; downloadUrl: string; label: string; type: string; fileName?: string; subject?: string; bookDate?: string; bookNo?: string; verifiedBy?: string[]; matchScore?: number }>
  >({});
  const checkedOrderNosRef = useRef<Set<string>>(new Set());
  const checkedCommitteeIdsRef = useRef<Set<string>>(new Set());
  type LiveMailPoolItem = {
    id: string;
    url: string;
    type: 'incoming' | 'outgoing';
    label: string;
    bookNo: string;
    bookNoCore: string;
    bookDate: string;
    year: number;
    subject: string;
    party: string;
    chair: string;
    haystack: string;
  };
  const liveMailPoolRef = useRef<LiveMailPoolItem[] | null>(null);
  const liveMailPromiseRef = useRef<Promise<LiveMailPoolItem[]> | null>(null);

  const normMatchAr = useCallback((raw: any): string => {
    return String(raw || '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }, []);

  const extractMailAttUrl = useCallback((m: any): string => {
    if (!m || typeof m !== 'object') return '';
    const fields = ['attachment', 'attachmentUrl', 'fileUrl', 'pdfUrl', 'scanUrl', 'documentUrl', 'outgoingAttachment'];
    for (const f of fields) {
      const v = m[f];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    if (Array.isArray(m.attachments)) {
      for (const it of m.attachments) {
        if (typeof it === 'string' && it.trim()) return it.trim();
        if (it && typeof it === 'object') {
          const u = it.url || it.dataUrl || it.fileUrl || it.src || it.attachment;
          if (typeof u === 'string' && u.trim()) return u.trim();
        }
      }
    }
    return '';
  }, []);

  const extractCommitteeChairName = useCallback((c: any): string => {
    if (!c) return '';
    const direct = String(c.chairman || c.president || c.chair || c.committeeChair || '').trim();
    if (direct) return direct.split('/')[0].trim();
    const rawMembers = String(c.members || c.committeeMembers || '').trim();
    if (!rawMembers) return '';
    const lines = rawMembers.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const chairLine = lines.find((l) => /ر\.\s*اللجن|رئيس\s*اللجن/.test(l)) || lines[0] || '';
    return chairLine.split('/')[0].trim();
  }, []);

  const ensureLiveMailPool = useCallback(async () => {
    if (liveMailPoolRef.current) return liveMailPoolRef.current;
    if (liveMailPromiseRef.current) return liveMailPromiseRef.current;
    liveMailPromiseRef.current = (async () => {
      const [adminSnap, branchSnap] = await Promise.all([
        getDocs(query(collection(db, 'admin_mail'), limit(2500))).catch(() => null),
        getDocs(query(collection(db, 'branch_mail'), limit(1000))).catch(() => null),
      ]);
      const pool: LiveMailPoolItem[] = [];
      const seen = new Set<string>();
      const ingest = (snap: any, prefix: string) => {
        if (!snap) return;
        snap.docs.forEach((d: any) => {
          const m: any = d.data();
          const url = extractMailAttUrl(m);
          if (!url) return;
          const uid = `${prefix}_${d.id}`;
          if (seen.has(uid)) return;
          seen.add(uid);
          const isOut = m.type === 'صادر';
          const bookNo = String(m.number || m.bookNo || m.incomingNumber || '').trim();
          const bookDate = String(m.date || m.incomingDate || m.bookDate || '').trim();
          const subject = String(m.subject || m.title || '').trim();
          const party = String(m.party || m.sender || m.from || m.to || '').trim();
          const chair = String(m.committeeChair || '').trim();
          const yMatch = normMatchAr(bookDate).match(/(20[12]\d)/);
          const year = yMatch ? Number(yMatch[1]) : 0;
          const core = normMatchAr(bookNo).replace(/^0+(?=\d)/, '');
          const hay = normMatchAr([bookNo, m.incomingNumber, chair, subject, party, bookDate, m.notes, m.directorMargin].filter(Boolean).join(' '));
          pool.push({
            id: uid,
            url,
            type: isOut ? 'outgoing' : 'incoming',
            label: isOut ? 'كتاب الصادر' : 'كتاب الوارد',
            bookNo,
            bookNoCore: core,
            bookDate,
            year,
            subject,
            party,
            chair,
            haystack: hay,
          });
        });
      };
      ingest(adminSnap, 'am');
      ingest(branchSnap, 'bm');
      liveMailPoolRef.current = pool;
      return pool;
    })();
    try {
      return await liveMailPromiseRef.current;
    } finally {
      liveMailPromiseRef.current = null;
    }
  }, [extractMailAttUrl, normMatchAr]);
  const [previewOrderAttachment, setPreviewOrderAttachment] = useState<{
    url: string;
    downloadUrl: string;
    label: string;
    bookNo: string;
    subject?: string;
    bookDate?: string;
    fileName?: string;
  } | null>(null);
  // تعديل / تبديل / إلغاء ربط الكتاب المرفق لكل لجنة (يدوياً أو بالبحث في الوارد والصادر والأرشيف — 0 بايت مساحة إضافية)
  const [permOrderOverrides, setPermOrderOverrides] = useState<Record<string, any>>({});
  const [localOrderOverrides, setLocalOrderOverrides] = useState<Record<string, any>>({});
  const [linkAttModal, setLinkAttModal] = useState<{
    targetKind: 'committee' | 'permanent_group';
    targetId: string;
    title: string;
    defaultOrderNo: string;
    currentAtt?: any;
  } | null>(null);
  const [linkAttQuery, setLinkAttQuery] = useState('');
  const [linkAttResults, setLinkAttResults] = useState<any[]>([]);
  const [linkAttLoading, setLinkAttLoading] = useState(false);
  const [linkAttSaving, setLinkAttSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system_settings', 'permanent_order_attachments'), (snap) => {
      if (snap.exists()) setPermOrderOverrides(snap.data() || {});
    }, () => {});
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!linkAttModal) return;
    const t = setTimeout(async () => {
      setLinkAttLoading(true);
      try {
        const qStr = linkAttQuery.trim();
        const params = new URLSearchParams();
        if (qStr) {
          if (/^\d+$/.test(qStr.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))) {
            params.set('bookNo', qStr);
          } else {
            params.set('q', qStr);
          }
        }
        params.set('onlyWithPdf', '1');
        params.set('limit', '30');
        const res = await fetch(`/api/archives/logistics/search?${params.toString()}`);
        const data = res.ok ? await res.json() : null;
        const items: any[] = Array.isArray(data?.items) ? data.items : [];
        const mappedArchive = items.map((m) => {
          const p = new URLSearchParams();
          p.set('path', m.filePath);
          if (m.fileName) p.set('name', m.fileName);
          const url = `/api/archives/logistics/file?${p.toString()}`;
          p.set('download', '1');
          const downloadUrl = `/api/archives/logistics/file?${p.toString()}`;
          return {
            id: m.id,
            url,
            downloadUrl,
            type: m.type === 'outgoing' ? 'outgoing' : 'incoming',
            label: m.type === 'outgoing' ? 'كتاب الصادر' : 'كتاب الوارد',
            bookNo: m.bookNo || '',
            bookDate: m.bookDate || '',
            subject: m.subject || m.fileName || '',
            party: m.party || '',
            fileName: m.fileName || '',
          };
        });

        // البحث أيضاً في البريد الحي (الوارد والصادر في admin_mail و branch_mail) لكتب 2026 الحديثة
        const livePool = await ensureLiveMailPool();
        const qNorm = normMatchAr(qStr);
        const qCore = qNorm.replace(/^0+(?=\d)/, '');
        const mappedLive = livePool
          .filter((m) => {
            if (!qNorm) return true;
            if (qCore && (m.bookNoCore === qCore || m.bookNoCore.split(/[\/\-\\\s]+/).includes(qCore))) return true;
            return m.haystack.includes(qNorm);
          })
          .slice(0, 25)
          .map((m) => ({
            id: m.id,
            url: m.url,
            downloadUrl: m.url,
            type: m.type,
            label: `${m.label} (حي)`,
            bookNo: m.bookNo,
            bookDate: m.bookDate,
            subject: m.subject,
            party: m.party,
            fileName: '',
          }));

        setLinkAttResults([...mappedLive, ...mappedArchive].slice(0, 40));
      } catch {
        setLinkAttResults([]);
      } finally {
        setLinkAttLoading(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [linkAttModal, linkAttQuery, ensureLiveMailPool, normMatchAr]);

  const resolveOrderAttachment = useCallback(
    (coreNo: string, customAtt?: any, overrideKey?: string) => {
      const ov = overrideKey && overrideKey in localOrderOverrides ? localOrderOverrides[overrideKey] : customAtt;
      if (ov && ov.none === true) return undefined;
      if (ov && ov.url) return ov;
      if (overrideKey && committeeAttachmentsMap[overrideKey]) {
        return committeeAttachmentsMap[overrideKey];
      }
      return coreNo ? orderAttachmentsMap[coreNo] : undefined;
    },
    [orderAttachmentsMap, committeeAttachmentsMap, localOrderOverrides]
  );

  const openLinkAttachmentModal = (opts: {
    targetKind: 'committee' | 'permanent_group';
    targetId: string;
    title: string;
    defaultOrderNo: string;
    currentAtt?: any;
  }) => {
    setLinkAttModal(opts);
    setLinkAttQuery(extractCoreOrderNo(opts.defaultOrderNo) || '');
  };

  const saveCommitteeAttachmentOverride = async (payload: any | null) => {
    if (!linkAttModal) return;
    setLinkAttSaving(true);
    try {
      const { targetKind, targetId } = linkAttModal;
      if (targetKind === 'permanent_group') {
        const cleanVal = payload === null ? null : {
          url: payload.url || '',
          downloadUrl: payload.downloadUrl || payload.url || '',
          label: payload.label || 'كتاب الوارد',
          type: payload.type || 'incoming',
          bookNo: payload.bookNo || '',
          bookDate: payload.bookDate || '',
          subject: payload.subject || '',
          fileName: payload.fileName || '',
          none: Boolean(payload.none),
        };
        await setDoc(doc(db, 'system_settings', 'permanent_order_attachments'), { [targetId]: cleanVal }, { merge: true });
        setPermOrderOverrides((prev) => ({ ...prev, [targetId]: cleanVal }));
      } else {
        const cleanVal = payload === null ? null : {
          url: payload.url || '',
          downloadUrl: payload.downloadUrl || payload.url || '',
          label: payload.label || 'كتاب الوارد',
          type: payload.type || 'incoming',
          bookNo: payload.bookNo || '',
          bookDate: payload.bookDate || '',
          subject: payload.subject || '',
          fileName: payload.fileName || '',
          none: Boolean(payload.none),
        };
        if (targetId && !targetId.startsWith('idx_')) {
          await setDoc(doc(db, 'committees', targetId), { customOrderAttachment: cleanVal }, { merge: true });
        }
        setLocalOrderOverrides((prev) => ({ ...prev, [targetId]: cleanVal }));
      }
      globalShowAlert(
        payload === null
          ? 'تمت إعادة الربط التلقائي للمرفق ✓'
          : payload.none
          ? 'تم إلغاء ربط المرفق عن هذه اللجنة ✓'
          : 'تم تحديث الكتاب المرفق بنجاح (ربط مباشر بدون زيادة مساحة) ✓',
        'success'
      );
      setLinkAttModal(null);
    } catch {
      globalShowAlert('تعذر حفظ تعديل المرفق', 'error');
    } finally {
      setLinkAttSaving(false);
    }
  };

  const extractCoreOrderNo = useCallback((raw: any): string => {
    const s = String(raw || '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .trim();
    if (!s || s === '-' || s === 'بلا' || s === 'بدون') return '';
    // إزالة التاريخ بعد كلمة "في" إن وجدت
    const beforeDate = s.includes('في') ? s.split('في')[0].trim() : s;
    if (/[\/\\]/.test(beforeDate)) {
      const parts = beforeDate.split(/[\/\\]+/).map((p) => p.trim()).filter(Boolean);
      const nums: string[] = [];
      for (const p of parts) {
        const m = p.match(/\d+/g);
        if (m && m.length) nums.push(m[m.length - 1]);
      }
      if (nums.length) return nums[nums.length - 1].replace(/^0+(?=\d)/, '');
    }
    const nums = beforeDate.match(/\d+/g);
    if (!nums || !nums.length) return '';
    return nums[nums.length - 1].replace(/^0+(?=\d)/, '');
  }, []);
  const [selectedDetail, setSelectedDetail] = useState<CommitteeItem | null>(null);
  const [selectedWorkflowItem, setSelectedWorkflowItem] = useState<CommitteeItem | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);

  // شريط قطار المراحل التفاعلي (نظام اسطوانات المراحل الستة المباشر)
  const [trainCommittee, setTrainCommittee] = useState<CommitteeItem | null>(null);
  const [activeStageDetail, setActiveStageDetail] = useState<number | null>(null);
  const [trainStageEditModal, setTrainStageEditModal] = useState<{
    committee: CommitteeItem;
    stageId: number;
    stageTitle: string;
  } | null>(null);
  const [savingStage, setSavingStage] = useState(false);
  const trainContainerRef = useRef<HTMLDivElement | null>(null);

  const trainWorkflow = useMemo(() => {
    if (!trainCommittee) return null;
    return getCommitteeWorkflow(trainCommittee);
  }, [trainCommittee]);

  const handleSelectTrainCommittee = (c: CommitteeItem) => {
    setTrainCommittee(c);
    const wf = getCommitteeWorkflow(c);
    setActiveStageDetail(wf.currentStageNumber);
    setTimeout(() => {
      if (trainContainerRef.current) {
        trainContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  // حفظ وتحديث مرحلة من مراحل قطار الإجراءات مباشرة في Firestore مع توثيق الحدث في actions وسجل العمليات
  const handleSaveTrainStage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditComms) {
      globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط). يرجى مراجعة مسؤول النظام لمنحك صلاحية الإضافة والتعديل.', 'error');
      return;
    }
    if (!trainStageEditModal) return;
    const { committee, stageId, stageTitle } = trainStageEditModal;
    const form = e.currentTarget;
    setSavingStage(true);

    try {
      const docId = String(committee.id || (committee as any).seedId || (committee as any).firestoreDocId || '').trim();
      const oldFirestoreDocId = String((committee as any)?.firestoreDocId || '').trim();

      const stageUpdates: Partial<CommitteeItem> = {
        updatedAt: new Date().toISOString(),
        updatedByName: currentDataEntrantName || user?.displayName || user?.email || '',
      };

      let actionDetails = '';

      if (stageId === 1) {
        const orderNum = (form.elements.namedItem('stageOrderNo') as HTMLInputElement)?.value?.trim() || '';
        const orderDt = (form.elements.namedItem('stageOrderDate') as HTMLInputElement)?.value?.trim() || '';
        stageUpdates.orderNumber = orderNum;
        stageUpdates.orderDate = orderDt;
        stageUpdates.adminOrderNumber = orderNum;
        stageUpdates.adminOrderDate = orderDt;
        stageUpdates.adminOrderNumberAndDate = orderNum && orderDt ? `${orderNum} في ${orderDt}` : (orderNum || orderDt || '');
        actionDetails = `تحديث بيانات الأمر الإداري: ${orderNum} في ${orderDt}`;
      } else if (stageId === 2) {
        const followup = (form.elements.namedItem('stageFollowup') as HTMLTextAreaElement)?.value?.trim() || '';
        stageUpdates.followupInquiries = followup;
        stageUpdates.ourActions = followup;
        actionDetails = `تحديث إجراءات ومخاطبات الشعبة: ${followup}`;
      } else if (stageId === 3) {
        const response = (form.elements.namedItem('stageResponse') as HTMLTextAreaElement)?.value?.trim() || '';
        stageUpdates.headResponse = response;
        stageUpdates.responses = response;
        actionDetails = `تحديث إجابة وموقف رئيس اللجنة: ${response}`;
      } else if (stageId === 4) {
        const legal = (form.elements.namedItem('stageLegalRecs') as HTMLTextAreaElement)?.value?.trim() || '';
        stageUpdates.legalRecommendations = legal;
        actionDetails = `تحديث التوصيات القانونية ومحضر التحقيق: ${legal}`;
      } else if (stageId === 5) {
        const approvalNum = (form.elements.namedItem('stageApprovalNo') as HTMLInputElement)?.value?.trim() || '';
        const approvalDt = (form.elements.namedItem('stageApprovalDate') as HTMLInputElement)?.value?.trim() || '';
        const dgAppr = (form.elements.namedItem('stageDgApproval') as HTMLInputElement)?.value?.trim() || '';
        stageUpdates.approvalNumber = approvalNum;
        stageUpdates.approvalDate = approvalDt;
        stageUpdates.dgApproval = dgAppr || (approvalNum && approvalDt ? `تمت المصادقة بالعدد ${approvalNum} في ${approvalDt}` : (approvalNum || approvalDt || 'تمت المصادقة'));
        actionDetails = `تحديث مصادقة السيد المدير العام: ${stageUpdates.dgApproval}`;
      } else if (stageId === 6) {
        const stVal = (form.elements.namedItem('stageStatus') as HTMLSelectElement)?.value || 'منجز';
        const orderIss = (form.elements.namedItem('stageOrderIssued') as HTMLInputElement)?.value?.trim() || '';
        const notesVal = (form.elements.namedItem('stageNotes') as HTMLTextAreaElement)?.value?.trim() || '';
        stageUpdates.status = stVal;
        stageUpdates.statusRaw = stVal;
        stageUpdates._statusManuallyEdited = true;
        if (orderIss) stageUpdates.orderIssued = orderIss;
        if (notesVal) stageUpdates.notes = notesVal;
        actionDetails = `حسم وإنجاز القضية - الحالة: ${stVal} ${orderIss ? `(أمر الصدور: ${orderIss})` : ''}`;
      }

      const extraNotes = (form.elements.namedItem('stageActionNote') as HTMLInputElement)?.value?.trim();
      if (extraNotes) {
        actionDetails += ` - ملاحظات إضافية: ${extraNotes}`;
      }

      const updatedCommittee: CommitteeItem = {
        ...committee,
        ...stageUpdates,
        id: docId,
        firestoreDocId: docId,
      };

      // 1. تحديث الحالة فوراً في الذاكرة والكاش المحلي
      setTrainCommittee(updatedCommittee);
      setFirestoreCommittees((prev) => {
        const next = [...prev];
        const idx = next.findIndex(
          (p) =>
            (p.id && p.id === docId) ||
            ((p as any).seedId && (p as any).seedId === docId) ||
            ((p as any).firestoreDocId && (p as any).firestoreDocId === docId)
        );
        if (idx !== -1) {
          next[idx] = { ...next[idx], ...updatedCommittee };
        } else {
          next.unshift(updatedCommittee);
        }
        try {
          localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });

      // 2. الحفظ المباشر والتأكد من وصول التحديث إلى قاعدة البيانات المركزية قبل إظهار الإشعار الذكي
      const actionPayload = {
        action: `تحديث مرحلة قطار الإجراءات (المرحلة ${stageId}: ${stageTitle})`,
        stageId,
        stageTitle,
        details: actionDetails,
        committeeId: docId,
        committeeTitle: committee.name || committee.subject || '',
        orderNumber: updatedCommittee.orderNumber || '',
        orderDate: updatedCommittee.orderDate || '',
        status: updatedCommittee.status || 'مستمر',
        performedBy: currentDataEntrantName || user?.displayName || user?.email || 'مدخل البيانات',
        userId: user?.uid || '',
        timestamp: new Date().toISOString(),
      };

      const logActivityPayload = {
        action: `تحديث مرحلة قطار الإجراءات (المرحلة ${stageId})`,
        module: 'اللجان التحقيقية',
        performedBy: dbUser || user || currentDataEntrantName,
        department: 'شعبة المتابعة اللوجستية',
        details: `تم تحديث المرحلة (${stageId} - ${stageTitle}) للجنة (${committee.name || committee.subject}): ${actionDetails}`,
        extra: {
          committeeId: docId,
          stageId,
          status: updatedCommittee.status,
          workplace: updatedCommittee.workplace,
        },
      };

      const [fsStageRes, apiStageRes] = await Promise.allSettled([
        setDoc(doc(db, 'committees', docId), updatedCommittee, { merge: true }),
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_item',
            item: updatedCommittee,
            docId,
            firestoreDocId: oldFirestoreDocId || docId,
            actionPayload,
            logActivity: logActivityPayload,
          }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      ]);

      Promise.allSettled([
        addDoc(collection(db, `committees/${docId}/actions`), actionPayload),
        logActivityEvent(logActivityPayload),
      ]).catch(() => {});

      const stageConfirmed = fsStageRes.status === 'fulfilled' || apiStageRes.status === 'fulfilled';
      setTrainStageEditModal(null);
      if (stageConfirmed) {
        showToast(`تم حفظ وتحديث المرحلة (${stageTitle}) بنجاح وتثبيتها في السحابة.`, 'success');
        globalShowAlert(
          `تم إرسال وحفظ تحديث المرحلة (${stageTitle}) للجنة (${committee.name || committee.subject || ''}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
          'success',
          'تم تحديث مرحلة اللجنة وتم الاعتماد عليها رسمياً'
        );
      } else {
        globalShowAlert('لم يتأكد وصول تحديث المرحلة إلى قاعدة البيانات المركزية بعد — يرجى التحقق من الاتصال.', 'warning');
      }
    } catch (err: any) {
      console.error('Error updating committee stage:', err);
      globalShowAlert(`حدث خطأ أثناء تحديث المرحلة: ${err?.message || ''}`, 'error');
    } finally {
      setSavingStage(false);
    }
  };

  // التحكم بعرض وحجم وسحب الجدول
  const [tableZoom, setTableZoom] = useState(1.0);
  const [isFitToWidth, setIsFitToWidth] = useState(false);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [isFullscreenTable, setIsFullscreenTable] = useState(false);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // السحب المباشر للجدول بالماوس (Drag-to-scroll)
  const [isDraggingTable, setIsDraggingTable] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragScrollLeft, setDragScrollLeft] = useState(0);

  // السلايد الداخلي والسلايد الجانبي للجان والأوامر الإدارية
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [slideDrawerItem, setSlideDrawerItem] = useState<CommitteeItem | null>(null);

  // نافذة إضافة / تعديل قضية مشتقة تابعة للجنة
  const [subCaseModalCommittee, setSubCaseModalCommittee] = useState<CommitteeItem | null>(null);
  const [editingSubCase, setEditingSubCase] = useState<CommitteeSubCase | null>(null);

  // نوافذ إضافة إجراءات ومتابعة
  const [actionModalItem, setActionModalItem] = useState<CommitteeItem | null>(null);
  const [newActionText, setNewActionText] = useState<string>('');
  const [newActionType, setNewActionType] = useState<'followup' | 'response'>('followup');
  const [newActionStatus, setNewActionStatus] = useState<string>('unchanged');

  // تنبيهات Toast
  const [toastMessage, setToastMessage] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const committeesFileRef = useRef<HTMLInputElement>(null);

  const isDivisionHead =
    isProgrammerRole(dbUser) ||
    isProgrammerRole(user) ||
    ['admin', 'branch_manager', 'department_manager', 'director', 'مدير قسم', 'مدير القسم', 'مسؤول شعبة'].includes((dbUser?.role || '').toLowerCase().trim()) ||
    (dbUser?.position && (dbUser.position.includes('مسؤول شعبة') || dbUser.position.includes('مسؤول الشعبة'))) ||
    false;

  const isProgrammer = isProgrammerRole(dbUser) || isProgrammerRole(user);

  // كشف صلاحيات وبيانات الهيأة أو الفرع الخارجي
  const isExternalEntity = isExternalEntityUser(dbUser || user);
  // نطاق اللجان لهذا الحساب (src/lib/committeeScope.ts): null = كل اللجان، وإلا الجهات المسموح بها فقط.
  // سابقاً كان التقييد يعتمد على وسم «جهة خارجية» فقط، فموظف فرع مسجّل كحساب داخلي يرى لجان مقر الشركة ويُدخل قضاياه فيها.
  const committeeScope = useMemo(() => getCommitteeScope(dbUser || user), [dbUser, user]);
  const userExternalEntities = useMemo(() => committeeScope || [], [committeeScope]);
  const userExternalEntity = committeeScope?.[0] || '';
  const isUserRestrictedToEntity = committeeScope !== null;
  // شعبة المتابعة اللوجستية: الفلتر الافتراضي «مقر الشركة» عند فتح اللجان، ويمكن تغييره بعدها (مرة واحدة لكل فتح)
  const entityDefaultAppliedRef = useRef(false);
  useEffect(() => {
    if (entityDefaultAppliedRef.current) return;
    if (!(dbUser || user)) return;
    entityDefaultAppliedRef.current = true;
    if (!isUserRestrictedToEntity && !isDivisionView) {
      setEntityFilter((prev) => (prev === 'all' ? 'hq_all' : prev));
    }
  }, [dbUser, user, isUserRestrictedToEntity, isDivisionView]);
  // لجان مقر الشركة الدائمية المسموح بها لهذا النطاق
  const scopeHqKeys = useMemo(() => {
    const keys = new Set<string>();
    if (committeeScope === null || scopeIncludesHq(committeeScope)) {
      PERM_COMMITTEE_DEFINITIONS.forEach((d) => keys.add(d.key));
      return keys;
    }
    committeeScope.forEach((e) => {
      if (/البصر[ةه]/.test(e) && /فرع/.test(e)) keys.add('perm_shortage_basra');
      if (/توزيع\s*بغداد/.test(e)) keys.add('perm_baghdad');
    });
    return keys;
  }, [committeeScope]);

  // صلاحية إدخال وتعديل وحذف اللجان والقضايا الفرعية (للمؤقتة والدائمية)
  const hasEditOrAddPerm = (val: any) =>
    ['edit', 'add', 'manager', 'full', 'write', true].includes(val);

  const effectivePerms = {
    ...(user?.permissions && typeof user.permissions === 'object' ? user.permissions : {}),
    ...(dbUser?.permissions && typeof dbUser.permissions === 'object' ? dbUser.permissions : {}),
  };

  const isCommitteesUnitOrLogisticsMember = Boolean(
    dbUser?.department?.includes('اللوجستية') ||
    dbUser?.department?.includes('لوجست') ||
    dbUser?.workplace?.includes('اللوجستية') ||
    dbUser?.workplace?.includes('لوجست') ||
    dbUser?.unit?.includes('لجان') ||
    dbUser?.unit?.includes('اللجان') ||
    dbUser?.unit?.includes('لوجست') ||
    user?.department?.includes('اللوجستية') ||
    user?.workplace?.includes('اللوجستية') ||
    user?.unit?.includes('لجان') ||
    user?.unit?.includes('اللجان')
  );

  // ─── الصلاحيات تُحسم حصراً من مفتاح الصفحة (committees) المحدد في إدارة المستخدمين ───
  // 'view' = عرض فقط (لا إضافة/تعديل/حذف) — 'edit' = عرض وإضافة وتعديل — غير محدد = حسب الدور الإداري فقط
  const currentRoleNorm = String(dbUser?.role || user?.role || '').toLowerCase().trim();
  const isSystemSuperUser = isProgrammer || ['admin', 'department_manager', 'director'].includes(currentRoleNorm);
  const rawCommitteesPerm =
    effectivePerms.committees !== undefined && effectivePerms.committees !== null && effectivePerms.committees !== ''
      ? effectivePerms.committees
      : effectivePerms.u_investigative_committees;
  const hasExplicitCommitteesPerm =
    rawCommitteesPerm !== undefined && rawCommitteesPerm !== null && rawCommitteesPerm !== '' && rawCommitteesPerm !== 'none';
  const isDisabledOrViewerRole = currentRoleNorm === 'disabled' || currentRoleNorm === 'viewer';

  // فحص انتماء الموظف لشعبة اللوجستية أو وحدة اللجان (سواء من جهة العمل، القسم، الوحدة، أو الصلاحيات)
  const isLogisticsStaff = Boolean(
    isProgrammer ||
    isDivisionHead ||
    ['admin', 'director', 'department_manager', 'unit_manager'].includes(currentRoleNorm) ||
    isCommitteesUnitOrLogisticsMember ||
    hasEditOrAddPerm(effectivePerms.committees) ||
    hasEditOrAddPerm(effectivePerms.u_investigative_committees) ||
    hasEditOrAddPerm(effectivePerms.logistics_follow_up) ||
    hasEditOrAddPerm(effectivePerms.logistics)
  );

  // ─── 1. صلاحية الإشعار والتنبيه المسرحي الدوري (committees_alert) ───
  const rawAlertPerm = effectivePerms.committees_alert;
  const canNotifyComms = Boolean(
    isSystemSuperUser ||
    (rawAlertPerm !== undefined && rawAlertPerm !== null && rawAlertPerm !== "none" && rawAlertPerm !== false && rawAlertPerm !== "" &&
     ["notify", "alert", "view", "edit", "add", "manager", "full", "write", true].includes(rawAlertPerm))
  );

  // ─── 2. صلاحية الإضافة والتعديل والحذف الصارمة ───
  const isExplicitViewOnly = rawCommitteesPerm === "view" || (isExternalEntity && dbUser?.reportAccessLevel === "view");

  // صلاحية الحذف الكامل للجان والقضايا (المؤقتة والدائمية): متاحة لكل من يمتلك صلاحية حذف أو الإدارة العليا أو موظفي اللوجستية المخولين
  const hasDeleteLevel = Boolean(
    rawCommitteesPerm === 'delete' ||
    rawCommitteesPerm === 'manager' ||
    rawCommitteesPerm === 'full' ||
    effectivePerms.committees === 'delete' ||
    effectivePerms.u_investigative_committees === 'delete' ||
    effectivePerms.logistics_follow_up === 'delete' ||
    effectivePerms.logistics === 'delete' ||
    effectivePerms.archive === 'delete' ||
    (dbUser as any)?.permissions?.committees === 'delete' ||
    (dbUser as any)?.permissions?.u_investigative_committees === 'delete' ||
    (user as any)?.permissions?.committees === 'delete' ||
    (dbUser as any)?.reportAccessLevel === 'delete' ||
    (user as any)?.reportAccessLevel === 'delete'
  );

  const canDeleteComms = Boolean(
    !isDisabledOrViewerRole && !isExplicitViewOnly && (
      isSystemSuperUser ||
      (user as any)?.role === 'admin' ||
      (user as any)?.role === 'programmer' ||
      (dbUser as any)?.role === 'admin' ||
      (dbUser as any)?.role === 'programmer' ||
      hasDeleteLevel ||
      // موظفو شعبة اللوجستية ووحدة اللجان أو رؤساء الشعب عند عدم تقييدهم بعرض فقط
      ((isLogisticsStaff || isCommitteesUnitOrLogisticsMember || isDivisionHead) && rawCommitteesPerm !== 'view')
    )
  );

  const canEditComms = Boolean(
    canDeleteComms ||
    isSystemSuperUser ||
    (!isDisabledOrViewerRole && !isExplicitViewOnly && (
      hasExplicitCommitteesPerm
        ? (hasEditOrAddPerm(rawCommitteesPerm) || rawCommitteesPerm === 'delete')
        : (isLogisticsStaff || isCommitteesUnitOrLogisticsMember || isDivisionHead)
    ))
  );
  const canEditCommsRef = useRef(canEditComms);
  canEditCommsRef.current = canEditComms;
  const deletedHealDoneRef = useRef(false);

  // فحص آمن لصفة الحساب الخارجي واسم الجهة التابعة في موضع مهيأ
  const isExternalUserAccount = Boolean(
    !isSystemSuperUser && (
      (user as any)?.accountType === 'external' ||
      (user as any)?.externalType ||
      (user as any)?.assignedBranch ||
      (user as any)?.externalEntity ||
      Boolean((user as any)?.isExternalEntity || (user as any)?.accountType === 'external')
    )
  );
  const userExternalEntityName = ((user as any)?.externalEntity || (user as any)?.assignedBranch || (user as any)?.workplace || (user as any)?.department || '').trim();

  const canDeleteTemporaryCommittee = canDeleteComms;

  // اسم مدخل البيانات في النظام
  const currentDataEntrantName = useMemo(() => {
    return (
      dbUser?.name ||
      dbUser?.displayName ||
      user?.displayName ||
      user?.name ||
      user?.email ||
      'مدخل بيانات النظام'
    );
  }, [dbUser, user]);

  // إرسال إشعار فوري للشعبة الرقابية المشرفة وشعبة المتابعة اللوجستية والإدارة عند إضافة/تحديث موقف لجنة
  const notifyCommitteeAction = useCallback(async ({
    actionType,
    committeeId,
    committeeTitle,
    orderNumber,
    orderDate,
    entityName,
    subCaseSubject,
  }: {
    actionType: 'create' | 'update' | 'subcase_create' | 'subcase_update';
    committeeId?: string;
    committeeTitle: string;
    orderNumber?: string;
    orderDate?: string;
    entityName?: string;
    subCaseSubject?: string;
  }) => {
    try {
      const entrantName = currentDataEntrantName || user?.displayName || user?.email || 'الموظف المختص';
      const effectiveEntity = entityName || userExternalEntity || (dbUser?.workplace || user?.workplace || '');
      
      // استخراج الشعبة المشرفة على هذا الفرع أو الجهة (مثال: فرع واسط تشرف عليه شعبة المنطقة الجنوبية)
      const supInfo = getSupervisingDivision(effectiveEntity);

      const isSubCase = actionType.startsWith('subcase');
      const isNew = actionType.includes('create');

      const actionVerb = isSubCase
        ? (isNew ? 'إضافة قضية مشتقة جديدة' : 'تحديث بيانات قضية مشتقة')
        : (isNew ? 'إضافة موقف لجنة تحقيقية' : 'تحديث موقف وبيانات لجنة تحقيقية');

      const subjectLabel = subCaseSubject ? `(${subCaseSubject}) التابعة لـ (${committeeTitle})` : `(${committeeTitle})`;
      const orderLabel = orderNumber ? ` - الأمر: (${orderNumber})` : '';
      const entityLabel = effectiveEntity ? `لجهة (${effectiveEntity})` : '';

      const title = `موقف لجان تحقيقية ${isNew ? 'جديد' : 'محدث'}: ${effectiveEntity || 'جهة فرعية'}`;
      const message = `قام الموظف (${entrantName}) بـ (${actionVerb}) في موضوع ${subjectLabel} ${entityLabel}${orderLabel} ليتم متابعة أعمالهم وتدقيقها أصولياً.`;

      const broadcastPayload: any = {
        type: 'committee_update',
        actionType,
        title,
        message,
        entityName: effectiveEntity || '',
        userName: entrantName,
        userId: user?.uid || '',
        committeeId: committeeId || '',
        committeeTitle: committeeTitle || '',
        orderNumber: orderNumber || '',
        orderDate: orderDate || '',
        supervisingDivisionKey: supInfo.divisionKey,
        supervisingDivisionName: supInfo.divisionName,
        targetDepartments: [
          'شعبة المتابعة اللوجستية',
          supInfo.divisionName,
          'الإدارة العليا ومكتب المدير'
        ],
        targetUrl: '/departments/logistics?tab=committees',
        timestamp: serverTimestamp(),
        timestampMs: Date.now(),
        createdAt: new Date().toISOString(),
      };

      // 1. الحفظ في قاعدة بيانات admin_broadcasts لتوليد الإشعارات اللحظية
      try {
        await addDoc(collection(db, 'admin_broadcasts'), broadcastPayload);
      } catch (bcErr) {
        console.warn('Direct broadcast add warning:', bcErr);
      }

      // 2. ضمان الحفظ أيضاً عبر السيرفر لتجاوز أي قيود صلاحيات وللتزامن التام
      fetch('/api/committees/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          action: 'broadcast_notification', 
          notification: {
            ...broadcastPayload,
            timestamp: undefined, // let server set serverTimestamp
            timestampMs: Date.now(),
          }
        }),
      }).catch(() => {});

    } catch (err) {
      console.warn('Error sending committee action notification:', err);
    }
  }, [currentDataEntrantName, user, dbUser, userExternalEntity]);

  // دالة مطابقة جهة اللجنة مع الهيأة أو الفرع المخصص للمستخدم الخارجي بدقة ومنع التداخل
  const matchesUserEntity = useCallback((itemWorkplace?: string) => {
    if (!isUserRestrictedToEntity) return true;
    if (!itemWorkplace) return false;

    const rawItem = String(itemWorkplace || '').trim();
    if (!rawItem || rawItem === '-' || rawItem === 'غير محدد') return false;

    const entitiesToCheck = userExternalEntities.length > 0 ? userExternalEntities : (userExternalEntity ? [userExternalEntity] : []);
    if (entitiesToCheck.length === 0) return false;

    // استبعاد عبارات الاستثناء مثل "عدا فرع البصرة" حتى لا تطابق فرع البصرة
    if (rawItem.includes('عدا')) return false;

    const extractCoreEntityName = (val: string) =>
      normalizeEntityString(
        String(val || '')
          .replace(/^(مقر الشركة\s*\/?\s*|فرع\s+|هيأة\s+الشؤون\s+|هيئة\s+الشؤون\s+|الهيأة\s+|الهيئة\s+|هيأة\s+|هيئة\s+|قسم\s+|شعبة\s+)/g, '')
          .replace(/\s*(الأشرف|الاشرف|المقدسة|المقدسه|المركزي|الداخلي)\s*$/g, '')
          .trim()
      );

    const normItem = normalizeEntityString(rawItem);
    const coreItem = extractCoreEntityName(rawItem);
    const matchItem = getMatchedExternalEntity(rawItem);

    return entitiesToCheck.some((ent) => {
      const rawEnt = String(ent || '').trim();
      if (!rawEnt) return false;

      const normEnt = normalizeEntityString(rawEnt);
      if (!normEnt) return false;
      if (normItem === normEnt) return true;

      const matchEnt = getMatchedExternalEntity(rawEnt);
      if (matchItem.matched && matchEnt.matched && matchItem.entityName === matchEnt.entityName) return true;

      // إذا كانت الجهة هي "توزيع بغداد"، لا يجوز أن تطابق "مقر الشركة / بغداد" العام
      if (normEnt.includes('توزيع بغداد') && !normItem.includes('توزيع بغداد') && !normItem.includes('فرع بغداد') && !normItem.includes('مركزية بغداد')) {
        return false;
      }
      // إذا كانت وثيقة اللجنة مكتوبة بـ "مقر الشركة / بغداد" فقط، فلا تطابق إلا من كان نطاقه مقر الشركة العام صراحة
      if ((normItem === normalizeEntityString('مقر الشركة / بغداد') || normItem === normalizeEntityString('مقر الشركة')) &&
          normEnt !== normalizeEntityString('مقر الشركة / بغداد') && normEnt !== normalizeEntityString('مقر الشركة')) {
        return false;
      }

      const coreEnt = extractCoreEntityName(rawEnt);
      if (coreItem && coreEnt && coreItem.length >= 3 && coreEnt.length >= 3) {
        if (coreItem === coreEnt) return true;
        if (coreItem.includes(coreEnt) || coreEnt.includes(coreItem)) return true;
      }

      return false;
    });
  }, [isUserRestrictedToEntity, userExternalEntities, userExternalEntity]);

  // دالة مساعدة لاستخراج جهة رئيس اللجنة حصراً (بدون الأعضاء الآخرين وبدون الموضوع)
  const getCommitteeHeadEntity = useCallback((c: Partial<CommitteeItem> | null | undefined, cfg?: any): string => {
    if (!c && !cfg) return '';
    const membersSource =
      (cfg?.members && cfg.members !== '-' ? cfg.members : '') ||
      c?.headAndMembers ||
      (c as any)?._members ||
      (cfg?.headName && cfg.headName !== '-' ? cfg.headName : '') ||
      c?.headName ||
      '';
    const headLine = extractHeadMemberLine(membersSource);
    return detectEntityFromHeadLineOnly(headLine);
  }, []);


  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    if (type === 'error') message = enrichErrorMessage(message);
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // الاستماع لبيانات Firestore لحظياً ودون قيود استبعاد مع حفظ المعرف الفعلي ومنع التكرار
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'committees'),
      (snapshot) => {
        if (!snapshot.empty) {
          const dedupedById = new Map<string, CommitteeItem>();
          const staleDuplicateDocIds: string[] = [];

          snapshot.docs.forEach((d) => {
            const data = d.data() || {};
            if (data.isDeleted === true) return;
            const canonicalId = String(data.id || d.id).trim();
            const syncedFollowup = data.followupInquiries ?? data.ourActions ?? '';
            const syncedResponse = data.headResponse ?? data.responses ?? '';
            const mapped: CommitteeItem = {
              ...data,
              id: canonicalId,
              seedId: String(data.seedId || data.id || d.id).trim(),
              firestoreDocId: d.id,
              followupInquiries: syncedFollowup,
              ourActions: syncedFollowup,
              headResponse: syncedResponse,
              responses: syncedResponse,
            };

            const existing = dedupedById.get(canonicalId);
            if (!existing) {
              dedupedById.set(canonicalId, mapped);
            } else {
              const newTime = getDocTimestampMs(mapped);
              const oldTime = getDocTimestampMs(existing);
              const isNewWinner =
                newTime > oldTime ||
                (newTime === oldTime && d.id === canonicalId);
              if (isNewWinner) {
                if ((existing as any).firestoreDocId && (existing as any).firestoreDocId !== d.id) {
                  staleDuplicateDocIds.push((existing as any).firestoreDocId);
                }
                dedupedById.set(canonicalId, mapped);
              } else if (d.id !== (existing as any).firestoreDocId) {
                staleDuplicateDocIds.push(d.id);
              }
            }
          });

          if (staleDuplicateDocIds.length > 0) {
            staleDuplicateDocIds.forEach((dupId) => {
              deleteDoc(doc(db, 'committees', dupId)).catch(() => {});
            });
          }

          const items = Array.from(dedupedById.values());
          items.sort((a: any, b: any) => {
            const sa = typeof a.seq === 'number' ? a.seq : (parseInt(a.seq, 10) || 999999);
            const sb = typeof b.seq === 'number' ? b.seq : (parseInt(b.seq, 10) || 999999);
            return sa - sb;
          });
          setFirestoreCommittees(items);
          setUseFallbackSeed(false);
          try {
            localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(items));
          } catch {}
        } else {
          setFirestoreCommittees([]);
          setUseFallbackSeed(true);
        }
      },
      (err) => {
        console.warn('Firestore snapshot error for committees, using fallback seed:', err);
        setUseFallbackSeed(true);
      }
    );
    return () => unsub();
  }, []);

  // الاستماع لتعديلات وتكوينات اللجان الدائمية ورؤسائها وقائمة اللجان المحذوفة
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'permanent_committee_configs'),
      (snapshot) => {
        const configs: Record<string, any> = {};
        snapshot.docs.forEach((docSnap) => {
          configs[docSnap.id] = docSnap.data();
        });
        // استبدال فوري بنسخة Firestore الحية حتى تختفي أي لجنة دائمية تم حذفها فوراً عند جميع المستخدمين
        setPermanentConfigs(configs);
        try {
          localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(configs));
        } catch {}
      },
      (err) => {
        console.warn('Firestore snapshot error for permanent_committee_configs:', err);
      }
    );

    const unsubDeleted = onSnapshot(
      doc(db, 'system_settings', 'deleted_committees'),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() || {};
          const serverReset = String(data.resetAt || '');
          let localReset = '';
          try { localReset = localStorage.getItem(DELETED_RESET_STORAGE_KEY) || ''; } catch {}
          const resetChanged = serverReset !== localReset;

          const serverIds: string[] = Array.isArray(data.ids)
            ? data.ids.map((x: any) => String(x || '').trim()).filter(Boolean)
            : [];
          const serverPermKeys: string[] = Array.isArray(data.deletedPermanentKeys)
            ? data.deletedPermanentKeys.map((x: any) => String(x || '').trim()).filter(Boolean)
            : [];

          setDeletedCommitteeIds((prev) => {
            const merged = resetChanged ? serverIds : Array.from(new Set([...prev, ...serverIds]));
            try {
              localStorage.setItem(DELETED_COMMITTEES_STORAGE_KEY, JSON.stringify(merged));
              localStorage.setItem(DELETED_RESET_STORAGE_KEY, serverReset);
            } catch {}
            if (!resetChanged && canEditCommsRef.current && !deletedHealDoneRef.current) {
              const serverSet = new Set(serverIds);
              const missing = prev.filter((x) => x && !serverSet.has(x));
              deletedHealDoneRef.current = true;
              if (missing.length > 0) {
                setDoc(
                  doc(db, 'system_settings', 'deleted_committees'),
                  {
                    ids: arrayUnion(...missing.slice(0, 500)),
                    updatedAt: new Date().toISOString(),
                  },
                  { merge: true }
                ).catch(() => {});
              }
            }
            return merged;
          });

          setDeletedPermanentKeys((prev) => {
            const mergedPerm = resetChanged ? serverPermKeys : Array.from(new Set([...prev, ...serverPermKeys]));
            try {
              localStorage.setItem(DELETED_PERM_KEYS_STORAGE_KEY, JSON.stringify(mergedPerm));
            } catch {}
            return mergedPerm;
          });

          // تنظيف فوري للكاش المحلي عند كل المستخدمين فور وصول إشعار الحذف من الخادم
          if (serverIds.length > 0 || serverPermKeys.length > 0) {
            const delSet = new Set(serverIds);
            const delPermSet = new Set(serverPermKeys);
            setFirestoreCommittees((prev) => {
              const filtered = prev.filter((p) => {
                if (!p) return false;
                if (isCommitteeMarkedDeleted(p, delSet)) return false;
                const pk = String(p.permanentKey || resolveCanonicalPermanentKey(p) || '').trim();
                if (pk && delPermSet.has(pk)) return false;
                return true;
              });
              if (filtered.length !== prev.length) {
                try { localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(filtered)); } catch {}
              }
              return filtered;
            });
            if (serverPermKeys.length > 0) {
              setPermanentConfigs((prev) => {
                const next = { ...prev };
                let changed = false;
                serverPermKeys.forEach((pk) => {
                  if (pk in next) {
                    delete next[pk];
                    changed = true;
                  }
                });
                if (changed) {
                  try { localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(next)); } catch {}
                }
                return changed ? next : prev;
              });
              setSelectedPermanentKey((prevKey) => (delPermSet.has(prevKey) ? 'all' : prevKey));
            }
          }
        }
      },
      () => {}
    );

    // جلب احتياطي من السيرفر لضمان تحميل اللجان الدائمية وتعديلاتها حتى في حال قيود الصلاحيات
    fetch('/api/committees/save', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.success) {
          const srvDelIds: string[] = Array.isArray(data.deletedIds)
            ? data.deletedIds.map((x: any) => String(x || '').trim()).filter(Boolean)
            : [];
          const srvDelPerms: string[] = Array.isArray(data.deletedPermanentKeys)
            ? data.deletedPermanentKeys.map((x: any) => String(x || '').trim()).filter(Boolean)
            : [];
          const srvDelIdSet = new Set(srvDelIds);
          const srvDelPermSet = new Set(srvDelPerms);

          if (srvDelIds.length > 0) {
            setDeletedCommitteeIds((prev) => {
              const merged = Array.from(new Set([...prev, ...srvDelIds]));
              try {
                localStorage.setItem(DELETED_COMMITTEES_STORAGE_KEY, JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }
          if (srvDelPerms.length > 0) {
            setDeletedPermanentKeys((prev) => {
              const merged = Array.from(new Set([...prev, ...srvDelPerms]));
              try {
                localStorage.setItem(DELETED_PERM_KEYS_STORAGE_KEY, JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }
          if (Array.isArray(data.configs)) {
            const serverConfigs: Record<string, any> = {};
            data.configs.forEach((cfg: any) => {
              const cid = String(cfg?.id || cfg?.key || '').trim();
              if (cid && !srvDelPermSet.has(cid)) serverConfigs[cid] = cfg;
            });
            setPermanentConfigs((prev) => {
              const cleanedPrev: Record<string, any> = {};
              Object.entries(prev || {}).forEach(([k, v]) => {
                if (!srvDelPermSet.has(k)) cleanedPrev[k] = v;
              });
              const merged = { ...cleanedPrev, ...serverConfigs };
              try {
                localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }
          if (Array.isArray(data.committees) && data.committees.length > 0) {
            setFirestoreCommittees((prev) => {
              const prevMap = new Map<string, CommitteeItem>();
              (prev || []).forEach((p) => {
                if (!p || !p.id) return;
                if (isCommitteeMarkedDeleted(p, srvDelIdSet)) return;
                const pk = String(p.permanentKey || resolveCanonicalPermanentKey(p) || '').trim();
                if (pk && srvDelPermSet.has(pk)) return;
                prevMap.set(p.id, p);
              });
              data.committees.forEach((c: any) => {
                if (!c || c.isDeleted === true) return;
                const cid = String(c.id || c.firestoreDocId || '').trim();
                if (!cid || srvDelIdSet.has(cid)) return;
                const pk = String(c.permanentKey || resolveCanonicalPermanentKey(c) || '').trim();
                if (pk && srvDelPermSet.has(pk)) return;
                const syncedFollowup = c.followupInquiries ?? c.ourActions ?? '';
                const syncedResponse = c.headResponse ?? c.responses ?? '';
                const normalizedIncoming: CommitteeItem = {
                  ...c,
                  id: cid,
                  seedId: String(c.seedId || c.id || cid).trim(),
                  firestoreDocId: String(c.firestoreDocId || cid).trim(),
                  followupInquiries: syncedFollowup,
                  ourActions: syncedFollowup,
                  headResponse: syncedResponse,
                  responses: syncedResponse,
                };
                const existing = prevMap.get(cid);
                if (!existing || getDocTimestampMs(normalizedIncoming) >= getDocTimestampMs(existing)) {
                  prevMap.set(cid, { ...(existing || {}), ...normalizedIncoming });
                }
              });
              return Array.from(prevMap.values());
            });
            setUseFallbackSeed(false);
          }
        }
      })
      .catch((err) => console.warn('Fetch /api/committees/save fallback note:', err));

    return () => {
      unsub();
      unsubDeleted();
    };
  }, []);

  // معالجة تصحيحية ذاتية فورية: تنظيف أي سجل يحمل "تم رفع التوصيات" كجهة أو فرع وتصحيحه للهيأة/الفرع الحقيقي
  useEffect(() => {
    if (!firestoreCommittees || firestoreCommittees.length === 0) return;
    const badDocs = firestoreCommittees.filter(
      (c) => c.workplace === 'تم رفع التوصيات' || String(c.workplace || '').includes('رفع التوصيات')
    );
    if (badDocs.length > 0) {
      const batch = writeBatch(db);
      let count = 0;
      for (const d of badDocs) {
        const actualDocId = (d as any).firestoreDocId || d.id;
        if (actualDocId) {
          const members = (d as any)._members || (d.headAndMembers ? [d.headAndMembers] : []);
          const correctEntity = detectCommitteeEntity(members, d.subject);
          batch.update(doc(db, 'committees', actualDocId), {
            workplace: correctEntity,
            updatedAt: new Date().toISOString(),
          });
          count++;
          if (count >= 400) break;
        }
      }
      batch.commit().catch((err) => console.warn('Background workplace cleanup warning:', err));
    }
  }, [firestoreCommittees]);

  // فحص دقيق وصارم لتشخيص اللجان التحقيقية الدائمية وعزلها كلياً عن اللجان المؤقتة مع احترام اختيار المستخدم المباشر (دائمية / تحقيقية)
  const isPermanentCommitteeItem = useCallback((c: any): boolean => {
    if (!c) return false;
    const type = String(c.type || '').trim();

    // 1. إذا حدد المستخدم نوع اللجنة يدوياً في نافذة الإضافة أو التعديل، فاختياره هو الحاكم القطعي
    if (c._typeManuallySet === true) {
      if (type === 'دائمية' || type.includes('دائمي') || c.isPermanent === true) return true;
      return false;
    }

    // 2. إذا كان نوع اللجنة المختار "دائمية" صراحةً (أو "مركزية" غير مؤشرة كمؤقتة)
    if (type === 'دائمية' || type === 'تحقيقية دائمية' || type.includes('دائمي') || (type === 'مركزية' && c.isTemporary !== true)) {
      return true;
    }

    // 3. إذا كانت مؤشرة صراحة كلجنة مؤقتة وغير دائمية
    if (c.isTemporary === true && c.isPermanent !== true) return false;
    if (c.isPermanent === false && type && type !== 'permanent') return false;

    const sheetStr = String(c.sheetName || '').trim();
    // استبعاد شيت الأوامر الإدارية المؤقتة إلا إذا كانت اللجنة محددة كدائمية صراحة
    if ((sheetStr === 'ورقة1' || sheetStr.includes('الاوامر') || sheetStr.includes('الأوامر')) && c.isPermanent !== true) {
      return false;
    }

    if (c.isPermanent === true || c.category === 'permanent') return true;
    if (c.permanentKey) return true;

    if (sheetStr) {
      const isPermSheet = PERM_COMMITTEE_DEFINITIONS.some(
        (def) => def.sheetName.trim() === sheetStr || def.key === sheetStr
      );
      if (isPermSheet) return true;
    }

    const name = String(c.name || '').trim();
    if (name.includes('دائمية') || name.includes('الدائمية') || name.includes('دائميه') || name.includes('الدائميه')) {
      return true;
    }

    return false;
  }, []);

  // حالة نوع اللجنة المختار داخل نافذة الإضافة/التعديل لضمان توجيه (دائمية -> تبويب الدائمية) و(تحقيقية -> تبويب التحقيقية)
  const [formCommitteeType, setFormCommitteeType] = useState<string>('تحقيقية');
  useEffect(() => {
    if (!showCommitteeForm) return;
    if (editingItem) {
      if (isPermanentCommitteeItem(editingItem)) {
        setFormCommitteeType('دائمية');
      } else {
        setFormCommitteeType(editingItem.type && editingItem.type !== 'permanent' ? editingItem.type : 'تحقيقية');
      }
    } else {
      setFormCommitteeType(committeesViewMode === 'permanent' ? 'دائمية' : 'تحقيقية');
    }
  }, [showCommitteeForm, editingItem, committeesViewMode, isPermanentCommitteeItem]);

  // جلب البريد الوارد لشعبة المتابعة اللوجستية حصراً عند فتح نموذج الإضافة/التعديل من قِبل موظفي شعبة اللوجستية (لا يُحمّل أبداً لفروع وهيئات الخارج)
  useEffect(() => {
    if (!showCommitteeForm || isUserRestrictedToEntity) {
      setSelectedLogisticsMailId('');
      setLogisticsMailSearch('');
      return;
    }
    let cancelled = false;
    setLoadingLogisticsMails(true);
    (async () => {
      try {
        const [branchSnap, adminSnap] = await Promise.all([
          getDocs(query(collection(db, 'branch_mail'), orderBy('timestamp', 'desc'), limit(120))).catch(() => null),
          getDocs(query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(120))).catch(() => null),
        ]);
        if (cancelled) return;
        const list: any[] = [];
        const seen = new Set<string>();
        const isLogisticsMail = (m: any) => {
          const dept = String(m?.department || '').trim();
          const fwds = Array.isArray(m?.forwardedTo) ? m.forwardedTo.join(' ') : String(m?.forwardedTo || '');
          const targets = Array.isArray(m?.targetDepartments) ? m.targetDepartments.join(' ') : '';
          const all = `${dept} ${fwds} ${targets}`;
          return all.includes('اللوجستية') || all.includes('لوجست') || all.includes('اللجان');
        };
        const ingest = (snap: any, source: string) => {
          if (!snap) return;
          snap.docs.forEach((d: any) => {
            const m = { id: d.id, _source: source, ...d.data() };
            const isIncoming = !m.type || m.type === 'وارد' || m.mailType === 'وارد' || m.type === 'incoming';
            if (!isIncoming) return;
            if (!isLogisticsMail(m)) return;
            const key = `${m.number || d.id}_${m.date || ''}_${String(m.subject || '').slice(0, 30)}`;
            if (seen.has(key)) return;
            seen.add(key);
            list.push(m);
          });
        };
        ingest(branchSnap, 'branch_mail');
        ingest(adminSnap, 'admin_mail');
        setLogisticsIncomingMails(list.slice(0, 80));
      } catch (err) {
        console.warn('Logistics incoming mail fetch notice:', err);
      } finally {
        if (!cancelled) setLoadingLogisticsMails(false);
      }
    })();
    return () => { cancelled = true; };
  }, [showCommitteeForm, isUserRestrictedToEntity]);

  // معالجة تصحيحية ذاتية فورية لفك أي تداخل بين اللجان الدائمية وإعادة القضايا للجانها الدائمية الأصلية (خصوصاً ثالثة نزاهة وأولى نزاهة)
  useEffect(() => {
    if (!firestoreCommittees || firestoreCommittees.length === 0) return;

    let hasMisaligned = false;
    const misalignedList: CommitteeItem[] = [];

    const repaired = firestoreCommittees.map((c) => {
      if (!isPermanentCommitteeItem(c)) return c;
      // احترام اختيار المستخدم بالكامل: أي قضية لها مفتاح لجنة دائمية صريح أو مُضاف/منقول يدوياً لا يُغيَّر مكانها أبداً
      if (c.isManuallyTransferred === true || (c as any)._manuallyAssignedPermKey === true) return c;
      const existingPermKey = String(c.permanentKey || '').trim();
      if (
        existingPermKey &&
        (existingPermKey.startsWith('perm_') || existingPermKey.startsWith('custom_') || existingPermKey.startsWith('br_'))
      ) {
        return c;
      }
      const canonicalKey = resolveCanonicalPermanentKey(c);
      if (canonicalKey && c.permanentKey !== canonicalKey) {
        hasMisaligned = true;
        const canonicalSheet = getCanonicalPermanentSheet(canonicalKey) || c.sheetName;
        const canonicalTitle = permanentConfigs[canonicalKey]?.title || getCanonicalPermanentTitle(canonicalKey) || c.permanentTitle;
        const isCorruptedHead = Boolean(canonicalKey !== 'perm_nazaha_1' && (c.permanentKey === 'perm_nazaha_1' || c.permanentTitle === 'أولى نزاهة'));
        const restoredHead = isCorruptedHead ? (permanentConfigs[canonicalKey]?.headName || '') : c.headName;
        const restoredMembers = isCorruptedHead ? (permanentConfigs[canonicalKey]?.members || '') : c.headAndMembers;
        const restoredOrderNo = isCorruptedHead ? (permanentConfigs[canonicalKey]?.orderNo || '') : c.orderNumber;
        const restoredOrderDate = isCorruptedHead ? (permanentConfigs[canonicalKey]?.orderDate || '') : c.orderDate;
        const restoredWorkplace = isCorruptedHead ? (permanentConfigs[canonicalKey]?.entity || '') : c.workplace;

        const fixed: CommitteeItem = {
          ...c,
          permanentKey: canonicalKey,
          permanentTitle: canonicalTitle,
          sheetName: canonicalSheet,
          headName: restoredHead || c.headName,
          headAndMembers: restoredMembers || c.headAndMembers,
          orderNumber: restoredOrderNo || c.orderNumber,
          adminOrderNumber: restoredOrderNo || c.adminOrderNumber,
          orderDate: restoredOrderDate || c.orderDate,
          adminOrderDate: restoredOrderDate || c.adminOrderDate,
          workplace: restoredWorkplace || c.workplace,
        };
        misalignedList.push(fixed);
        return fixed;
      }
      return c;
    });

    if (hasMisaligned && misalignedList.length > 0) {
      setFirestoreCommittees(repaired);
      try {
        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(repaired));
      } catch {}

      const batch = writeBatch(db);
      let count = 0;
      for (const item of misalignedList) {
        const actualDocId = (item as any).firestoreDocId || item.id;
        if (actualDocId) {
          batch.update(doc(db, 'committees', actualDocId), {
            permanentKey: item.permanentKey,
            permanentTitle: item.permanentTitle,
            sheetName: item.sheetName,
            headName: item.headName,
            headAndMembers: item.headAndMembers,
            orderNumber: item.orderNumber,
            adminOrderNumber: item.adminOrderNumber,
            orderDate: item.orderDate,
            adminOrderDate: item.adminOrderDate,
            workplace: item.workplace,
            updatedAt: new Date().toISOString(),
          });
          count++;
          if (count >= 400) break;
        }
      }
      if (count > 0) {
        batch.commit().catch((err) => console.warn('Background permanent committee untangle warning:', err));
      }

      fetch('/api/committees/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'batch_update',
          cases: misalignedList,
        }),
      }).catch((err) => console.warn('Background auto-heal API warning:', err));
    }
  }, [firestoreCommittees, isPermanentCommitteeItem, permanentConfigs]);

  // توحيد رقم وتاريخ الأمر الإداري واسم رئيس اللجنة للجان المؤقتة
  // نفس رقم الأمر والتاريخ مع رؤساء لجان مختلفين لا يُعد تكراراً، بينما تطابق (رقم الأمر + التاريخ + اسم رئيس اللجنة) يُعد تكراراً وتُدمج معلوماته
  const normalizeTempOrderNoKey = useCallback((item: Partial<CommitteeItem>): string => {
    const rawNo = String(item.orderNumber || item.adminOrderNumber || '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/^أمر إداري\s*/, '')
      .replace(/^امر اداري\s*/, '')
      .replace(/^المرقم\s*/, '')
      .trim();
    if (!rawNo || rawNo === '-' || rawNo === 'بلا' || rawNo === 'لا يوجد') return '';
    return rawNo.replace(/\s+/g, ' ');
  }, []);

  const normalizeTempOrderDateKey = useCallback((rawDate: any): string => {
    const s = String(rawDate || '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .trim();
    if (!s || s === '-' || s === 'بلا' || s === 'لا يوجد') return '';
    const m = s.match(/^(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})$/);
    if (m) {
      const [, a, b, c] = m;
      if (a.length === 4) {
        return `${a}-${b.padStart(2, '0')}-${c.padStart(2, '0')}`;
      }
      if (c.length === 4) {
        return `${c}-${b.padStart(2, '0')}-${a.padStart(2, '0')}`;
      }
    }
    return s.replace(/\s+/g, ' ');
  }, []);

  const getNormalizedTempHeadKey = useCallback((item: Partial<CommitteeItem>): string => {
    const rawHeadName = String(item.headName || '').trim();
    const isUsableHeadName = Boolean(
      rawHeadName && rawHeadName !== '-' && rawHeadName !== 'بلا' && rawHeadName !== 'لا يوجد'
    );
    const source = isUsableHeadName
      ? rawHeadName
      : extractHeadMemberLine(item.headAndMembers || '');
    if (!source) return '';

    let cleaned = source
      .split(/[\n\r]+/)[0]
      .replace(/^\s*[\d٠-٩]+\s*[-–—.)]\s*/, '')
      .split(/[\/|(\[]/)[0]
      .replace(/(?:رئيس\s*(?:ال)?لجن[ةه]|ر\.?\s*اللجن[ةه]|رئيساً|رئيسا|رئيس\s*ومقرر|عضواً|عضوا|عضو|مقرراً|مقررا)/gi, ' ')
      .trim();

    // إزالة الألقاب والمسميات الوظيفية البادئة للاسم
    const titlePrefixRe =
      /^(?:السيد|السيدة|السيده|الأستاذ|الاستاذ|الدكتور|الدكتورة|الدكتوره|المهندس|المهندسة|المهندسه|المستشار|المشاور|الحقوقي|القانوني|رئيس\s+مهندسين|ر\.?\s*مهندسين|م\.?\s*أقدم|م\.?\s*اقدم|م\.|د\.|أ\.|ا\.)\s+/i;
    let prev = '';
    while (cleaned !== prev) {
      prev = cleaned;
      cleaned = cleaned.replace(titlePrefixRe, '').trim();
    }

    return cleaned
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[إأآا]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }, []);

  // دمج اللجان التحقيقية المؤقتة فقط عند تطابق (رقم الأمر الإداري + التاريخ + اسم رئيس اللجنة)
  // أما في حال اختلاف رئيس اللجنة ضمن نفس الأمر الإداري والتاريخ فتبقى كل لجنة مستقلة ولا تُعتبر تكراراً
  const mergeTemporaryItems = useCallback((items: CommitteeItem[]): CommitteeItem[] => {
    const grouped = new Map<string, CommitteeItem[]>();
    const orderKeys: string[] = [];

    items.forEach((item, idx) => {
      const cleanNo = normalizeTempOrderNoKey(item);
      const dtKey = normalizeTempOrderDateKey(item.orderDate || item.adminOrderDate || '');
      const headKey = getNormalizedTempHeadKey(item);
      const key =
        cleanNo && headKey
          ? `${cleanNo}___${dtKey}___${headKey}`
          : (item.id || `item_${item.seq || idx}_${Math.random()}`);
      if (!grouped.has(key)) {
        grouped.set(key, []);
        orderKeys.push(key);
      }
      grouped.get(key)!.push(item);
    });

    const result: CommitteeItem[] = [];

    orderKeys.forEach((key) => {
      const rawGroup = grouped.get(key)!;
      // إزالة أي تكرار لنفس المعرف مع الاحتفاظ بالنسخة الأحدث تعديلاً
      const uniqueMap = new Map<string, CommitteeItem>();
      rawGroup.forEach((g) => {
        const gid = String(g.id || (g as any).seedId || `${g.seq}_${g.subject}`).trim();
        const ex = uniqueMap.get(gid);
        if (!ex || getDocTimestampMs(g) >= getDocTimestampMs(ex)) {
          uniqueMap.set(gid, g);
        }
      });
      const group = Array.from(uniqueMap.values());

      if (group.length === 1) {
        result.push(group[0]);
      } else {
        // ترتيب المجموعة بحيث يكون السجل المعدل مؤخراً هو الأساس (primary)
        group.sort((a, b) => getDocTimestampMs(b) - getDocTimestampMs(a));
        const primary = group[0];
        const mergedGroupIds = Array.from(
          new Set(
            group
              .flatMap((g) => [g.id, (g as any).firestoreDocId, (g as any).seedId])
              .map((x) => String(x || '').trim())
              .filter(Boolean)
          )
        );

        let bestSubject = primary.subject || '';
        if (!bestSubject || ['لجنة تحقيقية', 'تشكيل لجنة تحقيقية', 'لجنة تحقيقة'].includes(bestSubject.trim())) {
          for (const it of group) {
            const s = (it.subject || '').trim();
            if (s && !['لجنة تحقيقية', 'تشكيل لجنة تحقيقية', 'لجنة تحقيقة'].includes(s)) {
              bestSubject = s;
              break;
            }
          }
        }

        const allMembersList: string[] = [];
        let headName = primary.headName && primary.headName !== '-' ? primary.headName : '';

        group.forEach((it) => {
          const text = it.headAndMembers || '';
          text.split('\n').forEach((rawLine) => {
            const line = rawLine.trim();
            if (line && !allMembersList.includes(line)) {
              allMembersList.push(line);
              if ((line.includes('رئيس') || line.includes('ر. اللجنة') || line.includes('ر.اللجنة')) && !headName) {
                headName = line.split('/')[0].trim();
              }
            }
          });
          if (!headName && it.headName && it.headName !== '-') {
            headName = it.headName;
          }
        });

        if (!headName && allMembersList.length > 0) {
          headName = allMembersList[0].split('/')[0].trim();
        }

        const combinedMembers = primary.updatedByName && primary.headAndMembers
          ? primary.headAndMembers
          : allMembersList.join('\n');

        const combinedActions: string[] = [];
        const combinedResponses: string[] = [];
        group.forEach((it) => {
          const act = it.followupInquiries || it.ourActions || '';
          const resp = it.headResponse || it.responses || '';
          if (act && !combinedActions.includes(act)) combinedActions.push(act);
          if (resp && !combinedResponses.includes(resp)) combinedResponses.push(resp);
        });

        const finalActions = primary.updatedByName && primary.followupInquiries !== undefined
          ? primary.followupInquiries
          : combinedActions.join('\n');
        const finalResponses = primary.updatedByName && primary.headResponse !== undefined
          ? primary.headResponse
          : combinedResponses.join('\n');

        const subCases: CommitteeSubCase[] = Array.isArray(primary.subCases) && primary.subCases.length > 0
          ? primary.subCases
          : group.map((it, idx) => {
              const s = (it.subject || '').trim();
              return {
                id: `sub_${idx + 1}`,
                subject: s || 'قضية تابعة للأمر الإداري',
                status: it.status || 'مستمرة',
                headAndMembers: it.headAndMembers || combinedMembers,
                followup: it.followupInquiries || it.ourActions || '',
                response: it.headResponse || it.responses || '',
                notes: it.notes || '',
              };
            });

        const pickBestText = (getter: (g: CommitteeItem) => string | undefined): string => {
          const pVal = String(getter(primary) || '').trim();
          if (pVal && pVal !== '-') return pVal;
          for (const g of group) {
            const v = String(getter(g) || '').trim();
            if (v && v !== '-') return v;
          }
          return pVal;
        };

        const mergedItem: CommitteeItem = {
          ...primary,
          subject: bestSubject,
          headName: headName || primary.headName || '-',
          headAndMembers: combinedMembers,
          followupInquiries: finalActions,
          ourActions: finalActions,
          headResponse: finalResponses,
          responses: finalResponses,
          legalRecommendations: pickBestText((g) => g.legalRecommendations),
          dgApproval: pickBestText((g) => g.dgApproval),
          orderIssued: pickBestText((g) => g.orderIssued),
          completionReportDate: pickBestText((g) => g.completionReportDate),
          delayReasons: pickBestText((g) => g.delayReasons),
          workplace: pickBestText((g) => g.workplace),
          subCases,
          subCasesCount: subCases.length,
          notes: primary.updatedByName ? (primary.notes || '') : group.map((g) => g.notes).filter(Boolean).join(' | '),
          isMergedOrder: true,
          _mergedGroupIds: mergedGroupIds,
        };

        result.push(mergedItem);
      }
    });

    return result;
  }, [normalizeTempOrderNoKey, normalizeTempOrderDateKey, getNormalizedTempHeadKey]);

  const allCommittees: CommitteeItem[] = useMemo(() => {
    const deletedSet = new Set<string>(deletedCommitteeIds.map((x) => String(x || '').trim()).filter(Boolean));
    const deletedPermSet = new Set<string>(deletedPermanentKeys.map((x) => String(x || '').trim()).filter(Boolean));
    const isInDeletedPerm = (c: Partial<CommitteeItem> | null | undefined): boolean => {
      if (!c || deletedPermSet.size === 0) return false;
      const pk = String(c.permanentKey || resolveCanonicalPermanentKey(c) || '').trim();
      return Boolean(pk && deletedPermSet.has(pk));
    };

    // تصفية سجلات Firestore من أي سجل محذوف أو تابع للجنة دائمية محذوفة
    const activeFirestoreCommittees = (firestoreCommittees || []).filter(
      (c) => c && !isCommitteeMarkedDeleted(c, deletedSet) && !isInDeletedPerm(c)
    );

    // 1. فهرسة سجلات Firestore بمعرفاتها الدقيقة فقط (دون فهرسة عامة بالتسلسل تمنع التداخل بين اللجان)
    const firestoreById = new Map<string, CommitteeItem>();
    const firestoreBySheetAndSeq = new Map<string, CommitteeItem>();
    const firestoreByPermKeyAndSeq = new Map<string, CommitteeItem>();

    const putIfNewer = (map: Map<string, CommitteeItem>, key: string, item: CommitteeItem) => {
      if (!key) return;
      const existing = map.get(key);
      if (!existing || getDocTimestampMs(item) >= getDocTimestampMs(existing)) {
        map.set(key, item);
      }
    };

    activeFirestoreCommittees.forEach((c) => {
      if (!c) return;
      if (c.id) putIfNewer(firestoreById, String(c.id).trim(), c);
      if ((c as any).seedId) putIfNewer(firestoreById, String((c as any).seedId).trim(), c);
      if ((c as any).firestoreDocId) putIfNewer(firestoreById, String((c as any).firestoreDocId).trim(), c);

      const sName = (c.sheetName || '').trim();
      if (sName && c.seq !== undefined) {
        putIfNewer(firestoreBySheetAndSeq, `${sName}__${c.seq}`, c);
      }
      if (c.permanentKey && c.seq !== undefined) {
        putIfNewer(firestoreByPermKeyAndSeq, `${c.permanentKey}__${c.seq}`, c);
      }
    });

    const usedFirestoreIds = new Set<string>();
    const markUsed = (c: CommitteeItem) => {
      if (c.id) usedFirestoreIds.add(String(c.id).trim());
      if ((c as any).seedId) usedFirestoreIds.add(String((c as any).seedId).trim());
      if ((c as any).firestoreDocId) usedFirestoreIds.add(String((c as any).firestoreDocId).trim());
    };

    const normalizeCommitteeFields = (base: CommitteeItem, override?: CommitteeItem): CommitteeItem => {
      const merged = override ? { ...base, ...override } : { ...base };

      // إذا قام المستخدم بتحديد نوع اللجنة يدوياً كـ (تحقيقية مؤقتة) عند التعديل، نحترم اختياره ولا نُعيد مفاتيح الدائمية
      const explicitlyTemporary = Boolean(
        override &&
        (override as any)._typeManuallySet === true &&
        override.isPermanent === false
      );

      // تحديد المفتاح المعياري الدائم الأصيل لمنع أي تداخل أو استيلاء بين اللجان
      const canonicalPermKey = explicitlyTemporary
        ? undefined
        : normalizePermanentKey(
            (override && (override as any)._manuallyAssignedPermKey) ||
            override?.permanentKey ||
            resolveCanonicalPermanentKey(override) ||
            resolveCanonicalPermanentKey(base) ||
            base.permanentKey,
            merged
          );
      const canonicalSheet = explicitlyTemporary
        ? 'الأوامر الإدارية (ورقة1)'
        : (
            (override && (override as any)._typeManuallySet === true && override.sheetName) ||
            (canonicalPermKey && getCanonicalPermanentSheet(canonicalPermKey)) ||
            override?.sheetName ||
            base.sheetName
          );
      const canonicalTitle = explicitlyTemporary
        ? undefined
        : (
            (canonicalPermKey && permanentConfigs[canonicalPermKey]?.title) ||
            (canonicalPermKey && getCanonicalPermanentTitle(canonicalPermKey)) ||
            override?.permanentTitle ||
            base.permanentTitle
          );

      const canonicalId = String(
        base.id || override?.id || (override as any)?.seedId || `comm_${canonicalPermKey || merged.permanentKey || 'temp'}_${merged.seq || '0'}`
      ).trim();

      const followupVal =
        override?.followupInquiries !== undefined && override.followupInquiries !== ''
          ? override.followupInquiries
          : override?.ourActions !== undefined && override.ourActions !== ''
          ? override.ourActions
          : override?.updatedByName && override?.followupInquiries !== undefined
          ? override.followupInquiries
          : (base.followupInquiries ?? (base as any).ourActions ?? '');

      const responseVal =
        override?.headResponse !== undefined && override.headResponse !== ''
          ? override.headResponse
          : override?.responses !== undefined && override.responses !== ''
          ? override.responses
          : override?.updatedByName && override?.headResponse !== undefined
          ? override.headResponse
          : (base.headResponse ?? (base as any).responses ?? '');

      // استعادة بيانات رئيس اللجنة الصحيح إذا كانت القضية قد تلوثت بخطأ المزامنة القديم
      const isCorruptedHead = Boolean(
        canonicalPermKey &&
        canonicalPermKey !== 'perm_nazaha_1' &&
        (override?.permanentKey === 'perm_nazaha_1' || override?.permanentTitle === 'أولى نزاهة')
      );

      const resolvedHeadName = isCorruptedHead
        ? (canonicalPermKey && permanentConfigs[canonicalPermKey]?.headName) || base.headName || ''
        : (override?.headName || base.headName || '');

      const resolvedMembers = isCorruptedHead
        ? (canonicalPermKey && permanentConfigs[canonicalPermKey]?.members) || base.headAndMembers || ''
        : (override?.headAndMembers || base.headAndMembers || '');

      const resolvedOrderNo = isCorruptedHead
        ? (canonicalPermKey && permanentConfigs[canonicalPermKey]?.orderNo) || base.orderNumber || ''
        : (override?.orderNumber || override?.adminOrderNumber || base.orderNumber || '');

      const resolvedOrderDate = isCorruptedHead
        ? (canonicalPermKey && permanentConfigs[canonicalPermKey]?.orderDate) || base.orderDate || ''
        : (override?.orderDate || override?.adminOrderDate || base.orderDate || '');

      const resolvedWorkplace = isCorruptedHead
        ? (canonicalPermKey && permanentConfigs[canonicalPermKey]?.entity) || base.workplace || ''
        : (override?.workplace || base.workplace || '');

      return {
        ...merged,
        id: canonicalId,
        seedId: String(base.id || (override as any)?.seedId || canonicalId).trim(),
        firestoreDocId: String((override as any)?.firestoreDocId || override?.id || canonicalId).trim(),
        sheetName: canonicalSheet,
        permanentKey: canonicalPermKey,
        permanentTitle: canonicalTitle,
        headName: resolvedHeadName,
        headAndMembers: resolvedMembers,
        orderNumber: resolvedOrderNo,
        adminOrderNumber: resolvedOrderNo,
        orderDate: resolvedOrderDate,
        adminOrderDate: resolvedOrderDate,
        adminOrderNumberAndDate: resolvedOrderNo && resolvedOrderDate ? `${resolvedOrderNo} في ${resolvedOrderDate}` : (resolvedOrderNo || resolvedOrderDate || ''),
        workplace: resolvedWorkplace,
        isPermanent: explicitlyTemporary
          ? false
          : (canonicalPermKey ? true : (override?.isPermanent !== undefined ? override.isPermanent : base.isPermanent)),
        isTemporary: explicitlyTemporary ? true : (canonicalPermKey ? false : merged.isTemporary),
        followupInquiries: followupVal,
        ourActions: followupVal,
        headResponse: responseVal,
        responses: responseVal,
        subCases: Array.isArray(override?.subCases) ? override!.subCases : (base.subCases || []),
      };
    };

    // 2. تحديث بذور اللجان المعتمدة (غير المحذوفة) بتعديلات المستخدم في Firestore فوراً وبلا تأخير
    const updatedSeed: CommitteeItem[] = [];
    seedCommittees.forEach((sc) => {
      if (isCommitteeMarkedDeleted(sc, deletedSet) || isInDeletedPerm(sc)) return;

      const sName = (sc.sheetName || '').trim();
      const scSeq = typeof sc.seq === 'number' ? sc.seq : parseInt(String(sc.seq), 10);
      const scCanonKey = resolveCanonicalPermanentKey(sc);

      const fsMatch =
        (sc.id && firestoreById.get(String(sc.id).trim())) ||
        (scCanonKey && !isNaN(scSeq) ? firestoreByPermKeyAndSeq.get(`${scCanonKey}__${scSeq}`) : undefined) ||
        (sc.permanentKey && !isNaN(scSeq) ? firestoreByPermKeyAndSeq.get(`${sc.permanentKey}__${scSeq}`) : undefined) ||
        (sName && !isNaN(scSeq) ? firestoreBySheetAndSeq.get(`${sName}__${scSeq}`) : undefined);

      if (fsMatch) {
        if (isCommitteeMarkedDeleted(fsMatch, deletedSet)) return;
        markUsed(fsMatch);
        updatedSeed.push(normalizeCommitteeFields(sc, fsMatch));
      } else {
        updatedSeed.push(normalizeCommitteeFields(sc));
      }
    });

    // 3. عزل اللجان الدائمية المعتمدة والأوامر التحقيقية المؤقتة
    const permItems: CommitteeItem[] = [];
    const tempItems: CommitteeItem[] = [];

    updatedSeed.forEach((item) => {
      if (isPermanentCommitteeItem(item)) {
        permItems.push(item);
      } else {
        tempItems.push(item);
      }
    });

    // إضافة أي قضايا دائمية أو أوامر إدارية جديدة أضافها المستخدم يدوياً في Firestore
    activeFirestoreCommittees.forEach((fc) => {
      if (!fc || !fc.id) return;
      if (
        usedFirestoreIds.has(String(fc.id).trim()) ||
        ((fc as any).seedId && usedFirestoreIds.has(String((fc as any).seedId).trim())) ||
        ((fc as any).firestoreDocId && usedFirestoreIds.has(String((fc as any).firestoreDocId).trim()))
      ) {
        return;
      }
      markUsed(fc);
      const normFc = normalizeCommitteeFields(fc, fc);

      if (isPermanentCommitteeItem(normFc)) {
        const pIdx = permItems.findIndex(
          (p) =>
            (p.id && p.id === normFc.id) ||
            ((p as any).seedId && normFc.id && (p as any).seedId === normFc.id) ||
            ((p as any).firestoreDocId && normFc.id && (p as any).firestoreDocId === normFc.id) ||
            (normFc.seedId && (p.id === normFc.seedId || (p as any).seedId === normFc.seedId)) ||
            (normFc.firestoreDocId && (p.id === normFc.firestoreDocId || (p as any).firestoreDocId === normFc.firestoreDocId))
        );
        if (pIdx !== -1) {
          if (getDocTimestampMs(normFc) >= getDocTimestampMs(permItems[pIdx])) {
            permItems[pIdx] = normalizeCommitteeFields(permItems[pIdx], normFc);
          }
        } else {
          // إضافة القضية الجديدة دائماً دون حجب أو استبدال
          permItems.push(normFc);
        }
      } else {
        const tIdx = tempItems.findIndex((t) => t.id && t.id === normFc.id);
        if (tIdx !== -1) {
          if (getDocTimestampMs(normFc) >= getDocTimestampMs(tempItems[tIdx])) {
            tempItems[tIdx] = normalizeCommitteeFields(tempItems[tIdx], normFc);
          }
        } else {
          tempItems.push(normFc);
        }
      }
    });

    // 4. تطبيق دمج الأوامر الإدارية المشتركة في رقم وتاريخ الأمر
    const mergedTemp = mergeTemporaryItems(tempItems);
    const mergedAll = [...mergedTemp, ...permItems];

    return mergedAll.map((c) => {
      const safeWp = getSafeWorkplace(c);
      if (c.workplace !== safeWp && (c.workplace === 'تم رفع التوصيات' || String(c.workplace || '').includes('رفع التوصيات') || !c.workplace)) {
        return { ...c, workplace: safeWp };
      }
      return c;
    });
  }, [firestoreCommittees, deletedCommitteeIds, deletedPermanentKeys, isPermanentCommitteeItem, mergeTemporaryItems]);

  // اللجنة المحددة لعرض مخطط ومسار تقدم العمل (قطار المراحل الستة)
  const currentWorkflowItem = useMemo(() => {
    if (!selectedWorkflowItem) return null;
    return allCommittees.find(c => (c.id && c.id === selectedWorkflowItem.id) || (c.seq && c.seq === selectedWorkflowItem.seq)) || selectedWorkflowItem;
  }, [selectedWorkflowItem, allCommittees]);

  const workflowData = useMemo(() => {
    if (!currentWorkflowItem) return null;
    return getCommitteeWorkflow(currentWorkflowItem);
  }, [currentWorkflowItem]);

  // البيانات المحصورة وفق الصلاحيات ونطاق الشعبة

  // قائمة الهيئات والأقسام التابعة لمقر الشركة في بغداد
  const HQ_CENTRAL_ENTITIES = [
    'مقر الشركة / بغداد',
    'مقر الشركة',
    'مقر الشركة / هيأة النزاهة',
    'قسم التنسيق والمتابعة المركزي',
    'قسم الرقابة والتدقيق الداخلي',
    'قسم الإعلام المركزي',
    'قسم الاعلام المركزي',
    'هيأة الشؤون القانونية',
    'الهيأة القانونية',
    'هيأة الشؤون المالية',
    'الهيأة المالية',
    'الهيأة الهندسية',
    'هيأة التجهيز',
    'هيأة التفتيش',
    'هيأة المواد',
    'هيأة النقل',
    'هيأة الدراسات والتخطيط والمتابعة',
    'هيأة الدراسات',
    'هيأة توزيع بغداد',
    'محطات حكومية',
    'محطات كهربائية',
    'شعبة تعقب المركبات GPRS',
  ];

  const REGIONAL_DIVISIONS_MAP: Record<string, string[]> = {
    'هيأة توزيع الفرات الأوسط': ['النجف', 'كربلاء', 'بابل', 'الديوانية', 'المثنى'],
    'هيأة توزيع الجنوب': ['البصرة', 'ميسان', 'ذي قار', 'واسط'],
    'هيأة توزيع الشمال والغربية': ['الأنبار', 'صلاح الدين', 'نينوى', 'كركوك', 'ديالى'],
  };

  const isHQEntityName = (entityName?: string): boolean => {
    if (!entityName) return true;
    const norm = normalizeEntityString(entityName);
    if (
      norm.includes('مقر الشركه') ||
      norm.includes('مقر الشرك') ||
      norm.includes('القانوني') ||
      norm.includes('المالي') ||
      norm.includes('الهندسي') ||
      norm.includes('التفتيش') ||
      norm.includes('التجهيز') ||
      norm.includes('المواد') ||
      norm.includes('النقل') ||
      norm.includes('الدراسات') ||
      norm.includes('توزيع بغداد') ||
      norm.includes('التنسيق') ||
      norm.includes('الرقابه') ||
      norm.includes('الاعلام') ||
      norm.includes('محطات حكومي') ||
      norm.includes('محطات كهربا') ||
      norm.includes('gprs') ||
      norm.includes('تعقب')
    ) {
      if (
        norm.includes('فرع') ||
        norm.includes('الفرات') ||
        norm.includes('الجنوب') ||
        norm.includes('الشمال') ||
        norm.includes('الغربي')
      ) {
        return false;
      }
      return true;
    }
    return false;
  };

  const CANONICAL_PERM_KEY_SET = new Set([
    'perm_hq_1', 'perm_hq_2', 'perm_hq_3',
    'perm_shortage_other', 'perm_shortage_basra', 'perm_shortage_gov', 'perm_shortage_elec',
    'perm_nazaha_1', 'perm_nazaha_2', 'perm_nazaha_3', 'perm_nazaha_4', 'perm_nazaha_5', 'perm_nazaha_6',
    'perm_transport', 'perm_gprs', 'perm_baghdad'
  ]);

  const isCanonicalHQPermanentCommittee = useCallback((c: any): boolean => {
    if (!c) return false;
    const canonicalKey = resolveCanonicalPermanentKey(c) || c.permanentKey;
    if (canonicalKey && CANONICAL_PERM_KEY_SET.has(canonicalKey)) return true;
    const sheetStr = String(c.sheetName || '').trim();
    if (PERM_COMMITTEE_DEFINITIONS.some(def => def.sheetName.trim() === sheetStr || def.key === sheetStr)) {
      return true;
    }
    const name = String(c.name || c.title || c.permanentTitle || '').trim();
    if (PERM_COMMITTEE_DEFINITIONS.some(def => def.pattern && def.pattern.test(name))) {
      return true;
    }
    return false;
  }, []);

  // جهة كل حساب مُدخِل (فرع/هيأة) من حسابات النظام: القضايا القديمة أو المرفوعة بملف لا تحمل «جهة المُدخِل»،
  // فكان فلتر الفرع يعتمد على مقر عمل اللجنة فقط ولا يُظهر ما أدخله الفرع نفسه (مثل لجنة مقرها فرع النجف أدخل قضاياها فرع كربلاء)
  const [entrantEntityMap, setEntrantEntityMap] = useState<Record<string, string>>(() => {
    try { return JSON.parse(sessionStorage.getItem('opdc_entrant_entities') || '{}') || {}; } catch { return {}; }
  });
  useEffect(() => {
    let alive = true;
    getDocs(collection(db, 'users_login'))
      .then((snap) => {
        const m: Record<string, string> = {};
        const names: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const u: any = { id: d.id, ...d.data() };
          const nm = String(u.name || u.displayName || '').trim();
          if (nm) [d.id, u.uid, u.email, u.username].forEach((k) => { if (k) names['n:' + String(k).trim()] = nm; });
          if (nm) names['u:' + nm] = '1';
          const sc = getCommitteeScope(u);
          if (!sc || sc.length === 0) return;
          const ent = sc.join('، ');
          [d.id, u.uid, u.email, u.username, u.name].forEach((k) => { if (k) m[String(k).trim()] = ent; });
        });
        if (!alive) return;
        Object.assign(m, names);
        setEntrantEntityMap(m);
        try { sessionStorage.setItem('opdc_entrant_entities', JSON.stringify(m)); } catch { /* */ }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // مدخل البيانات لأي لجنة أو قضية: الاسم الرباعي/الطويل المعتمد + جهته (فرع/هيأة) — لمنع تكرار الاسم القصير والطويل
  const looksLikeId = (v: string) => /^[A-Za-z0-9_-]{20,}$/.test(v) || v.includes('@');
  const isPlaceholderEntrant = (v: string) => {
    const s = String(v || '').trim();
    return !s || s === '-' || s === '—' || s === 'غير محدد' || s === 'مدخل بيانات النظام' || s === 'مستخدم النظام';
  };
  const normEntrantWords = (v: string) =>
    String(v || '')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[إأآا]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();

  // قائمة الأسماء الكاملة المعتمدة (من حسابات النظام + الأسماء الطويلة المرصودة في السجلات) لتوحيد الاسم القصير بالطويل تلقائياً
  const canonicalLongNames = useMemo(() => {
    const pool = new Set<string>([
      'حنان زهير جواد جعفر السوداني',
      'رعد مجيد كزار ناصر البهادلي',
    ]);
    Object.entries(entrantEntityMap).forEach(([k, v]) => {
      if (k.startsWith('n:') && v && !isPlaceholderEntrant(v) && !looksLikeId(v)) {
        pool.add(String(v).trim());
      }
    });
    allCommittees.forEach((c: any) => {
      [c?.dataEntryName, c?.createdByName, c?.updatedByName].forEach((nm) => {
        const clean = String(nm || '').trim();
        if (clean && !isPlaceholderEntrant(clean) && !looksLikeId(clean) && clean.split(/\s+/).length >= 4) {
          pool.add(clean);
        }
      });
    });
    return Array.from(pool).sort((a, b) => b.length - a.length);
  }, [entrantEntityMap, allCommittees]);

  const resolveLongEntrantName = useCallback((rawName: string, ids: string[] = []): string => {
    let candidate = isPlaceholderEntrant(rawName) ? '' : String(rawName || '').trim();

    // 1. محاولة استخراج الاسم الكامل من معرف الحساب في users_login إن كان الاسم فارغاً أو أقصر
    const mappedById = ids
      .map((k) => entrantEntityMap['n:' + k])
      .filter((n) => n && !isPlaceholderEntrant(n) && !looksLikeId(n))
      .sort((a, b) => b.length - a.length)[0] || '';

    if (!candidate && mappedById) {
      candidate = mappedById;
    } else if (candidate && mappedById) {
      const nc = normEntrantWords(candidate);
      const nm = normEntrantWords(mappedById);
      if (nm.length > nc.length && (nm.startsWith(nc + ' ') || nm === nc)) {
        candidate = mappedById;
      }
    }

    if (!candidate || looksLikeId(candidate)) return candidate;

    // 2. توحيد الاسم القصير (ثلاثي/ثنائي) بالاسم الطويل الكامل المعتمد لنفس الشخص (مثل حنان ورعد وغيرهم)
    const normCand = normEntrantWords(candidate);
    const words = normCand.split(' ').filter(Boolean);
    if (words.length >= 2) {
      const prefixMatches = canonicalLongNames.filter((full) => {
        const nf = normEntrantWords(full);
        return nf.length > normCand.length && nf.startsWith(normCand + ' ');
      });
      if (prefixMatches.length > 0) {
        // اختيار الاسم الأطول المطابق لبداية الاسم بدقة
        return prefixMatches[0];
      }
    }
    return candidate;
  }, [entrantEntityMap, canonicalLongNames]);

  const entrantInfoOf = useCallback((c: any): { name: string; entity: string } => {
    if (!c) return { name: '', entity: '' };
    const ids = [c.createdBy, c.userId, c.userEmail, (c as any).updatedBy]
      .map((x: any) => String(x || '').trim())
      .filter(Boolean);

    const rawCandidates = [
      String(c.dataEntryName || '').trim(),
      String(c.createdByName || '').trim(),
      !looksLikeId(String(c.createdBy || '').trim()) ? String(c.createdBy || '').trim() : '',
      String(c.updatedByName || '').trim(),
      !looksLikeId(String((c as any).updatedBy || '').trim()) ? String((c as any).updatedBy || '').trim() : '',
    ].filter((v) => !isPlaceholderEntrant(v));

    // اختيار أطول اسم حقيقي متوفر بين الحقول قبل المطابقة مع القائمة الطويلة
    const bestRaw = rawCandidates.sort((a, b) => b.length - a.length)[0] || '';
    const name = resolveLongEntrantName(bestRaw, ids);

    let entity = c.enteredByRestrictedEntity === true || c.createdByExternalEntity === true ? String(c.enteredByEntity || '').trim() : '';
    if (!entity) {
      entity = [...ids, name, bestRaw, String(c.createdByName || '').trim(), String(c.dataEntryName || '').trim()]
        .map((k) => (k ? entrantEntityMap[k] : ''))
        .find(Boolean) || '';
    }
    return { name, entity };
  }, [entrantEntityMap, resolveLongEntrantName]);
  const entrantLabelOf = useCallback((c: any): string => {
    const { name, entity } = entrantInfoOf(c);
    if (!name && !entity) return '';
    return entity ? `${name || 'حساب'} — ${entity}` : name;
  }, [entrantInfoOf]);

  // دالة فحص إتاحة السجل للمستخدم المقيد بجهة/فرع/هيأة بناءً على القاعدة الحاكمة:
  // 1) ما أدخله المستخدم نفسه أو موظفون تابعون لنفس مقر عمله/جهته → يظهر له دائماً
  // 2) تبعية رئيس اللجنة لمقر عمله (فرع أو هيأة) → يظهر له؛ وإذا كان رئيس اللجنة من مقر الشركة أو جهة أخرى وأدخلتها اللوجستية → يُحجب عنه نهائياً
  // 3) في حال عدم تحديد جهة في سطر رئيس اللجنة فقط → يُعتمد مقر العمل الصريح للجنة
  const isItemAccessibleToUser = useCallback((c: Partial<CommitteeItem> | null | undefined): boolean => {
    if (!isUserRestrictedToEntity) return true;
    if (!c) return false;

    const permK = resolveCanonicalPermanentKey(c) || (c as any).permanentKey;
    const cfg = permK ? permanentConfigs[permK] : undefined;

    // 1. ما أدخله المستخدم نفسه
    const enteredByCurrentUser = Boolean(
      (user?.uid && (c.createdBy === user.uid || c.userId === user.uid)) ||
      (user?.email && (c.createdBy === user.email || (c as any).userEmail === user.email)) ||
      (currentDataEntrantName && (c.createdByName === currentDataEntrantName || c.dataEntryName === currentDataEntrantName))
    );
    if (enteredByCurrentUser) return true;

    // 2. ما أدخله موظفون تابعون لنفس مقر العمل/الجهة (من الحقل الصريح أو من خريطة حسابات الموظفين)
    const explicitEntrantEnt =
      ((c as any).enteredByRestrictedEntity === true || (c as any).createdByExternalEntity === true) && (c as any).enteredByEntity
        ? String((c as any).enteredByEntity).trim()
        : '';
    if (explicitEntrantEnt && matchesUserEntity(explicitEntrantEnt)) {
      return true;
    }
    const mappedEntrantEnt = entrantInfoOf(c).entity;
    if (mappedEntrantEnt && matchesUserEntity(mappedEntrantEnt)) {
      return true;
    }

    // 3. تبعية رئيس اللجنة حصراً (الأولوية العليا: إذا كان رئيس اللجنة من مقر الشركة أو جهة أخرى وأدخلتها اللوجستية لا تظهر للفرع حتى لو ذُكر الفرع في الموضوع أو المفتاح)
    const headEntity = getCommitteeHeadEntity(c, cfg);
    if (headEntity) {
      return matchesUserEntity(headEntity);
    }

    // 4. فقط عند خلو سطر رئيس اللجنة من جهة صريحة: التحقق من مقر عمل اللجنة الصريح
    const explicitWp = String((cfg?.entity && cfg.entity !== '-' ? cfg.entity : '') || c.workplace || '').trim();
    if (explicitWp && explicitWp !== '-' && explicitWp !== 'غير محدد') {
      return matchesUserEntity(explicitWp);
    }

    // 5. احتياط أخير فقط إن لم يتوفر رئيس لجنة ولا مقر عمل صريح: مفتاح لجنة الفرع الدائمية
    const br = permK ? parseBranchPermKey(permK) : null;
    if (br) {
      return matchesUserEntity(br.entity);
    }

    return false;
  }, [isUserRestrictedToEntity, user?.uid, user?.email, currentDataEntrantName, matchesUserEntity, permanentConfigs, getCommitteeHeadEntity, entrantInfoOf]);

  // دوال مقارنة الفروع بدقة لمنع دمج أو تداخل لجان وقضايا فرع مع فرع آخر
  const branchCoreKeyword = useCallback((v: any): string => {
    const clean = String(v ?? '')
      .replace(/^(هيأة|هيئة|فرع|قسم|شعبة|مقر الشركة\s*\/?)\s+/, '')
      .replace(/\s*(الأشرف|الاشرف|المقدسة|المقدسه)\s*$/, '')
      .trim();
    return normalizeEntityString(clean);
  }, []);

  const sameRealBranch = useCallback((a: any, b: any): boolean => {
    if (!isRealBranchEntity(a) || !isRealBranchEntity(b)) return false;
    const ka = branchCoreKeyword(a);
    const kb = branchCoreKeyword(b);
    if (!ka || !kb) return false;
    return ka === kb || ka.includes(kb) || kb.includes(ka);
  }, [branchCoreKeyword]);

  const entityBucket = useCallback((entity: any): string => {
    const raw = String(entity ?? '').trim();
    if (isRealBranchEntity(raw)) return `branch:${branchCoreKeyword(raw)}`;
    if (!raw || raw === '-' || isHqEntity(raw) || isHQEntityName(raw)) return 'hq';
    return `other:${normalizeEntityString(raw)}`;
  }, [branchCoreKeyword]);

  const getEntrantBranchInfo = useCallback((c: Partial<CommitteeItem> | null | undefined, explicitBranchWp = '', headEntity = '') => {
    if (!c) return { enteredByEntRaw: '', enteredByEntNorm: '', entrantOwner: '', knownEntrant: false };
    const enteredByRestricted = Boolean((c as any).enteredByRestrictedEntity === true || (c as any).createdByExternalEntity === true);
    const lookupEnt = !(enteredByRestricted && (c as any).enteredByEntity)
      ? [(c as any).createdBy, (c as any).userId, (c as any).userEmail, (c as any).createdByName, (c as any).dataEntryName]
          .map((k: any) => (k ? entrantEntityMap[String(k).trim()] : ''))
          .find(Boolean) || ''
      : '';
    const enteredByEntRaw: string = enteredByRestricted && (c as any).enteredByEntity ? String((c as any).enteredByEntity) : lookupEnt;
    const enteredByEntNorm = enteredByEntRaw ? normalizeEntityString(enteredByEntRaw) : '';
    const entrantBranchParts = enteredByEntRaw
      .split(/[,،;\n]+|\s+و(?=\s*فرع)/)
      .map((x) => x.trim())
      .filter((x) => isRealBranchEntity(x));
    let entrantOwner = '';
    if (entrantBranchParts.length === 1) {
      entrantOwner = entrantBranchParts[0];
    } else if (entrantBranchParts.length > 1) {
      const pick = (v: string) => {
        const nv = normalizeEntityString(v);
        return nv
          ? entrantBranchParts.find((pp) => {
              const np = normalizeEntityString(pp.replace(/\s*(الأشرف|المقدسة|المقدسه)\s*$/, ''));
              return nv.includes(np) || np.includes(nv);
            })
          : undefined;
      };
      const subj = [c.subject, (c as any).caseSubject, (c as any).title, (c as any).description, (c as any).notes]
        .map((x: any) => String(x || ''))
        .join(' ');
      entrantOwner =
        (explicitBranchWp && pick(explicitBranchWp)) ||
        (headEntity && pick(headEntity)) ||
        entrantBranchParts.find((pp) => {
          const k = pp.replace(/^فرع\s+/, '').split(' ')[0];
          return k && subj.includes(k);
        }) ||
        entrantBranchParts[0];
    }
    const idKeysE = [(c as any).createdBy, (c as any).userId, (c as any).userEmail].map((x: any) => String(x || '').trim()).filter(Boolean);
    const namesE = [(c as any).createdByName, (c as any).dataEntryName].map((x: any) => String(x || '').trim()).filter(Boolean);
    const knownEntrant = idKeysE.some((k) => entrantEntityMap['n:' + k]) || namesE.some((n) => entrantEntityMap['u:' + n]) || enteredByRestricted;
    return { enteredByEntRaw, enteredByEntNorm, entrantOwner, knownEntrant };
  }, [entrantEntityMap]);

  // دالة فحص مطابقة جهة اللجنة مع الفلتر المختار بدقة بناءً على:
  // 1) مفتاح لجنة الفرع الدائمية (perm_br_<الفرع>)
  // 2) جهة المُدخِل إن كان حساب فرع توزيعي
  // 3) اللجان الدائمية المركزية الـ 16 لمقر الشركة (تبقى لمقر الشركة دائماً إذا أدخلها كادر المقر/اللوجستية)
  // 4) مقر العمل الصريح للجنة (مثل لجنة مخصصة لفرع النجف أدخلتها شعبة اللوجستية) ثم جهة رئيس اللجنة
  const matchesEntityFilter = useCallback((c: Partial<CommitteeItem> | null | undefined, filter: string): boolean => {
    if (!filter || filter === 'all') return true;
    if (!c) return false;

    const permKey = resolveCanonicalPermanentKey(c) || c.permanentKey;
    const cfg = permKey ? permanentConfigs[permKey] : undefined;
    const headEntity = getCommitteeHeadEntity(c, cfg);
    const fallbackWp = resolveCommitteeWorkplace(c);
    const wp = headEntity || fallbackWp;
    const normWp = normalizeEntityString(wp);
    const isPermItem = isPermanentCommitteeItem(c as any);
    const isCanonicalPerm = isCanonicalHQPermanentCommittee(c);
    const explicitWpRaw = String(((cfg as any)?.entity && (cfg as any).entity !== '-') ? (cfg as any).entity : ((c as any).workplace || '')).trim();
    const explicitBranchWp = explicitWpRaw && isRealBranchEntity(explicitWpRaw) && !/[,،;]/.test(explicitWpRaw) ? explicitWpRaw : '';
    const { enteredByEntNorm, entrantOwner, knownEntrant } = getEntrantBranchInfo(c, explicitBranchWp, headEntity);
    // اللجان الدائمية المركزية الـ 16 التي يدخلها كادر المقر/اللوجستية تتبع مقر الشركة حصراً ولا تتسرب لفلاتر الفروع؛
    // أما اللجان المخصصة لفروع (مثل لجنة دائمة مقرها فرع النجف) واللجان المؤقتة فتتبع فرعها الصريح حتى لو أدخلتها شعبة اللوجستية
    const hqCanonicalEntrant = !entrantOwner && knownEntrant && isCanonicalPerm;

    // 1. خيار: مقر الشركة (كافة الهيئات والأقسام في بغداد)
    if (filter === 'hq_all' || filter === 'مقر الشركة (كافة الهيئات في بغداد)') {
      if (entrantOwner) return false;
      if (headEntity) {
        if (isRealBranchEntity(headEntity)) return false;
        if (isHQEntityName(headEntity) || isHqEntity(headEntity)) return true;
      }
      if (parseBranchPermKey(String(permKey || ''))) return false;
      if (hqCanonicalEntrant || isCanonicalPerm) return true;
      if (explicitBranchWp) return false;
      if (isHQEntityName(wp)) return true;
      if (isPermItem && !headEntity) {
        if (!wp.startsWith('فرع ') && !wp.includes('فرع البصرة') && !wp.includes('فرع واسط') && !wp.includes('فرع النجف')) {
          return true;
        }
      }
      return false;
    }

    // 2. خيار: هيأة توزيعية إقليمية (مثل: هيأة توزيع الفرات الأوسط)
    const regionalBranches = REGIONAL_DIVISIONS_MAP[filter];
    if (regionalBranches) {
      const hitRegional = (v: string) => {
        const nv = normalizeEntityString(v);
        return Boolean(nv) && (nv.includes(normalizeEntityString(filter)) || regionalBranches.some((b) => {
          const n = normalizeEntityString(b);
          return nv.includes(n) || n.includes(nv);
        }));
      };
      // 1) أدخلها موظف فرع تابع للهيأة الإقليمية
      if (entrantOwner && hitRegional(entrantOwner)) return true;
      // 2) تبعية رئيس اللجنة: إذا كان رئيس اللجنة من مقر الشركة/هيأة مركزية أخرى فلا تتبع الهيأة الإقليمية
      if (headEntity) {
        if (!isRealBranchEntity(headEntity)) return false;
        return hitRegional(headEntity);
      }
      // قاعدة حاسمة مطلقة: اللجان الدائمية المركزية الـ 16 لمقر الشركة لا تتبع الهيئات الإقليمية
      if (isCanonicalPerm || hqCanonicalEntrant) return false;
      if (explicitWpRaw && explicitWpRaw !== '-' && explicitWpRaw !== 'غير محدد') {
        if (isRealBranchEntity(explicitWpRaw)) return hitRegional(explicitWpRaw);
        return false;
      }
      const brReg = parseBranchPermKey(String(permKey || ''));
      if (brReg) return hitRegional(brReg.entity);
      return Boolean(enteredByEntNorm && hitRegional(enteredByEntNorm));
    }

    // 3. فلترة لفروع المحافظات التوزيعية (خارج مقر الشركة)
    const cleanFilter = filter.trim();
    const isBranchFilter =
      cleanFilter.startsWith('فرع ') ||
      ['النجف', 'كربلاء', 'بابل', 'الديوانية', 'واسط', 'البصرة', 'ميسان', 'ذي قار', 'المثنى', 'الأنبار', 'نينوى', 'كركوك', 'صلاح الدين', 'ديالى'].some((b) => cleanFilter.includes(b));

    if (isBranchFilter) {
      const filterKeyword = cleanFilter
        .replace(/^(هيأة|فرع|قسم|شعبة|مقر الشركة\s*\/?)\s+/, '')
        .replace(/\s*(الأشرف|المقدسة|المقدسه)\s*$/, '')
        .trim();
      const normKeyword = normalizeEntityString(filterKeyword);
      const normFilter = normalizeEntityString(cleanFilter);

      const hitBranch = (v: string) => { const n = normalizeEntityString(v); return Boolean(n) && !n.includes('عدا') && (n === normFilter || n.includes(normKeyword)); };
      // 1) جهة المُدخِل: إذا أدخلها موظف تابع لنفس الفرع ← تظهر للفرع ولزملائه في نفس المقر دائماً
      if (entrantOwner && hitBranch(entrantOwner)) return true;
      if (enteredByEntNorm && hitBranch(enteredByEntNorm)) return true;
      // 2) تبعية رئيس اللجنة هي الحاسمة: إذا كان رئيس اللجنة من مقر الشركة (مثل هيأة التجهيز/المواد/القانونية) أو فرع آخر
      // وأدخلتها شعبة اللوجستية ← لا تظهر للفرع المعني نهائياً حتى لو ذُكر اسمه في الموضوع أو مفتاح اللجنة
      if (headEntity) return hitBranch(headEntity);
      // 3) اللجان الدائمية المركزية الـ 16 لمقر الشركة (التي لم يدخلها موظف فرع) لا تظهر بفلاتر الفروع
      if (isCanonicalPerm || hqCanonicalEntrant) return false;
      // 4) عند عدم ذكر جهة في سطر رئيس اللجنة: فحص مقر العمل الصريح للجنة
      if (explicitWpRaw && explicitWpRaw !== '-' && explicitWpRaw !== 'غير محدد') {
        if (isRealBranchEntity(explicitWpRaw)) return hitBranch(explicitWpRaw);
        // مقر العمل صراحةً من مقر الشركة أو هيأة مركزية غير هذا الفرع ← تُحجب عن الفرع
        return false;
      }
      // 5) احتياط أخير فقط إن لم يُحدد رئيس لجنة ولا مقر عمل صريح: مفتاح لجنة الفرع الدائمية
      const brKey0 = parseBranchPermKey(String(permKey || ''));
      if (brKey0) return hitBranch(brKey0.entity);

      if (!normWp.includes('عدا') && (normWp === normFilter || normWp === normKeyword)) {
        return true;
      }
      return false;
    }

    // 4. فلترة الهيئات والأقسام المركزية في مقر الشركة في بغداد
    const normFilter = normalizeEntityString(cleanFilter);
    const filterKeyword = cleanFilter.replace(/^(هيأة|فرع|قسم|شعبة|مقر الشركة\s*\/?)\s+/, '').trim();
    const normKeyword = normalizeEntityString(filterKeyword);

    if (enteredByEntNorm && (enteredByEntNorm === normFilter || (normKeyword.length >= 3 && enteredByEntNorm.includes(normKeyword)))) {
      return true;
    }

    // ربط ذكي للجان الدائمية التابعة للهيئات المركزية
    if (cleanFilter.includes('النزاهة') || cleanFilter.includes('النزاهه')) {
      if (permKey && permKey.startsWith('perm_nazaha_')) return true;
      if (isIntegrityCase(c)) return true;
    }
    if (cleanFilter.includes('النقل')) {
      if (permKey === 'perm_transport' || (c.sheetName || '').includes('نقل')) return true;
    }
    if (cleanFilter.includes('توزيع بغداد')) {
      if (permKey === 'perm_baghdad' || (c.sheetName || '').includes('مركزية بغداد')) return true;
    }
    if (cleanFilter.includes('GPRS') || cleanFilter.includes('تعقب')) {
      if (permKey === 'perm_gprs' || (c.sheetName || '').includes('GPRS')) return true;
    }
    if (cleanFilter.includes('محطات حكومي') || cleanFilter.includes('محطات حكومية') || cleanFilter.includes('كهربا')) {
      if (permKey === 'perm_shortage_gov' || permKey === 'perm_shortage_elec') return true;
    }
    if (cleanFilter === 'مقر الشركة / بغداد' || cleanFilter === 'مقر الشركة') {
      if (permKey === 'perm_hq_1' || permKey === 'perm_hq_2' || permKey === 'perm_hq_3') return true;
    }

    // مطابقة جهة رئيس اللجنة (أو مكان العمل الصريح إن خلت جهة الرئيس)
    if (normWp === normFilter || normWp === normKeyword) {
      return true;
    }
    if (normKeyword.length >= 3) {
      if (normWp.includes(normKeyword)) return true;
      if (headEntity && normalizeEntityString(headEntity).includes(normKeyword)) return true;
    }

    return false;
  }, [isPermanentCommitteeItem, isCanonicalHQPermanentCommittee, getCommitteeHeadEntity, permanentConfigs, getEntrantBranchInfo]);

  const scopedCommittees: CommitteeItem[] = useMemo(() => {
    // 1. إذا كان المستخدم مقيداً بجهة معينة (مثل موظف فرع خارجي)
    if (isUserRestrictedToEntity) {
      // حساب فرع/فروع توزيعية: يرى بالضبط ما يظهر بفلتر فرعه عند شعبة اللوجستية (نفس القاعدة لكلا الطرفين)
      // + ما أدخله هو بنفسه دائماً
      const branchOnly = userExternalEntities.length > 0 && userExternalEntities.every((e) => isRealBranchEntity(e));
      if (branchOnly) {
        return allCommittees.filter((c) => {
          const mine = Boolean(
            (user?.uid && (c.createdBy === user.uid || c.userId === user.uid)) ||
            (user?.email && (c.createdBy === user.email || (c as any).userEmail === user.email)) ||
            (currentDataEntrantName && (c.createdByName === currentDataEntrantName || c.dataEntryName === currentDataEntrantName))
          );
          if (userExternalEntities.some((e) => matchesEntityFilter(c, e))) return true;
          // وكل ما أدخله بنفسه يظهر له دائماً
          return mine;
        });
      }
      return allCommittees.filter((c) => isItemAccessibleToUser(c));
    }

    // 2. إذا كان المكون معروضاً داخل شعبة معينة ونمط الفلترة هو الشعبة
    if (isDivisionView && scopeFilterMode === 'division') {
      return allCommittees.filter((c) => isCommitteeInDivision(c, normDivisionScope));
    }

    return allCommittees;
  }, [allCommittees, isUserRestrictedToEntity, isItemAccessibleToUser, isDivisionView, scopeFilterMode, normDivisionScope, userExternalEntities, matchesEntityFilter, user?.uid, user?.email, currentDataEntrantName, permanentConfigs, matchesUserEntity]);

  // قائمة الهيئات والأفرع الفريدة
  const uniqueEntities = useMemo(() => {
    if (isUserRestrictedToEntity) {
      if (userExternalEntities.length > 0) return userExternalEntities;
      if (userExternalEntity) return [userExternalEntity];
    }
    const set = new Set<string>();
    // إضافة فروع الشعبة المعنية في الصدارة
    if (isDivisionView && divisionBranches.length > 0) {
      divisionBranches.forEach((b) => {
        set.add(b.startsWith('فرع') ? b : `فرع ${b}`);
      });
    }
    scopedCommittees.forEach((c) => {
      const wp = getSafeWorkplace(c);
      if (wp && wp !== '-') {
        set.add(wp);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [scopedCommittees, isUserRestrictedToEntity, userExternalEntities, userExternalEntity, isDivisionView, divisionBranches]);

  // فهرسة القضايا واللجان المرتبطة بالأوامر الإدارية
  const relatedCasesMap = useMemo(() => {
    const map: Record<string, CommitteeItem[]> = {};
    scopedCommittees.forEach((c) => {
      const ordNo = String(c.adminOrderNumber || '').trim();
      if (ordNo && ordNo !== '-') {
        if (!map[ordNo]) map[ordNo] = [];
        map[ordNo].push(c);
      }
    });
    return map;
  }, [scopedCommittees]);

  // اللجان المقيدة بنطاق الجهة المعنية المختارة لتحديث كامل الصفحة والمخططات والتبويبات
  const entityScopedCommittees = useMemo(() => {
    if (entityFilter === 'all') return scopedCommittees;
    return scopedCommittees.filter((c) => matchesEntityFilter(c, entityFilter));
  }, [scopedCommittees, entityFilter, matchesEntityFilter]);

  // قائمة الشيتات والتبويبات الفعلية ضمن الجهة المختارة وصلاحيات المستخدم (بلا أرقام وهمية)
  const uniqueSheets = useMemo(() => {
    const map = new Map<string, number>();
    entityScopedCommittees.forEach((c) => {
      const sh = (c.sheetName || '').trim() || 'الأوامر الإدارية (ورقة1)';
      map.set(sh, (map.get(sh) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([sheetName, count]) => ({ sheetName, count }))
      .sort((a, b) => b.count - a.count);
  }, [entityScopedCommittees]);

  // قائمة أنواع اللجان ضمن النطاق الفعلي
  const uniqueTypes = useMemo(() => {
    const set = new Set<string>();
    entityScopedCommittees.forEach((c) => {
      if (c.type && typeof c.type === 'string' && c.type.trim()) {
        set.add(c.type.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [entityScopedCommittees]);

  // اللجان التحقيقية المؤقتة (الأوامر الإدارية لكافة السنوات - مستبعداً اللجان الدائمية وتتفلتر فوراً حسب الجهة المعنية المختارة)
  const investigativeCommittees = useMemo(() => {
    const list = scopedCommittees.filter((c) => !isPermanentCommitteeItem(c));
    if (entityFilter === 'all') return list;
    return list.filter((c) => matchesEntityFilter(c, entityFilter));
  }, [scopedCommittees, isPermanentCommitteeItem, entityFilter, matchesEntityFilter]);

  // قائمة السنوات المتاحة المستخرجة ديناميكياً من الأوامر واللجان + السنوات الحالية والمستقبلية
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    const curYear = new Date().getFullYear();
    set.add(String(curYear));
    set.add(String(curYear - 1));
    set.add(String(curYear + 1));

    investigativeCommittees.forEach((c) => {
      const { year } = extractCommitteeYearAndMonth(c);
      if (year && /^\d{4}$/.test(year)) {
        set.add(year);
      }
    });

    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [investigativeCommittees]);

  // إحصائيات الأوامر الإدارية حسب كل سنة
  const yearCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    investigativeCommittees.forEach((c) => {
      const { year } = extractCommitteeYearAndMonth(c);
      if (year) {
        counts[year] = (counts[year] || 0) + 1;
      }
    });
    return counts;
  }, [investigativeCommittees]);

  // الأوامر المندرجة تحت السنة المختارة
  const investigativeInSelectedYear = useMemo(() => {
    if (selectedYear === 'all') return investigativeCommittees;
    return investigativeCommittees.filter((c) => {
      const { year } = extractCommitteeYearAndMonth(c);
      return year === selectedYear;
    });
  }, [investigativeCommittees, selectedYear]);

  // إحصائيات الأوامر الإدارية حسب كل شهر للسنة المحددة
  const monthSectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    MONTH_SECTIONS_LIST.forEach((m) => { counts[m] = 0; });
    investigativeInSelectedYear.forEach((c) => {
      const { monthName } = extractCommitteeYearAndMonth(c);
      if (monthName && counts[monthName] !== undefined) {
        counts[monthName] += 1;
      }
    });
    return counts;
  }, [investigativeInSelectedYear]);

  // الأشهر التي تحتوي على أوامر فعلية فقط (لاستبعاد أزرار الصفر من الواجهة تلبية لطلب المستخدم)
  const activeMonthsWithOrders = useMemo(() => {
    return MONTH_SECTIONS_LIST.filter((m) => (monthSectionCounts[m] || 0) > 0);
  }, [monthSectionCounts]);

  // تجميع اللجان التحقيقية الدائمية وقضاياها في تبويبات مستقلة متكاملة
  // قاعدة جوهرية: اللجان الـ (16) الدائمية في بغداد ومقر الشركة مختصة بشعبة المتابعة اللوجستية حصراً
  // أما الشعب الأخرى (الجنوبية، الغربية، الفرات، المركزية) والفروع والجهات الخارجية فتظهر لها فقط اللجان الدائمية الخاصة بفروعها والمرتبطة بها
  const permanentCommitteesList = useMemo(() => {
    const map = new Map<string, {
      key: string;
      priority: number;
      title: string;
      orderNo: string;
      orderDate: string;
      headName: string;
      members: string;
      entity: string;
      cases: CommitteeItem[];
      doneCount: number;
      inProgressCount: number;
      delayedCount: number;
    }>();

    const deletedPermSet = new Set<string>(deletedPermanentKeys.map((x) => String(x || '').trim()).filter(Boolean));

    // 1. تهيئة اللجان الـ 16 الدائمية المعتمدة رسمياً في بغداد ومقر الشركة
    // حصرياً لشعبة المتابعة اللوجستية (أو عند تصفح السجل المركزي غير المقيد؛ أما الجهات الخارجية فتُبنى تبويباتها من اللجان التابعة لرئيس لجنتهم أو التي أدخلوها فقط)
    const shouldSeedBaghdadPerms = !isUserRestrictedToEntity && (!isDivisionView || normDivisionScope === 'logistics');

    if (shouldSeedBaghdadPerms) {
      PERM_COMMITTEE_DEFINITIONS.forEach((def) => {
        if (deletedPermSet.has(def.key)) return;
        const cfg = permanentConfigs[def.key];
        map.set(def.key, {
          key: def.key,
          priority: def.priority,
          title: cfg?.title || def.title,
          orderNo: cfg?.orderNo || '-',
          orderDate: cfg?.orderDate || '-',
          headName: cfg?.headName || '-',
          members: cfg?.members || '-',
          entity: cfg?.entity || 'مقر الشركة / بغداد',
          cases: [],
          doneCount: 0,
          inProgressCount: 0,
          delayedCount: 0,
        });
      });
    }

    // 1-ب. تهيئة اللجان الدائمية المخصصة المخزنة في الإعدادات والتي تطابق نطاق العرض
    // عنوان موحّد للمقارنة (لمنع ظهور نفس اللجنة مرتين ضمن نفس الجهة فقط — ولا يُدمج فرعان مختلفان أبداً)
    const titleKey = (t: any) => String(t || '')
      .replace(/\(مقر الشركة\)/g, '')
      .replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ').trim();
    const hasTitleInBucket = (t: any, ent: any) => {
      const tk = titleKey(t);
      const bk = entityBucket(ent);
      return Array.from(map.values()).some((e) => titleKey(e.title) === tk && entityBucket(e.entity) === bk);
    };

    Object.entries(permanentConfigs).forEach(([k, cfg]) => {
      if (!cfg || !cfg.title) return;
      if (deletedPermSet.has(k)) return;
      if (map.has(k)) return;
      // إعدادات محفوظة لمفتاح «لجنة فرع» أُنشئ خطأً لجهة ليست فرعاً حقيقياً أو لرئيس لجنة من مقر الشركة: لا تُعرض كلجنة فرع
      const brCfg = parseBranchPermKey(k);
      if (brCfg && !isRealBranchEntity(brCfg.entity)) return;
      const cfgHeadLine0 = extractHeadMemberLine(cfg.members || cfg.headName || '');
      const cfgHeadEnt0 = detectEntityFromHeadLineOnly(cfgHeadLine0);
      const cfgUpdaterEnt = cfg.updatedBy ? (entrantEntityMap[String(cfg.updatedBy).trim()] || '') : '';
      const cfgIsHqChairedByLogistics = Boolean(
        brCfg &&
        !cfgUpdaterEnt &&
        ((cfgHeadEnt0 && !isRealBranchEntity(cfgHeadEnt0)) ||
          (!cfgHeadEnt0 && cfg.entity && cfg.entity !== '-' && !isRealBranchEntity(cfg.entity)))
      );
      if (cfgIsHqChairedByLogistics) return;
      const ent = cfgHeadEnt0 || (cfg.entity && cfg.entity !== '-' ? cfg.entity : '') || (brCfg?.entity && isRealBranchEntity(brCfg.entity) ? brCfg.entity : '') || '';
      if (hasTitleInBucket(cfg.title, ent)) return;

      let isAllowed = false;
      if (isUserRestrictedToEntity) {
        const createdByCurrent = Boolean(
          (currentDataEntrantName && cfg.updatedBy === currentDataEntrantName) ||
          (user?.email && cfg.updatedBy === user.email)
        );
        const createdBySameWorkplace = Boolean(cfgUpdaterEnt && matchesUserEntity(cfgUpdaterEnt));
        if (createdByCurrent || createdBySameWorkplace) {
          isAllowed = true;
        } else if (cfgHeadEnt0) {
          isAllowed = matchesUserEntity(cfgHeadEnt0);
        } else if (ent && !isHqEntity(ent)) {
          isAllowed = matchesUserEntity(ent);
        }
      } else if (isDivisionView && normDivisionScope !== 'logistics') {
        if (cfgHeadEnt0 && !isRealBranchEntity(cfgHeadEnt0)) {
          isAllowed = false;
        } else {
          isAllowed = divisionBranches.some(b => ent.includes(b) || cfg.title.includes(b)) ||
                      isCommitteeInDivision({ workplace: ent, name: cfg.title, headAndMembers: cfg.members, headName: cfg.headName }, normDivisionScope);
        }
      } else {
        isAllowed = true;
      }

      if (isAllowed) {
        map.set(k, {
          key: k,
          priority: 95,
          title: cfg.title,
          orderNo: cfg.orderNo || '-',
          orderDate: cfg.orderDate || '-',
          headName: cfg.headName || '-',
          members: cfg.members || '-',
          entity: ent || (isUserRestrictedToEntity ? userExternalEntity : (divisionBranches[0] || 'الفرع')),
          cases: [],
          doneCount: 0,
          inProgressCount: 0,
          delayedCount: 0,
        });
      }
    });

    // 2. ربط القضايا الخاصة بكل لجنة دائمية ضمن النطاق المعتمد (فروع الشعبة أو الفرع الخارجي)
    scopedCommittees.forEach((c) => {
      if (!isPermanentCommitteeItem(c)) return;

      let matchedKey = resolveCanonicalPermanentKey(c) || normalizePermanentKey(c.permanentKey, c);
      const { entrantOwner } = getEntrantBranchInfo(c);
      const caseHeadEnt = getCommitteeHeadEntity(c, matchedKey ? permanentConfigs[matchedKey] : undefined);
      const isHqChairedLogisticsCase = !entrantOwner && Boolean(
        (caseHeadEnt && !isRealBranchEntity(caseHeadEnt)) ||
        (!caseHeadEnt && c.workplace && c.workplace !== '-' && !isRealBranchEntity(c.workplace) && isHQEntityName(c.workplace))
      );
      // إذا أُدخلت قضية من شعبة اللوجستية وكان رئيس لجنتها من مقر الشركة، نعيد أي مفتاح فرعي قديم (perm_br_...) إلى اللجنة المركزية الأصلية
      if (matchedKey && isHqChairedLogisticsCase) {
        const brOld = parseBranchPermKey(matchedKey);
        if (brOld) matchedKey = brOld.baseKey;
      }
      const caseBranch = entrantOwner || (isHqChairedLogisticsCase ? '' : (caseBranchOwner(c) || ''));
      // قضية أدخلها موظف فرع لا تُطابق بالاسم على لجان مقر الشركة
      const caseIsBranch = Boolean(caseBranch);
      if (!matchedKey && !caseIsBranch) {
        const sheetStr = (c.sheetName || '').trim();
        const defBySheet = PERM_COMMITTEE_DEFINITIONS.find((d) => d.sheetName.trim() === sheetStr || d.key === sheetStr);
        if (defBySheet) {
          matchedKey = defBySheet.key;
        } else {
          const name = String(c.name || c.permanentTitle || '').trim();
          if (name.includes('دائمية') || name.includes('الدائمية') || c.type === 'دائمية') {
            const defByPat = PERM_COMMITTEE_DEFINITIONS.find((d) => d.pattern && d.pattern.test(name));
            if (defByPat) matchedKey = defByPat.key;
          }
        }
      }

      // إذا كانت القضية محوّلة تلقائياً إلى perm_baghdad أو perm_hq_1/2/3 (أو بدون مفتاح) بينما هي مدخلة من جهة خارجية/توزيع بغداد
      // وتوجد لجان دائمية مخصصة لنفس الجهة (مثل: اللجنة الدائمية/المركزية الأولى/الثانية/الثالثة/الرابعة لهيأة توزيع بغداد)،
      // نربط القضية بلجنتها المخصصة المطابقة حسب (اسم اللجنة/الشيت ← ثم الترتيب ← ثم رئيس اللجنة ← ثم رقم أمر التشكيل)
      const isExternalEnteredCase = Boolean(
        isUserRestrictedToEntity ||
        (c as any).enteredByRestrictedEntity === true ||
        (c as any).createdByExternalEntity === true ||
        Boolean(entrantInfoOf(c).entity) ||
        /توزيع\s*بغداد/.test(String(c.workplace || (c as any).ownerEntity || ''))
      );
      const isSwallowedCanonical =
        !matchedKey ||
        matchedKey === 'perm_baghdad' ||
        (isExternalEnteredCase && (matchedKey === 'perm_hq_1' || matchedKey === 'perm_hq_2' || matchedKey === 'perm_hq_3'));
      if (
        isSwallowedCanonical &&
        !(c.isManuallyTransferred === true || c._manuallyAssignedPermKey)
      ) {
        const customPerms = Array.from(map.values()).filter(
          (e) => !CANONICAL_PERM_KEY_SET.has(e.key)
        );
        if (customPerms.length > 0) {
          const caseTextSources = [c.sheetName, c.permanentTitle, c.name]
            .map((v) => titleKey(v))
            .filter(Boolean);
          const extractOrdinal = (s: string): number => {
            if (/(?:الاول[ىي]|اول[ىي]|\b1\b)/.test(s)) return 1;
            if (/(?:الثاني[ةه]|ثاني[ةه]|\b2\b)/.test(s)) return 2;
            if (/(?:الثالث[ةه]|ثالث[ةه]|\b3\b)/.test(s)) return 3;
            if (/(?:الرابع[ةه]|رابع[ةه]|\b4\b)/.test(s)) return 4;
            if (/(?:الخامس[ةه]|خامس[ةه]|\b5\b)/.test(s)) return 5;
            if (/(?:السادس[ةه]|سادس[ةه]|\b6\b)/.test(s)) return 6;
            return 0;
          };
          const cleanNameCmp = (v: any) =>
            titleKey(String(v || '').split('/')[0]).replace(/^(?:السيد|السيده|الست|د\.?|م\.?)\s+/, '').trim();
          const digitsOnly = (v: any) => String(v || '').replace(/\D+/g, '');

          const caseWpNorm = normalizeEntityString(getSafeWorkplace(c) || (c as any).enteredByEntity || '');
          const sameEntityPerms = customPerms.filter((e) => {
            const eNorm = normalizeEntityString(e.entity || '');
            if (!caseWpNorm || !eNorm) return true;
            return eNorm === caseWpNorm || eNorm.includes(caseWpNorm) || caseWpNorm.includes(eNorm);
          });
          const pool = sameEntityPerms.length > 0 ? sameEntityPerms : customPerms;

          // 1) مطابقة العنوان أو اسم الشيت أو الترتيب العددي (الأولى/الثانية/الثالثة/الرابعة)
          let smartMatch = pool.find((e) => {
            const et = titleKey(e.title);
            if (!et) return false;
            return caseTextSources.some((ct) => ct === et || ct.includes(et) || et.includes(ct));
          });
          if (!smartMatch) {
            let caseOrd = caseTextSources.map(extractOrdinal).find((n) => n > 0) || 0;
            if (!caseOrd && matchedKey === 'perm_hq_1') caseOrd = 1;
            else if (!caseOrd && matchedKey === 'perm_hq_2') caseOrd = 2;
            else if (!caseOrd && matchedKey === 'perm_hq_3') caseOrd = 3;
            if (caseOrd > 0) {
              const ordMatches = pool.filter((e) => extractOrdinal(titleKey(e.title)) === caseOrd);
              if (ordMatches.length === 1) smartMatch = ordMatches[0];
            }
          }
          // 2) مطابقة رئيس اللجنة (عند تطابقه الفريد مع إحدى اللجان المخصصة)
          if (!smartMatch) {
            const cHead = cleanNameCmp(c.headName || c.headAndMembers);
            if (cHead && cHead.length >= 4) {
              const headMatches = pool.filter((e) => {
                const eh = cleanNameCmp(e.headName || e.members);
                return eh && eh.length >= 4 && (eh === cHead || eh.includes(cHead) || cHead.includes(eh));
              });
              if (headMatches.length === 1) smartMatch = headMatches[0];
            }
          }
          // 3) مطابقة رقم أمر تشكيل اللجنة الدائمية (عند تطابقه الفريد)
          if (!smartMatch) {
            const cOrdNo = digitsOnly(c.adminOrderNumber || c.orderNumber);
            if (cOrdNo && cOrdNo.length >= 2) {
              const ordNoMatches = pool.filter((e) => {
                const eo = digitsOnly(e.orderNo);
                return eo && eo.length >= 2 && eo === cOrdNo;
              });
              if (ordNoMatches.length === 1) smartMatch = ordNoMatches[0];
            }
          }

          if (smartMatch) {
            matchedKey = smartMatch.key;
          }
        }
      }

      // إذا كانت اللجنة لا تملك مفتاحاً، ننشئ لها مفتاحاً مستقراً بناءً على اسمها (ضمن نفس جهة/فرع القضية فقط)
      if (!matchedKey) {
        const wanted = titleKey(c.permanentTitle || c.name);
        const caseBucket = entityBucket(caseBranch || getSafeWorkplace(c));
        const existingByTitle = wanted
          ? Array.from(map.values()).find((e) => titleKey(e.title) === wanted && entityBucket(e.entity) === caseBucket)
          : undefined;
        const slugBase = `perm_${(c.name || c.permanentTitle || 'committee').replace(/[\s/\\.]+/g, '_')}`;
        matchedKey = existingByTitle?.key || (caseBranch ? makeBranchPermKey(caseBranch, slugBase) : slugBase);
      }

      // حماية حاسمة ضد تداخل القضايا بين الفروع:
      // إذا كانت القضية تابعة لفرع معين (مثلاً: أدخلها موظف فرع كربلاء)، وكان مفتاح اللجنة يشير إلى لجنة
      // مقر عملها فرع آخر مختلف (مثلاً: فرع النجف الأشرف) أو لجنة مركزية لمقر الشركة، نُعزل القضية في تبويب مستقل لفرعها
      // ولا نسمح بدمجها داخل لجنة الفرع الآخر ولا استعارة رئيس لجنته أو مقر عمله
      let crossBranchOrigCfg: any = undefined;
      if (matchedKey && caseBranch && isRealBranchEntity(caseBranch)) {
        const origCfg = permanentConfigs[matchedKey];
        const brFromKey = parseBranchPermKey(matchedKey);
        const targetEntity = (brFromKey?.entity && isRealBranchEntity(brFromKey.entity) ? brFromKey.entity : '') ||
          (origCfg?.entity && origCfg.entity !== '-' ? String(origCfg.entity).trim() : '');
        const isDifferentBranch = Boolean(targetEntity && isRealBranchEntity(targetEntity) && !sameRealBranch(caseBranch, targetEntity));
        const isCanonicalMismatch = Boolean(
          CANONICAL_PERM_KEY_SET.has(matchedKey) && !(matchedKey === 'perm_shortage_basra' && /البصر[ةه]/.test(caseBranch))
        );
        if (isDifferentBranch || isCanonicalMismatch) {
          crossBranchOrigCfg = origCfg;
          const baseKey = brFromKey?.baseKey || matchedKey;
          matchedKey = makeBranchPermKey(caseBranch, baseKey);
        }
      }

      if (matchedKey) {
        if (deletedPermSet.has(matchedKey)) return;
        const cfg = permanentConfigs[matchedKey];
        if (!map.has(matchedKey)) {
          const isolatedBranch = crossBranchOrigCfg ? caseBranch : '';
          const rawTitle = cfg?.title || (parseBranchPermKey(matchedKey) && !crossBranchOrigCfg ? getCanonicalPermanentTitle(matchedKey) : undefined) || c.permanentTitle || c.name || 'لجنة تحقيقية دائمية';
          const safeTitle = isolatedBranch && !rawTitle.includes(isolatedBranch.replace(/^فرع\s+/, '').split(' ')[0])
            ? `${rawTitle} — ${isolatedBranch}`
            : rawTitle;
          const safeHead = cfg?.headName || (crossBranchOrigCfg && c.headName === crossBranchOrigCfg.headName ? '-' : (c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0].trim() : '-')));
          const safeMembers = cfg?.members || (crossBranchOrigCfg && c.headAndMembers === crossBranchOrigCfg.members ? '-' : (c.headAndMembers || '-'));
          const safeOrderNo = cfg?.orderNo || (crossBranchOrigCfg && (c.orderNumber || c.adminOrderNumber) === crossBranchOrigCfg.orderNo ? '-' : (c.orderNumber || c.adminOrderNumber || '-'));
          const safeOrderDate = cfg?.orderDate || (crossBranchOrigCfg && (c.orderDate || c.adminOrderDate) === crossBranchOrigCfg.orderDate ? '-' : (c.orderDate || c.adminOrderDate || '-'));
          map.set(matchedKey, {
            key: matchedKey,
            priority: 90,
            title: safeTitle,
            orderNo: safeOrderNo,
            orderDate: safeOrderDate,
            headName: safeHead,
            members: safeMembers,
            entity: cfg?.entity || isolatedBranch || getSafeWorkplace(c) || (isUserRestrictedToEntity ? userExternalEntity : (divisionBranches[0] || 'فرع')),
            cases: [],
            doneCount: 0,
            inProgressCount: 0,
            delayedCount: 0,
          });
        }

        const entry = map.get(matchedKey)!;
        if (cfg) {
          if (cfg.title) entry.title = cfg.title;
          if (cfg.headName && cfg.headName !== '-') entry.headName = cfg.headName;
          if (cfg.members && cfg.members !== '-') entry.members = cfg.members;
          if (cfg.orderNo && cfg.orderNo !== '-') entry.orderNo = cfg.orderNo;
          if (cfg.orderDate && cfg.orderDate !== '-') entry.orderDate = cfg.orderDate;
          if (cfg.entity && cfg.entity !== '-') entry.entity = cfg.entity;
        } else if (!crossBranchOrigCfg) {
          if (entry.orderNo === '-' && (c.orderNumber || c.adminOrderNumber)) {
            entry.orderNo = c.orderNumber || c.adminOrderNumber || '-';
            entry.orderDate = c.orderDate || c.adminOrderDate || '-';
          }
          if ((entry.headName === '-' || !entry.headName) && (c.headName || c.headAndMembers)) {
            entry.headName = c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0].trim() : '-');
          }
          if ((entry.members === '-' || !entry.members) && c.headAndMembers) {
            entry.members = c.headAndMembers;
          }
          if ((entry.entity === '-' || !entry.entity) && getSafeWorkplace(c) !== '-') {
            entry.entity = getSafeWorkplace(c);
          }
        }

        // مزامنة فورية لبيانات رئيس اللجنة داخل كائن القضية إذا كانت هناك إعدادات مخصصة أحدث من تعديل القضية الفردي
        const cTime = getDocTimestampMs(c);
        const cfgTime = getDocTimestampMs(cfg);
        const useCfgOverride = Boolean(cfg && (!cTime || cfgTime >= cTime));
        const syncedCase = useCfgOverride
          ? {
              ...c,
              permanentKey: matchedKey,
              headName: cfg.headName && cfg.headName !== '-' ? cfg.headName : c.headName,
              headAndMembers: cfg.members && cfg.members !== '-' ? cfg.members : c.headAndMembers,
              workplace: cfg.entity && cfg.entity !== '-' ? cfg.entity : c.workplace,
            }
          : crossBranchOrigCfg
          ? {
              ...c,
              permanentKey: matchedKey,
              workplace: caseBranch,
            }
          : c;

        entry.cases.push(syncedCase);

        const st = normalizeStatus(c.status || c.statusRaw, c);
        if (st === 'منجز') entry.doneCount++;
        else if (st === 'متأخر') entry.delayedCount++;
        else entry.inProgressCount++;
      }
    });

    // دمج أي لجنتين بنفس العنوان ضمن نفس الجهة/الفرع فقط (لا يُدمج فرعان مختلفان أو مقر الشركة مع فرع أبداً)
    {
      const byTitle = new Map<string, string>();
      Array.from(map.values())
        .sort((a, b) => (a.priority || 99) - (b.priority || 99))
        .forEach((e) => {
          const t = titleKey(e.title);
          if (!t) return;
          const bucketKey = `${entityBucket(e.entity)}::${t}`;
          const keep = byTitle.get(bucketKey);
          if (!keep) { byTitle.set(bucketKey, e.key); return; }
          const target = map.get(keep)!;
          const seen = new Set(target.cases.map((x) => String(x.id || x.seedId || '')));
          e.cases.forEach((x) => {
            const id = String(x.id || x.seedId || '');
            if (id && seen.has(id)) return;
            seen.add(id);
            target.cases.push(x);
            const st = normalizeStatus(x.status || x.statusRaw, x);
            if (st === 'منجز') target.doneCount++;
            else if (st === 'متأخر') target.delayedCount++;
            else target.inProgressCount++;
          });
          map.delete(e.key);
        });
    }

    // حسم وتثبيت الحصص الدقيقة الرسمية للجان النزاهة الستة منعاً لأي تداخل نهائياً
    // أولى نزاهة: 5 | ثانية نزاهة: 10 | ثالثة نزاهة: 4 | رابعة نزاهة: 7 | خامسة نزاهة: 9 | سادسة نزاهة: 12
    const deletedSet = new Set<string>(deletedCommitteeIds.map((x) => String(x || '').trim()).filter(Boolean));
    Object.entries(EXACT_NAZAHA_QUOTAS).forEach(([nazahaKey, quota]) => {
      const entry = map.get(nazahaKey);
      if (entry) {
        const seenIds = new Set<string>();
        const seenSubjects = new Set<string>();
        const dedupedCases: CommitteeItem[] = [];

        entry.cases.forEach((cs) => {
          const idKey = String(cs.seedId || cs.id || '').trim();
          const subKey = String(cs.subject || cs.name || '').trim();
          if (idKey && seenIds.has(idKey)) return;
          // الموضوع وحده لا يكفي لحذف قضية: قضيتان مختلفتان قد تحملان نفس النص (كانت تُحذف الثانية وتختفي)
          if (!idKey && subKey && seenSubjects.has(subKey)) return;
          if (idKey) seenIds.add(idKey);
          if (subKey) seenSubjects.add(subKey);
          dedupedCases.push(cs);
        });

        // إذا نقصت قضايا اللجنة عن حصتها الرسمية (مثل حدوث تداخل سابق)، نستعيد قضاياها الأصلية من البذور المعتمدة (فقط للعرض المركزي غير المقيد بجهة خارجية)
        if (!isUserRestrictedToEntity && (!isDivisionView || normDivisionScope === 'logistics') && dedupedCases.length < quota) {
          const originalSeedCases = seedCommittees.filter(
            (sc) => resolveCanonicalPermanentKey(sc) === nazahaKey && !isCommitteeMarkedDeleted(sc, deletedSet)
          );
          originalSeedCases.forEach((sc) => {
            const idKey = String(sc.seedId || sc.id || '').trim();
            const subKey = String(sc.subject || sc.name || '').trim();
            const wasTransferred = scopedCommittees.some((existing) =>
              existing.isManuallyTransferred &&
              (String(existing.seedId || existing.id || '').trim() === idKey || String(existing.subject || '').trim() === subKey)
            );
            if (!wasTransferred && !seenIds.has(idKey) && !seenSubjects.has(subKey) && dedupedCases.length < quota) {
              seenIds.add(idKey);
              seenSubjects.add(subKey);
              dedupedCases.push(sc);
            }
          });
        }

        // إبقاء كافة القضايا المعتمدة والمضافة حديثاً دون حجب
        entry.cases = dedupedCases;

        // إعادة حساب المؤشرات بدقة
        entry.doneCount = 0;
        entry.delayedCount = 0;
        entry.inProgressCount = 0;
        entry.cases.forEach((c) => {
          const st = normalizeStatus(c.status || c.statusRaw, c);
          if (st === 'منجز') entry.doneCount++;
          else if (st === 'متأخر') entry.delayedCount++;
          else entry.inProgressCount++;
        });
      }
    });

    const allList = Array.from(map.values()).sort((a, b) => (a.priority || 99) - (b.priority || 99));

    // 2-ب. تصفية اللجان الدائمية وقضاياها ومؤشراتها فوراً وبذكاء حسب الجهة المعنية المختارة
    let filteredList = allList;
    if (entityFilter !== 'all') {
      filteredList = filteredList
        .map((perm) => {
          const matchedCases = perm.cases.filter((cs) => matchesEntityFilter(cs, entityFilter));
          let done = 0;
          let delayed = 0;
          let inProg = 0;
          matchedCases.forEach((c) => {
            const st = normalizeStatus(c.status || c.statusRaw, c);
            if (st === 'منجز') done++;
            else if (st === 'متأخر') delayed++;
            else inProg++;
          });
          return {
            ...perm,
            cases: matchedCases,
            doneCount: done,
            delayedCount: delayed,
            inProgressCount: inProg,
          };
        })
        .filter((perm) => {
          // إذا كان الفلتر مقر الشركة (كافة الهيئات في بغداد)
          if (entityFilter === 'hq_all' || entityFilter === 'مقر الشركة (كافة الهيئات في بغداد)') {
            if (parseBranchPermKey(perm.key)) return false;
            if (CANONICAL_PERM_KEY_SET.has(perm.key)) return true;
            return isHQEntityName(perm.entity) && !isRealBranchEntity(perm.entity);
          }
          // إذا كان الفلتر فرعاً توزيعياً بالمحافظات أو هيأة توزيعية إقليمية (خارج مقر الشركة في بغداد)
          const isBranchFilter =
            entityFilter.startsWith('فرع ') ||
            ['النجف', 'كربلاء', 'بابل', 'الديوانية', 'واسط', 'البصرة', 'ميسان', 'ذي قار', 'المثنى', 'الأنبار', 'نينوى', 'كركوك', 'صلاح الدين', 'ديالى'].some((b) => entityFilter.includes(b));
          const isRegionalFilter = Boolean(REGIONAL_DIVISIONS_MAP[entityFilter]);

          if (isBranchFilter || isRegionalFilter) {
            // اللجان التحقيقية الدائمية الـ 16 لمقر الشركة لا تتبع فروع المحافظات
            if (CANONICAL_PERM_KEY_SET.has(perm.key)) return perm.cases.length > 0;
            // إذا كان رئيس اللجنة من مقر الشركة (مثل هيأة التجهيز/المواد) ولم توجد قضايا مطابقة للفرع ← لا تظهر للفرع
            const permHeadEnt = detectEntityFromHeadLineOnly(extractHeadMemberLine(perm.members || perm.headName || ''));
            if (permHeadEnt && !isRealBranchEntity(permHeadEnt)) {
              return perm.cases.length > 0;
            }
            // حماية حاسمة: لجنة مقر عملها فرع آخر مختلف (مثل فرع النجف) لا تظهر أبداً تحت فلتر فرع آخر (مثل فرع كربلاء)
            if (isBranchFilter && isRealBranchEntity(perm.entity) && !sameRealBranch(perm.entity, entityFilter)) {
              return false;
            }
            return perm.cases.length > 0 || matchesEntityFilter({ workplace: perm.entity, name: perm.title, permanentKey: perm.key, headName: perm.headName, headAndMembers: perm.members }, entityFilter);
          }
          // إذا كان الفلتر هيأة أو قسماً مركزياً في بغداد
          return perm.cases.length > 0 || matchesEntityFilter({ workplace: perm.entity, name: perm.title, permanentKey: perm.key, headName: perm.headName, headAndMembers: perm.members }, entityFilter);
        });
    }

    // 3. فلترة نهائية حازمة ودقيقة:
    // أ) إذا كان المستخدم محصوراً بجهة خارجية، تظهر له فقط اللجان الدائمية التي تتبع فرعه أو تحتوي قضايا متاحة له (ولا تظهر أبداً لجنة مقرها فرع آخر)
    if (isUserRestrictedToEntity) {
      return filteredList.filter((perm) => {
        if (perm.cases.length > 0) return true;
        if (perm.entity && isRealBranchEntity(perm.entity) && !matchesUserEntity(perm.entity)) {
          return false;
        }
        const permHeadLine = extractHeadMemberLine(perm.members || perm.headName || '');
        const permHeadEnt = detectEntityFromHeadLineOnly(permHeadLine);
        if (permHeadEnt) return matchesUserEntity(permHeadEnt);
        if (perm.entity && !isHqEntity(perm.entity) && matchesUserEntity(perm.entity)) return true;
        return false;
      });
    }

    // ب) إذا كان العرض داخل شعبة معينة (مثل شعبة الجنوبية)، تظهر فقط اللجان الخاصة بفروع تلك الشعبة
    if (isDivisionView && normDivisionScope !== 'logistics') {
      return filteredList.filter((perm) => {
        // فحص قضايا اللجنة إن كانت تتبع فروع الشعبة
        if (perm.cases.some((cs) => isCommitteeInDivision(cs, normDivisionScope))) return true;
        // إذا كان رئيس اللجنة من مقر الشركة/هيأة مركزية وليست له قضايا تابعة للشعبة ← لا تظهر
        const permHeadEnt = detectEntityFromHeadLineOnly(extractHeadMemberLine(perm.members || perm.headName || ''));
        if (permHeadEnt && !isRealBranchEntity(permHeadEnt)) return false;
        // فحص مكان عمل اللجنة أو عنوانها مع فروع الشعبة
        const isBranchMatch = divisionBranches.some((b) => {
          const cleanB = b.replace(/^فرع\s+/, '').trim();
          return perm.entity.includes(b) || perm.entity.includes(cleanB) || perm.title.includes(b) || perm.title.includes(cleanB);
        });
        if (isBranchMatch) return true;
        return false;
      });
    }

    return filteredList;
  }, [scopedCommittees, permanentConfigs, isUserRestrictedToEntity, matchesUserEntity, isDivisionView, normDivisionScope, divisionBranches, userExternalEntity, deletedCommitteeIds, deletedPermanentKeys, entityFilter, matchesEntityFilter, entityBucket, getEntrantBranchInfo, sameRealBranch, entrantEntityMap, getCommitteeHeadEntity, currentDataEntrantName, user?.email]);

  // إيجاد القضايا المشتقة التابعة للجنة (سواء مخزنة بـ subCases أو مشتقة عبر الأمر)
  const getSubCasesForCommittee = (item: CommitteeItem) => {
    const directSubCases: CommitteeSubCase[] = Array.isArray(item.subCases) ? item.subCases : [];
    const ordNo = String(item.adminOrderNumber || '').trim();
    const relatedFromOther =
      ordNo && ordNo !== '-' && relatedCasesMap[ordNo] && relatedCasesMap[ordNo].length > 1
        ? relatedCasesMap[ordNo].filter((x) => x.id !== item.id)
        : [];
    return {
      directSubCases,
      relatedFromOther,
      totalCount: directSubCases.length + relatedFromOther.length,
    };
  };

  // بطاقة تفصيلية شاملة لكل قضية (مشتقة أو مرتبطة) تحاكي تفاصيل اللجنة تماماً
  const renderDetailedCaseCard = (
    caseItem: any,
    idx: number,
    isDirect: boolean,
    parentCommittee: CommitteeItem
  ) => {
    const isRelated = !isDirect;
    const title = isRelated 
      ? (caseItem.subject || caseItem.name || 'قضية بالأمر الإداري')
      : (caseItem.subject || 'قضية مشتقة');
    
    const caseRefNumber = isRelated
      ? (caseItem.adminOrderNumberAndDate || (caseItem.adminOrderNumber ? `أمر رقم: ${caseItem.adminOrderNumber}` : ''))
      : (caseItem.caseNumber ? `كتاب/مذكرة: ${caseItem.caseNumber}${caseItem.caseDate ? ` في ${caseItem.caseDate}` : ''}` : '');

    const workplace = isRelated 
      ? (caseItem.workplace || '-') 
      : (caseItem.entity || parentCommittee.workplace || '-');

    const headAndMembers = isRelated
      ? (caseItem.headAndMembers || caseItem.headName || '-')
      : (caseItem.headAndMembers || parentCommittee.headAndMembers || parentCommittee.headName || '-');

    const status = caseItem.status || 'مستمرة';

    const followup = isRelated
      ? (caseItem.followupInquiries || '')
      : (caseItem.followup || '');

    const response = isRelated
      ? (caseItem.headResponse || '')
      : (caseItem.response || '');

    const legalRec = caseItem.legalRecommendations || '';
    const dgAppr = caseItem.dgApproval || '';
    const compReportDate = isRelated 
      ? (caseItem.completionReportDate || '')
      : (caseItem.completionDate || '');

    const delayReasons = isRelated
      ? (caseItem.delayReasons || '')
      : (caseItem.delayReasons || caseItem.notes || '');

    const statusBadgeClass = status.includes('منجز')
      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
      : status.includes('متأخر')
      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800';

    return (
      <div
        key={caseItem.id || `case-${idx}`}
        className="bg-white dark:bg-slate-900/90 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 hover:border-cyan-500/50 transition-all text-xs"
      >
        {/* الترويسة الرئيسية للقضية: التسلسل، النوع، المرجع، الحالة، والأزرار */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-black flex items-center justify-center shrink-0 text-xs">
              {idx + 1}
            </span>
            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
              isRelated 
                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800' 
                : 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800'
            }`}>
              {isRelated ? 'قضية مشتركة بالأمر الإداري' : 'قضية مشتقة خاصة'}
            </span>
            {caseRefNumber && (
              <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                {caseRefNumber}
              </span>
            )}
            <span className="text-[11px] text-slate-500 font-bold">
              الهيأة/الجهة: <span className="text-slate-700 dark:text-slate-200 font-black">{workplace}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className={`px-3 py-1 rounded-xl text-xs font-black border ${statusBadgeClass}`}>
              {status}
            </span>
            {isRelated ? (
              <button
                type="button"
                onClick={() => setSelectedDetail(caseItem)}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition-all"
                title="عرض بطاقة المتابعة الكاملة لهذه القضية"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>عرض البطاقة</span>
              </button>
            ) : (
              canEditComms && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSubCaseModalCommittee(parentCommittee);
                      setEditingSubCase(caseItem);
                    }}
                    className="p-1.5 text-slate-400 hover:text-blue-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    title="تعديل القضية المشتقة"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSubCase(parentCommittee, caseItem.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    style={{ display: canDeleteComms ? undefined : "none" }} title="حذف القضية المشتقة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            )}
          </div>
        </div>

        {/* موضوع القضية والمهام المكلفة بها */}
        <div>
          <span className="text-[11px] text-slate-400 font-bold block mb-1">
            موضوع القضية والمهام المكلفة بها:
          </span>
          <p className="text-sm font-black text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {title}
          </p>
        </div>

        {/* شبكة البيانات التفصيلية (مثل جدول وبطاقة اللجنة) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">👥 رئيس اللجنة والأعضاء:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{headAndMembers}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">⚖️ رفع التوصيات إلى القانونية:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{legalRec || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">✍️ المصادقة من قبل المدير العام:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{dgAppr || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">📅 تاريخ تقرير الإنجاز:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{compReportDate || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 md:col-span-2 lg:col-span-2">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">💬 الاستفسارات وإجراءات المتابعة:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{followup || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 md:col-span-2 lg:col-span-3">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">📩 إجابة رئيس اللجنة:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{response || '-'}</div>
          </div>
        </div>

        {/* أسباب التأخير المسجلة إن وجدت */}
        {delayReasons && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200/80 dark:border-rose-900/60">
            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-black block mb-1">⚠️ أسباب التأخير والملاحظات:</span>
            <div className="text-xs font-bold text-rose-800 dark:text-rose-200 whitespace-pre-wrap">{delayReasons}</div>
          </div>
        )}
      </div>
    );
  };

  // استخراج كافة حاويات الجداول القابلة للتمرير لدعم السلايد والملاءمة في كافة الواجهات
  const getAllScrollableContainers = (): HTMLDivElement[] => {
    const list: HTMLDivElement[] = [];
    if (tableContainerRef.current) list.push(tableContainerRef.current);
    if (typeof document !== 'undefined') {
      const domList = document.querySelectorAll<HTMLDivElement>('.table-container-scrollable');
      domList.forEach((el) => {
        if (!list.includes(el)) list.push(el);
      });
    }
    return list;
  };

  // معالجة التمرير الأفقي عبر السلايد (تلقائي لكافة الجداول المفتوحة)
  const handleTableScroll = (e?: React.UIEvent<HTMLDivElement>) => {
    const el =
      (e?.currentTarget as HTMLDivElement) ||
      tableContainerRef.current ||
      (typeof document !== 'undefined' ? document.querySelector<HTMLDivElement>('.table-container-scrollable') : null);
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollPercent(0);
      return;
    }
    const current = Math.abs(el.scrollLeft);
    const p = Math.min(100, Math.max(0, (current / maxScroll) * 100));
    setScrollPercent(p);
  };

  const handleSliderChange = (percent: number) => {
    setScrollPercent(percent);
    const containers = getAllScrollableContainers();
    containers.forEach((el) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll > 0) {
        const target = (percent / 100) * maxScroll;
        el.scrollLeft = -target;
      }
    });
  };

  const scrollStep = (direction: 'right' | 'left') => {
    const containers = getAllScrollableContainers();
    const step = 380;
    containers.forEach((el) => {
      if (direction === 'left') {
        el.scrollBy({ left: -step, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: step, behavior: 'smooth' });
      }
    });
  };

  // ملاءمة عرض الشاشة التلقائية للـ 14 عموداً أو إلغاؤها والعودة للوضع الطبيعي (تتكيف بذكاء مع كافة الأنماط واللجان الدائمية)
  const handleToggleFitToWidth = () => {
    const container =
      tableContainerRef.current ||
      (typeof document !== 'undefined' ? document.querySelector<HTMLDivElement>('.table-container-scrollable') : null);
    if (!container) return;
    if (isFitToWidth || tableZoom < 0.98) {
      setTableZoom(1.0);
      setIsFitToWidth(false);
      showToast('تم إلغاء ملاءمة العرض والرجوع للحجم الطبيعي (100%)', 'success');
    } else {
      const containerW = container.clientWidth;
      const targetTableW = committeesViewMode === 'permanent' ? 1280 : 2200;
      const scale = Math.min(1.0, Math.max(0.48, (containerW - 20) / targetTableW));
      setTableZoom(Number(scale.toFixed(2)));
      setIsFitToWidth(true);
      showToast(`تم ضبط مقياس العرض (${Math.round(scale * 100)}%) لملاءمة كامل الأعمدة ضمن الشاشة الحالية`, 'success');
    }
  };

  const handleResetZoom = () => {
    setTableZoom(1.0);
    setIsFitToWidth(false);
    showToast('تمت إعادة ضبط مقياس الجدول إلى 100%', 'success');
  };

  // دعم زر Escape للخروج الفوري من ملء الشاشة
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreenTable) {
        setIsFullscreenTable(false);
        showToast('تم الخروج من وضع ملء الشاشة', 'success');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreenTable]);

  // منع تمرير الصفحة الخلفية أثناء استعراض ملء الشاشة
  useEffect(() => {
    if (isFullscreenTable) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreenTable]);

  // السحب اليدوي للجدول بالماوس
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!tableContainerRef.current) return;
    if ((e.target as HTMLElement).closest('button, input, select, a, textarea')) return;
    setIsDraggingTable(true);
    setDragStartX(e.pageX - tableContainerRef.current.offsetLeft);
    setDragScrollLeft(tableContainerRef.current.scrollLeft);
  };

  const handleMouseLeaveOrUp = () => {
    setIsDraggingTable(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingTable || !tableContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - tableContainerRef.current.offsetLeft;
    const walk = (x - dragStartX) * 1.4;
    tableContainerRef.current.scrollLeft = dragScrollLeft - walk;
  };

  // حفظ أو تعديل قضية مشتقة تابعة للجنة
  const handleSaveSubCase = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditComms) {
      globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط). يرجى مراجعة مسؤول النظام لمنحك صلاحية الإضافة والتعديل.', 'error');
      return;
    }
    if (!subCaseModalCommittee) return;
    const form = e.currentTarget;
    const caseSubject = (form.elements.namedItem('caseSubject') as HTMLInputElement)?.value?.trim();
    if (!caseSubject) return globalShowAlert('يرجى إدخال موضوع القضية المشتقة', 'error');

    const newSub: CommitteeSubCase = {
      id: editingSubCase?.id || `sub_${Date.now()}`,
      caseNumber: (form.elements.namedItem('caseNumber') as HTMLInputElement)?.value?.trim() || '',
      caseDate: (form.elements.namedItem('caseDate') as HTMLInputElement)?.value?.trim() || '',
      subject: caseSubject,
      entity: (form.elements.namedItem('caseEntity') as HTMLInputElement)?.value?.trim() || subCaseModalCommittee.workplace || '',
      headAndMembers: (form.elements.namedItem('caseHeadAndMembers') as HTMLInputElement)?.value?.trim() || subCaseModalCommittee.headAndMembers || '',
      status: (form.elements.namedItem('caseStatus') as HTMLSelectElement)?.value || 'مستمرة',
      followup: (form.elements.namedItem('caseFollowup') as HTMLTextAreaElement)?.value?.trim() || '',
      response: (form.elements.namedItem('caseResponse') as HTMLTextAreaElement)?.value?.trim() || '',
      legalRecommendations: (form.elements.namedItem('caseLegalRecommendations') as HTMLInputElement)?.value?.trim() || '',
      dgApproval: (form.elements.namedItem('caseDgApproval') as HTMLInputElement)?.value?.trim() || '',
      completionDate: (form.elements.namedItem('caseCompletionDate') as HTMLInputElement)?.value?.trim() || '',
      delayReasons: (form.elements.namedItem('caseDelayReasons') as HTMLTextAreaElement)?.value?.trim() || '',
      notes: (form.elements.namedItem('caseNotes') as HTMLTextAreaElement)?.value?.trim() || '',
      createdAt: editingSubCase?.createdAt || new Date().toISOString(),
    };

    try {
      const currentSubCases: CommitteeSubCase[] = Array.isArray(subCaseModalCommittee.subCases) ? [...subCaseModalCommittee.subCases] : [];
      let updatedSubs: CommitteeSubCase[];
      if (editingSubCase) {
        updatedSubs = currentSubCases.map((s) => (s.id === editingSubCase.id ? newSub : s));
      } else {
        updatedSubs = [newSub, ...currentSubCases];
      }

      const payload = {
        subCases: updatedSubs,
        updatedAt: new Date().toISOString(),
      };

      const docId = String(subCaseModalCommittee.id || (subCaseModalCommittee as any).seedId || doc(collection(db, 'committees')).id).trim();
      const firestoreDocId = String((subCaseModalCommittee as any).firestoreDocId || docId).trim();
      const fullDoc = {
        ...subCaseModalCommittee,
        ...payload,
        id: docId,
        seedId: String((subCaseModalCommittee as any).seedId || docId).trim(),
        firestoreDocId: docId,
      };

      // 1. تحديث الحالة والكاش فوراً لحظياً دون انتظار
      setFirestoreCommittees((prev) => {
        const idx = prev.findIndex(
          (p) =>
            (p.id && p.id === docId) ||
            ((p as any).seedId && (p as any).seedId === docId) ||
            ((p as any).firestoreDocId && (p as any).firestoreDocId === firestoreDocId)
        );
        const next = [...prev];
        if (idx !== -1) {
          next[idx] = { ...next[idx], ...fullDoc };
        } else {
          next.unshift(fullDoc);
        }
        try {
          localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });

      // 2. الحفظ في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
      const [fsSubRes, apiSubRes] = await Promise.allSettled([
        setDoc(doc(db, 'committees', docId), fullDoc, { merge: true }),
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_item', item: fullDoc, docId, firestoreDocId }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      ]);

      Promise.allSettled([
        ...(firestoreDocId && firestoreDocId !== docId ? [deleteDoc(doc(db, 'committees', firestoreDocId))] : []),
        addDoc(collection(db, `committees/${docId}/actions`), {
          action: editingSubCase ? 'تعديل قضية مشتقة' : 'إضافة قضية مشتقة',
          details: `${newSub.subject} (${newSub.caseNumber || '-'}) - الحالة: ${newSub.status}`,
          committeeId: docId,
          subCaseId: newSub.id,
          performedBy: currentDataEntrantName || user?.displayName || user?.email || '',
          userId: user?.uid || '',
          timestamp: new Date().toISOString(),
        }),
        logActivityEvent({
          action: editingSubCase ? 'تعديل قضية بلجنة' : 'إضافة قضية بلجنة',
          module: 'اللجان التحقيقية',
          performedBy: dbUser || user || currentDataEntrantName,
          department: 'شعبة المتابعة اللوجستية',
          details: `${newSub.subject} في ملف اللجنة: ${subCaseModalCommittee.name}`,
          extra: { committeeId: docId, subCaseId: newSub.id },
        }),
        logActivity(
          dbUser || user,
          editingSubCase ? 'تعديل قضية بلجنة' : 'إضافة قضية بلجنة',
          `${editingSubCase ? 'تم تعديل' : 'تمت إضافة'} قضية مشتقة (${newSub.subject || newSub.caseNumber || '-'}) في ملف اللجنة: ${subCaseModalCommittee.name}`,
          { committeeId: docId, subCaseId: newSub.id, workplace: subCaseModalCommittee.workplace }
        )
      ]).catch((bgErr) => console.warn('Subcase background save note:', bgErr));

      const isSubEdit = Boolean(editingSubCase);
      const subConfirmed = fsSubRes.status === 'fulfilled' || apiSubRes.status === 'fulfilled';
      setSubCaseModalCommittee(null);
      setEditingSubCase(null);
      if (subConfirmed) {
        showToast(isSubEdit ? 'تم تعديل القضية المشتقة بنجاح وحفظها' : 'تمت إضافة القضية المشتقة بنجاح إلى ملف اللجنة', 'success');
        globalShowAlert(
          `تم إرسال وحفظ ${isSubEdit ? 'تعديل القضية المشتقة' : 'القضية المشتقة الجديدة'} (${newSub.subject}) في ملف اللجنة (${subCaseModalCommittee.name || subCaseModalCommittee.subject || ''}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
          'success',
          isSubEdit ? 'تم تحديث القضية وتم الاعتماد عليها رسمياً' : 'تم إرسال القضية وتم الاعتماد عليها رسمياً'
        );
      } else {
        globalShowAlert('لم يتأكد وصول القضية إلى قاعدة البيانات المركزية بعد — يرجى التحقق من الاتصال.', 'warning');
      }

      // إشعار الجهة المشرفة والشعبة اللوجستية والإدارة
      notifyCommitteeAction({
        actionType: isSubEdit ? 'subcase_update' : 'subcase_create',
        committeeId: docId,
        committeeTitle: subCaseModalCommittee.name || subCaseModalCommittee.subject || 'لجنة تحقيقية',
        orderNumber: newSub.caseNumber || subCaseModalCommittee.orderNumber || '',
        orderDate: newSub.caseDate || subCaseModalCommittee.orderDate || '',
        entityName: newSub.entity || subCaseModalCommittee.workplace || userExternalEntity,
        subCaseSubject: newSub.subject,
      });
    } catch (err) {
      console.error('Error saving subcase:', err);
      globalShowAlert('حدث خطأ أثناء حفظ القضية المشتقة', 'error');
    }
  };

  // حذف قضية مشتقة من اللجنة
  const handleDeleteSubCase = async (committee: CommitteeItem, subCaseId: string) => {
    if (!canDeleteComms) {
      globalShowAlert('عذراً، لا تملك صلاحية الحذف على وحدة اللجان التحقيقية. يرجى مراجعة مسؤول النظام.', 'error');
      return;
    }
    globalShowConfirm('هل أنت متأكد من حذف هذه القضية المشتقة من ملف اللجنة؟', async () => {
      try {
        const currentSubCases = Array.isArray(committee.subCases) ? [...committee.subCases] : [];
        const updatedSubs = currentSubCases.filter((s) => s.id !== subCaseId);
        const payload = { subCases: updatedSubs, updatedAt: new Date().toISOString() };

        const docId = String(committee.id || (committee as any).seedId || doc(collection(db, 'committees')).id).trim();
        const firestoreDocId = String((committee as any).firestoreDocId || docId).trim();
        const fullDoc = {
          ...committee,
          ...payload,
          id: docId,
          seedId: String((committee as any).seedId || docId).trim(),
          firestoreDocId: docId,
        };

        // 1. تحديث الحالة فوراً وحذفها من الشاشة
        setFirestoreCommittees((prev) => {
          const idx = prev.findIndex(
            (p) =>
              (p.id && p.id === docId) ||
              ((p as any).seedId && (p as any).seedId === docId) ||
              ((p as any).firestoreDocId && (p as any).firestoreDocId === firestoreDocId)
          );
          const next = [...prev];
          if (idx !== -1) {
            next[idx] = { ...next[idx], ...fullDoc };
          } else {
            next.unshift(fullDoc);
          }
          try {
            localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });

        showToast('تم حذف القضية المشتقة بنجاح', 'success');

        // 2. الحفظ في الخلفية
        Promise.allSettled([
          setDoc(doc(db, 'committees', docId), fullDoc, { merge: true }),
          ...(firestoreDocId && firestoreDocId !== docId ? [deleteDoc(doc(db, 'committees', firestoreDocId))] : []),
          fetch('/api/committees/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'save_item', item: fullDoc, docId, firestoreDocId }),
          }),
          logActivity(
            dbUser || user,
            'حذف قضية من لجنة',
            `تم حذف قضية مشتقة من ملف اللجنة: ${committee.name}`,
            { committeeId: docId, subCaseId, workplace: committee.workplace }
          )
        ]).catch((bgErr) => console.warn('Subcase background delete note:', bgErr));
      } catch (err) {
        console.error(err);
        globalShowAlert('حدث خطأ أثناء حذف القضية', 'error');
      }
    });
  };

  // دالة مركزية موحدة لحذف أي لجنة أو قضية نهائياً (من الواجهة، الكاش، البذور المعتمدة، وFirestore)
  const executeDeleteCommitteeItem = async (
    targetItem: CommitteeItem,
    options?: {
      toastText?: string;
      activityType?: string;
      activityDesc?: string;
      permanentKey?: string;
    }
  ) => {
    if (!canDeleteComms) {
      globalShowAlert('عذراً، لا تملك صلاحية الحذف على وحدة اللجان التحقيقية. يرجى مراجعة مسؤول النظام.', 'error');
      return;
    }
    const docId = String(targetItem.id || '').trim();
    const firestoreDocId = String((targetItem as any).firestoreDocId || '').trim();
    const seedId = String((targetItem as any).seedId || targetItem.id || '').trim();
    const mergedDocIds: string[] = Array.isArray((targetItem as any)._mergedGroupIds)
      ? (targetItem as any)._mergedGroupIds.map((x: any) => String(x || '').trim()).filter(Boolean)
      : [];
    const permKey = String(options?.permanentKey || targetItem.permanentKey || '').trim();
    const sheetStr = String(targetItem.sheetName || '').trim();
    const seqVal = targetItem.seq !== undefined && targetItem.seq !== null ? String(targetItem.seq).trim() : '';

    const keysToDelete = Array.from(
      new Set(
        [
          docId,
          firestoreDocId,
          seedId,
          ...mergedDocIds,
          permKey && seqVal ? `perm_${permKey}_${seqVal}` : '',
          !permKey && sheetStr && seqVal ? `sheet_${sheetStr}_${seqVal}` : '',
        ].filter(Boolean)
      )
    );

    const deleteKeySet = new Set<string>(keysToDelete);

    // 1. تسجيل المعرفات كمحذوفة فوراً في الذاكرة و localStorage لمنع عودة السجل من seedCommittees
    setDeletedCommitteeIds((prev) => {
      const merged = Array.from(new Set([...prev, ...keysToDelete]));
      try {
        localStorage.setItem(DELETED_COMMITTEES_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      return merged;
    });

    // 2. إزالة السجل فوراً من حالة firestoreCommittees والكاش المحلي
    setFirestoreCommittees((prev) => {
      const next = prev.filter((p) => {
        if (!p) return false;
        if (isCommitteeMarkedDeleted(p, deleteKeySet)) return false;
        if (permKey && seqVal && p.permanentKey === permKey && String(p.seq) === seqVal && p.subject === targetItem.subject) return false;
        if (!permKey && sheetStr && seqVal && String(p.sheetName || '').trim() === sheetStr && String(p.seq) === seqVal && p.subject === targetItem.subject) return false;
        return true;
      });
      try {
        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

    // تنظيف النوافذ الجانبية أو القطار إن كانت تشير للسجل المحذوف
    setTrainCommittee((prev) => (prev && isCommitteeMarkedDeleted(prev, deleteKeySet) ? null : prev));
    setSelectedDetail((prev) => (prev && isCommitteeMarkedDeleted(prev, deleteKeySet) ? null : prev));
    setSelectedWorkflowItem((prev) => (prev && isCommitteeMarkedDeleted(prev, deleteKeySet) ? null : prev));
    setSlideDrawerItem((prev) => (prev && isCommitteeMarkedDeleted(prev, deleteKeySet) ? null : prev));

    showToast(options?.toastText || 'تم حذف السجل نهائياً من النظام بنجاح', 'success');

    // 3. الحذف الفعلي المتزامن من Firestore والسيرفر وتوثيق المعرفات المحذوفة
    const docIdsToRemoveFromCollection = Array.from(
      new Set([docId, firestoreDocId, seedId, ...mergedDocIds].filter(Boolean))
    );

    const results = await Promise.allSettled([
      ...docIdsToRemoveFromCollection.map((idToDel) => deleteDoc(doc(db, 'committees', idToDel))),
      // إضافة ذرية للقائمة: لا تُستبدل القائمة أبداً (كان الاستبدال يُضيّع عمليات الحذف السابقة فتعود اللجان عند الفروع)
      setDoc(
        doc(db, 'system_settings', 'deleted_committees'),
        {
          ids: arrayUnion(...keysToDelete),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ),
      // حذف أي نسخ مكررة للسجل نفسه محفوظة بمعرّف مستند مختلف (كانت تظهر عند الفرع بعد حذف النسخة الأصلية)
      ...(['id', 'seedId'] as const).map(async (field) => {
        const ids = docIdsToRemoveFromCollection.slice(0, 30);
        if (ids.length === 0) return;
        const dupSnap = await getDocs(query(collection(db, 'committees'), where(field, 'in', ids)));
        await Promise.allSettled(dupSnap.docs.map((d) => deleteDoc(d.ref)));
      }),
      fetch('/api/committees/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_item',
          docId: docId || firestoreDocId || seedId,
          firestoreDocId,
          seedId,
          mergedDocIds,
          permanentKey: permKey,
          sheetName: sheetStr,
          seq: targetItem.seq,
          subject: targetItem.subject || '',
        }),
      }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      logActivity(
        dbUser || user,
        options?.activityType || 'حذف لجنة / قضية',
        options?.activityDesc || `تم حذف (${targetItem.name || targetItem.subject || 'لجنة'}) نهائياً من النظام`,
        {
          committeeId: docId || firestoreDocId || seedId,
          permanentKey: permKey,
          workplace: targetItem.workplace || '',
        }
      ),
    ]);

    const anySucceeded = results.some((r) => r.status === 'fulfilled');
    if (!anySucceeded) {
      globalShowAlert('تعذر تأكيد الحذف على الخادم، يرجى المحاولة مجدداً.', 'error');
    }
  };

  // حذف قضية من سجل اللجان التحقيقية الدائمية مع التأكيد وتسجيل الحركة في سجل العمليات
  const handleDeletePermanentCase = async (caseItem: CommitteeItem, group: { key: string; title: string }) => {
    if (!canDeleteComms) {
      return globalShowAlert('عذراً، صلاحية حذف القضايا محصورة بالمخولين بالحذف فقط.', 'error');
    }

    if (isUserRestrictedToEntity && !isItemAccessibleToUser(caseItem)) {
      return globalShowAlert('عذراً، لا يمكنك حذف قضية لا تتبع لهيأتك أو فرعك.', 'error');
    }

    const ref = extractReferralInfo(caseItem);
    const caseTitle = caseItem.subject || caseItem.name || 'قضية تحقيقية';
    const refNumText = ref.num && ref.num !== '-' ? `(كتاب الإحالة: ${ref.num})` : '';

    globalShowConfirm(
      `هل أنت متأكد من حذف هذه القضية التحقيقية نهائياً من سجل اللجنة؟\n\n📌 القضية: ${caseTitle}\n${refNumText}\nاللجنة: ${group.title}\n\n⚠️ سيتم حذفها نهائياً عند جميع المستخدمين وتوثيق الإجراء في سجل العمليات.`,
      async () => {
        try {
          await executeDeleteCommitteeItem(caseItem, {
            toastText: 'تم حذف القضية التحقيقية نهائياً عند جميع المستخدمين',
            activityType: 'حذف قضية في لجنة دائمية',
            activityDesc: `تم حذف القضية: ${caseTitle} ${refNumText} من ${group.title}`,
            permanentKey: group.key,
          });
        } catch (error: any) {
          console.error('Error deleting permanent case:', error);
          globalShowAlert(`حدث خطأ أثناء حذف القضية: ${error?.message || ''}`, 'error');
        }
      }
    );
  };

  // حذف لجنة تحقيقية دائمية بالكامل (مع جميع قضاياها) وتعميم الحذف فوراً على جميع المستخدمين
  const handleDeletePermanentCommittee = async (group: {
    key: string;
    title: string;
    orderNo: string;
    entity: string;
    cases: CommitteeItem[];
  }) => {
    if (!canDeleteComms) {
      return globalShowAlert('عذراً، صلاحية حذف اللجان الدائمية محصورة بالمخولين بالحذف فقط.', 'error');
    }

    if (isUserRestrictedToEntity) {
      const brFromKey = parseBranchPermKey(group.key);
      const targetEnt = brFromKey?.entity || group.entity || '';
      const canTouchEntity =
        (targetEnt && !isHqEntity(targetEnt) && matchesUserEntity(targetEnt)) ||
        (group.cases.length > 0 && group.cases.every((cs) => isItemAccessibleToUser(cs)));
      if (!canTouchEntity) {
        return globalShowAlert('عذراً، لا يمكنك حذف لجنة دائمية لا تتبع لهيأتك أو فرعك.', 'error');
      }
    }

    const casesCount = group.cases?.length || 0;
    globalShowConfirm(
      `هل أنت متأكد من حذف اللجنة الدائمية "${group.title}" نهائياً من النظام؟\n\n📌 أمر التشكيل: ${group.orderNo || '-'} | مقر العمل: ${group.entity || '-'}\n📂 عدد القضايا المرتبطة بها: ${casesCount}\n\n⚠️ سيتم حذف اللجنة وكافة قضاياها نهائياً عند جميع المستخدمين ولن تظهر مرة أخرى.`,
      async () => {
        try {
          const permKey = String(group.key || '').trim();
          if (!permKey) return;

          const caseDocIds = Array.from(
            new Set(
              (group.cases || [])
                .flatMap((cs) => [cs.id, (cs as any).firestoreDocId, (cs as any).seedId])
                .map((x) => String(x || '').trim())
                .filter(Boolean)
            )
          );
          const extraDeleteKeys = Array.from(
            new Set(
              (group.cases || [])
                .map((cs) => (cs.seq !== undefined && cs.seq !== null ? `perm_${permKey}_${cs.seq}` : ''))
                .filter(Boolean)
            )
          );
          const allDeleteKeys = Array.from(new Set([...caseDocIds, ...extraDeleteKeys]));
          const allDeleteSet = new Set<string>(allDeleteKeys);

          // 1. إزالة فورية من الواجهة والكاش المحلي
          setDeletedPermanentKeys((prev) => {
            const merged = Array.from(new Set([...prev, permKey]));
            try { localStorage.setItem(DELETED_PERM_KEYS_STORAGE_KEY, JSON.stringify(merged)); } catch {}
            return merged;
          });
          if (allDeleteKeys.length > 0) {
            setDeletedCommitteeIds((prev) => {
              const merged = Array.from(new Set([...prev, ...allDeleteKeys]));
              try { localStorage.setItem(DELETED_COMMITTEES_STORAGE_KEY, JSON.stringify(merged)); } catch {}
              return merged;
            });
          }
          setPermanentConfigs((prev) => {
            const next = { ...prev };
            delete next[permKey];
            try { localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(next)); } catch {}
            return next;
          });
          setFirestoreCommittees((prev) => {
            const filtered = prev.filter((p) => {
              if (!p) return false;
              if (isCommitteeMarkedDeleted(p, allDeleteSet)) return false;
              const pk = String(p.permanentKey || resolveCanonicalPermanentKey(p) || '').trim();
              if (pk === permKey) return false;
              return true;
            });
            try { localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(filtered)); } catch {}
            return filtered;
          });
          setSelectedPermanentKey((prev) => (prev === permKey ? 'all' : prev));
          setTrainCommittee((prev) => (prev && (prev.permanentKey === permKey || isCommitteeMarkedDeleted(prev, allDeleteSet)) ? null : prev));
          setSelectedDetail((prev) => (prev && (prev.permanentKey === permKey || isCommitteeMarkedDeleted(prev, allDeleteSet)) ? null : prev));

          showToast(`تم حذف اللجنة الدائمية "${group.title}" نهائياً عند جميع المستخدمين`, 'success');

          // 2. الحذف الفعلي على Firestore والخادم لتعميمه فورياً على الجميع
          const delSettingsPayload: Record<string, any> = {
            deletedPermanentKeys: arrayUnion(permKey),
            updatedAt: new Date().toISOString(),
          };
          if (allDeleteKeys.length > 0) {
            delSettingsPayload.ids = arrayUnion(...allDeleteKeys.slice(0, 500));
          }

          await Promise.allSettled([
            deleteDoc(doc(db, 'permanent_committee_configs', permKey)),
            deleteDoc(doc(db, 'system_settings', `perm_config_${permKey}`)),
            ...caseDocIds.map((cid) => deleteDoc(doc(db, 'committees', cid))),
            setDoc(doc(db, 'system_settings', 'deleted_committees'), delSettingsPayload, { merge: true }),
            fetch('/api/committees/save', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'delete_permanent_committee',
                key: permKey,
                caseIds: caseDocIds,
                extraDeleteKeys,
                logActivity: {
                  action: 'حذف لجنة دائمية',
                  module: 'اللجان التحقيقية',
                  performedBy: currentDataEntrantName || user?.displayName || user?.email || '',
                  details: `تم حذف اللجنة الدائمية (${group.title}) مع (${casesCount}) قضية نهائياً عند جميع المستخدمين`,
                  permanentKey: permKey,
                  workplace: group.entity || '',
                },
              }),
            }).then((r) => {
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return r.json();
            }),
            logActivity(
              dbUser || user,
              'حذف لجنة دائمية',
              `تم حذف اللجنة الدائمية (${group.title}) برقم أمر (${group.orderNo || '-'}) مع (${casesCount}) قضية نهائياً من النظام`,
              { permanentKey: permKey, workplace: group.entity || '' }
            ),
          ]);
        } catch (error: any) {
          console.error('Error deleting permanent committee:', error);
          globalShowAlert(`حدث خطأ أثناء حذف اللجنة الدائمية: ${error?.message || ''}`, 'error');
        }
      }
    );
  };

  // إضافة إجراء ومتابعة سريعة للجنة
  const handleAddNewAction = async (committeeId: string, actionText: string, actionType: 'followup' | 'response', newStatus?: string) => {
    if (!canEditComms) {
      globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط). يرجى مراجعة مسؤول النظام لمنحك صلاحية الإضافة والتعديل.', 'error');
      return;
    }
    if (!actionText.trim()) {
      return globalShowAlert('يرجى كتابة نص الإجراء أو رقم وتاريخ المتابعة أولاً', 'error');
    }
    try {
      const item = allCommittees.find((x) => x.id === committeeId);
      if (!item) return;

      let updatedFollowups = item.followupInquiries || item.ourActions || '';
      let updatedResponses = item.headResponse || item.responses || '';

      if (actionType === 'followup') {
        updatedFollowups = updatedFollowups ? `${updatedFollowups}\n${actionText.trim()}` : actionText.trim();
      } else {
        updatedResponses = updatedResponses ? `${updatedResponses}\n${actionText.trim()}` : actionText.trim();
      }

      const payload: any = {
        followupInquiries: updatedFollowups,
        ourActions: updatedFollowups,
        headResponse: updatedResponses,
        responses: updatedResponses,
        updatedByName: currentDataEntrantName,
        updatedAt: new Date().toISOString(),
      };

      if (newStatus && newStatus !== 'unchanged') {
        payload.status = newStatus;
        payload.statusRaw = newStatus;
        payload._statusManuallyEdited = true;
      }

      const docId = String(item.id || (item as any).seedId || doc(collection(db, 'committees')).id).trim();
      const firestoreDocId = String((item as any).firestoreDocId || docId).trim();
      const fullDoc = {
        ...item,
        ...payload,
        id: docId,
        seedId: String((item as any).seedId || docId).trim(),
        firestoreDocId: docId,
      };

      // 1. تحديث الحالة فوراً بالواجهة والكاش
      setFirestoreCommittees((prev) => {
        const idx = prev.findIndex(
          (p) =>
            (p.id && p.id === docId) ||
            ((p as any).seedId && (p as any).seedId === docId) ||
            ((p as any).firestoreDocId && (p as any).firestoreDocId === firestoreDocId)
        );
        const next = [...prev];
        if (idx !== -1) {
          next[idx] = { ...next[idx], ...fullDoc };
        } else {
          next.unshift(fullDoc);
        }
        try {
          localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });

      // 2. الحفظ في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
      const [fsActRes, apiActRes] = await Promise.allSettled([
        setDoc(doc(db, 'committees', docId), fullDoc, { merge: true }),
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_item', item: fullDoc, docId, firestoreDocId }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      ]);
      if (firestoreDocId && firestoreDocId !== docId) {
        deleteDoc(doc(db, 'committees', firestoreDocId)).catch(() => {});
      }

      const actConfirmed = fsActRes.status === 'fulfilled' || apiActRes.status === 'fulfilled';
      setActionModalItem(null);
      setNewActionText('');
      if (actConfirmed) {
        showToast('تمت إضافة الإجراء وتحديث موقف اللجنة فوراً', 'success');
        globalShowAlert(
          `تم إرسال وحفظ الإجراء في موقف اللجنة (${item.name || item.subject || ''}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
          'success',
          'تم إرسال الإجراء وتم الاعتماد عليه رسمياً'
        );
      } else {
        globalShowAlert('لم يتأكد وصول الإجراء إلى قاعدة البيانات المركزية بعد — يرجى التحقق من الاتصال.', 'warning');
      }
    } catch (err) {
      console.error('Error adding action:', err);
      globalShowAlert('حدث خطأ أثناء حفظ الإجراء', 'error');
    }
  };

  // تصفية البيانات الذكية المتزامنة مع التبويب النشط
  const filteredCommittees = useMemo(() => {
    let baseList = safeArray(scopedCommittees);

    // 1. فلترة حسب التبويب الرئيسي المختار
    if (committeesViewMode === 'investigative') {
      baseList = baseList.filter((c) => !isPermanentCommitteeItem(c));

      // فلترة السنة ديناميكياً
      if (selectedYear !== 'all') {
        baseList = baseList.filter((c) => {
          const { year } = extractCommitteeYearAndMonth(c);
          return year === selectedYear;
        });
      }

      // فلترة الشهر / الفترة ديناميكياً
      if (selectedMonthSection !== 'all') {
        baseList = baseList.filter((c) => {
          const { monthName } = extractCommitteeYearAndMonth(c);
          if (monthName === selectedMonthSection) return true;
          return String(c.monthSection || '').includes(selectedMonthSection);
        });
      }
    } else if (committeesViewMode === 'permanent') {
      baseList = baseList.filter((c) => isPermanentCommitteeItem(c));
      if (selectedPermanentKey !== 'all') {
        baseList = baseList.filter((c) => {
          const cKey = resolveCanonicalPermanentKey(c) || c.permanentKey;
          return cKey === selectedPermanentKey;
        });
      }
    }

    return baseList.filter((c) => {
      // 1. بحث نصي شامل
      const matchesSearch =
        safeStringIncludes(c.seq, searchQuery) ||
        safeStringIncludes(c.originalSeq, searchQuery) ||
        safeStringIncludes(c.sheetName, searchQuery) ||
        safeStringIncludes(c.categoryLabel, searchQuery) ||
        safeStringIncludes(c.orderNumber, searchQuery) ||
        safeStringIncludes(c.orderDate, searchQuery) ||
        safeStringIncludes(c.adminOrderNumberAndDate, searchQuery) ||
        safeStringIncludes(c.adminOrderNumber, searchQuery) ||
        safeStringIncludes(c.adminOrderDate, searchQuery) ||
        safeStringIncludes(c.headAndMembers, searchQuery) ||
        safeStringIncludes(c.headName, searchQuery) ||
        safeStringIncludes(c.subject, searchQuery) ||
        safeStringIncludes(c.name, searchQuery) ||
        safeStringIncludes(c.workplace, searchQuery) ||
        safeStringIncludes(c.legalRecommendations, searchQuery) ||
        safeStringIncludes(c.dgApproval, searchQuery) ||
        safeStringIncludes(c.orderIssued, searchQuery) ||
        safeStringIncludes(c.followupInquiries, searchQuery) ||
        safeStringIncludes(c.headResponse, searchQuery) ||
        safeStringIncludes(c.notes, searchQuery) ||
        safeStringIncludes(c.delayReasons, searchQuery) ||
        safeStringIncludes(c.monthSection, searchQuery) ||
        // رقم وتاريخ كتاب الإحالة (اللجان الدائمية والقضايا المحالة)
        safeStringIncludes((c as any).referralNumber, searchQuery) ||
        safeStringIncludes((c as any).referralDate, searchQuery) ||
        safeStringIncludes((c as any).caseNumber, searchQuery) ||
        safeStringIncludes((c as any).caseDate, searchQuery) ||
        safeStringIncludes(extractReferralInfo(c).num, searchQuery) ||
        (Array.isArray((c as any).subCases) && (c as any).subCases.some((sc: any) =>
          safeStringIncludes(sc?.caseNumber, searchQuery) ||
          safeStringIncludes(sc?.referralNumber, searchQuery) ||
          safeStringIncludes(sc?.subject, searchQuery)
        ));

      if (!matchesSearch) return false;

      // فلتر الشيت المحدد
      if (activeSheetFilter !== 'all' && (c.sheetName || '').trim() !== activeSheetFilter) {
        return false;
      }

      const normStatus = normalizeStatus(c.status || c.statusRaw, c);
      const cat = c.category || '';
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.sheetName || '')).toLowerCase();

      // 2. فلتر الفئات الذكية للوحة المتابعة
      if (smartCategory === 'permanent') {
        if (!isPermanentCommitteeItem(c)) return false;
      } else if (smartCategory === 'investigative') {
        if (isPermanentCommitteeItem(c)) return false;
      } else if (smartCategory === 'integrity') {
        if (cat !== 'integrity' && !isIntegrityCase(c)) return false;
      } else if (smartCategory === 'shortages') {
        if (cat !== 'shortages' && !combined.includes('نقوص')) return false;
      } else if (smartCategory === 'transport') {
        if (cat !== 'transport' && !combined.includes('نقل')) return false;
      } else if (smartCategory === 'gprs') {
        if (cat !== 'gprs' && !combined.includes('gprs') && !combined.includes('تعقب')) return false;
      } else if (smartCategory === 'central_baghdad') {
        if (cat !== 'central_baghdad' && !combined.includes('مركزية') && !combined.includes('توزيع بغداد')) return false;
      } else if (smartCategory === 'completed') {
        if (normStatus !== 'منجز') return false;
      } else if (smartCategory === 'uncompleted') {
        if (normStatus === 'منجز' || normStatus === 'ملغاة') return false;
      } else if (smartCategory === 'pending_approval') {
        const isPending =
          normStatus.includes('مصادقة') ||
          Boolean(c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval);
        if (!isPending) return false;
      } else if (smartCategory === 'cancelled') {
        if (normStatus !== 'ملغاة') return false;
      }

      // 3. فلتر الحالة (يدعم الفلترة داخل الفئة المختارة مثل أوامر تحقيقية + قيد الإجراء)
      if (statusFilter === '__uncompleted__') {
        if (normStatus === 'منجز' || normStatus === 'ملغاة') return false;
      } else if (statusFilter === '__pending_approval__') {
        const isPending =
          normStatus.includes('مصادقة') ||
          Boolean(c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval);
        if (!isPending) return false;
      } else if (statusFilter !== 'all' && normStatus !== statusFilter) {
        return false;
      }

      // 4. فلتر الجهة / الفرع (المطابقة الذكية الشاملة)
      if (entityFilter !== 'all') {
        if (!matchesEntityFilter(c, entityFilter)) {
          return false;
        }
      }

      // 5. فلتر النوع
      if (typeFilter !== 'all' && String(c.type || '').trim() !== typeFilter) {
        return false;
      }

      // 6. فلتر قضايا النزاهة فقط
      if (onlyIntegrity && !isIntegrityCase(c)) {
        return false;
      }

      // 7. فلتر اللجان المتأخرة فقط
      if (onlyDelayed && normStatus !== 'متأخر') {
        return false;
      }

      return true;
    });
  }, [scopedCommittees, committeesViewMode, selectedYear, selectedMonthSection, selectedPermanentKey, searchQuery, activeSheetFilter, smartCategory, statusFilter, entityFilter, typeFilter, onlyIntegrity, onlyDelayed, isPermanentCommitteeItem, matchesEntityFilter]);

  // اللجان ضمن الفئة المختارة في الصف الأول (أوامر تحقيقية، دائمية، نزاهة، نقوصات...) لتحديث الصف الثاني والمخططات ديناميكياً
  const categoryScopedCommittees = useMemo(() => {
    const topCategories = new Set(['permanent', 'investigative', 'integrity', 'shortages', 'transport', 'gprs', 'central_baghdad']);
    return entityScopedCommittees.filter((c) => {
      if (activeSheetFilter !== 'all' && (c.sheetName || '').trim() !== activeSheetFilter) {
        return false;
      }
      if (!topCategories.has(smartCategory)) return true;
      const cat = c.category || '';
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.sheetName || '')).toLowerCase();
      if (smartCategory === 'permanent') return isPermanentCommitteeItem(c);
      if (smartCategory === 'investigative') return !isPermanentCommitteeItem(c);
      if (smartCategory === 'integrity') return cat === 'integrity' || isIntegrityCase(c);
      if (smartCategory === 'shortages') return cat === 'shortages' || combined.includes('نقوص');
      if (smartCategory === 'transport') return cat === 'transport' || combined.includes('نقل');
      if (smartCategory === 'gprs') return cat === 'gprs' || combined.includes('gprs') || combined.includes('تعقب');
      if (smartCategory === 'central_baghdad') return cat === 'central_baghdad' || combined.includes('مركزية') || combined.includes('توزيع بغداد');
      return true;
    });
  }, [entityScopedCommittees, activeSheetFilter, smartCategory, isPermanentCommitteeItem]);

  // إحصائيات عامة ذكية: الصف الأول يعرض إجمالي الفئات، والصف الثاني والمخططات والتنبيهات تتحدث فوراً حسب الفئة المختارة
  const stats = useMemo(() => {
    const total = entityScopedCommittees.length;
    const categoryTotal = categoryScopedCommittees.length;
    let permanent = 0;       // دائمية
    let investigative = 0;   // تحقيقية
    let integrity = 0;       // نزاهة
    let shortages = 0;       // نقوصات
    let transport = 0;       // نقل
    let gprs = 0;            // GPRS
    let centralBaghdad = 0;  // مركزية بغداد
    let completed = 0;       // منجزة
    let uncompleted = 0;     // غير منجزة
    let pendingApproval = 0; // قيد المصادقة
    let cancelled = 0;       // ملغاة
    let delayed = 0;         // متأخرة
    let inProgress = 0;      // مستمرة

    entityScopedCommittees.forEach((c) => {
      const cat = c.category || '';
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.sheetName || '')).toLowerCase();

      if (isPermanentCommitteeItem(c)) {
        permanent++;
      } else {
        investigative++;
      }
      if (cat === 'integrity' || isIntegrityCase(c)) integrity++;
      if (cat === 'shortages' || combined.includes('نقوص')) shortages++;
      if (cat === 'transport' || combined.includes('نقل')) transport++;
      if (cat === 'gprs' || combined.includes('gprs') || combined.includes('تعقب')) gprs++;
      if (cat === 'central_baghdad' || combined.includes('مركزية') || combined.includes('توزيع بغداد')) centralBaghdad++;
    });

    // حساب حالات الصف الثاني (منجزة / قيد الإجراء / متأخرة / قيد المصادقة / ملغاة) من الفئة المختارة حالياً
    categoryScopedCommittees.forEach((c) => {
      const s = normalizeStatus(c.status || c.statusRaw, c);
      if (s === 'منجز') {
        completed++;
      } else if (s === 'ملغاة') {
        cancelled++;
      } else {
        uncompleted++;
        if (s === 'متأخر') delayed++;
        else inProgress++;
      }

      const isPending =
        s.includes('مصادقة') ||
        Boolean(c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval);
      if (isPending) pendingApproval++;
    });

    return {
      total,
      categoryTotal,
      permanent,
      investigative,
      integrity,
      shortages,
      transport,
      gprs,
      centralBaghdad,
      completed,
      uncompleted,
      pendingApproval,
      cancelled,
      delayed,
      inProgress,
    };
  }, [entityScopedCommittees, categoryScopedCommittees, isPermanentCommitteeItem]);

  const pctBase = stats.categoryTotal || 0;
  const completedPct = useMemo(() => (pctBase ? Math.round((stats.completed / pctBase) * 100) : 0), [pctBase, stats.completed]);
  const uncompletedPct = useMemo(() => (pctBase ? Math.round((stats.uncompleted / pctBase) * 100) : 0), [pctBase, stats.uncompleted]);
  const delayedPct = useMemo(() => (pctBase ? Math.round((stats.delayed / pctBase) * 100) : 0), [pctBase, stats.delayed]);
  const pendingPct = useMemo(() => (pctBase ? Math.round((stats.pendingApproval / pctBase) * 100) : 0), [pctBase, stats.pendingApproval]);
  const cancelledPct = useMemo(() => (pctBase ? Math.round((stats.cancelled / pctBase) * 100) : 0), [pctBase, stats.cancelled]);

  // بيانات المخطط الدائري (ممحفظة لتفادي إعادة الحساب مع التغييرات غير المرتبطة)
  const statusPieData = useMemo(() => {
    return [
      { name: 'منجز (مكتمل)', value: stats.completed, color: '#10b981' },
      { name: 'مستمر (قيد التحقيق)', value: stats.inProgress, color: '#c9951a' },
      { name: 'متأخر (تجاوز المدة)', value: stats.delayed, color: '#ef4444' },
      { name: 'قيد المصادقة', value: stats.pendingApproval, color: '#23855c' },
      { name: 'ملغاة', value: stats.cancelled, color: '#64748b' },
    ].filter((x) => x.value > 0);
  }, [stats.completed, stats.inProgress, stats.delayed, stats.pendingApproval, stats.cancelled]);

  // بيانات الهيئات والأفرع الأكثر نشاطاً (تتحدث فوراً وفق الفئة والفلتر المختار)
  const topEntitiesList = useMemo(() => {
    const map: Record<string, { total: number; inProgress: number; completed: number; delayed: number }> = {};
    const listToScan = categoryScopedCommittees;

    listToScan.forEach((c) => {
      const entity = String(resolveCommitteeWorkplace(c) || 'مقر الشركة').trim();
      const cleanEntity = entity.replace('قسم التنسيق والمتابعة المركزي - ', '').replace('هيأة توزيع ', '');
      if (!map[cleanEntity]) {
        map[cleanEntity] = { total: 0, inProgress: 0, completed: 0, delayed: 0 };
      }
      map[cleanEntity].total++;
      const s = normalizeStatus(c.status || c.statusRaw, c);
      if (s === 'منجز') map[cleanEntity].completed++;
      else if (s === 'متأخر') map[cleanEntity].delayed++;
      else map[cleanEntity].inProgress++;
    });

    return Object.entries(map)
      .map(([name, data]) => ({
        name,
        total: data.total,
        inProgress: data.inProgress,
        completed: data.completed,
        delayed: data.delayed,
        compPct: data.total ? Math.round((data.completed / data.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [categoryScopedCommittees]);

  const topEntitiesBarData = useMemo(() => {
    return topEntitiesList.map((e) => ({
      name: e.name,
      'قيد الإجراء': e.inProgress + e.delayed,
      'منجز': e.completed,
    }));
  }, [topEntitiesList]);

  // ترقيم الصفحات
  const indexOfLastRow = currentPage * rowsPerPage;
  const indexOfFirstRow = indexOfLastRow - rowsPerPage;
  const currentRows = filteredCommittees.slice(indexOfFirstRow, indexOfLastRow);
  const totalPages = Math.max(1, Math.ceil(filteredCommittees.length / rowsPerPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, smartCategory, statusFilter, entityFilter, typeFilter, onlyIntegrity, onlyDelayed, rowsPerPage]);

  // مزامنة سجلات 2026 المعتمدة إلى Firestore دفعة واحدة
  const handleSyncSeedToFirestore = async () => {
    if (!canEditComms) {
      return globalShowAlert('عذراً، صلاحية تثبيت ومزامنة جدول 2026 محصورة بمسؤولي الشعبة والمخوّلين.', 'error');
    }

    globalShowConfirm(
      `سيتم تصفير القديم وتثبيت كافة سجلات اللجان الرسمية (${seedCommittees.length} لجنة معتمدة: 16 لجنة دائمية بـ 121 قضية + 75 أمراً إدارياً مدمج الأعضاء والقضايا) في قاعدة البيانات السحابية (Firestore) لتصبح دائمة ومطابقة تماماً لملفات الإكسل المعتمدة.\n\nهل تود المتابعة؟`,
      async () => {
        try {
          setIsSyncingSeed(true);
          let apiSuccess = false;
          try {
            const token = await auth.currentUser?.getIdToken();
            const res = await fetch('/api/admin/seed-committees', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
              },
            });
            const data = await res.json();
            if (data?.ok) {
              apiSuccess = true;
            }
          } catch (apiErr) {
            console.warn('API seed fallback to client batch:', apiErr);
          }

          if (!apiSuccess) {
            const oldSnap = await getDocs(collection(db, 'committees'));
            const delBatches: any[] = [];
            let currentDelBatch = writeBatch(db);
            let delCount = 0;

            for (const d of oldSnap.docs) {
              currentDelBatch.delete(d.ref);
              delCount++;
              if (delCount >= 450) {
                delBatches.push(currentDelBatch.commit());
                currentDelBatch = writeBatch(db);
                delCount = 0;
              }
            }
            if (delCount > 0) delBatches.push(currentDelBatch.commit());
            await Promise.all(delBatches);

            const addBatches: any[] = [];
            let currentAddBatch = writeBatch(db);
            let addCount = 0;

            for (const c of seedCommittees) {
              const docId = c.id ? String(c.id).trim() : doc(collection(db, 'committees')).id;
              const newRef = doc(db, 'committees', docId);
              const syncedFollowup = c.followupInquiries ?? (c as any).ourActions ?? '';
              const syncedResponse = c.headResponse ?? (c as any).responses ?? '';
              currentAddBatch.set(newRef, {
                ...c,
                id: docId,
                seedId: docId,
                followupInquiries: syncedFollowup,
                ourActions: syncedFollowup,
                headResponse: syncedResponse,
                responses: syncedResponse,
                isDeleted: false,
                updatedAt: new Date().toISOString(),
                importedAt: serverTimestamp(),
              });
              addCount++;
              if (addCount >= 450) {
                addBatches.push(currentAddBatch.commit());
                currentAddBatch = writeBatch(db);
                addCount = 0;
              }
            }
            if (addCount > 0) addBatches.push(currentAddBatch.commit());
            await Promise.all(addBatches);
          }

          const resetStamp = new Date().toISOString();
          await setDoc(doc(db, 'system_settings', 'deleted_committees'), { ids: [], resetAt: resetStamp, updatedAt: resetStamp }).catch(() => {});
          try { localStorage.setItem(DELETED_RESET_STORAGE_KEY, resetStamp); } catch {}
          setDeletedCommitteeIds([]);
          try {
            localStorage.removeItem(DELETED_COMMITTEES_STORAGE_KEY);
            localStorage.removeItem(STORAGE_CACHE_KEY);
            localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(seedCommittees));
          } catch {}

          setFirestoreCommittees(seedCommittees);
          showToast(`تم تصفير القديم وتثبيت (${seedCommittees.length}) لجنة معتمدة بنجاح تام!`, 'success');
        } catch (err) {
          console.error('Error syncing seed committees:', err);
          globalShowAlert('حدث خطأ أثناء مزامنة سجلات اللجان', 'error');
        } finally {
          setIsSyncingSeed(false);
        }
      }
    );
  };

  // دوال التصدير والطباعة المتزامنة مع التبويب النشط
  const handleSynchronizedPdfPrint = () => {
    let itemsToPrint = filteredCommittees;
    let title = '';
    let subtitle = '';

    if (committeesViewMode === 'investigative') {
      title = isUserRestrictedToEntity
        ? `موقف اللجان التحقيقية المؤقتة - ${userExternalEntity}`
        : selectedYear !== 'all'
        ? `موقف اللجان التحقيقية المؤقتة (الأوامر الإدارية لسنة ${selectedYear})`
        : 'موقف اللجان التحقيقية المؤقتة (الأوامر الإدارية لكافة السنوات)';
      subtitle = selectedMonthSection !== 'all'
        ? `اللجان والأوامر الإدارية الخاصة بشهر: ${selectedMonthSection} (${filteredCommittees.length} أمر إداري)`
        : isUserRestrictedToEntity
        ? `إجمالي اللجان التحقيقية الخاصة بـ (${userExternalEntity}) | عدد الأوامر: ${filteredCommittees.length}`
        : `إجمالي اللجان التحقيقية المؤقتة المعتمدة (${filteredCommittees.length} أمر إداري)`;
    } else if (committeesViewMode === 'permanent') {
      if (selectedPermanentKey === 'all') {
        title = isUserRestrictedToEntity
          ? `موقف اللجان التحقيقية الدائمية - ${userExternalEntity}`
          : 'موقف اللجان التحقيقية الدائمية - شركة توزيع المنتجات النفطية';
        subtitle = isUserRestrictedToEntity
          ? `اللجان التحقيقية الدائمية الخاصة بـ (${userExternalEntity}) وموقف قضاياها (${filteredCommittees.length} قضية)`
          : `كافة اللجان التحقيقية الدائمية الـ (16) في بغداد وموقف قضاياها (${filteredCommittees.length} قضية)`;
      } else {
        const activePerm = permanentCommitteesList.find((p) => p.key === selectedPermanentKey);
        title = activePerm
          ? (isUserRestrictedToEntity ? `موقف قضايا ${activePerm.title} - ${userExternalEntity}` : `موقف قضايا ${activePerm.title}`)
          : 'موقف اللجنة التحقيقية الدائمية';
        subtitle = activePerm
          ? `أمر التشكيل: ${activePerm.orderNo} | رئيس اللجنة: ${activePerm.headName} | عدد القضايا: ${activePerm.cases.length}`
          : '';
        if (activePerm) itemsToPrint = activePerm.cases;
      }
    } else {
      title = isUserRestrictedToEntity
        ? `السجل الموحد للجان والتحقيقات - ${userExternalEntity}`
        : 'السجل المركزي الموحد للجان التحقيقية والدائمية';
      subtitle = isUserRestrictedToEntity
        ? `موقف تفصيلي موحد لكافة اللجان والقضايا الخاصة بـ (${userExternalEntity}) | عدد السجلات: ${filteredCommittees.length}`
        : `موقف تفصيلي موحد لكافة اللجان والقضايا (${filteredCommittees.length} لجنة وقضية)`;
    }

    const activePerm = committeesViewMode === 'permanent' && selectedPermanentKey !== 'all'
      ? permanentCommitteesList.find((p) => p.key === selectedPermanentKey)
      : undefined;

    printSynchronizedPdfReport(itemsToPrint, {
      mode: committeesViewMode,
      title,
      subtitle,
      entity: isUserRestrictedToEntity ? userExternalEntity : undefined,
      filterPeriod: selectedMonthSection !== 'all' ? selectedMonthSection : undefined,
      permanentData: activePerm ? {
        title: activePerm.title,
        headName: activePerm.headName,
        orderNo: activePerm.orderNo,
        orderDate: activePerm.orderDate,
        entity: activePerm.entity,
        members: activePerm.members,
      } : undefined,
    });
  };

  // جلب مرفقات أوامر التشكيل وكتب الإحالة تلقائياً بتدقيق ذكي (رقم الأمر + رئيس اللجنة + أوليات الموضوع + التاريخ) من البريد الوارد الحي وأرشيف اللوجستية
  useEffect(() => {
    if (isUserRestrictedToEntity) return;
    const numsToCheck = new Set<string>();
    const committeeDescriptors: Array<{
      id: string;
      orderNo: string;
      orderDate: string;
      chair: string;
      subject: string;
      referralNo: string;
    }> = [];

    const collect = (list: CommitteeItem[]) => {
      list.forEach((c) => {
        const orderNo = extractCoreOrderNo(c.orderNumber || c.adminOrderNumber || c.adminOrderNumberAndDate);
        const ref = extractReferralInfo(c);
        const refNo = extractCoreOrderNo(ref.num);
        const rowId = String(c.id || '');
        if (rowId && !checkedCommitteeIdsRef.current.has(rowId) && (orderNo || refNo)) {
          checkedCommitteeIdsRef.current.add(rowId);
          committeeDescriptors.push({
            id: rowId,
            orderNo,
            orderDate: String(c.orderDate || c.adminOrderDate || '').trim(),
            chair: extractCommitteeChairName(c),
            subject: String(c.subject || c.name || c.referralBook || '').trim(),
            referralNo: refNo,
          });
        }
        if (refNo && !checkedOrderNosRef.current.has(refNo)) numsToCheck.add(refNo);
      });
    };
    collect(filteredCommittees);
    collect(allCommittees);
    permanentCommitteesList.forEach((g) => {
      const gn = extractCoreOrderNo(g.orderNo);
      if (gn && !checkedOrderNosRef.current.has(gn)) numsToCheck.add(gn);
      if (Array.isArray(g.cases)) collect(g.cases);
    });
    if (numsToCheck.size === 0 && committeeDescriptors.length === 0) return;

    const allNums = Array.from(numsToCheck);
    allNums.forEach((n) => checkedOrderNosRef.current.add(n));

    const STOPWORDS = new Set([
      'في', 'من', 'على', 'الى', 'إلى', 'عن', 'مع', 'او', 'أو', 'ان', 'أن', 'لا', 'ما',
      'حول', 'بشأن', 'بشان', 'بخصوص', 'لجنة', 'لجنه', 'تحقيقية', 'تحقيقيه', 'تشكيل',
      'امر', 'أمر', 'اداري', 'إداري', 'كتاب', 'الكتاب', 'رقم', 'العدد', 'ذات', 'بتاريخ',
      'للوقوف', 'اسباب', 'أسباب', 'موضوع', 'شركة', 'شركه', 'قسم', 'شعبة', 'شعبه', 'فرع',
      'هيئة', 'هيأه', 'هياه', 'توزيع', 'المنتجات', 'النفطية', 'جاء', 'بمطالعة', 'قرار', 'مجلس', 'ادارة',
    ]);
    const getSubjTokens = (s: string) =>
      Array.from(
        new Set(
          normMatchAr(s)
            .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
        )
      ).slice(0, 18);
    const getChairTokens = (s: string) =>
      normMatchAr(s)
        .replace(/[^\u0621-\u064A\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !['رئيس', 'اللجنة', 'اللجنه', 'السيد', 'السيدة', 'المهندس', 'الدكتور', 'عضو', 'مدير', 'اقدم'].includes(w))
        .slice(0, 4);
    const getYear = (raw: string) => {
      const s = normMatchAr(raw);
      const m4 = s.match(/(20[12]\d)/);
      if (m4) return Number(m4[1]);
      const m2 = s.match(/^\d{1,2}[\/\-]\d{1,2}[\/\-](\d{2})$/);
      return m2 ? 2000 + Number(m2[1]) : 0;
    };

    let cancelled = false;
    (async () => {
      try {
        const nextOrderEntries: Record<string, { url: string; downloadUrl: string; label: string; type: string; fileName?: string; subject?: string; bookDate?: string; bookNo?: string; verifiedBy?: string[]; matchScore?: number }> = {};
        const nextCommitteeEntries: Record<string, { url: string; downloadUrl: string; label: string; type: string; fileName?: string; subject?: string; bookDate?: string; bookNo?: string; verifiedBy?: string[]; matchScore?: number }> = {};

        // 1) مطابقة ذكية ومدقّقة في أرشيف شعبة اللوجستية (POST /api/archives/logistics/search) حسب رقم الأمر + رئيس اللجنة + أوليات الموضوع + التاريخ
        for (let i = 0; i < committeeDescriptors.length; i += 250) {
          if (cancelled) return;
          const chunk = committeeDescriptors.slice(i, i + 250);
          const res = await fetch('/api/archives/logistics/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: chunk }),
          }).catch(() => null);
          if (res && res.ok) {
            const data = await res.json();
            const matches = data?.matches || {};
            Object.keys(matches).forEach((cid) => {
              const m = matches[cid];
              if (!m?.filePath) return;
              const p = new URLSearchParams();
              p.set('path', m.filePath);
              if (m.fileName) p.set('name', m.fileName);
              const url = `/api/archives/logistics/file?${p.toString()}`;
              p.set('download', '1');
              const downloadUrl = `/api/archives/logistics/file?${p.toString()}`;
              nextCommitteeEntries[cid] = {
                url,
                downloadUrl,
                label: m.type === 'outgoing' ? 'كتاب الصادر' : 'كتاب الوارد',
                type: m.type,
                fileName: m.fileName,
                subject: m.subject,
                bookDate: m.bookDate,
                bookNo: m.bookNo,
                verifiedBy: Array.isArray(m.verifiedBy) ? m.verifiedBy : undefined,
                matchScore: Number(m.matchScore || 0),
              };
            });
          }
        }

        // 2) مطابقة ذكية ومدقّقة أيضاً في البريد الحي (admin_mail + branch_mail) لكتب 2026 الحديثة والكتب غير المؤرشفة
        const livePool = await ensureLiveMailPool();
        if (!cancelled && livePool.length > 0) {
          for (const desc of committeeDescriptors) {
            const targetCore = normMatchAr(desc.orderNo).replace(/^0+(?=\d)/, '');
            const refCore = normMatchAr(desc.referralNo).replace(/^0+(?=\d)/, '');
            const chairTokens = getChairTokens(desc.chair);
            const subjTokens = getSubjTokens(desc.subject);
            const targetYear = getYear(desc.orderDate);

            let bestLive: { item: (typeof livePool)[number]; score: number; verified: string[] } | null = null;

            for (const m of livePool) {
              const segs = m.bookNoCore.split(/[\/\-\\\s]+/).map((s: string) => s.replace(/^0+(?=\d)/, ''));
              const hasBookNo = Boolean(targetCore && (m.bookNoCore === targetCore || segs.includes(targetCore)));
              const chairHits = chairTokens.length >= 2 ? chairTokens.filter((t) => m.haystack.includes(t)).length : 0;
              if (!hasBookNo && chairHits < 2) continue;

              let score = 0;
              const verified: string[] = [];
              if (hasBookNo) {
                score += 60;
                verified.push('رقم الأمر');
              }
              if (chairHits >= 2) {
                score += 40 + Math.min(10, (chairHits - 2) * 5);
                verified.push('رئيس اللجنة');
              }
              if (refCore && refCore.length >= 2 && m.haystack.includes(refCore)) {
                score += 25;
                verified.push('رقم الإحالة');
              }
              if (subjTokens.length > 0) {
                const subjHits = subjTokens.filter((t) => m.haystack.includes(t)).length;
                if (subjHits >= 2) {
                  score += Math.min(35, subjHits * 7);
                  verified.push('أوليات الموضوع');
                } else if (subjHits === 1) {
                  score += 5;
                }
              }
              if (targetYear > 0 && m.year > 0) {
                if (targetYear === m.year) {
                  score += 12;
                  verified.push('السنة');
                } else if (Math.abs(targetYear - m.year) >= 1) {
                  score -= 30;
                }
              }
              if (m.type === 'incoming') score += 6;

              const accepted = hasBookNo ? score >= 50 : score >= 70 && verified.includes('رئيس اللجنة');
              if (!accepted) continue;

              if (!bestLive || score > bestLive.score) {
                bestLive = { item: m, score, verified };
              }
            }

            if (bestLive) {
              const existing = nextCommitteeEntries[desc.id];
              if (!existing || bestLive.score > (existing.matchScore || 0)) {
                nextCommitteeEntries[desc.id] = {
                  url: bestLive.item.url,
                  downloadUrl: bestLive.item.url,
                  label: bestLive.item.label,
                  type: bestLive.item.type,
                  subject: bestLive.item.subject,
                  bookDate: bestLive.item.bookDate,
                  bookNo: bestLive.item.bookNo || desc.orderNo,
                  verifiedBy: bestLive.verified,
                  matchScore: bestLive.score,
                };
              }
            }
          }
        }

        // 3) البحث الدفعي لبقية أرقام أوامر اللجان الدائمية وكتب الإحالة (orderAttachmentsMap)
        for (let i = 0; i < allNums.length; i += 400) {
          if (cancelled) return;
          const chunk = allNums.slice(i, i + 400);
          const res = await fetch(`/api/archives/logistics/search?bookNos=${encodeURIComponent(chunk.join(','))}`);
          if (res.ok) {
            const data = await res.json();
            const matches = data?.matches || {};
            Object.keys(matches).forEach((k) => {
              const m = matches[k];
              if (!m?.filePath) return;
              const p = new URLSearchParams();
              p.set('path', m.filePath);
              if (m.fileName) p.set('name', m.fileName);
              const url = `/api/archives/logistics/file?${p.toString()}`;
              p.set('download', '1');
              const downloadUrl = `/api/archives/logistics/file?${p.toString()}`;
              nextOrderEntries[k] = {
                url,
                downloadUrl,
                label: m.type === 'outgoing' ? 'كتاب الصادر' : 'كتاب الوارد',
                type: m.type,
                fileName: m.fileName,
                subject: m.subject,
                bookDate: m.bookDate,
                bookNo: m.bookNo || k,
              };
            });
          }
        }

        const missingNums = allNums.filter((n) => !nextOrderEntries[n]);
        if (missingNums.length > 0 && !cancelled && livePool.length > 0) {
          const missingSet = new Set(missingNums);
          for (const m of livePool) {
            if (!m.bookNoCore || !missingSet.has(m.bookNoCore) || nextOrderEntries[m.bookNoCore]) continue;
            nextOrderEntries[m.bookNoCore] = {
              url: m.url,
              downloadUrl: m.url,
              label: m.label,
              type: m.type,
              subject: m.subject,
              bookDate: m.bookDate,
              bookNo: m.bookNo || m.bookNoCore,
            };
          }
        }

        if (!cancelled && Object.keys(nextCommitteeEntries).length > 0) {
          setCommitteeAttachmentsMap((prev) => ({ ...prev, ...nextCommitteeEntries }));
        }
        if (!cancelled && Object.keys(nextOrderEntries).length > 0) {
          setOrderAttachmentsMap((prev) => ({ ...prev, ...nextOrderEntries }));
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [filteredCommittees, allCommittees, permanentCommitteesList, isUserRestrictedToEntity, extractCoreOrderNo, extractCommitteeChairName, ensureLiveMailPool, normMatchAr]);

  const handleSynchronizedExcelExport = () => {
    let itemsToExport = filteredCommittees;
    let tabTitle = '';

    if (committeesViewMode === 'investigative') {
      tabTitle = selectedMonthSection !== 'all'
        ? `لجان مؤقتة - ${selectedMonthSection}`
        : selectedYear !== 'all'
        ? `الأوامر الإدارية المؤقتة ${selectedYear}`
        : 'الأوامر الإدارية المؤقتة';
    } else if (committeesViewMode === 'permanent') {
      if (selectedPermanentKey === 'all') {
        tabTitle = 'كافة اللجان الدائمية';
      } else {
        const activePerm = permanentCommitteesList.find((p) => p.key === selectedPermanentKey);
        tabTitle = activePerm?.title || 'اللجنة الدائمية';
        if (activePerm) itemsToExport = activePerm.cases;
      }
    } else {
      tabTitle = 'السجل المركزي الموحد';
    }

    if (entityFilter !== 'all') {
      tabTitle = `${tabTitle} (${entityFilter})`;
    } else if (isUserRestrictedToEntity && userExternalEntity) {
      tabTitle = `${tabTitle} (${userExternalEntity})`;
    }

    exportCurrentTabCommitteesXlsx(itemsToExport, tabTitle);
  };

  // استيراد وفحص وتدقيق شيت إكسل ذكي (Smart Audit & Verification)
  const handleImportExcel = async (file: File) => {
    try {
      setIsSyncingSeed(true);
      const items = await parseCommitteesExcelFile(file);
      if (!items || !items.length) {
        setIsSyncingSeed(false);
        return globalShowAlert('لم يتم العثور على سجلات لجان مطابقة في الملف المرفق', 'error');
      }

      // جلب السجلات الحالية من قاعدة البيانات وقائمة الذاكرة
      const oldSnap = await getDocs(collection(db, 'committees'));
      let existingDocs: Array<{ id: string; ref: any; data: CommitteeItem; virtual?: boolean }> = oldSnap.docs
        .map((d) => ({
          id: d.id,
          ref: d.ref,
          data: d.data() as CommitteeItem,
        }))
        // إذا كان المستخدم محصوراً بفرع/جهة: تُطابق بيانات الإكسل مع سجلات فرعه فقط لمنع التعديل على قضايا فرع آخر أو مقر الشركة
        .filter((d) => !isUserRestrictedToEntity || userExternalEntities.some((e) => matchesEntityFilter(d.data, e)) || isItemAccessibleToUser(d.data));

      // القضايا المعروضة غير المحفوظة بعد في قاعدة البيانات (مثل قضايا اللجان الدائمية الأصلية) تدخل في المطابقة
      // حتى يُحدَّث سجلها نفسه بدل إضافة نسخة جديدة مكررة
      {
        const inDb = new Set(existingDocs.map((d) => String(d.id)));
        const candidateList = isUserRestrictedToEntity ? scopedCommittees : allCommittees;
        candidateList.forEach((c) => {
          const id = String(c.id || (c as any).seedId || '').trim();
          if (!id || inDb.has(id)) return;
          inDb.add(id);
          existingDocs.push({ id, ref: doc(db, 'committees', id), data: c, virtual: true });
        });
      }

      const cleanDigits = (val: any) => String(val || '').replace(/\D+/g, '');
      const cleanText = (val: any) =>
        String(val || '')
          .trim()
          .toLowerCase()
          .replace(/[\s\-_/\\,،.]+/g, ' ');

      // قضايا اللجان الدائمية تشترك برقم أمر اللجنة نفسه، فلا تُطابق برقم الأمر بل باللجنة + الموضوع (أو رقم الإحالة)
      const permBaseKey = (x: any): string => {
        const k = resolveCanonicalPermanentKey(x) || normalizePermanentKey(x?.permanentKey, x) || '';
        return parseBranchPermKey(k)?.baseKey || k;
      };
      const isPermItem = (x: any) => Boolean(x && x.isTemporary !== true && permBaseKey(x));
      const subjKey = (v: any) => cleanText(v).replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
      const refNum = (x: any) => {
        const r = extractReferralInfo(x);
        const n = cleanDigits(r.num);
        const ord = cleanDigits(x?.orderNumber || x?.adminOrderNumber);
        return n && n.length >= 2 && n !== ord ? n : '';
      };
      const permPool = new Map<string, Array<(typeof existingDocs)[0]>>();
      const usedPermIds = new Set<string>();

      const byOrderNum = new Map<string, Array<(typeof existingDocs)[0]>>();
      const bySeq = new Map<number, (typeof existingDocs)[0]>();
      const bySubject = new Map<string, Array<(typeof existingDocs)[0]>>();

      let maxSeq = 0;
      for (const item of existingDocs) {
        const s = Number(item.data.seq);
        if (s > maxSeq) maxSeq = s;
        if (s > 0) bySeq.set(s, item);

        const oNum = cleanDigits(item.data.orderNumber || item.data.adminOrderNumber || item.data.adminOrderNumberAndDate);
        if (oNum && oNum.length >= 2) {
          if (!byOrderNum.has(oNum)) byOrderNum.set(oNum, []);
          byOrderNum.get(oNum)!.push(item);
        }

        const subj = cleanText(item.data.subject);
        if (subj && subj.length >= 8) {
          if (!bySubject.has(subj)) bySubject.set(subj, []);
          bySubject.get(subj)!.push(item);
        }

        if (isPermItem(item.data)) {
          const pk = permBaseKey(item.data);
          if (!permPool.has(pk)) permPool.set(pk, []);
          permPool.get(pk)!.push(item);
        }
      }

      const findPermMatch = (imp: any): (typeof existingDocs)[0] | null => {
        const pool = (permPool.get(permBaseKey(imp)) || []).filter((d) => !usedPermIds.has(d.id));
        if (!pool.length) return null;
        const s = subjKey(imp.subject || imp.name);
        // 1) نفس الموضوع
        let hit = s ? pool.find((d) => subjKey(d.data.subject || d.data.name) === s) : undefined;
        // 2) نفس رقم كتاب الإحالة
        if (!hit) {
          const rn = refNum(imp);
          if (rn) hit = pool.find((d) => refNum(d.data) === rn);
        }
        // 3) بداية الموضوع متطابقة (تعديل طفيف في نص الموضوع)
        if (!hit && s && s.length >= 20) {
          const head = s.slice(0, 40);
          hit = pool.find((d) => {
            const ds = subjKey(d.data.subject || d.data.name);
            return ds.length >= 20 && (ds.startsWith(head) || s.startsWith(ds.slice(0, 40)));
          });
        }
        // 4) القضية نفسها مسجلة في لجنة دائمية أخرى (نُقلت في ملف الإكسل): تُحدَّث وتنتقل للجنة الواردة في الملف
        if (!hit && s && s.length >= 12) {
          const allLists = Array.from(permPool.values());
          for (const list of allLists) {
            hit = list.find((d) => !usedPermIds.has(d.id) && subjKey(d.data.subject || d.data.name) === s);
            if (hit) break;
          }
        }
        if (hit) usedPermIds.add(hit.id);
        return hit || null;
      };

      // دمج أسطر الإكسل المرفوع للجان المؤقتة فقط عند تطابق (رقم الأمر الإداري + التاريخ + اسم رئيس اللجنة)
      // أما إذا اختلف رئيس اللجنة ضمن نفس الأمر الإداري والتاريخ فتبقى كل لجنة مستقلة ولا تُدمج
      const mergeTempRowIntoMaster = (master: CommitteeItem, incoming: CommitteeItem) => {
        if (incoming.headAndMembers) {
          if (!master.headAndMembers) {
            master.headAndMembers = incoming.headAndMembers;
          } else if (!master.headAndMembers.includes(incoming.headAndMembers)) {
            master.headAndMembers = `${master.headAndMembers}\n${incoming.headAndMembers}`;
          }
        }
        const mergeLineField = (field: 'followupInquiries' | 'headResponse' | 'notes' | 'legalRecommendations' | 'dgApproval' | 'orderIssued') => {
          const incVal = String(incoming[field] || '').trim();
          if (!incVal) return;
          const curVal = String(master[field] || '').trim();
          if (!curVal) {
            master[field] = incVal;
          } else if (!curVal.includes(incVal)) {
            master[field] = `${curVal}\n${incVal}`;
          }
        };
        mergeLineField('followupInquiries');
        mergeLineField('headResponse');
        mergeLineField('notes');
        mergeLineField('legalRecommendations');
        mergeLineField('dgApproval');
        mergeLineField('orderIssued');
        if (!master.workplace && incoming.workplace) master.workplace = incoming.workplace;

        if (incoming.subject && incoming.subject !== master.subject) {
          master.subCases = master.subCases || [];
          const exists = master.subCases.some((sc) => sc.subject === incoming.subject);
          if (!exists) {
            master.subCases.push({
              id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              caseNumber: incoming.orderNumber || master.orderNumber || '',
              caseDate: incoming.orderDate || master.orderDate || '',
              subject: incoming.subject,
              status: incoming.status || 'مستمر',
              entity: getSafeWorkplace(incoming) || master.workplace,
              notes: incoming.notes || '',
              followup: incoming.followupInquiries || '',
              response: incoming.headResponse || '',
              legalRecommendations: incoming.legalRecommendations || '',
              dgApproval: incoming.dgApproval || '',
            });
          }
        }
      };

      const preGroupedItems: CommitteeItem[] = [];
      const itemGroupMap = new Map<string, CommitteeItem>();

      for (const rawItem of items) {
        const ordDigits = cleanDigits(rawItem.orderNumber || rawItem.adminOrderNumber || rawItem.adminOrderNumberAndDate);
        const ordDtKey = normalizeTempOrderDateKey(rawItem.orderDate || rawItem.adminOrderDate || '');
        const headKey = getNormalizedTempHeadKey(rawItem);
        const isPerm = Boolean(rawItem.isPermanent || rawItem.permanentKey || (rawItem.sheetName && rawItem.sheetName !== 'ورقة1' && !rawItem.sheetName.includes('الاوامر')));

        if (!isPerm && ordDigits && ordDigits.length >= 2 && headKey) {
          const groupKey = `${ordDigits}___${ordDtKey}___${headKey}`;
          if (itemGroupMap.has(groupKey)) {
            mergeTempRowIntoMaster(itemGroupMap.get(groupKey)!, rawItem);
            continue;
          } else {
            itemGroupMap.set(groupKey, rawItem);
            preGroupedItems.push(rawItem);
            continue;
          }
        }
        preGroupedItems.push(rawItem);
      }

      const diffList: Array<{
        seq: number | string;
        name: string;
        orderNum: string;
        subject: string;
        ref: any;
        docId: string;
        changes: Array<{ field: string; label: string; oldVal: string; newVal: string }>;
        updates: Record<string, any>;
        baseData?: Record<string, any>;
      }> = [];

      const toInsert: CommitteeItem[] = [];
      let unchangedCount = 0;
      const matchedDocIds = new Set<string>();

      const FIELD_LABELS: Record<string, string> = {
        orderIssued: 'أمر التوصيات',
        legalRecommendations: 'رفع التوصيات للقانونية',
        dgApproval: 'المصادقة',
        followupInquiries: 'إجراءاتنا',
        headResponse: 'إجابة رئيس اللجنة',
        status: 'حالة اللجنة',
        notes: 'ملاحظات',
        headAndMembers: 'الرئيس والأعضاء',
        headName: 'اسم رئيس اللجنة',
        orderNumber: 'رقم الأمر',
        orderDate: 'تاريخ الأمر',
        subject: 'الموضوع',
        name: 'اسم اللجنة',
        workplace: 'الهيأة / الفرع',
        monthSection: 'الفترة / الشهر',
        permanentKey: 'اللجنة الدائمية',
        permanentTitle: 'اسم اللجنة الدائمية',
      };

      for (const item of preGroupedItems) {
        let matched: (typeof existingDocs)[0] | null = null;
        const impOrderDigits = cleanDigits(item.orderNumber || item.adminOrderNumber || item.adminOrderNumberAndDate);
        const impOrderDtKey = normalizeTempOrderDateKey(item.orderDate || item.adminOrderDate || '');
        const impHeadKey = getNormalizedTempHeadKey(item);
        const itemIsPerm = isPermItem(item);

        if (itemIsPerm) {
          matched = findPermMatch(item);
        } else if (impOrderDigits && impOrderDigits.length >= 2) {
          const candidates = (byOrderNum.get(impOrderDigits) || []).filter((c) => !isPermItem(c.data));
          if (candidates.length > 0) {
            // في اللجان المؤقتة: نفس رقم الأمر والتاريخ مع اختلاف رئيس اللجنة لا يُعتبر تكراراً
            // نطابق فقط عند تطابق رقم الأمر + التاريخ (إن وُجد) + اسم رئيس اللجنة
            matched =
              candidates.find((c) => {
                const candDtKey = normalizeTempOrderDateKey(c.data.orderDate || c.data.adminOrderDate || '');
                const dateMatches = !impOrderDtKey || !candDtKey || impOrderDtKey === candDtKey;
                if (!dateMatches) return false;
                const candHeadKey = getNormalizedTempHeadKey(c.data);
                if (impHeadKey && candHeadKey) {
                  return impHeadKey === candHeadKey;
                }
                return !impHeadKey && !candHeadKey;
              }) || null;
          }
        }

        if (!matched && !itemIsPerm && item.seq && Number(item.seq) > 0) {
          const candidate = bySeq.get(Number(item.seq));
          if (candidate && !isPermItem(candidate.data)) {
            const candHeadKey = getNormalizedTempHeadKey(candidate.data);
            const candOrdDigits = cleanDigits(candidate.data.orderNumber || candidate.data.adminOrderNumber || candidate.data.adminOrderNumberAndDate);
            const headConflict = Boolean(impHeadKey && candHeadKey && impHeadKey !== candHeadKey);
            const orderConflict = Boolean(impOrderDigits && candOrdDigits && impOrderDigits !== candOrdDigits);
            if (!headConflict && !orderConflict) {
              matched = candidate;
            }
          }
        }

        if (!matched && !itemIsPerm && item.subject) {
          const impSubj = cleanText(item.subject);
          if (impSubj.length >= 8) {
            const candidates = (bySubject.get(impSubj) || []).filter((c) => !isPermItem(c.data));
            matched =
              candidates.find((c) => {
                const candHeadKey = getNormalizedTempHeadKey(c.data);
                return !impHeadKey || !candHeadKey || impHeadKey === candHeadKey;
              }) || null;
          }
        }

        if (matched) {
          // فحص أمان الصلاحيات: إذا كان المستخدم محصوراً بفرع، نتأكد أن السجل يخص فرعه أو قام بإدخاله
          if (isUserRestrictedToEntity && !isItemAccessibleToUser(matched.data)) {
            toInsert.push({
              ...item,
              workplace: userExternalEntity || getSafeWorkplace(item),
              createdBy: user?.uid || currentDataEntrantName,
              createdByName: currentDataEntrantName,
              userEmail: user?.email || '',
            });
            continue;
          }

          matchedDocIds.add(matched.id);
          const changes: Array<{ field: string; label: string; oldVal: string; newVal: string }> = [];
          const updates: Record<string, any> = {};

          const checkField = (field: keyof CommitteeItem) => {
            const newVal = item[field];
            if (newVal === undefined || newVal === null) return;
            const newStr = String(newVal).trim();
            if (!newStr) return;
            const oldStr = String((matched!.data as any)[field] || '').trim();
            if (newStr !== oldStr) {
              updates[field] = newStr;
              changes.push({
                field: String(field),
                label: FIELD_LABELS[String(field)] || String(field),
                oldVal: oldStr || '—',
                newVal: newStr,
              });
            }
          };

          checkField('orderIssued');
          checkField('legalRecommendations');
          checkField('dgApproval');
          checkField('followupInquiries');
          checkField('headResponse');
          checkField('status');
          checkField('notes');
          checkField('headAndMembers');
          checkField('headName');
          checkField('orderNumber');
          checkField('orderDate');
          checkField('subject');
          checkField('monthSection');
          if (!itemIsPerm) {
            checkField('permanentKey');
            checkField('permanentTitle');
          } else if (permBaseKey(matched.data) !== permBaseKey(item)) {
            // ملف الإكسل يضع القضية في لجنة دائمية أخرى: تُنقل إليها (الملف هو المرجع الأحدث)
            const newKey = permBaseKey(item);
            const newTitle = getCanonicalPermanentTitle(newKey) || item.permanentTitle || '';
            updates.permanentKey = newKey;
            updates.permanentTitle = newTitle;
            updates.sheetName = getCanonicalPermanentSheet(newKey) || item.sheetName || '';
            updates._manuallyAssignedPermKey = newKey;
            updates.isManuallyTransferred = true;
            changes.push({
              field: 'permanentKey',
              label: 'اللجنة الدائمية',
              oldVal: getCanonicalPermanentTitle(permBaseKey(matched.data)) || permBaseKey(matched.data) || '—',
              newVal: newTitle || newKey,
            });
          }

          const safeItemWp = itemIsPerm ? '' : getSafeWorkplace(item);
          const safeMatchedWp = getSafeWorkplace(matched.data);
          if (safeItemWp && safeItemWp !== safeMatchedWp) {
            updates.workplace = safeItemWp;
            changes.push({
              field: 'workplace',
              label: 'الهيأة أو الفرع',
              oldVal: safeMatchedWp || '—',
              newVal: safeItemWp,
            });
          }

          // دمج القضايا المشتقة الإضافية ضمن السلايد بدلاً من فصلها
          const existingSubs = Array.isArray(matched.data.subCases) ? [...matched.data.subCases] : [];
          const incomingSubs = Array.isArray(item.subCases) ? item.subCases : [];
          let subsChanged = false;

          for (const inc of incomingSubs) {
            if (!existingSubs.some((s) => s.subject === inc.subject)) {
              existingSubs.push(inc);
              subsChanged = true;
            }
          }

          if (!itemIsPerm && item.subject && cleanText(item.subject) !== cleanText(matched.data.subject)) {
            if (!existingSubs.some((s) => cleanText(s.subject) === cleanText(item.subject))) {
              existingSubs.push({
                id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                caseNumber: item.orderNumber || matched.data.orderNumber || '',
                caseDate: item.orderDate || matched.data.orderDate || '',
                subject: item.subject,
                status: item.status || 'مستمر',
                entity: getSafeWorkplace(item) || matched.data.workplace,
                notes: item.notes || '',
                followup: item.followupInquiries || '',
                response: item.headResponse || '',
                legalRecommendations: item.legalRecommendations || '',
                dgApproval: item.dgApproval || '',
              });
              subsChanged = true;
            }
          }

          if (subsChanged) {
            updates.subCases = existingSubs;
            changes.push({
              field: 'subCases',
              label: 'القضايا المشتقة المدمجة بالسلايد',
              oldVal: `${matched.data.subCases?.length || 0} قضايا`,
              newVal: `${existingSubs.length} قضايا مشتقة ضمن السلايد`,
            });
          }

          if (changes.length > 0) {
            diffList.push({
              seq: matched.data.seq || item.seq || 0,
              name: matched.data.name || item.name || matched.data.subject || '',
              orderNum: matched.data.orderNumber || item.orderNumber || '-',
              subject: matched.data.subject || item.subject || '',
              ref: matched.ref,
              docId: matched.id,
              changes,
              updates,
              // قضية معروضة غير محفوظة في قاعدة البيانات بعد: تُحفظ كاملة مع التحديث
              baseData: matched.virtual ? (() => {
                const { ref: _r, ...rest } = matched!.data as any;
                return JSON.parse(JSON.stringify(rest));
              })() : undefined,
            });
          } else {
            unchangedCount++;
          }
        } else {
          // منع تكرار نفس (الأمر الإداري + التاريخ + اسم رئيس اللجنة) ضمن السجلات الجديدة المضافة للجان المؤقتة فقط
          const ordDigits = cleanDigits(item.orderNumber || item.adminOrderNumber || item.adminOrderNumberAndDate);
          const ordDtKey = normalizeTempOrderDateKey(item.orderDate || item.adminOrderDate || '');
          const itemHeadKey = getNormalizedTempHeadKey(item);
          const dupInToInsert =
            !itemIsPerm && ordDigits && ordDigits.length >= 2 && itemHeadKey
              ? toInsert.find(
                  (ti) =>
                    !isPermItem(ti) &&
                    cleanDigits(ti.orderNumber || ti.adminOrderNumber) === ordDigits &&
                    normalizeTempOrderDateKey(ti.orderDate || ti.adminOrderDate || '') === ordDtKey &&
                    getNormalizedTempHeadKey(ti) === itemHeadKey
                )
              : null;

          if (dupInToInsert) {
            mergeTempRowIntoMaster(dupInToInsert, item);
          } else {
            const rawWp = getSafeWorkplace(item);
            const assignedWp = isUserRestrictedToEntity 
              ? (userExternalEntity || rawWp) 
              : (rawWp || (isDivisionView && divisionBranches[0] ? (divisionBranches[0].startsWith('فرع') ? divisionBranches[0] : `فرع ${divisionBranches[0]}`) : 'مقر الشركة'));
            const divKey = getDivisionKeyFromWorkplace(assignedWp);
            const divFullName = DIVISION_BRANCH_MAP[divKey]?.divisionName || '';
            let scopedPermKey = item.permanentKey || '';
            if (
              isUserRestrictedToEntity &&
              userExternalEntity &&
              !isHqEntity(userExternalEntity) &&
              scopedPermKey &&
              PERM_COMMITTEE_DEFINITIONS.some((d) => d.key === scopedPermKey && d.key !== 'perm_shortage_basra')
            ) {
              scopedPermKey = makeBranchPermKey(userExternalEntity, scopedPermKey);
            }

            toInsert.push({
              ...item,
              permanentKey: scopedPermKey,
              workplace: assignedWp,
              ownerEntity: assignedWp,
              enteredByEntity: isUserRestrictedToEntity ? userExternalEntity : '',
              enteredByRestrictedEntity: isUserRestrictedToEntity,
              division: divKey,
              divisionName: divFullName,
              createdBy: user?.uid || currentDataEntrantName,
              createdByName: currentDataEntrantName,
              userEmail: user?.email || '',
            });
          }
        }
      }

      setIsSyncingSeed(false);

      // فتح نافذة التدقيق الذكية التفصيلية (Smart Audit Modal)
      setExcelAuditResult({
        fileName: file.name,
        totalParsed: items.length,
        diffList,
        toInsert,
        unchangedCount,
        untouchedCount: existingDocs.length - matchedDocIds.size,
        maxSeq,
      });
      setShowAuditDiffModal(true);

    } catch (e: any) {
      console.error(e);
      globalShowAlert(`تعذر قراءة أو تدقيق ملف Excel: ${e?.message || ''}`, 'error');
    } finally {
      setIsSyncingSeed(false);
    }
  };

  // اعتماد وحفظ تعديلات التدقيق الذكي في Firestore والتخزين المحلي المنيع
  const handleApplyAuditChanges = async () => {
    if (!excelAuditResult) return;
    try {
      setIsSyncingSeed(true);
      const { diffList, toInsert, maxSeq } = excelAuditResult;

      const batches: any[] = [];
      let currentBatch = writeBatch(db);
      let opCount = 0;

      const updatedMap = new Map<string, CommitteeItem>();
      allCommittees.forEach((c) => {
        const k = c.id || `seq_${c.seq}_${c.orderNumber}`;
        updatedMap.set(k, { ...c });
      });

      // 1. تطبيق التحديثات
      for (const item of diffList) {
        if (item.ref) {
          currentBatch.set(
            item.ref,
            {
              ...((item as any).baseData || {}),
              ...item.updates,
              updatedAt: new Date().toISOString(),
              lastExcelSyncedAt: serverTimestamp(),
              updatedByName: currentDataEntrantName,
            },
            { merge: true }
          );
          opCount++;
          if (opCount >= 400) {
            batches.push(currentBatch.commit());
            currentBatch = writeBatch(db);
            opCount = 0;
          }

          if (item.docId && updatedMap.has(item.docId)) {
            const existing = updatedMap.get(item.docId)!;
            updatedMap.set(item.docId, { ...existing, ...item.updates });
          }
        }
      }

      // 2. تطبيق الإضافات
      for (let i = 0; i < toInsert.length; i++) {
        const item = toInsert[i];
        const newRef = doc(collection(db, 'committees'));
        const newSeq = item.seq || maxSeq + i + 1;
        const { year: extYr, monthName: extMn } = extractCommitteeYearAndMonth(item);
        const newDocData: CommitteeItem = {
          ...item,
          id: newRef.id,
          seq: newSeq,
          name: item.name || item.subject || '',
          type: item.type || 'تحقيقية',
          orderNumber: item.orderNumber || item.adminOrderNumber || '',
          orderDate: item.orderDate || item.adminOrderDate || '',
          orderYear: item.orderYear || extYr || String(new Date().getFullYear()),
          orderMonth: item.orderMonth || extMn || '',
          adminOrderNumber: item.orderNumber || item.adminOrderNumber || '',
          adminOrderDate: item.orderDate || item.adminOrderDate || '',
          adminOrderNumberAndDate: item.adminOrderNumberAndDate || (item.orderNumber ? `${item.orderNumber} في ${item.orderDate || ''}` : ''),
          headAndMembers: item.headAndMembers || '',
          headName: item.headName || '',
          subject: item.subject || item.name || '',
          status: item.status || 'مستمر',
          statusRaw: item.statusRaw || item.status || '',
          followupInquiries: item.followupInquiries || '',
          followupList: item.followupList || [],
          headResponse: item.headResponse || '',
          responseList: item.responseList || [],
          legalRecommendations: item.legalRecommendations || '',
          dgApproval: item.dgApproval || '',
          orderIssued: item.orderIssued || '',
          notes: item.notes || '',
          workplace: item.workplace || (isUserRestrictedToEntity ? (userExternalEntity || getSafeWorkplace(item)) : getSafeWorkplace(item)),
          division: item.division || getDivisionKeyFromWorkplace(item.workplace || (isUserRestrictedToEntity ? (userExternalEntity || getSafeWorkplace(item)) : getSafeWorkplace(item))),
          divisionName: item.divisionName || (DIVISION_BRANCH_MAP[getDivisionKeyFromWorkplace(item.workplace || (isUserRestrictedToEntity ? (userExternalEntity || getSafeWorkplace(item)) : getSafeWorkplace(item)))]?.divisionName || ''),
          monthSection: item.monthSection || (extMn ? `شهر ${extMn}` : ''),
          permanentKey: item.permanentKey || '',
          permanentTitle: item.permanentTitle || '',
          isTemporary: Boolean(item.isTemporary),
          subCases: item.subCases || [],
          dataEntryName: currentDataEntrantName,
          createdByName: currentDataEntrantName,
          createdBy: user?.uid || currentDataEntrantName,
          userId: user?.uid || '',
          userEmail: user?.email || '',
          updatedByName: currentDataEntrantName,
          updatedAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
          importedAt: serverTimestamp(),
        };

        currentBatch.set(newRef, newDocData);
        opCount++;
        if (opCount >= 400) {
          batches.push(currentBatch.commit());
          currentBatch = writeBatch(db);
          opCount = 0;
        }

        updatedMap.set(newRef.id, newDocData);
      }

      if (opCount > 0) {
        batches.push(currentBatch.commit());
      }

      await Promise.all(batches);

      // حفظ فوري في التخزين المحلي لضمان عدم الاختفاء إطلاقاً عند الرفرش
      const finalItems = Array.from(updatedMap.values());
      try {
        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(finalItems));
      } catch (e) {
        console.warn('LocalStorage save error:', e);
      }

      setFirestoreCommittees(finalItems);
      setUseFallbackSeed(false);
      setShowAuditDiffModal(false);
      setExcelAuditResult(null);

      showToast(
        `تم تدقيق واعتماد التحديثات بنجاح تام! تم تحديث (${diffList.length}) سجل وإضافة (${toInsert.length}) سجل جديد وحفظها بأمان دائم.`,
        'success'
      );
    } catch (err) {
      console.error('Error applying audit changes:', err);
      globalShowAlert('حدث خطأ أثناء حفظ وتطبيق تعديلات الإكسل', 'error');
    } finally {
      setIsSyncingSeed(false);
    }
  };

  // إنشاء وتشكيل لجنة تحقيقية دائمية جديدة وتخصيص تبويب لها
  const handleSaveNewPermanentCommittee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditComms) {
      globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط). يرجى مراجعة مسؤول النظام لمنحك صلاحية الإضافة والتعديل.', 'error');
      return;
    }
    const form = e.currentTarget;
    const title = (form.elements.namedItem('permTitle') as HTMLInputElement)?.value?.trim() || '';
    const orderNo = (form.elements.namedItem('permOrderNo') as HTMLInputElement)?.value?.trim() || '';
    const orderDate = (form.elements.namedItem('permOrderDate') as HTMLInputElement)?.value?.trim() || '';
    const headName = (form.elements.namedItem('permHeadName') as HTMLInputElement)?.value?.trim() || '';
    const members = (form.elements.namedItem('permMembers') as HTMLInputElement)?.value?.trim() || '';
    const entity = (form.elements.namedItem('permEntity') as HTMLInputElement)?.value?.trim() || 'مقر الشركة / بغداد';

    if (!title) {
      return globalShowAlert('يرجى إدخال اسم اللجنة الدائمية', 'error');
    }

    const newKey = `perm_custom_${Date.now()}`;
    const headAndMembersCombo = `${headName}${members ? ' / ' + members : ''}`;

    const newCommitteeDoc: CommitteeItem = {
      seq: allCommittees.length + 1,
      name: title,
      subject: `تشكيل ${title}`,
      type: 'دائمية',
      _typeManuallySet: true,
      permanentKey: newKey,
      permanentTitle: title,
      isTemporary: false,
      isPermanent: true,
      category: 'permanent',
      orderNumber: orderNo,
      orderDate: orderDate,
      adminOrderNumber: orderNo,
      adminOrderDate: orderDate,
      adminOrderNumberAndDate: orderNo && orderDate ? `${orderNo} في ${orderDate}` : (orderNo || orderDate || ''),
      headName: headName,
      headAndMembers: headAndMembersCombo,
      workplace: isUserRestrictedToEntity ? userExternalEntity : (entity || 'مقر الشركة / بغداد'),
      ownerEntity: isUserRestrictedToEntity ? userExternalEntity : (entity || 'مقر الشركة / بغداد'),
      enteredByEntity: isUserRestrictedToEntity ? userExternalEntity : '',
      enteredByRestrictedEntity: isUserRestrictedToEntity,
      status: 'مستمر',
      statusRaw: 'مستمر',
      notes: 'لجنة تحقيقية دائمية مضافة للنظام',
      userId: user?.uid || '',
      userEmail: user?.email || '',
      createdByName: currentDataEntrantName,
      createdBy: user?.uid || currentDataEntrantName,
      createdAt: serverTimestamp(),
      updatedAt: new Date().toISOString(),
    };

    try {
      const docId = doc(collection(db, 'committees')).id;
      newCommitteeDoc.id = docId;

      // 1. تحديث الحالة فوراً وبشكل لحظي بالواجهة والكاش
      const updated = [...allCommittees, newCommitteeDoc];
      try {
        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(updated));
      } catch (err) {}

      setFirestoreCommittees(updated);
      setCommitteesViewMode('permanent');
      setSelectedPermanentKey(newKey);
      setShowAddPermanentModal(false);

      // حفظ إعداد اللجنة الدائمة في permanent_committee_configs كي لا يختفي التبويب بعد التحديث
      const newConfigData = {
        key: newKey,
        title,
        headName,
        members,
        orderNo,
        orderDate,
        entity: newCommitteeDoc.workplace || entity,
        updatedAt: new Date().toISOString(),
        updatedBy: currentDataEntrantName || user?.displayName || user?.email || '',
        createdByName: currentDataEntrantName || user?.displayName || user?.email || '',
        createdByEntity: isUserRestrictedToEntity ? userExternalEntity : '',
      };
      setPermanentConfigs((prev) => {
        const next = { ...prev, [newKey]: newConfigData };
        try {
          localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(next));
        } catch {}
        return next;
      });

      const newActionPayload = {
        action: 'تشكيل لجنة دائمة جديدة',
        details: `تم تشكيل اللجنة الدائمة (${title}) - أمر ${orderNo || '-'} في ${orderDate || '-'}`,
        committeeId: docId,
        performedBy: currentDataEntrantName || user?.displayName || user?.email || '',
        userId: user?.uid || '',
        timestamp: new Date().toISOString(),
      };
      const newLogPayload = {
        action: 'إضافة لجنة دائمة',
        module: 'اللجان التحقيقية',
        performedBy: dbUser || user || currentDataEntrantName,
        department: 'شعبة المتابعة اللوجستية',
        details: newActionPayload.details,
        extra: { committeeId: docId, permanentKey: newKey },
      };

      // 2. الحفظ في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
      const [apiPermCfg, apiPermItem, fsPermCfg, fsPermItem] = await Promise.allSettled([
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_config', key: newKey, configData: newConfigData }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_item', item: newCommitteeDoc, docId, actionPayload: newActionPayload, logActivity: newLogPayload }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
        setDoc(doc(db, 'permanent_committee_configs', newKey), newConfigData, { merge: true }),
        setDoc(doc(db, 'committees', docId), newCommitteeDoc, { merge: true }),
      ]);

      Promise.allSettled([
        addDoc(collection(db, `committees/${docId}/actions`), newActionPayload),
        logActivityEvent(newLogPayload),
      ]).catch(() => {});

      const permConfirmed = apiPermItem.status === 'fulfilled' || fsPermItem.status === 'fulfilled' || apiPermCfg.status === 'fulfilled' || fsPermCfg.status === 'fulfilled';
      if (permConfirmed) {
        showToast(`تم تشكيل وإضافة "${title}" بنجاح، وأصبح لها تبويب خاص وقضاياها المستقلة فوراً.`, 'success');
        globalShowAlert(
          `تم إرسال وتشكيل اللجنة الدائمية (${title}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
          'success',
          'تم تشكيل اللجنة وتم الاعتماد عليها رسمياً'
        );
      } else {
        globalShowAlert('لم يتأكد وصول بيانات اللجنة الدائمية إلى قاعدة البيانات المركزية بعد.', 'warning');
      }

      notifyCommitteeAction({
        actionType: 'create',
        committeeId: docId,
        committeeTitle: title,
        orderNumber: orderNo,
        orderDate: orderDate,
        entityName: newCommitteeDoc.workplace || userExternalEntity,
      });
    } catch (err) {
      console.error('Error adding permanent committee:', err);
      globalShowAlert('حدث خطأ أثناء تشكيل اللجنة الدائمية', 'error');
    }
  };

  // إضافة قضية جديدة تابعة للجنة دائمية
  const handleSaveCaseToPermCommittee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditComms) {
      globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط). يرجى مراجعة مسؤول النظام لمنحك صلاحية الإضافة والتعديل.', 'error');
      return;
    }
    const form = e.currentTarget;
    let permKey = String(targetPermKeyForCase || (form.elements.namedItem('targetPermKey') as HTMLSelectElement)?.value || '').trim();
    const selectVal = String((form.elements.namedItem('targetPermKey') as HTMLSelectElement)?.value || '').trim();
    if (selectVal) permKey = selectVal;
    // موظف الفرع لا يُدخل في لجان مقر الشركة: تُحفظ القضية في لجنة فرعه المقابلة
    if (isUserRestrictedToEntity && userExternalEntity && !isHqEntity(userExternalEntity) && !scopeHqKeys.has(permKey) && PERM_COMMITTEE_DEFINITIONS.some((d) => d.key === permKey)) {
      permKey = makeBranchPermKey(userExternalEntity, permKey);
    }
    if (!permKey) {
      return globalShowAlert('اختر اللجنة الدائمية التي تتبعها القضية أولاً.', 'error');
    }
    const targetPerm = permanentCommitteesList.find((p) => p.key === permKey);
    const caseSubject = (form.elements.namedItem('caseSubject') as HTMLTextAreaElement)?.value?.trim() || '';
    const caseOrderNo = (form.elements.namedItem('caseOrderNo') as HTMLInputElement)?.value?.trim() || '';
    const caseOrderDate = (form.elements.namedItem('caseOrderDate') as HTMLInputElement)?.value?.trim() || '';
    const caseStatus = (form.elements.namedItem('caseStatus') as HTMLSelectElement)?.value || 'مستمر';
    const followupInquiries = (form.elements.namedItem('followupInquiries') as HTMLTextAreaElement)?.value?.trim() || '';
    const headResponse = (form.elements.namedItem('headResponse') as HTMLTextAreaElement)?.value?.trim() || '';
    const legalRecs = (form.elements.namedItem('legalRecs') as HTMLTextAreaElement)?.value?.trim() || '';
    const notes = (form.elements.namedItem('notes') as HTMLTextAreaElement)?.value?.trim() || '';

    if (!caseSubject) {
      return globalShowAlert('يرجى إدخال موضوع القضية والمحور التحقيقي', 'error');
    }

    // التسلسل الجديد يُحسب من كل السجلات المعروفة (المعروضة والمخزنة والبذور) حتى لا يتكرر تسلسل قضية محذوفة أو خارج نطاق الفرع
    const maxSeq = [...allCommittees, ...(firestoreCommittees || []), ...seedCommittees].reduce((m, c) => Math.max(m, Number(c?.seq) || 0), 0);
    const docId = doc(collection(db, 'committees')).id;
    const nowIso = new Date().toISOString();

    // جهة القضية: جهة اللجنة المختارة إن كانت ضمن نطاق الموظف، وإلا جهته
    const brOfKey = parseBranchPermKey(permKey);
    const targetEntity = brOfKey?.entity || (targetPerm?.entity && targetPerm.entity !== '-' ? targetPerm.entity : '');
    const caseOwner = isUserRestrictedToEntity
      ? (targetEntity && matchesUserEntity(targetEntity) ? targetEntity : (scopeHqKeys.has(permKey) && scopeIncludesHq(committeeScope) ? HQ_SCOPE_ENTITY : userExternalEntity))
      : (targetEntity || HQ_SCOPE_ENTITY);
    if (isUserRestrictedToEntity && brOfKey && !matchesUserEntity(brOfKey.entity)) {
      return globalShowAlert('هذه اللجنة لا تتبع جهتك. اختر لجنة من لجان فرعك.', 'error');
    }
    if (isUserRestrictedToEntity && !scopeHqKeys.has(permKey) && !brOfKey && targetPerm && targetEntity && isRealBranchEntity(targetEntity) && !matchesUserEntity(targetEntity)) {
      return globalShowAlert('هذه اللجنة لا تتبع جهتك. اختر لجنة من لجان فرعك.', 'error');
    }

    const newCaseDoc: CommitteeItem = {
      id: docId,
      seedId: docId,
      firestoreDocId: docId,
      seq: maxSeq + 1,
      name: caseSubject,
      subject: caseSubject,
      type: 'دائمية',
      _typeManuallySet: true,
      _manuallyAssignedPermKey: permKey,
      isManuallyTransferred: true,
      permanentKey: permKey,
      permanentTitle: targetPerm?.title || getCanonicalPermanentTitle(permKey) || 'لجنة تحقيقية دائمية',
      sheetName: getCanonicalPermanentSheet(permKey) || targetPerm?.title || 'لجنة دائمية',
      isTemporary: false,
      isPermanent: true,
      category: 'permanent',
      referralNumber: caseOrderNo,
      referralDate: caseOrderDate,
      caseNumber: caseOrderNo,
      caseDate: caseOrderDate,
      orderNumber: caseOrderNo || targetPerm?.orderNo || '',
      orderDate: caseOrderDate || targetPerm?.orderDate || '',
      adminOrderNumber: caseOrderNo || targetPerm?.orderNo || '',
      adminOrderDate: caseOrderDate || targetPerm?.orderDate || '',
      adminOrderNumberAndDate: caseOrderNo && caseOrderDate ? `${caseOrderNo} في ${caseOrderDate}` : (caseOrderNo || caseOrderDate || ''),
      headName: targetPerm?.headName || '',
      headAndMembers: targetPerm?.members || targetPerm?.headName || '',
      workplace: caseOwner,
      // الجهة المالكة للقضية: تحدد لجنتها (فرع أو مقر) ولا تتغير بتغيير الاسم
      ownerEntity: caseOwner,
      enteredByEntity: isUserRestrictedToEntity ? userExternalEntity : '',
      enteredByRestrictedEntity: isUserRestrictedToEntity,
      status: caseStatus,
      statusRaw: caseStatus,
      followupInquiries: followupInquiries,
      ourActions: followupInquiries,
      headResponse: headResponse,
      responses: headResponse,
      legalRecommendations: legalRecs,
      notes: notes,
      userId: user?.uid || '',
      userEmail: user?.email || '',
      createdByName: currentDataEntrantName,
      createdBy: user?.uid || currentDataEntrantName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      // 1. تحديث الحالة فوراً وبشكل لحظي بالواجهة والكاش
      setFirestoreCommittees((prev) => {
        const updated = [...prev, newCaseDoc];
        try {
          localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(updated));
        } catch (err) {}
        return updated;
      });
      setCommitteesViewMode('permanent');
      setSelectedPermanentKey(permKey);
      setShowAddCaseToPermModal(false);

      const caseActionPayload = {
        action: 'إضافة قضية إلى لجنة دائمة',
        details: `تمت إضافة القضية (${caseSubject}) إلى ${targetPerm?.title || 'اللجنة الدائمة'}`,
        committeeId: docId,
        performedBy: currentDataEntrantName || user?.displayName || user?.email || '',
        userId: user?.uid || '',
        timestamp: nowIso,
      };
      const caseLogPayload = {
        action: 'إضافة قضية للجنة دائمة',
        module: 'اللجان التحقيقية',
        performedBy: dbUser || user || currentDataEntrantName,
        department: 'شعبة المتابعة اللوجستية',
        details: caseActionPayload.details,
        extra: { committeeId: docId, permanentKey: permKey },
      };

      const notifData = {
        type: 'committee_update',
        actionType: 'create',
        title: `إضافة قضية جديدة: ${targetPerm?.title || 'لجنة دائمية'}`,
        message: `تم تسجيل قضية جديدة بنجاح في موضوع (${caseSubject}) تابعة لـ (${targetPerm?.title || 'اللجنة الدائمية'})`,
        entityName: newCaseDoc.workplace || userExternalEntity,
        userName: currentDataEntrantName,
        userId: user?.uid || '',
        committeeId: docId,
        committeeTitle: targetPerm?.title || 'لجنة دائمية',
        orderNumber: newCaseDoc.orderNumber || '',
        orderDate: newCaseDoc.orderDate || '',
        targetUrl: '/departments/logistics?tab=committees',
        timestampMs: Date.now(),
        createdAt: nowIso,
      };

      // 2. الحفظ في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
      const [apiCaseRes, fsCaseRes] = await Promise.allSettled([
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            action: 'save_item', 
            item: newCaseDoc, 
            docId, 
            actionPayload: caseActionPayload, 
            logActivity: caseLogPayload,
            notification: notifData,
            broadcastNotification: notifData,
          }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
        setDoc(doc(db, 'committees', docId), newCaseDoc, { merge: true }),
      ]);

      Promise.allSettled([
        addDoc(collection(db, `committees/${docId}/actions`), caseActionPayload),
        logActivityEvent(caseLogPayload),
      ]).catch(() => {});

      const caseConfirmed = fsCaseRes.status === 'fulfilled';
      if (caseConfirmed) {
        showToast(`تمت إضافة القضية بنجاح إلى "${targetPerm?.title || 'اللجنة الدائمية'}" وحفظها في قاعدة البيانات المركزية.`, 'success');
        globalShowAlert(
          `تم إرسال وحفظ القضية (${caseSubject}) ضمن (${targetPerm?.title || 'اللجنة الدائمية'}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
          'success',
          'تم إرسال القضية وتم الاعتماد عليها رسمياً'
        );
      } else {
        // محاولة حفظ ثانية فورية في Firestore لضمان عدم ضياع القضية
        let retriedOk = false;
        try {
          await setDoc(doc(db, 'committees', docId), newCaseDoc, { merge: true });
          retriedOk = true;
        } catch (retryErr) {
          console.error('Firestore committee case save retry failed:', retryErr);
        }
        if (retriedOk) {
          showToast(`تم حفظ القضية بنجاح ضمن "${targetPerm?.title || 'اللجنة الدائمية'}".`, 'success');
        } else {
          globalShowAlert('تعذر تأكيد حفظ القضية في قاعدة البيانات المركزية — يرجى التحقق من الاتصال وإعادة المحاولة حتى لا تضيع القضية.', 'error');
        }
      }

      notifyCommitteeAction({
        actionType: 'create',
        committeeId: docId,
        committeeTitle: `${targetPerm?.title || 'لجنة دائمية'} - ${caseSubject}`,
        orderNumber: caseOrderNo || targetPerm?.orderNo || '',
        orderDate: caseOrderDate || targetPerm?.orderDate || '',
        entityName: newCaseDoc.workplace || userExternalEntity,
        subCaseSubject: caseSubject,
      });
    } catch (err) {
      console.error('Error adding case to permanent committee:', err);
      globalShowAlert('حدث خطأ أثناء حفظ القضية للجنة الدائمية', 'error');
    }
  };

  // حفظ وتحديث بيانات ورئيس اللجنة التحقيقية الدائمية وتعميم التعديل
  const handleSavePermanentCommittee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditComms) {
      globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط). يرجى مراجعة مسؤول النظام لمنحك صلاحية الإضافة والتعديل.', 'error');
      return;
    }
    if (!editingPermanentGroup) return;

    const form = e.currentTarget;
    const key = editingPermanentGroup.key;
    const title = (form.elements.namedItem('title') as HTMLInputElement)?.value?.trim() || editingPermanentGroup.title;
    const headName = (form.elements.namedItem('headName') as HTMLInputElement)?.value?.trim() || '';
    const members = (form.elements.namedItem('members') as HTMLTextAreaElement)?.value?.trim() || '';
    const orderNo = (form.elements.namedItem('orderNo') as HTMLInputElement)?.value?.trim() || '';
    const orderDate = (form.elements.namedItem('orderDate') as HTMLInputElement)?.value?.trim() || '';
    const entity = (form.elements.namedItem('entity') as HTMLInputElement)?.value?.trim() || 'مقر الشركة / بغداد';
    const syncAllCases = (form.elements.namedItem('syncAllCases') as HTMLInputElement)?.checked ?? true;

    try {
      const configData = {
        key,
        title,
        headName,
        members,
        orderNo,
        orderDate,
        entity,
        updatedAt: new Date().toISOString(),
        updatedBy: currentDataEntrantName || user?.displayName || user?.email || '',
      };

      // 1. تحديث الحالة المحلية والكاش فوراً لضمان الاستجابة اللحظية
      setPermanentConfigs((prev) => {
        const next = { ...prev, [key]: configData };
        try {
          localStorage.setItem('opdc_permanent_configs_v2', JSON.stringify(next));
        } catch {}
        return next;
      });

      // العثور الحصري على القضايا التابعة لهذه اللجنة تحديداً لمنع أي تداخل نهائياً
      const matchingCases = allCommittees.filter((c) => {
        if (!isPermanentCommitteeItem(c)) return false;
        const cKey = resolveCanonicalPermanentKey(c) || c.permanentKey;
        return cKey === key;
      });

      const updatePayload: any = {
        headName,
        headAndMembers: members || headName,
        orderNumber: orderNo,
        orderDate: orderDate,
        adminOrderNumber: orderNo,
        adminOrderDate: orderDate,
        adminOrderNumberAndDate: orderDate ? `${orderNo} في ${orderDate}` : orderNo,
        workplace: entity,
        permanentTitle: title,
        permanentKey: key,
        updatedByName: currentDataEntrantName,
        updatedAt: new Date().toISOString(),
      };

      // 2. تحديث القضايا فوراً في الذاكرة والكاش دون أي تكرار
      if (syncAllCases && matchingCases.length > 0) {
        setFirestoreCommittees((prev) => {
          const next = prev.map((c) => {
            const isMatch = matchingCases.some(
              (m) =>
                (m.id && m.id === c.id) ||
                ((m as any).seedId && (m as any).seedId === (c as any).seedId)
            );
            if (isMatch) {
              return {
                ...c,
                ...updatePayload,
              };
            }
            return c;
          });

          try {
            localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
      }

      // 3. الحفظ في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
      const [apiCfgRes, fsCfgRes] = await Promise.allSettled([
        fetch('/api/committees/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_config', key, configData }),
        }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
        setDoc(doc(db, 'permanent_committee_configs', key), configData, { merge: true }),
        ...(syncAllCases && matchingCases.length > 0
          ? [
              fetch('/api/committees/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'sync_permanent_cases',
                  key,
                  caseIds: matchingCases.map((c) => c.id).filter(Boolean),
                  updatePayload,
                }),
              }),
            ]
          : []),
      ]);

      Promise.allSettled([
        logActivity(
          dbUser || user,
          'تعديل رئيس وبيانات لجنة دائمية',
          `تم تحديث بيانات ورئيس اللجنة (${title}): رئيس اللجنة: ${headName}، أمر التشكيل: ${orderNo} في ${orderDate}`,
          { permKey: key, workplace: entity }
        ),
        logActivityEvent({
          action: 'تعديل رئيس وبيانات لجنة دائمة',
          module: 'اللجان التحقيقية',
          performedBy: dbUser || user || currentDataEntrantName,
          department: 'شعبة المتابعة اللوجستية',
          details: `تم تحديث بيانات ورئيس اللجنة (${title}): ${headName}، أمر ${orderNo} في ${orderDate}`,
          extra: { permKey: key },
        }),
      ]).catch((bgErr) => console.warn('Permanent committee background sync note:', bgErr));

      const cfgConfirmed = apiCfgRes.status === 'fulfilled' || fsCfgRes.status === 'fulfilled';
      setEditingPermanentGroup(null);
      if (cfgConfirmed) {
        showToast(`تم حفظ وتحديث بيانات ورئيس ${title} وتعميمها فوراً بنجاح`, 'success');
        globalShowAlert(
          `تم إرسال وحفظ بيانات ورئيس (${title}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
          'success',
          'تم تحديث بيانات اللجنة وتم الاعتماد عليها رسمياً'
        );
      } else {
        globalShowAlert('لم يتأكد وصول تحديث بيانات اللجنة إلى قاعدة البيانات المركزية بعد.', 'warning');
      }

      notifyCommitteeAction({
        actionType: 'update',
        committeeId: key,
        committeeTitle: title,
        orderNumber: orderNo,
        orderDate: orderDate,
        entityName: entity || userExternalEntity,
      });
    } catch (err) {
      console.error('Error saving permanent committee config:', err);
      globalShowAlert('حدث خطأ أثناء حفظ وتعميم بيانات اللجنة', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-[300] px-6 py-3 rounded-2xl shadow-2xl font-bold flex items-center gap-3 ${
              toastMessage.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {toastMessage.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            {toastMessage.message}
          </motion.div>
        )}
      </AnimatePresence>

      <input
        ref={committeesFileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportExcel(f);
          e.target.value = '';
        }}
      />

      {/* لوحة التحكم والإجراءات العلوية للتقارير والطباعة والتصدير */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-xl p-4 sm:p-5 rounded-3xl border border-slate-200/70 dark:border-slate-800/70 shadow-xl print:hidden">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <span className="p-2.5 bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-2xl shadow-md shadow-cyan-500/20">
              {isUserRestrictedToEntity ? <Building className="w-6 h-6" /> : <Users className="w-6 h-6" />}
            </span>
            {isUserRestrictedToEntity
              ? `إدارة ومتابعة لجان (${userExternalEntity})`
              : isDivisionView && scopeFilterMode === 'division'
              ? `موقف اللجان التحقيقية والدائمية (${divisionName || 'الشعبة'})`
              : 'إدارة اللجان التحقيقية والدائمية المركزية'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
            {isUserRestrictedToEntity
              ? `إدخال وتحديث اللجان التحقيقية والدائمية والقضايا الفرعية وسحب التقارير الشاملة الخاصة بـ (${userExternalEntity})`
              : isDivisionView && scopeFilterMode === 'division'
              ? `متابعة وإدخال لجان فروع (${divisionBranches.join('، ')}) وتغذية الموقف المركزي تلقائياً`
              : 'متابعة الأوامر الإدارية واللجان التحقيقية والدائمية ولجان النزاهة والقضايا المشتقة لكافة الفروع'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start sm:justify-end">
          {/* تبديل نطاق العرض للشعبة أو المركز (للمبرمج والإدارة) */}
          {isDivisionView && (isProgrammer || isDivisionHead) && (
            <div className="flex items-center bg-slate-100 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-xs font-black">
              <button
                type="button"
                onClick={() => setScopeFilterMode('division')}
                className={`px-3 py-1.5 rounded-xl transition-all ${
                  scopeFilterMode === 'division'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-white'
                }`}
              >
                فروع الشعبة ({allCommittees.filter((c) => isCommitteeInDivision(c, normDivisionScope)).length})
              </button>
              <button
                type="button"
                onClick={() => setScopeFilterMode('all')}
                className={`px-3 py-1.5 rounded-xl transition-all ${
                  scopeFilterMode === 'all'
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-white'
                }`}
              >
                كافة اللجان ({allCommittees.length})
              </button>
            </div>
          )}
          {/* زر سحب / طباعة PDF المتزامن تماماً مع التبويب النشط */}
          <button
            type="button"
            onClick={handleSynchronizedPdfPrint}
            className="px-4 py-2.5 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white rounded-2xl font-black text-xs flex items-center gap-2 transition-all shadow-md shadow-rose-600/25 active:scale-95"
            title="سحب وطباعة تقرير PDF رسمي متزامن مع التبويب النشط والفلاتر الحالية"
          >
            <Printer className="w-4 h-4 text-rose-100" />
            <span>سحب PDF المتزامن ({filteredCommittees.length})</span>
          </button>

          {/* قائمة تصدير Excel المتزامن والشامل مع قائمة منسدلة خيارات متعددة */}
          <div className="relative">
            <div className="flex items-center rounded-2xl bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-600/25 transition-all text-white">
              <button
                type="button"
                onClick={handleSynchronizedExcelExport}
                className="px-3.5 py-2.5 font-black text-xs flex items-center gap-1.5 transition-all active:scale-95"
                title="تصدير جدول التبويب الحالي إلى ملف Excel"
              >
                <Download className="w-4 h-4" />
                <span>سحب Excel ({filteredCommittees.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowExportDropdown((prev) => !prev)}
                className="p-2.5 border-r border-emerald-500/50 hover:bg-emerald-700/40 rounded-l-2xl transition-all"
                title="خيارات تصدير Excel الإضافية"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            {showExportDropdown && (
              <div
                className="absolute left-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-2 z-50 animate-in fade-in space-y-1"
                onClick={() => setShowExportDropdown(false)}
              >
                <button
                  type="button"
                  onClick={() => exportMultiSheetCommitteesXlsx(entityScopedCommittees, entityFilter !== 'all' ? (entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter) : isUserRestrictedToEntity ? userExternalEntity : undefined)}
                  className="w-full text-right p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5 transition-colors"
                >
                  <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Layers className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-black">مصنف Excel كامل بجميع الشيتات (معزول حسب الجهات)</div>
                    <div className="text-[10px] text-slate-400">شيت للأوامر المؤقتة + شيت موحد + 16 شيت للجان الدائمية</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleSynchronizedExcelExport}
                  className="w-full text-right p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5 transition-colors"
                >
                  <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                    <FileDown className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-black">تصدير التبويب الحالي فقط ({filteredCommittees.length} سجل)</div>
                    <div className="text-[10px] text-slate-400">ملف إكسل مخصص حسب الشيت والقضايا النشطة</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => exportComprehensiveCommitteesXlsx(entityScopedCommittees, entityFilter !== 'all' ? (entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter) : isUserRestrictedToEntity ? userExternalEntity : undefined)}
                  className="w-full text-right p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5 transition-colors"
                >
                  <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Download className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-black">تصدير جدول الـ 15 حقل الشامل (مرتب ومعزول حسب الجهات)</div>
                    <div className="text-[10px] text-slate-400">كافة الحقول والملاحظات والقضايا مبوبة في جداول مستقلة لكل جهة</div>
                  </div>
                </button>

                <div className="border-t border-slate-200 dark:border-slate-800 my-1" />

                <button
                  type="button"
                  onClick={() => exportSampleCommitteesXlsx('blank', isUserRestrictedToEntity ? userExternalEntity : undefined)}
                  className="w-full text-right p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 transition-colors"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>تنزيل نموذج إكسل فارغ (جاهز للتعبئة)</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportSampleCommitteesXlsx('filled', isUserRestrictedToEntity ? userExternalEntity : undefined)}
                  className="w-full text-right p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 transition-colors"
                >
                  <FileCheck className="w-4 h-4 text-emerald-500" />
                  <span>تنزيل نموذج إكسل مملوء بالمعلومات (دليل استرشادي)</span>
                </button>
              </div>
            )}
          </div>

          {/* زر تنزيل نموذج Excel فارغ المباشر */}
          <button
            type="button"
            onClick={() => exportSampleCommitteesXlsx('blank', isUserRestrictedToEntity ? userExternalEntity : undefined)}
            className="px-3.5 py-2.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
            title="تنزيل استمارة إكسل فارغة مهيأة للإدخال المباشر وتعبئة لجان وقضايا الفرع"
          >
            <FileText className="w-4 h-4 text-blue-500" />
            <span>نموذج Excel فارغ</span>
          </button>

          {/* استيراد وتدقيق إكسل ذكي (Smart Audit Upload) */}
          {canEditComms && (
            <button
              type="button"
              onClick={() => committeesFileRef.current?.click()}
              className="px-3.5 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
              title="إرفاق وتدقيق ملف إكسل وتحديث البيانات مع الفحص الذكي للفروقات"
            >
              <Upload className="w-4 h-4" />
              <span>إرفاق وتدقيق إكسل</span>
            </button>
          )}

          {/* تقرير الرقابة المالية الرسمي (8 حقول) */}
          <button
            type="button"
            onClick={() => setShowAuditModal(true)}
            className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            title="عرض ومذكرة الرقابة المالية الرسمية (8 أعمدة)"
          >
            <ShieldAlert className="w-4 h-4 text-cyan-400" />
            <span>الرقابة (8 حقول)</span>
          </button>



        </div>
      </div>

      {/* لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية (Smart Dashboard & KPI Cards) */}
      <div className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-xl rounded-[2.5rem] p-6 shadow-xl border border-slate-200/70 dark:border-slate-800/70">
        {/* ترويسة رسمية تظهر فقط عند طباعة اللوحة الذكية من المتصفح */}
        <div className="hidden print:flex justify-between items-start border-b-2 border-slate-900 pb-3 mb-4">
          <div className="text-right text-xs font-bold leading-relaxed text-slate-900">
            <div>جمهورية العراق - وزارة النفط</div>
            <div>شركة توزيع المنتجات النفطية</div>
            <div>قسم التنسيق والمتابعة المركزي</div>
          </div>
          <div className="text-center text-slate-900">
            <h2 className="text-base font-black">لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية</h2>
            <p className="text-[11px] font-bold text-slate-600">التقرير الإحصائي والتحليلي المعتمد</p>
          </div>
          <div className="text-left text-xs font-bold text-slate-900">
            <div>تاريخ الطباعة: {new Date().toLocaleDateString('ar-IQ')}</div>
            <div>إجمالي السجلات: {stats.total} لجنة</div>
            <div>نسبة الإنجاز: {completedPct}%</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 mb-6 border-b border-slate-200/60 dark:border-slate-800/60 gap-2">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية
              {useFallbackSeed && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-500 border border-cyan-500/30">
                  سجلات اللجان المعتمدة ({scopedCommittees.length} لجنة)
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
              تحليل فوري لموقف اللجان وأوامر التشكيل ونسب الإنجاز وتوزيع الهيئات
            </p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={() => {
                const fullReportItems = entityScopedCommittees.map((c) => ({
                  ...c,
                  _isPermanent: isPermanentCommitteeItem(c),
                  _normalizedStatus: normalizeStatus(c.status || c.statusRaw, c),
                }));
                printSmartDashboardReport(fullReportItems);
              }}
              className="px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-xs font-black flex items-center gap-1.5 transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة اللوحة الإحصائية</span>
            </button>
            <span className="text-xs font-black text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50 px-3 py-1.5 rounded-xl border border-cyan-500/20">
              المعروض: {filteredCommittees.length} من أصل {stats.total} لجنة
            </span>
          </div>
        </div>

        {/* 🔔 شريط التنبيه الدوري المسرحي (كل 10 أيام) لمخاطبة رؤساء اللجان غير المكتملة */}
        <div className="relative overflow-hidden rounded-[2rem] p-4 sm:p-5 bg-gradient-to-r from-amber-950/80 via-slate-900 to-cyan-950/80 border-2 border-amber-500/50 shadow-xl shadow-amber-500/10 mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 bg-amber-500/15 rounded-full blur-2xl pointer-events-none"></div>
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-md">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950">
                  دورة المتابعة كل 10 أيام
                </span>
                <span className="text-xs text-amber-300 font-bold">
                  تنبيه رقابي ملزم لوحدة اللجان
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-black text-white">
                يوجد ({stats.uncompleted}) لجنة قيد الإنجاز وغير مكتملة تتطلب مخاطبة رؤساء اللجان
              </h4>
              <p className="text-xs text-slate-400 mt-0.5 font-bold">
                يلزم موظفي الشعبة اللوجستية بمخاطبة رئيس اللجنة كل 10 أيام لبيان موقف الإنجاز ومعوقات الحسم.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative z-10 shrink-0 self-end md:self-center">
            {stats.delayed > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOnlyDelayed(!onlyDelayed);
                  setStatusFilter('all');
                }}
                className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95 ${
                  onlyDelayed
                    ? 'bg-rose-600 text-white ring-2 ring-white/50 animate-pulse'
                    : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                }`}
                title="تصفية اللجان التحقيقية المؤقتة التي تجاوزت شهرين من تاريخ صدور الأمر الإداري"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>{onlyDelayed ? 'إلغاء تصفية المتأخرة' : `🚨 متأخرة تجاوزت شهرين (${stats.delayed})`}</span>
              </button>
            )}

            <button
              onClick={() => {
                setStatusFilter(statusFilter === '__uncompleted__' ? 'all' : '__uncompleted__');
                setOnlyDelayed(false);
              }}
              className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95 ${
                statusFilter === '__uncompleted__' || smartCategory === 'uncompleted'
                  ? 'bg-amber-500 text-slate-950 ring-2 ring-white/50'
                  : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{statusFilter === '__uncompleted__' || smartCategory === 'uncompleted' ? 'عرض الكل' : `تصفية اللجان غير المكتملة (${stats.uncompleted})`}</span>
            </button>

            {canNotifyComms && (
            <button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('openTheatricalCommitteesAlert'));
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-cyan-600/30 active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>الإشعار المسرحي 🎭</span>
            </button>
          )}
          </div>
        </div>

        {/* كروت الأقسام والتبويبات الرئيسية المستوردة من الإكسلين (8 مربعات تفاعلية رئيسية) */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2.5 px-1">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-cyan-500" />
              <span>تبويبات وأقسام اللجان المعتمدة من ملفات الإكسل (اختر للفلترة المباشرة):</span>
            </span>
            <span className="text-[11px] font-bold text-slate-400">
              {stats.total} لجنة مسجلة ضمن النطاق الحالي
            </span>
          </div>

          <div className="overflow-x-auto pb-2 scrollbar-thin">
            <div 
              className="grid gap-2 sm:gap-2.5 min-w-[320px] sm:min-w-0"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}
            >
              {/* 1. لجان كلية */}
              <div
                onClick={() => {
                  setSmartCategory('all');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'all' && activeSheetFilter === 'all' && statusFilter === 'all' && !onlyIntegrity && !onlyDelayed ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-blue-100 block truncate">لجان كلية</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.total}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-blue-200 font-bold truncate">كافة السجلات</p>
                </div>
                <Users className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 2. أوامر إدارية تحقيقية */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'investigative' ? 'all' : 'investigative');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-md shadow-cyan-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'investigative' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-cyan-100 block truncate">أوامر تحقيقية</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.investigative}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-cyan-200 font-bold truncate">الاوامر الادارية</p>
                </div>
                <FileText className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 3. لجان دائمية عامة */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'permanent' ? 'all' : 'permanent');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-md shadow-teal-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'permanent' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-teal-100 block truncate">دائمية عامة</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.permanent}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-teal-200 font-bold truncate">دائمية 1 / 2 / 3</p>
                </div>
                <Building className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 4. قضايا هيأة النزاهة */}
              {(!isUserRestrictedToEntity && entityFilter === 'all' || stats.integrity > 0 || smartCategory === 'integrity') && (
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'integrity' ? 'all' : 'integrity');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-purple-600 to-violet-700 text-white shadow-md shadow-purple-600/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'integrity' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-purple-100 block truncate">قضايا النزاهة</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.integrity}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-purple-200 font-bold truncate">نزاهة 1 إلى 6</p>
                </div>
                <ShieldAlert className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>
              )}

              {/* 5. لجان النقوصات */}
              {(!isUserRestrictedToEntity && entityFilter === 'all' || stats.shortages > 0 || smartCategory === 'shortages') && (
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'shortages' ? 'all' : 'shortages');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-amber-600 to-yellow-600 text-white shadow-md shadow-amber-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'shortages' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-amber-100 block truncate">لجان النقوصات</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.shortages}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-amber-200 font-bold truncate">كهرباء / حكومية</p>
                </div>
                <AlertTriangle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>
              )}

              {/* 6. لجان هيأة النقل */}
              {(!isUserRestrictedToEntity && entityFilter === 'all' || stats.transport > 0 || smartCategory === 'transport') && (
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'transport' ? 'all' : 'transport');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-sky-600 to-cyan-700 text-white shadow-md shadow-sky-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'transport' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-sky-100 block truncate">هيأة النقل</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.transport}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-sky-200 font-bold truncate">دائمية النقل</p>
                </div>
                <Layers className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>
              )}

              {/* 7. أجهزة التعقب GPRS */}
              {(!isUserRestrictedToEntity && entityFilter === 'all' || stats.gprs > 0 || smartCategory === 'gprs') && (
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'gprs' ? 'all' : 'gprs');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-rose-600 to-pink-700 text-white shadow-md shadow-rose-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'gprs' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-rose-100 block truncate">تعقب GPRS</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.gprs}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-rose-200 font-bold truncate">تتبع المركبات</p>
                </div>
                <Zap className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>
              )}

              {/* 8. لجان مركزية بغداد */}
              {(!isUserRestrictedToEntity && entityFilter === 'all' || stats.centralBaghdad > 0 || smartCategory === 'central_baghdad') && (
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'central_baghdad' ? 'all' : 'central_baghdad');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-emerald-600 to-teal-800 text-white shadow-md shadow-emerald-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'central_baghdad' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-emerald-100 block truncate">مركزية بغداد</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.centralBaghdad}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-emerald-200 font-bold truncate">توزيع بغداد</p>
                </div>
                <BookmarkCheck className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>
              )}
            </div>
          </div>
        </div>

        {/* كروت الموقف الإنجازي والرقابي (5 كروت إحصائية ملونة - سرة واحد مضغوط) */}
        <div className="overflow-x-auto pb-2 scrollbar-thin mb-6">
          <div 
            className="grid gap-2 sm:gap-2.5 min-w-[620px] sm:min-w-0"
            style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}
          >
            {/* منجزة */}
            <div
              onClick={() => {
                setStatusFilter(statusFilter === 'منجز' ? 'all' : 'منجز');
                setOnlyDelayed(false);
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-md shadow-emerald-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                statusFilter === 'منجز' || smartCategory === 'completed' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-emerald-100 block truncate">لجان منجزة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.completed}</div>
                <p className="text-[8.5px] sm:text-[9px] text-emerald-200 font-bold truncate">مكتملة ({completedPct}%)</p>
              </div>
              <CheckCircle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* غير منجزة */}
            <div
              onClick={() => {
                setStatusFilter(statusFilter === '__uncompleted__' ? 'all' : '__uncompleted__');
                setOnlyDelayed(false);
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-amber-600 to-orange-700 text-white shadow-md shadow-amber-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                statusFilter === '__uncompleted__' || smartCategory === 'uncompleted' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-amber-100 block truncate">قيد الإجراء (غير منجزة)</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.uncompleted}</div>
                <p className="text-[8.5px] sm:text-[9px] text-amber-200 font-bold truncate">مستمرة ({uncompletedPct}%)</p>
              </div>
              <Clock className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* متأخرة */}
            <div
              onClick={() => {
                setOnlyDelayed(!onlyDelayed);
                setStatusFilter('all');
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-md shadow-rose-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                onlyDelayed ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-rose-100 block truncate">لجان متأخرة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.delayed}</div>
                <p className="text-[8.5px] sm:text-[9px] text-rose-200 font-bold truncate">تجاوزت المدة ({delayedPct}%)</p>
              </div>
              <AlertTriangle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* قيد المصادقة */}
            <div
              onClick={() => {
                setStatusFilter(statusFilter === '__pending_approval__' ? 'all' : '__pending_approval__');
                setOnlyDelayed(false);
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-indigo-600 to-sky-700 text-white shadow-md shadow-indigo-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                statusFilter === '__pending_approval__' || smartCategory === 'pending_approval' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-indigo-100 block truncate">قيد المصادقة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.pendingApproval}</div>
                <p className="text-[8.5px] sm:text-[9px] text-indigo-200 font-bold truncate">لدى المدير العام ({pendingPct}%)</p>
              </div>
              <FileCheck className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* ملغاة */}
            <div
              onClick={() => {
                setStatusFilter(statusFilter === 'ملغاة' ? 'all' : 'ملغاة');
                setOnlyDelayed(false);
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-slate-600 to-gray-700 text-white shadow-md shadow-slate-600/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                statusFilter === 'ملغاة' || smartCategory === 'cancelled' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-slate-100 block truncate">أوامر ملغاة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.cancelled}</div>
                <p className="text-[8.5px] sm:text-[9px] text-slate-200 font-bold truncate">ملغاة رسمياً ({cancelledPct}%)</p>
              </div>
              <XCircle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>
          </div>
        </div>

        


        {/* المخططات البيانية الاحترافية المعزولة في مكوّن فرعي مستقل */}
        <CommitteesChartsModule
          statusPieData={statusPieData}
          completedPct={completedPct}
          uncompletedPct={uncompletedPct}
          delayedPct={delayedPct}
          stats={stats}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          onlyDelayed={onlyDelayed}
          setOnlyDelayed={setOnlyDelayed}
          topEntitiesBarData={topEntitiesBarData}
          topEntitiesList={topEntitiesList}
          entityFilter={entityFilter}
          setEntityFilter={setEntityFilter}
        />
      </div>

      {/* ========================================================================= */}
      {/* شريط قطار المراحل التفاعلي (نظام اسطوانات المراحل الستة) */}
      {/* يظهر مباشرة في هذا المكان (فوق شريط البحث) عند النقر على أي لجنة بالجدول */}
      {/* ========================================================================= */}
      <div ref={trainContainerRef} className="print:hidden scroll-mt-24">
        <AnimatePresence mode="wait">
          {trainCommittee ? (
            <motion.div
              key={trainCommittee.id || trainCommittee.seq}
              initial={{ opacity: 0, y: -15, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="relative bg-gradient-to-b from-[#0b1d14] via-[#0f261b] to-[#08150f] border border-cyan-500/35 rounded-3xl p-5 sm:p-7 shadow-[0_15px_50px_rgba(0,0,0,0.6)] backdrop-blur-2xl text-white overflow-hidden"
            >
              {/* شريط التوهج النيون العلوي */}
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 via-cyan-400 to-blue-500 shadow-[0_0_15px_rgba(6,182,212,0.8)]" />

              {/* ترويسة المسار مطابقة للصورة 2 */}
              <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800/80 gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1.5 shadow-xs">
                      <GitCommit className="w-3.5 h-3.5 text-cyan-400" />
                      قطار مراحل اللجنة
                    </span>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      مسار عمل: <span className="text-cyan-300 font-black">{trainCommittee.name || trainCommittee.subject}</span>
                      <span className="text-slate-400 text-xs sm:text-sm font-bold mr-2">
                        (المرحلة الحالية: {trainWorkflow?.currentStageNumber})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 font-medium">
                    <div>
                      <span className="text-slate-400">رقم وتاريخ الأمر:</span>{' '}
                      <span className="font-bold text-white font-mono">{trainWorkflow?.orderNo}</span> في{' '}
                      <span className="font-bold text-white font-mono">{trainWorkflow?.orderDt}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">الجهة:</span>{' '}
                      <span className="font-bold text-cyan-300">{getSafeWorkplace(trainCommittee)}</span>
                    </div>
                    {trainWorkflow?.headName && trainWorkflow.headName !== '-' && (
                      <div>
                        <span className="text-slate-400">رئيس اللجنة:</span>{' '}
                        <span className="font-bold text-amber-300">{trainWorkflow.headName}</span>
                      </div>
                    )}
                    {trainCommittee && (() => {
                      const elapsed = getElapsedDaysSinceAdded(trainCommittee);
                      return (
                        <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/10 border border-amber-500/35 text-amber-300 font-bold text-xs shadow-xs">
                          <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                          <span>عداد استمرار اللجنة:</span>
                          <span className="font-mono text-white text-xs font-black">{elapsed.text}</span>
                          <span className="text-[10px] text-slate-400 font-normal">({elapsed.dateLabel}: {elapsed.dateStr})</span>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* الأزرار العلوية */}
                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(trainCommittee)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-700 shadow-xs"
                    title="عرض البطاقة التفصيلية الشاملة للجنة"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    <span>البطاقة الكاملة</span>
                  </button>

                  {canEditComms && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(trainCommittee);
                        setShowCommitteeForm(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-blue-500/30 shadow-xs"
                      title="تعديل بيانات هذه اللجنة"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setTrainCommittee(null)}
                    className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700/80 transition-all"
                    title="إخفاء شريط القطار"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* شريط الاسطوانات (نظام المراحل الستة المعتمدة) */}
              <div className="py-7 sm:py-9 overflow-x-auto custom-scrollbar" dir="rtl">
                <div className="min-w-[880px] max-w-5xl mx-auto relative px-4">
                  {/* الخط الأساسي المتقطع (للمراحل المعلقة) */}
                  <div className="absolute top-[36px] sm:top-[44px] inset-x-12 sm:inset-x-16 border-t-2 border-dashed border-slate-700/70 z-0" />

                  {/* خط الإنجاز الملون المتصل والنيون (يبدأ من اليمين للمراحل المنجزة) */}
                  {trainWorkflow && (
                    <div
                      className="absolute top-[36px] sm:top-[44px] right-12 sm:right-16 h-1 bg-gradient-to-l from-emerald-400 via-emerald-400 to-cyan-400 shadow-[0_0_14px_rgba(6,182,212,0.9)] z-0 rounded-full transition-all duration-700"
                      style={{
                        width: `${
                          trainWorkflow.isCompleted
                            ? 100
                            : Math.min(100, Math.max(0, ((trainWorkflow.currentStageNumber - 1) / 5) * 100))
                        }%`,
                      }}
                    />
                  )}

                  {/* الاسطوانات الستة (Cylinders) */}
                  <div className="flex items-start justify-between relative z-10">
                    {trainWorkflow?.stages.map((st) => {
                      const isCompleted = st.status === 'completed';
                      const isWarning = Boolean(st.isWarning);
                      const isActive = (st.status === 'active' || isWarning) && !isCompleted;
                      const isSelectedForDetail = (activeStageDetail ?? trainWorkflow.currentStageNumber) === st.id;
                      const IconComponent = st.icon || Clock;

                      return (
                        <div
                          key={st.id}
                          onClick={() => setActiveStageDetail(st.id)}
                          className="flex flex-col items-center relative group/cyl cursor-pointer select-none max-w-[125px] text-center"
                          title={`انقر لعرض تفاصيل المرحلة ${st.id}: ${st.title}`}
                        >
                          {/* شارة Pulse أو شارة التحذير العلوية */}
                          {isWarning ? (
                            <div className="absolute -top-7 flex items-center justify-center">
                              <span className="text-[10px] font-black text-amber-300 bg-amber-950/90 border border-amber-400/80 px-2.5 py-0.5 rounded-full shadow-[0_0_12px_rgba(245,158,11,0.8)] tracking-wider animate-pulse flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping inline-block" />
                                عدم الإجابة
                              </span>
                            </div>
                          ) : isActive ? (
                            <div className="absolute -top-7 flex items-center justify-center">
                              <span className="text-[10px] font-black text-cyan-300 bg-cyan-950/90 border border-cyan-400/80 px-2.5 py-0.5 rounded-full shadow-[0_0_12px_rgba(6,182,212,0.8)] tracking-wider animate-pulse flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping inline-block" />
                                Pulse
                              </span>
                            </div>
                          ) : null}

                          {/* جسم الاسطوانة 3D (Cylinder Body) */}
                          <div
                            className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center transition-all duration-300 ${
                              isCompleted
                                ? 'bg-gradient-to-b from-emerald-500/25 via-emerald-950/80 to-[#041a12] border-2 border-emerald-400 ring-4 ring-emerald-500/20 shadow-[0_0_25px_rgba(16,185,129,0.55)] group-hover/cyl:scale-105'
                                : isWarning
                                ? 'bg-gradient-to-b from-amber-500/35 via-orange-950/90 to-[#221004] border-2 border-amber-400 ring-4 ring-amber-400/40 shadow-[0_0_30px_rgba(245,158,11,0.7)] animate-pulse group-hover/cyl:scale-105'
                                : isActive
                                ? 'bg-gradient-to-b from-cyan-500/35 via-blue-950/90 to-[#0e251a] border-2 border-cyan-300 ring-4 ring-cyan-400/40 shadow-[0_0_30px_rgba(6,182,212,0.7)] animate-pulse group-hover/cyl:scale-105'
                                : 'bg-gradient-to-b from-slate-800/90 via-slate-900/90 to-[#0b1912] border-2 border-slate-700/80 ring-2 ring-slate-800/60 shadow-inner group-hover/cyl:border-slate-500 group-hover/cyl:scale-105'
                            } ${isSelectedForDetail ? 'scale-105 ring-offset-2 ring-offset-slate-900 ring-cyan-400' : ''}`}
                          >
                            {/* لمعة زجاجية أعلى الاسطوانة (Specular Rim Reflection) */}
                            <div className="absolute top-1.5 inset-x-3 h-2 rounded-t-full bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />

                            {/* أيقونة الاسطوانة */}
                            {isCompleted ? (
                              <Check className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-300 stroke-[3.5] drop-shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                            ) : isWarning ? (
                              <AlertTriangle className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300 stroke-[2.5] drop-shadow-[0_0_10px_rgba(245,158,11,0.9)]" />
                            ) : isActive ? (
                              <MessageSquare className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300 stroke-[2.5] drop-shadow-[0_0_10px_rgba(6,182,212,0.9)]" />
                            ) : (
                              <IconComponent className="w-6 h-6 sm:w-7 sm:h-7 text-slate-500 group-hover/cyl:text-slate-400 stroke-[2]" />
                            )}
                          </div>

                          {/* عنوان الاسطوانة أسفل الدائرة مثل الصورة 2 */}
                          <div className="mt-3 space-y-0.5">
                            <div
                              className={`text-xs sm:text-sm font-black transition-colors ${
                                isCompleted
                                  ? 'text-white group-hover/cyl:text-emerald-300'
                                  : isActive
                                  ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(6,182,212,0.6)]'
                                  : 'text-slate-400 group-hover/cyl:text-slate-200'
                              }`}
                            >
                              {st.title}
                            </div>

                            <div
                              className={`text-[10px] sm:text-[11px] font-bold max-w-[130px] line-clamp-2 text-center leading-tight transition-colors ${
                                isCompleted
                                  ? 'text-emerald-400/90'
                                  : isActive
                                  ? 'text-cyan-400/90'
                                  : 'text-slate-500'
                              }`}
                              title={st.subtitle}
                            >
                              {st.subtitle}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* بطاقة تفاصيل المرحلة المحددة */}
              {(() => {
                const activeStageId = activeStageDetail ?? trainWorkflow?.currentStageNumber ?? 1;
                const stageObj = trainWorkflow?.stages.find((s) => s.id === activeStageId);
                if (!stageObj) return null;

                return (
                  <div className="mt-2 p-4 rounded-2xl bg-white/5 border border-slate-700/60 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-cyan-400">
                          تفاصيل المرحلة {stageObj.id}: {stageObj.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            stageObj.status === 'completed'
                              ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/60'
                              : stageObj.status === 'active'
                              ? 'bg-cyan-900/60 text-cyan-300 border border-cyan-700/60'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {stageObj.status === 'completed'
                            ? 'مكتملة ومحققة'
                            : stageObj.status === 'active'
                            ? 'المرحلة النشطة الحالية (Pulse)'
                            : 'معلقة / بانتظار الإجراء'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed font-medium whitespace-pre-wrap">
                        {stageObj.details}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {canEditComms && stageObj.id === 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(trainCommittee);
                            setShowCommitteeForm(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-indigo-500/30 shadow-xs"
                          title="تعديل أو إدخال رقم وتاريخ المصادقة"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>تعديل رقم المصادقة</span>
                        </button>
                      )}
                      {canEditComms && stageObj.id === 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(trainCommittee);
                            setShowCommitteeForm(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-cyan-500/30 shadow-xs"
                          title="تعديل رقم وتاريخ الأمر الإداري"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>تعديل رقم وتاريخ الأمر</span>
                        </button>
                      )}
                      {canEditComms && trainCommittee && (
                        <button
                          type="button"
                          onClick={() => setTrainStageEditModal({ committee: trainCommittee, stageId: stageObj.id, stageTitle: stageObj.title })}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-emerald-500/30"
                          title="تحديث بيانات هذه المرحلة وحفظها في السحابة"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>تحديث المرحلة</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedLetterItem(trainCommittee)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-amber-500/30"
                        title="توليد كتاب مخاطبة دوري لرئيس اللجنة"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>كتاب مخاطبة</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          ) : (
            /* شريط الدعوة الهادئ قبل اختيار أي لجنة */
            <div
              className="bg-slate-900/40 dark:bg-[#07110c]/70 backdrop-blur-xl border border-dashed border-cyan-500/30 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md text-slate-300"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0 shadow-[0_0_15px_rgba(6,182,212,0.3)] animate-pulse">
                  <GitCommit className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                    <span>شريط قطار المراحل التفاعلي (نظام اسطوانات المراحل السبعة المعتمدة)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">جاهز للاختيار</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    انقر على اسم أي لجنة في جدول اللجان أدناه لتشغيل شريط الاسطوانات وعرض مسار عملها خطوة بخطوة هنا.
                  </p>
                </div>
              </div>

              {scopedCommittees.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectTrainCommittee(scopedCommittees[0])}
                  className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl text-xs font-black shadow-lg shadow-cyan-600/30 transition-all flex items-center gap-1.5 shrink-0 active:scale-95 max-w-sm truncate"
                  title={scopedCommittees[0].name || scopedCommittees[0].subject}
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    عرض مسار أول لجنة ({(() => {
                      const txt = scopedCommittees[0].name || scopedCommittees[0].subject || '';
                      return txt.length > 30 ? txt.slice(0, 30) + '...' : txt;
                    })()})
                  </span>
                </button>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* شريط البحث والفلترة الذكية */}
      <div className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-xl p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 shadow-md space-y-3 print:hidden">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث برقم الإحالة، رقم وتاريخ الأمر، اسم اللجنة، أسماء الرئيس والأعضاء، موضوع اللجنة، الهيأة أو الفرع، أسباب التأخير..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl pr-11 pl-4 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 shadow-inner"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="all">كافة الحالات</option>
            <option value="مستمر">مستمر (قيد الإجراء)</option>
            <option value="منجز">منجز (مكتمل)</option>
            <option value="متأخر">متأخر (تجاوز المدة)</option>
            <option value="ملغاة">ملغاة</option>
          </select>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className={`rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold focus:outline-none max-w-[260px] transition-all ${
              entityFilter !== 'all'
                ? 'bg-cyan-500/20 border-2 border-cyan-500 text-cyan-800 dark:text-cyan-200 ring-2 ring-cyan-500/40 shadow-lg shadow-cyan-500/20'
                : 'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:border-cyan-500'
            }`}
          >
            <option value="all">كافة التشكيلات والهيئات والأفرع (عرض شامل)</option>

            <optgroup label="🏢 مقر الشركة والهيئات المركزية في بغداد">
              <option value="hq_all">🏢 مقر الشركة في بغداد (كافة الهيئات والأقسام المركزية) - رئيسي</option>
              <option value="الهيأة القانونية">هيأة الشؤون القانونية</option>
              <option value="الهيأة المالية">هيأة الشؤون المالية</option>
              <option value="الهيأة الهندسية">الهيأة الهندسية</option>
              <option value="هيأة التجهيز">هيأة التجهيز</option>
              <option value="هيأة التفتيش">هيأة التفتيش</option>
              <option value="هيأة الدراسات والتخطيط والمتابعة">هيأة الدراسات والتخطيط والمتابعة</option>
              <option value="هيأة المواد">هيأة المواد</option>
              <option value="هيأة النقل">هيأة النقل</option>
              <option value="هيأة توزيع بغداد">هيأة توزيع بغداد</option>
              <option value="قسم التنسيق والمتابعة المركزي">قسم التنسيق والمتابعة المركزي</option>
              <option value="قسم الرقابة والتدقيق الداخلي">قسم الرقابة والتدقيق الداخلي</option>
              <option value="قسم الإعلام المركزي">قسم الإعلام المركزي</option>
              <option value="مقر الشركة / هيأة النزاهة">مقر الشركة / هيأة النزاهة</option>
              <option value="مقر الشركة / بغداد">مقر الشركة / بغداد</option>
              <option value="محطات حكومية">محطات حكومية وكهربائية</option>
              <option value="شعبة تعقب المركبات GPRS">شعبة تعقب المركبات GPRS</option>
            </optgroup>

            <optgroup label="🌐 الهيئات التوزيعية الإقليمية (خارج مقر الشركة)">
              <option value="هيأة توزيع الفرات الأوسط">هيأة توزيع الفرات الأوسط</option>
              <option value="هيأة توزيع الجنوب">هيأة توزيع المنطقة الجنوبية</option>
              <option value="هيأة توزيع الشمال والغربية">هيأة توزيع المنطقة الغربية والشمالية</option>
            </optgroup>

            <optgroup label="📍 فروع المحافظات التوزيعية (خارج مقر الشركة)">
              <option value="فرع النجف الأشرف">فرع النجف الأشرف</option>
              <option value="فرع كربلاء المقدسة">فرع كربلاء المقدسة</option>
              <option value="فرع بابل">فرع بابل</option>
              <option value="فرع الديوانية">فرع الديوانية (القادسية)</option>
              <option value="فرع المثنى">فرع المثنى</option>
              <option value="فرع البصرة">فرع البصرة</option>
              <option value="فرع واسط">فرع واسط</option>
              <option value="فرع ميسان">فرع ميسان</option>
              <option value="فرع ذي قار">فرع ذي قار</option>
              <option value="فرع الأنبار">فرع الأنبار</option>
              <option value="فرع صلاح الدين">فرع صلاح الدين</option>
              <option value="فرع نينوى">فرع نينوى</option>
              <option value="فرع كركوك">فرع كركوك</option>
              <option value="فرع ديالى">فرع ديالى</option>
            </optgroup>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="all">كافة الأنواع</option>
            {uniqueTypes.map((t, idx) => (
              <option key={idx} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={activeSheetFilter}
            onChange={(e) => setActiveSheetFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 max-w-[200px]"
          >
            <option value="all">كافة الشيتات ({uniqueSheets.length})</option>
            {uniqueSheets.map((sh, idx) => (
              <option key={idx} value={sh.sheetName}>
                {sh.sheetName} ({sh.count})
              </option>
            ))}
          </select>
        </div>

        {/* أزرار التصفية السريعة (تُعرض الفئات التي تحتوي على قيود فعلية للجهة المحددة بدون أرقام وهمية) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
          <span className="text-[11px] font-bold text-slate-400">تصفية سريعة:</span>

          {(stats.integrity > 0 || onlyIntegrity) && (
            <button
              onClick={() => {
                setOnlyIntegrity(!onlyIntegrity);
                setSmartCategory('all');
              }}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                onlyIntegrity
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                  : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 hover:bg-purple-500/20'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              قضايا النزاهة ({stats.integrity})
            </button>
          )}

          {(stats.shortages > 0 || smartCategory === 'shortages') && (
            <button
              onClick={() => {
                setSmartCategory(smartCategory === 'shortages' ? 'all' : 'shortages');
                setOnlyIntegrity(false);
              }}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                smartCategory === 'shortages'
                  ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              لجان النقوصات ({stats.shortages})
            </button>
          )}

          {(stats.transport > 0 || smartCategory === 'transport') && (
            <button
              onClick={() => {
                setSmartCategory(smartCategory === 'transport' ? 'all' : 'transport');
                setOnlyIntegrity(false);
              }}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                smartCategory === 'transport'
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                  : 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 hover:bg-sky-500/20'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              هيأة النقل ({stats.transport})
            </button>
          )}

          {(stats.gprs > 0 || smartCategory === 'gprs') && (
            <button
              onClick={() => {
                setSmartCategory(smartCategory === 'gprs' ? 'all' : 'gprs');
                setOnlyIntegrity(false);
              }}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                smartCategory === 'gprs'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              تعقب GPRS ({stats.gprs})
            </button>
          )}

          {(stats.delayed > 0 || onlyDelayed) && (
            <button
              onClick={() => setOnlyDelayed(!onlyDelayed)}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                onlyDelayed
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              المتأخرة فقط ({stats.delayed})
            </button>
          )}

          {entityFilter !== 'all' && (
            <button
              onClick={() => setEntityFilter('all')}
              className="px-3 py-1 rounded-xl text-xs font-black bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/30 flex items-center gap-1.5 transition-all"
              title="إلغاء فلترة الجهة والعودة لعرض كافة جهات الشركة"
            >
              <Building className="w-3.5 h-3.5 text-cyan-200" />
              <span>الجهة: {entityFilter === 'hq_all' ? 'مقر الشركة (كافة هيئات بغداد)' : entityFilter}</span>
              <X className="w-3.5 h-3.5 hover:rotate-90 transition-transform" />
            </button>
          )}

          {(searchQuery || smartCategory !== 'all' || activeSheetFilter !== 'all' || statusFilter !== 'all' || entityFilter !== 'all' || typeFilter !== 'all' || onlyIntegrity || onlyDelayed) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSmartCategory('all');
                setActiveSheetFilter('all');
                setStatusFilter('all');
                setEntityFilter('all');
                setTypeFilter('all');
                setOnlyIntegrity(false);
                setOnlyDelayed(false);
              }}
              className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              إعادة ضبط الفلاتر
            </button>
          )}
        </div>
      </div>

      {/* ── شريط التبويبات الرئيسي: 1- اللجان التحقيقية المؤقتة، 2- اللجان التحقيقية الدائمية، 3- السجل المركزي الموحد ── */}
      <div className="flex flex-col md:flex-row items-center gap-3 p-2 bg-gradient-to-r from-slate-900/95 via-slate-800/95 to-slate-900/95 rounded-3xl border border-slate-700/70 shadow-2xl mb-4 print:hidden">
        {/* التبويب 1: اللجان التحقيقية المؤقتة (الأوامر الإدارية) */}
        <button
          type="button"
          onClick={() => {
            setCommitteesViewMode('investigative');
            setSelectedMonthSection('all');
          }}
          className={`flex-1 w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 shadow-md ${
            committeesViewMode === 'investigative'
              ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white ring-2 ring-cyan-400/50 shadow-cyan-600/30 scale-[1.01]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Clock className="w-4 h-4 text-cyan-300" />
          <span>
            {entityFilter !== 'all'
              ? `اللجان التحقيقية المؤقتة (${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter})`
              : isUserRestrictedToEntity
              ? `اللجان التحقيقية المؤقتة (${userExternalEntity})`
              : isDivisionView && normDivisionScope !== 'logistics'
              ? `اللجان التحقيقية المؤقتة (${divisionName || 'فروع الشعبة'})`
              : 'اللجان التحقيقية المؤقتة (الأوامر الإدارية)'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-white/20 text-white font-mono font-bold">
            {investigativeCommittees.length} أمر
          </span>
        </button>

        {/* التبويب 2: اللجان التحقيقية الدائمية */}
        <button
          type="button"
          onClick={() => {
            setCommitteesViewMode('permanent');
            setSelectedPermanentKey('all');
          }}
          className={`flex-1 w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 shadow-md ${
            committeesViewMode === 'permanent'
              ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white ring-2 ring-amber-400/50 shadow-amber-600/30 scale-[1.01]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Scale className="w-4 h-4 text-amber-300" />
          <span>
            {entityFilter !== 'all'
              ? `اللجان التحقيقية الدائمية (${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter})`
              : isUserRestrictedToEntity
              ? `اللجان التحقيقية الدائمية (${userExternalEntity})`
              : isDivisionView && normDivisionScope !== 'logistics'
              ? `اللجان التحقيقية الدائمية (${divisionName || 'فروع الشعبة'})`
              : 'اللجان التحقيقية الدائمية (16 لجنة في بغداد ومقر الشركة)'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-white/20 text-white font-mono font-bold">
            {permanentCommitteesList.length} لجنة ({permanentCommitteesList.reduce((acc, p) => acc + p.cases.length, 0)} قضية)
          </span>
        </button>

        {/* التبويب 3: السجل المركزي الموحد */}
        <button
          type="button"
          onClick={() => setCommitteesViewMode('unified')}
          className={`flex-1 w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 shadow-md ${
            committeesViewMode === 'unified'
              ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white ring-2 ring-indigo-400/50 shadow-indigo-600/30 scale-[1.01]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Layers className="w-4 h-4 text-indigo-300" />
          <span>
            {entityFilter !== 'all'
              ? `السجل المركزي الموحد (${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter})`
              : isUserRestrictedToEntity
              ? `السجل المركزي الموحد (${userExternalEntity})`
              : isDivisionView && normDivisionScope !== 'logistics'
              ? `السجل المركزي الموحد (${divisionName || 'فروع الشعبة'})`
              : 'السجل المركزي الموحد (كافة اللجان)'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-white/20 text-white font-mono font-bold">
            {entityScopedCommittees.length} سجل
          </span>
        </button>
      </div>

      {/* شريط الإضافة والإدخال — داخل قسم اللجان بجانب تبويبات (المؤقتة / الدائمية / السجل الموحد) */}
      {(canEditComms || isUserRestrictedToEntity) && (
        <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 p-3 rounded-3xl bg-slate-900/70 border border-slate-700/60 print:hidden">
          {isUserRestrictedToEntity && (
            <span className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 ml-auto">
              إدخالات {userExternalEntity} • {filteredCommittees.length} لجنة
            </span>
          )}
          {/* أزرار الإضافة الذكية المتكيفة مع نمط العرض النشط */}
          {canEditComms && (
            <>
              {committeesViewMode === 'investigative' ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setShowCommitteeForm(true);
                  }}
                  className="px-4 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/20 transition-all active:scale-95"
                  title="إضافة أمر إداري أو لجنة تحقيقية مؤقتة جديدة"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ أمر إداري / لجنة مؤقتة</span>
                </button>
              ) : committeesViewMode === 'permanent' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const activePerm = permanentCommitteesList.find((p) => p.key === selectedPermanentKey) || permanentCommitteesList[0];
                      setTargetPermKeyForCase(activePerm?.key || 'perm_hq_1');
                      setShowAddCaseToPermModal(true);
                    }}
                    className="px-3.5 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md shadow-amber-600/20 transition-all active:scale-95"
                    title="إضافة قضية أو إحالة جديدة للجنة الدائمية النشطة"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ إضافة قضية للجنة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddPermanentModal(true)}
                    className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                    title="تشكيل وإضافة لجنة تحقيقية دائمية جديدة وتخصيص تبويب لها"
                  >
                    <FolderPlus className="w-4 h-4" />
                    <span>+ لجنة دائمية جديدة</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setShowCommitteeForm(true);
                  }}
                  className="px-4 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/20 transition-all active:scale-95"
                  title="إضافة لجنة تحقيقية أو دائمية جديدة"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ لجنة جديدة</span>
                </button>
              )}
            </>
          )}
          {isUserRestrictedToEntity && (
            <>
            <button
              type="button"
              onClick={() => exportSampleCommitteesXlsx('blank', userExternalEntity)}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/25 transition-all"
              title="تنزيل نموذج إكسل فارغ مهيأ ومخصص لفرعكم لتعبئته وإعادة إرفاقه"
            >
              <FileText className="w-4 h-4" />
              <span>نموذج إكسل فارغ</span>
            </button>
            {canEditComms && (
              <button
                type="button"
                onClick={() => committeesFileRef.current?.click()}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-amber-600/25 transition-all"
                title="إرفاق وتدقيق ملف إكسل مملوء باللجان والقضايا الخاصة بفرعكم"
              >
                <Upload className="w-4 h-4" />
                <span>إرفاق وتدقيق إكسل</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => exportComprehensiveCommitteesXlsx(entityScopedCommittees, entityFilter !== 'all' ? (entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter) : userExternalEntity)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition-all"
              title="سحب وتصدير كافة بيانات اللجان الخاصة بفرعكم إلى إكسل"
            >
              <Download className="w-4 h-4" />
              <span>سحب Excel ({entityScopedCommittees.length})</span>
            </button>
            <button
              type="button"
              onClick={() => printComprehensiveCommitteesReport(filteredCommittees, userExternalEntity)}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/25 transition-all"
              title="سحب وطباعة تقرير رسمي PDF خاص بفرعكم"
            >
              <Printer className="w-4 h-4" />
              <span>سحب PDF</span>
            </button>
            </>
          )}
        </div>
      )}

      {/* تم إلغاء شريط مؤشر الأشهر والسنوات بناءً على طلب المستخدم لعرض كافة الأوامر واللجان دون حجب أو فقدان معلومات */}

      {/* ========================================================================= */}
      {/* شريط التحكم الثابت بالجدول: السلايد الأفقي + التكبير/التصغير وملاءمة الشاشة */}
      {/* هذا الشريط ثابت (Sticky) ليبقى مرئياً دائماً في كافة الواجهات والتبويبات */}
      {/* ========================================================================= */}
      <div className="sticky top-2 z-30 bg-white/95 dark:bg-[#07110c]/95 backdrop-blur-2xl p-3 sm:p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-2xl flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 print:hidden">
        {/* سلايد التمرير الأفقي بين الأعمدة الـ 14 */}
        <div className="flex-1 flex items-center gap-3 bg-slate-50 dark:bg-slate-900/90 p-2 px-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-inner">
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200 shrink-0">
            <MoveHorizontal className="w-4 h-4 text-cyan-500" />
            <span>سلايد سحب الجدول:</span>
          </div>
          <button
            type="button"
            onClick={() => scrollStep('right')}
            title="تمرير يميناً (بداية الأعمدة)"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              min={0}
              max={100}
              value={scrollPercent}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 hover:accent-cyan-400 transition-all"
            />
          </div>
          <button
            type="button"
            onClick={() => scrollStep('left')}
            title="تمرير يساراً (نهاية الأعمدة)"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-[11px] font-black text-cyan-600 dark:text-cyan-400 min-w-[35px] text-center font-mono">
            {Math.round(scrollPercent)}%
          </div>
        </div>

        {/* أدوات تكبير وتصغير الجدول وملاءمة الشاشة وملء الشاشة */}
        <div className="flex items-center justify-end gap-2 shrink-0 flex-wrap">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400 hidden sm:inline">حجم العرض:</span>
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTableZoom((z) => Math.max(0.48, Number((z - 0.05).toFixed(2))));
                setIsFitToWidth(false);
              }}
              title="تصغير الجدول"
              className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              title="إعادة ضبط الحجم الافتراضي (100%)"
              className="px-2 py-1 text-xs font-black text-slate-800 dark:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors font-mono"
            >
              {Math.round(tableZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => {
                setTableZoom((z) => Math.min(1.35, Number((z + 0.05).toFixed(2))));
                setIsFitToWidth(false);
              }}
              title="تكبير الجدول"
              className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* زر ملاءمة عرض الشاشة التلقائي لكافة الأعمدة أو إلغاؤه */}
          <button
            type="button"
            onClick={handleToggleFitToWidth}
            className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 transition-all shadow-sm border ${
              isFitToWidth || tableZoom < 0.98
                ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border-amber-500/40'
                : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
            }`}
            title={
              isFitToWidth || tableZoom < 0.98
                ? 'إلغاء ملاءمة العرض والرجوع للحجم الطبيعي 100%'
                : 'ملاءمة كامل الأعمدة ضمن عرض شاشتك الحالية دون الحاجة للتمرير'
            }
          >
            {isFitToWidth || tableZoom < 0.98 ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 text-amber-500 animate-spin-once" />
                <span>إلغاء الملاءمة (100%)</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>ملاءمة عرض الشاشة</span>
              </>
            )}
          </button>

          {/* زر صريح لإلغاء الملاءمة إذا كان المقياس معدلاً */}
          {(isFitToWidth || tableZoom < 0.98) && (
            <button
              type="button"
              onClick={handleResetZoom}
              className="px-2.5 py-2 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-black flex items-center gap-1 transition-all"
              title="إلغاء ملاءمة العرض والعودة لـ 100%"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          )}

          {/* زر استعراض ملء الشاشة */}
          <button
            type="button"
            onClick={() => setIsFullscreenTable(!isFullscreenTable)}
            className={`px-3.5 py-2 rounded-2xl border text-xs font-black transition-all flex items-center gap-1.5 shadow-sm ${
              isFullscreenTable
                ? 'bg-rose-500 text-white border-rose-500 shadow-rose-500/30'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
            title={isFullscreenTable ? 'الخروج من وضع ملء الشاشة (ESC)' : 'استعراض الجدول بملء الشاشة'}
          >
            {isFullscreenTable ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>خروج من ملء الشاشة</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span>استعراض بملء الشاشة</span>
              </>
            )}
          </button>
        </div>
      </div>

      {committeesViewMode !== 'permanent' ? (
        <>

      {/* ========================================================================= */}
      {/* جدول اللجان الرئيسي - الأعمدة الـ 14 المعتمدة في ملف "النظام الجديد لمتابعة اللجان" */}
      {/* يدعم السحب بالماوس (Drag-to-scroll) وترويسة ثابتة وأعمدة مريحة */}
      {/* ========================================================================= */}
      <div
        className={`bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-xl rounded-[2.5rem] border border-slate-200/70 dark:border-slate-800/70 shadow-2xl overflow-hidden transition-all print:hidden ${
          isFullscreenTable
            ? 'fixed inset-2 sm:inset-4 z-[300] bg-white dark:bg-[#07110c] backdrop-blur-3xl p-3 sm:p-5 flex flex-col justify-between shadow-[0_0_80px_rgba(0,0,0,0.85)] border-2 border-slate-700/80'
            : ''
        }`}
      >
        {/* شريط التحكم العلوي المدمج داخل نافذة ملء الشاشة لضمان وجود زر خروج واضح وبارز دائماً */}
        {isFullscreenTable && (
          <div className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-xl p-3 sm:p-4 mb-3 rounded-2xl border border-slate-700/80 shadow-2xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                <Maximize2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm sm:text-base text-white flex items-center gap-2">
                  <span>استعراض جدول اللجان الشامل بملء الشاشة</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono border border-cyan-500/30">
                    14 عموداً معتمداً
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  يمكنك السحب بالماوس يميناً ويساراً، أو التكبير والتصغير وملاءمة العرض أو الضغط على زر الخروج
                </p>
              </div>
            </div>

            {/* أدوات السلايد والتكبير والخروج المباشر */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {/* شريط السلايد المصغر */}
              <div className="flex items-center gap-2 bg-slate-800/90 px-3 py-1.5 rounded-xl border border-slate-700">
                <MoveHorizontal className="w-4 h-4 text-cyan-400" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={scrollPercent}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  className="w-24 sm:w-36 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
                <span className="text-xs font-mono font-black text-cyan-400">{Math.round(scrollPercent)}%</span>
              </div>

              {/* أزرار التكبير والتصغير */}
              <div className="flex items-center gap-1 bg-slate-800/90 p-1 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setTableZoom((z) => Math.max(0.48, Number((z - 0.05).toFixed(2))));
                    setIsFitToWidth(false);
                  }}
                  title="تصغير"
                  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="إعادة ضبط 100%"
                  className="px-2 py-0.5 text-xs font-mono font-black text-white hover:bg-slate-700 rounded"
                >
                  {Math.round(tableZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableZoom((z) => Math.min(1.35, Number((z + 0.05).toFixed(2))));
                    setIsFitToWidth(false);
                  }}
                  title="تكبير"
                  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              {/* ملاءمة الشاشة داخل وضع ملء الشاشة */}
              <button
                type="button"
                onClick={handleToggleFitToWidth}
                className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all border ${
                  isFitToWidth || tableZoom < 0.98
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                    : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/30'
                }`}
                title={isFitToWidth || tableZoom < 0.98 ? 'إلغاء ملاءمة العرض والرجوع لـ 100%' : 'ملاءمة كامل الأعمدة للشاشة'}
              >
                {isFitToWidth || tableZoom < 0.98 ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                    <span>إلغاء الملاءمة (100%)</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>ملاءمة عرض الشاشة</span>
                  </>
                )}
              </button>

              {/* زر خروج مميز جداً وكبير من ملء الشاشة */}
              <button
                type="button"
                onClick={() => {
                  setIsFullscreenTable(false);
                  showToast('تم الخروج من وضع ملء الشاشة', 'success');
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all border border-rose-400 active:scale-95"
                title="الخروج من وضع ملء الشاشة (ESC)"
              >
                <Minimize2 className="w-4 h-4" />
                <span>خروج من ملء الشاشة (Esc)</span>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div
          ref={tableContainerRef}
          onScroll={handleTableScroll}
          onMouseDown={handleMouseDown}
          onMouseLeave={handleMouseLeaveOrUp}
          onMouseUp={handleMouseLeaveOrUp}
          onMouseMove={handleMouseMove}
          className={`table-container-scrollable overflow-x-auto custom-scrollbar select-none ${isDraggingTable ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{ maxHeight: isFullscreenTable ? 'calc(100vh - 165px)' : '72vh' }}
        >
          <div style={{ zoom: tableZoom }}>
            <table className="w-full text-right text-xs sm:text-sm min-w-[2500px] border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-900 text-white shadow-md border-b border-slate-800">
                <tr>
                  {/* 1. التسلسل */}
                  <th className="p-3.5 text-center font-black w-14 border-l border-slate-800">ت</th>
                  {/* 2. اسم اللجنة */}
                  <th className="p-3.5 font-black min-w-[260px] border-l border-slate-800">أسم اللجنة</th>
                  {/* 3. رقم الامر */}
                  <th className="p-3.5 font-black min-w-[130px] text-center border-l border-slate-800">رقم الامر</th>
                  {/* 4. تاريخ الامر */}
                  <th className="p-3.5 font-black min-w-[130px] text-center border-l border-slate-800">تاريخ الامر</th>
                  {/* 5. اسماء رئيس واعضاء اللجنة */}
                  <th className="p-3.5 font-black min-w-[280px] border-l border-slate-800">اسماء رئيس واعضاء اللجنة</th>
                  {/* 6. الموضوع ورقم كتاب الاحالة */}
                  <th className="p-3.5 font-black min-w-[320px] border-l border-slate-800">الموضوع ورقم كتاب الاحالة</th>
                  {/* 7. اجراءاتنا */}
                  <th className="p-3.5 font-black min-w-[220px] border-l border-slate-800">اجراءاتنا</th>
                  {/* 8. اجابات رؤوساء اللجان */}
                  <th className="p-3.5 font-black min-w-[220px] border-l border-slate-800">اجابات رؤوساء اللجان</th>
                  {/* 9. حالة اللجنة */}
                  <th className="p-3.5 font-black min-w-[130px] text-center border-l border-slate-800">حالة اللجنة</th>
                  {/* 10. رفع التوصيات الى الهيأة القانونية */}
                  <th className="p-3.5 font-black min-w-[180px] border-l border-slate-800">رفع التوصيات الى الهيأة القانونية</th>
                  {/* 11. المصادقة */}
                  <th className="p-3.5 font-black min-w-[150px] text-center border-l border-slate-800">المصادقة</th>
                  {/* 12. صدر الامر الاداري بالتوصيات */}
                  <th className="p-3.5 font-black min-w-[190px] text-center border-l border-slate-800">صدر الامر الاداري بالتوصيات</th>
                  {/* 13. ملاحظات */}
                  <th className="p-3.5 font-black min-w-[200px] border-l border-slate-800">ملاحظات</th>
                  {/* 14. اسم الهيأة او الفرع */}
                  <th className="p-3.5 font-black min-w-[170px] max-w-[220px] border-l border-slate-800">اسم الهيأة او الفرع</th>
                  {/* 15. اسم المدخل */}
                  <th className="p-3.5 font-black min-w-[160px] text-center border-l border-slate-800">اسم المدخل</th>
                  {/* 16. إجراءات */}
                  <th className="p-2 font-black w-20 min-w-[76px] max-w-[85px] text-center sticky left-0 bg-slate-900/95 backdrop-blur-sm z-30 shadow-[-4px_0_12px_rgba(0,0,0,0.3)] border-r border-slate-800">
                    إجراءات
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/50 font-bold bg-white dark:bg-[#07110c]">
                {currentRows.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="p-16 text-center text-slate-400">
                      <AlertCircle className="w-10 h-10 mx-auto mb-3 text-slate-300 opacity-60" />
                      لا توجد لجان مطابقة لمعايير البحث والفلترة المحددة.
                    </td>
                  </tr>
                ) : (
                  currentRows.map((c, i) => {
                    const absoluteIndex = indexOfFirstRow + i + 1;
                    const normStatus = normalizeStatus(c.status || c.statusRaw, c);
                    const isDelayed = normStatus === 'متأخر';
                    const isDone = normStatus === 'منجز';
                    const isCancelled = normStatus === 'ملغاة';
                    const isIntegrity = isIntegrityCase(c);
                    const { directSubCases, relatedFromOther, totalCount } = getSubCasesForCommittee(c);
                    const isSlideExpanded = expandedOrderId === c.id;

                    const orderNo = c.orderNumber || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[0].trim() : (c.adminOrderNumber || c.adminOrderNumberAndDate || '-'));
                    const orderDt = c.orderDate || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[1].trim() : (c.adminOrderDate || '-'));
                    const rowWorkflow = getCommitteeWorkflow(c);

                    return (
                      <React.Fragment key={c.id || i}>
                        <tr
                          className={`hover:bg-cyan-50/40 dark:hover:bg-cyan-950/20 transition-colors border-b border-slate-200/40 dark:border-slate-800/40 ${
                            isDelayed ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                          }`}
                        >
                          {/* 1. ت */}
                          <td className="p-3 text-center text-slate-500 font-black border-l border-slate-200/40 dark:border-slate-800/40 font-mono">
                            {c.seq || absoluteIndex}
                          </td>

                          {/* 2. أسم اللجنة */}
                          <td
                            onClick={() => handleSelectTrainCommittee(c)}
                            className={`p-3 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100 border-l border-slate-200/40 dark:border-slate-800/40 font-black cursor-pointer group/namecell transition-colors ${
                              trainCommittee?.id === c.id
                                ? 'bg-cyan-500/10 dark:bg-cyan-500/20 ring-2 ring-inset ring-cyan-500'
                                : 'hover:bg-cyan-50/60 dark:hover:bg-cyan-950/40'
                            }`}
                            title="انقر لتشغيل وعرض قطار المراحل التفاعلي لهذه اللجنة أعلاه"
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className="group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                                {c.name || c.subject || '-'}
                              </span>
                              {trainCommittee?.id === c.id && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-cyan-600 dark:text-cyan-400 bg-cyan-100 dark:bg-cyan-900/60 px-1.5 py-0.5 rounded-md shrink-0">
                                  <Zap className="w-2.5 h-2.5" />
                                  معروض
                                </span>
                              )}
                            </div>

                            {/* شارات الشيت والتصنيف الفئوي */}
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {c.sheetName && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                                  <Layers className="w-2.5 h-2.5" />
                                  {c.sheetName}
                                </span>
                              )}
                              {c.categoryLabel && c.categoryLabel !== c.sheetName && (
                                <span className="inline-block px-1.5 py-0.5 rounded-lg text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                  {c.categoryLabel}
                                </span>
                              )}
                              {isIntegrity && !c.sheetName?.includes('نزاهة') && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                                  <ShieldAlert className="w-3 h-3" />
                                  قضية نزاهة
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 3. رقم الامر + زر السلايد */}
                          <td className="p-3 text-center text-slate-800 dark:text-slate-100 font-bold border-l border-slate-200/40 dark:border-slate-800/40">
                            <div className="font-black text-cyan-600 dark:text-cyan-400 font-mono">
                              {orderNo}
                            </div>
                            {(() => {
                              const coreNo = extractCoreOrderNo(orderNo);
                              const rowKey = String(c.id || `idx_${i}`);
                              const att = resolveOrderAttachment(coreNo, (c as any).customOrderAttachment, rowKey);
                              const canLink = canEditComms && !isUserRestrictedToEntity;
                              if (!att && !canLink) return null;
                              const badgeCls =
                                att?.type === 'incoming'
                                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                  : att?.type === 'outgoing'
                                  ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border-sky-500/40'
                                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-500/40';
                              return (
                                <div className="mt-1 flex items-center justify-center gap-1">
                                  {att ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPreviewOrderAttachment({
                                          url: att.url,
                                          downloadUrl: att.downloadUrl || att.url,
                                          label: att.label || 'كتاب الوارد',
                                          bookNo: att.bookNo || coreNo,
                                          subject: att.subject,
                                          bookDate: att.bookDate,
                                          fileName: att.fileName,
                                        });
                                      }}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black border transition-all ${badgeCls}`}
                                      title={`فتح ${att.label} رقم (${att.bookNo || coreNo})${att.subject ? ` — ${att.subject}` : ''}${Array.isArray(att.verifiedBy) && att.verifiedBy.length > 0 ? ` | تم التدقيق حسب: ${att.verifiedBy.join(' + ')}` : ''}`}
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>{att.label}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openLinkAttachmentModal({
                                          targetKind: 'committee',
                                          targetId: rowKey,
                                          title: String(c.name || c.subject || `أمر ${orderNo}`),
                                          defaultOrderNo: String(orderNo || ''),
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-300/70 dark:border-slate-700 transition-all"
                                      title="ربط كتاب الأمر الإداري من البريد الوارد أو الصادر"
                                    >
                                      <Link2 className="w-3 h-3" />
                                      <span>ربط كتاب</span>
                                    </button>
                                  )}
                                  {att && canLink && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openLinkAttachmentModal({
                                          targetKind: 'committee',
                                          targetId: rowKey,
                                          title: String(c.name || c.subject || `أمر ${orderNo}`),
                                          defaultOrderNo: String(orderNo || ''),
                                          currentAtt: att,
                                        });
                                      }}
                                      className="p-0.5 rounded-md bg-slate-200/80 hover:bg-amber-500/25 dark:bg-slate-800 text-slate-500 hover:text-amber-400 border border-slate-300/60 dark:border-slate-700 transition-all"
                                      title="تعديل أو تغيير الكتاب المرفق"
                                    >
                                      <Edit className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                            <div className="mt-1.5 flex justify-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedOrderId(isSlideExpanded ? null : (c.id || `idx_${i}`));
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black border transition-all shadow-sm ${
                                  isSlideExpanded
                                    ? 'bg-cyan-600 text-white border-cyan-500 shadow-cyan-600/30 ring-2 ring-cyan-400/50'
                                    : totalCount > 0
                                    ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 border-cyan-500/40'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                                }`}
                                title="فتح السلايد الداخلي للقضايا المشتقة"
                              >
                                <Sliders className="w-3 h-3 text-cyan-500" />
                                <span>السلايد ({totalCount})</span>
                                {isSlideExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                              </button>
                            </div>
                          </td>

                          {/* 4. تاريخ الامر */}
                          <td className="p-3 text-center text-slate-700 dark:text-slate-300 font-bold border-l border-slate-200/40 dark:border-slate-800/40 font-mono text-xs">
                            {orderDt}
                          </td>

                          {/* 5. اسماء رئيس واعضاء اللجنة */}
                          <td className="p-3 whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-')}
                          </td>

                          {/* 6. الموضوع ورقم كتاب الاحالة */}
                          <td className="p-3 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.subject || c.name || c.issues || '-'}
                          </td>

                          {/* 7. اجراءاتنا */}
                          <td className="p-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.followupInquiries || '-'}
                          </td>

                          {/* 8. اجابات رؤوساء اللجان */}
                          <td className="p-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.headResponse || '-'}
                          </td>

                          {/* 9. حالة اللجنة */}
                          <td className="p-3 text-center border-l border-slate-200/40 dark:border-slate-800/40">
                            <span
                              className={`inline-block px-3 py-1 rounded-xl text-xs font-black shadow-sm ${
                                isDone
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                  : isDelayed
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 animate-pulse'
                                  : isCancelled
                                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-400 dark:border-slate-700'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                              }`}
                            >
                              {isCancelled ? 'ملغاة' : isDone ? 'منجز' : (c.status || c.statusRaw || 'مستمر')}
                            </span>
                          </td>

                          {/* 10. رفع التوصيات الى الهيأة القانونية */}
                          <td className="p-3 whitespace-pre-wrap text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.legalRecommendations || '-'}
                          </td>

                          {/* 11. المصادقة */}
                          <td className="p-3 text-center text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.dgApproval || '-'}
                          </td>

                          {/* 12. صدر الامر الاداري بالتوصيات */}
                          <td className="p-3 whitespace-pre-wrap text-center text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.orderIssued ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-black bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                <Stamp className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                <span>{c.orderIssued}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium text-xs">-</span>
                            )}
                          </td>

                          {/* 13. ملاحظات */}
                          <td className="p-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.notes || c.delayReasons || '-'}
                          </td>

                          {/* 14. اسم الهيأة او الفرع */}
                          <td className="p-3 text-slate-700 dark:text-slate-300 font-bold border-l border-slate-200/40 dark:border-slate-800/40 min-w-[170px] max-w-[220px]">
                            <div className="flex items-start gap-1.5 whitespace-normal break-words leading-relaxed text-xs sm:text-sm">
                              <Building className="w-3.5 h-3.5 text-cyan-500/70 shrink-0 mt-0.5" />
                              <span>{getSafeWorkplace(c)}</span>
                            </div>
                          </td>

                          {/* 15. اسم المدخل */}
                          <td
                            data-filter-value={entrantLabelOf(c) || 'مدخل بيانات النظام'}
                            className="p-3 text-center border-l border-slate-200/40 dark:border-slate-800/40 text-xs font-bold text-slate-700 dark:text-slate-300 min-w-[160px]"
                          >
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-xs">
                              <User className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                              <span className="max-w-[180px] text-right leading-snug" title={entrantLabelOf(c) || 'مدخل بيانات النظام'}>
                                <span className="block truncate">{entrantInfoOf(c).name || 'مدخل بيانات النظام'}</span>
                                {entrantInfoOf(c).entity && <span className="block truncate text-[10px] text-cyan-600 dark:text-cyan-300/80">{entrantInfoOf(c).entity}</span>}
                              </span>
                            </div>
                          </td>

                          {/* 16. إجراءات (ترتيب عمودي طولي مريح وأنيق ومضغوط) */}
                          <td className="p-2 text-center sticky left-0 bg-white/95 dark:bg-[#07110c]/95 backdrop-blur-sm z-10 shadow-[-4px_0_12px_rgba(0,0,0,0.12)] border-r border-slate-200/60 dark:border-slate-800/60 w-20 min-w-[76px] max-w-[85px]">
                            <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100/80 dark:bg-slate-900/80 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
                              {/* 1. عرض التفاصيل الكاملة */}
                              <button
                                type="button"
                                onClick={() => setSelectedDetail(c)}
                                className="w-7 h-7 flex items-center justify-center bg-cyan-500/10 hover:bg-cyan-500 text-cyan-600 dark:text-cyan-400 hover:text-white rounded-lg border border-cyan-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="عرض كافة التفاصيل والـ 14 حقلاً للجنة"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {/* 2. تتبع مسار الإنجاز والمراحل الستة (شريط قطار الاسطوانات) */}
                              <button
                                type="button"
                                onClick={() => handleSelectTrainCommittee(c)}
                                className="w-7 h-7 flex items-center justify-center bg-cyan-500/10 hover:bg-cyan-500 text-cyan-600 dark:text-cyan-400 hover:text-white rounded-lg border border-cyan-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="عرض قطار مراحل اللجنة في الشريط التفاعلي أعلى الجدول"
                              >
                                <GitCommit className="w-3.5 h-3.5" />
                              </button>

                              {/* 2. تعديل بيانات اللجنة */}
                              {canEditComms ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingItem(c);
                                    setShowCommitteeForm(true);
                                  }}
                                  className="w-7 h-7 flex items-center justify-center bg-blue-500/10 hover:bg-blue-600 text-blue-600 dark:text-blue-400 hover:text-white rounded-lg border border-blue-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                  title="تعديل بيانات اللجنة"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <div className="w-7 h-7" />
                              )}

                              {/* 3. كتاب مخاطبة دوري (كل 10 أيام) */}
                              <button
                                type="button"
                                onClick={() => setSelectedLetterItem(c)}
                                className="w-7 h-7 flex items-center justify-center bg-amber-500/10 hover:bg-amber-600 text-amber-600 dark:text-amber-400 hover:text-white rounded-lg border border-amber-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="توليد كتاب مخاطبة رسمي لرئيس اللجنة (دوري كل 10 أيام)"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>

                              {/* 4. فتح السلايد الجانبي */}
                              <button
                                type="button"
                                onClick={() => setSlideDrawerItem(c)}
                                className="w-7 h-7 flex items-center justify-center bg-indigo-500/10 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-400 hover:text-white rounded-lg border border-indigo-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="فتح السلايد الجانبي للجنة"
                              >
                                <Sliders className="w-3.5 h-3.5" />
                              </button>

                              {/* 5. إضافة قضية مشتقة */}
                              {canEditComms && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSubCaseModalCommittee(c);
                                  setEditingSubCase(null);
                                }}
                                className={`h-7 flex items-center justify-center bg-emerald-500/10 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white rounded-lg border border-emerald-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs ${
                                  canDeleteTemporaryCommittee && c.id ? 'w-7' : 'col-span-2 w-full gap-1 px-1'
                                }`}
                                title="إضافة قضية خاصة أو مشتقة تابعة لهذه اللجنة"
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                                {(!canDeleteTemporaryCommittee || !c.id) && <span className="text-[10px] font-black">قضية</span>}
                              </button>
                              )}

                              {/* 6. حذف اللجنة (متاح لموظفي ومنتسبي شعبة اللوجستية والمخولين) */}
                              {canDeleteTemporaryCommittee && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const cTitle = c.name || c.subject || 'هذه اللجنة';
                                    const cOrder = c.orderNumber || c.adminOrderNumberAndDate || '-';
                                    globalShowConfirm(
                                      `هل أنت متأكد من حذف اللجنة "${cTitle}" نهائياً من النظام؟\n\n📌 التفاصيل: رقم الأمر (${cOrder}) - جهة العمل (${c.workplace || '-'})\n⚠️ سيتم حذف اللجنة وكافة بياناتها نهائياً وتوثيق الإجراء في سجل العمليات.`,
                                      async () => {
                                        await executeDeleteCommitteeItem(c, {
                                          toastText: 'تم حذف اللجنة بنجاح',
                                          activityType: 'حذف لجنة مؤقتة',
                                          activityDesc: `تم حذف اللجنة المؤقتة (${cTitle}) برقم أمر (${cOrder}) لجهة (${c.workplace || '-'}) من قبل موظف شعبة اللوجستية`,
                                        });
                                      }
                                    );
                                  }}
                                  className="w-7 h-7 flex items-center justify-center bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-lg border border-rose-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                  style={{ display: canDeleteComms ? undefined : "none" }} title="حذف اللجنة نهائياً (موظفي شعبة اللوجستية)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* ========================================================================= */}
                        {/* السلايد الداخلي: القضايا المشتقة التابعة للجنة تنزل مباشرة أسفل السطر */}
                        {/* ========================================================================= */}
                        {isSlideExpanded && (
                          <tr key={`slide-row-${c.id || i}`} className="bg-slate-100/95 dark:bg-slate-900/95 border-y-2 border-cyan-500/50">
                            <td colSpan={16} className="p-4 sm:p-6">
                              <div className="bg-white dark:bg-[#07110c] rounded-3xl p-5 border border-cyan-500/30 shadow-2xl space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-3">
                                  <div className="flex items-center gap-3">
                                    <span className="p-2.5 bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 rounded-2xl border border-cyan-500/30">
                                      <Sliders className="w-5 h-5" />
                                    </span>
                                    <div>
                                      <h4 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
                                        <span>السلايد الداخلي للقضايا المشتقة: {c.adminOrderNumberAndDate || c.name}</span>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                                          {totalCount} قضايا
                                        </span>
                                      </h4>
                                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                                        رئيس اللجنة: <span className="text-slate-700 dark:text-slate-200 font-black">{c.headName || 'غير محدد'}</span> | الهيأة: {getSafeWorkplace(c)}
                                      </p>
                                    </div>
                                  </div>

                                  {canEditComms && (<div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSubCaseModalCommittee(c);
                                        setEditingSubCase(null);
                                      }}
                                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
                                    >
                                      <PlusCircle className="w-4 h-4" />
                                      <span>+ إضافة قضية مشتقة جديدة</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActionModalItem(c)}
                                      className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black rounded-xl shadow-md shadow-cyan-600/20 flex items-center gap-1.5 transition-all"
                                    >
                                      <BookmarkCheck className="w-4 h-4" />
                                      <span>إضافة إجراء متابعة</span>
                                    </button>
                                  </div>)}
                                </div>

                                {/* قائمة القضايا المشتقة والمرتبطة بالأمر بتفاصيل كاملة مثل اللجنة */}
                                {totalCount === 0 ? (
                                  <div className="p-8 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
                                    <FolderPlus className="w-8 h-8 mx-auto mb-2 opacity-50 text-cyan-500" />
                                    <p className="text-xs font-bold">لا توجد قضايا مشتقة مسجلة لهذه اللجنة حالياً.</p>
                                    {canEditComms && (<button
                                      type="button"
                                      onClick={() => {
                                        setSubCaseModalCommittee(c);
                                        setEditingSubCase(null);
                                      }}
                                      className="mt-2 text-xs font-black text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      إدراج أول قضية خاصة بهذه اللجنة الآن
                                    </button>)}
                                  </div>
                                ) : (
                                  <div className="space-y-4">
                                    {/* 1. القضايا المشتقة المباشرة */}
                                    {directSubCases.map((sc, scIdx) => renderDetailedCaseCard(sc, scIdx, true, c))}

                                    {/* 2. القضايا المرتبطة عبر نفس الأمر الإداري إن وجدت */}
                                    {relatedFromOther.map((rc, rcIdx) => renderDetailedCaseCard(rc, directSubCases.length + rcIdx, false, c))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* شريط ترقيم الصفحات والعدد */}
        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-50/80 dark:bg-slate-900/80">
          <div className="text-xs font-bold text-slate-500">
            عرض {Math.min(filteredCommittees.length, indexOfFirstRow + 1)} - {Math.min(filteredCommittees.length, indexOfLastRow)} من إجمالي {filteredCommittees.length} لجنة مسجلة
          </div>

          <div className="flex items-center gap-2">
            <select
              value={rowsPerPage}
              onChange={(e) => setRowsPerPage(Number(e.target.value))}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value={15}>15 بالصفحة</option>
              <option value={20}>20 بالصفحة</option>
              <option value={50}>50 بالصفحة</option>
              <option value={100}>100 بالصفحة</option>
              <option value={300}>عرض الكل</option>
            </select>

            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-xs font-black px-2">
              صفحة {currentPage} من {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
        </>
      ) : (
        /* ── منظومة اللجان التحقيقية الدائمية وقضاياها (تبويب لكل لجنة وبداخلها قضاياها) ── */
        <div className={`bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-xl rounded-[2.5rem] p-6 shadow-xl border border-amber-500/30 space-y-6 transition-all ${
          isFullscreenTable
            ? 'fixed inset-2 sm:inset-4 z-[300] bg-white dark:bg-[#07110c] backdrop-blur-3xl p-4 sm:p-6 overflow-y-auto shadow-[0_0_80px_rgba(0,0,0,0.85)] border-2 border-amber-500/80'
            : ''
        }`}>
          {/* شريط التحكم العلوي المدمج داخل وضع ملء الشاشة للجان الدائمية */}
          {isFullscreenTable && (
            <div className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-xl p-3 sm:p-4 mb-3 rounded-2xl border border-amber-500/60 shadow-2xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-white flex items-center gap-2">
                    <span>استعراض منظومة اللجان التحقيقية الدائمية بملء الشاشة</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    استعراض مريح لكافة قضايا ومحاور اللجان الدائمية مع التكبير والتصغير وملاءمة العرض
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-end">
                {/* سلايد مصغر */}
                <div className="flex items-center gap-2 bg-slate-800/90 px-3 py-1.5 rounded-xl border border-slate-700">
                  <MoveHorizontal className="w-4 h-4 text-amber-400" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={scrollPercent}
                    onChange={(e) => handleSliderChange(Number(e.target.value))}
                    className="w-24 sm:w-36 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                  <span className="text-xs font-mono font-black text-amber-400">{Math.round(scrollPercent)}%</span>
                </div>

                {/* أزرار التكبير */}
                <div className="flex items-center gap-1 bg-slate-800/90 p-1 rounded-xl border border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setTableZoom((z) => Math.max(0.48, Number((z - 0.05).toFixed(2))));
                      setIsFitToWidth(false);
                    }}
                    title="تصغير"
                    className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetZoom}
                    title="إعادة ضبط 100%"
                    className="px-2 py-0.5 text-xs font-mono font-black text-white hover:bg-slate-700 rounded"
                  >
                    {Math.round(tableZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTableZoom((z) => Math.min(1.35, Number((z + 0.05).toFixed(2))));
                      setIsFitToWidth(false);
                    }}
                    title="تكبير"
                    className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>

                {/* ملاءمة الشاشة */}
                <button
                  type="button"
                  onClick={handleToggleFitToWidth}
                  className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all border ${
                    isFitToWidth || tableZoom < 0.98
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                      : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/30'
                  }`}
                >
                  {isFitToWidth || tableZoom < 0.98 ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                      <span>إلغاء الملاءمة (100%)</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>ملاءمة عرض الشاشة</span>
                    </>
                  )}
                </button>

                {/* زر خروج مميز من ملء الشاشة */}
                <button
                  type="button"
                  onClick={() => {
                    setIsFullscreenTable(false);
                    showToast('تم الخروج من وضع ملء الشاشة', 'success');
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all border border-rose-400 active:scale-95"
                  title="الخروج من وضع ملء الشاشة (ESC)"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>خروج من ملء الشاشة (Esc)</span>
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-slate-800/60">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Scale className="w-5 h-5" />
                </span>
                <h3 className="text-xl font-black text-slate-800 dark:text-white">
                  {entityFilter !== 'all'
                    ? `منظومة اللجان التحقيقية الدائمية وقضاياها (${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter})`
                    : isUserRestrictedToEntity
                    ? `منظومة اللجان التحقيقية الدائمية وقضاياها - ${userExternalEntity}`
                    : isDivisionView && normDivisionScope !== 'logistics'
                    ? `منظومة اللجان التحقيقية الدائمية وقضاياها - ${divisionName || 'فروع الشعبة'}`
                    : 'منظومة اللجان التحقيقية الدائمية وقضاياها (مقر الشركة وهيأة بغداد)'}
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
                {entityFilter !== 'all'
                  ? `تبويب مخصص للجان وقضايا (${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter}) المحالة إليها أصولياً`
                  : isUserRestrictedToEntity
                  ? `تبويب مخصص لكل لجنة دائمية خاصة بـ (${userExternalEntity}) يحوي كافة القضايا المحالة إليها أصولياً`
                  : isDivisionView && normDivisionScope !== 'logistics'
                  ? `تبويب مخصص لكل لجنة دائمية خاصة بفروع (${divisionName || 'الشعبة'}) يحوي كافة القضايا المحالة إليها`
                  : 'تبويب مخصص لكل لجنة دائمية يحوي كافة القضايا المحالة إليها • مقر الشركة وهيأة توزيع بغداد'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {canEditComms && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddPermanentModal(true);
                  }}
                  className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-600/20"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {isUserRestrictedToEntity
                      ? `إضافة لجنة دائمية لـ (${userExternalEntity})`
                      : 'إضافة لجنة دائمية جديدة'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* تبويبات اللجان الدائمية (Pills Bar) */}
          <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-2 pt-1">
            {permanentCommitteesList.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedPermanentKey('all')}
                className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
                  selectedPermanentKey === 'all'
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-500/30 ring-2 ring-amber-400/50'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>كافة اللجان الدائمية</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  selectedPermanentKey === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {permanentCommitteesList.reduce((acc, p) => acc + p.cases.length, 0)} قضية
                </span>
              </button>
            ) : null}

            {permanentCommitteesList.map((perm, permIdx) => {
              const isSelected = selectedPermanentKey === perm.key;
              // فاصل واضح بين لجان مقر الشركة الـ16 ولجان الفروع (حتى لا تبدو لجان الفروع تكراراً)
              const startsBranchGroup =
                !CANONICAL_PERM_KEY_SET.has(perm.key) &&
                permIdx > 0 &&
                CANONICAL_PERM_KEY_SET.has(permanentCommitteesList[permIdx - 1].key);
              return (
                <React.Fragment key={perm.key}>
                {startsBranchGroup && (
                  <span className="shrink-0 px-2 text-[11px] font-black text-slate-400 border-r-2 border-slate-300 dark:border-slate-700 mr-1 pr-3 whitespace-nowrap">
                    لجان الفروع والجهات
                  </span>
                )}
                <button
                  key={perm.key}
                  type="button"
                  onClick={() => setSelectedPermanentKey(perm.key)}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
                    isSelected
                      ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-500/30 ring-2 ring-amber-400/50 scale-[1.02]'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  <span>{perm.title}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}>
                    {perm.cases.length}
                  </span>
                </button>
                </React.Fragment>
              );
            })}
          </div>

          {/* محتوى اللجنة الدائمية المحددة أو الكل */}
          {(() => {
            const displayedGroups = selectedPermanentKey === 'all'
              ? permanentCommitteesList
              : permanentCommitteesList.filter(p => p.key === selectedPermanentKey);

            if (displayedGroups.length === 0) {
              return (
                <div className="text-center py-12 px-4 rounded-3xl border border-dashed border-amber-500/30 bg-amber-500/5 my-4 space-y-3">
                  <Scale className="w-10 h-10 text-amber-500 mx-auto opacity-70" />
                  <h4 className="text-sm font-black text-slate-800 dark:text-white">
                    {entityFilter !== 'all'
                      ? `لا توجد لجان تحقيقية دائمية مسجلة لـ (${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter})`
                      : isUserRestrictedToEntity
                      ? `لا توجد لجان تحقيقية دائمية مسجلة لـ (${userExternalEntity}) حتى الآن`
                      : isDivisionView && normDivisionScope !== 'logistics'
                      ? `لا توجد لجان تحقيقية دائمية مسجلة لفروع (${divisionName || 'الشعبة'}) حتى الآن`
                      : 'لا توجد لجان تحقيقية دائمية مسجلة مطابقة للاختيار'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {canEditComms
                      ? 'يمكنكم تشكيل وإضافة لجنة تحقيقية دائمية وتخصيص تبويب لقضاياها الرسمية عبر زر الإضافة.'
                      : 'ستظهر هنا اللجان الدائمية وقضاياها التابعة فور إضافتها واعتمادها من قبل الفرع أو الشعبة.'}
                  </p>
                  {canEditComms && (
                    <button
                      type="button"
                      onClick={() => setShowAddPermanentModal(true)}
                      className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-md shadow-amber-600/20"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {isUserRestrictedToEntity
                          ? `تشكيل وإضافة لجنة دائمية لـ (${userExternalEntity})`
                          : 'تشكيل وإضافة لجنة دائمية جديدة'}
                      </span>
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div className="space-y-6">
                {displayedGroups.map((group) => {
                  return (
                    <div
                      key={group.key}
                      className="rounded-3xl border border-amber-500/30 bg-gradient-to-b from-slate-900/40 to-slate-950/40 p-5 shadow-lg space-y-4"
                    >
                      {/* ترويسة اللجنة الدائمية وبطاقة البيانات التأسيسية */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              لجنة تحقيقية دائمية
                            </span>
                            <h4 className="text-base sm:text-lg font-black text-white">{group.title}</h4>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300 font-medium">
                            <div>
                              <span className="text-slate-400">رئيس اللجنة:</span>{' '}
                              <span className="font-bold text-amber-300">{group.headName}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">أعضاء اللجنة:</span>{' '}
                              <span className="font-semibold text-slate-200">{group.members}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">مقر العمل:</span>{' '}
                              <span className="font-bold text-cyan-300">{group.entity}</span>
                            </div>
                            {(() => {
                              // مدخل بيانات اللجنة: منشئ اللجنة (إعداداتها أو سجل إنشائها)، ثم مدخلو قضاياها
                              const cfgE: any = permanentConfigs[group.key] || {};
                              const founder = allCommittees.find((x: any) => (x.permanentKey === group.key || resolveCanonicalPermanentKey(x) === group.key) && String(x.notes || '').includes('لجنة تحقيقية دائمية مضافة'));
                              const creator = cfgE.createdByName
                                ? { name: resolveLongEntrantName(String(cfgE.createdByName)), entity: String(cfgE.createdByEntity || '') }
                                : founder
                                ? entrantInfoOf(founder)
                                : cfgE.updatedBy
                                ? { name: resolveLongEntrantName(String(cfgE.updatedBy)), entity: '' }
                                : null;
                              const caseEntrants = Array.from(new Set((group.cases || []).map((x: any) => entrantLabelOf(x)).filter(Boolean))).slice(0, 4);
                              return (
                                <div>
                                  <span className="text-slate-400">مدخل البيانات:</span>{' '}
                                  <span className="font-bold text-emerald-300">
                                    {creator && creator.name ? (creator.entity ? `${creator.name} — ${creator.entity}` : creator.name) : caseEntrants.length ? caseEntrants.join('، ') : 'بيانات النظام الأساسية'}
                                  </span>
                                  {creator && creator.name && caseEntrants.length > 0 && (
                                    <span className="text-slate-400"> · مدخلو القضايا: <span className="text-slate-200">{caseEntrants.join('، ')}</span></span>
                                  )}
                                </div>
                              );
                            })()}
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-slate-400">أمر التشكيل:</span>{' '}
                              <span className="font-mono text-white">{group.orderNo} {group.orderDate !== '-' ? `في ${group.orderDate}` : ''}</span>
                              {(() => {
                                const coreNo = extractCoreOrderNo(group.orderNo);
                                const att = resolveOrderAttachment(coreNo, permOrderOverrides[group.key]);
                                const canLink = canEditComms && !isUserRestrictedToEntity;
                                if (!att && !canLink) return null;
                                return (
                                  <span className="inline-flex items-center gap-1">
                                    {att ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setPreviewOrderAttachment({
                                            url: att.url,
                                            downloadUrl: att.downloadUrl || att.url,
                                            label: `الأمر الإداري (${att.label || 'كتاب الوارد'})`,
                                            bookNo: att.bookNo || coreNo,
                                            subject: att.subject || group.title,
                                            bookDate: att.bookDate || group.orderDate,
                                            fileName: att.fileName,
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-all"
                                        title={`فتح النسخة الأصلية من ${att.label} رقم (${att.bookNo || coreNo}) — ربط مباشر بدون تكرار مساحة`}
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>عرض الأمر الإداري</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openLinkAttachmentModal({
                                            targetKind: 'permanent_group',
                                            targetId: group.key,
                                            title: group.title,
                                            defaultOrderNo: String(group.orderNo || ''),
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition-all"
                                        title="ربط الأمر الإداري لتشكيل اللجنة من البريد الوارد أو الصادر"
                                      >
                                        <Link2 className="w-3.5 h-3.5" />
                                        <span>ربط الأمر الإداري</span>
                                      </button>
                                    )}
                                    {att && canLink && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openLinkAttachmentModal({
                                            targetKind: 'permanent_group',
                                            targetId: group.key,
                                            title: group.title,
                                            defaultOrderNo: String(group.orderNo || ''),
                                            currentAtt: att,
                                          });
                                        }}
                                        className="p-1 rounded-lg bg-slate-800 hover:bg-amber-500/25 text-slate-400 hover:text-amber-300 border border-slate-700 transition-all"
                                        title="تعديل أو تغيير الأمر الإداري المرفق"
                                      >
                                        <Edit className="w-3 h-3" />
                                      </button>
                                    )}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>

                          {/* مؤشرات الإنجاز السريعة للجنة */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-slate-800 text-slate-200 border border-slate-700">
                              إجمالي القضايا: <strong className="text-amber-300 font-mono">{group.cases.length}</strong>
                            </span>
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                              المنجزة: <strong className="font-mono">{group.doneCount}</strong>
                            </span>
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-amber-500/10 text-amber-300 border border-amber-500/30">
                              قيد التحقيق: <strong className="font-mono">{group.inProgressCount}</strong>
                            </span>
                            {group.delayedCount > 0 && (
                              <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-rose-500/10 text-rose-300 border border-rose-500/30">
                                متأخرة: <strong className="font-mono">{group.delayedCount}</strong>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* أزرار الإجراءات السريعة الخاصة باللجنة */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
                          {canEditComms && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPermanentGroup({
                                  key: group.key,
                                  title: group.title,
                                  headName: group.headName !== '-' ? group.headName : '',
                                  members: group.members !== '-' ? group.members : '',
                                  orderNo: group.orderNo !== '-' ? group.orderNo : '',
                                  orderDate: group.orderDate !== '-' ? group.orderDate : '',
                                  entity: group.entity !== '-' ? group.entity : 'مقر الشركة / بغداد',
                                });
                              }}
                              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition-all active:scale-95"
                              title="تعديل اسم ورئيس وأعضاء وأمر تشكيل هذه اللجنة الدائمية وتعميم التعديل"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>تعديل بيانات ورئيس اللجنة</span>
                            </button>
                          )}

                          {canEditComms && (
                            <button
                              type="button"
                              onClick={() => {
                                setTargetPermKeyForCase(group.key);
                                setShowAddCaseToPermModal(true);
                              }}
                              className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-600/20 transition-all active:scale-95"
                              title="إضافة قضية أو إحالة جديدة لهذه اللجنة الدائمية"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>+ إضافة قضية</span>
                            </button>
                          )}

                          {canDeleteComms && (
                            <button
                              type="button"
                              onClick={() => handleDeletePermanentCommittee(group)}
                              className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-black flex items-center gap-1.5 transition-all active:scale-95"
                              title="حذف هذه اللجنة الدائمية وكافة قضاياها نهائياً عند جميع المستخدمين"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف اللجنة</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              printSynchronizedPdfReport(group.cases, {
                                mode: 'permanent',
                                title: `موقف قضايا ${group.title}`,
                                subtitle: `أمر التشكيل: ${group.orderNo} | رئيس اللجنة: ${group.headName} | عدد القضايا: ${group.cases.length}`,
                                permanentData: {
                                  title: group.title,
                                  headName: group.headName,
                                  orderNo: group.orderNo,
                                  orderDate: group.orderDate,
                                  entity: group.entity,
                                  members: group.members,
                                },
                              });
                            }}
                            className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition-all"
                            title="سحب وطباعة تقرير PDF رسمي لموقف قضايا هذه اللجنة"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>سحب PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              exportCurrentTabCommitteesXlsx(group.cases, group.title);
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition-all"
                            title="تصدير قضايا هذه اللجنة إلى ملف Excel"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>سحب Excel</span>
                          </button>
                        </div>
                      </div>

                      {/* جدول القضايا التابعة لهذه اللجنة الدائمية */}
                      <div className="table-container-scrollable overflow-x-auto rounded-2xl border border-slate-800 custom-scrollbar select-none" onScroll={handleTableScroll}>
                        <div style={{ zoom: tableZoom }}>
                        <table className="w-full text-right text-xs border-collapse min-w-[1450px]">
                          <thead>
                            <tr className="bg-slate-900/90 text-slate-300 border-b border-slate-800">
                              <th className="py-2.5 px-3 font-black text-center w-12">ت</th>
                              <th className="py-2.5 px-3 font-black min-w-[280px]">موضوع القضية والمحور التحقيقي</th>
                              <th className="py-2.5 px-3 font-black text-center min-w-[130px]">كتاب الإحالة</th>
                              <th className="py-2.5 px-3 font-black text-center min-w-[110px]">موقف التحقيق</th>
                              <th className="py-2.5 px-3 font-black min-w-[200px]">إجراءاتنا</th>
                              <th className="py-2.5 px-3 font-black min-w-[220px]">إجابة رئيس اللجنة</th>
                              <th className="py-2.5 px-3 font-black min-w-[200px]">التوصيات والمصادقة</th>
                              <th className="py-2.5 px-3 font-black min-w-[220px]">الملاحظات</th>
                              <th className="py-2.5 px-3 font-black min-w-[150px]">المُدخِل</th>
                              <th className="py-2.5 px-3 font-black text-center min-w-[200px]">الإجراءات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
                            {group.cases.map((cItem, cIdx) => {
                              const isNonResp = isNonResponseText(cItem.headResponse);
                              const isDone = cItem.status === 'منجز' || cItem.status === 'مكتمل';
                              const elapsed = getElapsedDaysSinceAdded(cItem);
                              const refInfo = extractReferralInfo(cItem);

                              return (
                                <tr key={cItem.id || cIdx} className="hover:bg-slate-800/40 transition-colors">
                                  <td className="py-2.5 px-3 text-center font-bold text-slate-400 font-mono">
                                    {cIdx + 1}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="font-bold text-white line-clamp-2">
                                      {(() => {
                                        const subj = String(cItem.subject || '').trim();
                                        const nm = String(cItem.name || '').trim();
                                        const subjLooksLikeRefOnly = Boolean(subj && /^(?:كتاب\s*احال[ةه]\s*|رقم\s*)?[\d٠-٩/\-.\s]+(?:\s*في\s*[\d٠-٩/\-.\s]+)?$/.test(subj));
                                        if (subjLooksLikeRefOnly && nm && nm.length > subj.length && nm !== group.title) {
                                          return nm;
                                        }
                                        return subj || nm || 'قضية تحقيقية';
                                      })()}
                                    </div>
                                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                                      <span className="font-mono text-amber-300">⏱️ {elapsed.text}</span>
                                      {cItem.commDuration && <span>• المدة: {cItem.commDuration}</span>}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-mono text-slate-300">
                                    <div className="font-bold text-cyan-300">{refInfo.num !== '-' ? refInfo.num : (cItem.adminOrderNumber || cItem.orderNumber || '-')}</div>
                                    {refInfo.date && <div className="text-[10px] text-slate-400 font-bold">{refInfo.date}</div>}
                                    {(() => {
                                      const rawRef = refInfo.num !== '-' ? refInfo.num : (cItem.adminOrderNumber || cItem.orderNumber);
                                      const coreNo = extractCoreOrderNo(rawRef);
                                      const caseKey = String(cItem.id || '');
                                      const att = resolveOrderAttachment(coreNo, (cItem as any).customOrderAttachment, caseKey);
                                      const canLink = canEditComms && !isUserRestrictedToEntity && Boolean(caseKey);
                                      if (!att && !canLink) return null;
                                      return (
                                        <div className="mt-1 inline-flex items-center justify-center gap-1">
                                          {att ? (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setPreviewOrderAttachment({
                                                  url: att.url,
                                                  downloadUrl: att.downloadUrl || att.url,
                                                  label: att.label || 'كتاب الوارد',
                                                  bookNo: att.bookNo || coreNo,
                                                  subject: att.subject,
                                                  bookDate: att.bookDate,
                                                  fileName: att.fileName,
                                                });
                                              }}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-all"
                                              title={`عرض ${att.label} رقم (${att.bookNo || coreNo})`}
                                            >
                                              <FileText className="w-3 h-3" />
                                              <span>{att.label}</span>
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openLinkAttachmentModal({
                                                  targetKind: 'committee',
                                                  targetId: caseKey,
                                                  title: String(cItem.subject || cItem.name || `كتاب ${rawRef || ''}`),
                                                  defaultOrderNo: String(rawRef || ''),
                                                });
                                              }}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-400 border border-slate-700 transition-all"
                                              title="ربط كتاب الإحالة من البريد الوارد أو الصادر"
                                            >
                                              <Link2 className="w-3 h-3" />
                                              <span>ربط كتاب</span>
                                            </button>
                                          )}
                                          {att && canLink && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openLinkAttachmentModal({
                                                  targetKind: 'committee',
                                                  targetId: caseKey,
                                                  title: String(cItem.subject || cItem.name || `كتاب ${rawRef || ''}`),
                                                  defaultOrderNo: String(rawRef || ''),
                                                  currentAtt: att,
                                                });
                                              }}
                                              className="p-0.5 rounded-md bg-slate-800 hover:bg-amber-500/25 text-slate-400 hover:text-amber-300 border border-slate-700 transition-all"
                                              title="تعديل أو تغيير الكتاب المرفق"
                                            >
                                              <Edit className="w-2.5 h-2.5" />
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <span className={`inline-block px-2.5 py-1 rounded-xl text-[10px] font-black ${
                                      isDone
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                        : cItem.status === 'متأخر'
                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    }`}>
                                      {cItem.status || 'مستمر'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="text-slate-300 line-clamp-2">{cItem.followupInquiries || '-'}</div>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {isNonResp ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-lg">
                                        <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                                        <span>{cItem.headResponse && cItem.headResponse.trim() !== '-' ? cItem.headResponse : 'عدم الإجابة (بانتظار الإجابة)'}</span>
                                      </span>
                                    ) : (
                                      <span className="text-slate-300 line-clamp-2">{cItem.headResponse}</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-300">
                                    <div className="line-clamp-2">{cItem.legalRecommendations || cItem.dgApproval || '-'}</div>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-300">
                                    <div className="line-clamp-2 text-slate-300 text-[11px]" title={cItem.notes || ''}>
                                      {cItem.notes && cItem.notes.trim() !== '' && cItem.notes.trim() !== '-' ? (
                                        <span className="text-amber-200/90 font-medium">{cItem.notes}</span>
                                      ) : (
                                        <span className="text-slate-500 font-normal">-</span>
                                      )}
                                    </div>
                                  </td>
                                  {/* اسم المُدخِل وجهته (حتى يُعرف من أدخل القضية) */}
                                  <td
                                    data-filter-value={entrantLabelOf(cItem) || '-'}
                                    className="py-2.5 px-3 text-slate-300 text-[11px]"
                                  >
                                    <div className="font-bold text-slate-200">{entrantInfoOf(cItem).name || '-'}</div>
                                    {entrantInfoOf(cItem).entity && <div className="text-[10px] text-cyan-300/80 mt-0.5">{entrantInfoOf(cItem).entity}</div>}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleSelectTrainCommittee(cItem)}
                                        className="p-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 transition-all"
                                        title="عرض مسار هذه القضية بالقطار"
                                      >
                                        <GitCommit className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setSelectedDetail(cItem)}
                                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all"
                                        title="عرض البطاقة التفصيلية"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      {canEditComms && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingItem({
                                                ...cItem,
                                                permanentKey: cItem.permanentKey || group.key,
                                                permanentTitle: cItem.permanentTitle || group.title,
                                                isPermanent: true,
                                                category: 'permanent',
                                                type: 'دائمية'
                                              });
                                              setShowCommitteeForm(true);
                                            }}
                                            className="p-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 transition-all"
                                            title="تعديل القضية"
                                          >
                                            <Edit className="w-3.5 h-3.5" />
                                          </button>
                                          {canDeleteComms && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeletePermanentCase(cItem, group)}
                                              className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 transition-all flex items-center gap-1 font-black text-[11px] shadow-sm hover:scale-105 active:scale-95"
                                              title="حذف القضية نهائياً من اللجنة الدائمية"
                                            >
                                              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                                              <span>حذف</span>
                                            </button>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* نافذة تقرير الرقابة المالية الرسمي (8 حقول) مع شهر التوقيع التلقائي */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showAuditModal && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-md shadow-indigo-600/30">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                      مذكرة إعداد موقف - اللجان التحقيقية
                    </h3>
                    <p className="text-xs text-slate-500 font-bold">
                      كتاب رسمي موجه إلى هيأة الشؤون المالية بموجب الـ 8 أعمدة الخاصة بديوان الرقابة المالية
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => exportOfficialAuditDocx(filteredCommittees)}
                    className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-blue-700/20 active:scale-95"
                    title="تحميل الكتاب الرسمي بصيغة Word (.docx) مع شهر التوقيع المحدث تلقائياً"
                  >
                    <FileText className="w-4 h-4" />
                    تحميل Word (.docx)
                  </button>
                  <button
                    onClick={() => exportFinancialAuditXlsx(filteredCommittees)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                    title="تصدير جدول الـ 8 أعمدة بصيغة إكسل"
                  >
                    <Download className="w-4 h-4" />
                    تصدير إكسل
                  </button>
                  <button
                    onClick={() => printFinancialAuditReport(filteredCommittees)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/20 active:scale-95"
                    title="معاينة وطباعة الكتاب الرسمي"
                  >
                    <Printer className="w-4 h-4" />
                    طباعة الكتاب الرسمي
                  </button>
                  <button
                    onClick={() => setShowAuditModal(false)}
                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* محتوى الكتاب الرسمي المطابق 100% للملف المعتمد */}
              <div className="p-6 sm:p-8 overflow-y-auto custom-scrollbar space-y-6 bg-white text-slate-900 font-sans" dir="rtl">
                {/* 1. Official Top Header (الترويسة الرسمية واللوغو) - 3 columns */}
                <div className="w-full flex justify-between items-center border-b-2 border-slate-800 pb-3 mb-5">
                  <div className="w-[35%] text-right font-black text-xs sm:text-sm text-slate-900 leading-relaxed">
                    <div>وزارة النفط</div>
                    <div>شركة توزيع المنتجات النفطية</div>
                    <div>قسم التنسيق والمتابعة المركزي</div>
                  </div>

                  <div className="w-[30%] flex justify-center items-center">
                    <img 
                      src={OPDC_LOGO_DATA_URL} 
                      alt="شعار شركة توزيع المنتجات النفطية" 
                      style={{ width: '70px', height: '70px', objectFit: 'contain' }}
                      className="mx-auto" 
                    />
                  </div>

                  <div className="w-[35%] text-left font-black text-xs sm:text-sm text-slate-900 leading-relaxed">
                    <div>العدد: </div>
                    <div>التاريخ: &nbsp;&nbsp;&nbsp;&nbsp; / &nbsp;&nbsp;&nbsp;&nbsp; / {new Date().getFullYear()}</div>
                  </div>
                </div>

                {/* 2. Addressee, Subject & Salutation */}
                <div className="text-center font-black text-base sm:text-lg text-slate-900 mb-1.5">
                  السيد المدير العام المحترم
                </div>

                <div className="text-center font-black text-sm sm:text-base text-slate-900 mb-4">
                  <span className="border-b-2 border-slate-900 pb-1 px-4 inline-block">
                    م/ موقف اللجان التحقيقية والقضايا الإدارية
                  </span>
                </div>

                <div className="text-right font-black text-sm sm:text-base text-slate-900 mb-2">
                  تحية طيبة..
                </div>

                <div className="text-xs sm:text-sm font-semibold leading-relaxed text-justify text-slate-900 mb-3">
                  نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية في شركتنا وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:
                </div>

                {/* شريط الإحصائيات الموجز */}
                <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-300 p-2.5 rounded-lg text-xs font-bold text-slate-800 mb-3">
                  <div><strong>إجمالي اللجان والقضايا:</strong> {filteredCommittees.length}</div>
                  <div><strong>المنجزة:</strong> <span className="text-emerald-700">{filteredCommittees.filter(c => (c.status || '').includes('منجز')).length}</span></div>
                  <div><strong>قيد الإجراء:</strong> <span className="text-amber-700">{filteredCommittees.filter(c => !(c.status || '').includes('منجز') && !(c.status || '').includes('ملغ')).length}</span></div>
                  <div><strong>متأخرة:</strong> <span className="text-rose-700">{filteredCommittees.filter(c => (c.status || '').includes('متأخر') || (c.status || '').includes('متاخر')).length}</span></div>
                  <div><strong>لجان وقضايا النزاهة:</strong> {filteredCommittees.filter(c => (c.type || '').includes('نزاهة') || (c.subject || '').includes('نزاهة')).length}</div>
                  <div><strong>قيد المصادقة:</strong> {filteredCommittees.filter(c => (c.status || '').includes('مصادقة') || (c.dgApproval || '').includes('انتظار')).length}</div>
                </div>

                <table className="w-full text-xs border-collapse border border-black text-right">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-black">
                      <th className="border border-black p-2 text-center w-8">ت</th>
                      <th className="border border-black p-2 w-48">اسم اللجنة</th>
                      <th className="border border-black p-2 w-28 text-center">رقم وتاريخ أمر تشكيلها</th>
                      <th className="border border-black p-2 w-24 text-center">نوع اللجنة (تحقيقية / تدقيقية)</th>
                      <th className="border border-black p-2">موضوع اللجنة (المهام المكلفة بها)</th>
                      <th className="border border-black p-2 w-24 text-center">حالة اللجنة (منجزة/مستمرة/متأخرة)</th>
                      <th className="border border-black p-2 w-24 text-center">تاريخ تقرير انجاز عمل اللجنة</th>
                      <th className="border border-black p-2 w-28 text-center">أسباب التأخير</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCommittees.map((c, idx) => (
                      <tr key={idx} className="border border-black hover:bg-slate-50">
                        <td className="border border-black p-1.5 text-center font-bold">{c.seq || idx + 1}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.headAndMembers || '-'}</td>
                        <td className="border border-black p-1.5 text-center font-mono">{c.adminOrderNumberAndDate || '-'}</td>
                        <td className="border border-black p-1.5 text-center">{c.type || 'تحقيقية'}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.subject || c.name || '-'}</td>
                        <td className={`border border-black p-1.5 text-center font-black ${
                          (c.status || '').includes('منجز') ? 'text-emerald-700' : (c.status || '').includes('متأخر') ? 'text-rose-700' : 'text-amber-800'
                        }`}>
                          {c.status || 'مستمر'}
                        </td>
                        <td className="border border-black p-1.5 text-center font-mono">{c.completionReportDate || '-'}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.delayReasons || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Closing Line */}
                <div className="text-center font-black text-sm sm:text-base text-slate-900 mt-4 mb-3">
                  للتفضل بالاطلاع.... مع وافر الاحترام.
                </div>

                {/* 3. Attachments & Department Director Signature Block */}
                <div className="w-full flex justify-between items-start mt-6 mb-7">
                  <div className="text-right font-black text-xs sm:text-sm text-slate-900">
                    المرفقات: موقف تفصيلي
                  </div>

                  <div className="flex justify-start">
                    <div className="w-60 text-center font-black text-slate-900">
                      <div className="text-sm sm:text-base">علي صباح حسن</div>
                      <div className="text-xs sm:text-sm text-slate-800 mt-0.5">مدير قسم التنسيق والمتابعة المركزي</div>
                      <div className="text-xs font-bold text-slate-600 mt-1">
                        &nbsp;&nbsp;&nbsp;&nbsp; / {String(new Date().getMonth() + 1).padStart(2, '0')} / {new Date().getFullYear()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Fixed Official Footer (نسخة منه الى:) */}
                <div className="border-t border-slate-300 pt-2.5 text-right text-xs leading-relaxed text-slate-800 space-y-1">
                  <div className="font-black text-slate-900">نسخة منه الى:</div>
                  <div>- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.</div>
                  <div>- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا</div>
                  <div>- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا</div>
                  <div>- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا</div>
                  <div>- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا</div>
                  <div>- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً</div>
                  <div>- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً</div>
                </div>

                <div className="pt-3 border-t-2 border-black flex justify-between items-center text-[10px] sm:text-[11px] font-bold text-slate-700">
                  <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision Date : {new Date().getFullYear()}</div>
                  <div>شعبة المتابعة اللوجستية / قسم التنسيق والمتابعة المركزي</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة / تعديل قضية مشتقة تابعة للجنة (SubCase Modal) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {canEditComms && subCaseModalCommittee && (
          <div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-emerald-600 text-white rounded-2xl shadow-md shadow-emerald-600/30">
                    <PlusCircle className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                      {editingSubCase ? 'تعديل قضية مشتقة' : 'إضافة قضية خاصة / مشتقة تابعة للجنة'}
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      اللجنة: {subCaseModalCommittee.name || subCaseModalCommittee.adminOrderNumberAndDate}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubCaseModalCommittee(null);
                    setEditingSubCase(null);
                  }}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSubCase} className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">
                    موضوع القضية المشتقة والمهام المكلفة بها <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    name="caseSubject"
                    required
                    rows={3}
                    defaultValue={editingSubCase?.subject || ''}
                    placeholder="بيان موضوع القضية أو المخالفة أو الملف المحال لهذه اللجنة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رقم كتاب / مذكرة الإحالة</label>
                    <input
                      type="text"
                      name="caseNumber"
                      defaultValue={editingSubCase?.caseNumber || ''}
                      placeholder="مثال: مذكرة 439 أو كتاب 28723"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ الإحالة</label>
                    <input
                      type="text"
                      name="caseDate"
                      defaultValue={editingSubCase?.caseDate || ''}
                      placeholder="مثال: 15/5/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة القضية</label>
                    <select
                      name="caseStatus"
                      defaultValue={editingSubCase?.status || 'مستمرة'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="مستمرة">مستمرة (قيد التحقيق)</option>
                      <option value="منجزة">منجزة (تم رفع التوصيات)</option>
                      <option value="متأخرة">متأخرة</option>
                      <option value="قيد المصادقة">قيد المصادقة</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">الجهة المعنية / المحال منها</label>
                    <input
                      type="text"
                      name="caseEntity"
                      defaultValue={editingSubCase?.entity || subCaseModalCommittee.workplace || ''}
                      placeholder="مثال: هيأة التفتيش / هيأة النزاهة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">إجراءات المتابعة والاستفسارات</label>
                  <textarea
                    name="caseFollowup"
                    rows={2}
                    defaultValue={editingSubCase?.followup || ''}
                    placeholder="رقم وتاريخ مذكرات التأكيد أو الاستفسارات الموجهة للجنة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة بخصوص هذه القضية</label>
                  <textarea
                    name="caseResponse"
                    rows={2}
                    defaultValue={editingSubCase?.response || ''}
                    placeholder="إجابة رئيس اللجنة وتاريخ رفع التوصيات أو الإنجاز..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</label>
                    <input
                      type="text"
                      name="caseHeadAndMembers"
                      defaultValue={editingSubCase?.headAndMembers || subCaseModalCommittee.headAndMembers || ''}
                      placeholder="رئيس اللجنة والأعضاء المكلفين بهذه القضية..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات للقانونية</label>
                    <input
                      type="text"
                      name="caseLegalRecommendations"
                      defaultValue={editingSubCase?.legalRecommendations || ''}
                      placeholder="مثال: تم الرفع برقم 102 في 30/7/2026..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">مصادقة المدير العام</label>
                    <input
                      type="text"
                      name="caseDgApproval"
                      defaultValue={editingSubCase?.dgApproval || ''}
                      placeholder="مثال: تمت المصادقة بتاريخ..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير إنجاز القضية</label>
                    <input
                      type="text"
                      name="caseCompletionDate"
                      defaultValue={editingSubCase?.completionDate || ''}
                      placeholder="مثال: 20/6/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">أسباب التأخير / ملاحظات إضافية</label>
                  <textarea
                    name="caseDelayReasons"
                    rows={2}
                    defaultValue={editingSubCase?.delayReasons || editingSubCase?.notes || ''}
                    placeholder="بيان أسباب التأخير أو أية ملاحظات تفصيلية أخرى..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSubCaseModalCommittee(null);
                      setEditingSubCase(null);
                    }}
                    className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-8 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs shadow-lg shadow-emerald-600/20"
                  >
                    {editingSubCase ? 'حفظ التعديلات' : 'إدراج القضية المشتقة'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة بطاقة التفاصيل الكاملة للجنة (الـ 14 حقلاً + القضايا المشتقة) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedDetail && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <FileCheck className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">
                      بطاقة المتابعة التفصيلية للجنة ت ({selectedDetail.seq || '-'})
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      {selectedDetail.adminOrderNumberAndDate || 'أمر إداري'}
                    </p>
                    {entrantLabelOf(selectedDetail) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">مدخل البيانات: {entrantLabelOf(selectedDetail)}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 text-sm">
                {/* مسار المراحل الإجرائية الستة للجنة */}
                {(() => {
                  const detailWorkflow = getCommitteeWorkflow(selectedDetail);
                  return (
                    <div className="bg-slate-100/90 dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-cyan-600 text-white rounded-lg">
                            <GitCommit className="w-4 h-4" />
                          </span>
                          <span className="text-xs font-black text-slate-800 dark:text-white">
                            مسار المراحل الإجرائية الستة للجنة:
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-lg border ${
                            detailWorkflow.isCompleted
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300'
                              : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300 border-cyan-300'
                          }`}>
                            المرحلة الحالية ({detailWorkflow.currentStageNumber} من 6): {detailWorkflow.currentStageTitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWorkflowItem(selectedDetail);
                              setSelectedDetail(null);
                            }}
                            className="text-[10px] font-black px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-all shadow-xs"
                          >
                            فتح المخطط التفاعلي الكامل
                          </button>
                        </div>
                      </div>

                      {/* كتل المراحل الستة */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                        {detailWorkflow.stages.map((st) => (
                          <div
                            key={st.id}
                            className={`p-2.5 rounded-xl border text-center transition-all ${
                              st.status === 'completed'
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                                : st.status === 'active'
                                ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-500 text-cyan-900 dark:text-cyan-100 ring-2 ring-cyan-400/40 font-black shadow-sm'
                                : 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="text-[10px] font-black">{st.id}. {st.title}</div>
                            <div className="text-[9px] mt-0.5 truncate">{st.subtitle}</div>
                            <div className="mt-1">
                              <span className={`inline-block px-1.5 py-0.2 rounded text-[8.5px] font-bold ${
                                st.status === 'completed'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : st.status === 'active'
                                  ? 'text-cyan-600 dark:text-cyan-400 font-black'
                                  : 'text-slate-400'
                              }`}>
                                {st.status === 'completed' ? '✓ مكتمل' : st.status === 'active' ? '● جاري' : '○ معلق'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">اسم اللجنة</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.name || selectedDetail.subject || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">التبويب / الشيت</span>
                    <div className="text-sm font-black text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span>{selectedDetail.sheetName || 'الأوامر الإدارية'}</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">رقم وتاريخ الأمر</span>
                    <div className="text-sm font-black text-cyan-600 dark:text-cyan-400 font-mono">
                      {selectedDetail.orderNumber || (selectedDetail.adminOrderNumberAndDate && selectedDetail.adminOrderNumberAndDate.includes('في') ? selectedDetail.adminOrderNumberAndDate.split('في')[0].trim() : selectedDetail.adminOrderNumberAndDate || '-')}
                      {(selectedDetail.orderDate || (selectedDetail.adminOrderNumberAndDate && selectedDetail.adminOrderNumberAndDate.includes('في') ? selectedDetail.adminOrderNumberAndDate.split('في')[1].trim() : '')) ? ` في ${selectedDetail.orderDate || selectedDetail.adminOrderNumberAndDate?.split('في')[1].trim()}` : ''}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">القسم / النوع</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.categoryLabel || selectedDetail.type || 'تحقيقية'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">اسم الهيأة او الفرع</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Building className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span>{getSafeWorkplace(selectedDetail)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</span>
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.headAndMembers || '-'}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">موضوع اللجنة والمهام المكلفة بها</span>
                  <div className="text-sm font-bold text-slate-800 dark:text-white whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.subject || selectedDetail.name || '-'}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">حالة الإنجاز</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.status || 'مستمر'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات للقانونية</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.legalRecommendations || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">مصادقة المدير العام</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.dgApproval || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">صدر الامر الاداري بالتوصيات</span>
                    <div className="text-xs font-black text-blue-600 dark:text-blue-400">{selectedDetail.orderIssued || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير الإنجاز</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.completionReportDate || '-'}</div>
                  </div>
                </div>

                {selectedDetail.delayReasons && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60">
                    <span className="text-xs text-rose-600 dark:text-rose-400 font-black block mb-1">أسباب التأخير المسجلة</span>
                    <div className="text-sm font-bold text-rose-800 dark:text-rose-200 whitespace-pre-wrap">{selectedDetail.delayReasons}</div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">الاستفسارات من قبل المتابعة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selectedDetail.followupInquiries || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selectedDetail.headResponse || '-'}</div>
                  </div>
                </div>

                {(selectedDetail.notes || selectedDetail.delayReasons) && (
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">الملاحظات</span>
                    <div className="text-sm font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {selectedDetail.notes || selectedDetail.delayReasons}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex justify-end">
                <button
                  onClick={() => setSelectedDetail(null)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-all"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة المخطط التفاعلي لمسار ومراحل إنجاز اللجنة (قطار المراحل الستة) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedWorkflowItem && (() => {
          const c = selectedWorkflowItem;
          const workflow = getCommitteeWorkflow(c);
          const completedCount = workflow.stages.filter(s => s.status === 'completed').length;
          const progressPercent = Math.round((completedCount / 6) * 100);

          return (
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in print:hidden">
              <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
                {/* الرأس */}
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white">
                  <div className="flex items-center gap-3">
                    <span className="p-2.5 bg-teal-500 text-slate-950 rounded-2xl shadow-lg shadow-teal-500/30">
                      <GitCommit className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-black text-white flex items-center gap-2">
                        مسار إنجاز اللجنة ومراحلها الستة
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-400/20 text-teal-300 border border-teal-400/30">
                          ت ({c.seq || '-'})
                        </span>
                      </h3>
                      <p className="text-xs text-teal-200/80 font-medium">
                        {c.name || c.subject || 'لجنة إدارية'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedWorkflowItem(null)}
                    className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* شريط مؤشر الإنجاز العام */}
                <div className="bg-slate-50 dark:bg-slate-950/70 p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">الهيأة / القسم:</span>
                      <span className="text-xs font-black text-slate-800 dark:text-white px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {getSafeWorkplace(c)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">الأمر الإداري:</span>
                      <span className="text-xs font-black text-cyan-600 dark:text-cyan-400">
                        {c.orderNumber ? `رقم ${c.orderNumber}` : ''} {c.orderDate ? `بتاريخ ${c.orderDate}` : (c.adminOrderNumberAndDate || '-')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">نسبة الإنجاز الإجرائي</span>
                      <span className="text-sm font-black text-teal-600 dark:text-teal-400">{progressPercent}% ({completedCount} من 6 مراحل)</span>
                    </div>
                    <div className="w-24 sm:w-32 bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* محتوى المراحل الستة (الخط الزمني) */}
                <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                  {workflow.stages.map((st) => {
                    const isCompleted = st.status === 'completed';
                    const isActive = st.status === 'active';

                    return (
                      <div
                        key={st.id}
                        className={`relative p-4 rounded-2xl border transition-all ${
                          isCompleted
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60'
                            : isActive
                            ? 'bg-cyan-50/80 dark:bg-cyan-950/30 border-cyan-400 dark:border-cyan-600 shadow-md ring-2 ring-cyan-400/20'
                            : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          {/* أيقونة الحالة والرقم */}
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-sm shadow-xs ${
                              isCompleted
                                ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                                : isActive
                                ? 'bg-cyan-500 text-white shadow-cyan-500/20 animate-pulse'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {isCompleted ? '✓' : st.id}
                          </div>

                          {/* التفاصيل */}
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                              <div className="flex items-center gap-2">
                                <h4 className={`text-sm font-black ${
                                  isCompleted
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : isActive
                                    ? 'text-cyan-900 dark:text-cyan-100 font-extrabold'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}>
                                  المرحلة {st.id}: {st.title}
                                </h4>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  isCompleted
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                                    : isActive
                                    ? 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-800 dark:text-cyan-300'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500'
                                }`}>
                                  {isCompleted ? 'مكتملة' : isActive ? 'المرحلة الحالية' : 'معلقة / لم تبدأ بعد'}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                {st.subtitle}
                              </span>
                            </div>

                            {/* النص التوضيحي للبيانات المحققة */}
                            <div className="mt-2 text-xs leading-relaxed bg-white/80 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 whitespace-pre-wrap font-medium">
                              <p className="text-slate-700 dark:text-slate-200">{st.details}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* التذييل والأزرار */}
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDetail(c);
                        setSelectedWorkflowItem(null);
                      }}
                      className="px-4 py-2 bg-cyan-600/10 hover:bg-cyan-600 text-cyan-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" />
                      عرض البطاقة التفصيلية (14 حقلاً)
                    </button>
                    {canEditComms && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(c);
                          setShowCommitteeForm(true);
                          setSelectedWorkflowItem(null);
                        }}
                        className="px-4 py-2 bg-blue-600/10 hover:bg-blue-600 text-blue-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                      >
                        <Edit className="w-4 h-4" />
                        تعديل بيانات اللجنة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLetterItem(c);
                        setSelectedWorkflowItem(null);
                      }}
                      className="px-4 py-2 bg-amber-600/10 hover:bg-amber-600 text-amber-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                    >
                      <FileText className="w-4 h-4" />
                      توليد كتاب مخاطبة دوري
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedWorkflowItem(null)}
                    className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-all"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة / تعديل لجنة (كافة الأعمدة الـ 14) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showCommitteeForm && (() => {
          const isPermItem = formCommitteeType === 'دائمية' || formCommitteeType === 'تحقيقية دائمية';
          const editRefInfo = editingItem ? extractReferralInfo(editingItem) : { num: '', date: '' };

          return (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <Edit className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">
                      {editingItem
                        ? isPermItem
                          ? 'تعديل بيانات اللجنة / القضية الدائمية'
                          : 'تعديل بيانات اللجنة التحقيقية'
                        : isPermItem
                        ? 'إضافة لجنة / قضية ضمن اللجان الدائمية'
                        : 'إضافة لجنة ضمن اللجان التحقيقية'}
                    </h3>
                    <span className={`inline-flex items-center gap-1 mt-0.5 text-[11px] font-black px-2 py-0.5 rounded-full border ${
                      isPermItem
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
                        : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30'
                    }`}>
                      {isPermItem
                        ? '⚖️ ستُضاف وتُعتمد ضمن تبويب (اللجان التحقيقية الدائمية)'
                        : '📋 ستُضاف وتُعتمد ضمن تبويب (اللجان التحقيقية المؤقتة)'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCommitteeForm(false)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!canEditComms) {
                    globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط).', 'error');
                    return;
                  }
                  const form = e.target;
                  const formWorkplace = form.workplace?.value || (isUserRestrictedToEntity ? userExternalEntity : '');
                  const orderNum = form.orderNumber?.value?.trim() || '';
                  const orderDt = form.orderDate?.value?.trim() || '';
                  const combo = orderNum && orderDt ? `${orderNum} في ${orderDt}` : (orderNum || orderDt || '');

                  const { year: extYear, monthName: extMonth } = extractCommitteeYearAndMonth({
                    orderDate: orderDt,
                    adminOrderDate: orderDt,
                    adminOrderNumberAndDate: combo,
                  });

                  const formYear = form.orderYear?.value?.trim() || extYear || (selectedYear !== 'all' ? selectedYear : String(new Date().getFullYear()));
                  const formMonth = form.orderMonth?.value?.trim() || extMonth || '';
                  const formMonthSection = formMonth ? `شهر ${formMonth}` : (editingItem?.monthSection || (extMonth ? `شهر ${extMonth}` : ''));

                  const formEntrant = form.dataEntryName?.value?.trim() || currentDataEntrantName;
                  const selectedType = String(form.type?.value || formCommitteeType || 'تحقيقية').trim();
                  const chosenAsPermanent = selectedType === 'دائمية' || selectedType === 'تحقيقية دائمية';

                  const payload: any = {
                    seq: form.seq.value ? Number(form.seq.value) : allCommittees.length + 1,
                    name: form.name.value,
                    orderNumber: orderNum,
                    orderDate: orderDt,
                    adminOrderNumber: orderNum,
                    adminOrderDate: orderDt,
                    orderYear: formYear,
                    orderMonth: formMonth,
                    monthSection: formMonthSection,
                    adminOrderNumberAndDate: combo,
                    headName: form.headAndMembers.value ? form.headAndMembers.value.split('/')[0].trim() : '',
                    headAndMembers: form.headAndMembers.value,
                    type: chosenAsPermanent ? 'دائمية' : selectedType,
                    subject: form.subject.value,
                    workplace: formWorkplace,
                    ownerEntity: isUserRestrictedToEntity ? (formWorkplace || userExternalEntity) : ((editingItem as any)?.ownerEntity || formWorkplace),
                    enteredByEntity: isUserRestrictedToEntity ? (formWorkplace || userExternalEntity) : ((editingItem as any)?.enteredByRestrictedEntity ? (editingItem as any)?.enteredByEntity : ''),
                    enteredByRestrictedEntity: isUserRestrictedToEntity ? true : Boolean((editingItem as any)?.enteredByRestrictedEntity),
                    division: getDivisionKeyFromWorkplace(formWorkplace),
                    divisionName: DIVISION_BRANCH_MAP[getDivisionKeyFromWorkplace(formWorkplace)]?.divisionName || '',
                    status: form.status.value,
                    statusRaw: form.status.value,
                    _statusManuallyEdited: true,
                    _typeManuallySet: true,
                    legalRecommendations: form.legalRecommendations.value,
                    dgApproval: form.dgApproval.value,
                    orderIssued: form.orderIssued?.value || '',
                    completionReportDate: form.completionReportDate?.value || '',
                    delayReasons: form.delayReasons?.value || '',
                    followupInquiries: form.followupInquiries.value,
                    ourActions: form.followupInquiries.value,
                    headResponse: form.headResponse.value,
                    responses: form.headResponse.value,
                    notes: form.notes?.value || '',
                    subCases: editingItem?.subCases || [],
                    dataEntryName: formEntrant,
                    createdByName: editingItem?.createdByName || formEntrant,
                    createdBy: editingItem?.createdBy || user?.uid || formEntrant,
                    userId: editingItem?.userId || user?.uid || '',
                    userEmail: (editingItem as any)?.userEmail || user?.email || '',
                    updatedByName: currentDataEntrantName,
                    updatedAt: new Date().toISOString(),
                  };

                  let customPermConfigToSave: { key: string; configData: any } | null = null;

                  if (chosenAsPermanent) {
                    payload.referralNumber = orderNum;
                    payload.referralDate = orderDt;
                    payload.caseNumber = orderNum;
                    payload.caseDate = orderDt;
                    payload.orderNumber = orderNum;
                    payload.orderDate = orderDt;
                    payload.adminOrderNumber = orderNum;
                    payload.adminOrderDate = orderDt;
                    payload.adminOrderNumberAndDate = combo;
                    payload.isPermanent = true;
                    payload.isTemporary = false;
                    payload.category = 'permanent';
                    payload.categoryLabel = 'لجان تحقيقية دائمية';
                    payload.type = 'دائمية';

                    const rawTargetKey = form.targetPermanentKey?.value?.trim() || '';
                    let resolvedTargetKey = '';
                    if (rawTargetKey && rawTargetKey !== '__by_committee_name__') {
                      const rawCfg = permanentConfigs[rawTargetKey];
                      const rawBr = parseBranchPermKey(rawTargetKey);
                      const rawTargetEnt = rawBr?.entity || (rawCfg?.entity && rawCfg.entity !== '-' ? rawCfg.entity : '');
                      if (isUserRestrictedToEntity && rawTargetEnt && isRealBranchEntity(rawTargetEnt) && !matchesUserEntity(rawTargetEnt)) {
                        return globalShowAlert('هذه اللجنة الدائمية تابعة لفرع آخر ولا يمكن إدراج القضية ضمنها.', 'error');
                      }
                      if (
                        isUserRestrictedToEntity &&
                        !isHqEntity(formWorkplace) &&
                        PERM_COMMITTEE_DEFINITIONS.some((d) => d.key === rawTargetKey && d.key !== 'perm_shortage_basra')
                      ) {
                        resolvedTargetKey = makeBranchPermKey(formWorkplace, rawTargetKey);
                      } else {
                        resolvedTargetKey = rawTargetKey;
                      }
                    } else if (editingItem?.permanentKey && !rawTargetKey) {
                      resolvedTargetKey = editingItem.permanentKey;
                    } else {
                      const cleanNameSlug = String(payload.name || payload.subject || 'لجنة_دائمية')
                        .trim()
                        .replace(/[\s/\\.]+/g, '_')
                        .replace(/_+/g, '_')
                        .slice(0, 48);
                      const cleanEntSlug = String(formWorkplace || userExternalEntity || 'عام')
                        .trim()
                        .replace(/[\s/\\.]+/g, '_')
                        .replace(/_+/g, '_')
                        .slice(0, 30);
                      resolvedTargetKey = `perm_custom_${cleanEntSlug}_${cleanNameSlug}`;
                    }

                    const def = PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === resolvedTargetKey);
                    const cfg = permanentConfigs[resolvedTargetKey];
                    const isCustomByName = rawTargetKey === '__by_committee_name__' || (!def && !cfg);
                    const newTitle = isCustomByName
                      ? (payload.name || cfg?.title || def?.title || `لجنة تحقيقية دائمية - ${formWorkplace || ''}`)
                      : (cfg?.title || getCanonicalPermanentTitle(resolvedTargetKey) || def?.title || payload.name || editingItem?.permanentTitle || 'لجنة تحقيقية دائمية');
                    const newSheet = isCustomByName
                      ? newTitle
                      : ((cfg as any)?.sheetName || getCanonicalPermanentSheet(resolvedTargetKey) || def?.sheetName || newTitle);

                    payload.permanentKey = resolvedTargetKey;
                    payload.permanentTitle = newTitle;
                    payload.sheetName = newSheet;
                    payload.isManuallyTransferred = true;
                    payload._manuallyAssignedPermKey = resolvedTargetKey;

                    // إذا كانت لجنة دائمية مخصصة جديدة غير مسجلة بعد في permanentConfigs، نثبت إعداداتها لتظهر بتبويبها فوراً (دون الكتابة فوق إعدادات لجنة قائمة عند تعديل قضية مفردة)
                    if (!CANONICAL_PERM_KEY_SET.has(resolvedTargetKey) && !cfg) {
                      const cfgData = {
                        key: resolvedTargetKey,
                        title: newTitle,
                        headName: payload.headName || '-',
                        members: payload.headAndMembers || '-',
                        orderNo: orderNum || '-',
                        orderDate: orderDt || '-',
                        entity: formWorkplace || userExternalEntity || '',
                        updatedAt: new Date().toISOString(),
                        updatedBy: currentDataEntrantName || user?.email || '',
                      };
                      customPermConfigToSave = { key: resolvedTargetKey, configData: cfgData };
                      setPermanentConfigs((prev) => {
                        const next = { ...prev, [resolvedTargetKey]: cfgData };
                        try {
                          localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(next));
                        } catch {}
                        return next;
                      });
                    } else if (editingItem?.permanentKey && editingItem.permanentKey !== resolvedTargetKey) {
                      // عند نقل القضية إلى لجنة دائمية مركزية أخرى، نحدّث اسم اللجنة وأعضاءها تلقائياً
                      payload.name = newTitle;
                      if (cfg?.headName && cfg.headName !== '-') payload.headName = cfg.headName;
                      if (cfg?.members && cfg.members !== '-') payload.headAndMembers = cfg.members;
                      if (cfg?.entity && cfg.entity !== '-') payload.workplace = cfg.entity;
                    }
                  } else {
                    // المستخدم اختار (تحقيقية) أو نوعاً مؤقتاً: تُدرج حصراً ضمن اللجان التحقيقية المؤقتة وتُفرّغ أي مفاتيح دائمية سابقة
                    payload.isPermanent = false;
                    payload.isTemporary = true;
                    payload.category = 'investigative';
                    payload.categoryLabel = 'أوامر إدارية تحقيقية';
                    payload.permanentKey = '';
                    payload.permanentTitle = '';
                    payload._manuallyAssignedPermKey = '';
                    payload.isManuallyTransferred = false;
                    payload.sheetName = 'الأوامر الإدارية (ورقة1)';
                  }

                    // في اللجان المؤقتة عند الإضافة اليدوية: إذا طابق (رقم الأمر الإداري + التاريخ + اسم رئيس اللجنة) لجنة مؤقتة قائمة،
                    // يُعد تكراراً وتُدمج معلوماته مع اللجنة القائمة بدلاً من إنشاء سجل مكرر؛ أما إذا اختلف رئيس اللجنة فتُضاف كلجنة مستقلة
                    let matchedTempDuplicate: CommitteeItem | null = null;
                    if (!editingItem && !chosenAsPermanent) {
                      const newOrdNo = normalizeTempOrderNoKey(payload);
                      const newOrdDt = normalizeTempOrderDateKey(payload.orderDate || payload.adminOrderDate || '');
                      const newHeadKey = getNormalizedTempHeadKey(payload);
                      if (newOrdNo && newHeadKey) {
                        matchedTempDuplicate =
                          allCommittees.find((c) => {
                            if (isPermanentCommitteeItem(c)) return false;
                            if (normalizeTempOrderNoKey(c) !== newOrdNo) return false;
                            const exDt = normalizeTempOrderDateKey(c.orderDate || c.adminOrderDate || '');
                            if (newOrdDt && exDt && newOrdDt !== exDt) return false;
                            return getNormalizedTempHeadKey(c) === newHeadKey;
                          }) || null;
                      }
                    }

                    if (matchedTempDuplicate) {
                      const mergeUniqueLines = (a?: string, b?: string) => {
                        const lines = [
                          ...String(a || '').split('\n').map((s) => s.trim()).filter(Boolean),
                          ...String(b || '').split('\n').map((s) => s.trim()).filter(Boolean),
                        ];
                        return Array.from(new Set(lines)).join('\n');
                      };
                      const existingSubs = Array.isArray(matchedTempDuplicate.subCases) ? [...matchedTempDuplicate.subCases] : [];
                      const incomingSubj = String(payload.subject || '').trim();
                      const existingSubj = String(matchedTempDuplicate.subject || '').trim();
                      if (incomingSubj && existingSubj && incomingSubj !== existingSubj && !existingSubs.some((sc) => String(sc.subject || '').trim() === incomingSubj)) {
                        existingSubs.push({
                          id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                          caseNumber: payload.orderNumber || matchedTempDuplicate.orderNumber || '',
                          caseDate: payload.orderDate || matchedTempDuplicate.orderDate || '',
                          subject: incomingSubj,
                          status: payload.status || 'مستمرة',
                          entity: payload.workplace || matchedTempDuplicate.workplace || '',
                          headAndMembers: payload.headAndMembers || matchedTempDuplicate.headAndMembers || '',
                          followup: payload.followupInquiries || '',
                          response: payload.headResponse || '',
                          legalRecommendations: payload.legalRecommendations || '',
                          dgApproval: payload.dgApproval || '',
                          notes: payload.notes || '',
                        });
                      }
                      payload.seq = matchedTempDuplicate.seq || payload.seq;
                      payload.name = matchedTempDuplicate.name || payload.name;
                      payload.subject = existingSubj || incomingSubj;
                      payload.headName = matchedTempDuplicate.headName && matchedTempDuplicate.headName !== '-' ? matchedTempDuplicate.headName : payload.headName;
                      payload.headAndMembers = mergeUniqueLines(matchedTempDuplicate.headAndMembers, payload.headAndMembers);
                      payload.followupInquiries = mergeUniqueLines(matchedTempDuplicate.followupInquiries || matchedTempDuplicate.ourActions, payload.followupInquiries);
                      payload.ourActions = payload.followupInquiries;
                      payload.headResponse = mergeUniqueLines(matchedTempDuplicate.headResponse || matchedTempDuplicate.responses, payload.headResponse);
                      payload.responses = payload.headResponse;
                      payload.legalRecommendations = mergeUniqueLines(matchedTempDuplicate.legalRecommendations, payload.legalRecommendations);
                      payload.dgApproval = mergeUniqueLines(matchedTempDuplicate.dgApproval, payload.dgApproval);
                      payload.orderIssued = mergeUniqueLines(matchedTempDuplicate.orderIssued, payload.orderIssued);
                      payload.completionReportDate = payload.completionReportDate || matchedTempDuplicate.completionReportDate || '';
                      payload.delayReasons = mergeUniqueLines(matchedTempDuplicate.delayReasons, payload.delayReasons);
                      payload.notes = mergeUniqueLines(matchedTempDuplicate.notes, payload.notes);
                      payload.workplace = payload.workplace || matchedTempDuplicate.workplace || '';
                      payload.subCases = existingSubs;
                      payload.subCasesCount = existingSubs.length;
                    }

                  try {
                    const effectiveBaseItem = editingItem || matchedTempDuplicate;
                    const oldFirestoreDocId = String((effectiveBaseItem as any)?.firestoreDocId || '').trim();
                    // عند التعديل على سجل موجود: نحدّث نفس مستند Firestore الفعلي (oldFirestoreDocId) ولا نحذفه أبداً لمنع اختفاء اللجنة بعد التعديل
                    const docId = oldFirestoreDocId || effectiveBaseItem?.id || doc(collection(db, 'committees')).id;
                    const rawSeedId = String((effectiveBaseItem as any)?.seedId || effectiveBaseItem?.id || docId).trim();
                    const seedId = chosenAsPermanent
                      ? (payload.permanentKey ? `comm_perm_${payload.permanentKey}_${docId}` : rawSeedId)
                      : (rawSeedId.startsWith('comm_perm_') ? docId : rawSeedId);
                    const mergedGroupIds: string[] = Array.isArray((effectiveBaseItem as any)?._mergedGroupIds)
                      ? (effectiveBaseItem as any)._mergedGroupIds
                      : [];

                    const isTransfer = Boolean(chosenAsPermanent && form.targetPermanentKey?.value && editingItem?.permanentKey && editingItem.permanentKey !== payload.permanentKey);

                    const fullItem: CommitteeItem = {
                      ...(effectiveBaseItem || {}),
                      ...payload,
                      ...(chosenAsPermanent && payload.permanentKey ? { _manuallyAssignedPermKey: payload.permanentKey, isManuallyTransferred: true } : {}),
                      id: docId,
                      seedId,
                      firestoreDocId: docId,
                    };

                    // 1. التحديث اللحظي الفوري للواجهة ومحرك الحالة (Optimistic UI) قبل أي طلب شبكة
                    setFirestoreCommittees((prev) => {
                      const next = [...prev];
                      const isUpdatingExisting = Boolean(editingItem || matchedTempDuplicate);
                      const idx = isUpdatingExisting
                        ? next.findIndex(
                            (p) => (p.id && docId && p.id === docId) ||
                                   (editingItem?.id && p.id === editingItem.id) ||
                                   (oldFirestoreDocId && ((p as any).firestoreDocId === oldFirestoreDocId || p.id === oldFirestoreDocId)) ||
                                   (editingItem && p.permanentKey && fullItem.permanentKey && p.permanentKey === fullItem.permanentKey && (
                                     (editingItem.name && p.name === editingItem.name) ||
                                     (editingItem.subject && p.subject === editingItem.subject)
                                   ))
                          )
                        : next.findIndex((p) => p.id && docId && p.id === docId);
                      if (idx !== -1) {
                        next[idx] = { ...next[idx], ...fullItem };
                      } else {
                        next.unshift(fullItem);
                      }
                      // إزالة أي نسخ مكررة قديمة بنفس المجموعة المدمجة
                      const filtered = next.filter((p, i) => {
                        if (i === (idx !== -1 ? idx : 0)) return true;
                        const pId = String(p.id || '').trim();
                        const pFsId = String((p as any).firestoreDocId || '').trim();
                        if (oldFirestoreDocId && oldFirestoreDocId !== docId && (pId === oldFirestoreDocId || pFsId === oldFirestoreDocId)) {
                          return false;
                        }
                        if (mergedGroupIds.length > 0 && pId !== docId && (mergedGroupIds.includes(pId) || (pFsId && mergedGroupIds.includes(pFsId)))) {
                          return false;
                        }
                        return true;
                      });
                      try {
                        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(filtered));
                      } catch {}
                      return filtered;
                    });

                    // التوجيه التلقائي الفوري إلى التبويب المطابق لاختيار المستخدم (دائمية -> اللجان الدائمية | تحقيقية -> اللجان التحقيقية)
                    if (chosenAsPermanent) {
                      setCommitteesViewMode('permanent');
                      setSelectedPermanentKey(payload.permanentKey || 'all');
                      if (smartCategory === 'investigative') setSmartCategory('all');
                    } else {
                      setCommitteesViewMode('investigative');
                      if (smartCategory === 'permanent') setSmartCategory('all');
                      if (selectedYear !== 'all' && selectedYear !== formYear) setSelectedYear('all');
                      if (selectedMonthSection !== 'all' && selectedMonthSection !== formMonth) setSelectedMonthSection('all');
                    }

                    const isEditCommittee = Boolean(editingItem);
                    setTrainCommittee((prev) => (prev && (prev.id === docId || prev.seq === fullItem.seq) ? { ...prev, ...fullItem } : prev));
                    setShowCommitteeForm(false);
                    setEditingItem(null);

                    // 2. الحفظ الفعلي في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
                    const [fsMainRes, apiMainRes] = await Promise.allSettled([
                      setDoc(doc(db, 'committees', docId), {
                        ...fullItem,
                        createdAt: editingItem?.createdAt || serverTimestamp(),
                        updatedAt: new Date().toISOString(),
                      }, { merge: true }),
                      fetch('/api/committees/save', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'save_item',
                          item: fullItem,
                          docId,
                          firestoreDocId: oldFirestoreDocId || docId,
                          seedId,
                        }),
                      }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
                      ...(customPermConfigToSave
                        ? [
                            setDoc(doc(db, 'permanent_committee_configs', customPermConfigToSave.key), customPermConfigToSave.configData, { merge: true }),
                            fetch('/api/committees/save', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'save_config', key: customPermConfigToSave.key, configData: customPermConfigToSave.configData }),
                            }),
                          ]
                        : []),
                    ]);

                    const bgOps: Promise<any>[] = [
                      addDoc(collection(db, `committees/${docId}/actions`), {
                        action: isEditCommittee ? 'تعديل بيانات اللجنة' : 'إضافة لجنة جديدة',
                        details: `${payload.name || payload.subject} - الحالة: ${payload.status} - أمر ${payload.orderNumber || '-'}`,
                        committeeId: docId,
                        performedBy: currentDataEntrantName || user?.displayName || user?.email || '',
                        userId: user?.uid || '',
                        timestamp: new Date().toISOString(),
                      }),
                      logActivityEvent({
                        action: isEditCommittee ? 'تعديل لجنة' : 'إضافة لجنة',
                        module: 'اللجان التحقيقية',
                        performedBy: dbUser || user || currentDataEntrantName,
                        department: 'شعبة المتابعة اللوجستية',
                        details: `${isEditCommittee ? 'تعديل' : 'إضافة'} اللجنة: ${payload.name || payload.subject} (أمر ${payload.orderNumber || '-'})`,
                        extra: { committeeId: docId, workplace: formWorkplace },
                      }),
                      logActivity(
                        dbUser || user,
                        isEditCommittee ? 'تعديل لجنة' : 'إضافة لجنة',
                        `تم ${isEditCommittee ? 'تعديل بيانات' : 'إضافة'} اللجنة: ${payload.name || payload.subject} (رقم الأمر: ${payload.orderNumber || '-'})`,
                        { committeeId: docId, workplace: formWorkplace }
                      ),
                    ];

                    Promise.allSettled(bgOps).catch((bgErr) => console.warn('Background save committee warning:', bgErr));

                    const mainCommConfirmed = fsMainRes.status === 'fulfilled' || apiMainRes.status === 'fulfilled';
                    if (mainCommConfirmed) {
                      const targetTabName = chosenAsPermanent ? 'تبويب اللجان التحقيقية الدائمية' : 'تبويب اللجان التحقيقية المؤقتة';
                      showToast(
                        isEditCommittee
                          ? isTransfer
                            ? `تم نقل القضية وتحديث بياناتها بنجاح إلى (${payload.permanentTitle || 'اللجنة الدائمية المختارة'})`
                            : `تم حفظ وتحديث بيانات اللجنة ضمن (${targetTabName})`
                          : matchedTempDuplicate
                          ? `تم دمج معلومات اللجنة المكررة (نفس رقم وتاريخ الأمر الإداري واسم رئيس اللجنة) ضمن (${targetTabName})`
                          : `تمت إضافة اللجنة وحفظها ضمن (${targetTabName})`,
                        'success'
                      );
                      globalShowAlert(
                        `تم إرسال وحفظ ${isEditCommittee ? 'تحديث بيانات اللجنة' : 'اللجنة الجديدة'} (${payload.name || payload.subject || 'لجنة'}) ضمن (${targetTabName}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
                        'success',
                        isEditCommittee ? 'تم تحديث بيانات اللجنة وتم الاعتماد عليها رسمياً' : 'تم إرسال اللجنة وتم الاعتماد عليها رسمياً'
                      );
                    } else {
                      globalShowAlert('لم يتأكد وصول بيانات اللجنة إلى قاعدة البيانات المركزية بعد — يرجى التحقق من الاتصال.', 'warning');
                    }

                    // إشعار فوري للشعبة المشرفة واللوجستية والإدارة
                    notifyCommitteeAction({
                      actionType: isEditCommittee ? 'update' : 'create',
                      committeeId: docId,
                      committeeTitle: payload.name || payload.subject || 'لجنة تحقيقية',
                      orderNumber: payload.orderNumber,
                      orderDate: payload.orderDate,
                      entityName: formWorkplace || userExternalEntity,
                    });
                  } catch (err) {
                    console.error('Error saving committee, saving locally:', err);
                    const docId = editingItem?.id || `comm_local_${Date.now()}`;
                    const fullItem: CommitteeItem = {
                      ...(editingItem || {}),
                      ...payload,
                      id: docId,
                    };
                    setFirestoreCommittees((prev) => {
                      const idx = prev.findIndex(
                        (p) => (p.id && p.id === docId) || (p.seq !== undefined && p.seq === fullItem.seq)
                      );
                      const next = [...prev];
                      if (idx !== -1) {
                        next[idx] = { ...next[idx], ...fullItem };
                      } else {
                        next.unshift(fullItem);
                      }
                      try {
                        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
                      } catch {}
                      return next;
                    });
                    showToast('تم حفظ التعديل محلياً وسيتم المزامنة تلقائياً', 'success');
                    setShowCommitteeForm(false);
                    setEditingItem(null);
                  }
                }}
                className="p-6 overflow-y-auto custom-scrollbar space-y-4"
              >
                {/* قسم تحديد اللجنة الدائمية (يظهر تلقائياً عند اختيار نوع اللجنة = دائمية سواء عند الإضافة أو التعديل) */}
                {isPermItem && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 border-2 border-amber-500/40 shadow-md space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-center gap-2">
                        <span className="p-1.5 rounded-xl bg-amber-500/20 text-amber-500 border border-amber-500/30">
                          <Scale className="w-4 h-4" />
                        </span>
                        <span>تحديد تبويب اللجنة التحقيقية الدائمية</span>
                      </label>
                      <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30 flex items-center gap-1">
                        <span>⚖️</span>
                        <span>تُدرج في تبويب اللجان الدائمية</span>
                      </span>
                    </div>

                    <select
                      name="targetPermanentKey"
                      defaultValue={
                        (editingItem && isPermanentCommitteeItem(editingItem))
                          ? (editingItem.permanentKey || resolveCanonicalPermanentKey(editingItem) || permanentCommitteesList[0]?.key || '__by_committee_name__')
                          : (selectedPermanentKey !== 'all' && permanentCommitteesList.some((p) => p.key === selectedPermanentKey)
                              ? selectedPermanentKey
                              : (permanentCommitteesList[0]?.key || '__by_committee_name__'))
                      }
                      className="w-full h-11 bg-white dark:bg-slate-900 border-2 border-amber-500/50 rounded-xl px-3 text-xs sm:text-sm font-black text-slate-800 dark:text-amber-200 outline-none focus:border-amber-500 ring-2 ring-amber-500/20 shadow-inner"
                    >
                      {permanentCommitteesList.map((perm) => (
                        <option key={perm.key} value={perm.key}>
                          {perm.title} ({perm.entity})
                        </option>
                      ))}
                      {!isUserRestrictedToEntity && PERM_COMMITTEE_DEFINITIONS.map((def) => {
                        if (permanentCommitteesList.some((p) => p.key === def.key)) return null;
                        const cfg = permanentConfigs[def.key];
                        return (
                          <option key={def.key} value={def.key}>
                            {cfg?.title || def.title} {def.sheetName ? `(${def.sheetName})` : ''}
                          </option>
                        );
                      })}
                      <option value="__by_committee_name__">
                        ✨ إنشاء تبويب لجنة دائمية جديدة باسم حقل (اسم اللجنة) أدناه
                      </option>
                    </select>

                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      💡 عند اختيار «دائمية»، ستنزل اللجنة مباشرة ضمن تبويب «اللجان التحقيقية الدائمية» وتظهر تحت اللجنة الدائمية المختارة أو بتبويب مستقل باسمها.
                    </p>
                  </div>
                )}

                {/* جلب تلقائي لرقم الأمر ورقم الإحالة والقضية من البريد الوارد لشعبة المتابعة اللوجستية (حصراً لموظفي شعبة اللوجستية) */}
                {!isUserRestrictedToEntity && (
                  <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 shrink-0" />
                        جلب رقم الأمر والإحالة والقضية من البريد الوارد لشعبة اللوجستية
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300">
                        {loadingLogisticsMails ? 'جاري التحميل...' : `${logisticsIncomingMails.length} كتاب وارد متاح`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={logisticsMailSearch}
                        onChange={(e) => setLogisticsMailSearch(e.target.value)}
                        placeholder="ابحث برقم الكتاب أو الجهة أو الموضوع..."
                        className="sm:col-span-5 h-10 rounded-xl px-3 text-xs font-bold bg-white dark:bg-slate-900 border border-sky-300/60 dark:border-sky-700/60 text-slate-800 dark:text-white outline-none focus:border-sky-500"
                      />
                      <select
                        value={selectedLogisticsMailId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedLogisticsMailId(id);
                          const m = logisticsIncomingMails.find((x) => x.id === id);
                          if (!m) return;
                          const formEl = e.currentTarget.form as any;
                          if (!formEl) return;
                          const num = String(m.number || '').trim();
                          const dt = String(m.date || '').trim();
                          const sender = String(m.sender || '').trim();
                          const subj = String(m.subject || '').trim();
                          if (formEl.orderNumber && num) formEl.orderNumber.value = num;
                          if (formEl.orderDate && dt) formEl.orderDate.value = dt;
                          if (formEl.subject) {
                            const refSuffix = [
                              sender ? `وارد من: ${sender}` : '',
                              num ? `كتاب رقم ${num}` : '',
                              dt ? `في ${dt}` : '',
                            ].filter(Boolean).join(' — ');
                            formEl.subject.value = subj
                              ? (refSuffix && !subj.includes(num) ? `${subj} (${refSuffix})` : subj)
                              : refSuffix;
                          }
                          if (formEl.name && !formEl.name.value?.trim()) {
                            formEl.name.value = isPermItem ? (subj || `قضية رقم ${num}`) : `لجنة تحقيقية (${num || subj.slice(0, 30)})`;
                          }
                          globalShowAlert(`تم تعبئة رقم الأمر (${num || '-'}) وتاريخه وموضوع الإحالة من البريد الوارد تلقائياً!`, 'success');
                        }}
                        className="sm:col-span-7 h-10 rounded-xl px-3 text-xs font-bold bg-white dark:bg-slate-900 border border-sky-300/60 dark:border-sky-700/60 text-slate-800 dark:text-white outline-none focus:border-sky-500"
                      >
                        <option value="">— اختر كتاباً وارداً لتعبئة رقم الأمر / الإحالة / القضية تلقائياً —</option>
                        {logisticsIncomingMails
                          .filter((m) => {
                            const q = logisticsMailSearch.trim().toLowerCase();
                            if (!q) return true;
                            return `${m.number || ''} ${m.date || ''} ${m.sender || ''} ${m.subject || ''}`.toLowerCase().includes(q);
                          })
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              رقم {m.number || 'بدون رقم'} | {m.date || '-'} | {m.sender || '-'} — {String(m.subject || '').slice(0, 65)}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* الصف الأول: ت، اسم اللجنة، نوع اللجنة */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-1">
                    <label className="text-xs text-slate-400 font-bold block mb-1">التسلسل ت</label>
                    <input
                      type="number"
                      name="seq"
                      defaultValue={editingItem?.seq || allCommittees.length + 1}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم اللجنة</label>
                    <input
                      type="text"
                      name="name"
                      required
                      defaultValue={editingItem?.name || editingItem?.subject || ''}
                      placeholder="اسم اللجنة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div className="md:col-span-1">
                    <label className="text-xs text-slate-400 font-bold block mb-1">نوع اللجنة (يحدد التبويب)</label>
                    <select
                      name="type"
                      required
                      value={formCommitteeType}
                      onChange={(e) => setFormCommitteeType(e.target.value)}
                      className={`w-full h-11 rounded-xl px-3 text-sm font-black outline-none border-2 transition-all ${
                        isPermItem
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-800 dark:text-amber-200'
                          : 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-500 text-cyan-800 dark:text-cyan-200'
                      }`}
                    >
                      <option value="تحقيقية">تحقيقية (تنزل في اللجان التحقيقية)</option>
                      <option value="دائمية">دائمية (تنزل في اللجان الدائمية)</option>
                      <option value="تحقيقية دائمية">تحقيقية دائمية (تنزل في اللجان الدائمية)</option>
                      <option value="تدقيقية">تدقيقية (تنزل في اللجان التحقيقية)</option>
                      <option value="جردية">جردية (تنزل في اللجان التحقيقية)</option>
                      <option value="فنية">فنية (تنزل في اللجان التحقيقية)</option>
                      <option value="انضباطية">انضباطية (تنزل في اللجان التحقيقية)</option>
                      <option value="خاصة">خاصة (تنزل في اللجان التحقيقية)</option>
                      <option value="أخرى">أخرى (تنزل في اللجان التحقيقية)</option>
                    </select>
                  </div>
                </div>

                {/* الصف الثاني: رقم الامر، تاريخ الامر، اسم الهيأة أو الفرع، حالة اللجنة */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">
                      {isPermItem ? 'رقم كتاب الإحالة' : 'رقم الامر'}
                    </label>
                    <input
                      type="text"
                      name="orderNumber"
                      required
                      defaultValue={
                        isPermItem
                          ? (editRefInfo.num !== '-' ? editRefInfo.num : (editingItem?.referralNumber || editingItem?.caseNumber || editingItem?.orderNumber || ''))
                          : (editingItem?.orderNumber ||
                            (editingItem?.adminOrderNumberAndDate && editingItem.adminOrderNumberAndDate.includes('في')
                              ? editingItem.adminOrderNumberAndDate.split('في')[0].trim()
                              : editingItem?.adminOrderNumber || editingItem?.adminOrderNumberAndDate || ''))
                      }
                      placeholder={isPermItem ? 'مثال: 202 أو 32150' : 'مثال: 111'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">
                      {isPermItem ? 'تاريخ كتاب الإحالة' : 'تاريخ الامر'}
                    </label>
                    <input
                      type="text"
                      name="orderDate"
                      defaultValue={
                        isPermItem
                          ? (editRefInfo.date || editingItem?.referralDate || editingItem?.caseDate || editingItem?.orderDate || '')
                          : (editingItem?.orderDate ||
                            (editingItem?.adminOrderNumberAndDate && editingItem.adminOrderNumberAndDate.includes('في')
                              ? editingItem.adminOrderNumberAndDate.split('في')[1].trim()
                              : editingItem?.adminOrderDate || ''))
                      }
                      placeholder={isPermItem ? 'مثال: 18/1/2026' : 'مثال: 4/1/2026 أو 15/5/2027'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم الهيأة او الفرع</label>
                    {isUserRestrictedToEntity ? (
                      <div>
                        {userExternalEntities.length > 1 ? (
                          <select
                            name="workplace"
                            required
                            defaultValue={editingItem?.workplace || userExternalEntity}
                            className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-cyan-500 rounded-xl px-3 text-sm font-bold text-cyan-700 dark:text-cyan-300 outline-none"
                          >
                            {userExternalEntities.map((ent, idx) => (
                              <option key={idx} value={ent}>{ent}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="relative">
                            <input
                              type="text"
                              name="workplace"
                              readOnly
                              value={editingItem?.workplace || userExternalEntity}
                              className="w-full h-11 bg-slate-100 dark:bg-slate-800/80 border border-cyan-500/50 rounded-xl px-3 text-sm font-bold text-cyan-700 dark:text-cyan-300 outline-none cursor-not-allowed select-none"
                            />
                            <span className="absolute left-2.5 top-2.5 px-2 py-0.5 rounded text-[10px] font-black bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                              خاص بهيأتكم
                            </span>
                          </div>
                        )}
                        <p className="text-[10px] text-cyan-500/80 mt-1 font-bold">
                          جهة الإدخال معتمدة وفق الصلاحية الممنوحة لهيأتكم ({userExternalEntity})
                        </p>
                      </div>
                    ) : (
                      <>
                        <input
                          type="text"
                          name="workplace"
                          required
                          list="departments-list"
                          defaultValue={editingItem?.workplace || (isDivisionView && divisionBranches[0] ? (divisionBranches[0].startsWith('فرع') ? divisionBranches[0] : `فرع ${divisionBranches[0]}`) : '')}
                          placeholder={isDivisionView ? `مثال: ${divisionBranches.map(b => b.startsWith('فرع') ? b : `فرع ${b}`).join(' / ')}` : "مثال: الهيأة القانونية / هيأة التفتيش..."}
                          className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                        />
                        <datalist id="departments-list">
                          {uniqueEntities.map((ent, idx) => (
                            <option key={idx} value={ent} />
                          ))}
                        </datalist>
                      </>
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة اللجنة</label>
                    <select
                      name="status"
                      required
                      defaultValue={editingItem?.status || 'مستمر'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="مستمر">مستمر</option>
                      <option value="منجز">منجز</option>
                      <option value="متأخر">متأخر</option>
                      <option value="ملغاة">ملغاة</option>
                    </select>
                  </div>
                </div>

                {/* الصف المخصص: تحديد السنة والشهر للأمر الإداري (تلقائي من التاريخ أو اختياري لأي سنة وشهر) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
                  <div>
                    <label className="text-xs text-slate-500 dark:text-slate-400 font-bold block mb-1">
                      السنة الإدارية <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-normal">(تُستخرج تلقائياً من التاريخ أو أدخل أي سنة)</span>
                    </label>
                    <input
                      type="text"
                      name="orderYear"
                      defaultValue={editingItem?.orderYear || (editingItem ? extractCommitteeYearAndMonth(editingItem).year : (selectedYear !== 'all' ? selectedYear : ''))}
                      placeholder={`مثال: ${new Date().getFullYear()} أو ${new Date().getFullYear() + 1}`}
                      className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-500 dark:text-slate-400 font-bold block mb-1">
                      الشهر / الفترة <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-normal">(يُستخرج تلقائياً من التاريخ أو اختر الشهر يدوياً)</span>
                    </label>
                    <select
                      name="orderMonth"
                      defaultValue={editingItem?.orderMonth || (editingItem ? extractCommitteeYearAndMonth(editingItem).monthName : (selectedMonthSection !== 'all' ? selectedMonthSection : ''))}
                      className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="">تحديد تلقائي من تاريخ الأمر</option>
                      {MONTH_SECTIONS_LIST.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* الصف الثالث: اسماء رئيس واعضاء اللجنة */}
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">اسماء رئيس واعضاء اللجنة</label>
                  <textarea
                    name="headAndMembers"
                    required
                    rows={3}
                    defaultValue={editingItem?.headAndMembers || ''}
                    placeholder="اسم رئيس اللجنة / جهة العمل / العنوان الوظيفي / الدور...&#10;اسم العضو / جهة العمل..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                {/* الصف الرابع: الموضوع ورقم كتاب الاحالة */}
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">
                    {isPermItem ? 'موضوع القضية والمحور التحقيقي' : 'الموضوع ورقم كتاب الاحالة'}
                  </label>
                  <textarea
                    name="subject"
                    required
                    rows={3}
                    defaultValue={editingItem?.subject || editingItem?.name || ''}
                    placeholder={isPermItem ? 'موضوع القضية ومحور التحقيق بالتفصيل...' : 'تفاصيل المهام وموضوع التحقيق أو التدقيق ورقم كتاب الإحالة...'}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                {/* الصف الخامس: اجراءاتنا واجابات رؤوساء اللجان */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اجراءاتنا</label>
                    <textarea
                      name="followupInquiries"
                      rows={2}
                      defaultValue={editingItem?.followupInquiries || (editingItem as any)?.ourActions || ''}
                      placeholder="كتب المتابعة، الاستفسارات، الإجراءات..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اجابات رؤوساء اللجان</label>
                    <textarea
                      name="headResponse"
                      rows={2}
                      defaultValue={editingItem?.headResponse || (editingItem as any)?.responses || ''}
                      placeholder="إجابة رئيس اللجنة، مواقف الإنجاز..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* الصف السادس: رفع التوصيات، المصادقة، صدر الأمر الإداري، ملاحظات */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات الى الهيأة القانونية</label>
                    <input
                      type="text"
                      name="legalRecommendations"
                      defaultValue={editingItem?.legalRecommendations || ''}
                      placeholder="رقم وتاريخ رفع التوصيات..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">المصادقة (رقم وتاريخ المصادقة)</label>
                    <input
                      type="text"
                      name="dgApproval"
                      defaultValue={editingItem?.dgApproval || ''}
                      placeholder="مثال: 9582 في 29/3/2026 أو تمت المصادقة"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">صدر الامر الاداري بالتوصيات (الرقم والتاريخ)</label>
                    <input
                      type="text"
                      name="orderIssued"
                      defaultValue={editingItem?.orderIssued || ''}
                      placeholder="مثال: أمر 432 في 10/5/2026..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">ملاحظات</label>
                    <input
                      type="text"
                      name="notes"
                      defaultValue={editingItem?.notes || editingItem?.delayReasons || ''}
                      placeholder="أي ملاحظات إضافية..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* الصف السابع: اسم المدخل (ياخذه من مدخل البيانات في النظام) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم المدخل (المسجل في النظام)</label>
                    <div className="relative">
                      <input
                        type="text"
                        name="dataEntryName"
                        defaultValue={editingItem?.dataEntryName || editingItem?.createdByName || currentDataEntrantName}
                        placeholder="اسم مدخل البيانات..."
                        className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 pl-9 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                      />
                      <User className="w-4 h-4 text-cyan-500 absolute left-3 top-3.5" />
                    </div>
                  </div>
                </div>

                <div className="flex justify-between items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 flex-wrap">
                  {canEditComms && editingItem && (
                    <button
                      type="button"
                      onClick={() => {
                        const itemToDelete = editingItem;
                        const title = itemToDelete.subject || itemToDelete.name || 'هذه القضية / اللجنة';
                        globalShowConfirm(
                          `هل أنت متأكد من حذف ${isPermItem ? 'هذه القضية' : 'هذه اللجنة'} نهائياً؟\n\n📌 التفاصيل: ${title}\n\n⚠️ سيتم الحذف نهائياً وتوثيق الحركة في سجل العمليات.`,
                          async () => {
                            setShowCommitteeForm(false);
                            setEditingItem(null);
                            await executeDeleteCommitteeItem(itemToDelete, {
                              toastText: 'تم حذف السجل فوراً من النظام وتوثيقه بسجل العمليات',
                              activityType: 'حذف قضية / لجنة',
                              activityDesc: `تم حذف ${isPermItem ? 'قضية دائمية' : 'لجنة تحقيقية'}: (${title}) من قبل موظف المتابعة اللوجستية`,
                            });
                          }
                        );
                      }}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-500/20 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>حذف {isPermItem ? 'القضية' : 'اللجنة'}</span>
                    </button>
                  )}
                  <div className="flex items-center gap-3 mr-auto">
                    <button
                      type="button"
                      onClick={() => setShowCommitteeForm(false)}
                      className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="px-8 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-black text-xs shadow-lg shadow-cyan-600/20"
                    >
                      حفظ البيانات
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
          );
        })()}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة إجراء متابعة سريع */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {actionModalItem && (
          <div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-black text-slate-800 dark:text-white">
                  إضافة إجراء أو استفسار للجنة
                </h3>
                <button onClick={() => setActionModalItem(null)} className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">نوع الإجراء</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewActionType('followup')}
                    className={`py-2 text-xs font-black rounded-xl border transition-all ${
                      newActionType === 'followup'
                        ? 'bg-cyan-600 text-white border-cyan-500 shadow-md'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    استفسار متابعة (إجراءاتنا)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewActionType('response')}
                    className={`py-2 text-xs font-black rounded-xl border transition-all ${
                      newActionType === 'response'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    إجابة رئيس اللجنة
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">نص الإجراء ورقم وتاريخ الكتاب</label>
                <textarea
                  rows={3}
                  value={newActionText}
                  onChange={(e) => setNewActionText(e.target.value)}
                  placeholder="مثال: مذكرة تأكيدية 1098 في 12/4/2026 أو تم رفع التوصيات..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">تحديث حالة اللجنة (اختياري)</label>
                <select
                  value={newActionStatus}
                  onChange={(e) => setNewActionStatus(e.target.value)}
                  className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none"
                >
                  <option value="unchanged">إبقاء الحالة الحالية دون تغيير</option>
                  <option value="مستمر">مستمر</option>
                  <option value="منجز">منجز</option>
                  <option value="متأخر">متأخر</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActionModalItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNewAction(actionModalItem.id!, newActionText, newActionType, newActionStatus)}
                  className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black shadow-md"
                >
                  حفظ الإجراء
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 2. السلايد الجانبي السحاب للجنة (Slide-Over Drawer) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {slideDrawerItem && (
          <div className="fixed inset-0 z-[260] flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in print:hidden">
            <div onClick={() => setSlideDrawerItem(null)} className="flex-1" />
            <div className="w-full max-w-3xl sm:max-w-4xl lg:max-w-5xl bg-white dark:bg-[#07110c] h-full shadow-2xl flex flex-col border-r border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-300 overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/90">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <Sliders className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-800 dark:text-white">
                      ملف ومتابعة الأمر الإداري
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      {slideDrawerItem.adminOrderNumberAndDate || slideDrawerItem.adminOrderNumber || '-'}
                    </p>
                    {entrantLabelOf(slideDrawerItem) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">مدخل البيانات: {entrantLabelOf(slideDrawerItem)}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSlideDrawerItem(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
                <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    الهيكل الإداري وموضوع اللجنة
                  </h4>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {slideDrawerItem.name || slideDrawerItem.subject}
                  </div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-pre-wrap pt-2 border-t border-slate-200 dark:border-slate-800">
                    {slideDrawerItem.headAndMembers}
                  </div>
                </div>

                {/* القضايا المشتقة والمرتبطة التابعة للأمر الإداري بتفاصيل كاملة */}
                {(() => {
                  const { directSubCases, relatedFromOther, totalCount } = getSubCasesForCommittee(slideDrawerItem);
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                          <FolderPlus className="w-4 h-4 text-cyan-500" />
                          <span>القضايا واللجان الضمنية التابعة للأمر ({totalCount})</span>
                        </h4>
                        {canEditComms && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubCaseModalCommittee(slideDrawerItem);
                            setEditingSubCase(null);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة قضية مشتقة
                        </button>
                        )}
                      </div>

                      {totalCount === 0 ? (
                        <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
                          <FolderPlus className="w-6 h-6 mx-auto mb-1 opacity-50 text-cyan-500" />
                          <p className="text-xs font-bold">لا توجد قضايا مشتقة مسجلة لهذا الأمر الإداري حتى الآن.</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {directSubCases.map((sc, scIdx) => renderDetailedCaseCard(sc, scIdx, true, slideDrawerItem))}
                          {relatedFromOther.map((rc, rcIdx) => renderDetailedCaseCard(rc, directSubCases.length + rcIdx, false, slideDrawerItem))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSlideDrawerItem(null)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs"
                >
                  إغلاق السلايد
                </button>
              </div>
            </div>
          </div>
        )}

        {/* نافذة معاينة كتاب مخاطبة رئيس اللجنة المخصص (دوري كل 10 أيام) */}
        {selectedLetterItem && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[90vh]">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-2 text-amber-500 font-black text-sm">
                  <FileText className="w-5 h-5" />
                  <span>نموذج كتاب مخاطبة رئيس اللجنة (دوري كل 10 أيام)</span>
                </div>
                <button
                  onClick={() => setSelectedLetterItem(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar bg-slate-50 dark:bg-slate-950/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed select-all">
                {generateOfficialLetterText(selectedLetterItem)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-4">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  كتاب متابعة رسمي جاهز للطباعة والتصدير أصولياً
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyOfficialLetter(selectedLetterItem)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                  >
                    {letterCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    <span>{letterCopied ? 'تم النسخ بنجاح' : 'نسخ النص'}</span>
                  </button>
                  <button
                    onClick={() => handlePrintOfficialLetter(selectedLetterItem)}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-amber-600/30"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة الكتاب</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة التدقيق الذكي لملف الإكسل (Smart Audit & Verification Modal) */}
        {/* ========================================================================= */}
        {showAuditDiffModal && excelAuditResult && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              {/* ترويسة النافذة */}
              <div className="flex justify-between items-center pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-amber-600 to-amber-400 text-white rounded-2xl shadow-lg shadow-amber-500/20">
                    <ShieldCheck className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span>فحص وتدقيق ملف الإكسل ومطابقة السجلات</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 font-bold border border-amber-300 dark:border-amber-800">
                        Smart Audit
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      الملف: <span className="font-bold text-slate-800 dark:text-slate-200">{excelAuditResult.fileName}</span> — مطابقة دقيقة تمنع الكتابة العمياء وتكشف الفروقات
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowAuditDiffModal(false);
                    setExcelAuditResult(null);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* بطاقات الإحصائيات الأربع */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">إجمالي في الملف</div>
                  <div className="text-lg font-black text-slate-800 dark:text-white">{excelAuditResult.totalParsed}</div>
                  <div className="text-[10px] text-slate-400">سجل مقروء أصولياً</div>
                </div>

                <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mb-1">بحاجة لتحديث (فروقات)</div>
                  <div className="text-lg font-black text-amber-600 dark:text-amber-400">
                    {excelAuditResult.diffList?.length || 0}
                  </div>
                  <div className="text-[10px] text-amber-600/80 dark:text-amber-400/70">سجل متطابق بتعديلات</div>
                </div>

                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">سجلات جديدة (إضافة)</div>
                  <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {excelAuditResult.toInsert?.length || 0}
                  </div>
                  <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/70">تضاف للسجل المركزي</div>
                </div>

                <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400 mb-1">متطابقة تماماً</div>
                  <div className="text-lg font-black text-cyan-600 dark:text-cyan-400">
                    {excelAuditResult.unchangedCount || 0}
                  </div>
                  <div className="text-[10px] text-cyan-600/80 dark:text-cyan-400/70">لا تحتاج لأي تعديل</div>
                </div>
              </div>

              {/* تنبيه نطاق الفرع المعتمد لحسابات الفروع */}
              {isUserRestrictedToEntity && (
                <div className="mb-3 p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center gap-2.5 text-cyan-800 dark:text-cyan-300 text-xs font-bold">
                  <Building className="w-5 h-5 text-cyan-500 shrink-0" />
                  <span>
                    نطاق حساب الفرع المعتمد: <strong className="underline">{userExternalEntity}</strong> — سيتم ترميز وحفظ كافة السجلات المضافة والمحدثة لحساب فرعكم أصولياً مع ضمان عدم المساس أو التداخل مع لجان الفروع الأخرى.
                  </span>
                </div>
              )}

              {/* محتوى التدقيق القابل للتمرير */}
              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                {/* 1. قائمة السجلات التي فيها فروقات */}
                {excelAuditResult.diffList && excelAuditResult.diffList.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span>السجلات الحالية التي سيتم تحديث حقولها وفق ملف الإكسل ({excelAuditResult.diffList.length}):</span>
                    </div>

                    <div className="space-y-2.5">
                      {excelAuditResult.diffList.map((diffItem: any, idx: number) => (
                        <div
                          key={`diff_${idx}`}
                          className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-amber-500/30 hover:border-amber-500/60 transition-all space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 font-black">
                                ت: {diffItem.seq}
                              </span>
                              <span className="font-bold text-slate-800 dark:text-slate-100">
                                أمر إداري: {diffItem.orderNum || '—'}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                              {diffItem.name || diffItem.subject}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {diffItem.changes.map((ch: any, cIdx: number) => (
                              <div
                                key={`ch_${cIdx}`}
                                className="p-2 rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex flex-col gap-1 text-[11px]"
                              >
                                <span className="font-bold text-slate-600 dark:text-slate-400">{ch.label}:</span>
                                <div className="flex items-center gap-2 text-[10px]">
                                  <span className="line-through text-rose-500/80 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded truncate max-w-[45%]">
                                    {String(ch.oldVal || 'فارغ')}
                                  </span>
                                  <span className="text-slate-400">←</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded truncate max-w-[45%]">
                                    {String(ch.newVal || '—')}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. قائمة السجلات الجديدة للإضافة */}
                {excelAuditResult.toInsert && excelAuditResult.toInsert.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center gap-2 text-xs font-black text-emerald-600 dark:text-emerald-400">
                      <FolderPlus className="w-4 h-4" />
                      <span>سجلات جديدة سيتم إنشاؤها وإضافتها للنظام ({excelAuditResult.toInsert.length}):</span>
                    </div>

                    <div className="space-y-2">
                      {excelAuditResult.toInsert.slice(0, 50).map((newItem: any, nIdx: number) => (
                        <div
                          key={`ins_${nIdx}`}
                          className="p-3 bg-emerald-500/5 dark:bg-emerald-950/20 rounded-xl border border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                              جديد
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              أمر إداري: {newItem.orderNumber || newItem.adminOrderNumber || '—'}
                            </span>
                            {newItem.orderDate && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                في {newItem.orderDate}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 max-w-sm truncate">
                            {newItem.name || newItem.subject || '—'}
                          </div>
                          <div className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300">
                            {newItem.permanentTitle || newItem.monthSection || 'لجنة تحقيقية'}
                          </div>
                        </div>
                      ))}
                      {excelAuditResult.toInsert.length > 50 && (
                        <div className="text-center text-xs font-bold text-slate-400 py-1">
                          والمزيد من السجلات الجديدة ({excelAuditResult.toInsert.length - 50} سجل إضافي)...
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* حالة عدم وجود أي تغييرات */}
                {(!excelAuditResult.diffList || excelAuditResult.diffList.length === 0) &&
                  (!excelAuditResult.toInsert || excelAuditResult.toInsert.length === 0) && (
                    <div className="p-8 text-center bg-cyan-50 dark:bg-cyan-950/20 rounded-2xl border border-cyan-200 dark:border-cyan-800 space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-cyan-600 dark:text-cyan-400 mx-auto" />
                      <h4 className="text-sm font-black text-cyan-900 dark:text-cyan-200">
                        بيانات الملف متطابقة بالكامل مع النظام
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        تمت مطابقة جميع سجلات الملف ولم يتم العثور على أي فروقات أو سجلات جديدة بحاجة للإضافة.
                      </p>
                    </div>
                  )}
              </div>

              {/* أزرار الإجراءات في أسفل النافذة */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAuditDiffModal(false);
                    setExcelAuditResult(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
                >
                  إلغاء الأمر
                </button>

                <button
                  type="button"
                  onClick={handleApplyAuditChanges}
                  disabled={
                    isSyncingSeed ||
                    ((!excelAuditResult.diffList || excelAuditResult.diffList.length === 0) &&
                      (!excelAuditResult.toInsert || excelAuditResult.toInsert.length === 0))
                  }
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSyncingSeed ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    اعتماد وتطبيق التحديثات وحفظها في النظام (
                    {(excelAuditResult.diffList?.length || 0) + (excelAuditResult.toInsert?.length || 0)} عملية)
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة تشكيل وإضافة لجنة دائمية جديدة (New Permanent Committee Modal) */}
        {/* ========================================================================= */}
        {showAddPermanentModal && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-2xl shadow-lg shadow-cyan-600/20">
                    <Building className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      تشكيل وإضافة لجنة تحقيقية دائمية جديدة
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      إنشاء تبويب مستقل وخاص باللجنة وقضاياها التابعة
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAddPermanentModal(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveNewPermanentCommittee} className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    عنوان أو اسم اللجنة الدائمية <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="permTitle"
                    required
                    placeholder="مثال: دائمية سابعة نزاهة أو لجنة خاصة بالتحقيقات المالية..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم الأمر الإداري بتشكيلها
                    </label>
                    <input
                      type="text"
                      name="permOrderNo"
                      placeholder="مثال: 450"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      تاريخ الأمر الإداري
                    </label>
                    <input
                      type="text"
                      name="permOrderDate"
                      placeholder="مثال: 2026/02/10"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    رئيس اللجنة الدائمية
                  </label>
                  <input
                    type="text"
                    name="permHeadName"
                    placeholder="اسم رئيس اللجنة الدائمية"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    أعضاء اللجنة والتشكيل
                  </label>
                  <input
                    type="text"
                    name="permMembers"
                    placeholder="أسماء الأعضاء والصفات التشكيلية..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    الهيأة أو الجهة المعنية (المقر أو الفرع)
                  </label>
                  {isUserRestrictedToEntity ? (
                    <>
                      <input
                        type="text"
                        name="permEntity"
                        value={userExternalEntity}
                        readOnly
                        className="w-full px-3.5 py-2.5 rounded-xl border border-cyan-500 bg-slate-100 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 font-black text-xs cursor-not-allowed"
                      />
                      <p className="text-[10px] text-cyan-600 dark:text-cyan-400 mt-1 font-bold">
                        تم تثبيت الجهة تلقائياً بحسب حسابكم ({userExternalEntity}) لتوثيق اللجنة الدائمية ضمن فرعكم أصولياً.
                      </p>
                    </>
                  ) : isDivisionView && normDivisionScope !== 'logistics' && divisionBranches.length > 0 ? (
                    <>
                      <select
                        name="permEntity"
                        required
                        defaultValue={divisionBranches[0].startsWith('فرع') ? divisionBranches[0] : `فرع ${divisionBranches[0]}`}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      >
                        {divisionBranches.map((b, idx) => {
                          const bName = b.startsWith('فرع') ? b : `فرع ${b}`;
                          return <option key={idx} value={bName}>{bName}</option>;
                        })}
                        <option value={divisionName || 'الشعبة'}>{divisionName || 'الشعبة'}</option>
                      </select>
                      <p className="text-[10px] text-slate-400 mt-1 font-medium">
                        حدد الفرع التابع للشعبة الذي تتشكل اللجنة الدائمية وتنعقد قضاياه ضمنه أصولياً.
                      </p>
                    </>
                  ) : (
                    <input
                      type="text"
                      name="permEntity"
                      defaultValue="مقر الشركة / بغداد"
                      placeholder="مقر الشركة / هيأة النقل / فرع..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddPermanentModal(false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs shadow-md shadow-cyan-600/30 flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>تشكيل اللجنة وإنشاء التبويب</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة إضافة قضية / محور تحقيقي إلى لجنة دائمية (Add Case to Perm Modal) */}
        {/* ========================================================================= */}
        {showAddCaseToPermModal && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-emerald-600 to-teal-600 text-white rounded-2xl shadow-lg shadow-emerald-600/20">
                    <Scale className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      إضافة قضية / محور تحقيقي للجنة دائمية
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      تسجيل قضية جديدة وربطها باللجنة الدائمية المختارة ومتابعة إجراءاتها
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAddCaseToPermModal(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveCaseToPermCommittee} className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    اللجنة التحقيقية الدائمية المعنية <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="targetPermKey"
                    value={
                      permanentCommitteesList.some((p) => p.key === targetPermKeyForCase)
                        ? targetPermKeyForCase
                        : (permanentCommitteesList.some((p) => p.key === selectedPermanentKey)
                            ? selectedPermanentKey
                            : (permanentCommitteesList[0]?.key || ''))
                    }
                    onChange={(e) => setTargetPermKeyForCase(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {permanentCommitteesList.map((perm) => (
                      <option key={perm.key} value={perm.key}>
                        {perm.title} ({perm.cases.length} قضية مسجلة)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    موضوع القضية والمحور التحقيقي <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    name="caseSubject"
                    required
                    rows={3}
                    placeholder="تفاصيل موضوع القضية والمحور التحقيقي..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم الأمر / كتاب الإحالة
                    </label>
                    <input
                      type="text"
                      name="caseOrderNo"
                      placeholder="مثال: 120"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      تاريخ الإحالة / الأمر
                    </label>
                    <input
                      type="text"
                      name="caseOrderDate"
                      placeholder="مثال: 2026/02/15"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      الموقف الحالي
                    </label>
                    <select
                      name="caseStatus"
                      defaultValue="مستمر"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="مستمر">مستمر</option>
                      <option value="منجز">منجز</option>
                      <option value="متوقف">متوقف</option>
                      <option value="محال">محال</option>
                      <option value="ملغى">ملغى</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    إجراءاتنا (مذكرات واستفسارات المتابعة)
                  </label>
                  <textarea
                    name="followupInquiries"
                    rows={2}
                    placeholder="أي كتب أو مذكرات أو استفسارات تم توجيهها من قِبل المتابعة..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    إجابة رئيس اللجنة الدائمية والموقف الفعلي
                  </label>
                  <textarea
                    name="headResponse"
                    rows={2}
                    placeholder="آخر إجابة أو كتاب ورد من رئيس اللجنة..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    التوصيات والإجراءات القانونية
                  </label>
                  <textarea
                    name="legalRecs"
                    rows={2}
                    placeholder="التوصيات المتخذة أصولياً..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    ملاحظات المتابعة والتنسيق
                  </label>
                  <textarea
                    name="notes"
                    rows={2}
                    placeholder="أي ملاحظات إضافية للمتابعة اللوجستية..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddCaseToPermModal(false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-md shadow-emerald-600/30 flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>حفظ القضية وربطها باللجنة</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة تعديل بيانات ورئيس اللجنة التحقيقية الدائمية وتعميم التعديل */}
        {/* ========================================================================= */}
        {editingPermanentGroup && (
          <div className="fixed inset-0 z-[290] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-amber-500/40 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-2xl shadow-lg shadow-blue-600/20">
                    <Edit3 className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      تعديل بيانات ورئيس اللجنة التحقيقية الدائمية
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      تغيير اسم رئيس اللجنة، الأعضاء، أمر التشكيل، ومقر العمل مع تعميم التعديل على كافة القضايا
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPermanentGroup(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSavePermanentCommittee} className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    عنوان اللجنة التحقيقية الدائمية <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title"
                    required
                    defaultValue={editingPermanentGroup.title}
                    placeholder="مثال: دائمية ثانية (مقر الشركة)..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      اسم رئيس اللجنة <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="headName"
                      required
                      defaultValue={editingPermanentGroup.headName}
                      placeholder="اسم رئيس اللجنة..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      مقر العمل / الهيأة أو الفرع
                    </label>
                    <input
                      type="text"
                      name="entity"
                      defaultValue={editingPermanentGroup.entity}
                      placeholder="مثال: مقر الشركة / بغداد أو هيأة النقل..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    أسماء رئيس وأعضاء اللجنة والتفاصيل
                  </label>
                  <textarea
                    name="members"
                    rows={2}
                    defaultValue={editingPermanentGroup.members}
                    placeholder="مثال: انتصار جابر حبيب / الهيأة القانونية / ر. اللجنة..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم أمر التشكيل
                    </label>
                    <input
                      type="text"
                      name="orderNo"
                      defaultValue={editingPermanentGroup.orderNo}
                      placeholder="مثال: 2830"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      تاريخ أمر التشكيل
                    </label>
                    <input
                      type="text"
                      name="orderDate"
                      defaultValue={editingPermanentGroup.orderDate}
                      placeholder="مثال: 26/1/2026 أو 15/5/2027"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* خيار تعميم التعديل على كافة القضايا */}
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="syncAllCases"
                    name="syncAllCases"
                    defaultChecked={true}
                    className="mt-0.5 w-4 h-4 rounded accent-amber-500 cursor-pointer"
                  />
                  <label htmlFor="syncAllCases" className="text-xs text-slate-700 dark:text-slate-200 font-bold cursor-pointer">
                    تعميم وتحديث بيانات رئيس اللجنة وأمر التشكيل فوراً على كافة القضايا المسجلة تحت هذه اللجنة في قاعدة البيانات
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal mt-0.5">
                      عند التفعيل، سيتم تحديث اسم رئيس اللجنة، الهيأة، وأمر التشكيل لجميع القضايا لتبقى متطابقة رسمياً في الجداول والتقارير.
                    </span>
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPermanentGroup(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-black shadow-lg shadow-amber-600/30 flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>حفظ وتعميم التعديلات</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {canEditComms && trainStageEditModal && (() => {
          const c = trainStageEditModal.committee;
          const sid = trainStageEditModal.stageId;
          const inputCls = 'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white';
          const labelCls = 'block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1';
          return (
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 print:hidden">
              <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-800 dark:text-white">
                    تحديث المرحلة {sid}: {trainStageEditModal.stageTitle}
                  </h3>
                  <button type="button" onClick={() => setTrainStageEditModal(null)} className="p-2 text-slate-400 hover:text-rose-500">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form onSubmit={handleSaveTrainStage} className="p-4 space-y-3" dir="rtl">
                  {sid === 1 && (
                    <>
                      <div><label className={labelCls}>رقم الأمر الإداري</label><input name="stageOrderNo" defaultValue={c.orderNumber || c.adminOrderNumber || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>تاريخ الأمر</label><input name="stageOrderDate" defaultValue={c.orderDate || c.adminOrderDate || ''} className={inputCls} /></div>
                    </>
                  )}
                  {sid === 2 && (
                    <div><label className={labelCls}>إجراءات ومخاطبات الشعبة</label><textarea name="stageFollowup" rows={4} defaultValue={c.followupInquiries || ''} className={inputCls} /></div>
                  )}
                  {sid === 3 && (
                    <div><label className={labelCls}>إجابة رئيس اللجنة</label><textarea name="stageResponse" rows={4} defaultValue={c.headResponse || ''} className={inputCls} /></div>
                  )}
                  {sid === 4 && (
                    <div><label className={labelCls}>التوصيات المرفوعة إلى القانونية</label><textarea name="stageLegalRecs" rows={4} defaultValue={c.legalRecommendations || ''} className={inputCls} /></div>
                  )}
                  {sid === 5 && (
                    <>
                      <div><label className={labelCls}>رقم المصادقة</label><input name="stageApprovalNo" defaultValue={c.approvalNumber || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>تاريخ المصادقة</label><input name="stageApprovalDate" defaultValue={c.approvalDate || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>نص المصادقة</label><input name="stageDgApproval" defaultValue={c.dgApproval || ''} className={inputCls} /></div>
                    </>
                  )}
                  {sid === 6 && (
                    <>
                      <div>
                        <label className={labelCls}>حالة القضية</label>
                        <select name="stageStatus" defaultValue={c.status || 'منجز'} className={inputCls}>
                          <option value="مستمر">مستمر</option>
                          <option value="مصادق عليها">مصادق عليها</option>
                          <option value="منجز">منجز</option>
                        </select>
                      </div>
                      <div><label className={labelCls}>الأمر الإداري بالتوصيات</label><input name="stageOrderIssued" defaultValue={c.orderIssued || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>ملاحظات</label><textarea name="stageNotes" rows={2} defaultValue={c.notes || ''} className={inputCls} /></div>
                    </>
                  )}
                  <div><label className={labelCls}>ملاحظة إضافية للسجل (اختياري)</label><input name="stageActionNote" className={inputCls} /></div>
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                    <button type="button" onClick={() => setTrainStageEditModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300">إلغاء</button>
                    <button type="submit" disabled={savingStage} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
                      <Save className="w-4 h-4" />
                      <span>{savingStage ? 'جارٍ الحفظ...' : 'حفظ'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* نافذة تعديل / تغيير / إلغاء ربط الكتاب المرفق للجنة (بدون زيادة مساحة) */}
      {linkAttModal && (
        <div
          className="fixed inset-0 z-[360] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
          onClick={() => setLinkAttModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-[#0d1f17] border border-emerald-500/40 text-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-700/80 flex items-center justify-between bg-slate-900/90">
              <div className="min-w-0">
                <h4 className="text-sm font-black flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-400" />
                  <span>تعديل / ربط الكتاب المرفق</span>
                </h4>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{linkAttModal.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setLinkAttModal(null)}
                className="p-1.5 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 border-b border-slate-800">
              <div className="text-[11px] text-emerald-300/90 font-bold bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
                يتم الربط مباشرةً بالنسخة الأصلية في البريد الوارد أو الصادر أو الأرشيف دون نسخ الملف (0 بايت مساحة إضافية).
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={linkAttQuery}
                  onChange={(e) => setLinkAttQuery(e.target.value)}
                  placeholder="ابحث برقم الكتاب المفرد، الموضوع، الجهة، أو رئيس اللجنة..."
                  className="w-full h-10 pr-9 pl-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {linkAttLoading ? (
                <div className="py-10 text-center text-xs text-slate-400 font-bold">جاري البحث في البريد والأرشيف...</div>
              ) : linkAttResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 font-bold">
                  لا توجد كتب مطابقة. جرّب البحث برقم مختلف أو جزء من الموضوع.
                </div>
              ) : (
                linkAttResults.map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-xl bg-slate-900/70 hover:bg-emerald-950/40 border border-slate-800 hover:border-emerald-500/40 flex items-center justify-between gap-3 transition-all"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${r.type === 'outgoing' ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'}`}>
                          {r.label}
                        </span>
                        <span className="font-mono font-black text-cyan-300">{r.bookNo || 'بدون رقم'}</span>
                        {r.bookDate && <span className="text-[10px] text-slate-400" dir="ltr">{r.bookDate}</span>}
                      </div>
                      <div className="text-xs font-bold text-slate-200 truncate mt-1">{r.subject || r.fileName}</div>
                      {r.party && <div className="text-[10px] text-slate-400 truncate">{r.party}</div>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewOrderAttachment({
                          url: r.url,
                          downloadUrl: r.downloadUrl,
                          label: r.label,
                          bookNo: r.bookNo,
                          subject: r.subject,
                          bookDate: r.bookDate,
                          fileName: r.fileName,
                        })}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="معاينة قبل الربط"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={linkAttSaving}
                        onClick={() => saveCommitteeAttachmentOverride(r)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black"
                      >
                        ربط هذا الكتاب
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={linkAttSaving}
                  onClick={() => saveCommitteeAttachmentOverride({ none: true })}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold"
                >
                  إلغاء ربط المرفق
                </button>
                <button
                  type="button"
                  disabled={linkAttSaving}
                  onClick={() => saveCommitteeAttachmentOverride(null)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-bold"
                >
                  إعادة الربط التلقائي
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLinkAttModal(null)}
                className="px-4 py-1.5 rounded-xl border border-slate-600 text-slate-300 text-xs font-bold hover:bg-slate-800"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة معاينة مرفق الأمر الإداري المربوط تلقائياً من البريد الوارد/الصادر/الأرشيف */}
      {previewOrderAttachment && (
        <div
          className="fixed inset-0 z-[380] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
          onClick={() => setPreviewOrderAttachment(null)}
        >
          <div
            className="w-full max-w-5xl h-[90vh] rounded-2xl bg-[#0d1f17] border border-emerald-500/40 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 text-white">
              <div className="min-w-0">
                <div className="text-sm font-black truncate">
                  {previewOrderAttachment.label} — رقم ({previewOrderAttachment.bookNo})
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {previewOrderAttachment.subject || previewOrderAttachment.fileName || ''} {previewOrderAttachment.bookDate ? `• ${previewOrderAttachment.bookDate}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewOrderAttachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" /> فتح بنافذة جديدة
                </a>
                <a
                  href={previewOrderAttachment.downloadUrl}
                  download
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> تحميل PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewOrderAttachment(null)}
                  className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={previewOrderAttachment.url}
              className="flex-1 w-full bg-white"
              title={`مرفق ${previewOrderAttachment.bookNo}`}
            />
          </div>
        </div>
      )}
    </div>
  );
}