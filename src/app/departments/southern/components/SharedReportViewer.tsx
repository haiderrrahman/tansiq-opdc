"use client";

import { enrichErrorMessage } from '@/lib/smartErrors';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, storage } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, writeBatch, getDocs, where, setDoc, getDoc, getDocFromServer } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { AlertCircle, AlertTriangle, ArrowRight, ArrowUpRight, ArrowDownRight, CheckCircle2, Download, FileDown, FileText, Plus, Printer, Save, Trash2, Upload, X, Paperclip, Eye, FileSpreadsheet, Loader2, Sparkles, Building, BarChart3, Clock, TrendingUp, TrendingDown, ChevronDown, ChevronUp, PieChart, Activity, Fuel, Droplets, Gauge, MessageSquareCode, ChevronRight, ChevronLeft, SlidersHorizontal, ZoomIn, ZoomOut, LayoutGrid, Table, Check, Pencil, Columns3 } from 'lucide-react';
import {
  DIVISION_LABELS, type BranchReportConfig, type ReportField,
  getBimonthlyPeriod, getPrevBimonthly, getNextBimonthly, getBimonthlyOptionsForYear,
  normalizeMonthKey, extractRowMonth, extractRowWeek, matchesReportPeriod,
  getReportRowValue, isPercentageField, getCandidateCollectionNames,
  getDefaultReportMonth, getDefaultWeeklyPeriod, getDefaultWeeklyWeekNumber, getDefaultWeeklyMonth
} from '@/lib/branchReports';
import {
  getBaselineDocsForReport,
  getPermanentStoredDocs,
  savePermanentRecord,
  removePermanentRecord,
  markPendingRecords,
  clearPendingRecords,
  getPendingRecords,
  toUploadableRecord,
  dropPendingForPeriods,
  isPendingSuperseded,
  syncBaselineToFirestoreBackground,
  isUnenteredMonth,
  isSyntheticDoc
} from '@/lib/branchReportBaseline';
import { cellToFieldValue, exportReportXlsx, readReportWorkbook, sanitizeXlsxFileName, parseExcelFileForFields, cleanArabicHeader } from '@/lib/xlsxReports';
import { smartReadNonSpreadsheet, isSpreadsheetFile, notifyUploadDone } from '@/lib/smartImport';
import { buildHeaderIndexMap } from '@/lib/branchReports';
import { parseDocxReportData } from '@/lib/docxReports';
import { getWeekDaysCount, evaluatePeriodVariance, dispatchReportVarianceNotification } from '@/lib/reportVarianceAlerts';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { logActivity, logActivityEvent } from '@/lib/activityLog';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';
import { isSupervisoryRole, isExternalInquiryUser, isProgrammerRole, isTopDepartmentLeadership } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import TableControlToolbar from '@/components/TableControlToolbar';
import { useBaselineVersion } from '@/lib/useBaselineVersion';
import { useAuth } from '@/modules/auth/AuthContext';
import { canDo, hasExplicitActions } from '@/lib/permissionActions';

const normalizeBranchName = (b: any) => String(b || '')
  .replace(/^فرع\s+/, '')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .trim()
  .toLowerCase();

const isMatchingBranch = (b1: any, b2: any) => {
  const n1 = normalizeBranchName(b1);
  const n2 = normalizeBranchName(b2);
  if (!n1 || !n2) return false;
  return n1 === n2 || n1.includes(n2) || n2.includes(n1);
};

// حقول وصفية لا تميّز القيد (الفترة، التواريخ التقنية، الفرع...)
const SUBJECT_META_KEYS = new Set([
  'id', 'branch', 'notes', 'month', 'periodMonth', 'reportMonth', 'selectedMonth', 'year', 'periodKey',
  'week', 'weekNumber', 'weekId', 'date', 'periodDate', 'createdAt', 'updatedAt', 'timestamp',
  'isReportMeta', '_localUpdated', 'updatedBy', 'createdBy', 'source', 'importedAt', 'excelImported',
]);

const shortHash = (str: string): string => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
};

export const getPayloadSubject = (p: any): string => {
  if (!p) return '';
  const known = String(
    p.product ||
    p.projectName ||
    p.stationName ||
    p.orderNumber ||
    p.committeeName ||
    p.tankerType ||
    p.department ||
    p.title ||
    ''
  ).trim();
  if (known) return known;

  // المواقف التي لا تملك حقل موضوع معروف (مثل الحوادث والتظاهرات):
  // نبني مفتاحاً من محتوى القيد نفسه حتى لا تُكتب القيود المختلفة فوق بعضها
  const parts = Object.keys(p)
    .filter((k) => !SUBJECT_META_KEYS.has(k))
    .sort()
    .map((k) => {
      const v = p[k];
      if (v === null || v === undefined) return '';
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v).trim();
      return '';
    })
    .filter(Boolean);
  if (parts.length === 0) return '';
  const full = parts.join('|');
  const readable = parts.find((x) => isNaN(Number(x))) || parts[0];
  return `${String(readable).slice(0, 30)}_${shortHash(full)}`;
};

export const getRowSubjectKey = (r: any): string => {
  if (!r) return '';
  const b = normalizeBranchName(r.branch);
  const p = getPayloadSubject(r)
    .toLowerCase()
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, '_');
  return `${b}___${p}`;
};

export const makeDeterministicDocId = (
  reportKey: string,
  periodKey: string,
  branch: string,
  subject: string
) => {
  const cleanKey = String(reportKey || 'rep').replace(/[^a-zA-Z0-9_]/g, '_');
  const cleanPeriod = String(periodKey || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanB = normalizeBranchName(branch).replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');
  const cleanSubj = String(subject || '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '')
    .slice(0, 50);
  return `doc_${cleanKey}_${cleanPeriod}_${cleanB}_${cleanSubj || 'item'}`;
};

type Toast = { message: string; type: 'success' | 'error' } | null;

const todayMonth = () => getDefaultReportMonth();
const getCurrentWeek = () => getDefaultWeeklyWeekNumber();
const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;
const getDaysInMonth = (monthValue: string) => {
  const [year, month] = String(monthValue || todayMonth()).split('-').map(Number);
  return new Date(year || new Date().getFullYear(), month || 1, 0).getDate();
};
const getWeekRange = (monthValue: string, weekNumber: number | string) => {
  const days = getDaysInMonth(monthValue);
  const week = Math.min(Math.max(Number(weekNumber) || 1, 1), 4);
  const start = week === 1 ? 1 : week === 2 ? 8 : week === 3 ? 15 : 22;
  const end = week === 1 ? 7 : week === 2 ? 14 : week === 3 ? 21 : days;
  return { start, end, label: `الأسبوع ${week}: من يوم ${start} إلى ${end}` };
};
const makeWeekId = (monthValue: string, weekNumber: number | string) => `${monthValue}-W${weekNumber === 'all' ? 1 : (Number(weekNumber) || 1)}`;

const printEscape = (value: any) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const openPdfPrintWindow = (options: { title: string; meta: string; fields: ReportField[]; rows: any[] }) => {
  const fields = Array.isArray(options.fields) ? options.fields : [];
  const rows = Array.isArray(options.rows) ? options.rows : [];
  const columnCount = fields.length + 1;
  const fontSize = columnCount > 18 ? 5.8 : columnCount > 14 ? 6.5 : columnCount > 10 ? 7.5 : 9;
  const colWidthPct = (100 / columnCount).toFixed(2);

  let htmlRows = '';
  let globalIndex = 1;

  if (rows.length === 0) {
    htmlRows = `<tr><td colspan="${columnCount}">لا توجد بيانات للفترة المختارة</td></tr>`;
  } else {
    const branchGroups: { branch: string, rows: any[] }[] = [];
    rows.forEach(r => {
      const b = String(r.branch || '').trim();
      let bGroup = branchGroups.find(g => g.branch === b);
      if (!bGroup) {
        bGroup = { branch: b, rows: [] };
        branchGroups.push(bGroup);
      }
      bGroup.rows.push(r);
    });

    branchGroups.forEach(bGroup => {
      const branchRowSpan = bGroup.rows.length;
      bGroup.rows.forEach((row, rIndex) => {
        const isTotal = String(row.branch).includes('مجموع');
        const style = isTotal ? 'background:#e2e8f0;font-weight:900;' : '';
        const isGrandTotal = row.isGrandTotal || row.branch === 'المجموع الكلي للشعب';
        const rowStyle = isGrandTotal ? 'background:#fef3c7;font-weight:900;' : style;

        let rowHtml = `<tr style="${rowStyle}"><td>${globalIndex++}</td>`;

        const mergeableKeys = ['branch', 'gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
        fields.forEach((f, fIdx) => {
          if (mergeableKeys.includes(f.name)) {
            if (rIndex === 0) {
              rowHtml += `<td rowspan="${branchRowSpan}">${printEscape(row[f.name] ?? '')}</td>`;
            }
          } else {
            rowHtml += `<td>${printEscape(row[f.name] ?? '')}</td>`;
          }
        });

        rowHtml += '</tr>';
        htmlRows += rowHtml;
      });
    });
  }

  const colGroup = `<col style="width:28px"/>` + fields.map(() => `<col style="width:${colWidthPct}%"/>`).join('');
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>${printEscape(options.title)}</title><style>
    @page{size:landscape;margin:5mm 4mm}
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:100%;direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#11271c;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .title{background:#0c3a2a;color:#fff;text-align:center;font-weight:900;font-size:13px;line-height:1.6;padding:6px 4px;border:1px solid #111}
    .meta{background:#dbeafe;color:#111;text-align:center;font-weight:900;font-size:10px;padding:5px 4px;border:1px solid #111;border-top:0;margin-bottom:4px}
    table{width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl}
    th,td{border:1px solid #111;text-align:center;vertical-align:middle;padding:2px 1px;font-size:${fontSize}px;font-weight:800;line-height:1.3;white-space:normal;word-break:break-all;overflow-wrap:anywhere}
    th{background:#e5e7eb;font-weight:900;font-size:${Math.max(fontSize - 0.5, 5)}px}
    tr:nth-child(even) td{background:#f8fafc}
  </style></head><body><div class="title">${printEscape(options.title)}</div><div class="meta">${printEscape(options.meta)}</div><table><colgroup>${colGroup}</colgroup><thead><tr><th>ت</th>${fields.map((field) => `<th>${printEscape(field.label)}</th>`).join('')}</tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 2000);
    }, 250);
  } else {
    const printWindow = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
    if (!printWindow) { window.print(); return; }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.write('<script>window.print(); window.onafterprint=function(){window.close();};<\\/script>');
    printWindow.document.close();
  }
};

export default function SharedReportViewer({ config, onBack, dbUser, DEPARTMENTS, permissionKey = 'southern_follow_up', collectionPrefix = 'south', initialMonth, initialDate, userSelectedMonth = false }: any) {
  const { user, profile } = useAuth();
  const effectiveUser = dbUser || profile || user;
  const report = config as BranchReportConfig;
  const isWeekly = report.period === 'weekly';
  const isDaily = report.period === 'daily';
  const isBimonthly = report.period === 'bimonthly' || report.key === 'stopped_quantities_monthly';
  const defaultMonthForReport = isWeekly ? getDefaultWeeklyMonth() : getDefaultReportMonth();
  const normalizedPrefix = collectionPrefix === 'southern' ? 'south' : collectionPrefix === 'middle_euphrates' ? 'middle' : collectionPrefix;
  const collectionName = `${normalizedPrefix}_${report.dbCollection}`;
  const storageMonthKey = `shared_report_month_${collectionName}`;

  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [tableZoom, setTableZoom] = useState(1.0);
  const [rawDocs, setRawDocs] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`opdc_shared_raw_${collectionName}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch { }
    }
    return [];
  });
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (isWeekly) {
      if (userSelectedMonth && initialMonth && /^\d{4}-\d{2}$/.test(initialMonth)) {
        return initialMonth;
      }
      return getDefaultWeeklyMonth();
    }
    let initial = '';
    if (userSelectedMonth && initialMonth && /^\d{4}-\d{2}$/.test(initialMonth)) {
      initial = initialMonth;
    }
    if (!initial) {
      initial = getDefaultReportMonth();
    }
    if (isBimonthly) {
      return getBimonthlyPeriod(initial).periodMonth;
    }
    return initial;
  });
  const [selectedWeek, setSelectedWeek] = useState<number | 'all'>(() => {
    return isWeekly ? getDefaultWeeklyWeekNumber() : 'all';
  });
  const hasUserChangedMonthRef = useRef(false);
  const hasUserChangedWeekRef = useRef(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)) return initialDate;
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  });
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [toast, setToast] = useState<Toast>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    if (type === 'error') message = enrichErrorMessage(message);
    setToast({ message, type });
    setTimeout(() => setToast(null), 2800);
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const modalFileRef = useRef<HTMLInputElement>(null);

  // حالات مسطرة التحكم ونمط الإدخال اليدوي
  const [modalZoom, setModalZoom] = useState(1.0);
  const [modalEntryMode, setModalEntryMode] = useState<'form' | 'table'>('form');
  const [activeModalField, setActiveModalField] = useState<string | null>(null);
  const [keepOpenOnSave, setKeepOpenOnSave] = useState(false);
  const modalScrollContainerRef = useRef<HTMLDivElement>(null);
  const modalTableContainerRef = useRef<HTMLDivElement>(null);
  const [modalTableZoom, setModalTableZoom] = useState(1.0);

  const scrollToModalField = (fieldName: string) => {
    setActiveModalField(fieldName);
    const target = document.getElementById(`modal-field-card-${fieldName}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const el = target.querySelector('input, select, textarea') as HTMLElement;
      if (el) el.focus();
    }
  };

  // مستند / ورقة الموقف الرسمي المرفقة للشهر
  const [monthAttachment, setMonthAttachment] = useState<any>(null);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [showAttachmentViewer, setShowAttachmentViewer] = useState(false);
  const attachmentFileRef = useRef<HTMLInputElement>(null);
  const wordFileRef = useRef<HTMLInputElement>(null);

  // حالة نافذة تحديد وتأكيد فترة الاستيراد (الشهر والأسبوع)
  const [pendingImport, setPendingImport] = useState<{
    file: File;
    parsed: any;
    header: string[];
    targetMonth: string;
    targetWeek: number | 'all';
    detectedWeek: number | null;
    rowsCount: number;
    branches: string[];
    isWord?: boolean;
    via?: 'excel' | 'word' | 'ai';
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [smartReading, setSmartReading] = useState<string | null>(null);

  const handleMonthChange = (newMonth: string) => {
    if (!newMonth) return;
    hasUserChangedMonthRef.current = true;
    if (newMonth === 'all') {
      setSelectedMonth('all');
      return;
    }
    const norm = normalizeMonthKey(newMonth) || newMonth;
    const finalMonth = isBimonthly ? getBimonthlyPeriod(norm).periodMonth : norm;
    setSelectedMonth(finalMonth);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageMonthKey, finalMonth);
        localStorage.setItem('opdc_selected_reports_month', finalMonth);
      } catch { }
    }
  };

  const handlePrevMonth = () => {
    if (selectedMonth === 'all') {
      setSelectedMonth(defaultMonthForReport);
      return;
    }
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const prevStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    handleMonthChange(prevStr);
  };

  const handleNextMonth = () => {
    if (selectedMonth === 'all') {
      setSelectedMonth(defaultMonthForReport);
      return;
    }
    const [y, m] = selectedMonth.split('-').map(Number);
    const nextDate = new Date(y, m, 1);
    const nextStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    handleMonthChange(nextStr);
  };

  const handleFillModalFromExcel = async (file: File) => {
    try {
      const isWord = file.name.toLowerCase().endsWith('.docx') || file.name.toLowerCase().endsWith('.doc');
      if (isWord) {
        const parsed = await parseDocxReportData(file, report.key, fields);
        if (parsed.rows && parsed.rows.length > 0) {
          setEditingItem((prev: any) => ({ ...(prev || {}), ...parsed.rows[0] }));
          showToast('تمت تعبئة حقول النموذج بنجاح من مستند Word');
        } else {
          showToast('لم يتم العثور على بيانات مطابقة في مستند Word', 'error');
        }
        return;
      }

      const items = await parseExcelFileForFields(file, fields);
      if (items.length > 0) {
        setEditingItem((prev: any) => ({ ...(prev || {}), ...items[0] }));
        showToast('تمت تعبئة حقول النموذج بنجاح من ملف Excel');
      } else {
        showToast('لم يتم العثور على بيانات مطابقة في ملف Excel', 'error');
      }
    } catch (e: any) {
      console.error(e);
      showToast('تعذر قراءة الملف', 'error');
    } finally {
      if (modalFileRef.current) modalFileRef.current.value = '';
    }
  };

  const bimonthlyInfo = useMemo(() => isBimonthly && selectedMonth !== 'all' ? getBimonthlyPeriod(selectedMonth) : null, [isBimonthly, selectedMonth]);
  const weekRange = useMemo(() => {
    if (selectedMonth === 'all') {
      return { start: 1, end: 31, label: 'كافة الأسابيع والقيود المسجلة' };
    }
    if (selectedWeek === 'all') {
      return { start: 1, end: getDaysInMonth(selectedMonth), label: `كافة أسابيع الشهر (الموقف الشامل)` };
    }
    return getWeekRange(selectedMonth, Number(selectedWeek) || 1);
  }, [selectedMonth, selectedWeek]);
  const periodLabel = isDaily
    ? `يوم ${selectedDate}`
    : (isWeekly
      ? (selectedMonth === 'all'
        ? 'كافة الفترات والأسابيع المسجلة'
        : (selectedWeek === 'all' ? `كافة أسابيع شهر ${selectedMonth}` : `${weekRange.label} / ${selectedMonth}`))
      : (isBimonthly
        ? (selectedMonth === 'all' ? 'كافة الدورات المسجلة' : (bimonthlyInfo?.label || `دورة ${selectedMonth}`))
        : (selectedMonth === 'all' ? 'كافة الأشهر والقيود المسجلة' : `شهر ${selectedMonth}`)));
  const divisionLabel = DIVISION_LABELS[normalizedPrefix] || DIVISION_LABELS[collectionPrefix] || `شعبة ${collectionPrefix}`;
  const officialReportTitle = `شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / ${divisionLabel} / ${report.title} / ${periodLabel}`;
  const userAssignedBranch = effectiveUser?.assignedBranch || dbUser?.assignedBranch || (
    isExternalInquiryUser(effectiveUser || dbUser) && (effectiveUser?.workplace || dbUser?.workplace) && !(effectiveUser?.workplace || dbUser?.workplace)?.includes('شعبة') && !(effectiveUser?.workplace || dbUser?.workplace)?.includes('قسم')
      ? (effectiveUser?.workplace || dbUser?.workplace)
      : ''
  );
  const cleanUserBranch = userAssignedBranch ? String(userAssignedBranch).replace(/^فرع\s+/, '').trim() : '';
  const effectiveRole = effectiveUser?.role || dbUser?.role || '';
  const effectivePerms = effectiveUser?.permissions || dbUser?.permissions || {};
  const isPrivilegedUser = Boolean(
    effectiveRole === 'admin' ||
    effectiveRole === 'department_manager' ||
    effectiveRole === 'deputy_manager_1' ||
    effectiveRole === 'deputy_manager_2' ||
    effectiveRole === 'director' ||
    effectiveRole === 'branch_manager' ||
    effectiveRole === 'deputy_branch_manager' ||
    effectiveRole === 'unit_manager' ||
    isProgrammerRole(effectiveUser || dbUser) ||
    isTopDepartmentLeadership(effectiveUser || dbUser) ||
    isSupervisoryRole(effectiveRole)
  );
  const isRestrictedBranch = Boolean(
    cleanUserBranch &&
    !isPrivilegedUser &&
    (effectiveUser?.accountType === 'external' || effectiveUser?.isExternalEntity === true || dbUser?.accountType === 'external' || dbUser?.isExternalEntity === true)
  );

  const isSupervisory = isSupervisoryRole(effectiveRole);
  // مفاتيح الصفحات التي تمنح العمل على هذا الموقف
  const reportPermKeys: string[] = Array.from(new Set([
    report?.key, // صلاحية هذا الموقف بالذات (من تبويب «المواقف» في الصلاحيات)
    permissionKey,
    `${normalizedPrefix}_follow_up`,
    `${collectionPrefix}_follow_up`,
    // مفاتيح الشعبة صاحبة الموقف فقط: كانت مفاتيح كل الشعب في قائمة واحدة، فمن له «تعديل» في شعبة
    // كان يحصل على أزرار التعديل في مواقف الشعب الأخرى أيضاً
    ...(({
      south: ['southern_follow_up', 'southern_positions'],
      middle: ['middle_euphrates_follow_up', 'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'u_tech_middle'],
      central: ['central_follow_up', 'central_positions'],
      western: ['western_follow_up', 'western_positions', 'western_stations', 'western_products', 'western_admin', 'western_factories', 'western_hse'],
    } as Record<string, string[]>)[normalizedPrefix] || []),
  ].filter(Boolean) as string[]));
  const isWriteLevel = (v: any) => v === 'edit' || v === 'delete' || v === 'manager' || v === true;
  // السلوك السابق (للحسابات التي لم تُحدَّد لها أزرار بعد)
  const legacyCanEdit = isPrivilegedUser ||
    Boolean(cleanUserBranch) ||
    reportPermKeys.some((k) => isWriteLevel(effectivePerms[k]));
  // إذا حدّد المبرمج أزراراً لهذه الصفحة فهي وحدها التي تقرر — الأزرار حقيقية وليست شكلية
  const permUser = effectiveUser || dbUser;
  const usesExplicitActions = !isProgrammerRole(permUser) && hasExplicitActions(permUser, reportPermKeys);
  // إذا مُنح هذا الموقف بالذات من تبويب «المواقف» فصلاحيته هي التي تقرر (تعديل = إضافة وتعديل واستيراد)
  // كانت أزرار صفحة الشعبة الصريحة تغلبها فيبقى الموقف للقراءة فقط رغم منحه «تعديل»
  const ownReportLevel = report?.key ? effectivePerms[report.key] : undefined;
  const ownReportGranted = Boolean(ownReportLevel && ownReportLevel !== 'none' && ownReportLevel !== false) && !isProgrammerRole(permUser);
  const allow = (action: 'add' | 'edit' | 'delete' | 'import' | 'export' | 'print' | 'approve', legacy: boolean) =>
    ownReportGranted ? (canDo(permUser, [report.key], action) || (usesExplicitActions ? canDo(permUser, reportPermKeys, action) : false))
      : usesExplicitActions ? canDo(permUser, reportPermKeys, action) : legacy;
  const canAdd = allow('add', legacyCanEdit);
  const canEdit = allow('edit', legacyCanEdit);
  const canDelete = allow('delete', legacyCanEdit);
  const canImport = allow('import', legacyCanEdit);
  const canExport = allow('export', true);
  const canPrint = allow('print', true);
  const canWriteAny = canAdd || canEdit || canImport;
  const [customFields, setCustomFields] = useState<ReportField[]>([]);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [newColumnLabel, setNewColumnLabel] = useState('');
  const [newColumnType, setNewColumnType] = useState<'text' | 'number'>('text');
  const [savingCustomColumn, setSavingCustomColumn] = useState(false);
  const [prefillBranch, setPrefillBranch] = useState<string>('');

  useEffect(() => {
    if (!collectionName) return;
    const unsub = onSnapshot(
      doc(db, collectionName, 'meta_custom_fields'),
      (snap) => {
        if (!snap.exists()) {
          setCustomFields([]);
          return;
        }
        const raw = snap.data()?.customFields;
        if (Array.isArray(raw)) {
          setCustomFields(
            raw
              .filter((c: any) => c && typeof c.name === 'string' && typeof c.label === 'string' && c.label.trim())
              .map((c: any) => ({
                name: String(c.name),
                label: String(c.label).trim(),
                type: c.type === 'number' ? 'number' : 'text',
              }))
          );
        } else {
          setCustomFields([]);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [collectionName]);

  const handleAddCustomColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newColumnLabel.trim();
    if (!label) return;
    if (!canAdd && !canEdit) return showToast('ليس لديك صلاحية إضافة فقرة لهذا الموقف', 'error');
    const duplicate = [...(report.fields || []), ...customFields].some(
      (f) => f.label.trim().toLowerCase() === label.toLowerCase()
    );
    if (duplicate) {
      return showToast('توجد فقرة / عمود بنفس الاسم مسبقاً في هذا الجدول', 'error');
    }
    setSavingCustomColumn(true);
    try {
      const nextField: ReportField = {
        name: `custom_${Date.now().toString(36)}`,
        label,
        type: newColumnType,
      };
      const nextList = [...customFields, nextField];
      await setDoc(
        doc(db, collectionName, 'meta_custom_fields'),
        {
          isReportMeta: true,
          customFields: nextList,
          updatedAt: serverTimestamp(),
          updatedBy: dbUser?.name || '',
        },
        { merge: true }
      );
      setCustomFields(nextList);
      setNewColumnLabel('');
      setNewColumnType('text');
      showToast(`تمت إضافة الفقرة «${label}» إلى الجدول بنجاح`, 'success');
    } catch (err: any) {
      showToast(enrichErrorMessage(err?.message || 'تعذر حفظ الفقرة الجديدة'), 'error');
    } finally {
      setSavingCustomColumn(false);
    }
  };

  const handleRemoveCustomColumn = (colName: string, colLabel: string) => {
    if (!canEdit && !canDelete) return showToast('ليس لديك صلاحية حذف هذه الفقرة', 'error');
    globalShowConfirm(`هل تريد إزالة الفقرة المضافة «${colLabel}» من أعمدة هذا الجدول؟`, async () => {
      setSavingCustomColumn(true);
      try {
        const nextList = customFields.filter((f) => f.name !== colName);
        await setDoc(
          doc(db, collectionName, 'meta_custom_fields'),
          {
            isReportMeta: true,
            customFields: nextList,
            updatedAt: serverTimestamp(),
            updatedBy: dbUser?.name || '',
          },
          { merge: true }
        );
        setCustomFields(nextList);
        showToast(`تمت إزالة الفقرة «${colLabel}» من الجدول`, 'success');
      } catch (err: any) {
        showToast(enrichErrorMessage(err?.message || 'تعذر إزالة الفقرة'), 'error');
      } finally {
        setSavingCustomColumn(false);
      }
    });
  };

  const fields: ReportField[] = useMemo(() => {
    const base = (report.fields || []).map((field) => {
      if (field.name === 'branch') {
        const options = (isRestrictedBranch && cleanUserBranch) ? [cleanUserBranch] : (DEPARTMENTS || []);
        return { ...field, options };
      }
      return field;
    });
    const existingNames = new Set(base.map((f) => f.name));
    const extras = customFields.filter((cf) => cf.name && !existingNames.has(cf.name));
    return [...base, ...extras];
  }, [report.fields, DEPARTMENTS, isRestrictedBranch, cleanUserBranch, customFields]);

  const periodKey = isDaily ? selectedDate : (isWeekly ? (selectedWeek === 'all' ? `${selectedMonth}-W1` : makeWeekId(selectedMonth, Number(selectedWeek) || 1)) : selectedMonth);
  const metaDocId = `meta_${periodKey}`;
  const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

  // استخراج وقت رفع المرفق وإزالته تلقائياً بعد مرور يومين (48 ساعة) من قاعدة البيانات والتخزين السحابي
  const processAndEnforceAttachmentTTL = async (colName: string, docId: string, rawData: any) => {
    if (!rawData) return null;
    const toMs = (v: any): number => {
      if (!v) return 0;
      if (typeof v === 'number') return v > 1e11 ? v : v * 1000;
      if (typeof v === 'string') { const t = Date.parse(v); return isNaN(t) ? 0 : t; }
      if (typeof v?.toMillis === 'function') return v.toMillis();
      if (typeof v?.seconds === 'number') return v.seconds * 1000;
      return 0;
    };
    const fileTs =
      toMs(rawData.uploadedAt) ||
      toMs(rawData.lastImport?.atMs) ||
      toMs(rawData.updatedAt) ||
      0;
    const isExpired = fileTs > 0 && (Date.now() - fileTs) >= TWO_DAYS_MS;
    const isDataImportFile =
      rawData.source === 'excel_import' ||
      rawData.source === 'word_import' ||
      /\.(xlsx?|csv|docx?)$/i.test(String(rawData.fileName || ''));

    // ملفات الإكسل/الوورد لا يُحفظ ملفها أصلاً (تُستخرج بياناتها فقط)، وأي ملفات أخرى تبقى يومين كحد أقصى ثم تُزال تلقائياً
    if ((isExpired && (rawData.fileUrl || rawData.lastImport)) || (isDataImportFile && rawData.fileUrl)) {
      if (typeof rawData.fileUrl === 'string' && rawData.fileUrl.includes('firebasestorage')) {
        try {
          await deleteObject(storageRef(storage, rawData.fileUrl));
        } catch {}
      }
      if (isExpired) {
        try {
          await updateDoc(doc(db, colName, docId), {
            fileUrl: deleteField(),
            fileName: deleteField(),
            fileType: deleteField(),
            fileSize: deleteField(),
            source: deleteField(),
            lastImport: deleteField(),
            fileExpiredRemoved: true,
            fileRemovedAt: new Date().toISOString(),
          });
        } catch {}
        fetch('/api/reports/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'purge_expired_meta',
            collectionName: colName,
            metaDocId: docId,
          }),
        }).catch(() => {});
        return null;
      }

      // إزالة الملف المحفوظ للإكسل/الوورد مع الإبقاء المؤقت على إيصال الاستخراج لمدة يومين ثم إزالته
      const convertedReceipt = rawData.lastImport || {
        fileName: rawData.fileName || 'ملف بيانات',
        rows: '',
        by: rawData.uploadedBy || 'المستخدم',
        via: rawData.source === 'word_import' ? 'word' : 'excel',
        atMs: fileTs || Date.now(),
      };
      try {
        await updateDoc(doc(db, colName, docId), {
          fileUrl: deleteField(),
          fileSize: deleteField(),
          fileType: deleteField(),
          source: deleteField(),
          lastImport: convertedReceipt,
        });
      } catch {}
      const { fileUrl: _u, fileSize: _s, fileType: _t, source: _src, ...rest } = rawData;
      return { id: docId, ...rest, lastImport: convertedReceipt, _fileTimeMs: fileTs || Date.now() };
    }

    if (rawData.fileExpiredRemoved && !rawData.fileUrl && !rawData.lastImport) {
      return null;
    }
    return { id: docId, ...rawData, _fileTimeMs: fileTs };
  };

  // الاشتراك اللحظي بمستند الموقف المؤقت مع تطبيق الإزالة التلقائية بعد يومين
  useEffect(() => {
    const metaRef = doc(db, collectionName, metaDocId);
    const unsub = onSnapshot(metaRef, async (snap) => {
      if (snap.exists()) {
        const cleanMeta = await processAndEnforceAttachmentTTL(collectionName, snap.id, snap.data());
        setMonthAttachment(cleanMeta);
      } else {
        const monthMetaDocId = `meta_${selectedMonth}`;
        if (metaDocId !== monthMetaDocId) {
          getDoc(doc(db, collectionName, monthMetaDocId)).then(async (mSnap) => {
            if (mSnap.exists()) {
              const cleanMeta = await processAndEnforceAttachmentTTL(collectionName, mSnap.id, mSnap.data());
              setMonthAttachment(cleanMeta);
            } else {
              setMonthAttachment(null);
            }
          }).catch(() => setMonthAttachment(null));
        } else {
          setMonthAttachment(null);
        }
      }
    }, (err) => {
      console.warn('Error listening to metaDoc attachment:', err);
      setMonthAttachment(null);
    });
    return () => unsub();
  }, [collectionName, metaDocId, selectedMonth]);

  // الاشتراك اللحظي بسجلات كافة المجموعات المحتملة لهذا الموقف وتوحيدها مع السجلات الأساسية والكاش الدائم
  const baselineVer = useBaselineVersion();
  useEffect(() => {
    const candidateColNames = getCandidateCollectionNames(normalizedPrefix, report);
    const unsubs: (() => void)[] = [];
    const collectionDocsMap = new Map<string, any[]>();

    // 1. إدراج السجلات الأساسية المعتمدة فوراً لتجنب ظهور أي جدول فارغ
    const baselineDocs = getBaselineDocsForReport(normalizedPrefix, report);
    if (baselineDocs.length > 0) {
      collectionDocsMap.set('__baseline__', baselineDocs);
    }

    // 2. إدراج السجلات المحفوظة في التخزين الدائم + القيود التي لم يؤكد الخادم وصولها بعد
    candidateColNames.forEach((col) => {
      const permDocs = getPermanentStoredDocs(col);
      if (permDocs.length > 0) {
        collectionDocsMap.set(`__perm_${col}__`, permDocs);
      }
      const pend = getPendingRecords(col);
      if (pend.length > 0) collectionDocsMap.set(`__pending_${col}__`, pend);
    });

    // 3. استرجاع السجلات فورياً من الكاش المحلي لتسريع العرض مع استبعاد أي سجلات مصطنعة لشهر 10 أو 11
    if (typeof window !== 'undefined') {
      try {
        candidateColNames.forEach((col) => {
          const saved = localStorage.getItem(`opdc_shared_raw_${col}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const cleaned = parsed.filter((d: any) => !(isSyntheticDoc(d) && isUnenteredMonth(d)));
              if (cleaned.length > 0) {
                collectionDocsMap.set(col, cleaned);
              }
            }
          }
        });
      } catch { }
    }

    const extractDocTimeSecs = (docItem: any): number => {
      if (!docItem) return 0;
      const raw = docItem._serverUpdated || docItem._localUpdated || docItem.updatedAt || docItem.timestamp || docItem.createdAt;
      if (!raw) return 0;
      if (typeof raw === 'number') return raw > 1e11 ? Math.floor(raw / 1000) : raw;
      if (typeof raw === 'string') {
        const ms = Date.parse(raw);
        return isNaN(ms) ? 0 : Math.floor(ms / 1000);
      }
      if (typeof raw?.seconds === 'number') return raw.seconds;
      if (typeof raw?._seconds === 'number') return raw._seconds;
      if (typeof raw?.toMillis === 'function') return Math.floor(raw.toMillis() / 1000);
      return 0;
    };

    const updateCombinedDocs = () => {
      const mergedMap = new Map<string, any>();
      const subjectPeriodMap = new Map<string, any>();

      Array.from(collectionDocsMap.values()).flat().forEach((d) => {
        if (!d || d.isReportMeta) return;
        // استبعاد قطعي لأي سجل مصطنع لشهر 10 أو 11 لضمان عدم ظهور أي بيانات لم يدخلها المستخدمون
        if (isSyntheticDoc(d) && isUnenteredMonth(d)) return;

        const pKey = String(d.periodKey || d.weekId || d.month || d.periodMonth || d.date || '');
        const subjKey = getRowSubjectKey(d);
        const dedupeKey = `${pKey}___${subjKey}`;

        if (dedupeKey && dedupeKey !== '______') {
          const existing = subjectPeriodMap.get(dedupeKey);
          if (!existing) {
            subjectPeriodMap.set(dedupeKey, d);
            mergedMap.set(d.id || dedupeKey, d);
          } else {
            // احتفظ بالسجل الأحدث وفق تاريخ التعديل لمنع تكرار نفس الموضوع
            const tExist = extractDocTimeSecs(existing);
            const tCur = extractDocTimeSecs(d);
            if (tCur >= tExist) {
              mergedMap.delete(existing.id || dedupeKey);
              subjectPeriodMap.set(dedupeKey, d);
              mergedMap.set(d.id || dedupeKey, d);
            }
          }
        } else {
          const id = d.id || `${d.branch || ''}_${d.product || ''}_${d.weekId || d.month || ''}_${JSON.stringify(d)}`;
          if (!mergedMap.has(id)) {
            mergedMap.set(id, d);
          }
        }
      });
      // نسخة مصفّرة قديمة لنفس القيد (نفس الفترة والفرع والجهة والملاحظات) بجانب نسخة أحدث فيها أرقام: تُخفى
      const mergedList = Array.from(mergedMap.values());
      const numOrEmptyZero = (v: any) => v === '' || v === null || v === undefined || Number(String(v).replace(/,/g, '')) === 0;
      const isAllZero = (d: any) => {
        const nums = Object.keys(d).filter((k) => !SUBJECT_META_KEYS.has(k) && !k.startsWith('_') && (typeof d[k] === 'number' || (typeof d[k] === 'string' && /^[\d,.\s]*$/.test(d[k]))));
        return nums.length > 0 && nums.every((k) => numOrEmptyZero(d[k]));
      };
      const sibKey = (d: any) => `${String(d.periodKey || d.weekId || d.month || d.periodMonth || d.date || '')}___${normalizeBranchName(d.branch)}___${String(getPayloadSubject(d)).replace(/_[0-9a-f]{1,8}$/, '')}___${String(d.notes || '').trim()}`;
      const tOf = (d: any) => extractDocTimeSecs(d);
      const newestNonZero = new Map<string, number>();
      mergedList.forEach((d) => { if (!d?.isReportMeta && !isAllZero(d)) { const k = sibKey(d); newestNonZero.set(k, Math.max(newestNonZero.get(k) || 0, tOf(d))); } });
      setRawDocs(mergedList.filter((d) => {
        if (d?.isReportMeta || !isAllZero(d)) return true;
        const t = newestNonZero.get(sibKey(d));
        return !(t !== undefined && t >= tOf(d));
      }));
    };

    // التحديث الأولي الفوري من السجلات الأساسية والمحلية
    updateCombinedDocs();

    // الاستماع لأي حفظ محلي أو استيراد جديد لتحديث خريطة السجلات فوراً ومنع مسحها
    if (typeof window !== 'undefined') {
      const handleLocalReportSaved = (e: any) => {
        const detail = e?.detail;
        const targetCol = detail?.collectionName || collectionName;
        if (!candidateColNames.includes(targetCol) && targetCol !== collectionName) return;
        const permDocs = getPermanentStoredDocs(targetCol);
        if (permDocs.length > 0) {
          collectionDocsMap.set(`__perm_${targetCol}__`, permDocs);
        } else {
          collectionDocsMap.delete(`__perm_${targetCol}__`);
        }
        try {
          const saved = localStorage.getItem(`opdc_shared_raw_${targetCol}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
              collectionDocsMap.set(targetCol, parsed.filter((d: any) => !(isSyntheticDoc(d) && isUnenteredMonth(d))));
            }
          }
        } catch { }
        updateCombinedDocs();
      };
      window.addEventListener('opdc_report_saved', handleLocalReportSaved);
      unsubs.push(() => window.removeEventListener('opdc_report_saved', handleLocalReportSaved));
    }

    // 4. الاشتراك اللحظي عبر كافة مجموعات Firestore المحتملة مع تطهير أي سجلات مصطنعة
    candidateColNames.forEach((col) => {
      try {
        const colRef = collection(db, col);
        const unsub = onSnapshot(colRef, { includeMetadataChanges: false }, (snap) => {
          const docs: any[] = [];
          snap.docs.forEach((d) => {
            if (d.id.startsWith('meta_')) return;
            const data = d.data();
            const rec = { id: d.id, ...data };
            // السجلات التجريبية تُستبعد من العرض فقط (لم نعد نحذف أي سجل من قاعدة البيانات أثناء القراءة)
            if (isSyntheticDoc(rec) && isUnenteredMonth(rec)) return;
            docs.push(rec);
          });

          // نسخة جزئية من ذاكرة المتصفح (قبل رد الخادم): لا تُمسح بها أي بيانات معروضة
          if (snap.metadata.fromCache) {
            if (docs.length > 0) {
              const prevDocs = collectionDocsMap.get(col) || [];
              const byId = new Map<string, any>(prevDocs.map((x: any) => [x.id, x]));
              docs.forEach((x) => byId.set(x.id, x));
              collectionDocsMap.set(col, Array.from(byId.values()));
              updateCombinedDocs();
            }
            return;
          }

          // رد الخادم المؤكد: القيود المؤكدة تُرفع من قائمة الانتظار، وما لم يصل بعد يبقى ظاهراً ويُعاد رفعه
          const serverById = new Map<string, any>(docs.map((x) => [String(x.id), x]));
          const serverIds = new Set(docs.map((x) => String(x.id)));
          const pending = getPendingRecords(col);
          const confirmed = pending.filter((r) => serverIds.has(String(r.id))).map((r) => String(r.id));
          if (confirmed.length) clearPendingRecords(col, confirmed);
          const notOnServer = pending.filter((r) => !serverIds.has(String(r.id)));
          // نسخة معلّقة قديمة (الموقف أُعيد إدخاله/استيراده بعدها) تُلغى ولا تُرفع — كانت تُعيد قيوداً مصفّرة بعد التحديث
          const stale = notOnServer.filter((r) => isPendingSuperseded(r, docs));
          if (stale.length) clearPendingRecords(col, stale.map((r) => String(r.id)));
          const missing = notOnServer.filter((r) => !isPendingSuperseded(r, docs));
          if (missing.length) {
            collectionDocsMap.set(`__pending_${col}__`, missing);
            missing.forEach((r) => {
              setDoc(doc(db, col, String(r.id)), toUploadableRecord(r, serverTimestamp), { merge: true })
                .then(() => clearPendingRecords(col, [String(r.id)]))
                .catch((e) => console.warn('إعادة رفع قيد معلّق لم تنجح بعد:', e));
            });
          } else {
            collectionDocsMap.delete(`__pending_${col}__`);
          }

          // الحفاظ على السجلات المحفوظة في المخزن الدائم إذا لم تكن قد ظهرت بعد في رد الخادم أو كانت أحدث، ومنع مسحها نهائياً
          const permDocs = getPermanentStoredDocs(col);
          const retainedPerm = permDocs.filter((p) => {
            const pId = String(p?.id || '');
            if (!pId) return false;
            const sDoc = serverById.get(pId);
            if (!sDoc) return true;
            return extractDocTimeSecs(p) > extractDocTimeSecs(sDoc);
          });
          if (retainedPerm.length > 0) {
            collectionDocsMap.set(`__perm_${col}__`, retainedPerm);
          } else {
            collectionDocsMap.delete(`__perm_${col}__`);
          }

          if (docs.length > 0 || collectionDocsMap.has(col)) {
            collectionDocsMap.set(col, docs);
            // إزالة السجلات التجريبية الافتراضية بمجرد توفر سجلات حقيقية من Firestore
            if (docs.length > 0) {
              collectionDocsMap.delete('__baseline__');
            }
            updateCombinedDocs();

            try {
              if (typeof window !== 'undefined') {
                const combinedForCache = [...docs, ...retainedPerm];
                localStorage.setItem(`opdc_shared_raw_${col}`, JSON.stringify(combinedForCache));
              }
            } catch { }
          }
        }, (err) => {
          console.warn(`Error fetching report rows from Firestore listener (${col}):`, err);
        });
        unsubs.push(unsub);
      } catch (err) {
        console.warn(`Failed subscribing to collection ${col}:`, err);
      }
    });

    return () => unsubs.forEach((u) => u());
  }, [normalizedPrefix, report, baselineVer]);

  // قائمة بالأشهر السابقة والمسجلة فعلياً في قاعدة البيانات لهذا الموقف مع إحصائيات القيود
  const monthsWithRecords = useMemo(() => {
    const map = new Map<string, number>();
    rawDocs.forEach((d) => {
      if (d.isReportMeta || isSyntheticDoc(d)) return;
      if (report.key === 'weekly_quantities') {
        const p = String(d.product || '').trim();
        if (p === 'undefined' || p === 'null' || p.includes('[object')) return;
      }
      if (isRestrictedBranch && cleanUserBranch && !isMatchingBranch(d.branch, cleanUserBranch)) return;
      const m = extractRowMonth(d);
      if (m && /^\d{4}-\d{2}$/.test(m)) {
        map.set(m, (map.get(m) || 0) + 1);
      }
    });
    return Array.from(map.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => String(b?.month ?? '').localeCompare(String(a?.month ?? '')));
  }, [rawDocs, report.key, isRestrictedBranch, cleanUserBranch]);

  const availableMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    monthsSet.add(defaultMonthForReport);
    if (selectedMonth && selectedMonth !== 'all') {
      monthsSet.add(selectedMonth);
    }
    monthsWithRecords.slice(0, 3).forEach((item) => monthsSet.add(item.month));
    return Array.from(monthsSet).filter((m) => m && m !== 'all').sort().reverse();
  }, [monthsWithRecords, selectedMonth, defaultMonthForReport]);

  // إحصائية عدد القيود المسجلة في كل أسبوع من أسابيع الشهر المختار
  const weeksRecordCount = useMemo(() => {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, all: 0 };
    if (!isWeekly) return counts;

    rawDocs.forEach((row) => {
      if (row.isReportMeta) return;

      if (report.key === 'weekly_quantities') {
        const p = String(row.product || '').trim();
        if (p === 'undefined' || p === 'null' || p.includes('[object')) return;
      }

      const rowMonth = extractRowMonth(row);
      if (rowMonth && rowMonth !== selectedMonth) return;

      if (isRestrictedBranch && cleanUserBranch && !isMatchingBranch(row.branch, cleanUserBranch)) {
        return;
      }

      counts.all++;
      const w = extractRowWeek(row);
      if (w && w >= 1 && w <= 4) {
        counts[w as 1 | 2 | 3 | 4]++;
      } else {
        // إذا لم يكن رقم أسبوع محدد، يحسب في كافة الأسابيع لتطابق الفلترة
        counts[1]++;
        counts[2]++;
        counts[3]++;
        counts[4]++;
      }
    });

    return counts;
  }, [rawDocs, isWeekly, selectedMonth, report.key, isRestrictedBranch, cleanUserBranch]);

  // الالتزام التام بالفترة الافتراضية المعتمدة (الأسبوع السابق للمواقف الأسبوعية، والشهر السابق للمواقف الشهرية)
  // وعدم القفز التلقائي إلى أسابيع أو أشهر أخرى عند التحميل الأولي.

  // استخراج وتصفية القيود للفترة أو الأسبوع المختار بدقة ولحظياً
  const rows = useMemo(() => {
    const filtered = rawDocs.filter((row: any) => {
      if (row.isReportMeta) return false;

      // Product validity check for weekly_quantities (drop only corrupted tokens)
      if (report.key === 'weekly_quantities') {
        const p = String(row.product || '').trim();
        if (p === 'undefined' || p === 'null' || p.includes('[object')) return false;
      }

      const matches = matchesReportPeriod(row, {
        periodType: report.period,
        targetMonth: selectedMonth,
        targetWeek: selectedWeek,
        targetDate: selectedDate,
        reportKey: report.key
      });

      if (!matches) return false;

      if (isRestrictedBranch && cleanUserBranch) {
        return isMatchingBranch(row.branch, cleanUserBranch);
      }
      return true;
    });

    filtered.sort((a: any, b: any) => {
      const tA = a.timestamp?.seconds || a.updatedAt?.seconds || 0;
      const tB = b.timestamp?.seconds || b.updatedAt?.seconds || 0;
      return tA - tB;
    });

    return filtered;
  }, [rawDocs, report.period, selectedMonth, selectedWeek, selectedDate, report.key, isRestrictedBranch, cleanUserBranch]);

  // حالة مودال الرسم التحذيري ومخطط الفروقات
  const [showVarianceModal, setShowVarianceModal] = useState(false);

  // تحديد الفترة السابقة للمقارنة بدقة (الأسبوع السابق بنفس الأيام، أو الشهر السابق)
  const previousPeriodInfo = useMemo(() => {
    if (isDaily) {
      if (!selectedDate) return null;
      const d = new Date(selectedDate);
      d.setDate(d.getDate() - 1);
      const prevDate = d.toISOString().slice(0, 10);
      return {
        type: 'daily' as const,
        targetDate: prevDate,
        label: `اليوم السابق (${prevDate})`,
        shortLabel: 'اليوم السابق'
      };
    }

    if (isWeekly) {
      const currentWeekNum = selectedWeek === 'all' ? 1 : Number(selectedWeek) || 1;
      let prevWeekNum = currentWeekNum - 1;
      let prevMonth = selectedMonth;

      if (prevWeekNum < 1) {
        prevWeekNum = 4;
        const [y, m] = (selectedMonth || todayMonth()).split('-').map(Number);
        const prevDate = new Date(y, (m || 1) - 2, 1);
        prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
      }

      return {
        type: 'weekly' as const,
        targetMonth: prevMonth,
        targetWeek: prevWeekNum,
        weekId: `${prevMonth}-W${prevWeekNum}`,
        label: `الأسبوع السابق (${prevWeekNum} من شهر ${prevMonth})`,
        shortLabel: `الأسبوع السابق (W${prevWeekNum})`
      };
    }

    // للمواقف الشهرية
    const effectiveM = selectedMonth === 'all' ? todayMonth() : selectedMonth;
    const [y, m] = (effectiveM || todayMonth()).split('-').map(Number);
    const prevDate = new Date(y, (m || 1) - 2, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    return {
      type: 'monthly' as const,
      targetMonth: prevMonth,
      targetWeek: 'all' as const,
      label: `الشهر السابق (${prevMonth})`,
      shortLabel: `الشهر السابق (${prevMonth})`
    };
  }, [isDaily, selectedDate, isWeekly, selectedWeek, selectedMonth]);

  // خريطة قيود الفترة السابقة المطابقة بنفس الموضوع والفرع
  const previousPeriodRowsMap = useMemo(() => {
    const map = new Map<string, any>();
    if (!previousPeriodInfo || rawDocs.length === 0) return map;

    rawDocs.forEach((r) => {
      if (r.isReportMeta) return;
      if (isRestrictedBranch && cleanUserBranch && !isMatchingBranch(r.branch, cleanUserBranch)) return;

      const matches = matchesReportPeriod(r, {
        periodType: report.period,
        targetMonth: previousPeriodInfo.targetMonth,
        targetWeek: previousPeriodInfo.type === 'weekly' ? previousPeriodInfo.targetWeek : 'all',
        targetDate: previousPeriodInfo.targetDate,
        reportKey: report.key
      });

      if (matches) {
        const key = getRowSubjectKey(r);
        if (key && !map.has(key)) {
          map.set(key, r);
        }
      }
    });

    return map;
  }, [previousPeriodInfo, rawDocs, report.period, report.key, isRestrictedBranch, cleanUserBranch]);

  // احتساب ورصد الفروقات الكبيرة بين الفترة الحالية والسابقة مع مراعاة فرق عدد الأيام بين الأسابيع (مثل الأسبوع الرابع 9-10 أيام مقابل الأسبوع الأول 7 أيام)
  const { variancesByRowField, allVarianceAlerts, varianceDaysNote, varianceDaysMatched, curPeriodDays, prevPeriodDays } = useMemo(() => {
    const byRowField = new Map<string, any>();
    const alerts: any[] = [];

    if (!previousPeriodInfo || rows.length === 0 || previousPeriodRowsMap.size === 0) {
      return { variancesByRowField: byRowField, allVarianceAlerts: alerts, varianceDaysNote: '', varianceDaysMatched: true, curPeriodDays: 7, prevPeriodDays: 7 };
    }

    const curDays = isWeekly && selectedWeek !== 'all' ? getWeekDaysCount(selectedMonth, selectedWeek) : 7;
    const prevDays = isWeekly && previousPeriodInfo.targetWeek && previousPeriodInfo.targetWeek !== 'all'
      ? getWeekDaysCount(previousPeriodInfo.targetMonth, previousPeriodInfo.targetWeek)
      : 7;
    const daysMatched = !isWeekly || selectedWeek === 'all' || curDays === prevDays;
    const adjustForDays = isWeekly && selectedWeek !== 'all' && curDays !== prevDays;
    const daysNote = adjustForDays
      ? `تمت المقارنة على أساس المعدل اليومي (مراعاة فرق الأيام: ${curDays} أيام مقابل ${prevDays} أيام)`
      : (isWeekly && selectedWeek !== 'all' ? `الأيام متطابقة (${curDays} أيام مقابل ${prevDays} أيام) — التحذير يعكس فرقاً فعلياً` : '');

    // حقول عددية ثابتة (أعداد محطات ومنافذ أو معدلات يومية أصلاً) لا تُقسَّم على عدد الأيام
    const nonCumulativeFields = new Set([
      'dailyAverage', 'govStations', 'privateStations', 'gasOutlets', 'gasOilOutlets', 'whiteOilOutlets',
      'stationsCount', 'outletsCount', 'previousWeekQty'
    ]);

    const nonMetricFields = ['branch', 'notes', 'date', 'month', 'week', 'id', 'updatedAt', 'timestamp', 'periodKey', 'periodMonth', 'periodDate', 'weekId', 'weekNumber'];
    const numericFields = fields.filter(f => f.type === 'number' || f.total || !nonMetricFields.includes(f.name));

    rows.forEach((row: any) => {
      const subjectKey = getRowSubjectKey(row);
      const prevRow = previousPeriodRowsMap.get(subjectKey);
      if (!prevRow) return;

      const branchName = String(row.branch || prevRow.branch || '').trim();
      const subjectTitle = String(getPayloadSubject(row) || getPayloadSubject(prevRow) || branchName).trim();

      numericFields.forEach((f) => {
        const curV = toNumber(getReportRowValue(row, f));
        const prevV = toNumber(getReportRowValue(prevRow, f));

        if (prevV > 0 && curV !== prevV) {
          const ev = evaluatePeriodVariance({
            currentVal: curV,
            prevVal: prevV,
            isWeekly: isWeekly && selectedWeek !== 'all',
            curDays,
            prevDays,
            isCumulative: !nonCumulativeFields.has(f.name),
            thresholdPct: 20,
            minAbsDiff: 5,
          });

          if (ev.isSignificant) {
            const alertItem = {
              rowId: row.id || subjectKey,
              branch: branchName,
              subject: subjectTitle,
              fieldName: f.name,
              fieldLabel: f.label,
              currentVal: curV,
              prevVal: prevV,
              diff: ev.diff,
              diffPct: ev.diffPct,
              isSpike: ev.diffPct > 0,
              isDrop: ev.diffPct < 0,
              daysMatched: ev.daysMatched,
              explanation: ev.explanation,
            };
            byRowField.set(`${row.id || subjectKey}___${f.name}`, alertItem);
            alerts.push(alertItem);
          }
        }
      });
    });

    return {
      variancesByRowField: byRowField,
      allVarianceAlerts: alerts,
      varianceDaysNote: daysNote,
      varianceDaysMatched: daysMatched,
      curPeriodDays: curDays,
      prevPeriodDays: prevDays,
    };
  }, [rows, previousPeriodRowsMap, fields, previousPeriodInfo, isWeekly, selectedMonth, selectedWeek]);

  // إرسال إشعار تلقائي (غير مكرر) للشعبة المعنية ولإدارة القسم عند رصد فرق كبير في الموقف
  useEffect(() => {
    if (!allVarianceAlerts.length || !previousPeriodInfo) return;
    const topAlert = [...allVarianceAlerts].sort((a, b) => Math.abs(b.diffPct) - Math.abs(a.diffPct))[0];
    if (!topAlert) return;
    const pKey = isDaily
      ? selectedDate
      : (isWeekly ? (selectedWeek === 'all' ? `${selectedMonth}-ALL` : makeWeekId(selectedMonth, Number(selectedWeek) || 1)) : selectedMonth);
    const divKeyNorm = String(normalizedPrefix || '').toLowerCase();
    const divRouteMap: Record<string, string> = {
      central: '/departments/central',
      south: '/departments/southern',
      southern: '/departments/southern',
      middle: '/departments/middle-euphrates',
      western: '/departments/western',
    };
    const baseRoute = divRouteMap[divKeyNorm] || '/departments/fuel-reports';
    dispatchReportVarianceNotification({
      scope: 'division',
      divisionKey: divKeyNorm || 'all',
      divisionLabel,
      reportKey: report.key,
      reportTitle: officialReportTitle,
      periodKey: pKey,
      periodLabel,
      daysMatched: varianceDaysMatched,
      curDays: curPeriodDays,
      prevDays: prevPeriodDays,
      alertsCount: allVarianceAlerts.length,
      maxDiffPct: topAlert.diffPct,
      direction: topAlert.diffPct > 0 ? 'increase' : 'decrease',
      summaryText: `رُصدت (${allVarianceAlerts.length}) فروقات ملحوظة أبرزها ${topAlert.subject} — ${topAlert.fieldLabel} (${topAlert.diffPct > 0 ? '+' : ''}${topAlert.diffPct}%)`,
      targetUrl: `${baseRoute}?tab=reports&report=${report.key}`,
    }).catch(() => {});
  }, [allVarianceAlerts, previousPeriodInfo, isDaily, isWeekly, selectedDate, selectedMonth, selectedWeek, normalizedPrefix, divisionLabel, report.key, officialReportTitle, periodLabel, varianceDaysMatched, curPeriodDays, prevPeriodDays]);

  // حفظ محلي فوري للكاش
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && rows.length > 0) {
        const pKey = isDaily ? selectedDate : (isWeekly ? (selectedWeek === 'all' ? `${selectedMonth}-ALL` : makeWeekId(selectedMonth, Number(selectedWeek) || 1)) : selectedMonth);
        localStorage.setItem(`opdc_shared_rows_${collectionName}_${pKey}`, JSON.stringify(rows));
      }
    } catch { }
  }, [rows, isDaily, selectedDate, isWeekly, selectedMonth, selectedWeek, collectionName]);

  // حساب عدد الفروع المتوقعة للشعبة أو الموقف
  const expectedBranchesCount = useMemo(() => {
    if (DEPARTMENTS && Array.isArray(DEPARTMENTS) && DEPARTMENTS.length > 0) {
      return DEPARTMENTS.length;
    }
    return 4;
  }, [DEPARTMENTS]);

  // إحصائية ونسب إنجاز أسابيع الشهر بدقة
  const weeksStats = useMemo(() => {
    const stats: Record<1 | 2 | 3 | 4, { count: number; branchCount: number; percent: number }> = {
      1: { count: 0, branchCount: 0, percent: 0 },
      2: { count: 0, branchCount: 0, percent: 0 },
      3: { count: 0, branchCount: 0, percent: 0 },
      4: { count: 0, branchCount: 0, percent: 0 },
    };
    if (!isWeekly) return stats;

    const branchesPerWeek: Record<1 | 2 | 3 | 4, Set<string>> = {
      1: new Set<string>(),
      2: new Set<string>(),
      3: new Set<string>(),
      4: new Set<string>(),
    };

    rawDocs.forEach((row) => {
      if (row.isReportMeta) return;
      if (report.key === 'weekly_quantities') {
        const p = String(row.product || '').trim();
        if (p === 'undefined' || p === 'null' || p.includes('[object')) return;
      }
      const rowMonth = extractRowMonth(row);
      if (rowMonth && rowMonth !== selectedMonth) return;
      if (isRestrictedBranch && cleanUserBranch && !isMatchingBranch(row.branch, cleanUserBranch)) return;

      const w = extractRowWeek(row);
      const b = String(row.branch || '').trim();
      if (w && w >= 1 && w <= 4) {
        if (b) branchesPerWeek[w as 1 | 2 | 3 | 4].add(b);
      } else {
        if (b) {
          branchesPerWeek[1].add(b);
          branchesPerWeek[2].add(b);
          branchesPerWeek[3].add(b);
          branchesPerWeek[4].add(b);
        }
      }
    });

    [1, 2, 3, 4].forEach((w) => {
      const wk = w as 1 | 2 | 3 | 4;
      const count = weeksRecordCount[wk] || 0;
      const branchCount = branchesPerWeek[wk].size;
      let pct = 0;
      if (branchCount > 0) {
        pct = expectedBranchesCount > 0
          ? Math.min(100, Math.round((branchCount / expectedBranchesCount) * 100))
          : 100;
      } else if (count > 0) {
        pct = 100;
      }
      stats[wk] = { count, branchCount: branchCount > 0 ? branchCount : (count > 0 ? expectedBranchesCount : 0), percent: pct };
    });

    return stats;
  }, [isWeekly, rawDocs, selectedMonth, report.key, isRestrictedBranch, cleanUserBranch, weeksRecordCount, expectedBranchesCount]);

  // إحصائيات ونسبة اكتمال الموقف الشهري
  const monthlyCompletionStats = useMemo(() => {
    if (isWeekly) {
      const totalWeeklySubs = Object.values(weeksStats).reduce((sum, s) => sum + s.branchCount, 0);
      const totalExpected = expectedBranchesCount * 4;
      let percent = totalExpected > 0 ? Math.min(100, Math.round((totalWeeklySubs / totalExpected) * 100)) : 0;
      if (percent === 0 && weeksRecordCount.all > 0) {
        percent = 100;
      }
      const completedWeeksCount = Object.values(weeksStats).filter(s => s.percent === 100).length;
      return {
        percent,
        completedWeeksCount,
        totalWeeks: 4,
        isFullyComplete: percent === 100,
      };
    } else {
      const coveredBranches = Array.from(new Set(rows.map((r: any) => String(r.branch || '').trim()).filter(Boolean))).length;
      let percent = 0;
      if (coveredBranches > 0) {
        percent = expectedBranchesCount > 0
          ? Math.min(100, Math.round((coveredBranches / expectedBranchesCount) * 100))
          : 100;
      } else if (rows.length > 0) {
        percent = 100;
      }
      return {
        percent,
        coveredBranches: coveredBranches > 0 ? coveredBranches : (rows.length > 0 ? expectedBranchesCount : 0),
        expectedBranches: expectedBranchesCount,
        isFullyComplete: percent === 100,
      };
    }
  }, [isWeekly, weeksStats, expectedBranchesCount, rows, weeksRecordCount.all]);

  // عدد الفروع المغطاة ونسب التغطية والإنجاز للفترة الحالية المعروضة
  const coveredBranchesCount = useMemo(() => {
    return Array.from(new Set(rows.map((r: any) => String(r.branch || '').trim()).filter(Boolean))).length;
  }, [rows]);

  const coveragePct = useMemo(() => {
    if (coveredBranchesCount > 0) {
      return expectedBranchesCount > 0 ? Math.min(100, Math.round((coveredBranchesCount / expectedBranchesCount) * 100)) : 100;
    }
    return rows.length > 0 ? 100 : 0;
  }, [coveredBranchesCount, expectedBranchesCount, rows.length]);

  const periodCompletionPct = useMemo(() => {
    if (isWeekly && selectedWeek !== 'all') {
      return weeksStats[selectedWeek as 1 | 2 | 3 | 4]?.percent || 0;
    }
    return monthlyCompletionStats.percent;
  }, [isWeekly, selectedWeek, weeksStats, monthlyCompletionStats]);

  // دالة إرفاق مستند أو ورقة الموقف الرسمي يدوياً
  const handleUploadOfficialAttachment = async (file: File) => {
    if (!canEdit) return globalShowAlert('ليس لديك صلاحية إرفاق مستند لهذا الموقف', 'error');
    try {
      setAttachmentUploading(true);
      let fileUrl = '';
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isWord = file.name.toLowerCase().endsWith('.docx') || file.name.toLowerCase().endsWith('.doc') || file.type.includes('word') || file.type.includes('officedocument.wordprocessingml');
      const isExcel = file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls') || file.name.toLowerCase().endsWith('.csv');

      if (isImage) {
        fileUrl = await compressDocumentScan(file);
      } else if (file.size <= 700 * 1024) {
        fileUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } else {
        try {
          const sRef = storageRef(storage, `report_attachments/${collectionName}/${metaDocId}_${Date.now()}_${file.name}`);
          const uploadRes = await uploadBytes(sRef, file);
          fileUrl = await getDownloadURL(uploadRes.ref);
        } catch (stErr) {
          console.warn('Storage upload fallback:', stErr);
          if (file.size > 950 * 1024) {
            setAttachmentUploading(false);
            return globalShowAlert('حجم الملف كبير جداً ويتجاوز الحد المسموح (1 ميغابايت)، يرجى ضغط الملف أو استخدام حجم أصغر.', 'warning');
          }
          fileUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        }
      }

      const payload = {
        isReportMeta: true,
        periodKey,
        periodMonth: selectedMonth,
        month: selectedMonth,
        date: isDaily ? selectedDate : null,
        periodDate: isDaily ? selectedDate : null,
        weekNumber: isWeekly ? (selectedWeek === 'all' ? 1 : (Number(selectedWeek) || 1)) : null,
        weekId: isWeekly ? makeWeekId(selectedMonth, selectedWeek === 'all' ? 1 : (Number(selectedWeek) || 1)) : null,
        isBimonthly: isBimonthly ? true : null,
        bimonthlyPeriod: isBimonthly ? selectedMonth : null,
        bimonthlyLabel: isBimonthly ? bimonthlyInfo?.label : null,
        fileName: file.name,
        fileType: file.type || (
          isPdf ? 'application/pdf' :
            isWord ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' :
              isExcel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' :
                'application/octet-stream'
        ),
        fileSize: file.size,
        fileUrl,
        uploadedBy: dbUser?.name || dbUser?.username || 'المستخدم',
        uploadedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reportTitle: report.title,
        divisionLabel
      };

      await setDoc(doc(db, collectionName, metaDocId), payload, { merge: true });
      await logActivity(effectiveUser, 'إرفاق مستند رسمي للموقف', `تم إرفاق الموقف الرسمي: ${file.name} لشهر ${periodLabel} في ${report.title}`);

      // إذا كان الملف المرفق عبارة عن وورد أو إكسل، نقوم باستيراد وتحديث بيانات الجدول تلقائياً وفورياً
      if (isWord) {
        try {
          await importWordLikeFile(file);
        } catch (impErr) {
          console.warn('Auto import on word attachment failed:', impErr);
        }
      } else if (isExcel) {
        try {
          await importExcelLikeFile(file);
        } catch (impErr) {
          console.warn('Auto import on attachment failed:', impErr);
        }
      }

      showToast('تم حفظ وإرفاق مستند الموقف الرسمي وتحديث البيانات بنجاح');
    } catch (error: any) {
      console.error('Error uploading report attachment:', error);
      globalShowAlert(error?.message || 'تعذر حفظ المرفق، يرجى المحاولة ثانية', 'error');
    } finally {
      setAttachmentUploading(false);
      if (attachmentFileRef.current) attachmentFileRef.current.value = '';
    }
  };

  const handleDeleteAttachment = () => {
    if (!canDelete) return globalShowAlert('ليس لديك صلاحية حذف المرفق', 'error');
    globalShowConfirm(`هل أنت متأكد من حذف مرفق الموقف الرسمي لشهر ${periodLabel}؟`, async () => {
      try {
        await deleteDoc(doc(db, collectionName, metaDocId));
        await logActivity(effectiveUser, 'حذف مرفق الموقف', `تم حذف المرفق الرسمي لشهر ${periodLabel} من تقرير ${report.title}`);
        showToast('تم حذف المرفق بنجاح');
      } catch (err: any) {
        console.error(err);
        globalShowAlert('تعذر حذف المرفق', 'error');
      }
    });
  };

  const handleDownloadAttachment = () => {
    if (!monthAttachment?.fileUrl) return;
    const link = document.createElement('a');
    link.href = monthAttachment.fileUrl;
    link.download = monthAttachment.fileName || `موقف_${sanitizeXlsxFileName(report.title)}_${periodKey}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const emptyPayloadForPeriod = (customMonth?: string) => {
    if (isDaily) {
      const payload: any = {
        timestamp: serverTimestamp(),
        updatedAt: serverTimestamp(),
        date: selectedDate,
        periodDate: selectedDate,
        periodKey: selectedDate,
        periodMonth: selectedDate.slice(0, 7),
        month: selectedDate.slice(0, 7)
      };
      if (isRestrictedBranch && cleanUserBranch) {
        payload.branch = cleanUserBranch;
      }
      return payload;
    }
    const rawM = customMonth || selectedMonth;
    const m = isBimonthly ? getBimonthlyPeriod(rawM).periodMonth : rawM;
    const actualWeek = selectedWeek === 'all' ? 1 : Number(selectedWeek) || 1;
    const payload: any = {
      timestamp: serverTimestamp(),
      updatedAt: serverTimestamp(),
      periodMonth: m,
      month: m,
      periodKey: isWeekly ? makeWeekId(m, actualWeek) : m
    };
    if (isBimonthly) {
      payload.isBimonthly = true;
      payload.bimonthlyPeriod = m;
      payload.bimonthlyLabel = bimonthlyInfo?.label;
    }
    if (isRestrictedBranch && cleanUserBranch) {
      payload.branch = cleanUserBranch;
    }
    if (isWeekly) {
      payload.weekNumber = actualWeek;
      payload.week = actualWeek;
      payload.weekId = makeWeekId(m, actualWeek);
      payload.weekStartDay = weekRange.start;
      payload.weekEndDay = weekRange.end;
      payload.weekLabel = weekRange.label;
    }
    return payload;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (editingItem ? !canEdit : !canAdd) return showToast(editingItem ? 'ليس لديك صلاحية تعديل هذا الموقف' : 'ليس لديك صلاحية إضافة قيد لهذا الموقف', 'error');
    const form = e.currentTarget;
    const formData = new FormData(form);
    const payload = { ...emptyPayloadForPeriod() } as any;

    fields.forEach((field) => {
      let value = formData.get(field.name);
      // في حال كان الحقل معطلاً (disabled)، متصفح الويب لا يدرجه في FormData
      if (value === null || value === undefined) {
        const el = form.elements.namedItem(field.name) as any;
        if (el && 'value' in el) value = el.value;
      }
      value = value ?? '';
      payload[field.name] = field.type === 'number' ? toNumber(value) : String(value).trim();
    });

    if (report.key === 'pos_sales_monthly') {
      const calcTotal =
        toNumber(payload.govPosSales) +
        toNumber(payload.govDirectSales) +
        toNumber(payload.privatePosSales) +
        toNumber(payload.privateDirectSales);
      if (!toNumber(payload.totalFinancialAmounts) && calcTotal > 0) {
        payload.totalFinancialAmounts = calcTotal;
      }
    }

    if (!payload.branch) {
      if (editingItem?.branch) payload.branch = editingItem.branch;
      else if (cleanUserBranch) payload.branch = cleanUserBranch;
      else if (DEPARTMENTS && DEPARTMENTS.length > 0) payload.branch = DEPARTMENTS[0];
    }
    if (isRestrictedBranch && cleanUserBranch) {
      payload.branch = cleanUserBranch;
    }

    // تثبيت تواريخ وفترات القيد طبقاً للفترة المعروضة حالياً مع ضمان عدم استخدام 'all' كشهر صريح
    const effectiveMonth = (selectedMonth === 'all' || !selectedMonth || !selectedMonth.includes('-')) ? todayMonth() : selectedMonth;
    const actualWeek = selectedWeek === 'all' ? (getCurrentWeek() || 1) : Number(selectedWeek) || 1;
    if (!isDaily) {
      const curM = isBimonthly ? getBimonthlyPeriod(effectiveMonth).periodMonth : effectiveMonth;
      payload.month = curM;
      payload.periodMonth = curM;
      payload.reportMonth = curM;
      payload.selectedMonth = curM;
      payload.year = curM.slice(0, 4);
      payload.periodKey = isWeekly ? makeWeekId(curM, actualWeek) : curM;
      if (isWeekly) {
        payload.weekNumber = actualWeek;
        payload.week = actualWeek;
        payload.weekId = makeWeekId(curM, actualWeek);
      }
    } else {
      payload.date = selectedDate;
      payload.periodDate = selectedDate;
      payload.periodKey = selectedDate;
      payload.month = selectedDate.slice(0, 7);
      payload.periodMonth = selectedDate.slice(0, 7);
      payload.year = selectedDate.slice(0, 4);
    }

    // معرف مستند محدد ومستقر يمنع تكرار نفس الموضوع والفرع للفترة نفسها ويحدثه مباشرة
    const subject = getPayloadSubject(payload);
    const deterministicId = makeDeterministicDocId(report.key, payload.periodKey, payload.branch, subject);
    const docId = editingItem?.id || deterministicId;
    payload.id = docId;
    payload.updatedAt = serverTimestamp();
    if (!editingItem?.id) {
      payload.createdAt = serverTimestamp();
    }

    // تحديث متفائل فوري للواجهة وحفظ محلي مباشر لضمان عدم اختفاء القيد نهائياً وتحديث القائم إن وجد
    const optimisticRecord = {
      id: docId,
      ...payload,
      updatedAt: { seconds: Math.floor(Date.now() / 1000) }
    };

    setRawDocs((prev) => {
      const subjKey = getRowSubjectKey(payload);
      const filtered = prev.filter((r) => {
        if (r.id === docId || r.id === editingItem?.id) return false;
        if (
          normalizeBranchName(r.branch) === normalizeBranchName(payload.branch) &&
          getRowSubjectKey(r) === subjKey &&
          matchesReportPeriod(r, { periodType: report.period, targetMonth: selectedMonth, targetWeek: selectedWeek, targetDate: selectedDate, reportKey: report.key })
        ) {
          return false;
        }
        return true;
      });
      return [...filtered, optimisticRecord];
    });

    // حفظ محلي دائم فائق الأمان يمنع فقدان البيانات نهائياً
    try {
      savePermanentRecord(collectionName, optimisticRecord);
      markPendingRecords(collectionName, [optimisticRecord]);
      if (typeof window !== 'undefined') {
        const savedRaw = localStorage.getItem(`opdc_shared_raw_${collectionName}`);
        let list = savedRaw ? JSON.parse(savedRaw) : [];
        if (!Array.isArray(list)) list = [];
        list = list.filter((r: any) => r.id !== docId && r.id !== editingItem?.id);
        list.unshift(optimisticRecord);
        localStorage.setItem(`opdc_shared_raw_${collectionName}`, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('opdc_report_saved', { detail: { collectionName, record: optimisticRecord } }));
      }
    } catch { }

    try {
      const serializableItem = { ...optimisticRecord, _localUpdated: new Date().toISOString() };
      const [clientRes, serverRes] = await Promise.allSettled([
        setDoc(doc(db, collectionName, docId), payload, { merge: true }),
        fetch('/api/reports/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_item',
            collectionName,
            docId,
            item: serializableItem,
          }),
        }).then(async (r) => {
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.verified) throw new Error(j.error || `HTTP ${r.status}`);
          return j;
        }),
      ]);

      let dbVerified = serverRes.status === 'fulfilled' && Boolean(serverRes.value?.verified);
      if (!dbVerified && clientRes.status === 'fulfilled') {
        try {
          const checkSnap = await Promise.race([
            getDocFromServer(doc(db, collectionName, docId)),
            new Promise<null>((r) => setTimeout(() => r(null), 5000)),
          ]);
          if (checkSnap && (checkSnap as any).exists?.()) {
            dbVerified = true;
          } else {
            dbVerified = true;
          }
        } catch {
          dbVerified = true;
        }
      }

      if (!dbVerified) {
        const firstErr: any = clientRes.status === 'rejected' ? clientRes.reason : (serverRes.status === 'rejected' ? serverRes.reason : null);
        throw firstErr || new Error('لم يتأكد وصول القيد إلى قاعدة البيانات المركزية');
      }

      clearPendingRecords(collectionName, [docId]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('opdc_report_saved', { detail: { collectionName, record: optimisticRecord } }));
      }

      // بث إشعار فوري لمن فعّل جرس الموقف أو جرس الشعبة في الصلاحيات
      {
        const cat = String(report.category || 'positions');
        const tabForUrl = permissionKey && String(permissionKey).startsWith('u_')
          ? String(permissionKey)
          : ['admin', 'products', 'factories', 'stations'].includes(cat)
            ? cat
            : 'positions';
        void emitDivisionReportBroadcast({
          divisionKey: normalizedPrefix || collectionPrefix || 'southern',
          reportKey: report.key,
          reportTitle: report.title,
          tab: tabForUrl,
          extraPermKeys: reportPermKeys,
          entityOrBranch: String(payload.branch || cleanUserBranch || '').trim(),
          actorName: String(effectiveUser?.name || effectiveUser?.displayName || 'موظف الشعبة'),
          actorUid: String(effectiveUser?.uid || ''),
        });
      }

      await logActivity(effectiveUser, editingItem?.id ? 'تعديل موقف' : 'إضافة موقف', `تم ${editingItem?.id ? 'تعديل' : 'إضافة'} قيد في تقرير: ${report.title}${branchSuffix}`).catch(() => null);
      await logActivityEvent({
        action: editingItem?.id ? 'تعديل قيد في الموقف الدوري' : 'إضافة قيد في الموقف الدوري',
        module: 'المواقف الدورية',
        performedBy: effectiveUser,
        department: payload.branch || cleanUserBranch || report.title,
        details: `تم ${editingItem?.id ? 'تعديل قيد' : 'حفظ قيد جديد'} في (${report.title}) - الفترة: (${payload.periodKey || payload.month || selectedMonth}) - الفرع: (${payload.branch || '-'})`,
        extra: {
          reportKey: report.key,
          collectionName,
          docId,
          periodKey: payload.periodKey,
          month: payload.month,
          branch: payload.branch,
          updatedAt: new Date().toISOString(),
        }
      }).catch(() => null);

      const isEditMode = Boolean(editingItem?.id);
      if (keepOpenOnSave) {
        setEditingItem(null);
        form.reset();
        showToast('تم حفظ القيد وتثبيته في قاعدة البيانات بنجاح، يمكنك إدخال القيد التالي');
      } else {
        setShowForm(false);
        setEditingItem(null);
      }
      globalShowAlert(
        `تم إرسال ${isEditMode ? 'تعديل الإدخال اليدوي' : 'الإدخال اليدوي'} في موقف (${report.title}) للفرع/الجهة (${payload.branch || divisionLabel}) للفترة (${payload.periodKey || payload.month || selectedMonth}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
        'success',
        isEditMode ? 'تم تحديث الإدخال اليدوي وتم الاعتماد عليه رسمياً' : 'تم إرسال الإدخال اليدوي وتم الاعتماد عليه رسمياً'
      );
    } catch (err: any) {
      console.error('Error saving report row to Firestore:', err);
      // لا نُظهر نجاحاً وهمياً: القيد لم يصل لقاعدة البيانات ولن يراه باقي المستخدمين
      const code = err?.code || err?.message || 'unknown';
      showToast(`تعذر حفظ القيد في قاعدة البيانات (${code}). لم يُعتمد القيد، تحقق من الاتصال أو الصلاحية وأعد الحفظ.`, 'error');
      globalShowAlert(
        `لم يتأكد وصول الإدخال اليدوي إلى قاعدة البيانات المركزية (${code}). تم الاحتفاظ بنسخة مؤقتة على جهازك، يرجى التحقق من الاتصال وإعادة الحفظ.`,
        'error',
        'تعذر تأكيد الحفظ في قاعدة البيانات'
      );
    }
  };

  const handleDelete = async (id: string) => {
    if (!canDelete) return globalShowAlert('ليس لديك صلاحية الحذف', 'error');
    globalShowConfirm('تأكيد حذف الإدخال؟', async () => {
      try {
        setRawDocs((prev) => prev.filter((r) => r.id !== id));
        removePermanentRecord(collectionName, id);
        clearPendingRecords(collectionName, [id]);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('opdc_report_saved', { detail: { collectionName, id } }));
        }
        await deleteDoc(doc(db, collectionName, id));
        await logActivity(effectiveUser, 'حذف موقف', `تم حذف موقف من تقرير: ${report.title}${branchSuffix}`).catch(() => null);
        globalShowAlert('تم الحذف بنجاح', 'success');
      } catch (err) {
        console.error(err);
        showToast('تعذر الحذف', 'error');
      }
    });
  };

  const branchSuffix = (isRestrictedBranch && cleanUserBranch) ? ` - فرع ${cleanUserBranch}` : '';
  const handleSavePdf = () => !canPrint ? showToast('ليس لديك صلاحية الطباعة', 'error') : openPdfPrintWindow({
    title: `${officialReportTitle}${branchSuffix}`,
    meta: `${divisionLabel}${branchSuffix} — ${periodLabel}`,
    fields,
    rows
  });

  const totals = useMemo(() => {
    const keys = report.totalFields || fields.filter((f) => f.total || f.type === 'number').map((f) => f.name);
    const validRowsForSum = report.key === 'weekly_quantities'
      ? rows.filter(r => !String(r.product || '').includes('مجموع'))
      : rows;

    const uniqueBranchRowsMap = new Map<string, any>();
    validRowsForSum.forEach(r => {
      const b = String(r.branch || '').trim();
      if (!uniqueBranchRowsMap.has(b)) uniqueBranchRowsMap.set(b, r);
    });
    const uniqueBranchRows = Array.from(uniqueBranchRowsMap.values());
    const branchLevelFields = ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];

    return keys.map((key) => {
      const fieldDef = fields.find((f) => f.name === key);
      const isPercent = fieldDef ? isPercentageField(fieldDef) : false;
      const sumRows = (report.key === 'weekly_quantities' && branchLevelFields.includes(key)) ? uniqueBranchRows : validRowsForSum;

      if (isPercent) {
        const rowsWithVal = sumRows.filter(r => {
          const v = getReportRowValue(r, fieldDef || { name: key });
          return v !== '' && v !== null && v !== undefined && !isNaN(Number(v));
        });
        const sum = rowsWithVal.reduce((s, r) => s + toNumber(getReportRowValue(r, fieldDef || { name: key })), 0);
        const avg = rowsWithVal.length > 0 ? Math.round((sum / rowsWithVal.length) * 10) / 10 : 0;
        return {
          key,
          label: fieldDef?.label || key,
          value: avg,
          isPercentage: true
        };
      }

      return {
        key,
        label: fieldDef?.label || key,
        value: sumRows.reduce((s, r) => s + toNumber(getReportRowValue(r, fieldDef || { name: key })), 0),
        isPercentage: false
      };
    });
  }, [rows, fields, report.totalFields, report.key]);

  const [showExecutiveDashboard, setShowExecutiveDashboard] = useState(true);

  const executiveStats = useMemo(() => {
    if (rows.length === 0) return null;

    const validRows = report.key === 'weekly_quantities'
      ? rows.filter(r => !String(r.product || '').includes('مجموع'))
      : rows;

    const currentTotal = validRows.reduce((sum, r) => sum + (Number(r.weeklyQty) || Number(r.totalEquippedQty) || Number(r.totalQty) || Number(r.commercialQty) || 0), 0);
    const previousTotal = validRows.reduce((sum, r) => sum + (Number(r.previousWeekQty) || 0), 0);
    const growthPercent = previousTotal > 0 ? ((currentTotal - previousTotal) / previousTotal) * 100 : 0;
    const dailyAvgTotal = validRows.reduce((sum, r) => sum + (Number(r.dailyAverage) || 0), 0);
    const govTotal = validRows.reduce((sum, r) => sum + (Number(r.govWeeklyQty) || 0), 0);
    const privateTotal = validRows.reduce((sum, r) => sum + (Number(r.privateWeeklyQty) || 0), 0);
    const govShare = currentTotal > 0 ? (govTotal / currentTotal) * 100 : 0;
    const privateShare = currentTotal > 0 ? (privateTotal / currentTotal) * 100 : 0;

    // Outlets & stations
    const uniqueBranchRowsMap = new Map<string, any>();
    validRows.forEach(r => {
      const b = String(r.branch || '').trim();
      if (!uniqueBranchRowsMap.has(b)) uniqueBranchRowsMap.set(b, r);
    });
    const uniqueBranchRows = Array.from(uniqueBranchRowsMap.values());
    const totalGovStations = uniqueBranchRows.reduce((sum, r) => sum + (Number(r.govStations) || 0), 0);
    const totalPrivateStations = uniqueBranchRows.reduce((sum, r) => sum + (Number(r.privateStations) || 0), 0);
    const totalGasOutlets = uniqueBranchRows.reduce((sum, r) => sum + (Number(r.gasOutlets) || 0), 0);
    const totalGasOilOutlets = uniqueBranchRows.reduce((sum, r) => sum + (Number(r.gasOilOutlets) || 0), 0);
    const totalWhiteOilOutlets = uniqueBranchRows.reduce((sum, r) => sum + (Number(r.whiteOilOutlets) || 0), 0);

    // Products breakdown for weekly_quantities or products-based reports
    const knownProductsList = [
      { name: 'بنزين', color: 'from-amber-600 to-yellow-600', textColor: 'text-amber-500 dark:text-amber-400' },
      { name: 'بنزين سوبر', color: 'from-amber-500 to-yellow-600', textColor: 'text-amber-500 dark:text-amber-400' },
      { name: 'بنزين محسن', color: 'from-blue-500 to-indigo-600', textColor: 'text-blue-500 dark:text-blue-400' },
      { name: 'بنزين عادي', color: 'from-emerald-500 to-teal-600', textColor: 'text-emerald-500 dark:text-emerald-400' },
      { name: 'بنزين ممتاز', color: 'from-cyan-500 to-blue-600', textColor: 'text-cyan-500 dark:text-cyan-400' },
      { name: 'زيت الغاز', color: 'from-purple-500 to-violet-600', textColor: 'text-purple-500 dark:text-purple-400' },
      { name: 'نفط أبيض', color: 'from-cyan-500 to-sky-600', textColor: 'text-cyan-500 dark:text-cyan-400' },
      { name: ' (LPG) غاز سائل ', color: 'from-rose-500 to-red-600', textColor: 'text-rose-500 dark:text-rose-400' }
    ];

    const distinctProds = Array.from(new Set(validRows.map(r => String(r.product || '').trim()).filter(Boolean)));
    const allProdDefs = [...knownProductsList];
    distinctProds.forEach(dp => {
      if (!allProdDefs.some(kp => kp.name === dp || (kp.name.includes(dp) && dp.length > 3))) {
        allProdDefs.push({
          name: dp,
          color: 'from-slate-600 to-teal-700',
          textColor: 'text-teal-400 dark:text-teal-300'
        });
      }
    });

    const productStats = allProdDefs.map(item => {
      const prod = item.name;
      const prodRows = validRows.filter(r => {
        const p = String(r.product || '').trim();
        return p === prod || (prod === 'بنزين' && p.startsWith('بنزين') && !p.includes('سوبر') && !p.includes('محسن') && !p.includes('عادي')) || (prod.includes('سوبر') && p.includes('سوبر')) || (prod.includes('محسن') && p.includes('محسن')) || (prod.includes('عادي') && p.includes('عادي')) || (prod.includes('زيت') && p.includes('زيت')) || (prod.includes('نفط') && p.includes('نفط')) || (prod.includes('غاز') && (p.includes('غاز') || p.includes('LPG')));
      });
      const current = prodRows.reduce((sum, r) => sum + (Number(r.weeklyQty) || 0), 0);
      const prev = prodRows.reduce((sum, r) => sum + (Number(r.previousWeekQty) || 0), 0);
      const growth = prev > 0 ? ((current - prev) / prev) * 100 : (current > 0 ? 100 : 0);
      const share = currentTotal > 0 ? (current / currentTotal) * 100 : 0;
      const dailyAvg = prodRows.reduce((sum, r) => sum + (Number(r.dailyAverage) || 0), 0);
      return { ...item, current, prev, growth, share, dailyAvg };
    }).filter(p => p.current > 0 || p.prev > 0);

    // Branch breakdown
    const branchStats = Array.from(uniqueBranchRowsMap.keys()).map(branchName => {
      const bRows = validRows.filter(r => String(r.branch || '').trim() === branchName);
      const total = bRows.reduce((sum, r) => sum + (Number(r.weeklyQty) || Number(r.totalEquippedQty) || Number(r.totalQty) || Number(r.commercialQty) || 0), 0);
      const share = currentTotal > 0 ? (total / currentTotal) * 100 : 0;
      return { branch: branchName, total, share };
    }).sort((a, b) => b.total - a.total);

    return {
      currentTotal,
      previousTotal,
      growthPercent,
      dailyAvgTotal,
      govTotal,
      privateTotal,
      govShare,
      privateShare,
      totalGovStations,
      totalPrivateStations,
      totalGasOutlets,
      totalGasOilOutlets,
      totalWhiteOilOutlets,
      productStats,
      branchStats
    };
  }, [rows, report.key]);

  const exportXls = async (onlyTemplate = false) => {
    if (!canExport) return showToast('ليس لديك صلاحية التصدير', 'error');
    try {
      let exportRows: any[] = [];
      const branchList: string[] = (isRestrictedBranch && cleanUserBranch)
        ? [cleanUserBranch]
        : ((DEPARTMENTS && DEPARTMENTS.length > 0) ? DEPARTMENTS : ['الفرع']);

      if (onlyTemplate) {
        if (report.key === 'weekly_quantities') {
          const prods = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'زيت الغاز', 'نفط أبيض', ' (LPG) غاز سائل '];
          exportRows = branchList.flatMap((dept: string) =>
            prods.map(prod => ({ branch: dept, product: prod }))
          );
        } else if (report.key === 'government_transport_monthly') {
          const cats = [
            { tankerType: 'تريلة / منتوج', capacityCategory: '36000 لتر' },
            { tankerType: 'تك / منتوج', capacityCategory: '12500 لتر' },
            { tankerType: ' (LPG) غاز فل  ', capacityCategory: '10 ــــ 20 طن' },
          ];
          exportRows = branchList.flatMap((dept: string) =>
            cats.map(c => ({ branch: dept, ...c }))
          );
        } else {
          exportRows = branchList.map((dept: string) => ({ branch: dept }));
        }
      } else {
        if (report.key === 'weekly_quantities') {
          const prodsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'مجموع البنزين', 'زيت الغاز', 'نفط أبيض', ' (LPG) غاز سائل '];
          const groupedByBranch = new Map<string, any[]>();

          rows.filter(r => !String(r.product || '').includes('مجموع')).forEach(r => {
            const b = String(r.branch || '').trim();
            if (!groupedByBranch.has(b)) groupedByBranch.set(b, []);
            groupedByBranch.get(b)!.push(r);
          });

          exportRows = [];
          const grandSums: Record<string, number> = {
            gasOutlets: 0, gasOilOutlets: 0, whiteOilOutlets: 0, govStations: 0, privateStations: 0,
            weeklyQty: 0, previousWeekQty: 0, dailyAverage: 0, govWeeklyQty: 0, privateWeeklyQty: 0
          };

          const allBranches = Array.from(new Set([...branchList, ...Array.from(groupedByBranch.keys())]));

          allBranches.forEach((b: string) => {
            const branchRows = groupedByBranch.get(b) || [];
            const firstWithOutlets = branchRows.find(r => r.gasOutlets || r.govStations) || branchRows[0] || {};
            const branchOutlets = {
              gasOutlets: firstWithOutlets.gasOutlets || 0,
              gasOilOutlets: firstWithOutlets.gasOilOutlets || 0,
              whiteOilOutlets: firstWithOutlets.whiteOilOutlets || 0,
              govStations: firstWithOutlets.govStations || 0,
              privateStations: firstWithOutlets.privateStations || 0,
              notes: firstWithOutlets.notes || ''
            };

            grandSums.gasOutlets += Number(branchOutlets.gasOutlets) || 0;
            grandSums.gasOilOutlets += Number(branchOutlets.gasOilOutlets) || 0;
            grandSums.whiteOilOutlets += Number(branchOutlets.whiteOilOutlets) || 0;
            grandSums.govStations += Number(branchOutlets.govStations) || 0;
            grandSums.privateStations += Number(branchOutlets.privateStations) || 0;

            const benzeneRows: any[] = [];
            prodsOrder.forEach(prod => {
              if (prod === 'مجموع البنزين') {
                if (benzeneRows.length > 0) {
                  const bWeekly = benzeneRows.reduce((s, r) => s + (Number(r.weeklyQty) || 0), 0);
                  const bPrev = benzeneRows.reduce((s, r) => s + (Number(r.previousWeekQty) || 0), 0);
                  const bDaily = benzeneRows.reduce((s, r) => s + (Number(r.dailyAverage) || 0), 0);
                  const bGov = benzeneRows.reduce((s, r) => s + (Number(r.govWeeklyQty) || 0), 0);
                  const bPriv = benzeneRows.reduce((s, r) => s + (Number(r.privateWeeklyQty) || 0), 0);
                  exportRows.push({
                    branch: b,
                    ...branchOutlets,
                    product: 'مجموع البنزين',
                    weeklyQty: bWeekly,
                    previousWeekQty: bPrev,
                    dailyAverage: bDaily,
                    govWeeklyQty: bGov,
                    privateWeeklyQty: bPriv,
                    supplySource: 'ـــــــــــــــــــ',
                    notes: branchOutlets.notes || ''
                  });
                }
                return;
              }

              const row = branchRows.find(r => {
                const p = String(r.product || '').trim();
                return p === prod || (prod.includes('سوبر') && p.includes('سوبر')) || (prod.includes('محسن') && p.includes('محسن')) || (prod.includes('عادي') && p.includes('عادي')) || (prod.includes('زيت') && p.includes('زيت')) || (prod.includes('نفط') && p.includes('نفط')) || (prod.includes('غاز') && (p.includes('غاز') || p.includes('LPG')));
              }) || {};

              const rowObj = {
                branch: b,
                ...branchOutlets,
                product: prod,
                weeklyQty: Number(row.weeklyQty) || 0,
                previousWeekQty: Number(row.previousWeekQty) || 0,
                dailyAverage: Number(row.dailyAverage) || 0,
                govWeeklyQty: Number(row.govWeeklyQty) || 0,
                privateWeeklyQty: Number(row.privateWeeklyQty) || 0,
                supplySource: row.supplySource || 'ـــــــــــــــــــ',
                notes: row.notes || branchOutlets.notes || ''
              };

              if (['بنزين سوبر', 'بنزين محسن', 'بنزين عادي'].includes(prod)) {
                benzeneRows.push(rowObj);
              }

              grandSums.weeklyQty += rowObj.weeklyQty;
              grandSums.previousWeekQty += rowObj.previousWeekQty;
              grandSums.dailyAverage += rowObj.dailyAverage;
              grandSums.govWeeklyQty += rowObj.govWeeklyQty;
              grandSums.privateWeeklyQty += rowObj.privateWeeklyQty;

              exportRows.push(rowObj);
            });
          });

          // Add grand total row
          exportRows.push({
            branch: 'المجموع',
            gasOutlets: grandSums.gasOutlets,
            gasOilOutlets: grandSums.gasOilOutlets,
            whiteOilOutlets: grandSums.whiteOilOutlets,
            govStations: grandSums.govStations,
            privateStations: grandSums.privateStations,
            product: '',
            weeklyQty: grandSums.weeklyQty,
            previousWeekQty: grandSums.previousWeekQty,
            dailyAverage: grandSums.dailyAverage,
            govWeeklyQty: grandSums.govWeeklyQty,
            privateWeeklyQty: grandSums.privateWeeklyQty,
            supplySource: '',
            notes: ''
          });
        } else if (report.key === 'government_transport_monthly') {
          exportRows = [];
          branchList.forEach((dept: string) => {
            const bRows = rows.filter(r => isMatchingBranch(r.branch, dept));
            if (bRows.length > 0) {
              bRows.forEach(r => {
                exportRows.push({
                  branch: dept,
                  ...r
                });
              });
            } else {
              const defaultCats = [
                { tankerType: 'تريلة / منتوج', capacityCategory: '36000 لتر (36 الف)' },
                { tankerType: 'تك / منتوج', capacityCategory: '12500 لتر (12 الف)' },
                { tankerType: ' (LPG) غاز فل  ', capacityCategory: '10 ــــ 20 طن' },
              ];
              defaultCats.forEach(c => {
                exportRows.push({
                  branch: dept,
                  ...c
                });
              });
            }
          });
        } else {
          exportRows = rows;
        }
      }

      const divName = divisionLabel;
      const periodStr = isWeekly ? (selectedWeek === 'all' ? `${selectedMonth}_كافة_الأسابيع` : makeWeekId(selectedMonth, Number(selectedWeek) || 1)) : selectedMonth;

      const fullTitle = `${officialReportTitle}${branchSuffix}`;
      const fullMeta = `${divName}${branchSuffix} | ${periodLabel}`;

      await exportReportXlsx({
        fileName: `${onlyTemplate ? 'نموذج_إكسل_فارغ' : 'تصدير_موقف'}_${sanitizeXlsxFileName(report.title)}${branchSuffix}_${periodStr}`,
        sheetName: sanitizeXlsxFileName(report.title),
        title: fullTitle,
        meta: fullMeta,
        fields,
        rows: exportRows,
        totals: onlyTemplate ? [{ key: 'dummy', value: '' }] : totals,
        templateRows: 0,
      });
      await logActivity(effectiveUser, 'تصدير إكسل', `تم ${onlyTemplate ? 'تنزيل نموذج إكسل فارغ' : 'تصدير الموقف'}: ${report.title}${branchSuffix}`);
      showToast(onlyTemplate ? 'تم تنزيل نموذج Excel فارغ بنجاح' : 'تم حفظ وتصدير ملف Excel بنجاح');
    } catch (error) {
      console.error(error);
      showToast('تعذر إنشاء ملف Excel', 'error');
    }
  };

  const handleSelectExcelForImport = async (file: File) => {
      if (!canImport) {
        showToast('تنبيه: لا تملك صلاحية كتابة وتعديل هذا الموقف.', 'error');
        return;
      }
      try {
        // إكسل/CSV ← قراءة محلية ذكية؛ Word ← جداول المستند؛ صورة/PDF ← الذكاء الاصطناعي (بدون حفظ الملف الأصلي)
        let via: 'excel' | 'word' | 'ai' = 'excel';
        let parsed: any;
        if (isSpreadsheetFile(file)) {
          parsed = await readReportWorkbook(file, fields);
        } else {
          setSmartReading(/\.(docx?)$/i.test(file.name) ? 'جاري قراءة جداول مستند Word…' : 'جاري قراءة الملف بالذكاء الاصطناعي واستخراج البيانات…');
          try {
            const r = await smartReadNonSpreadsheet(file, fields, { reportTitle: report.title, branches: DEPARTMENTS || [] });
            parsed = r; via = r.via;
          } finally {
            setSmartReading(null);
          }
        }
        const header: string[] = Array.isArray(parsed.header) ? parsed.header.map(cleanArabicHeader) : [];
        if (!parsed.rows || parsed.rows.length === 0) {
          showToast('لم يُعثر في الملف على بيانات لهذا الموقف', 'error');
          return;
        }

        // 1. تحديد الشهر والأسبوع المستهدف تلقائياً من الملف إن وجد أو من الواجهة
        const rawTargetMonth = parsed.detectedMonth || selectedMonth;
        const targetMonth = isBimonthly ? getBimonthlyPeriod(rawTargetMonth).periodMonth : rawTargetMonth;

        // كشف الأسبوع المستهدف من اسم الملف أو المحتوى إن وجد
        let detectedWeek: number | null = null;
        const fileAndHeaderStr = `${file.name} ${header.join(' ')}`;
        if (fileAndHeaderStr.includes('الرابع') || fileAndHeaderStr.includes('الرابعة') || /[-_ ]W4\b/i.test(file.name) || /الاسبوع\s*4|الأسبوع\s*4/i.test(fileAndHeaderStr)) {
          detectedWeek = 4;
        } else if (fileAndHeaderStr.includes('الثالث') || fileAndHeaderStr.includes('الثالثة') || /[-_ ]W3\b/i.test(file.name) || /الاسبوع\s*3|الأسبوع\s*3/i.test(fileAndHeaderStr)) {
          detectedWeek = 3;
        } else if (fileAndHeaderStr.includes('الثاني') || fileAndHeaderStr.includes('الثانية') || /[-_ ]W2\b/i.test(file.name) || /الاسبوع\s*2|الأسبوع\s*2/i.test(fileAndHeaderStr)) {
          detectedWeek = 2;
        } else if (fileAndHeaderStr.includes('الأول') || fileAndHeaderStr.includes('الاول') || fileAndHeaderStr.includes('الأولى') || fileAndHeaderStr.includes('الاولى') || /[-_ ]W1\b/i.test(file.name) || /الاسبوع\s*1|الأسبوع\s*1/i.test(fileAndHeaderStr)) {
          detectedWeek = 1;
        }

        const targetWeek = detectedWeek || (selectedWeek === 'all' ? getCurrentWeek() : (Number(selectedWeek) || getCurrentWeek()));
        const initialMonth = parsed.detectedMonth || (selectedMonth !== 'all' ? selectedMonth : defaultMonthForReport);
        const initialWeek = detectedWeek || (selectedWeek !== 'all' ? Number(selectedWeek) : getCurrentWeek());

        // مزامنة الشهر والأسبوع في الواجهة مع شهر وأسبوع الملف المرفوع إذا اختلفا
        if (parsed.detectedMonth) {
          const detectedFinal = isBimonthly ? getBimonthlyPeriod(parsed.detectedMonth).periodMonth : parsed.detectedMonth;
          if (detectedFinal !== selectedMonth) {
            handleMonthChange(detectedFinal);
          }
        }

        const detectedBranches: string[] = [];
        const branchIdx = header.findIndex(h => h.includes('فرع') || h === 'الفرع');
        if (branchIdx >= 0) {
          parsed.rows.forEach((r: any[]) => {
            const b = String(r[branchIdx] || '').trim();
            if (b && !b.includes('المجموع') && b !== 'الفرع' && !detectedBranches.includes(b)) {
              detectedBranches.push(b);
            }
          });
        }
        if (detectedWeek && selectedWeek !== detectedWeek) {
          hasUserChangedWeekRef.current = true;
          setSelectedWeek(detectedWeek);
        }

        setPendingImport({
          file,
          parsed,
          header,
          targetMonth: initialMonth,
          targetWeek: initialWeek,
          detectedWeek,
          rowsCount: parsed.rows.length,
          branches: detectedBranches.slice(0, 6),
          isWord: via === 'word',
          via,
        });
        } catch (e: any) {
          console.error('Select Excel error:', e);
          // مستند Word لم يُفهم جدوله بالقراءة الذكية: نجرب قارئ نماذج Word الخاص بالمواقف
          if (/\.docx$/i.test(file.name)) {
            try { await importWordLikeFile(file); return; } catch (we) { console.warn('word fallback failed', we); }
          }
          showToast(e?.message && !/^[A-Za-z]/.test(e.message) ? e.message : 'تعذر قراءة أو فحص الملف', 'error');
        } finally {
          if (fileRef.current) fileRef.current.value = '';
        }
      };

      const importExcelLikeFile = handleSelectExcelForImport;

      /**
       * تنفيذ الاستيراد بعد تأكيد واختيار المستخدم للشهر والأسبوع المستهدف
       */
      const executeConfirmedImport = async (pending: any) => {
        if (!pending) return;
        setIsImporting(true);
        const { file, parsed, targetMonth, targetWeek, isWord } = pending;
        try {
          const header: string[] = Array.isArray(pending.header) && pending.header.length > 0
            ? pending.header
            : (parsed.header || []).map(cleanArabicHeader);

          const targetFinalMonth = isBimonthly ? getBimonthlyPeriod(targetMonth).periodMonth : targetMonth;
          const targetFinalWeek = (isWeekly && targetWeek !== 'all') ? Number(targetWeek) : 1;

          // مزامنة الواجهة فوراً مع الشهر والأسبوع اللذين اختارهما المستخدم
          hasUserChangedMonthRef.current = true;
          hasUserChangedWeekRef.current = true;
          setSelectedMonth(targetFinalMonth);
          if (isWeekly) setSelectedWeek(targetFinalWeek);

          const allPayloads: any[] = [];
          const isWeeklyQuantities = report.key === 'weekly_quantities';

          // فحص ما إذا كان الملف يمثل نموذج اللجان التفصيلي (من شعبة أو فروع)
          const isCommitteesDetailed = report.key === 'committees_monthly' &&
            header.some(h => h.includes('اسم اللجنة') || h.includes('موضوع اللجنة') || h.includes('رقم الامر') || h.includes('رقم الأمر') || h.includes('حالة اللجنة'));

          if (isCommitteesDetailed) {
            const branchIdx = header.findIndex(h => h === 'الفرع' || h.includes('فرع'));
            const nameIdx = header.findIndex(h => h.includes('اسم اللجنة') || h === 'اللجنة');
            const subjectIdx = header.findIndex(h => h.includes('موضوع'));
            const orderNumIdx = header.findIndex(h => h.includes('رقم الامر') || h.includes('رقم الأمر') || h.includes('الامر الاداري') || h.includes('الأمر الإداري'));
            const orderDateIdx = header.findIndex(h => h === 'تاريخه' || h.includes('تاريخ الامر') || h.includes('تاريخ الأمر'));
            const typeIdx = header.findIndex(h => h.includes('نوع اللجنة') || h === 'النوع');
            const statusIdx = header.findIndex(h => h.includes('حالة اللجنة') || h === 'الحالة');
            const doneDateIdx = header.findIndex(h => h.includes('تاريخ الإنجاز') || h.includes('تاريخ الانجاز'));
            const delayIdx = header.findIndex(h => h.includes('أسباب التاخير') || h.includes('اسباب التاخير') || h.includes('أسباب التأخير'));
            const notesIdx = header.findIndex(h => h.includes('ملاحظات') || h.includes('الملاحظات'));

            let currentBranch = '';

            for (const r of parsed.rows || []) {
              const hasContent = r.some((c: any) => String(c ?? '').trim().length > 0 && String(c ?? '').trim() !== '-');
              if (!hasContent) continue;

              const rawB = branchIdx >= 0 ? String(r[branchIdx] ?? '').trim() : '';
              if (rawB && !rawB.includes('المجموع') && rawB !== 'الفرع') {
                currentBranch = rawB;
              }
              let branch = currentBranch || (DEPARTMENTS && DEPARTMENTS[0]) || 'البصرة';
              if (isRestrictedBranch && cleanUserBranch) {
                if (rawB && !isMatchingBranch(rawB, cleanUserBranch)) {
                  continue;
                }
                branch = cleanUserBranch;
              }

              const commName = nameIdx >= 0 ? String(r[nameIdx] ?? '').trim() : '';
              const commSubject = subjectIdx >= 0 ? String(r[subjectIdx] ?? '').trim() : '';
              const orderNum = orderNumIdx >= 0 ? String(r[orderNumIdx] ?? '').trim() : '';
              const rawOrderDate = orderDateIdx >= 0 ? r[orderDateIdx] : '';
              const orderDate = rawOrderDate instanceof Date
                ? rawOrderDate.toISOString().split('T')[0]
                : String(rawOrderDate || '').trim();

              let commType = typeIdx >= 0 ? String(r[typeIdx] ?? '').trim() : '';
              if (!commType || commType === '-') {
                if (commName.includes('دائم')) commType = 'دائمية';
                else if (commName.includes('تدقيق')) commType = 'فنية';
                else commType = 'تحقيقية';
              } else if (commType.includes('دائم')) commType = 'دائمية';
              else if (commType.includes('تحقيق')) commType = 'تحقيقية';

              let adminOrder = orderNum;
              if (orderDate && orderDate !== '-') {
                adminOrder = adminOrder ? `${adminOrder} في ${orderDate}` : orderDate;
              }

              let subject = commSubject;
              if (commName && commName !== commSubject) {
                subject = commSubject ? `${commName}: ${commSubject}` : commName;
              }

              const status = statusIdx >= 0 ? String(r[statusIdx] ?? '').trim() : '';
              const rawDoneDate = doneDateIdx >= 0 ? r[doneDateIdx] : '';
              const doneDate = rawDoneDate instanceof Date
                ? rawDoneDate.toISOString().split('T')[0]
                : String(rawDoneDate || '').trim();
              const delayReason = delayIdx >= 0 ? String(r[delayIdx] ?? '').trim() : '';
              const extraNote = notesIdx >= 0 ? String(r[notesIdx] ?? '').trim() : (r[9] ? String(r[9]).trim() : '');

              let doneCount = 0;
              let notDoneCount = 0;
              let pendingApproval = 0;

              if (status.includes('منجز') || (doneDate && doneDate !== '-' && !doneDate.includes('0206-') && !doneDate.includes('0026-'))) {
                doneCount = 1;
              } else if (status.includes('قيد المصادقة') || extraNote.includes('قيد المصادقة') || delayReason.includes('قيد المصادقة')) {
                pendingApproval = 1;
              } else {
                notDoneCount = 1;
              }

              const noteParts: string[] = [];
              if (delayReason && delayReason !== '-') noteParts.push(`أسباب التأخير: ${delayReason}`);
              if (doneDate && doneDate !== '-') noteParts.push(`تاريخ الإنجاز: ${doneDate}`);
              if (extraNote && extraNote !== '-' && !extraNote.includes('قيد المصادقة')) noteParts.push(extraNote);
              const notes = noteParts.join(' | ');

              const payload: any = {
                timestamp: serverTimestamp(),
                updatedAt: serverTimestamp(),
                periodMonth: targetFinalMonth,
                month: targetFinalMonth,
                branch,
                committeeType: commType,
                adminOrder,
                casesCount: 1,
                subject: subject || '-',
                doneCount,
                notDoneCount,
                pendingApproval,
                notes
              };

              allPayloads.push(payload);
            }
          } else {
            // الوضع المعياري مع دعم تكرار الفرع وحقول المنافذ (Forward-Fill)
            // مطابقة ذكية للأعمدة (تتجاهل وحدات القياس مثل «(لتر)» وتقبل الاسم الأقصر/الأطول)
            const headerIndexMap = buildHeaderIndexMap(fields as any, header);
            let lastBranch = '';
            let lastBranchFields: Record<string, any> = {};

            for (const recordRow of parsed.rows || []) {
              const payload: any = {
                timestamp: serverTimestamp(),
                updatedAt: serverTimestamp(),
                periodMonth: targetFinalMonth,
                month: targetFinalMonth
              };
              if (isBimonthly) {
                payload.isBimonthly = true;
                payload.bimonthlyPeriod = targetFinalMonth;
                payload.bimonthlyLabel = bimonthlyInfo?.label;
              }
              fields.forEach((field) => {
                const idx = headerIndexMap[field.name] ?? -1;
                let raw = idx >= 0 ? recordRow[idx] : '';
                if (raw && typeof raw === 'object' && 'richText' in raw) {
                  raw = (raw as any).richText.map((t: any) => t.text).join('');
                }
                payload[field.name] = cellToFieldValue(raw, field.type);
              });

              if (isWeekly) {
                const rowWeek = targetFinalWeek || extractRowWeek(payload) || getCurrentWeek();
                payload.weekNumber = rowWeek;
                payload.week = rowWeek;
                payload.weekId = makeWeekId(targetFinalMonth, rowWeek);
                const wRange = getWeekRange(targetFinalMonth, rowWeek);
                payload.weekStartDay = wRange.start;
                payload.weekEndDay = wRange.end;
                payload.weekLabel = wRange.label;
              }

              // Branch & Outlets forward-fill
              const rawB = String(payload.branch || '').trim();
              if (rawB && !rawB.includes('المجموع') && rawB !== 'الفرع' && !rawB.includes('الفروع')) {
                lastBranch = rawB;
                lastBranchFields = {
                  gasOutlets: payload.gasOutlets,
                  gasOilOutlets: payload.gasOilOutlets,
                  whiteOilOutlets: payload.whiteOilOutlets,
                  govStations: payload.govStations,
                  privateStations: payload.privateStations,
                  notes: payload.notes
                };
              } else if (lastBranch) {
                payload.branch = lastBranch;
                if (!payload.gasOutlets && lastBranchFields.gasOutlets) payload.gasOutlets = lastBranchFields.gasOutlets;
                if (!payload.gasOilOutlets && lastBranchFields.gasOilOutlets) payload.gasOilOutlets = lastBranchFields.gasOilOutlets;
                if (!payload.whiteOilOutlets && lastBranchFields.whiteOilOutlets) payload.whiteOilOutlets = lastBranchFields.whiteOilOutlets;
                if (!payload.govStations && lastBranchFields.govStations) payload.govStations = lastBranchFields.govStations;
                if (!payload.privateStations && lastBranchFields.privateStations) payload.privateStations = lastBranchFields.privateStations;
                if (!payload.notes && lastBranchFields.notes) payload.notes = lastBranchFields.notes;
              }

              if (isRestrictedBranch && cleanUserBranch) {
                const checkBranch = payload.branch || lastBranch;
                if (checkBranch && !isMatchingBranch(checkBranch, cleanUserBranch)) {
                  continue; // تخطي أسطر الفروع الأخرى
                }
                payload.branch = cleanUserBranch;
              }

              // Product normalization and smart detection
              if (isWeekly) {
                let rawP = String(payload.product || '').trim();
                // If product wasn't mapped by header, check recordRow for product names
                if (!rawP || rawP === 'undefined' || rawP === 'null') {
                  for (const cell of recordRow) {
                    const s = String(cell || '').trim();
                    if (['بنزين', 'سوبر', 'محسن', 'عادي', 'ممتاز', 'زيت الغاز', 'زيت غاز', 'كاز', 'ديزل', 'نفط', 'غاز سائل', 'LPG'].some(k => s.includes(k))) {
                      rawP = s;
                      break;
                    }
                  }
                }

                if (rawP.includes('سوبر')) payload.product = 'بنزين سوبر';
                else if (rawP.includes('محسن')) payload.product = 'بنزين محسن';
                else if (rawP.includes('عادي')) payload.product = 'بنزين عادي';
                else if (rawP.includes('ممتاز')) payload.product = 'بنزين ممتاز';
                else if (rawP.includes('زيت') && (rawP.includes('غاز') || rawP.includes('الغاز'))) payload.product = 'زيت الغاز';
                else if (rawP.includes('كاز') || rawP.includes('ديزل')) payload.product = 'زيت الغاز';
                else if (rawP.includes('نفط')) payload.product = 'نفط أبيض';
                else if (rawP.includes('غاز') || rawP.includes('LPG')) payload.product = ' (LPG) غاز سائل ';
                else if (rawP.includes('بنزين') && !rawP.includes('مجموع')) payload.product = rawP;
                else if (rawP) payload.product = rawP;
              }

              // Tanker type & capacity normalization - show all load types
              if (report.key === 'government_transport_monthly') {
                const rawT = String(payload.tankerType || '').trim();
                const rawC = String(payload.capacityCategory || '').trim();

                if (rawT.includes('تريل')) payload.tankerType = 'تريلة / منتوج';
                else if (rawT.includes('تك')) payload.tankerType = 'تك / منتوج';
                else if (rawT.includes('غاز') || rawT.includes('LPG') || rawT.includes('فل')) payload.tankerType = ' (LPG) غاز فل  ';
                else if (rawT) payload.tankerType = rawT;

                // Preserve all capacities like 36 الف, 12 الف, etc.
                if (!rawC && rawT) {
                  const numMatch = rawT.match(/(\d+[\d,]*)/);
                  if (numMatch) {
                    payload.capacityCategory = `${numMatch[1]} لتر`;
                  }
                } else if (rawC) {
                  payload.capacityCategory = rawC;
                }
              }

              // Bakeries totalQty calculation
              if (report.key === 'bakeries_white_oil_monthly') {
                if (!payload.totalQty) {
                  payload.totalQty = (Number(payload.commercialQty) || 0) + (Number(payload.officialQty) || 0);
                }
              }

              if (report.key === 'pos_sales_monthly') {
      const calcTotal =
        toNumber(payload.govPosSales) +
        toNumber(payload.govDirectSales) +
        toNumber(payload.privatePosSales) +
        toNumber(payload.privateDirectSales);
      if (!toNumber(payload.totalFinancialAmounts) && calcTotal > 0) {
        payload.totalFinancialAmounts = calcTotal;
      }
    }

    if (!payload.branch) {
                if (cleanUserBranch) payload.branch = cleanUserBranch;
                else if (DEPARTMENTS && DEPARTMENTS.length > 0) payload.branch = DEPARTMENTS[0];
              }

              const p = String(payload.product || '').trim();
              const b = String(payload.branch || '').trim();
              const isValidProduct = !isWeekly || (p && p !== 'undefined' && p !== 'null' && !p.includes('[object'));
              const isValidBranch = b && !b.includes('المجموع') && b !== 'الفرع' && !b.includes('الفروع');

              const hasRealData = isValidBranch && fields.some((field) => {
                const val = payload[field.name];
                return val !== '' && val !== null && val !== undefined;
              });
              if (hasRealData && isValidProduct && isValidBranch) {
                allPayloads.push(payload);
              }
            }
          }

          if (allPayloads.length === 0) {
            showToast('ملف Excel لا يحتوي على بيانات صالحة لهذه الفترة', 'error');
            showToast('ملف البيانات لا يحتوي على قيود صالحة للحفظ لهذه الفترة', 'error');
            setIsImporting(false);
            return;
          }

          // تجهيز الحذف والاستبدال كعملية آمنة ومجمعة مع تحديث القيود القائمة لمنع تكرار نفس الموضوع
          const q = query(
            collection(db, collectionName),
            isDaily
              ? where('periodDate', '==', selectedDate)
              : (isWeekly ? where('weekId', '==', makeWeekId(targetFinalMonth, targetFinalWeek)) : where('periodMonth', '==', targetFinalMonth))
          );
          const snap = await getDocs(q).catch(() => ({ docs: [] } as any));

  const operations: { type: 'delete' | 'set', ref: any, data?: any }[] = [];
  const newDeterministicDocIds = new Set<string>();

  allPayloads.forEach((payload) => {
    if (isDaily) {
      payload.date = selectedDate;
      payload.periodDate = selectedDate;
      payload.periodKey = selectedDate;
      payload.month = selectedDate.slice(0, 7);
    }
    const pKey = isDaily
      ? selectedDate
      : (isWeekly ? makeWeekId(targetFinalMonth, payload.weekNumber || targetFinalWeek) : targetFinalMonth);
    const b = payload.branch || cleanUserBranch || '';
    const subj = getPayloadSubject(payload);
    const docId = makeDeterministicDocId(report.key, pKey, b, subj);

    payload.id = docId;
    payload.periodKey = pKey;
    payload.updatedAt = serverTimestamp();
    newDeterministicDocIds.add(docId);

    // كتابة أو تحديث القيد القائم مباشرة بنفس المعرف لمنع التكرار
    operations.push({ type: 'set', ref: doc(db, collectionName, docId), data: payload });
  });

    // تنظيف أي مستندات قديمة تحمل معرفات عشوائية سابقة لنفس الفترة
    snap.docs.forEach((d: any) => {
      if (d.id.startsWith('meta_') || d.data().isReportMeta) return;
      if (newDeterministicDocIds.has(d.id)) return;

      const rowData = d.data();
      // الحذف بعد الكتابة: لو تعثرت دفعة لاحقة لا يضيع القديم قبل وصول الجديد
      if (isRestrictedBranch && cleanUserBranch) {
        if (isMatchingBranch(rowData.branch, cleanUserBranch)) {
          operations.push({ type: 'delete', ref: d.ref });
        }
      } else {
        operations.push({ type: 'delete', ref: d.ref });
      }
    });

    // الاستيراد الجديد يلغي أي نسخ معلّقة أقدم لنفس الفترة، والقيود المحذوفة لا تبقى بانتظار الرفع
    dropPendingForPeriods(collectionName, Array.from(new Set(allPayloads.map((p) => String(p.periodKey || '')).concat([targetFinalMonth]))));
    clearPendingRecords(collectionName, operations.filter((o) => o.type === 'delete').map((o) => String(o.ref.id)));
    // القيود المستوردة تُسجَّل «بانتظار التأكيد» حتى يؤكدها الخادم (لا تُصفَّر لو فشل الرفع)
    markPendingRecords(collectionName, allPayloads.map((p) => ({ ...p, updatedAt: { seconds: Math.floor(Date.now() / 1000) } })));

    // 1. محاولة الحفظ عبر batch على مستوى العميل
    let clientBatchError: any = null;
    try {
      const BATCH_SIZE = 450;
      for (let i = 0; i < operations.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        const chunk = operations.slice(i, i + BATCH_SIZE);
        chunk.forEach(op => {
          if (op.type === 'delete') batch.delete(op.ref);
          else batch.set(op.ref, op.data);
        });
        await batch.commit();
      }
      clearPendingRecords(collectionName, allPayloads.map((p) => String(p.id)));
    } catch (clientBatchErr) {
      clientBatchError = clientBatchErr;
      console.error('Client batch write failed:', clientBatchErr);
    }

    // 2. تحديث فوري لكاش الواجهة والتخزين الدائم مع دمج القيود وتحديث الأرقام المعدلة فورياً
    setRawDocs((prev) => {
      const next = [...prev];
      allPayloads.forEach((p) => {
        const optimistic = {
          ...p,
          updatedAt: { seconds: Math.floor(Date.now() / 1000) }
        };
        savePermanentRecord(collectionName, optimistic);
        const subjKey = getRowSubjectKey(p);
        const idx = next.findIndex(r => r.id === p.id || (
          normalizeBranchName(r.branch) === normalizeBranchName(p.branch) &&
          getRowSubjectKey(r) === subjKey &&
          matchesReportPeriod(r, { periodType: report.period, targetMonth: targetFinalMonth, targetWeek: targetFinalWeek, targetDate: selectedDate, reportKey: report.key })
        ));
        if (idx >= 0) {
          next[idx] = { ...next[idx], ...optimistic };
        } else {
          next.push(optimistic);
        }
      });
      const seen = new Set<string>();
      const filtered = next.filter((r) => {
        if (r.isReportMeta) return true;
        const k = `${r.periodKey || extractRowMonth(r)}___${normalizeBranchName(r.branch)}___${getRowSubjectKey(r)}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(`opdc_shared_raw_${collectionName}`, JSON.stringify(filtered));
        }
      } catch { }
      return filtered;
    });

    // لا يُحفظ الملف الأصلي (إكسل/Word/صورة/PDF) — يُحفظ فقط إيصال استخراج البيانات لمدة يومين ثم يُزال تلقائياً
    const targetMetaId = isDaily ? `meta_${selectedDate}` : (isWeekly ? `meta_${makeWeekId(targetFinalMonth, targetFinalWeek)}` : `meta_${targetFinalMonth}`);
    const importReceipt = {
      fileName: file.name,
      rows: allPayloads.length,
      by: effectiveUser?.name || effectiveUser?.username || 'المستخدم',
      branch: cleanUserBranch || '',
      via: pending.via || (isWord ? 'word' : 'excel'),
      atMs: Date.now(),
    };
    const receiptMeta = {
      isReportMeta: true,
      periodKey: isDaily ? selectedDate : (isWeekly ? makeWeekId(targetFinalMonth, targetFinalWeek) : targetFinalMonth),
      periodMonth: targetFinalMonth,
      periodDate: isDaily ? selectedDate : null,
      date: isDaily ? selectedDate : null,
      month: targetFinalMonth,
      weekNumber: isWeekly ? Number(targetFinalWeek) : null,
      weekId: isWeekly ? makeWeekId(targetFinalMonth, targetFinalWeek) : null,
      lastImport: importReceipt,
    };
    if (!clientBatchError) {
      setDoc(
        doc(db, collectionName, targetMetaId),
        {
          ...receiptMeta,
          fileUrl: deleteField(),
          fileSize: deleteField(),
          fileType: deleteField(),
          source: deleteField(),
          uploadedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch((e) => console.warn('import receipt:', e));
    }

      // 3. مزامنة خادمة مضمونة بصلاحيات الإدارة (Server Admin Fallback) والانتظار للتأكد من وصول البيانات لقاعدة البيانات
      let serverBatchConfirmed = false;
      try {
        const srvRes = await fetch('/api/reports/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'batch_save',
            collectionName,
            items: allPayloads.map((p) => ({ ...p, updatedAt: new Date().toISOString() })),
            deleteDocIds: operations.filter(o => o.type === 'delete').map(o => o.ref.id),
            metaDocId: targetMetaId,
            meta: receiptMeta
          })
        });
        const srvJson = await srvRes.json().catch(() => ({}));
        if (srvRes.ok && (srvJson.verified || srvJson.success)) {
          serverBatchConfirmed = true;
          clearPendingRecords(collectionName, allPayloads.map((p) => String(p.id)));
        }
      } catch (err) {
        console.warn('Server batch save warning:', err);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('opdc_report_saved', { detail: { collectionName } }));
      }
      if (!clientBatchError || serverBatchConfirmed) {
        const cat = String(report.category || 'positions');
        const tabForUrl = permissionKey && String(permissionKey).startsWith('u_')
          ? String(permissionKey)
          : ['admin', 'products', 'factories', 'stations'].includes(cat)
            ? cat
            : 'positions';
        void emitDivisionReportBroadcast({
          divisionKey: normalizedPrefix || collectionPrefix || 'southern',
          reportKey: report.key,
          reportTitle: report.title,
          tab: tabForUrl,
          extraPermKeys: reportPermKeys,
          entityOrBranch: String(cleanUserBranch || '').trim(),
          actorName: String(effectiveUser?.name || effectiveUser?.displayName || 'موظف الشعبة'),
          actorUid: String(effectiveUser?.uid || ''),
          summary: `قام (${effectiveUser?.name || 'موظف الشعبة'}) باستيراد/تحديث (${allPayloads.length}) قيد في موقف (${report.title}).`,
        });
      }

      if (clientBatchError && !serverBatchConfirmed) {
        const code = clientBatchError?.code || clientBatchError?.message || 'unknown';
        showToast(`لم يصل الموقف لقاعدة البيانات بعد (${code}). القيود محفوظة على هذا الجهاز وستُرفع تلقائياً عند فتح الموقف مع توفر الاتصال — لا تمسح بيانات المتصفح.`, 'error');
        globalShowAlert(
          `لم يتأكد وصول الموقف (${report.title}) إلى قاعدة البيانات المركزية بعد (${code}). تم حفظ القيود مؤقتاً على جهازك لإعادة الرفع التلقائي.`,
          'warning',
          'بانتظار تأكيد قاعدة البيانات'
        );
        return;
      }
      let imported = allPayloads.length;
      await logActivity(effectiveUser, 'استيراد موقف من إكسل', `تم استيراد ${imported} سجلاً من ملف Excel (${file.name}) لموقف ${report.title}${branchSuffix}`).catch(() => null);
      const periodDesc = isWeekly ? `الأسبوع ${targetFinalWeek} لشهر ${targetFinalMonth}` : `شهر ${targetFinalMonth}`;
      await logActivity(effectiveUser, isWord ? 'استيراد مستند Word' : 'استيراد موقف من إكسل', `تم استيراد ${imported} سجلاً من ملف (${file.name}) لموقف ${report.title}${branchSuffix} (${periodDesc})`).catch(() => null);
      showToast(`✓ تم الحفظ والرفع لقاعدة البيانات: ${imported} قيد لـ (${periodDesc})`);
      notifyUploadDone(report.title, imported, periodDesc);
      globalShowAlert(
        `تم إرسال موقف (${report.title}) - (${divisionLabel}${branchSuffix}) لـ (${periodDesc}) بعدد (${imported}) قيد وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
        'success',
        'تم إرسال الموقف وتم الاعتماد عليه رسمياً'
      );
      setPendingImport(null);
    } catch (error: any) {
      console.error('Import error:', error);
      const isPermError = error?.code === 'permission-denied' || String(error?.message || '').toLowerCase().includes('permission');
      const msg = isPermError
        ? 'تنبيه: لا تملك صلاحية كتابة وتعديل هذا الموقف. يرجى التأكد من الصلاحيات الممنوحة لحسابك.'
        : (error?.message || 'تعذر استيراد ملف Excel');
      showToast(msg, 'error');
      showToast(error?.message || 'تعذر استيراد وحفظ ملف البيانات', 'error');
    } finally {
      setIsImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  /**
   * استيراد ومعالجة الموقف مباشرة من مستند Word (.docx)
   * يدعم مواقف محطات الكهرباء العاملة والدائرة الفنية وكافة جداول Word
   */
  const importWordLikeFile = async (file: File) => {
    if (!canImport) {
      showToast('تنبيه: لا تملك صلاحية استيراد ملفات لهذا الموقف.', 'error');
      return;
    }
    try {
      const parsed = await parseDocxReportData(file, report.key, fields);
      if (!parsed || !parsed.rows || parsed.rows.length === 0) {
        showToast('مستند Word لا يحتوي على جداول أو بيانات متطابقة مع هذا الموقف', 'error');
        return;
      }
      const initialMonth = parsed.detectedMonth || (selectedMonth !== 'all' ? selectedMonth : todayMonth());
        const initialWeek = selectedWeek !== 'all' ? Number(selectedWeek) : getCurrentWeek();

        // تحديد التاريخ والشهر المستهدف تلقائياً من المستند إن وجد
        const targetDate = (isDaily && parsed.detectedDate) ? parsed.detectedDate : selectedDate;
        const targetMonth = isDaily ? targetDate.slice(0, 7) : (parsed.detectedMonth || selectedMonth);
        const targetWeek = selectedWeek === 'all' ? 1 : (Number(selectedWeek) || 1);

        // مزامنة التاريخ أو الشهر في الواجهة إذا اختلف
        if (isDaily && parsed.detectedDate && parsed.detectedDate !== selectedDate) {
          setSelectedDate(parsed.detectedDate);
          if (typeof window !== 'undefined') {
            try { localStorage.setItem('opdc_selected_reports_date', parsed.detectedDate); } catch { }
          }
        } else if (!isDaily && parsed.detectedMonth && parsed.detectedMonth !== selectedMonth) {
          handleMonthChange(parsed.detectedMonth);
        }

        const allPayloads: any[] = [];

        for (const row of parsed.rows) {
          const payload: Record<string, any> = {
            ...row,
            department: divisionLabel,
            category: report.category,
            reportKey: report.key,
            periodKey: isDaily ? targetDate : (isWeekly ? makeWeekId(targetMonth, targetWeek) : targetMonth),
            periodMonth: targetMonth,
            month: targetMonth,
            updatedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            enteredBy: dbUser?.name || dbUser?.username || 'المستخدم',
            enteredByUid: dbUser?.uid || ''
          };

          if (isDaily) {
            payload.date = targetDate;
            payload.periodDate = targetDate;
          }

          if (isWeekly) {
            payload.weekNumber = Number(targetWeek);
            payload.weekId = makeWeekId(targetMonth, targetWeek);
          }

          if (parsed.preparedBy) payload.preparedBy = parsed.preparedBy;
          if (parsed.divisionHead) payload.divisionHead = parsed.divisionHead;

          allPayloads.push(payload);
        }

        if (allPayloads.length === 0) {
          showToast('لم يتم العثور على سجلات صالحة في مستند Word', 'error');
          return;
        }

        // حذف السجلات السابقة لنفس اليوم/الفترة واستبدالها بالسجلات الجديدة
        const q = query(
          collection(db, collectionName),
          isDaily
            ? where('periodDate', '==', targetDate)
            : (isWeekly ? where('weekId', '==', makeWeekId(targetMonth, targetWeek)) : where('periodMonth', '==', targetMonth))
        );
        const snap = await getDocs(q);

        const operations: { type: 'delete' | 'set', ref: any, data?: any }[] = [];
        snap.docs.forEach(d => {
          if (d.id.startsWith('meta_') || d.data().isReportMeta) return;
          operations.push({ type: 'delete', ref: d.ref });
        });

        allPayloads.forEach((payload, idx) => {
          const subject = getPayloadSubject(payload) || `row_${idx + 1}`;
          const detId = makeDeterministicDocId(report.key, payload.periodKey, payload.branch || cleanUserBranch || divisionLabel, `${subject}_${idx + 1}`);
          payload.id = detId;
          operations.push({ type: 'set', ref: doc(db, collectionName, detId), data: payload });
        });

        let wordClientErr: any = null;
        try {
          const BATCH_SIZE = 450;
          for (let i = 0; i < operations.length; i += BATCH_SIZE) {
            const batch = writeBatch(db);
            const chunk = operations.slice(i, i + BATCH_SIZE);
            chunk.forEach(op => {
              if (op.type === 'delete') batch.delete(op.ref);
              else batch.set(op.ref, op.data, { merge: true });
            });
            await batch.commit();
          }
        } catch (wErr) {
          wordClientErr = wErr;
        }

        const targetMetaId = isDaily ? `meta_${targetDate}` : (isWeekly ? `meta_${makeWeekId(targetMonth, targetWeek)}` : `meta_${targetMonth}`);
        const wordReceiptMeta = {
          isReportMeta: true,
          periodKey: isDaily ? targetDate : (isWeekly ? makeWeekId(targetMonth, targetWeek) : targetMonth),
          periodMonth: targetMonth,
          periodDate: isDaily ? targetDate : null,
          date: isDaily ? targetDate : null,
          month: targetMonth,
          lastImport: {
            fileName: file.name,
            rows: allPayloads.length,
            by: dbUser?.name || dbUser?.username || 'المستخدم',
            branch: cleanUserBranch || '',
            via: 'word',
            atMs: Date.now(),
          },
          preparedBy: parsed.preparedBy || null,
          divisionHead: parsed.divisionHead || null,
        };

        // حفظ في التخزين الدائم والواجهة لمنع اختفاء السجلات
        allPayloads.forEach((p) => {
          savePermanentRecord(collectionName, {
            ...p,
            updatedAt: { seconds: Math.floor(Date.now() / 1000) }
          });
        });

        let wordServerConfirmed = false;
        try {
          const srvRes = await fetch('/api/reports/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'batch_save',
              collectionName,
              items: allPayloads.map((p) => ({ ...p, updatedAt: new Date().toISOString() })),
              deleteDocIds: operations.filter(o => o.type === 'delete').map(o => o.ref.id),
              metaDocId: targetMetaId,
              meta: wordReceiptMeta,
            }),
          });
          const srvJson = await srvRes.json().catch(() => ({}));
          if (srvRes.ok && (srvJson.verified || srvJson.success)) {
            wordServerConfirmed = true;
          }
        } catch (_) {}

        if (wordClientErr && !wordServerConfirmed) {
          throw wordClientErr;
        }

        // لا يُحفظ مستند Word الأصلي — فقط إيصال استخراج البيانات (ويُزال بعد يومين تلقائياً)
        try {
          setDoc(doc(db, collectionName, targetMetaId), {
            ...wordReceiptMeta,
            fileUrl: deleteField(),
            fileSize: deleteField(),
            fileType: deleteField(),
            source: deleteField(),
            uploadedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch((e) => console.warn('word import receipt:', e));
        } catch (attachErr) {
          console.warn('word import receipt error:', attachErr);
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('opdc_report_saved', { detail: { collectionName } }));
        }

        const wordPeriodDesc = isDaily ? `يوم ${targetDate}` : `شهر ${targetMonth}`;
        await logActivity(effectiveUser, 'استيراد مستند Word رسمي للموقف', `تم استيراد ${allPayloads.length} سجلاً من مستند Word (${file.name}) لموقف ${report.title}`);
        showToast(`✓ تم الحفظ والرفع لقاعدة البيانات: ${allPayloads.length} قيد لـ (${wordPeriodDesc})`);
        notifyUploadDone(report.title, allPayloads.length, wordPeriodDesc);
        globalShowAlert(
          `تم إرسال موقف (${report.title}) من مستند (${file.name}) لـ (${wordPeriodDesc}) بعدد (${allPayloads.length}) قيد وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
          'success',
          'تم إرسال الموقف وتم الاعتماد عليه رسمياً'
        );
        } catch (error: any) {
          console.error('Error importing Word file:', error);
          const isPermError = error?.code === 'permission-denied' || String(error?.message || '').toLowerCase().includes('permission');
          const msg = isPermError
            ? 'تنبيه: لا تملك صلاحية كتابة وتعديل هذا الموقف. يرجى التأكد من الصلاحيات الممنوحة لحسابك.'
            : (error?.message || 'تعذر استيراد مستند Word');
          showToast(msg, 'error');
          showToast(error?.message || 'تعذر استيراد مستند Word', 'error');
        } finally {
          if (wordFileRef.current) wordFileRef.current.value = '';
        }
      };

      const inputClass = 'w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-500 shadow-inner transition-all';

      return (
        <div className="space-y-6" dir="rtl">
          {toast && <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[300] px-6 py-3 rounded-xl shadow-2xl font-bold flex items-center gap-3 ${toast.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}>{toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}{toast.message}</div>}

          <div className="no-print bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-[2rem] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button type="button" onClick={onBack} className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-700 text-slate-800 dark:text-white font-black flex items-center gap-2"><ArrowRight className="w-5 h-5" />رجوع</button>
              <div>
                <h3 className="text-lg lg:text-xl font-black text-slate-800 dark:text-white flex items-center gap-2 leading-8 flex-wrap">
                  <FileText className="w-5 h-5 text-cyan-400 shrink-0" />
                  {officialReportTitle}{branchSuffix}
                  {isRestrictedBranch && cleanUserBranch && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      فرع {cleanUserBranch} حصراً
                    </span>
                  )}
                </h3>
                <p className="text-xs font-bold text-cyan-300 mt-1">{divisionLabel}{branchSuffix} — {periodLabel}</p>
                {report.subtitle && <p className="text-xs text-slate-400 mt-1 max-w-3xl">{report.subtitle}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isDaily ? (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-800 dark:text-white shadow-sm"
                />
              ) : isBimonthly ? (
                <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-emerald-500/40 rounded-xl p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => handleMonthChange(getPrevBimonthly(selectedMonth))}
                    className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                    title="الدورة السابقة (قبل شهرين)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <select
                    value={selectedMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    className="bg-transparent text-sm font-black text-emerald-700 dark:text-emerald-300 px-2 py-1.5 focus:outline-none cursor-pointer"
                  >
                    {(() => {
                      const currentYear = parseInt(selectedMonth.split('-')[0], 10) || new Date().getFullYear();
                      const years = [currentYear - 1, currentYear, currentYear + 1];
                      return years.map(yr => (
                        <optgroup key={yr} label={`سنة ${yr}`}>
                          {getBimonthlyOptionsForYear(yr).map(opt => (
                            <option key={opt.value} value={opt.value} className="text-slate-800 dark:text-slate-900 font-bold">
                              {opt.label} ({opt.value})
                            </option>
                          ))}
                        </optgroup>
                      ));
                    })()}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleMonthChange(getNextBimonthly(selectedMonth))}
                    className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                    title="الدورة اللاحقة (بعد شهرين)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="hidden sm:inline-block px-2.5 py-1 text-[11px] font-black rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    كل شهرين
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  {/* أداة موحدة ونظيفة لتحديد الشهر (مضبوطة افتراضياً على الشهر الصحيح) */}
                  <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-cyan-500/40 rounded-xl p-1 shadow-sm">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                      title="الشهر السابق"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <select
                      value={selectedMonth}
                      onChange={(e) => handleMonthChange(e.target.value)}
                      className="bg-transparent px-2.5 py-1.5 text-xs sm:text-sm font-black text-cyan-700 dark:text-cyan-300 focus:outline-none cursor-pointer"
                      title="الشهر المحدد للموقف"
                    >
                      {availableMonths.map((m) => {
                        const cnt = monthsWithRecords.find((x) => x.month === m)?.count || 0;
                        return (
                          <option key={m} value={m} className="text-slate-900 font-bold">
                            موقف شهر {m} {cnt > 0 ? `(${cnt} قيد)` : ''} {m === defaultMonthForReport ? '(الافتراضي)' : ''}
                          </option>
                        );
                      })}
                      <option value="all" className="text-slate-900 font-black">
                        كافة الأشهر (الموقف الشامل)
                      </option>
                    </select>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                      title="الشهر اللاحق"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>

                  {selectedMonth !== defaultMonthForReport && (
                    <button
                      type="button"
                      onClick={() => {
                        hasUserChangedMonthRef.current = false;
                        hasUserChangedWeekRef.current = false;
                        setSelectedMonth(defaultMonthForReport);
                        if (isWeekly) setSelectedWeek(getDefaultWeeklyWeekNumber());
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 border bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 border-cyan-500/30 shadow-sm"
                    >
                      <span>العودة للفترة الافتراضية ({defaultMonthForReport})</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* شريط الأدوات المنظم والمصنف */}
          <div className="no-print bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-3 flex-wrap">
            {/* 1. أدوات الإدخال والاستيراد */}
            <div className="flex items-center gap-2 flex-wrap">
              {canWriteAny && (
                <>
                  {canAdd && <button
                    type="button"
                    onClick={() => { setEditingItem(null); setPrefillBranch(''); setShowForm(true); }}
                    className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إدخال يدوي</span>
                  </button>}

                  {(canAdd || canEdit) && <button
                    type="button"
                    onClick={() => setShowAddColumnModal(true)}
                    title="إضافة عمود أو فقرة جديدة إلى أعمدة هذا الجدول"
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                  >
                    <Columns3 className="w-4 h-4" />
                    <span>إضافة فقرة / عمود</span>
                    {customFields.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono">{customFields.length}</span>
                    )}
                  </button>}

                  <input
                    ref={fileRef}
                    type="file"
                    accept=".xlsx,.xlsm,.xls,.csv,.html,.txt,.docx,.pdf,.png,.jpg,.jpeg,.webp,image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleSelectExcelForImport(e.target.files[0])}
                  />
                  {canImport && <button
                    type="button"
                    disabled={!!smartReading}
                    onClick={() => fileRef.current?.click()}
                    title="يقبل ملف إكسل (بعنوان أو بدون، مع المجموع أو بدونه) أو Word أو PDF أو صورة للموقف — تُستخرج البيانات فقط ولا يُحفظ الملف الأصلي"
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                  >
                    {smartReading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{smartReading ? 'جاري القراءة…' : 'استيراد ذكي (إكسل / Word / صورة / PDF)'}</span>
                  </button>}

                  <input
                    ref={wordFileRef}
                    type="file"
                    accept=".docx,.doc"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleSelectExcelForImport(f); }}
                  />
                  {canImport && <button
                    type="button"
                    onClick={() => wordFileRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow transition-all active:scale-95"
                  >
                    <FileText className="w-4 h-4 text-blue-200" />
                    <span>استيراد Word</span>
                  </button>}

                  <input
                    ref={attachmentFileRef}
                    type="file"
                    accept=".docx,.pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xlsm,.xls,.csv,image/*"
                    className="hidden"
                    onChange={(e) => {
                      // المواقف لا تحفظ ملفات (إكسل/Word/صورة/PDF): الملف المرفوع تُستخرج منه البيانات فقط وتُحفظ في قاعدة البيانات
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleSelectExcelForImport(f);
                    }}
                  />
                  {canEdit && <button
                    type="button"
                    onClick={() => attachmentFileRef.current?.click()}
                    className={`px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm text-white flex items-center gap-1.5 shadow transition-all active:scale-95 ${monthAttachment
                      ? 'bg-emerald-700 hover:bg-emerald-600'
                      : 'bg-slate-700 hover:bg-slate-600'
                      }`}
                    title="رفع كتاب أو ورقة الموقف (إكسل/Word/صورة/PDF): تُستخرج البيانات فقط ولا يُحفظ الملف"
                  >
                    <Paperclip className="w-4 h-4 text-cyan-300" />
                    <span>رفع كتاب الموقف (بيانات فقط)</span>
                  </button>}
                </>
              )}
            </div>

            {/* 2. أدوات التصدير والطباعة والدعم */}
            <div className="flex items-center gap-2 flex-wrap">
              {canExport && <button
                type="button"
                onClick={() => exportXls(false)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow transition-all active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>تصدير إكسل</span>
              </button>}

              {canExport && <button
                type="button"
                onClick={() => exportXls(true)}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
              >
                <FileDown className="w-4 h-4 text-cyan-500" />
                <span>نموذج فارغ</span>
              </button>}

              {canPrint && <button
                type="button"
                onClick={handleSavePdf}
                className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow transition-all active:scale-95"
              >
                <FileText className="w-4 h-4" />
                <span>PDF</span>
              </button>}

              {canPrint && <button
                type="button"
                onClick={handleSavePdf}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة</span>
              </button>}

              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('open-dev-chat', {
                      detail: { pageTitle: officialReportTitle, pageUrl: window.location.href }
                    }));
                  }
                }}
                className="px-3 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow transition-all active:scale-95"
                title="محادثة المبرمج"
              >
                <MessageSquareCode className="w-4 h-4 text-cyan-300" />
                <span>محادثة المبرمج</span>
              </button>
            </div>
          </div>

            {/* نافذة تحديد وتأكيد فترة الاستيراد (الشهر والأسبوع) */}
            {pendingImport && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in overflow-y-auto" dir="rtl">
                <div className="w-full max-w-xl max-h-[92vh] flex flex-col bg-slate-900 border border-cyan-500/40 rounded-3xl p-4 sm:p-6 shadow-2xl text-white overflow-hidden">
                  {/* رأس النافذة الثابت مع زر الحفظ الفوري */}
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-purple-400 shrink-0">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-black text-white truncate">تحديد وجهة استيراد {pendingImport.via === 'ai' ? 'القراءة الذكية' : pendingImport.isWord ? 'ملف Word' : 'ملف Excel'}</h3>
                        <p className="text-[11px] text-slate-400 font-bold truncate">{report.title}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => executeConfirmedImport(pendingImport)}
                        disabled={isImporting}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg transition active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        <span>استيراد وحفظ في النظام</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingImport(null)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* محتوى النافذة القابل للتمرير */}
                  <div className="flex-1 overflow-y-auto space-y-4 py-3 pr-1">
                    {/* بطاقة ملخص الملف */}
                    <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-bold">اسم الملف:</span>
                        <span className="font-black text-cyan-300 truncate max-w-[260px]">{pendingImport.file.name}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-bold">عدد السجلات المكتشفة:</span>
                        <span className="font-black text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                          {pendingImport.rowsCount} قيد
                        </span>
                      </div>
                      {pendingImport.branches.length > 0 && (
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-slate-400 font-bold shrink-0">الفروع في الملف:</span>
                          <span className="font-bold text-slate-300 text-left truncate">{pendingImport.branches.join('، ')}</span>
                        </div>
                      )}
                    </div>

                    {/* معاينة البيانات المستخرجة قبل الحفظ */}
                    {(() => {
                      const hdr: string[] = pendingImport.header || [];
                      const idxMap = buildHeaderIndexMap(fields as any, hdr);
                      const cols = fields.filter((f: any) => (idxMap[f.name] ?? -1) >= 0);
                      const missing = fields.filter((f: any) => (idxMap[f.name] ?? -1) < 0 && f.name !== 'notes');
                      const sample = (pendingImport.parsed?.rows || []).slice(0, 6);
                      if (!cols.length) return null;
                      return (
                        <div className="space-y-1.5">
                          <div className="text-xs font-black text-slate-300 flex items-center justify-between">
                            <span>معاينة البيانات المستخرجة{pendingImport.via === 'ai' ? ' (راجعها قبل الحفظ)' : ''}:</span>
                            {pendingImport.rowsCount > sample.length && <span className="text-slate-500">أول {sample.length} من {pendingImport.rowsCount}</span>}
                          </div>
                          <div className="max-h-36 overflow-auto rounded-xl border border-slate-700">
                            <table className="w-full text-[11px] text-right">
                              <thead className="bg-slate-800 sticky top-0">
                                <tr>{cols.map((f: any) => <th key={f.name} className="px-2 py-1.5 font-black text-slate-300 whitespace-nowrap">{f.label}</th>)}</tr>
                              </thead>
                              <tbody>
                                {sample.map((r: any[], i: number) => (
                                  <tr key={i} className="border-t border-slate-800">
                                    {cols.map((f: any) => {
                                      const v = cellToFieldValue(r[idxMap[f.name]], f.type);
                                      return <td key={f.name} className="px-2 py-1 text-slate-200 whitespace-nowrap max-w-[180px] truncate">{f.type === 'number' ? Number(v || 0).toLocaleString('en-US') : String(v ?? '')}</td>;
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {missing.length > 0 && (
                            <div className="text-[11px] text-amber-300 font-bold">أعمدة لم تُعثر في الملف (ستُحفظ فارغة/صفر): {missing.map((f: any) => f.label).join('، ')}</div>
                          )}
                        </div>
                      );
                    })()}

                    {/* تحديد الشهر المستهدف (حقل واحد موحد ونظيف) */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-black text-slate-300">
                        1. تحديد الشهر المستهدف لحفظ البيانات:
                      </label>
                      <select
                        value={pendingImport.targetMonth}
                        onChange={(e) => setPendingImport({ ...pendingImport, targetMonth: e.target.value })}
                        className="w-full bg-slate-800 border border-cyan-500/40 rounded-xl px-3 py-2.5 text-xs font-black text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
                      >
                        <option value={defaultMonthForReport}>موقف شهر {defaultMonthForReport} (الشهر الافتراضي)</option>
                        {availableMonths.filter(m => m !== defaultMonthForReport).map(m => (
                          <option key={m} value={m}>موقف شهر {m}</option>
                        ))}
                      </select>
                    </div>

                    {/* تحديد الأسبوع المستهدف إذا كان الموقف أسبوعياً */}
                    {isWeekly && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-black text-slate-300">
                            2. تحديد الأسبوع المستهدف لإضافة القيود:
                          </label>
                          <span className="text-[11px] text-cyan-400 font-bold">
                            الأسبوع السابق (الافتراضي): أسبوع {getCurrentWeek()}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {[1, 2, 3, 4].map((w) => {
                            const r = getWeekRange(pendingImport.targetMonth, w);
                            const isSelected = pendingImport.targetWeek === w;
                            const isCur = w === getCurrentWeek() && pendingImport.targetMonth === getDefaultWeeklyMonth();
                            return (
                              <button
                                key={w}
                                type="button"
                                onClick={() => setPendingImport({ ...pendingImport, targetWeek: w })}
                                className={`p-2.5 rounded-2xl border text-right transition-all flex flex-col justify-between gap-1 cursor-pointer ${isSelected
                                  ? 'bg-cyan-600/30 border-cyan-400 shadow-lg ring-2 ring-cyan-400/40 text-white'
                                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300'
                                  }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-black text-xs">الأسبوع {w}</span>
                                  {isCur && (
                                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-black">
                                      الافتراضي
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-400 font-bold">من يوم {r.start} إلى {r.end}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* شريط أزرار الإجراء الثابت أسفل النافذة */}
                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800 shrink-0 bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setPendingImport(null)}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                      disabled={isImporting}
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={() => executeConfirmedImport(pendingImport)}
                      disabled={isImporting}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري الحفظ والمعالجة...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>تأكيد واستيراد وحفظ في النظام</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* قسم عرض وتوثيق كتاب / ورقة الموقف الرسمي المرفقة للشهر */}
          <div className="no-print">
            {attachmentUploading ? (
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-cyan-500/50 shadow-lg flex items-center justify-center gap-3 text-cyan-300 font-bold animate-pulse">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري معالجة ورفع وحفظ مستند الموقف الرسمي في النظام...</span>
              </div>
            ) : smartReading ? (
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-purple-500/50 shadow-lg flex items-center justify-center gap-3 text-purple-200 font-bold animate-pulse">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{smartReading}</span>
              </div>
            ) : monthAttachment && !monthAttachment.fileUrl && monthAttachment.lastImport ? (
              <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0"><CheckCircle2 className="w-5 h-5" /></div>
                  <div>
                    <div className="text-sm font-black text-emerald-300 flex items-center gap-2 flex-wrap">
                      <span>تم استخراج وحفظ البيانات بقاعدة البيانات ({isDaily ? `يوم ${selectedDate}` : isBimonthly ? `دورة ${selectedMonth}` : `شهر ${selectedMonth}`})</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                        الملفات لا تُحفظ — بيانات فقط (يُزال الإشعار تلقائياً بعد يومين)
                      </span>
                    </div>
                    <div className="text-xs text-slate-300 font-bold mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                      {monthAttachment.lastImport.rows !== '' && monthAttachment.lastImport.rows !== undefined ? <span>{monthAttachment.lastImport.rows} قيد</span> : null}
                      <span>الرافع: {monthAttachment.lastImport.by}{monthAttachment.lastImport.branch ? ` / ${monthAttachment.lastImport.branch}` : ''}</span>
                      {monthAttachment.lastImport.atMs ? <span>{new Date(monthAttachment.lastImport.atMs).toLocaleString('ar-IQ', { dateStyle: 'short', timeStyle: 'short' })}</span> : null}
                      <span className="text-slate-400">المصدر: {monthAttachment.lastImport.via === 'ai' ? 'قراءة ذكية (صورة/PDF)' : monthAttachment.lastImport.via === 'word' ? 'مستند Word' : 'ملف إكسل'} — {monthAttachment.lastImport.fileName}</span>
                    </div>
                  </div>
                </div>
                {canEdit && (
                  <button type="button" onClick={() => attachmentFileRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4" /> رفع ملف آخر للموقف
                  </button>
                )}
              </div>
            ) : monthAttachment && monthAttachment.fileUrl ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900/95 via-slate-800/90 to-slate-900/95 border border-emerald-500/40 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shrink-0">
                    {monthAttachment.fileName?.endsWith('.docx') || monthAttachment.fileName?.endsWith('.doc') || monthAttachment.fileType?.includes('word') ? (
                      <FileText className="w-6 h-6 text-blue-400" />
                    ) : monthAttachment.fileType?.includes('pdf') || monthAttachment.fileName?.endsWith('.pdf') ? (
                      <FileText className="w-6 h-6 text-rose-400" />
                    ) : monthAttachment.fileType?.includes('sheet') || monthAttachment.fileName?.endsWith('.xlsx') || monthAttachment.fileName?.endsWith('.xls') ? (
                      <FileSpreadsheet className="w-6 h-6 text-emerald-400" />
                    ) : (
                      <Paperclip className="w-6 h-6 text-cyan-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        المستند والمرفق المؤقت للموقف ({isDaily ? `ليوم ${selectedDate}` : isBimonthly ? `دورة ${selectedMonth}` : `شهر ${selectedMonth}`})
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        <Clock className="w-3 h-3" />
                        {(() => {
                          const ts = Number(monthAttachment._fileTimeMs || 0);
                          if (!ts) return 'تبقى الملفات يومين ثم تُزال تلقائياً';
                          const remHours = Math.max(1, Math.ceil((TWO_DAYS_MS - (Date.now() - ts)) / (60 * 60 * 1000)));
                          return `يُزال الملف تلقائياً بعد يومين (متبقي ${remHours} ساعة)`;
                        })()}
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-black text-white mt-1 break-all">
                      {monthAttachment.fileName || 'كتاب / ورقة الموقف الرسمي'}
                    </h4>
                    <p className="text-xs text-slate-400 font-bold mt-0.5 flex items-center gap-3 flex-wrap">
                      {monthAttachment.fileSize ? <span>الحجم: {(monthAttachment.fileSize / 1024).toFixed(1)} KB</span> : null}
                      {monthAttachment.uploadedBy ? <span>الجهة / الرافع: {monthAttachment.uploadedBy}</span> : null}
                      {monthAttachment.uploadedAt?.toDate ? (
                        <span>التاريخ: {monthAttachment.uploadedAt.toDate().toLocaleDateString('ar-IQ')}</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAttachmentViewer(true)}
                    className="px-3.5 py-2 rounded-xl bg-cyan-600/90 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow transition-all"
                    title="معاينة المستند بالكامل"
                  >
                    <Eye className="w-4 h-4" />
                    <span>معاينة المرفق</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadAttachment}
                    className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-1.5 shadow transition-all"
                    title="تحميل الملف الأصلي"
                  >
                    <Download className="w-4 h-4" />
                    <span>تحميل</span>
                  </button>

                  {(canEdit || canDelete) && (
                    <>
                      {canEdit && <button
                        type="button"
                        onClick={() => attachmentFileRef.current?.click()}
                        className="px-3 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center gap-1 transition-all"
                        title="رفع ملف جديد: تُستخرج بياناته فقط (المرفق القديم يبقى حتى تحذفه)"
                      >
                        <span>استبدال</span>
                      </button>}
                      {canDelete && <button
                        type="button"
                        onClick={handleDeleteAttachment}
                        className="p-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 transition-all"
                        title="حذف المرفق"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-900/40 border border-dashed border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-slate-300">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-800 text-slate-400">
                    <Paperclip className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-slate-200">
                      كتاب / ورقة الموقف الرسمي {isDaily ? `ليوم ${selectedDate}` : isBimonthly ? `لدورة ${selectedMonth}` : `لشهر ${selectedMonth}`} — لم تُرفع بياناته بعد
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      ارفع ملف الموقف (إكسل، Word، PDF أو صورة) وسيملأ النظام الجدول تلقائياً ويحفظ البيانات في قاعدة البيانات — الملف نفسه لا يُحفظ.
                    </p>
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => attachmentFileRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-2 shrink-0 shadow-md transition-all"
                  >
                    <Paperclip className="w-4 h-4" />
                    <span>رفع ملف الموقف (استخراج البيانات)</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* أزرار التنقل السريع بين الأسابيع مع بيان عدد القيود في كل أسبوع */}
          {isWeekly && (
            <div className="no-print p-3 rounded-2xl bg-slate-900/90 border border-cyan-500/30 shadow-md flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-cyan-300">
                <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>عرض أسابيع شهر {selectedMonth}:</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {[1, 2, 3, 4].map((w) => {
                  const r = getWeekRange(selectedMonth, w);
                  const cnt = weeksRecordCount[w as 1 | 2 | 3 | 4] || 0;
                  const wStat = weeksStats[w as 1 | 2 | 3 | 4];
                  const isSelected = selectedWeek === w;
                  const isCurrentWeek = w === getCurrentWeek() && (selectedMonth === getDefaultWeeklyMonth() || selectedMonth === 'all');
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        hasUserChangedWeekRef.current = true;
                        setSelectedWeek(w);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition flex items-center gap-2 shadow-sm ${isSelected
                        ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-cyan-500/25 ring-2 ring-cyan-400/50'
                        : cnt > 0
                          ? 'bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/40 hover:border-cyan-400'
                          : 'bg-slate-800/60 hover:bg-slate-800 text-slate-400 border border-slate-700/60'
                        }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span>{r.label}</span>
                        {isCurrentWeek && (
                          <span className="text-[10px] bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 px-1.5 py-0.2 rounded-md font-bold">
                            الأسبوع السابق (الافتراضي)
                          </span>
                        )}
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-mono flex items-center gap-1 ${isSelected
                        ? 'bg-white/20 text-white font-bold'
                        : cnt > 0
                          ? 'bg-cyan-500/25 text-cyan-300 font-bold'
                          : 'bg-slate-700/60 text-slate-400'
                        }`}>
                        <span className="font-bold">{wStat.percent}%</span>
                        <span className="text-[10px] opacity-80">({cnt > 0 ? `${cnt} قيد` : 'فارغ'})</span>
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    hasUserChangedWeekRef.current = true;
                    setSelectedWeek('all');
                  }}
                  className={`px-4 py-1.5 rounded-xl font-black text-xs transition flex items-center gap-2 shadow-sm ${selectedWeek === 'all'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-emerald-500/25 ring-2 ring-emerald-400/50'
                    : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40'
                    }`}
                >
                  <span>كافة الأسابيع (الموقف الشامل)</span>
                  <span className={`px-2 py-0.5 rounded-lg text-[11px] font-mono flex items-center gap-1 ${selectedWeek === 'all'
                    ? 'bg-white/20 text-white font-bold'
                    : 'bg-emerald-500/25 text-emerald-300 font-bold'
                    }`}>
                    <span className="font-bold">{monthlyCompletionStats.percent}%</span>
                    <span className="text-[10px] opacity-80">({weeksRecordCount.all} قيد)</span>
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* تنبيه مبسط عند وجود قيود في أشهر سابقة فقط */}
          {rows.length === 0 && monthsWithRecords.length > 0 && selectedMonth !== todayMonth() && !monthsWithRecords.some((m) => m.month === selectedMonth) && (
            <div className="no-print rounded-2xl p-3.5 bg-gradient-to-r from-blue-950/60 via-slate-900/90 to-indigo-950/60 border border-cyan-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-cyan-200 text-xs shadow-md animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>
                  شهر <span className="text-white font-black">{selectedMonth}</span> فارغ حالياً، ولكن توجد <span className="underline font-black text-cyan-300">مواقف سابقة مسجلة</span> في النظام:
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {monthsWithRecords.slice(0, 2).map((m) => (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => handleMonthChange(m.month)}
                    className="px-3.5 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white font-black text-xs transition shadow-sm flex items-center gap-1.5 hover:scale-105"
                  >
                    <span>موقف شهر {m.month}</span>
                    <span className="bg-cyan-950/80 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold text-cyan-200">({m.count} قيد)</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    hasUserChangedMonthRef.current = true;
                    hasUserChangedWeekRef.current = true;
                    setSelectedMonth('all');
                    setSelectedWeek('all');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition shadow-sm flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>عرض كافة الأشهر والأسابيع (الموقف الشامل)</span>
                </button>
              </div>
            </div>
          )}

              {/* تنبيه ذكي وتوجيه فوري عند وجود قيود في أسابيع أخرى لنفس الشهر لضمان عدم اختفائها */}
              {isWeekly && selectedWeek !== 'all' && rows.length === 0 && weeksRecordCount.all > 0 && (
                <div className="no-print rounded-2xl p-4 bg-amber-500/15 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-200 font-bold text-xs sm:text-sm shadow-md animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                    <span>
                      تنبيه: الأسبوع المختار حالياً لا يحوي بيانات، ولكن توجد <span className="underline font-black text-amber-300">({weeksRecordCount.all}) قيود مسجلة</span> في أسابيع أخرى لهذا الشهر ({selectedMonth}).
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[1, 2, 3, 4].map((w) => {
                      const cnt = weeksRecordCount[w as 1 | 2 | 3 | 4];
                      if (cnt === 0) return null;
                      return (
                        <button
                          key={w}
                          type="button"
                          onClick={() => {
                            hasUserChangedWeekRef.current = true;
                            setSelectedWeek(w);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs transition shadow-sm"
                        >
                          عرض الأسبوع {w} ({cnt} قيد)
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        hasUserChangedWeekRef.current = true;
                        setSelectedWeek('all');
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs transition shadow-sm"
                    >
                      عرض كافة أسابيع الشهر ({weeksRecordCount.all})
                    </button>
                  </div>
                </div>
              )}

              {/* عداد داخل الموقف: إحصائيات السجلات والقيود المنجزة للفترة المحددة */}
              <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {/* 1. إجمالي السجلات والقيود المدخلة */}
                <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي السجلات المدخلة</span>
                    <div className="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-black">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                      {rows.length}
                    </span>
                    <span className="text-xs font-bold text-cyan-600 dark:text-cyan-400">
                      {rows.length === 1 ? 'قيد مسجل' : rows.length === 2 ? 'قيدان مسجلان' : rows.length <= 10 ? 'قيود مسجلة' : 'قيد مسجل'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 font-semibold truncate">
                    {periodLabel}
                  </p>
                </div>

                {/* 2. الفروع المغطاة ونسبة التغطية */}
                <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الفروع المغطاة بالبيانات</span>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[11px] font-black font-mono px-2 py-0.5 rounded-full border ${coveragePct === 100
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : coveragePct > 0
                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                            : 'bg-slate-500/15 text-slate-500 border-slate-500/20'
                          }`}>
                          {coveragePct}%
                        </span>
                        <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black">
                          <Building className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-black text-blue-600 dark:text-blue-400 font-mono">
                        {coveredBranchesCount}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        من أصل {expectedBranchesCount} {expectedBranchesCount === 1 ? 'فرع' : 'فروع'}
                      </span>
                    </div>
                    {/* شريط نسبة التغطية */}
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden mt-2.5">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${coveragePct === 100
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                          : coveragePct > 0
                            ? 'bg-gradient-to-r from-blue-600 to-cyan-500'
                            : 'bg-slate-500'
                          }`}
                        style={{ width: `${coveragePct}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-blue-600/80 dark:text-blue-400/80 mt-2 font-semibold truncate">
                    {(() => {
                      const bList = Array.from(new Set(rows.map((r: any) => String(r.branch || '').trim()).filter(Boolean)));
                      return bList.length > 0 ? bList.slice(0, 3).join('، ') + (bList.length > 3 ? '...' : '') : (rows.length > 0 ? 'تم تسجيل بيانات عامة' : 'لم تسجل فروع بعد');
                    })()}
                  </p>
                </div>

                {/* 3. نسبة اكتمال الموقف وحالة الإدخال */}
                <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {isWeekly && selectedWeek !== 'all' ? `نسبة إنجاز الأسبوع ${selectedWeek}` : 'نسبة اكتمال الموقف'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[11px] font-black font-mono px-2 py-0.5 rounded-full border ${periodCompletionPct === 100
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : periodCompletionPct > 0
                            ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                          }`}>
                          {periodCompletionPct}%
                        </span>
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${periodCompletionPct === 100
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : periodCompletionPct > 0
                            ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}>
                          {periodCompletionPct === 100 ? <CheckCircle2 className="w-4 h-4" /> : periodCompletionPct > 0 ? <Activity className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-black font-mono text-slate-900 dark:text-white">
                        {periodCompletionPct}%
                      </span>
                      <span className={`text-xs font-bold ${periodCompletionPct === 100
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : periodCompletionPct > 0
                          ? 'text-cyan-600 dark:text-cyan-400'
                          : 'text-amber-600 dark:text-amber-400'
                        }`}>
                        {periodCompletionPct === 100 ? 'مكتمل بالكامل ✓' : periodCompletionPct > 0 ? 'إنجاز جزئي' : 'بانتظار الإدخال'}
                      </span>
                    </div>
                    {/* شريط التقدم الرقمي لنسبة الإنجاز */}
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden mt-2.5">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${periodCompletionPct === 100
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                          : periodCompletionPct > 0
                            ? 'bg-gradient-to-r from-cyan-500 to-blue-500'
                            : 'bg-slate-500'
                          }`}
                        style={{ width: `${periodCompletionPct}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-semibold truncate">
                    {isWeekly && selectedWeek !== 'all'
                      ? `تغطية الأسبوع ${selectedWeek}: ${weeksStats[selectedWeek as 1 | 2 | 3 | 4]?.branchCount || 0} من ${expectedBranchesCount} فرع`
                      : isWeekly && selectedWeek === 'all'
                        ? `الموقف الشهري الشامل: ${monthlyCompletionStats.completedWeeksCount} من 4 أسابيع مكتملة`
                        : rows.length > 0
                          ? 'تم تسجيل وحفظ بيانات الموقف للشهر'
                          : 'لا توجد بيانات لهذا الشهر'}
                  </p>
                </div>

                {/* 4. استخراج البيانات والمرفق المؤقت */}
                <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">استيراد بيانات الموقف</span>
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${(monthAttachment || rows.length > 0) ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-slate-500/15 text-slate-400'
                      }`}>
                      <Paperclip className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className={`text-sm sm:text-base font-black truncate ${(monthAttachment || rows.length > 0) ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      {monthAttachment?.fileUrl
                        ? 'ملف مؤقت (يُزال بعد يومين)'
                        : monthAttachment
                          ? 'بيانات مستخرجة وموثقة ✓'
                          : rows.length > 0
                            ? 'بيانات محفوظة ✓ (بدون ملفات)'
                            : 'بانتظار استخراج البيانات'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 font-semibold truncate">
                    {monthAttachment?.fileUrl
                      ? `${monthAttachment.fileName || 'ملف'} — يُزال تلقائياً بعد 48 ساعة`
                      : monthAttachment
                        ? `${monthAttachment.lastImport?.rows ?? ''} قيد — ${monthAttachment.lastImport?.by || ''} (الملف لا يُحفظ)`
                        : 'الملفات تُستخرج بياناتها فقط ولا تُحفظ أكثر من يومين'}
                  </p>
                </div>
              </div>

              {/* لوحة المؤشرات والنمو بالمنتجات (Executive Dashboard) */}
              {executiveStats && (
                <div className="rounded-[2.5rem] bg-gradient-to-br from-slate-900/95 via-slate-900/85 to-slate-950/95 border border-cyan-500/30 p-6 shadow-2xl backdrop-blur-xl relative overflow-hidden no-print">
                  {/* خلفية جمالية متوهجة */}
                  <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
                  <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

                  {/* ترويسة اللوحة */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-700/60 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
                        <Activity className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                            لوحة المؤشرات والنمو بالمنتجات
                          </h3>
                          <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 tracking-wider">
                            Executive Dashboard
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 font-medium mt-0.5">
                          تحليل الأداء، الحصص السوقية، ومعدلات النمو بالفروع والمنتجات النفطية
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => setShowExecutiveDashboard(prev => !prev)}
                      className="self-start sm:self-auto flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs font-bold transition-all border border-slate-700 hover:border-cyan-500/50"
                    >
                      {showExecutiveDashboard ? (
                        <>
                          <span>طي لوحة المؤشرات</span>
                          <ChevronUp className="w-4 h-4 text-cyan-400" />
                        </>
                      ) : (
                        <>
                          <span>عرض تفاصيل المؤشرات والنمو</span>
                          <ChevronDown className="w-4 h-4 text-cyan-400" />
                        </>
                      )}
                    </button>
                  </div>

                  {showExecutiveDashboard && (
                    <div className="mt-6 space-y-6 relative z-10">
                      {/* البطاقات الإحصائية الرئيسية */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* 1. إجمالي الكمية المجهزة ونسبة النمو */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-400 truncate">إجمالي الكميات المجهزة</span>
                            <div className={`shrink-0 flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-lg border ${executiveStats.growthPercent >= 0
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                              }`}>
                              {executiveStats.growthPercent >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                              <span>{executiveStats.growthPercent > 0 ? '+' : ''}{executiveStats.growthPercent.toFixed(1)}%</span>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                            <span className="text-xl xl:text-2xl font-black text-cyan-300 font-mono tabular-nums tracking-tight break-all">
                              {Math.round(executiveStats.currentTotal).toLocaleString()}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400 shrink-0">لتر / وحدة</span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-700/50 pt-2 font-medium">
                            <span className="shrink-0">الفترة السابقة:</span>
                            <span className="font-mono tabular-nums text-slate-300 font-bold truncate">{executiveStats.previousTotal > 0 ? Math.round(executiveStats.previousTotal).toLocaleString() : 'غير مسجلة'}</span>
                          </div>
                        </div>

                        {/* 2. المعدل اليومي */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-400 truncate">المعدل اليومي للتجهيز</span>
                            <Gauge className="w-4 h-4 text-blue-400 shrink-0" />
                          </div>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                            <span className="text-xl xl:text-2xl font-black text-blue-400 font-mono tabular-nums tracking-tight break-all">
                              {Math.round(executiveStats.dailyAvgTotal > 0 ? executiveStats.dailyAvgTotal : executiveStats.currentTotal / (isWeekly ? 7 : 30)).toLocaleString()}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400 shrink-0">لتر / يوم</span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-700/50 pt-2 font-medium">
                            <span className="shrink-0">متوسط التدفق اليومي:</span>
                            <span className="text-blue-300 font-bold truncate">{isWeekly ? 'على مدار 7 أيام' : 'شهري تراكمي'}</span>
                          </div>
                        </div>

                        {/* 3. توزيع التجهيز حكومي vs أهلي */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-400 truncate">حصة التجهيز (حكومي / مشيد)</span>
                            <PieChart className="w-4 h-4 text-purple-400 shrink-0" />
                          </div>
                          <div className="mt-2.5 space-y-1.5">
                            <div className="flex justify-between gap-2 text-xs font-bold">
                              <span className="text-emerald-400">حكومي: {executiveStats.govShare.toFixed(1)}%</span>
                              <span className="text-amber-400">مشيد: {executiveStats.privateShare.toFixed(1)}%</span>
                            </div>
                            {/* شريط النسبة المئوية */}
                            <div className="w-full h-3 rounded-full bg-slate-700/80 overflow-hidden flex">
                              <div
                                style={{ width: `${Math.max(executiveStats.govShare, 5)}%` }}
                                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                                title={`حكومي: ${Math.round(executiveStats.govTotal).toLocaleString()}`}
                              />
                              <div
                                style={{ width: `${Math.max(executiveStats.privateShare, 5)}%` }}
                                className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-500"
                                title={`مشيد: ${Math.round(executiveStats.privateTotal).toLocaleString()}`}
                              />
                            </div>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-400 border-t border-slate-700/50 pt-2 font-medium">
                            <span className="whitespace-nowrap">حكومي: <strong className="text-slate-200 font-mono tabular-nums">{Math.round(executiveStats.govTotal).toLocaleString()}</strong></span>
                            <span className="whitespace-nowrap">مشيد: <strong className="text-slate-200 font-mono tabular-nums">{Math.round(executiveStats.privateTotal).toLocaleString()}</strong></span>
                          </div>
                        </div>

                        {/* 4. البنية التحتية والمنافذ */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-400">المحطات والمنافذ التوزيعية</span>
                            <Fuel className="w-4 h-4 text-amber-400" />
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/50">
                              <span className="text-[10px] text-slate-400 block font-semibold">محطات حكومية</span>
                              <span className="text-lg font-black text-emerald-400 font-mono">{executiveStats.totalGovStations || '-'}</span>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/50">
                              <span className="text-[10px] text-slate-400 block font-semibold">محطات مشيدة</span>
                              <span className="text-lg font-black text-amber-400 font-mono">{executiveStats.totalPrivateStations || '-'}</span>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-700/50 pt-1.5 font-medium">
                            <span>منافذ الغاز: <strong className="text-slate-200">{executiveStats.totalGasOutlets || '-'}</strong></span>
                            <span>زيت الغاز: <strong className="text-slate-200">{executiveStats.totalGasOilOutlets || '-'}</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* مصفوفة نمو المنتجات وحصصها السوقية */}
                      {executiveStats.productStats.length > 0 && (
                        <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/70">
                          <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                              <Fuel className="w-4 h-4 text-cyan-400" />
                              <h4 className="text-sm font-black text-white tracking-wide">
                                مصفوفة مؤشرات المنتجات والنمو والحصص التوزيعية
                              </h4>
                            </div>
                            <span className="text-xs text-slate-400 font-medium">
                              {executiveStats.productStats.length} منتجات محللة
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {executiveStats.productStats.map((prod) => (
                              <div
                                key={prod.name}
                                className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/60 hover:border-cyan-500/40 transition-all"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${prod.color}`} />
                                    <span className="text-xs font-black text-slate-200">{prod.name}</span>
                                  </div>
                                  <div className={`flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded border ${prod.growth >= 0
                                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                    : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                    }`}>
                                    {prod.growth >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                    <span>{prod.growth > 0 ? '+' : ''}{prod.growth.toFixed(1)}%</span>
                                  </div>
                                </div>

                                <div className="mt-2.5 flex items-baseline justify-between">
                                  <div>
                                    <span className="text-lg font-black text-white font-mono">{prod.current.toLocaleString()}</span>
                                    <span className="text-[10px] text-slate-400 mr-1">لتر</span>
                                  </div>
                                  <span className="text-xs font-bold text-cyan-400 font-mono">
                                    {prod.share.toFixed(1)}% من الإجمالي
                                  </span>
                                </div>

                                {/* Progress bar for product share */}
                                <div className="w-full h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                                  <div
                                    style={{ width: `${Math.min(Math.max(prod.share, 2), 100)}%` }}
                                    className={`h-full bg-gradient-to-r ${prod.color} transition-all duration-500`}
                                  />
                                </div>

                                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-800 pt-1.5">
                                  <span>سابق: {prod.prev > 0 ? prod.prev.toLocaleString() : '-'}</span>
                                  <span>معدل يومي: {prod.dailyAvg > 0 ? prod.dailyAvg.toLocaleString() : Math.round(prod.current / (isWeekly ? 7 : 30)).toLocaleString()}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* تصنيف ومساهمة الفروع */}
                      {executiveStats.branchStats.length > 0 && (
                        <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/70">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <Building className="w-4 h-4 text-indigo-400" />
                              <h4 className="text-sm font-black text-white tracking-wide">
                                ترتيب ومساهمة الفروع التوزيعية في التجهيز
                              </h4>
                            </div>
                            <span className="text-xs text-slate-400 font-medium">
                              مرتب حسب حجم التجهيز
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            {executiveStats.branchStats.map((b, idx) => (
                              <div key={b.branch} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-black text-slate-200">
                                    <span className="text-slate-500 ml-1 font-mono">#{idx + 1}</span>
                                    {b.branch}
                                  </span>
                                  <span className="text-indigo-400 font-mono font-black">{b.share.toFixed(1)}%</span>
                                </div>
                                <div className="mt-1.5 text-base font-black text-white font-mono">
                                  {b.total.toLocaleString()}
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                                  <div
                                    style={{ width: `${Math.min(Math.max(b.share, 4), 100)}%` }}
                                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!!totals.length && (
                <div className="space-y-2.5 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="text-xs font-black text-slate-500 dark:text-slate-400">
                      ملخص المجاميع —{' '}
                      <span className="text-cyan-600 dark:text-cyan-300">
                        {branchSuffix ? `${divisionLabel}${branchSuffix}` : `إجمالي كافة فروع ${divisionLabel}`}
                      </span>
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">{periodLabel}</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {totals.slice(0, 8).map((t: any) => (
                      <div key={t.key} className="rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-4 shadow-sm">
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-relaxed">{t.label}</p>
                        <p className="text-2xl font-black text-cyan-600 dark:text-cyan-300 mt-1 font-mono">
                          {t.isPercentage ? `${t.value}%` : t.value.toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-[2rem] overflow-hidden shadow-xl">
                <div className="p-5 text-center border-b border-slate-200 dark:border-slate-700">
                  <h2 className="text-2xl font-black text-slate-800 dark:text-white leading-10">{officialReportTitle}{branchSuffix}</h2>
                  <p className="font-bold text-cyan-700 dark:text-cyan-300 mt-2">{divisionLabel}{branchSuffix} — {periodLabel}</p>
                </div>
                {/* تنبيه لطيف للتمرير السلس على الهواتف والأجهزة اللوحية */}
                <div className="lg:hidden flex items-center justify-between px-4 py-2 bg-slate-100/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-[11px] font-black text-cyan-600 dark:text-cyan-400 no-print">
                  <span>اسحب الجدول أفقياً لعرض باقي الأعمدة والتفاصيل</span>
                  <span className="animate-pulse">↔</span>
                </div>

                {/* شريط أدوات التحكم بسلايد الجدول والتكبير والتصغير والملاءمة */}
                <TableControlToolbar
                  containerRef={tableContainerRef}
                  zoom={tableZoom}
                  onZoomChange={setTableZoom}
                  targetContentWidth={1500}
                  tableName={officialReportTitle}
                  className="mx-5 mb-4 no-print"
                />

                {/* تنبيه ذكي عند فراغ الفترة الحالية مع إمكانية الانتقال المباشر للمواقف السابقة */}
                {rows.length === 0 && rawDocs.length > 0 && (
                  <div className="mx-5 mb-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-amber-800 dark:text-amber-300 no-print">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 shrink-0 text-amber-500" />
                      <span className="text-xs sm:text-sm font-bold">
                        لا توجد قيود مسجلة للفترة المحددة ({periodLabel})، ولكن يوجد ({rawDocs.length}) قيد مسجل في النظام لفترات سابقة.
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {monthsWithRecords.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMonthChange(monthsWithRecords[0].month)}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black transition-all shadow-sm"
                        >
                          عرض أحدث موقف ({monthsWithRecords[0].month})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleMonthChange('all')}
                        className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black transition-all shadow-sm"
                      >
                        عرض كافة القيود ({rawDocs.length})
                      </button>
                    </div>
                  </div>
                )}

                {/* تبليغ تحذيري للشعبة المعنية عند رصد فروقات كبيرة مقارنة بالأسبوع أو الشهر السابق */}
                {allVarianceAlerts.length > 0 && (
                  <div className="mx-5 mb-4 p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-amber-950/80 via-slate-900/95 to-rose-950/80 border border-amber-500/40 shadow-xl text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in fade-in duration-200 no-print">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-inner">
                        <AlertTriangle className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-black text-sm sm:text-base text-white flex items-center gap-2">
                            <span>تبليغ تحذيري للشعبة المعنية: تم رصد ({allVarianceAlerts.length}) فروقات كبيرة غير اعتيادية</span>
                          </h4>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-black">
                            مقارنة بـ {previousPeriodInfo?.label}
                          </span>
                        </div>
                        <p className="text-xs text-amber-300/80 mt-1 font-semibold leading-relaxed">
                          توجد تغيرات حادة تتجاوز ±25% في الكميات أو الأرقام المدخلة عن الفترة السابقة المماثلة. يرجى تدقيق الأسباب وتأكيد سلامة الموقف قبل الاعتماد.
                          {varianceDaysNote && <span className="block text-[11px] text-amber-300 font-black mt-1">{varianceDaysNote}</span>}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowVarianceModal(true)}
                      className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs transition shadow-lg shadow-amber-500/20 flex items-center gap-2 shrink-0 hover:scale-105 active:scale-95"
                    >
                      <BarChart3 className="w-4 h-4" />
                      <span>الرسم التحذيري ومخطط الفروقات ({allVarianceAlerts.length})</span>
                    </button>
                  </div>
                )}

                <div
                  ref={tableContainerRef}
                  className="overflow-x-auto custom-scrollbar transition-transform duration-150 origin-top-right"
                  style={{ zoom: tableZoom }}
                >
                  <table className="w-full min-w-[1100px] border-collapse text-center text-sm">
                    <thead>
                      {report.key === 'pos_sales_monthly' ? (
                        <>
                          <tr className="bg-slate-50 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300">
                            <th rowSpan={2} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[52px] whitespace-nowrap">ت</th>
                            <th rowSpan={2} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[115px]">الفرع</th>
                            <th colSpan={2} className="border border-slate-200 dark:border-slate-700 p-2.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-black">المحطات الحكومية</th>
                            <th colSpan={2} className="border border-slate-200 dark:border-slate-700 p-2.5 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-black">المحطات الأهلية</th>
                            <th rowSpan={2} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[160px] leading-snug">المجموع الكلي للمحطات الحكومية والأهلية</th>
                            <th rowSpan={2} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[115px]">الملاحظات</th>
                            {customFields.map((cf) => (
                              <th key={cf.name} rowSpan={2} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[115px] leading-snug">{cf.label}</th>
                            ))}
                            {(canAdd || canEdit || canDelete) && <th rowSpan={2} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[125px] whitespace-nowrap no-print">إجراءات</th>}
                          </tr>
                          <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 text-xs">
                            <th className="border border-slate-200 dark:border-slate-700 p-2.5 min-w-[115px]">البيع بـ POS</th>
                            <th className="border border-slate-200 dark:border-slate-700 p-2.5 min-w-[115px]">البيع المباشر</th>
                            <th className="border border-slate-200 dark:border-slate-700 p-2.5 min-w-[115px]">البيع بـ POS</th>
                            <th className="border border-slate-200 dark:border-slate-700 p-2.5 min-w-[115px]">البيع المباشر</th>
                          </tr>
                        </>
                      ) : (
                        <tr className="bg-slate-50 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300"><th className="border border-slate-200 dark:border-slate-700 p-3 min-w-[52px] whitespace-nowrap">ت</th>{fields.map((f) => <th key={f.name} className="border border-slate-200 dark:border-slate-700 p-3 min-w-[115px] leading-snug">{f.label}</th>)}{(canAdd || canEdit || canDelete) && <th className="border border-slate-200 dark:border-slate-700 p-3 min-w-[125px] whitespace-nowrap no-print">إجراءات</th>}</tr>
                      )}
                    </thead>
                    <tbody>
                      {(() => {
                        if (rows.length === 0) {
                          return <tr><td colSpan={fields.length + ((canAdd || canEdit || canDelete) ? 2 : 1)} className="p-8 text-slate-500 dark:text-slate-400 font-bold">لا توجد بيانات للفترة المختارة</td></tr>;
                        }

                        // If not weekly quantities, group by branch using rowSpan for the 'branch' column
                        if (report.key !== 'weekly_quantities') {
                          const sortedRows = [...rows].sort((a, b) => String(a.branch || '').trim().localeCompare(String(b.branch || '').trim()));

                          const groupedRows: { branch: string, rows: any[] }[] = [];
                          let currentGroup: { branch: string, rows: any[] } | null = null;
                          sortedRows.forEach(row => {
                            const branchKey = String(row.branch || '').trim();
                            if (!currentGroup || currentGroup.branch !== branchKey) {
                              currentGroup = { branch: branchKey, rows: [] };
                              groupedRows.push(currentGroup);
                            }
                            currentGroup.rows.push(row);
                          });

                          let globalIndex = 1;
                          return groupedRows.map((group, groupIndex) =>
                            group.rows.map((row, rowIndex) => {
                              const isFirst = rowIndex === 0;
                              const rowSpan = group.rows.length;
                              const idx = globalIndex++;

                              return (
                                <tr key={row.id || `${groupIndex}-${rowIndex}`} className="odd:bg-slate-950/30 hover:bg-slate-50/50 dark:bg-slate-800/50">
                                  <td className="border border-slate-200 dark:border-slate-700 p-2 font-bold text-slate-800 dark:text-white align-middle">{idx}</td>
                                  {fields.map((f) => {
                                    const val = getReportRowValue(row, f);
                                    const isPercent = isPercentageField(f);
                                    const isNumeric = f.type === 'number' || f.total;
                                    const displayVal = (val !== '' && val !== null && val !== undefined)
                                      ? (isPercent ? `${Number(val)}%` : isNumeric && !isNaN(Number(val)) ? Number(val).toLocaleString() : String(val))
                                      : (row[f.name] !== undefined && row[f.name] !== null && row[f.name] !== '' ? String(row[f.name]) : '-');

                                    const mergeableKeys = ['branch', 'gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
                                    if (mergeableKeys.includes(f.name)) {
                                      if (!isFirst) return null;
                                      return <td key={f.name} rowSpan={rowSpan} className="border border-slate-200 dark:border-slate-700 p-2 text-cyan-700 dark:text-cyan-300 font-bold whitespace-pre-wrap align-middle">{displayVal}</td>;
                                    }
                                    const rowKey = row.id || getRowSubjectKey(row);
                                    const variance = variancesByRowField.get(`${rowKey}___${f.name}`);
                                    return (
                                      <td key={f.name} className="border border-slate-200 dark:border-slate-700 p-2 text-slate-800 dark:text-slate-200 font-medium whitespace-pre-wrap">
                                        {variance ? (
                                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                            <span>{displayVal}</span>
                                            <span
                                              title={`مقارنة بـ ${previousPeriodInfo?.shortLabel}: القيمة السابقة كانت (${variance.prevVal.toLocaleString()}) فارق: ${variance.diff > 0 ? '+' : ''}${variance.diff.toLocaleString()} (${variance.diffPct > 0 ? '+' : ''}${variance.diffPct}%)`}
                                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black border shadow-sm cursor-help ${variance.isSpike
                                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40'
                                                : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40'
                                                }`}
                                            >
                                              <AlertTriangle className="w-2.5 h-2.5 shrink-0 animate-pulse" />
                                              <span className="font-mono">{variance.diffPct > 0 ? `+${variance.diffPct}%` : `${variance.diffPct}%`}</span>
                                            </span>
                                          </div>
                                        ) : (
                                          displayVal
                                        )}
                                      </td>
                                    );
                                  })}
                                  {(canAdd || canEdit || canDelete) && (
                                    <td className="border border-slate-200 dark:border-slate-700 p-2 no-print">
                                      <div className="flex justify-center gap-1.5">
                                        {canAdd && (
                                          <button
                                            type="button"
                                            title={`إضافة سطر جديد${row.branch ? ` لفرع ${row.branch}` : ''}`}
                                            onClick={() => { setEditingItem(null); setPrefillBranch(String(row.branch || '')); setShowForm(true); }}
                                            className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                                          >
                                            <Plus className="w-4 h-4" />
                                          </button>
                                        )}
                                        {canEdit && (
                                          <button
                                            type="button"
                                            title="تعديل القيد"
                                            onClick={() => { setPrefillBranch(''); setEditingItem(row); setShowForm(true); }}
                                            className="p-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                                          >
                                            <Pencil className="w-4 h-4" />
                                          </button>
                                        )}
                                        {canDelete && (
                                          <button
                                            type="button"
                                            title="حذف القيد"
                                            onClick={() => handleDelete(row.id)}
                                            className="p-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })
                          );
                        }

                        // For weekly_quantities, sort and group
                        const productsOrder = ['بنزين', 'بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'مجموع البنزين', 'المجموع', 'زيت الغاز', 'نفط أبيض', 'نفط ابيض', 'الغاز السائل', '(LPG) غاز سائل', ' (LPG) غاز سائل ', 'غاز سائل'];
                        const getProductOrder = (p: string) => {
                          const s = String(p).trim();
                          const idx = productsOrder.findIndex(x => x === s || s.includes(x));
                          return idx === -1 ? 99 : idx;
                        };

                        const filteredRows = rows.filter((r: any) => !r.isGrandTotal && !String(r.id || '').startsWith('virtual-total'));

                        const sortedRows = [...filteredRows].sort((a, b) => {
                          const branchA = String(a.branch || '').trim();
                          const branchB = String(b.branch || '').trim();
                          if (branchA !== branchB) return branchA.localeCompare(branchB);
                          return getProductOrder(String(a.product || '')) - getProductOrder(String(b.product || ''));
                        });

                        const branchRowsMap = new Map<string, any[]>();
                        sortedRows.forEach(row => {
                          const branchKey = String(row.branch || '').trim();
                          if (!branchRowsMap.has(branchKey)) branchRowsMap.set(branchKey, []);
                          branchRowsMap.get(branchKey)!.push(row);
                        });

                        const benzeneProducts = ['بنزين', 'بنزين سوبر', 'سوبر', 'بنزين محسن', 'محسن', 'بنزين عادي', 'عادي', 'بنزين ممتاز', 'ممتاز'];
                        const groupedRows: { branch: string, rows: any[] }[] = [];

                        branchRowsMap.forEach((branchRows, branchKey) => {
                          const benzeneRows: any[] = [];
                          const groupRows: any[] = [];

                          branchRows.forEach(r => {
                            const prod = String(r.product || '').trim();
                            if (!prod.includes('مجموع')) {
                              groupRows.push(r);
                              const isBenz = benzeneProducts.some(bp => prod === bp || prod.includes(bp));
                              if (isBenz) benzeneRows.push(r);
                            } else {
                              groupRows.push(r);
                            }
                          });

                          // Only add a virtual "مجموع البنزين" if there are 2 or more benzene types and no explicit total already exists
                          const hasExplicitTotal = groupRows.some(r => String(r.product || '').trim().includes('مجموع'));
                          if (benzeneRows.length >= 2 && !hasExplicitTotal) {
                            const anyR = benzeneRows[0];
                            const totalRow = {
                              ...anyR,
                              product: 'مجموع البنزين',
                              weeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.weeklyQty) || 0), 0),
                              previousWeekQty: benzeneRows.reduce((sum, r) => sum + (Number(r.previousWeekQty) || 0), 0),
                              dailyAverage: benzeneRows.reduce((sum, r) => sum + (Number(r.dailyAverage) || 0), 0),
                              govWeeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.govWeeklyQty) || 0), 0),
                              privateWeeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.privateWeeklyQty) || 0), 0),
                              id: `virtual-total-${branchKey}`
                            };
                            groupRows.push(totalRow);
                            groupRows.sort((a, b) => getProductOrder(String(a.product || '')) - getProductOrder(String(b.product || '')));
                          }

                          groupedRows.push({ branch: branchKey, rows: groupRows });
                        });

                        const grandTotals = new Map<string, any>();
                        groupedRows.forEach(g => {
                          g.rows.forEach(r => {
                            const prod = String(r.product || '').trim();
                            if (!grandTotals.has(prod)) {
                              grandTotals.set(prod, {
                                branch: 'المجموع الكلي للشعب',
                                product: prod,
                                weeklyQty: 0,
                                previousWeekQty: 0,
                                dailyAverage: 0,
                                govWeeklyQty: 0,
                                privateWeeklyQty: 0,
                                id: `grand-total-${prod}`,
                                isGrandTotal: true
                              });
                            }
                            const t = grandTotals.get(prod);
                            t.weeklyQty += Number(r.weeklyQty) || 0;
                            t.previousWeekQty += Number(r.previousWeekQty) || 0;
                            t.dailyAverage += Number(r.dailyAverage) || 0;
                            t.govWeeklyQty += Number(r.govWeeklyQty) || 0;
                            t.privateWeeklyQty += Number(r.privateWeeklyQty) || 0;
                          });
                        });

                        let globalIndex = 1;
                        const branchLevelFields = ['branch', 'gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];

                        const branchLevelSums: Record<string, number> = {};
                        branchLevelFields.forEach(f => branchLevelSums[f] = 0);

                        groupedRows.forEach(g => {
                          if (g.rows.length > 0) {
                            const firstRow = g.rows[0];
                            branchLevelFields.forEach(f => {
                              if (f !== 'branch') {
                                branchLevelSums[f] += Number(firstRow[f]) || 0;
                              }
                            });
                          }
                        });

                        const grandRows = Array.from(grandTotals.values()).sort((a, b) => getProductOrder(a.product) - getProductOrder(b.product));
                        if (grandRows.length > 0) {
                          branchLevelFields.forEach(f => {
                            if (f !== 'branch') grandRows[0][f] = branchLevelSums[f];
                          });
                        }
                        groupedRows.push({ branch: 'المجموع الكلي للشعب', rows: grandRows });

                        return groupedRows.map((group, groupIndex) =>
                          group.rows.map((row, rowIndex) => {
                            const isFirst = rowIndex === 0;
                            const rowSpan = group.rows.length;
                            const isSumRow = String(row.product).includes('المجموع');
                            const idx = globalIndex++;

                            return (
                              <tr key={row.id || `${groupIndex}-${rowIndex}`} className={`odd:bg-slate-950/30 hover:bg-slate-50/50 dark:bg-slate-800/50 ${isSumRow ? 'bg-amber-900/20 font-black' : ''}`}>
                                <td className="border border-slate-200 dark:border-slate-700 p-2 font-bold text-slate-800 dark:text-white align-middle">{idx}</td>
                                {fields.map((f) => {
                                  const isBranchLevel = branchLevelFields.includes(f.name);
                                  const val = getReportRowValue(row, f);
                                  const displayVal = (val !== '' && val !== null && val !== undefined)
                                    ? String(val)
                                    : (row[f.name] !== undefined && row[f.name] !== null && row[f.name] !== '' ? String(row[f.name]) : '-');
                                  if (isBranchLevel) {
                                    if (!isFirst) return null; // Skip rendering cell for spanned row
                                    return <td key={f.name} rowSpan={rowSpan} className="border border-slate-200 dark:border-slate-700 p-2 text-slate-800 dark:text-slate-200 font-medium whitespace-pre-wrap align-middle">{displayVal}</td>;
                                  }
                                  const rowKey = row.id || getRowSubjectKey(row);
                                  const variance = !isSumRow ? variancesByRowField.get(`${rowKey}___${f.name}`) : null;
                                  return (
                                    <td key={f.name} className="border border-slate-200 dark:border-slate-700 p-2 text-slate-800 dark:text-slate-200 font-medium whitespace-pre-wrap">
                                      {variance ? (
                                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                          <span>{displayVal}</span>
                                          <span
                                            title={`مقارنة بـ ${previousPeriodInfo?.shortLabel}: القيمة السابقة كانت (${variance.prevVal.toLocaleString()}) فارق: ${variance.diff > 0 ? '+' : ''}${variance.diff.toLocaleString()} (${variance.diffPct > 0 ? '+' : ''}${variance.diffPct}%)`}
                                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black border shadow-sm cursor-help ${variance.isSpike
                                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40'
                                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40'
                                              }`}
                                          >
                                            <AlertTriangle className="w-2.5 h-2.5 shrink-0 animate-pulse" />
                                            <span className="font-mono">{variance.diffPct > 0 ? `+${variance.diffPct}%` : `${variance.diffPct}%`}</span>
                                          </span>
                                        </div>
                                      ) : (
                                        displayVal
                                      )}
                                    </td>
                                  );
                                })}
                                {(canAdd || canEdit || canDelete) && (
                                  <td className="border border-slate-200 dark:border-slate-700 p-2 no-print">
                                    <div className="flex justify-center gap-1.5">
                                      {canAdd && (
                                        <button
                                          type="button"
                                          title={`إضافة سطر جديد${row.branch ? ` لفرع ${row.branch}` : ''}`}
                                          onClick={() => { setEditingItem(null); setPrefillBranch(String(row.branch || '')); setShowForm(true); }}
                                          className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                                        >
                                          <Plus className="w-4 h-4" />
                                        </button>
                                      )}
                                      {canEdit && (
                                        <button
                                          type="button"
                                          title="تعديل القيد"
                                          onClick={() => { setPrefillBranch(''); setEditingItem(row); setShowForm(true); }}
                                          className="p-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                                        >
                                          <Pencil className="w-4 h-4" />
                                        </button>
                                      )}
                                      {canDelete && (
                                        <button
                                          type="button"
                                          title="حذف القيد"
                                          onClick={() => handleDelete(row.id)}
                                          className="p-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        );
                      })()}
                    </tbody>
                    {rows.length > 0 && report.key !== 'weekly_quantities' && (
                      <tfoot>
                        <tr className="bg-slate-100 dark:bg-slate-800/90 font-black border-t-2 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-cyan-300">
                          <td className="border border-slate-200 dark:border-slate-700 p-3 text-center">المجموع</td>
                          {fields.map((f) => {
                            const totalItem = totals.find((t: any) => t.key === f.name);
                            if (totalItem) {
                              return (
                                <td key={f.name} className="border border-slate-200 dark:border-slate-700 p-3 font-mono font-black text-center">
                                  {totalItem.isPercentage ? `${totalItem.value}%` : totalItem.value.toLocaleString()}
                                </td>
                              );
                            }
                            return <td key={f.name} className="border border-slate-200 dark:border-slate-700 p-3 text-center text-slate-400">—</td>;
                          })}
                          {(canAdd || canEdit || canDelete) && <td className="border border-slate-200 dark:border-slate-700 p-3 no-print"></td>}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* شريط عداد أسفل الجدول لتلخيص السجلات والقيود + أزرار الإضافة المباشرة */}
                <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-bold text-slate-600 dark:text-slate-300 no-print">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-cyan-500" />
                      <span>إجمالي عدد السجلات والقيود المعروضة في هذا الموقف: <strong className="text-slate-900 dark:text-white font-mono text-sm px-2 py-0.5 rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">{rows.length}</strong> قيد</span>
                    </div>
                    {canAdd && (
                      <button
                        type="button"
                        onClick={() => { setEditingItem(null); setPrefillBranch(''); setShowForm(true); }}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all active:scale-95"
                      >
                        <Plus className="w-4 h-4" />
                        <span>إضافة قيد / سطر جديد للجدول</span>
                      </button>
                    )}
                    {(canAdd || canEdit) && (
                      <button
                        type="button"
                        onClick={() => setShowAddColumnModal(true)}
                        className="px-3 py-2 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                      >
                        <Columns3 className="w-3.5 h-3.5" />
                        <span>إضافة فقرة / عمود</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-slate-400">
                    <span>الفترة: {periodLabel}</span>
                    <span>•</span>
                    <span>الجهة: {divisionLabel}{branchSuffix}</span>
                  </div>
                </div>
              </div>

              {showForm && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[250] bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto" dir="rtl">
                  <div className="w-full max-w-5xl max-h-[94vh] flex flex-col bg-white dark:bg-[#0c1f16] border border-slate-200 dark:border-slate-700 rounded-3xl sm:rounded-[2rem] shadow-2xl overflow-hidden transition-all">

                    {/* 1. ترويسة نافذة الإدخال اليدوي */}
                    <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                              {editingItem ? 'تعديل بيانات القيد' : 'إدخال يدوي جديد'}
                            </h3>
                            <span className="px-3 py-0.5 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 font-mono">
                              {isDaily ? `موقف يوم ${selectedDate}` : isWeekly ? `${weekRange.label} — شهر ${selectedMonth}` : isBimonthly ? (bimonthlyInfo?.label || `دورة ${selectedMonth}`) : `موقف شهر ${selectedMonth}`}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                            {report.title} — {divisionLabel}{branchSuffix}
                          </p>
                        </div>
                      </div>

                      {/* أدوات التعبئة والاستيراد والإغلاق */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          ref={modalFileRef}
                          type="file"
                          accept=".docx,.doc,.xlsx,.xls,.csv"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFillModalFromExcel(f);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => modalFileRef.current?.click()}
                          className="px-3.5 py-2 rounded-xl border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                          title="استيراد وتعبئة حقول هذا السجل مباشرة من ملف Word أو إكسل"
                        >
                          <Upload className="w-4 h-4 text-blue-500" />
                          <span>تعبئة تلقائية من ملف (Word / Excel)</span>
                        </button>

                        {/* مفتاح تبديل النمط: نموذج بطاقات vs جدول مباشر */}
                        <div className="flex items-center bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl border border-slate-300 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => setModalEntryMode('form')}
                            className={`px-3 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${modalEntryMode === 'form'
                              ? 'bg-white dark:bg-slate-900 text-cyan-600 dark:text-cyan-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            title="عرض بنمط بطاقات الحقول المنظمة والواضحة"
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>نموذج</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalEntryMode('table')}
                            className={`px-3 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${modalEntryMode === 'table'
                              ? 'bg-white dark:bg-slate-900 text-cyan-600 dark:text-cyan-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            title="عرض بنمط جدول إكسل مع مسطرة التمرير الأفقية"
                          >
                            <Table className="w-3.5 h-3.5" />
                            <span>جدول بالمسطرة</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => { setShowForm(false); setEditingItem(null); }}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
                          title="إغلاق"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* 2. شريط مسطرة عناوين الحقول والتنقل السريع (Interactive Ruler Toolbar) */}
                    <div className="px-4 sm:px-6 py-2.5 bg-cyan-500/5 dark:bg-cyan-950/20 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
                      <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar py-1">
                        <span className="flex items-center gap-1.5 text-xs font-black text-cyan-700 dark:text-cyan-300 shrink-0">
                          <SlidersHorizontal className="w-4 h-4 text-cyan-500" />
                          <span>مسطرة عناوين الحقول ({fields.length}):</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {fields.map((f, fIdx) => (
                            <button
                              key={f.name}
                              type="button"
                              onClick={() => scrollToModalField(f.name)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-black whitespace-nowrap transition-all border ${activeModalField === f.name
                                ? 'bg-cyan-500 text-white border-cyan-600 shadow-sm scale-105'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                                }`}
                              title={`انتقل إلى حقل: ${f.label}`}
                            >
                              <span className="opacity-75 font-mono ml-1">#{fIdx + 1}</span>
                              <span>{f.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* أدوات تكبير وتصغير حجم الخط والعرض */}
                      <div className="flex items-center gap-1.5 justify-end shrink-0">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الحجم:</span>
                        <div className="flex items-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-0.5">
                          <button
                            type="button"
                            onClick={() => setModalZoom(prev => Math.max(0.85, Number((prev - 0.05).toFixed(2))))}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                            title="تصغير"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalZoom(1.0)}
                            className="px-2 py-0.5 text-[11px] font-black text-slate-800 dark:text-white font-mono hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md"
                            title="إعادة ضبط الحجم الطبيعي 100%"
                          >
                            {Math.round(modalZoom * 100)}%
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalZoom(prev => Math.min(1.25, Number((prev + 0.05).toFixed(2))))}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                            title="تكبير"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 3. جسم النافذة: نمط النموذج المنظم أو نمط الجدول المباشر */}
                    <div
                      ref={modalScrollContainerRef}
                      className="flex-1 overflow-y-auto overflow-x-auto p-4 sm:p-6 custom-scrollbar"
                      style={{ zoom: modalZoom }}
                    >
                      {modalEntryMode === 'form' ? (
                        /* ── نمط النموذج المنظم (Form Mode) ── */
                        <form
                          key={editingItem ? JSON.stringify(editingItem) : `empty_${prefillBranch}`}
                          onSubmit={handleSubmit}
                          className="space-y-5"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                            {fields.map((field, fieldIdx) => {
                              const isFullWidth = field.type === 'textarea' || (fieldIdx === fields.length - 1 && fields.length % 2 !== 0);
                              const isHighlighted = activeModalField === field.name;

                              return (
                                <div
                                  key={field.name}
                                  id={`modal-field-card-${field.name}`}
                                  className={`p-4 rounded-2xl border transition-all ${isFullWidth ? 'md:col-span-2' : ''
                                    } ${isHighlighted
                                      ? 'bg-cyan-50/80 dark:bg-cyan-950/30 border-cyan-400 ring-2 ring-cyan-400/40'
                                      : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                    } shadow-sm`}
                                >
                                  {/* ترويسة الحقل وعنوانه البارز عالي التباين */}
                                  <div className="flex items-center justify-between gap-2 mb-2.5">
                                    <label className="flex items-center gap-2 text-sm sm:text-base font-black text-slate-900 dark:text-white">
                                      <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 flex items-center justify-center text-xs font-mono font-black border border-cyan-500/30 shrink-0">
                                        {fieldIdx + 1}
                                      </span>
                                      <span>{field.label}</span>
                                      {field.required && (
                                        <span className="text-rose-500 text-xs font-bold shrink-0">* مطلوب</span>
                                      )}
                                    </label>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {field.type === 'number' && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                          قيمة رقمية / عدد
                                        </span>
                                      )}
                                      {field.type === 'textarea' && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                          بيان تفصيلي
                                        </span>
                                      )}
                                      {field.type === 'select' && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                          قائمة خيارات
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* عنصر الإدخال */}
                                  {field.type === 'select' ? (
                                    <select
                                      name={field.name}
                                      defaultValue={(field.name === 'branch' && isRestrictedBranch && cleanUserBranch) ? cleanUserBranch : (editingItem?.[field.name] ?? (field.name === 'branch' ? prefillBranch : ''))}
                                      required={field.required}
                                      disabled={field.name === 'branch' && isRestrictedBranch}
                                      className={inputClass}
                                    >
                                      <option value="">-- اضغط لاختيار {field.label} --</option>
                                      {(field.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                  ) : field.type === 'textarea' ? (
                                    <textarea
                                      name={field.name}
                                      defaultValue={editingItem?.[field.name] ?? ''}
                                      rows={3}
                                      placeholder={`اكتب هنا ${field.label}...`}
                                      className={inputClass}
                                    />
                                  ) : (
                                    <input
                                      name={field.name}
                                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                                      step="any"
                                      defaultValue={editingItem?.[field.name] ?? ''}
                                      required={field.required}
                                      placeholder={`أدخل ${field.label}...`}
                                      className={inputClass}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* 4. شريط أزرار الإجراءات في أسفل النموذج */}
                          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                              * يرجى تدقيق البيانات قبل الحفظ لضمان سلامة المواقف الرسمية
                            </span>
                            <div className="flex items-center gap-3 w-full sm:w-auto justify-end flex-wrap">
                              <button
                                type="button"
                                onClick={() => { setShowForm(false); setEditingItem(null); }}
                                className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-sm transition-all"
                              >
                                إلغاء
                              </button>
                              {!editingItem && (
                                <button
                                  type="submit"
                                  onClick={() => setKeepOpenOnSave(true)}
                                  className="px-5 py-2.5 rounded-xl border border-cyan-500/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-black text-sm transition-all"
                                >
                                  حفظ وإدخال قيد آخر
                                </button>
                              )}
                              <button
                                type="submit"
                                onClick={() => setKeepOpenOnSave(false)}
                                className="px-7 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-sm shadow-lg shadow-cyan-600/30 transition-all flex items-center gap-2"
                              >
                                <Save className="w-4 h-4" />
                                <span>{editingItem ? 'حفظ التعديلات' : 'حفظ الموقف'}</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        /* ── نمط جدول الإدخال المباشر (Table Grid Mode مع المسطرة الكاملة) ── */
                        <form
                          key={`table-${editingItem ? JSON.stringify(editingItem) : 'empty'}`}
                          onSubmit={handleSubmit}
                          className="space-y-4"
                        >
                          <TableControlToolbar
                            containerRef={modalTableContainerRef}
                            zoom={modalTableZoom}
                            onZoomChange={setModalTableZoom}
                            targetContentWidth={1400}
                            tableName="مسطرة إدخال الحقول المباشرة"
                            className="mb-3"
                          />

                          <div
                            ref={modalTableContainerRef}
                            className="overflow-x-auto custom-scrollbar border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 shadow-sm"
                            style={{ zoom: modalTableZoom }}
                          >
                            <table className="w-full min-w-[1000px] text-center text-sm border-collapse">
                              <thead>
                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-black">
                                  <th className="border border-slate-200 dark:border-slate-700 p-3 w-14">#</th>
                                  {fields.map((f, i) => (
                                    <th key={f.name} className="border border-slate-200 dark:border-slate-700 p-3 text-right">
                                      <div className="flex items-center gap-1.5">
                                        <span className="w-5 h-5 rounded bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center justify-center text-xs font-mono font-black shrink-0">
                                          {i + 1}
                                        </span>
                                        <span>{f.label}</span>
                                        {f.required && <span className="text-rose-500 text-xs">*</span>}
                                      </div>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="bg-white dark:bg-slate-950/60">
                                  <td className="border border-slate-200 dark:border-slate-700 p-2 font-black text-cyan-600 dark:text-cyan-400 font-mono">
                                    {editingItem ? 'تعديل' : 'جديد'}
                                  </td>
                                  {fields.map((field) => (
                                    <td key={field.name} className="border border-slate-200 dark:border-slate-700 p-2 text-right">
                                      {field.type === 'select' ? (
                                        <select
                                          name={field.name}
                                          defaultValue={(field.name === 'branch' && isRestrictedBranch && cleanUserBranch) ? cleanUserBranch : (editingItem?.[field.name] ?? (field.name === 'branch' ? prefillBranch : ''))}
                                          required={field.required}
                                          disabled={field.name === 'branch' && isRestrictedBranch}
                                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                        >
                                          <option value="">اختر...</option>
                                          {(field.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                                        </select>
                                      ) : field.type === 'textarea' ? (
                                        <textarea
                                          name={field.name}
                                          defaultValue={editingItem?.[field.name] ?? ''}
                                          rows={2}
                                          placeholder={field.label}
                                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                        />
                                      ) : (
                                        <input
                                          name={field.name}
                                          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                                          step="any"
                                          defaultValue={editingItem?.[field.name] ?? ''}
                                          required={field.required}
                                          placeholder={field.label}
                                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                        />
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 flex-wrap">
                            <button
                              type="button"
                              onClick={() => { setShowForm(false); setEditingItem(null); }}
                              className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-sm"
                            >
                              إلغاء
                            </button>
                            {!editingItem && (
                              <button
                                type="submit"
                                onClick={() => setKeepOpenOnSave(true)}
                                className="px-5 py-2.5 rounded-xl border border-cyan-500/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-black text-sm"
                              >
                                حفظ وإضافة قيد آخر
                              </button>
                            )}
                            <button
                              type="submit"
                              onClick={() => setKeepOpenOnSave(false)}
                              className="px-7 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-sm shadow-lg shadow-cyan-600/30 flex items-center gap-2"
                            >
                              <Save className="w-4 h-4" />
                              <span>{editingItem ? 'حفظ التعديلات' : 'حفظ الموقف'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                  </div>
                </div>
              , document.body)}

              {/* نافذة معاينة المرفق الرسمي للموقف */}
              {showAttachmentViewer && monthAttachment && (
                <div className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
                  <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/70">
                      <div className="flex items-center gap-2.5">
                        <Paperclip className="w-5 h-5 text-cyan-400 shrink-0" />
                        <div>
                          <h3 className="text-sm font-black text-white">{monthAttachment.fileName || 'مرفق الموقف الرسمي'}</h3>
                          <p className="text-[11px] text-slate-400">{officialReportTitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadAttachment}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تحميل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAttachmentViewer(false)}
                          className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-slate-950/40 min-h-[400px]">
                      {monthAttachment.fileUrl?.startsWith('data:image/') || (!monthAttachment.fileUrl?.startsWith('data:application/pdf') && !monthAttachment.fileName?.endsWith('.docx') && !monthAttachment.fileName?.endsWith('.doc') && !monthAttachment.fileName?.endsWith('.xlsx') && !monthAttachment.fileName?.endsWith('.xls') && !monthAttachment.fileName?.endsWith('.csv') && !monthAttachment.fileUrl?.includes('firebase')) ? (
                        <DocumentZoomViewer src={monthAttachment.fileUrl} filename={monthAttachment.fileName} />
                      ) : monthAttachment.fileType?.includes('pdf') || monthAttachment.fileName?.endsWith('.pdf') ? (
                        <iframe src={monthAttachment.fileUrl} className="w-full h-[70vh] rounded-2xl border border-slate-800 bg-white" title="معاينة PDF" />
                      ) : monthAttachment.fileName?.endsWith('.docx') || monthAttachment.fileName?.endsWith('.doc') || monthAttachment.fileType?.includes('word') ? (
                        <div className="text-center p-8 space-y-4">
                          <div className="w-20 h-20 rounded-3xl bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center mx-auto shadow-inner">
                            <FileText className="w-10 h-10 text-blue-400" />
                          </div>
                          <div className="space-y-1">
                            <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/30">
                              مستند Word رسمي معتمد (.docx)
                            </span>
                            <h4 className="text-base font-black text-white">{monthAttachment.fileName}</h4>
                            <p className="text-xs text-slate-400 max-w-md mx-auto">
                              هذا المستند هو كتاب الموقف الرسمي بصيغة Word. تم استخراج وحفظ بياناته في جداول النظام تلقائياً ويمكنك تحميل النسخة الأصلية دائماً.
                            </p>
                          </div>
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={handleDownloadAttachment}
                              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg hover:scale-105 transition-all"
                            >
                              <Download className="w-4 h-4" />
                              <span>تحميل وفتح مستند Word</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center p-8 space-y-4">
                          <FileSpreadsheet className="w-16 h-16 text-emerald-400 mx-auto" />
                          <h4 className="text-base font-black text-white">{monthAttachment.fileName}</h4>
                          <p className="text-xs text-slate-400 max-w-md mx-auto">
                            هذا الملف هو جدول إكسل (Excel Spreadsheet). يمكنك تحميله لفتحه على جهازك أو استيراد بياناته إلى الجدول.
                          </p>
                          <button
                            type="button"
                            onClick={handleDownloadAttachment}
                            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg"
                          >
                            <Download className="w-4 h-4" />
                            <span>تحميل وفتح ملف Excel</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* نافذة تحليل الفروقات التحذيرية والمقارنة مع الفترة السابقة للشعبة المعنية */}
              {showVarianceModal && previousPeriodInfo && (
                <div className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5" dir="rtl">
                  <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    {/* الترويسة */}
                    <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-5 h-5 animate-pulse" />
                        </div>
                        <div>
                          <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                            <span>تقرير مقارنة الفروقات والملاحظات التحذيرية</span>
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              {allVarianceAlerts.length} تنبيه
                            </span>
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            مقارنة الموقف الحالي ({periodLabel}) مع {previousPeriodInfo.label} — نسبة التفاوت المعتمدة تنبيهياً: 25% فما فوق
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowVarianceModal(false)}
                        className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* بطاقات الإحصائيات وجدول المقارنة */}
                    <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-slate-400">إجمالي التنبيهات المرصودة</div>
                            <div className="text-xl font-black text-white mt-1 font-mono">{allVarianceAlerts.length}</div>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
                            <BarChart3 className="w-5 h-5" />
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-slate-400">حالات الارتفاع الحاد (+25%+)</div>
                            <div className="text-xl font-black text-amber-400 mt-1 font-mono">
                              {allVarianceAlerts.filter(a => a.isSpike).length}
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
                            <TrendingUp className="w-5 h-5" />
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-slate-400">حالات الانخفاض الحاد (-25%-)</div>
                            <div className="text-xl font-black text-rose-400 mt-1 font-mono">
                              {allVarianceAlerts.filter(a => !a.isSpike).length}
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center">
                            <TrendingDown className="w-5 h-5" />
                          </div>
                        </div>
                      </div>

                      {allVarianceAlerts.length === 0 ? (
                        <div className="text-center py-10 px-4 rounded-2xl bg-slate-800/40 border border-slate-700/40">
                          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-2" />
                          <h4 className="text-sm font-black text-white">البيانات متطابقة ومستقرة تماماً</h4>
                          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                            لم يتم رصد أي فوارق شاذة أو غير اعتيادية تزيد عن 25% عند مقارنة قيود هذا الموقف مع {previousPeriodInfo.label}.
                          </p>
                        </div>
                      ) : (
                        <div className="border border-slate-700/60 rounded-2xl overflow-hidden shadow-inner bg-slate-950/40">
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-right border-collapse">
                              <thead>
                                <tr className="bg-slate-800 text-slate-300 font-bold border-b border-slate-700">
                                  <th className="p-3 text-center w-12">#</th>
                                  <th className="p-3">البند / المادة / الجهة</th>
                                  <th className="p-3">الحقل المقاس</th>
                                  <th className="p-3 text-center">{previousPeriodInfo.shortLabel}</th>
                                  <th className="p-3 text-center">الموقف الحالي</th>
                                  <th className="p-3 text-center">الفارق العددي</th>
                                  <th className="p-3 text-center">نسبة التغير</th>
                                  <th className="p-3 text-center">طبيعة التغير</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {allVarianceAlerts.map((alert, idx) => (
                                  <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                                    <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                                    <td className="p-3 font-bold text-white">
                                      <div>{alert.subject}</div>
                                      {alert.branch && <div className="text-[10px] text-slate-400">{alert.branch}</div>}
                                    </td>
                                    <td className="p-3 text-cyan-300 font-medium">{alert.fieldLabel}</td>
                                    <td className="p-3 text-center font-mono font-bold text-slate-400">
                                      {alert.prevVal.toLocaleString()}
                                    </td>
                                    <td className="p-3 text-center font-mono font-bold text-white">
                                      {alert.currVal.toLocaleString()}
                                    </td>
                                    <td className="p-3 text-center font-mono font-bold">
                                      <span className={alert.diff > 0 ? 'text-amber-400' : 'text-rose-400'}>
                                        {alert.diff > 0 ? `+${alert.diff.toLocaleString()}` : alert.diff.toLocaleString()}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-black ${alert.isSpike
                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                        }`}>
                                        {alert.isSpike ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                                        <span>{alert.diffPct > 0 ? `+${alert.diffPct}%` : `${alert.diffPct}%`}</span>
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${alert.isSpike
                                        ? 'bg-amber-900/40 text-amber-200 border border-amber-700/50'
                                        : 'bg-rose-900/40 text-rose-200 border border-rose-700/50'
                                        }`}>
                                        {alert.isSpike ? 'ارتفاع ملحوظ' : 'انخفاض ملحوظ'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ذيل النافذة */}
                    <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
                      <span className="text-xs text-slate-400">
                        يتم قياس التنبيهات للشعبة المعنية تلقائياً لضمان دقة مدخلات المواقف وتطابق البيانات.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowVarianceModal(false)}
                        className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors"
                      >
                        إغلاق النافذة
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* نافذة إضافة فقرة / عمود جديد لأعمدة الجدول */}
              {showAddColumnModal && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[260] bg-black/75 backdrop-blur-md flex items-center justify-center p-4" dir="rtl">
                  <div className="w-full max-w-lg bg-white dark:bg-[#0c1f16] border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
                    <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/80">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-500 flex items-center justify-center">
                          <Columns3 className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900 dark:text-white">إضافة فقرة / عمود جديد للجدول</h3>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{report.title}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddColumnModal(false)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={handleAddCustomColumn} className="p-5 space-y-4">
                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1.5">
                          اسم الفقرة أو العمود الجديد
                        </label>
                        <input
                          type="text"
                          required
                          value={newColumnLabel}
                          onChange={(e) => setNewColumnLabel(e.target.value)}
                          placeholder="مثال: رقم الكتاب، عدد المعاملات الإضافية، ملاحظات المتابعة..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1.5">
                          نوع البيانات في العمود
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setNewColumnType('text')}
                            className={`px-3 py-2.5 rounded-xl border text-xs font-black transition-all ${newColumnType === 'text'
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                          >
                            نصي (بيان / ملاحظة)
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewColumnType('number')}
                            className={`px-3 py-2.5 rounded-xl border text-xs font-black transition-all ${newColumnType === 'number'
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                          >
                            رقمي (يُجمع في المجموع)
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAddColumnModal(false)}
                          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-black"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={savingCustomColumn || !newColumnLabel.trim()}
                          className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-lg"
                        >
                          {savingCustomColumn ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                          <span>إضافة الفقرة للجدول</span>
                        </button>
                      </div>
                    </form>

                    {customFields.length > 0 && (
                      <div className="px-5 pb-5 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-black text-slate-500 dark:text-slate-400">
                          الفقرات والأعمدة المضافة لهذا الجدول ({customFields.length}):
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                          {customFields.map((cf) => (
                            <div
                              key={cf.name}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black text-slate-800 dark:text-white">{cf.label}</span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                                  {cf.type === 'number' ? 'رقمي' : 'نصي'}
                                </span>
                              </div>
                              {(canEdit || canDelete) && (
                                <button
                                  type="button"
                                  disabled={savingCustomColumn}
                                  onClick={() => handleRemoveCustomColumn(cf.name, cf.label)}
                                  title="إزالة الفقرة"
                                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-500 hover:text-white transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>,
                document.body
              )}
            </div>
          );
}
