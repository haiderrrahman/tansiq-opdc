"use client";
import { expandExternalPermissions } from '@/lib/departments';

import { isWriteLevel } from '@/lib/permissionActions';
import React, { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import Link from 'next/link';
import { 
  Send, Mail, PenTool, ClipboardList, BookOpen, BarChart3, Download, 
  FileDown, FileText, Home, Printer, Table2, ShieldCheck, Droplet, 
  Factory, Zap, TrendingUp, TrendingDown, AlertTriangle, Globe, 
  CheckCircle2, Clock, Search, Filter, RefreshCw, ChevronLeft, 
  Sparkles, Building, MapPin, Award, Activity, Layers, ArrowLeft, 
  Calendar, Eye, PieChart as PieIcon
} from 'lucide-react';
import { 
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend 
} from 'recharts';

import { 
  BRANCH_REPORTS, CATEGORY_TITLES, DIVISION_LABELS, DIVISION_PREFIXES, 
  DIVISION_PROVINCES, getCollectionName, matchesReportPeriod, 
  getReportRowValue, isMatchingBranch, isPercentageField, extractRowMonth,
  getCandidateCollectionNames, getDivisionReportRows, getReportDivisionPrefixes, isReportForDivision, isStrictDivisionSourceReport,
  getDefaultReportMonth, getDefaultWeeklyPeriod, getDefaultWeeklyWeekNumber, getDefaultWeeklyMonth,
  type BranchReportConfig, type ReportField 
} from '@/lib/branchReports';
import '@/lib/branchBaselineData';
import { getBaselineDocsForCollection, getPermanentStoredDocs, isUnenteredMonth, isSyntheticDoc } from '@/lib/branchReportBaseline';
import { markCollectionServerLoaded, resetServerLoadedCollections } from '@/lib/reportRowDedupe';
import { isSupervisoryRole } from '@/lib/departments';
import { getWeekDaysCount, getPreviousComparisonPeriod, evaluatePeriodVariance, dispatchReportVarianceNotification } from '@/lib/reportVarianceAlerts';
import { exportReportXlsx, sanitizeXlsxFileName } from '@/lib/xlsxReports';
import { printDetailedTablePdf } from '@/lib/generateInfographicPdf';
import { logActivity } from '@/lib/activityLog';
import { useAuth } from '@/modules/auth/AuthContext';

// Import our new specialized components
import TableControlToolbar from '@/components/TableControlToolbar';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadDivisionComplianceMatrix = () => import('./components/DivisionComplianceMatrix');
const DivisionComplianceMatrix = dynamic(loadDivisionComplianceMatrix, { ssr: false, loading: () => <TabLoading /> });
const loadNationalPulseCards = () => import('./components/NationalPulseCards');
const NationalPulseCards = dynamic(loadNationalPulseCards, { ssr: false, loading: () => <TabLoading /> });
const loadNationalCharts = () => import('./components/NationalCharts');
const NationalCharts = dynamic(loadNationalCharts, { ssr: false, loading: () => <TabLoading /> });
const loadSmartReportDirectory = () => import('./components/SmartReportDirectory');
const SmartReportDirectory = dynamic(loadSmartReportDirectory, { ssr: false, loading: () => <TabLoading /> });
const loadMonthlyStudyInfographic = () => import('./components/MonthlyStudyInfographic');
const MonthlyStudyInfographic = dynamic(loadMonthlyStudyInfographic, { ssr: false, loading: () => <TabLoading /> });
const loadCrossDivisionMatrix = () => import('./components/CrossDivisionMatrix');
const CrossDivisionMatrix = dynamic(loadCrossDivisionMatrix, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadDivisionComplianceMatrix().catch(() => {}); loadNationalPulseCards().catch(() => {}); loadNationalCharts().catch(() => {}); loadSmartReportDirectory().catch(() => {}); loadCrossDivisionMatrix().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

const todayMonth = () => getDefaultReportMonth();

const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;

const getDaysInMonth = (monthValue: string) => {
  const [year, month] = String(monthValue || todayMonth()).split('-').map(Number);
  return new Date(year || new Date().getFullYear(), month || 1, 0).getDate();
};

const getWeekRange = (monthValue: string, weekNumber: number) => {
  const days = getDaysInMonth(monthValue);
  const week = Math.min(Math.max(Number(weekNumber) || 1, 1), 4);
  const startDay = (week - 1) * 7 + 1;
  let endDay = week * 7;
  if (week === 4) endDay = days;
  return { start: startDay, end: endDay, label: `الأسبوع ${week} (${startDay} - ${endDay})` };
};

const getCurrentWeek = () => {
  return getDefaultWeeklyWeekNumber();
};

const makeWeekId = (monthValue: string, weekNumber: number | string) => `${monthValue}-W${weekNumber === 'all' ? '1' : weekNumber}`;
const isWeeklyReport = (report?: BranchReportConfig | null) => report?.period === 'weekly';

/**
 * كيف يُجمَّع الحقل في الموقف الكلي:
 *  sum  = يُجمع (الكميات، الأعداد، المبالغ)
 *  avg  = يؤخذ معدله (النسب المئوية وحقول «معدل ...»)
 *  none = رقم لا معنى لجمعه (عمود التسلسل «ت») — كان يُجمع خطأً ويظهر كمؤشر
 *  text = حقل نصي
 */
type AggKind = 'sum' | 'avg' | 'none' | 'text';
const isSerialField = (f: any) =>
  /^(seq|serial|sn|index|rowno|rownumber)$/i.test(String(f?.name || '')) ||
  ['ت', 'التسلسل', 'تسلسل', 'ت.'].includes(String(f?.label || '').trim());
const aggKind = (report: BranchReportConfig, f: ReportField): AggKind => {
  const isNum = f.type === 'number' || Boolean((f as any).total);
  const inTotals = Array.isArray(report.totalFields) && report.totalFields.includes(f.name);
  if (isSerialField(f)) return 'none';
  if (isPercentageField(f)) return 'avg';
  if (!isNum && !inTotals) return 'text';
  if (Array.isArray(report.totalFields)) {
    if (inTotals) return 'sum';
    return String(f.label || '').includes('معدل') ? 'avg' : 'none';
  }
  return 'sum';
};
const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function FuelReportsContent() {
  const { user, profile } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeReportKey = searchParams.get('report') || '';
  const currentTab = searchParams.get('tab') || (activeReportKey ? 'iraq_master' : 'home');
  const activeReport = BRANCH_REPORTS.find((r) => r.key === activeReportKey) || null;

  const effectiveUser = expandExternalPermissions(profile || user || {});
  const isLeadership = 
    isSupervisoryRole(effectiveUser?.role) ||
    ['admin', 'programmer', 'department_manager', 'dept_manager', 'director', 'manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(effectiveUser?.role);
  const canAccess = isLeadership || effectiveUser?.permissions?.['national_center_reports'] === 'view' || isWriteLevel(effectiveUser?.permissions?.['national_center_reports']);

  const [theme, setTheme] = useState('dark');
  const [selectedMonth, setSelectedMonth] = useState(() => isWeeklyReport(activeReport) ? getDefaultWeeklyMonth() : todayMonth());
  const [selectedWeek, setSelectedWeek] = useState<number | 'all'>(() => getDefaultWeeklyWeekNumber());
  const [weeklyViewMode, setWeeklyViewMode] = useState<'tables' | 'dashboard'>('tables');
  const [records, setRecords] = useState<Record<string, any[]>>({});
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());

  useEffect(() => {
    if (!hasUserSelectedMonthRef.current && activeReport) {
      if (isWeeklyReport(activeReport)) {
        setSelectedMonth(getDefaultWeeklyMonth());
        setSelectedWeek(getDefaultWeeklyWeekNumber());
      } else {
        setSelectedMonth(todayMonth());
      }
    }
  }, [activeReport]);

  useEffect(() => {
    const currentTheme = localStorage.getItem('opdc_theme') || 'dark';
    setTheme(currentTheme);
    const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', handleThemeChange);
    return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => {
    const unsubs: (() => void)[] = [];
    resetServerLoadedCollections();

    // 1. تهيئة فورية شاملة من التخزين الدائم والكاش وسجلات الأساس لكافة الشعب الأربعة لمنع أي تصفير
    const initialRecords: Record<string, any[]> = {};
    DIVISION_PREFIXES.forEach((prefix) => {
      BRANCH_REPORTS.forEach((report) => {
        if (!isReportForDivision(report, prefix)) return;
        const candidateNames = getCandidateCollectionNames(prefix, report);
        candidateNames.forEach((collectionName) => {
          const combinedDocs: any[] = [];

          // أ. السجلات المحفوظة في التخزين الدائم
          try {
            const permDocs = getPermanentStoredDocs(collectionName);
            if (Array.isArray(permDocs) && permDocs.length > 0) {
              combinedDocs.push(...permDocs);
            }
          } catch {}

          // ب. الكاش المحلي المباشر في المتصفح
          if (typeof window !== 'undefined') {
            try {
              const raw = localStorage.getItem(`opdc_shared_raw_${collectionName}`);
              if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  const cleaned = parsed.filter((d: any) => !(isSyntheticDoc(d) && isUnenteredMonth(d)));
                  combinedDocs.push(...cleaned);
                }
              }
            } catch {}
          }

          // ج. السجلات الأساسية المعتمدة (لا تُستخدم للمواقف التي تُغذّى من إدخالات الشعب فقط)
          const baseDocs = isStrictDivisionSourceReport(report) ? [] : getBaselineDocsForCollection(collectionName);
          if (baseDocs.length > 0) {
            combinedDocs.push(...baseDocs);
          }

          if (combinedDocs.length > 0) {
            const dedupMap = new Map<string, any>();
            combinedDocs.forEach((d) => {
              if (!d || d.isReportMeta) return;
              const id = d.id || `${d.branch || ''}_${d.product || ''}_${d.weekId || d.month || ''}_${JSON.stringify(d)}`;
              if (!dedupMap.has(id)) dedupMap.set(id, d);
            });
            initialRecords[collectionName] = Array.from(dedupMap.values());
          }
        });
      });
    });

    if (Object.keys(initialRecords).length > 0) {
      setRecords((prev) => ({ ...initialRecords, ...prev }));
    }

    // 2. تجميع أسماء المجموعات المعيارية والنشطة لكل شعبة لتفادي إرهاق السحابة (RESOURCE_EXHAUSTED)
    const activeCollections = new Set<string>();
    DIVISION_PREFIXES.forEach((prefix) => {
      BRANCH_REPORTS.forEach((report) => {
        // لا اشتراك بمجموعات شعبة غير معنية بالموقف (قراءات بلا فائدة)
        if (!isReportForDivision(report, prefix)) return;
        activeCollections.add(getCollectionName(prefix, report));
        activeCollections.add(`${prefix}_${report.dbCollection}`);
        if (report.key && report.key !== report.dbCollection) {
          activeCollections.add(`${prefix}_${report.key}`);
        }
      });
    });

    activeCollections.forEach((collectionName) => {
      try {
        const colRef = collection(db, collectionName);
        const unsub = onSnapshot(
          colRef,
          (snap) => {
            const docs = snap.docs
              .filter((d) => !d.id.startsWith('meta_'))
              .map((d) => ({ id: d.id, ...d.data() }))
              .filter((d: any) => !(isSyntheticDoc(d) && isUnenteredMonth(d)));

            // نسخة من الخادم فعلاً (لا من ذاكرة المتصفح): تصير هي المرجع الوحيد لهذه المجموعة في الموقف الكلي
            if (!snap.metadata.fromCache) {
              markCollectionServerLoaded(collectionName);
              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem(`opdc_shared_raw_${collectionName}`, JSON.stringify(docs));
                } catch {}
              }
            }

            setRecords((prev) => ({
              ...prev,
              [collectionName]: docs,
            }));
            setLastSyncTime(new Date());
          },
          (err) => {
            console.warn(`[fuel-reports] Error on collection ${collectionName}:`, err);
          }
        );
        unsubs.push(unsub);
      } catch (err) {
        console.warn(`[fuel-reports] Failed subscribing to ${collectionName}:`, err);
      }
    });

    // 3. الاستماع اللحظي لأي حفظ أو تعديل صادر من أي من الشعب الأربعة مباشرة
    const handleReportSaved = (e: any) => {
      const colName = e?.detail?.collectionName;
      if (colName) {
        const permDocs = getPermanentStoredDocs(colName);
        let rawDocs: any[] = [];
        try {
          const raw = localStorage.getItem(`opdc_shared_raw_${colName}`);
          if (raw) rawDocs = JSON.parse(raw) || [];
        } catch {}
        const merged = [...(e?.detail?.record ? [e.detail.record] : []), ...permDocs, ...rawDocs];
        const dedup = new Map<string, any>();
        merged.forEach((item) => {
          if (!item || item.isReportMeta) return;
          const id = item.id || `${item.branch || ''}_${item.product || ''}_${item.weekId || item.month || ''}_${JSON.stringify(item)}`;
          if (!dedup.has(id)) dedup.set(id, item);
        });
        setRecords((prev) => ({
          ...prev,
          [colName]: Array.from(dedup.values()),
        }));
        setLastSyncTime(new Date());
      }
    };

    window.addEventListener('opdc_report_saved', handleReportSaved);
    window.addEventListener('storage', handleReportSaved);

    return () => {
      unsubs.forEach((u) => u());
      window.removeEventListener('opdc_report_saved', handleReportSaved);
      window.removeEventListener('storage', handleReportSaved);
    };
  }, []);

  const hasUserSelectedMonthRef = React.useRef(false);

  // استخراج الأشهر التي تحتوي على بيانات في قاعدة البيانات عبر كافة الشعب
  const recordedMonths = useMemo(() => {
    const monthCounts = new Map<string, number>();
    Object.values(records).forEach((rows) => {
      (rows || []).forEach((r) => {
        if (r.isReportMeta) return;
        const m = extractRowMonth(r);
        if (m && /^\d{4}-\d{2}$/.test(m)) {
          monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
        }
      });
    });
    return Array.from(monthCounts.entries())
      .map(([m, c]) => ({ month: m, count: c }))
      .sort((a, b) => String(b?.month ?? '').localeCompare(String(a?.month ?? '')));
  }, [records]);

  // الالتزام بالشهر الحالي الافتراضي وعدم القفز للأشهر السابقة تلقائياً
  useEffect(() => {
    // يبقى الاختيار ثابتاً على الشهر الحالي ما لم يطلب المستخدم شهراً آخر يدوياً
  }, [recordedMonths, selectedMonth]);

  const weekRange = useMemo(() => {
    if (selectedMonth === 'all') return { start: 1, end: 31, label: 'كافة أسابيع الشهر (الموقف الشامل)' };
    if (selectedWeek === 'all') return { start: 1, end: getDaysInMonth(selectedMonth), label: 'كافة أسابيع الشهر (الموقف الشامل)' };
    return getWeekRange(selectedMonth, Number(selectedWeek) || 1);
  }, [selectedMonth, selectedWeek]);

  const buildTotal = useCallback(
    (report: BranchReportConfig, monthOverride?: string, weekOverride?: number | 'all') => {
      const targetMonth = monthOverride || selectedMonth;
      const targetWeek = weekOverride !== undefined ? weekOverride : selectedWeek;
      const byProduct = !report.fields.some((f) => f.name === 'branch') && report.fields.some((f) => f.name === 'product');
      const dataFields = report.fields.filter((f) => f.name !== 'branch' && !(byProduct && f.name === 'product'));

      // المواقف اليومية: الموقف الكلي يُحسب ليوم واحد (آخر يوم مُدخل ضمن الشهر المختار) —
      // كانت كل أيام السنة تُجمع معاً فيتضاعف الخزين والكميات
      let dailyDate = '';
      if (report.period === 'daily') {
        const rowDate = (r: any) => String(r?.periodDate || r?.date || r?.dayDate || r?.periodKey || '').slice(0, 10);
        getReportDivisionPrefixes(report).forEach((prefix) => {
          getDivisionReportRows(records, prefix, report).forEach((r: any) => {
            const d = rowDate(r);
            if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (targetMonth === 'all' || d.startsWith(targetMonth)) && d > dailyDate) dailyDate = d;
          });
        });
      }
      const numericKeys = report.totalFields || dataFields.filter((f) => f.type === 'number' || f.total).map((f) => f.name);

      // موقف بلا حقل فرع لكنه مقسّم حسب المنتوج (مثل استلام وتجهيز المحطات): يُعرض لكل شعبة حسب المنتوج
      const groupByProduct = !report.fields.some((f) => f.name === 'branch') && report.fields.some((f) => f.name === 'product');
      const isSumProduct = (v: any) => /^(ال)?مجموع/.test(String(v ?? '').trim());
      const productOrder = (report.fields.find((f) => f.name === 'product') as any)?.options || [];
      // أعداد المحطات لا تُجمع عبر الأسابيع (المحطة نفسها تتكرر كل أسبوع) بل يؤخذ أعلاها
      const stationCountFields = new Set(['govStationsCount', 'privateStationsCount']);

      const divisionRows = getReportDivisionPrefixes(report).map((prefix) => {
        const provinces = groupByProduct ? [] : (DIVISION_PROVINCES[prefix] || []);
        const rows = getDivisionReportRows(records, prefix, report);
        const periodRows = report.period === 'daily'
          ? (dailyDate ? rows.filter((row) => matchesReportPeriod(row, { periodType: 'daily', targetDate: dailyDate, reportKey: report.key })) : [])
          : rows.filter((row) => {
          return matchesReportPeriod(row, {
            periodType: report.period,
            targetMonth,
            targetWeek,
            reportKey: report.key
          });
        });

        const branchRows = provinces.map((province) => {
          let entries = periodRows.filter((row) => {
            return isMatchingBranch(row.branch, province);
          });

          // التقارير المتعددة القيود (المشاريع، الجولات، المعامل، الشركات الموقوفة، المخابز، HSE، إلخ) تحتفظ بكافة قيودها
          const isMultiItemReport = [
            'projects_monthly', 'field_tours_monthly', 'advanced_staff_monthly',
            'detained_staff_monthly', 'factories_monthly', 'bakeries_white_oil_monthly',
            'stopped_quantities_monthly', 'stopped_quantities_companies_monthly',
            'hse_monthly_performance_report', 'western_protests_monthly'
          ].includes(report.key);

          let hasDuplicateWarning = false;
          if (!isMultiItemReport && entries.length > 1) {
            const seenKeys = new Set<string>();
            const uniqueEntries: any[] = [];
            entries.forEach((e) => {
              const k = `${e.branch || ''}_${e.product || e.projectName || e.subject || e.id || ''}`;
              if (!seenKeys.has(k)) {
                seenKeys.add(k);
                uniqueEntries.push(e);
              } else {
                hasDuplicateWarning = true;
              }
            });
            entries = uniqueEntries;
          }

          const branchLevelFields = ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
          const values: Record<string, any> = {};
          dataFields.forEach((field) => {
            const kind = aggKind(report, field);
            const isPercent = kind === 'avg';
            if (kind === 'none') {
              values[field.name] = '';
            } else if (kind !== 'text') {
              if (report.key === 'weekly_quantities' && branchLevelFields.includes(field.name)) {
                values[field.name] = entries.length > 0 ? Math.max(...entries.map((e: any) => toNumber(getReportRowValue(e, field)))) : 0;
              } else if (isPercent) {
                const nonZeroEntries = entries.filter((e) => {
                  const val = getReportRowValue(e, field);
                  return val !== '' && val !== null && val !== undefined;
                });
                values[field.name] = nonZeroEntries.length > 0
                  ? Math.round((nonZeroEntries.reduce((sum, row) => sum + toNumber(getReportRowValue(row, field)), 0) / nonZeroEntries.length) * 10) / 10
                  : 0;
              } else {
                values[field.name] = entries.reduce((sum, row) => sum + toNumber(getReportRowValue(row, field)), 0);
              }
            } else {
              values[field.name] = Array.from(new Set(entries.map((row) => String(getReportRowValue(row, field) ?? '').trim()).filter(Boolean)))
                .slice(0, 4)
                .join(' / ');
            }
          });
          return { division: DIVISION_LABELS[prefix], branch: province, count: entries.length, values, entries, hasDuplicateWarning };
        });

        // احتساب أي قيود مسجلة في الشعبة لفرع أو موقع إضافي لم يطابق قائمة المحافظات الأساسية لمنع ضياع أي سجل
        const unmatchedEntries = periodRows.filter(
          (row) => !provinces.some((p) => isMatchingBranch(row.branch, p))
        );
        if (unmatchedEntries.length > 0) {
          const unmatchedMap = new Map<string, any[]>();
          unmatchedEntries.forEach((r) => {
            const b = groupByProduct
              ? String(getReportRowValue(r, report.fields.find((f) => f.name === 'product')!) || r.product || 'غير محدد').trim()
              : String(r.branch || 'أخرى / عام').trim();
            if (!unmatchedMap.has(b)) unmatchedMap.set(b, []);
            unmatchedMap.get(b)!.push(r);
          });
          unmatchedMap.forEach((uList, bName) => {
            const values: Record<string, any> = {};
            dataFields.forEach((field) => {
              const kind = aggKind(report, field);
            const isPercent = kind === 'avg';
              if (kind === 'none') {
              values[field.name] = '';
            } else if (kind !== 'text') {
                if (isPercent) {
                  values[field.name] = Math.round((uList.reduce((sum, row) => sum + toNumber(getReportRowValue(row, field)), 0) / uList.length) * 10) / 10;
                } else if (groupByProduct && stationCountFields.has(field.name)) {
                  values[field.name] = Math.max(0, ...uList.map((row) => toNumber(getReportRowValue(row, field))));
                } else {
                  values[field.name] = uList.reduce((sum, row) => sum + toNumber(getReportRowValue(row, field)), 0);
                }
              } else {
                values[field.name] = Array.from(new Set(uList.map((row) => String(getReportRowValue(row, field) ?? '').trim()).filter(Boolean))).slice(0, 4).join(' / ');
              }
            });
            branchRows.push({
              division: DIVISION_LABELS[prefix],
              branch: bName,
              count: uList.length,
              values,
              entries: uList,
              hasDuplicateWarning: false
            });
          });
        }

        if (groupByProduct) {
          const idx = (b: string) => { const i = productOrder.findIndex((o: string) => o.trim() === b); return i < 0 ? 99 : i; };
          branchRows.sort((a, b) => idx(a.branch) - idx(b.branch));
        }
        // مجموع الشعبة: صف «المجموع» المُدخل إن وجد، وإلا جمع المنتجات (حتى لا يتضاعف المجموع)
        const sumRows = groupByProduct ? branchRows.filter((r) => isSumProduct(r.branch)) : [];
        const totalBasis = groupByProduct ? (sumRows.length > 0 ? sumRows : branchRows) : branchRows;
        const totalValues: Record<string, any> = {};
        dataFields.forEach((field) => {
          const kind = aggKind(report, field);
            const isPercent = kind === 'avg';
          if (kind === 'none') {
              totalValues[field.name] = '';
            } else if (kind !== 'text') {
            if (isPercent) {
              const activeBranches = totalBasis.filter((r) => r.count > 0 && r.values[field.name] !== undefined);
              totalValues[field.name] = activeBranches.length > 0
                ? Math.round((activeBranches.reduce((sum, row) => sum + toNumber(row.values[field.name]), 0) / activeBranches.length) * 10) / 10
                : 0;
            } else {
              totalValues[field.name] = totalBasis.reduce((sum, row) => sum + toNumber(row.values[field.name]), 0);
            }
          } else {
            totalValues[field.name] = '';
          }
        });
        return { prefix, division: DIVISION_LABELS[prefix], branchRows, count: branchRows.reduce((s, r) => s + r.count, 0), values: totalValues };
      });

      const grandValues: Record<string, any> = {};
      dataFields.forEach((field) => {
        const kind = aggKind(report, field);
            const isPercent = kind === 'avg';
        if (kind === 'none') {
              grandValues[field.name] = '';
            } else if (kind !== 'text') {
          if (isPercent) {
            const activeDivisions = divisionRows.filter((d) => d.count > 0 && d.values[field.name] !== undefined);
            grandValues[field.name] = activeDivisions.length > 0
              ? Math.round((activeDivisions.reduce((sum, row) => sum + toNumber(row.values[field.name]), 0) / activeDivisions.length) * 10) / 10
              : 0;
          } else {
            grandValues[field.name] = divisionRows.reduce((sum, row) => sum + toNumber(row.values[field.name]), 0);
          }
        } else {
          grandValues[field.name] = '';
        }
      });
      return { report, dataFields, divisionRows, grandCount: divisionRows.reduce((s, r) => s + r.count, 0), grandValues, dailyDate, rowLabel: groupByProduct ? 'المنتوج' : 'الفرع / المحافظة' };
    },
    [records, selectedMonth, selectedWeek]
  );

  const activeTotal = useMemo(() => (activeReport ? buildTotal(activeReport) : null), [activeReport, buildTotal]);

  // الفترة السابقة للمقارنة في الدراسة التحليلية (الشهر السابق، أو الدورة السابقة للمواقف كل شهرين، أو الأسبوع السابق)
  const previousPeriod = useMemo(() => {
    if (!activeReport || activeReport.period === 'daily' || !/^\d{4}-\d{2}$/.test(selectedMonth)) return null;
    const shiftMonth = (m: string, by: number) => {
      const [y, mo] = m.split('-').map(Number);
      const d = new Date(y, mo - 1 + by, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };
    if (activeReport.period === 'weekly') {
      if (selectedWeek === 'all') return { month: shiftMonth(selectedMonth, -1), week: 'all' as const, label: `شهر ${shiftMonth(selectedMonth, -1)}` };
      const w = Number(selectedWeek) || 1;
      return w > 1
        ? { month: selectedMonth, week: w - 1, label: `الأسبوع ${w - 1} / ${selectedMonth}` }
        : { month: shiftMonth(selectedMonth, -1), week: 4, label: `الأسبوع 4 / ${shiftMonth(selectedMonth, -1)}` };
    }
    const isBi = activeReport.period === 'bimonthly' || activeReport.key === 'stopped_quantities_monthly';
    const pm = shiftMonth(selectedMonth, isBi ? -2 : -1);
    return { month: pm, week: 'all' as const, label: isBi ? `الدورة السابقة (${pm})` : `شهر ${pm}` };
  }, [activeReport, selectedMonth, selectedWeek]);
  const previousTotal = useMemo(
    () => (activeReport && previousPeriod ? buildTotal(activeReport, previousPeriod.month, previousPeriod.week) : null),
    [activeReport, previousPeriod, buildTotal]
  );

  // مقارنة تلقائية للموقف الكلي والشعب الأربع مع مراعاة عدد الأيام للمواقف الأسبوعية ورصد الزيادة/النقص الكبير
  const unifiedVarianceOverview = useMemo(() => {
    const targetReport = activeReport || BRANCH_REPORTS.find((r) => r.key === 'weekly_quantities');
    if (!targetReport) return null;
    const isWk = targetReport.period === 'weekly';
    if (isWk && selectedWeek === 'all') return null;

    const prevInfo = getPreviousComparisonPeriod(
      isWk ? 'weekly' : 'monthly',
      selectedMonth,
      selectedWeek
    );
    if (!prevInfo) return null;

    const curT = activeReport ? activeTotal : buildTotal(targetReport, selectedMonth, selectedWeek);
    const prevT = activeReport ? previousTotal : buildTotal(targetReport, prevInfo.targetMonth, prevInfo.targetWeek);
    if (!curT || !prevT) return null;

    const primaryMetricKey = targetReport.key === 'weekly_quantities'
      ? 'weeklyQty'
      : (targetReport.totalFields?.[0] || targetReport.fields.find((f) => f.type === 'number' && !isPercentageField(f))?.name);
    if (!primaryMetricKey) return null;

    const curGrand = Number(curT.grandValues?.[primaryMetricKey] || 0);
    const prevGrand = Number(prevT.grandValues?.[primaryMetricKey] || 0);
    const grandEval = evaluatePeriodVariance({
      currentVal: curGrand,
      prevVal: prevGrand,
      isWeekly: isWk,
      curDays: prevInfo.curDays,
      prevDays: prevInfo.prevDays,
      isCumulative: true,
      thresholdPct: 20,
      minAbsDiff: 5,
    });

    const divisionAlerts: Array<{
      prefix: string;
      divisionLabel: string;
      currentVal: number;
      prevVal: number;
      diff: number;
      diffPct: number;
      direction: 'increase' | 'decrease' | 'stable';
      daysMatched: boolean;
    }> = [];

    (curT.divisionRows || []).forEach((dRow: any) => {
      const pRow = (prevT.divisionRows || []).find((p: any) => p.prefix === dRow.prefix);
      const cVal = Number(dRow.values?.[primaryMetricKey] || 0);
      const pVal = Number(pRow?.values?.[primaryMetricKey] || 0);
      const ev = evaluatePeriodVariance({
        currentVal: cVal,
        prevVal: pVal,
        isWeekly: isWk,
        curDays: prevInfo.curDays,
        prevDays: prevInfo.prevDays,
        isCumulative: true,
        thresholdPct: 20,
        minAbsDiff: 5,
      });
      if (ev.isSignificant) {
        divisionAlerts.push({
          prefix: dRow.prefix,
          divisionLabel: dRow.division || DIVISION_LABELS[dRow.prefix as keyof typeof DIVISION_LABELS] || dRow.prefix,
          currentVal: cVal,
          prevVal: pVal,
          diff: ev.diff,
          diffPct: ev.diffPct,
          direction: ev.direction,
          daysMatched: ev.daysMatched,
        });
      }
    });

    if (!grandEval.isSignificant && divisionAlerts.length === 0) return null;

    return {
      reportKey: targetReport.key,
      reportTitle: targetReport.title,
      isWeekly: isWk,
      prevLabel: prevInfo.label,
      curDays: prevInfo.curDays,
      prevDays: prevInfo.prevDays,
      daysMatched: prevInfo.daysMatched,
      grandEval,
      divisionAlerts,
    };
  }, [activeReport, activeTotal, previousTotal, buildTotal, selectedMonth, selectedWeek]);

  // إرسال إشعار تلقائي لمدير القسم ووكيل مدير القسم (وللشعب المتأثرة) عند وجود زيادة أو نقص كبير في الموقف الكلي
  useEffect(() => {
    if (!unifiedVarianceOverview) return;
    const { reportKey, reportTitle, isWeekly: isWk, curDays, prevDays, daysMatched, grandEval, divisionAlerts } = unifiedVarianceOverview;
    const pKey = isWk ? `${selectedMonth}-W${selectedWeek}` : selectedMonth;
    const pLabel = isWk ? `الأسبوع ${selectedWeek} / ${selectedMonth}` : `شهر ${selectedMonth}`;

    const topPct = grandEval.isSignificant
      ? grandEval.diffPct
      : ([...divisionAlerts].sort((a, b) => Math.abs(b.diffPct) - Math.abs(a.diffPct))[0]?.diffPct || 0);

    if (grandEval.isSignificant || divisionAlerts.length > 0) {
      const divNames = divisionAlerts.map((d) => `${d.divisionLabel} (${d.diffPct > 0 ? '+' : ''}${d.diffPct}%)`).join('، ');
      dispatchReportVarianceNotification({
        scope: 'unified',
        divisionKey: 'all',
        divisionLabel: 'الموقف الكلي للشعب الأربعة',
        reportKey,
        reportTitle,
        periodKey: pKey,
        periodLabel: pLabel,
        daysMatched,
        curDays,
        prevDays,
        alertsCount: (grandEval.isSignificant ? 1 : 0) + divisionAlerts.length,
        maxDiffPct: topPct,
        direction: topPct >= 0 ? 'increase' : 'decrease',
        summaryText: grandEval.isSignificant
          ? `فرق كلي ${grandEval.diffPct > 0 ? '+' : ''}${grandEval.diffPct}% (${grandEval.currentVal.toLocaleString()} مقابل ${grandEval.prevVal.toLocaleString()})${divNames ? ` — الشعب المتأثرة: ${divNames}` : ''}`
          : `فروقات كبيرة في الشعب: ${divNames}`,
        targetUrl: `/departments/fuel-reports?tab=iraq_master&report=${reportKey}`,
      }).catch(() => {});
    }

    divisionAlerts.forEach((d) => {
      dispatchReportVarianceNotification({
        scope: 'division',
        divisionKey: d.prefix,
        divisionLabel: d.divisionLabel,
        reportKey,
        reportTitle,
        periodKey: pKey,
        periodLabel: pLabel,
        daysMatched,
        curDays,
        prevDays,
        alertsCount: 1,
        maxDiffPct: d.diffPct,
        direction: d.diffPct >= 0 ? 'increase' : 'decrease',
        summaryText: `${d.currentVal.toLocaleString()} مقابل ${d.prevVal.toLocaleString()} (${d.diffPct > 0 ? '+' : ''}${d.diffPct}%)`,
        targetUrl: `/departments/fuel-reports?tab=iraq_master&report=${reportKey}`,
      }).catch(() => {});
    });
  }, [unifiedVarianceOverview, selectedMonth, selectedWeek]);

  const periodText = activeReport
    ? activeReport.period === 'daily'
      ? (activeTotal?.dailyDate ? `يوم ${activeTotal.dailyDate} (آخر يوم مُدخل في شهر ${selectedMonth})` : `شهر ${selectedMonth} — لا توجد إدخالات يومية`)
      : isWeeklyReport(activeReport)
      ? `${weekRange.label} / ${selectedMonth}`
      : `شهر ${selectedMonth}`
    : `شهر ${selectedMonth}`;

  const getExportRows = (total: any) => {
    if (!total) return [];
    if (total.report.key === 'weekly_quantities') {
      const wRows = getWeeklyRows(records, total.report, selectedMonth, selectedWeek);
      return wRows.map((r) => ({ ...r, count: 1 }));
    }

    const rows: any[] = [];
    // أعمدة المجموع: القيم المجمّعة فقط (الأعمدة النصية وعمود التسلسل تبقى فارغة في سطور المجموع)
    const totalsOf = (values: Record<string, any>) => {
      const o: Record<string, any> = {};
      (total.dataFields || []).forEach((f: any) => {
        const k = aggKind(total.report, f);
        o[f.name] = k === 'sum' || k === 'avg' ? (values?.[f.name] ?? '') : '';
      });
      return o;
    };
    total.divisionRows.forEach((division: any) => {
      division.branchRows.forEach((branch: any) => {
        if (branch.entries && branch.entries.length > 0) {
          branch.entries.forEach((entry: any) => {
            rows.push({ division: division.division, branch: branch.branch, count: 1, ...entry });
          });
        } else {
          rows.push({ division: division.division, branch: branch.branch, count: 0 });
        }
      });
      if (division.count > 0) {
        rows.push({ ...totalsOf(division.values), division: division.division, branch: 'مجموع الشعبة', count: division.count, isDivisionTotal: true });
      }
    });
    if (total.grandCount > 0) {
      rows.push({ ...totalsOf(total.grandValues), division: 'المجموع الكلي', branch: 'المجموع الكلي للشعب', count: total.grandCount, isGrandTotal: true });
    }
    return rows;
  };

  const exportTotalExcel = async () => {
    if (!activeTotal) return;
    const fields: ReportField[] = [{ name: 'division', label: 'الشعبة' }, { name: 'branch', label: activeTotal.rowLabel || 'الفرع / المحافظة' }, ...activeTotal.dataFields];
    await exportReportXlsx({
      fileName: `الموقف_الكلي_${sanitizeXlsxFileName(activeTotal.report.title)}_${isWeeklyReport(activeTotal.report) ? makeWeekId(selectedMonth, selectedWeek) : selectedMonth}`,
      sheetName: activeTotal.report.title,
      title: 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي',
      meta: `${activeTotal.report.title} / ${periodText}`,
      fields,
      rows: getExportRows(activeTotal),
      totals: [],
    });
    await logActivity(user, 'تصدير إكسل (الموقف الكلي للشعب)', `تم تصدير الموقف الموحد: ${activeTotal.report.title}`);
  };

  const printTotalPdf = () => {
    if (!activeTotal) return;
    const fields: ReportField[] = [{ name: 'division', label: 'الشعبة' }, { name: 'branch', label: activeTotal.rowLabel || 'الفرع / المحافظة' }, ...activeTotal.dataFields];
    const rows = getExportRows(activeTotal);
    const columnCount = fields.length;
    const fontSize = columnCount > 18 ? 7 : columnCount > 14 ? 8 : columnCount > 10 ? 10 : 12;
    const colWidthPct = (100 / columnCount).toFixed(2);
    const colGroup = fields.map(() => `<col style="width:${colWidthPct}%"/>`).join('');

    let htmlRows = '';

    const divGroups: { div: string; branches: { branch: string; rows: any[] }[] }[] = [];
    rows.forEach((r) => {
      const d = String(r.division || '').trim();
      const b = String(r.branch || '').trim();
      let dGroup = divGroups.find((g) => g.div === d);
      if (!dGroup) {
        dGroup = { div: d, branches: [] };
        divGroups.push(dGroup);
      }
      let bGroup = dGroup.branches.find((g) => g.branch === b);
      if (!bGroup) {
        bGroup = { branch: b, rows: [] };
        dGroup.branches.push(bGroup);
      }
      bGroup.rows.push(r);
    });

    divGroups.forEach((dGroup) => {
      const divRowSpan = dGroup.branches.reduce((sum, bg) => sum + bg.rows.length, 0);
      dGroup.branches.forEach((bGroup, bIndex) => {
        const branchRowSpan = bGroup.rows.length;
        bGroup.rows.forEach((row, rIndex) => {
          const isTotal = String(row.branch).includes('مجموع');
          const style = isTotal ? 'background:#e2e8f0;font-weight:900;' : '';
          const isGrandTotal = row.isGrandTotal || row.division === 'المجموع الكلي';
          const rowStyle = isGrandTotal ? 'background:#fef3c7;font-weight:900;' : style;

          let rowHtml = `<tr style="${rowStyle}">`;
          if (bIndex === 0 && rIndex === 0) {
            rowHtml += `<td rowspan="${divRowSpan}">${printEscape(row.division ?? '')}</td>`;
          }
          if (rIndex === 0) {
            rowHtml += `<td rowspan="${branchRowSpan}">${printEscape(row.branch ?? '')}</td>`;
          }

          const mergeableKeys = ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
          fields.slice(2).forEach((f) => {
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
    });

    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>${printEscape(activeTotal.report.title)}</title><style>@page{size:landscape;margin:5mm 4mm}*{box-sizing:border-box;margin:0;padding:0}html,body{width:100%;direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#11271c;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.title{background:#0c3a2a;color:#fff;text-align:center;font-weight:900;font-size:18px;line-height:1.6;padding:10px 4px;border:1px solid #111}.meta{background:#dbeafe;color:#111;text-align:center;font-weight:900;font-size:14px;padding:8px 4px;border:1px solid #111;border-top:0;margin-bottom:8px}table{width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl}th,td{border:1px solid #111;text-align:center;vertical-align:middle;padding:5px 2px;font-size:${fontSize}px;font-weight:800;line-height:1.4;white-space:normal;word-break:break-all;overflow-wrap:anywhere}th{background:#e5e7eb;font-weight:900;font-size:${Math.max(fontSize, 8)}px}tr:nth-child(even) td{background:#f8fafc}</style></head><body><div class="title">شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</div><div class="meta">${printEscape(activeTotal.report.title)} / ${printEscape(periodText)}</div><table><colgroup>${colGroup}</colgroup><thead><tr>${fields.map((f) => `<th>${printEscape(f.label)}</th>`).join('')}</tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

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
        setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 500);
    } else {
      const w = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
      if (!w) return window.print();
      w.document.open();
      w.document.write(html);
      w.document.write('<script>window.print(); window.onafterprint=function(){window.close();};<\\/script>');
      w.document.close();
    }
  };

  if (!canAccess) {
    return (
      <DashboardLayout>
        <div className="max-w-2xl mx-auto p-8 mt-16 text-center rounded-[2rem] border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
          <Globe className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h2 className="text-2xl font-black text-slate-800 dark:text-white mb-2">غير مصرح بالدخول</h2>
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
            عذراً، لا تملك صلاحية استعراض الموقف الكلي للشعب. يرجى مراجعة إدارة النظام لمنحك الصلاحية.
          </p>
          <Link href="/" className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl inline-flex items-center gap-2">
            العودة للرئيسية
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className={`min-h-screen p-4 sm:p-6 lg:p-8 transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0a1c13] text-white' : 'bg-slate-50 text-slate-900'}`} dir="rtl">
        <div className="max-w-[1600px] mx-auto space-y-8 pb-16">
          
          {/* Executive Main Navigation Header */}
          <div className={`rounded-[2.5rem] border p-6 sm:p-8 shadow-2xl backdrop-blur-2xl transition-all relative overflow-hidden ${
            theme === 'dark' 
              ? 'bg-slate-900/80 border-slate-700/60 shadow-[0_10px_40px_rgba(0,0,0,0.5)]' 
              : 'bg-white border-slate-200 shadow-xl'
          }`}>
            {/* Top ambient lights */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 blur-[100px] rounded-full pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 blur-[100px] rounded-full pointer-events-none" />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-600/30">
                    <Globe className="w-7 h-7" />
                  </div>
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2">
                      الموقف الكلي للشعب (المنصة المركزية الموحدة)
                    </h1>
                    <p className="text-xs sm:text-sm font-bold text-slate-400 mt-0.5">
                      شركة توزيع المنتجات النفطية — قسم التنسيق والمتابعة المركزي
                    </p>
                  </div>
                </div>
              </div>

              {/* Period Selectors & Global Actions */}
              <div className="flex flex-wrap items-center gap-3 no-print">
                {/* Month Picker with intelligent recorded months dropdown */}
                <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <Calendar className="w-4 h-4 text-cyan-400 mr-2" />
                  {recordedMonths.length > 0 ? (
                    <select
                      value={selectedMonth}
                      onChange={(e) => {
                        hasUserSelectedMonthRef.current = true;
                        setSelectedMonth(e.target.value);
                      }}
                      className="bg-transparent text-xs sm:text-sm font-black outline-none cursor-pointer pr-1"
                    >
                      <option value="all" className="bg-slate-900 text-cyan-300 font-black">
                        كافة الأشهر (الموقف الشامل)
                      </option>
                      {recordedMonths.map((m) => (
                        <option key={m.month} value={m.month} className="bg-slate-900 text-white font-bold">
                          شهر {m.month} ({m.count} قيد)
                        </option>
                      ))}
                      {!recordedMonths.some((m) => m.month === selectedMonth) && selectedMonth !== 'all' && (
                        <option value={selectedMonth} className="bg-slate-900 text-white font-bold">
                          شهر {selectedMonth}
                        </option>
                      )}
                    </select>
                  ) : (
                    <input
                      type="month"
                      value={selectedMonth === 'all' ? '' : selectedMonth}
                      onChange={(e) => {
                        hasUserSelectedMonthRef.current = true;
                        setSelectedMonth(e.target.value);
                      }}
                      className="bg-transparent text-xs sm:text-sm font-black outline-none cursor-pointer pr-1"
                    />
                  )}
                </div>

                {/* Week Picker (if weekly report or on general dashboard) */}
                <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <Clock className="w-4 h-4 text-indigo-400 mr-2" />
                  <select
                    value={selectedWeek}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSelectedWeek(v === 'all' ? 'all' : Number(v));
                    }}
                    className="bg-transparent text-xs sm:text-sm font-black outline-none cursor-pointer pr-1"
                  >
                    <option value="all" className="bg-slate-900 text-cyan-300 font-black">
                      كافة أسابيع الشهر (الموقف الشامل)
                    </option>
                    {[1, 2, 3, 4].map((week) => {
                      const r = getWeekRange(selectedMonth, week);
                      return (
                        <option key={week} value={week} className="bg-slate-900 text-white font-bold">
                          {r.label}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Active Report Export / Print Actions */}
                {activeTotal && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={printTotalPdf}
                      className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg transition-all"
                    >
                      <Printer className="w-4 h-4" /> حفظ PDF
                    </button>
                    <button
                      type="button"
                      onClick={exportTotalExcel}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg transition-all"
                    >
                      <Download className="w-4 h-4" /> حفظ Excel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Navigation Tabs Bar */}
            <div className="flex items-center justify-between flex-wrap gap-3 pt-6 mt-6 border-t border-slate-200/50 dark:border-slate-800 no-print">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <Link
                  href="/departments/fuel-reports?tab=home"
                  className={`px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
                    !activeReport && currentTab === 'home'
                      ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/30'
                      : theme === 'dark'
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>الرئيسية للموقف الكلي</span>
                </Link>

                <Link
                  href="/departments/fuel-reports?tab=ai_insights"
                  className={`px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
                    !activeReport && currentTab === 'ai_insights'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : theme === 'dark'
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>الملخص التحليلي ومقارنة الشعب</span>
                </Link>

                {activeReport && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">/</span>
                    <span className="px-4 py-2.5 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 text-xs sm:text-sm font-black flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      <span>{activeReport.title}</span>
                    </span>
                    <Link
                      href="/departments/fuel-reports?tab=home"
                      className="px-3 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> العودة للقائمة
                    </Link>
                  </div>
                )}
              </div>

              {/* Real-time Status Badge */}
              <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>مزامنة مباشرة لحظية مع الشعب الـ 4</span>
              </div>
            </div>
          </div>

          {/* Smart Period Alert Banner if current selected month is empty but other months have data */}
          {activeTotal && activeTotal.grandCount === 0 && recordedMonths.length > 0 && selectedMonth !== 'all' && (
            <div className="no-print rounded-2xl p-4 bg-gradient-to-r from-blue-950/70 via-slate-900/90 to-indigo-950/70 border border-cyan-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-cyan-200 font-bold text-xs sm:text-sm shadow-xl animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-cyan-400 shrink-0 animate-pulse" />
                <span>
                  شهر <span className="text-white font-black">{selectedMonth}</span> لا يحتوي على قيود لهذا الموقف، ولكن توجد <span className="underline font-black text-cyan-300">بيانات مسجلة في أشهر سابقة</span>:
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {recordedMonths.slice(0, 4).map((m) => (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => {
                      hasUserSelectedMonthRef.current = true;
                      setSelectedMonth(m.month);
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white font-black text-xs transition shadow-sm flex items-center gap-1.5 hover:scale-105"
                  >
                    <span>شهر {m.month}</span>
                    <span className="bg-cyan-950/80 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold text-cyan-200">({m.count} قيد)</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    hasUserSelectedMonthRef.current = true;
                    setSelectedMonth('all');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-black text-xs transition shadow-sm"
                >
                  عرض كافة الأشهر
                </button>
              </div>
            </div>
          )}

          {/* Duplicate Entry Alert if detected in active total */}
          {activeTotal?.divisionRows.some((d: any) => d.branchRows.some((b: any) => b.hasDuplicateWarning)) && (
            <div className={`p-4 rounded-2xl border font-bold text-sm flex items-center gap-3 ${
              theme === 'dark' ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-rose-50 border-rose-200 text-rose-600'
            }`}>
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <span>
                تنبيه: تم اكتشاف إدخالات متكررة لبعض الفروع في هذه الفترة. لضمان دقة المجاميع تم استبعاد التكرار واحتساب أحدث نسخة فقط، يرجى معالجة البيانات القديمة.
              </span>
            </div>
          )}

          {/* Unified Period Comparison & Variance Warning Banner */}
          {unifiedVarianceOverview && (
            <div className={`no-print p-4 sm:p-5 rounded-3xl border shadow-lg space-y-3 ${
              theme === 'dark'
                ? 'bg-gradient-to-br from-amber-950/40 via-slate-900/80 to-rose-950/30 border-amber-500/40 text-amber-100'
                : 'bg-gradient-to-br from-amber-50 to-rose-50/70 border-amber-300 text-amber-950'
            }`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-black text-sm sm:text-base flex flex-wrap items-center gap-2">
                      <span>مقارنة الموقف الكلي ورصد الفروقات الكبيرة</span>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        unifiedVarianceOverview.daysMatched
                          ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                      }`}>
                        {unifiedVarianceOverview.isWeekly
                          ? (unifiedVarianceOverview.daysMatched
                              ? `أيام متطابقة (${unifiedVarianceOverview.curDays} مقابل ${unifiedVarianceOverview.prevDays} أيام)`
                              : `مقارنة بالمعدل اليومي (مراعاة فرق الأيام: ${unifiedVarianceOverview.curDays} مقابل ${unifiedVarianceOverview.prevDays} أيام)`)
                          : `مقارنة شهرية مع ${unifiedVarianceOverview.prevLabel}`}
                      </span>
                    </h4>
                    <p className="text-xs font-bold text-slate-400 mt-1">
                      {unifiedVarianceOverview.reportTitle} — مقارنة مع {unifiedVarianceOverview.prevLabel} (تم إشعار الإدارة والشعب المعنية تلقائياً)
                    </p>
                  </div>
                </div>

                {unifiedVarianceOverview.grandEval.isSignificant && (
                  <div className={`px-3.5 py-2 rounded-2xl border font-mono text-xs font-black flex items-center gap-2 ${
                    unifiedVarianceOverview.grandEval.diffPct > 0
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  }`}>
                    <span>المجموع الكلي:</span>
                    <span dir="ltr">
                      {unifiedVarianceOverview.grandEval.diffPct > 0 ? '+' : ''}{unifiedVarianceOverview.grandEval.diffPct}%
                    </span>
                    <span className="text-[11px] text-slate-400 font-bold">
                      ({unifiedVarianceOverview.grandEval.currentVal.toLocaleString()} مقابل {unifiedVarianceOverview.grandEval.prevVal.toLocaleString()})
                    </span>
                  </div>
                )}
              </div>

              {unifiedVarianceOverview.divisionAlerts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-amber-500/20">
                  {unifiedVarianceOverview.divisionAlerts.map((d) => (
                    <div
                      key={d.prefix}
                      className={`p-3 rounded-2xl border flex flex-col justify-between gap-1.5 text-xs ${
                        theme === 'dark'
                          ? 'bg-slate-900/60 border-slate-700/70'
                          : 'bg-white/80 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-900 dark:text-white truncate">{d.divisionLabel}</span>
                        <span
                          dir="ltr"
                          className={`px-2 py-0.5 rounded-lg font-mono font-black shrink-0 ${
                            d.diffPct > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {d.diffPct > 0 ? '+' : ''}{d.diffPct}%
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400" dir="ltr">
                        {d.currentVal.toLocaleString()} vs {d.prevVal.toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* VIEW ROUTING */}

          {/* 1. Main Home Dashboard */}
          {!activeReport && currentTab === 'home' && (
            <div className="space-y-8">
              {/* National Pulse Cards */}
              <NationalPulseCards
                records={records}
                selectedMonth={selectedMonth}
                selectedWeek={selectedWeek}
                theme={theme}
              />

              {/* Division Compliance Matrix */}
              <DivisionComplianceMatrix
                records={records}
                selectedMonth={selectedMonth}
                selectedWeek={selectedWeek}
                theme={theme}
                onSelectReport={(key) => router.push(`/departments/fuel-reports?tab=iraq_master&report=${key}`)}
              />

              {/* National Interactive Charts */}
              <NationalCharts
                records={records}
                selectedMonth={selectedMonth}
                selectedWeek={selectedWeek}
                theme={theme}
              />

              {/* Smart Reports Directory */}
              <div>
                <div className="mb-4">
                  <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2">
                    <Layers className="w-6 h-6 text-cyan-400" />
                    دليل المواقف الموحدة للشعب الأربعة
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-slate-400 mt-1">
                    استعراض الموقف الكلي لأي من الأنشطة الـ 14 المعتمدة مع إمكانية التصفية الفورية
                  </p>
                </div>
                <SmartReportDirectory
                  records={records}
                  selectedMonth={selectedMonth}
                  selectedWeek={selectedWeek}
                  theme={theme}
                />
              </div>
            </div>
          )}

          {/* 2. Analytical Insights Tab */}
          {!activeReport && currentTab === 'ai_insights' && (
            <div>
              <CrossDivisionMatrix
                records={records}
                selectedMonth={selectedMonth}
                selectedWeek={selectedWeek}
                theme={theme}
              />
            </div>
          )}

          {/* 3. Unified Monthly Report View */}
          {activeTotal && activeTotal.report.key !== 'weekly_quantities' && (
            <div>
              <UnifiedGlassDashboard
                item={activeTotal}
                prevItem={previousTotal}
                prevLabel={previousPeriod?.label || ''}
                periodText={periodText}
                theme={theme}
                exportTotalExcel={exportTotalExcel}
                printTotalPdf={printTotalPdf}
              />
            </div>
          )}

          {/* 4. Unified Weekly Fuel Report View */}
          {activeTotal && activeTotal.report.key === 'weekly_quantities' && (
            <div className="space-y-6">
              <div className="flex justify-center gap-3 no-print">
                <button
                  type="button"
                  onClick={() => setWeeklyViewMode('tables')}
                  className={`px-6 py-3 rounded-2xl font-black text-sm transition-all ${
                    weeklyViewMode === 'tables'
                      ? 'bg-cyan-600 text-white shadow-xl shadow-cyan-600/30'
                      : theme === 'dark'
                      ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  الموقف التحليلي الشامل (الجدول الذكي)
                </button>
                <button
                  type="button"
                  onClick={() => setWeeklyViewMode('dashboard')}
                  className={`px-6 py-3 rounded-2xl font-black text-sm transition-all ${
                    weeklyViewMode === 'dashboard'
                      ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-600/30'
                      : theme === 'dark'
                      ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  المؤشرات والنمو بالمنتجات (Executive Dashboard)
                </button>
              </div>

              {weeklyViewMode === 'tables' ? (
                <WeeklyQuantitiesViews
                  records={records}
                  selectedMonth={selectedMonth}
                  selectedWeek={selectedWeek}
                  theme={theme}
                  report={activeTotal.report}
                  periodText={periodText}
                />
              ) : (
                <WeeklyInfographicDashboard
                  records={records}
                  selectedMonth={selectedMonth}
                  selectedWeek={selectedWeek}
                  theme={theme}
                  report={activeTotal.report}
                  periodText={periodText}
                />
              )}
            </div>
          )}

        </div>
      </div>
    </DashboardLayout>
  );
}

// -------------------------------------------------------------
// Weekly Rows Generator for weekly_quantities
// -------------------------------------------------------------
const getWeeklyRows = (records: any, report: any, selectedMonth: string, selectedWeek: number | string) => {
  if (!report || report.key !== 'weekly_quantities') return [];
  const weekId = makeWeekId(selectedMonth, selectedWeek);
  let allRows: any[] = [];

  DIVISION_PREFIXES.forEach((prefix) => {
    const rows = getDivisionReportRows(records, prefix, report);
    const periodRows = rows.filter((r: any) => 
      matchesReportPeriod(r, {
        periodType: 'weekly',
        targetMonth: selectedMonth,
        targetWeek: selectedWeek,
        reportKey: report.key
      })
    );
    const provinces = DIVISION_PROVINCES[prefix] || [];

    provinces.forEach((province) => {
      const entries = periodRows.filter((row: any) => {
        return isMatchingBranch(row.branch, province);
      });

      const validEntries = entries.filter((r: any) => {
        const p = String(r.product || getReportRowValue(r, { name: 'product', label: 'المنتوج', aliases: ['المنتوج', 'نوع المنتوج', 'المنتج', 'المادة'] }) || '').trim();
        return p && !p.includes('[object') && p !== 'undefined' && p !== 'null' && !p.includes('مجموع');
      });

      if (validEntries.length > 0) {
        validEntries.forEach((r: any) => {
          allRows.push({
            ...r,
            division: DIVISION_LABELS[prefix],
            branch: province,
            gasOutlets: toNumber(getReportRowValue(r, { name: 'gasOutlets', label: 'عدد منافذ الغاز', aliases: ['عدد منافذ الغاز', 'منافذ الغاز'] }) || r.gasOutlets),
            gasOilOutlets: toNumber(getReportRowValue(r, { name: 'gasOilOutlets', label: 'عدد منافذ زيت الغاز', aliases: ['عدد منافذ زيت الغاز', 'منافذ زيت الغاز'] }) || r.gasOilOutlets),
            whiteOilOutlets: toNumber(getReportRowValue(r, { name: 'whiteOilOutlets', label: 'عدد منافذ النفط الأبيض', aliases: ['عدد منافذ النفط الأبيض', 'منافذ النفط الأبيض'] }) || r.whiteOilOutlets),
            govStations: toNumber(getReportRowValue(r, { name: 'govStations', label: 'عدد المحطات الحكومي', aliases: ['عدد المحطات الحكومية', 'المحطات الحكومي'] }) || r.govStations),
            privateStations: toNumber(getReportRowValue(r, { name: 'privateStations', label: 'عدد المحطات الأهلية', aliases: ['عدد المحطات الاهلي', 'المحطات الأهلية'] }) || r.privateStations),
            product: String(getReportRowValue(r, { name: 'product', label: 'المنتوج', aliases: ['المنتوج', 'نوع المنتوج', 'المنتج', 'المادة'] }) || r.product || '—'),
            weeklyQty: toNumber(getReportRowValue(r, { name: 'weeklyQty', label: 'الكمية المجهزة أسبوعياً', aliases: ['الكمية المجهزة أسبوعياً', 'الكمية المجهزة'] }) || r.weeklyQty),
            previousWeekQty: toNumber(getReportRowValue(r, { name: 'previousWeekQty', label: 'تجهيز الأسبوع السابق', aliases: ['تجهيز الأسبوع السابق', 'الأسبوع السابق'] }) || r.previousWeekQty),
            dailyAverage: toNumber(getReportRowValue(r, { name: 'dailyAverage', label: 'المعدل اليومي', aliases: ['المعدل اليومي', 'معدل يومي'] }) || r.dailyAverage),
            govWeeklyQty: toNumber(getReportRowValue(r, { name: 'govWeeklyQty', label: 'كمية تجهيز الحكومي الأسبوعي', aliases: ['كمية تجهيز الحكومي الأسبوعي', 'تجهيز الحكومي'] }) || r.govWeeklyQty),
            privateWeeklyQty: toNumber(getReportRowValue(r, { name: 'privateWeeklyQty', label: 'كمية تجهيز الأهلي الأسبوعي', aliases: ['كمية تجهيز الأهلي الأسبوعي', 'تجهيز الأهلي'] }) || r.privateWeeklyQty),
            supplySource: String(getReportRowValue(r, { name: 'supplySource', label: 'جهة التجهيز', aliases: ['جهة التجهيز', 'موقع التجهيز'] }) || r.supplySource || ''),
            notes: String(getReportRowValue(r, { name: 'notes', label: 'الملاحظات', aliases: ['الملاحظات', 'ملاحظات'] }) || r.notes || '')
          });
        });
      } else {
        allRows.push({
          id: `empty-${prefix}-${province}-${weekId}`,
          division: DIVISION_LABELS[prefix],
          branch: province,
          gasOutlets: 0,
          gasOilOutlets: 0,
          whiteOilOutlets: 0,
          govStations: 0,
          privateStations: 0,
          product: '—',
          weeklyQty: 0,
          previousWeekQty: 0,
          dailyAverage: 0,
          govWeeklyQty: 0,
          privateWeeklyQty: 0,
          supplySource: '',
          notes: '',
          isEmpty: true,
        });
      }
    });
  });

  const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'مجموع البنزين', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل', '—'];
  const getProductOrder = (p: string) => {
    const idx = productsOrder.findIndex((x) => x === String(p).trim());
    return idx === -1 ? 99 : idx;
  };

  const benzeneProducts = ['بنزين سوبر', 'سوبر', 'بنزين محسن', 'محسن', 'بنزين عادي', 'عادي', 'بنزين ممتاز', 'ممتاز'];
  const processedRows: any[] = [];
  const branchRowsMap = new Map<string, any[]>();

  const filteredRows = allRows.filter((r) => !String(r.product || '').trim().includes('مجموع'));

  filteredRows.forEach((r) => {
    const b = `${r.division}-${r.branch}`;
    if (!branchRowsMap.has(b)) branchRowsMap.set(b, []);
    branchRowsMap.get(b)!.push(r);
  });

  branchRowsMap.forEach((branchRows, branchKey) => {
    const benzeneRows: any[] = [];

    branchRows.forEach((r) => {
      processedRows.push(r);
      const prod = String(r.product || '').trim();
      if (benzeneProducts.includes(prod)) benzeneRows.push(r);
    });

    if (benzeneRows.length > 0) {
      const anyR = benzeneRows[0];
      const totalRow = {
        ...anyR,
        product: 'مجموع البنزين',
        weeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.weeklyQty) || 0), 0),
        previousWeekQty: benzeneRows.reduce((sum, r) => sum + (Number(r.previousWeekQty) || 0), 0),
        dailyAverage: benzeneRows.reduce((sum, r) => sum + (Number(r.dailyAverage) || 0), 0),
        govWeeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.govWeeklyQty) || 0), 0),
        privateWeeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.privateWeeklyQty) || 0), 0),
        id: `virtual-total-${branchKey}`,
      };
      processedRows.push(totalRow);
    }
  });

  allRows = processedRows;

  allRows.sort((a, b) => {
    const divOrder = DIVISION_PREFIXES.map((p) => DIVISION_LABELS[p]);
    const divIdxA = divOrder.indexOf(a.division);
    const divIdxB = divOrder.indexOf(b.division);
    if (divIdxA !== divIdxB) return (divIdxA === -1 ? 99 : divIdxA) - (divIdxB === -1 ? 99 : divIdxB);

    if (a.branch !== b.branch) {
      const prefixA = DIVISION_PREFIXES.find((p) => DIVISION_LABELS[p] === a.division);
      const provList = prefixA ? DIVISION_PROVINCES[prefixA] : [];
      const provIdxA = provList.indexOf(a.branch);
      const provIdxB = provList.indexOf(b.branch);
      if (provIdxA !== provIdxB && provIdxA !== -1 && provIdxB !== -1) return provIdxA - provIdxB;
      return String(a.branch).localeCompare(String(b.branch));
    }
    return getProductOrder(a.product) - getProductOrder(b.product);
  });

  let totalGasOutlets = 0;
  let totalGasOilOutlets = 0;
  let totalWhiteOilOutlets = 0;
  let totalGovStations = 0;
  let totalPrivStations = 0;

  branchRowsMap.forEach((rows) => {
    totalGasOutlets += Math.max(0, ...rows.map((r) => Number(r.gasOutlets) || 0));
    totalGasOilOutlets += Math.max(0, ...rows.map((r) => Number(r.gasOilOutlets) || 0));
    totalWhiteOilOutlets += Math.max(0, ...rows.map((r) => Number(r.whiteOilOutlets) || 0));
    totalGovStations += Math.max(0, ...rows.map((r) => Number(r.govStations) || 0));
    totalPrivStations += Math.max(0, ...rows.map((r) => Number(r.privateStations) || 0));
  });

  const grandTotals = new Map<string, any>();
  allRows.forEach((r) => {
    const prod = String(r.product || '').trim();
    if (r.isEmpty || prod === '—' || !prod) return;
    if (!grandTotals.has(prod)) {
      grandTotals.set(prod, {
        division: 'المجموع الكلي',
        branch: 'المجموع الكلي للشعب',
        product: prod,
        gasOutlets: totalGasOutlets,
        gasOilOutlets: totalGasOilOutlets,
        whiteOilOutlets: totalWhiteOilOutlets,
        govStations: totalGovStations,
        privateStations: totalPrivStations,
        weeklyQty: 0,
        previousWeekQty: 0,
        dailyAverage: 0,
        govWeeklyQty: 0,
        privateWeeklyQty: 0,
        id: `grand-total-${prod}`,
        isGrandTotal: true,
      });
    }
    const t = grandTotals.get(prod);
    t.weeklyQty += Number(r.weeklyQty) || 0;
    t.previousWeekQty += Number(r.previousWeekQty) || 0;
    t.dailyAverage += Number(r.dailyAverage) || 0;
    t.govWeeklyQty += Number(r.govWeeklyQty) || 0;
    t.privateWeeklyQty += Number(r.privateWeeklyQty) || 0;
  });

  const grandRows = Array.from(grandTotals.values()).sort((a, b) => getProductOrder(a.product) - getProductOrder(b.product));

  return [...allRows, ...grandRows];
};

// -------------------------------------------------------------
// Weekly Quantities Detailed Views
// -------------------------------------------------------------
function WeeklyQuantitiesViews({ records, selectedMonth, selectedWeek, theme, report, periodText }: any) {
  const mainTableContainerRef = React.useRef<HTMLDivElement>(null);
  const [mainTableZoom, setMainTableZoom] = useState(1.0);
  const allRows = useMemo(() => getWeeklyRows(records, report, selectedMonth, selectedWeek), [records, report, selectedMonth, selectedWeek]);
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState<string>('all');
  const [searchTable, setSearchTable] = useState<string>('');

  const filteredRows = useMemo(() => {
    return allRows.filter((r) => {
      if (r.isGrandTotal) return true; // keep grand total
      if (selectedDivisionFilter !== 'all' && r.division !== selectedDivisionFilter) return false;
      if (searchTable.trim()) {
        const q = searchTable.toLowerCase().trim();
        const mBranch = String(r.branch || '').toLowerCase().includes(q);
        const mProd = String(r.product || '').toLowerCase().includes(q);
        const mDiv = String(r.division || '').toLowerCase().includes(q);
        return mBranch || mProd || mDiv;
      }
      return true;
    });
  }, [allRows, selectedDivisionFilter, searchTable]);

  return (
    <div className={`space-y-6 font-sans print:p-0 print:space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
      {/* Header Banner */}
      <div className={`relative overflow-hidden rounded-[2.5rem] p-8 border shadow-2xl backdrop-blur-2xl ${
        theme === 'dark'
          ? 'bg-slate-900/80 border-slate-700/60 shadow-[0_0_40px_rgba(6,182,212,0.15)]'
          : 'bg-white border-slate-200 shadow-xl'
      }`}>
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex-1 text-right">
            <h1 className="text-3xl md:text-4xl font-black text-petrol-800 dark:text-petrol-100">
              {report.title}
            </h1>
            <p className="mt-2 text-base font-bold text-slate-400">
              الموقف الكلي للشعب الأربعة — {periodText}
            </p>
          </div>

          <div className="flex items-center gap-3 no-print">
            <button
              onClick={() => printDetailedTablePdf(allRows, periodText, report.title)}
              className="px-5 py-3 rounded-2xl font-black flex items-center gap-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-xl transition-all hover:scale-105"
            >
              <Printer className="w-5 h-5" /> طباعة التقرير التفصيلي (PDF)
            </button>
          </div>
        </div>

        {/* Division Filters & Search */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-6 mt-6 border-t border-slate-200/50 dark:border-slate-800 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDivisionFilter('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                selectedDivisionFilter === 'all'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'bg-slate-800/60 text-slate-400 hover:text-white'
              }`}
            >
              كافة الشعب الأربعة (الموقف الكلي)
            </button>
            {DIVISION_PREFIXES.map((p) => {
              const label = DIVISION_LABELS[p];
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelectedDivisionFilter(label)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                    selectedDivisionFilter === label
                      ? 'bg-cyan-600 text-white shadow-md'
                      : 'bg-slate-800/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTable}
              onChange={(e) => setSearchTable(e.target.value)}
              placeholder="بحث في الجدول (محافظة / منتوج)..."
              className="w-full pr-9 pl-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800/80 border border-slate-700 text-white outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      {/* شريط أدوات التحكم بسلايد الجدول والتكبير والتصغير والملاءمة */}
      <TableControlToolbar
        containerRef={mainTableContainerRef}
        zoom={mainTableZoom}
        onZoomChange={setMainTableZoom}
        targetContentWidth={1600}
        tableName="الموقف التراكمي الشامل لتوزيع المنتجات النفطية لكافة فروع العراق"
        className="mb-4 no-print"
      />

      {/* The Smart Table */}
      <div className={`rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl overflow-hidden ${
        theme === 'dark' ? 'bg-slate-900/70 border-slate-700/60' : 'bg-white border-slate-200'
      }`}>
        <div 
          ref={mainTableContainerRef}
          className="overflow-x-auto max-h-[750px] print:max-h-none print:overflow-visible transition-transform duration-150 origin-top-right"
          style={{ zoom: mainTableZoom }}
        >
          <table className="w-full min-w-[1400px] print:min-w-0 text-sm print:text-[7px] text-center">
            <thead className="sticky top-0 z-20 shadow-md">
              <tr className={theme === 'dark' ? 'text-slate-300 bg-slate-800' : 'text-slate-700 bg-slate-100'}>
                <th className="p-4 font-black text-right pr-6">الشعبة</th>
                <th className="p-4 font-black">الفرع / المحافظة</th>
                <th className="p-4 font-black">منافذ الغاز</th>
                <th className="p-4 font-black">زيت الغاز</th>
                <th className="p-4 font-black">النفط الأبيض</th>
                <th className="p-4 font-black">محطات حكومي</th>
                <th className="p-4 font-black">محطات أهلي</th>
                <th className="p-4 font-black text-emerald-400">المنتوج</th>
                <th className="p-4 font-black text-rose-400">مجهزة أسبوعياً (لتر)</th>
                <th className="p-4 font-black">الأسبوع السابق</th>
                <th className="p-4 font-black text-cyan-400">المعدل اليومي</th>
                <th className="p-4 font-black text-blue-400">تجهيز حكومي</th>
                <th className="p-4 font-black text-emerald-400">تجهيز أهلي</th>
                <th className="p-4 font-black">جهة التجهيز</th>
                <th className="p-4 font-black">ملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="p-8 text-slate-400 font-bold">
                    لا توجد بيانات مسجلة مطابقة لمعايير الفلترة
                  </td>
                </tr>
              ) : (
                (() => {
                  let currentDivision = '';
                  return filteredRows.map((row, index) => {
                    const isNewDivision = row.division !== currentDivision;
                    let divisionRowSpan = 0;
                    if (isNewDivision) {
                      currentDivision = row.division;
                      divisionRowSpan = filteredRows.filter((r: any) => r.division === currentDivision).length;
                    }

                    const prevRow = filteredRows[index - 1];
                    const isNewBranch = !prevRow || row.division !== prevRow.division || row.branch !== prevRow.branch;
                    const branchRowSpan = isNewBranch
                      ? filteredRows.filter((r: any) => r.division === row.division && r.branch === row.branch).length
                      : 0;

                    const isSumRow = String(row.product).includes('المجموع') || row.isGrandTotal;

                    return (
                      <tr
                        key={row.id || index}
                        className={`transition-colors ${
                          theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                        } ${
                          row.isGrandTotal
                            ? theme === 'dark'
                              ? 'bg-gradient-to-r from-cyan-950/40 via-blue-950/40 to-slate-900 font-black text-cyan-300'
                              : 'bg-cyan-50 font-black text-cyan-900'
                            : isSumRow
                            ? theme === 'dark'
                              ? 'bg-amber-950/20 font-black'
                              : 'bg-amber-50 font-black'
                            : ''
                        }`}
                      >
                        {isNewDivision && (
                          <td
                            rowSpan={divisionRowSpan}
                            className={`p-3 font-black align-middle text-right pr-6 ${
                              theme === 'dark'
                                ? 'text-cyan-400 border-l border-white/5 bg-slate-900/60'
                                : 'text-cyan-800 border-l border-slate-200 bg-slate-50'
                            }`}
                          >
                            {row.division}
                          </td>
                        )}
                        {isNewBranch && (
                          <td
                            rowSpan={branchRowSpan}
                            className={`p-3 font-bold align-middle ${
                              theme === 'dark' ? 'text-slate-300 border-l border-white/5' : 'text-slate-800 border-l border-slate-200'
                            }`}
                          >
                            {row.branch}
                          </td>
                        )}
                        {isNewBranch && (
                          <td rowSpan={branchRowSpan} className="p-3 font-mono border-l border-white/5 align-middle">
                            {row.gasOutlets}
                          </td>
                        )}
                        {isNewBranch && (
                          <td rowSpan={branchRowSpan} className="p-3 font-mono border-l border-white/5 align-middle">
                            {row.gasOilOutlets}
                          </td>
                        )}
                        {isNewBranch && (
                          <td rowSpan={branchRowSpan} className="p-3 font-mono border-l border-white/5 align-middle">
                            {row.whiteOilOutlets}
                          </td>
                        )}
                        {isNewBranch && (
                          <td rowSpan={branchRowSpan} className="p-3 font-mono border-l border-white/5 align-middle font-bold text-blue-400">
                            {row.govStations}
                          </td>
                        )}
                        {isNewBranch && (
                          <td rowSpan={branchRowSpan} className="p-3 font-mono border-l border-white/5 align-middle font-bold text-emerald-400">
                            {row.privateStations}
                          </td>
                        )}
                        <td className={`p-3 font-bold ${isSumRow ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {row.product}
                        </td>
                        <td className="p-3 font-mono font-black text-rose-400">
                          {(Number(row.weeklyQty) || 0).toLocaleString()}
                        </td>
                        <td className="p-3 font-mono">
                          {(Number(row.previousWeekQty) || 0).toLocaleString()}
                        </td>
                        <td className="p-3 font-mono font-black text-cyan-400">
                          {(Number(row.dailyAverage) || 0).toLocaleString()}
                        </td>
                        <td className="p-3 font-mono text-blue-400">
                          {row.govWeeklyQty ? (Number(row.govWeeklyQty) || 0).toLocaleString() : ''}
                        </td>
                        <td className="p-3 font-mono text-emerald-400">
                          {row.privateWeeklyQty ? (Number(row.privateWeeklyQty) || 0).toLocaleString() : ''}
                        </td>
                        <td className="p-3 text-xs opacity-75">{row.supplySource || ''}</td>
                        <td className="p-3 text-xs opacity-65">{row.notes || ''}</td>
                      </tr>
                    );
                  });
                })()
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// Unified Glass Dashboard for Monthly Reports
// -------------------------------------------------------------
function UnifiedGlassDashboard({ item, prevItem, prevLabel, periodText, theme, exportTotalExcel, printTotalPdf }: any) {
  const detailTableContainerRef = React.useRef<HTMLDivElement>(null);
  const [detailTableZoom, setDetailTableZoom] = useState(1.0);
  const fields = item.dataFields || [];
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState<string>('all');
  const [searchTable, setSearchTable] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'kpis' | 'cards' | 'study'>('table');

  // المؤشرات = الحقول التي تُجمع فعلاً (عمود التسلسل «ت» والنسب لا تدخل)
  const sumFields = fields.filter((f: any) => aggKind(item.report, f) === 'sum');
  const avgFields = fields.filter((f: any) => aggKind(item.report, f) === 'avg');
  const kpiFields = sumFields.slice(0, 4);
  const mainKpi = kpiFields[0];

  let topBranch: any = null;
  let bottomBranch: any = null;
  let barChartData: any[] = [];

  if (mainKpi) {
    const branchesData = item.divisionRows.flatMap((d: any) => d.branchRows).filter((b: any) => b.count > 0);
    branchesData.sort((a: any, b: any) => (Number(b.values[mainKpi.name]) || 0) - (Number(a.values[mainKpi.name]) || 0));
    if (branchesData.length > 0) {
      topBranch = branchesData[0];
      bottomBranch = branchesData[branchesData.length - 1];
      barChartData = branchesData.slice(0, 10).map((b: any) => ({
        name: b.branch,
        value: Number(b.values[mainKpi.name]) || 0,
      }));
    }
  }

  // Filter division rows based on selectedDivisionFilter
  const displayDivisionRows = useMemo(() => {
    if (selectedDivisionFilter === 'all') return item.divisionRows;
    return item.divisionRows.filter((d: any) => d.division === selectedDivisionFilter || d.prefix === selectedDivisionFilter);
  }, [item.divisionRows, selectedDivisionFilter]);

  return (
    <div className={`space-y-8 font-sans print:p-0 print:space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
      {/* Header Banner */}
      <div className={`relative overflow-hidden rounded-[2.5rem] p-8 border shadow-2xl backdrop-blur-2xl ${
        theme === 'dark' ? 'bg-slate-900/80 border-slate-700/60 shadow-[0_0_40px_rgba(6,182,212,0.15)]' : 'bg-white border-slate-200 shadow-xl'
      }`}>
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex-1 text-right">
            <h1 className="text-3xl md:text-4xl font-black text-petrol-800 dark:text-petrol-100">
              {item.report.title}
            </h1>
            <p className="mt-2 text-base font-bold text-slate-400">
              الموقف الكلي للشعب الأربعة — {periodText}
            </p>
          </div>

          <div className="flex items-center gap-3 no-print">
            <button
              onClick={printTotalPdf}
              className="px-5 py-3 rounded-2xl font-black flex items-center gap-2 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white shadow-xl transition-all hover:scale-105"
            >
              <Printer className="w-5 h-5" /> طباعة الموقف الموحد (PDF)
            </button>
            <button
              onClick={exportTotalExcel}
              className="px-5 py-3 rounded-2xl font-black flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xl transition-all hover:scale-105"
            >
              <Download className="w-5 h-5" /> تصدير Excel
            </button>
          </div>
        </div>

        {/* Division Filter Pills & View Mode */}
        <div className="flex flex-col lg:flex-row items-center justify-between gap-4 pt-6 mt-6 border-t border-slate-200/50 dark:border-slate-800 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDivisionFilter('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                selectedDivisionFilter === 'all'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'bg-slate-800/60 text-slate-400 hover:text-white'
              }`}
            >
              الموقف الكلي (كافة الشعب)
            </button>
            {DIVISION_PREFIXES.map((p) => {
              const label = DIVISION_LABELS[p];
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelectedDivisionFilter(label)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                    selectedDivisionFilter === label
                      ? 'bg-cyan-600 text-white shadow-md'
                      : 'bg-slate-800/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 lg:w-64">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTable}
                onChange={(e) => setSearchTable(e.target.value)}
                placeholder="بحث في الجدول..."
                className="w-full pr-9 pl-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800/80 border border-slate-700 text-white outline-none focus:border-cyan-500"
              />
            </div>

            {/* View Mode Buttons */}
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg text-xs font-black ${
                  viewMode === 'table' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="عرض الجدول"
              >
                <Table2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kpis')}
                className={`p-1.5 rounded-lg text-xs font-black ${
                  viewMode === 'kpis' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="المؤشرات والرسوم"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-lg text-xs font-black ${
                  viewMode === 'cards' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="بطاقات الشعب"
              >
                <Layers className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('study')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 ${
                  viewMode === 'study' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="الدراسة التحليلية والإنفوغرافيك بالنسب"
              >
                <Sparkles className="w-4 h-4" /> الدراسة والإنفوغرافيك
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`p-6 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 ${
          theme === 'dark' ? 'bg-slate-900/70 border-slate-800 shadow-lg' : 'bg-white border-slate-200 shadow-md'
        }`}>
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 text-cyan-400">
            <BarChart3 className="w-20 h-20" />
          </div>
          <p className="text-xs font-black text-slate-400 mb-1">إجمالي القيود والإدخالات</p>
          <h3 className="text-3xl font-black font-mono text-cyan-400">{item.grandCount.toLocaleString()}</h3>
        </div>

        {kpiFields.map((kpi: any) => (
          <div
            key={kpi.name}
            className={`p-6 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 ${
              theme === 'dark' ? 'bg-slate-900/70 border-slate-800 shadow-lg' : 'bg-white border-slate-200 shadow-md'
            }`}
          >
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 text-indigo-400">
              <PieChart className="w-20 h-20" />
            </div>
            <p className="text-xs font-black text-slate-400 mb-1">{kpi.label}</p>
            <h3 className="text-3xl font-black font-mono text-white">
              {(item.grandValues[kpi.name] || 0).toLocaleString()}
            </h3>
          </div>
        ))}
      </div>

      {/* Charts & Analytics Section (if in kpis mode or default) */}
      {(viewMode === 'kpis' || viewMode === 'table') && mainKpi && barChartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Top / Bottom Branch */}
          <div className="space-y-4 flex flex-col justify-between">
            {topBranch && (
              <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden flex-1 ${
                theme === 'dark' ? 'bg-slate-900/70 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'
              }`}>
                <div className="flex items-center gap-2 mb-2 text-emerald-400 font-black text-xs">
                  <TrendingUp className="w-4 h-4" /> الفرع الأعلى تسجيلاً
                </div>
                <h4 className="text-2xl font-black text-slate-900 dark:text-white">{topBranch.branch}</h4>
                <p className="text-xs text-slate-400 font-bold mb-3">{topBranch.division}</p>
                <div className="text-2xl font-mono font-black text-emerald-400">
                  {(topBranch.values[mainKpi.name] || 0).toLocaleString()}
                </div>
              </div>
            )}

            {bottomBranch && (
              <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden flex-1 ${
                theme === 'dark' ? 'bg-slate-900/70 border-rose-500/30' : 'bg-rose-50 border-rose-200'
              }`}>
                <div className="flex items-center gap-2 mb-2 text-rose-400 font-black text-xs">
                  <TrendingDown className="w-4 h-4" /> الفرع الأقل تسجيلاً
                </div>
                <h4 className="text-2xl font-black text-slate-900 dark:text-white">{bottomBranch.branch}</h4>
                <p className="text-xs text-slate-400 font-bold mb-3">{bottomBranch.division}</p>
                <div className="text-2xl font-mono font-black text-rose-400">
                  {(bottomBranch.values[mainKpi.name] || 0).toLocaleString()}
                </div>
              </div>
            )}
          </div>

          {/* Bar Chart */}
          <div className={`lg:col-span-2 p-6 rounded-[2.5rem] border backdrop-blur-xl ${
            theme === 'dark' ? 'bg-slate-900/70 border-slate-700/60 shadow-xl' : 'bg-white border-slate-200 shadow-md'
          }`}>
            <h3 className="font-black text-base flex items-center gap-2 mb-4">
              <BarChart3 className="w-5 h-5 text-cyan-400" /> ترتيب أعلى 10 فروع ({mainKpi.label})
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#ffffff10' : '#00000010'} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: 'bold' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 'bold' }} tickFormatter={(val) => val.toLocaleString()} />
                  <Tooltip contentStyle={{ backgroundColor: theme === 'dark' ? '#12201acc' : '#ffffffcc', borderRadius: '16px', border: 'none', fontWeight: 'bold' }} />
                  <Bar dataKey="value" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* الدراسة التحليلية والإنفوغرافيك بالنسب */}
      {viewMode === 'study' && (
        <MonthlyStudyInfographic
          item={item}
          prevItem={prevItem}
          prevLabel={prevLabel}
          periodText={periodText}
          theme={theme}
          sumFields={sumFields.map((f: any) => ({ name: f.name, label: f.label }))}
          avgFields={avgFields.map((f: any) => ({ name: f.name, label: f.label }))}
        />
      )}

      {/* The Unified Table View */}
      {(viewMode === 'table' || viewMode === 'kpis') && (
        <>
          <TableControlToolbar
            containerRef={detailTableContainerRef}
            zoom={detailTableZoom}
            onZoomChange={setDetailTableZoom}
            targetContentWidth={1500}
            tableName={item?.report?.title || "جدول التقرير الموحد"}
            className="mb-4 no-print"
          />
          <div className={`rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl overflow-hidden ${
            theme === 'dark' ? 'bg-slate-900/70 border-slate-700/60' : 'bg-white border-slate-200'
          }`}>
            <div 
              ref={detailTableContainerRef}
              className="overflow-x-auto max-h-[750px] print:max-h-none print:overflow-visible transition-transform duration-150 origin-top-right"
              style={{ zoom: detailTableZoom }}
            >
              <table className="w-full min-w-[1200px] text-sm text-center">
              <thead className="sticky top-0 z-20 shadow-md">
                <tr className={theme === 'dark' ? 'text-slate-300 bg-slate-800' : 'text-slate-700 bg-slate-100'}>
                  <th className="p-4 font-black text-right pr-6">الشعبة</th>
                  <th className="p-4 font-black">{item.rowLabel || 'الفرع / المحافظة'}</th>
                  <th className="p-4 font-black">الإدخالات</th>
                  {fields.map((f: any) => (
                    <th key={f.name} className="p-4 font-black">{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {displayDivisionRows.map((division: any, divIdx: number) => {
                  let isDivisionFirst = true;
                  const divisionRowSpan = division.branchRows.reduce((acc: number, b: any) => acc + (b.entries?.length || 1), 0);

                  return (
                    <React.Fragment key={division.prefix}>
                      {division.branchRows.map((branch: any) => {
                        const branchRowSpan = branch.entries?.length || 1;
                        const entriesList = branch.entries && branch.entries.length > 0 ? branch.entries : [{ isEmpty: true }];

                        // Filter entries if search query is present
                        const matchesSearch = !searchTable.trim() || String(branch.branch).toLowerCase().includes(searchTable.toLowerCase().trim());
                        if (!matchesSearch) return null;

                        return (
                          <React.Fragment key={`${division.prefix}-${branch.branch}`}>
                            {entriesList.map((entry: any, index: number) => {
                              const isBranchFirst = index === 0;
                              const renderDivisionCell = isDivisionFirst && isBranchFirst;
                              if (renderDivisionCell) isDivisionFirst = false;

                              return (
                                <tr
                                  key={`${branch.branch}-entry-${index}`}
                                  className={`transition-colors ${
                                    theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  {renderDivisionCell && (
                                    <td
                                      rowSpan={divisionRowSpan}
                                      className={`p-3 font-black align-middle text-right pr-6 ${
                                        theme === 'dark'
                                          ? 'text-cyan-400 border-l border-white/5 bg-slate-900/60'
                                          : 'text-cyan-800 border-l border-slate-200 bg-slate-50'
                                      }`}
                                    >
                                      {division.division}
                                    </td>
                                  )}
                                  {isBranchFirst && (
                                    <td
                                      rowSpan={branchRowSpan}
                                      className={`p-3 font-bold align-middle ${
                                        theme === 'dark' ? 'text-slate-300 border-l border-white/5' : 'text-slate-800 border-l border-slate-200'
                                      }`}
                                    >
                                      {branch.branch}
                                    </td>
                                  )}
                                  <td className="p-3">
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                                      entry.isEmpty
                                        ? 'bg-rose-500/20 text-rose-400'
                                        : 'bg-emerald-500/20 text-emerald-400'
                                    }`}>
                                      {entry.isEmpty ? 0 : 1}
                                    </span>
                                  </td>
                                  {fields.map((f: any) => {
                                    const rawVal = getReportRowValue(entry, f);
                                    const isNumeric = f.type === 'number' || f.total;
                                    const isPercent = isPercentageField(f);
                                    const displayVal = entry.isEmpty 
                                      ? '-' 
                                      : isPercent && rawVal !== '' && rawVal !== null && rawVal !== undefined
                                      ? `${Number(rawVal)}%`
                                      : isNumeric && rawVal !== '' && rawVal !== null && rawVal !== undefined
                                      ? Number(rawVal).toLocaleString()
                                      : String(rawVal ?? '-');
                                    return (
                                      <td key={f.name} className={`p-3 ${isNumeric ? 'font-mono font-bold' : ''}`}>
                                        {displayVal}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        );
                      })}
                      {/* مجموع الشعبة */}
                      {division.count > 0 && !searchTable.trim() && (
                        <tr className={`font-black ${theme === 'dark' ? 'bg-slate-800/80 text-amber-300' : 'bg-amber-50 text-amber-900'}`}>
                          <td colSpan={2} className="p-3 text-right pr-6">مجموع {division.division}</td>
                          <td className="p-3">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-amber-500/20">{division.count}</span>
                          </td>
                          {fields.map((f: any) => {
                            const k = aggKind(item.report, f);
                            const v = division.values[f.name];
                            return (
                              <td key={f.name} className="p-3 font-mono">
                                {(k === 'sum' || k === 'avg') && v !== undefined && v !== '' ? `${Number(v).toLocaleString()}${isPercentageField(f) ? '%' : ''}` : '-'}
                              </td>
                            );
                          })}
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}

                {/* Grand Total Row */}
                {selectedDivisionFilter === 'all' && !searchTable.trim() && (
                <tr className={`font-black text-base shadow-inner ${
                  theme === 'dark'
                    ? 'bg-gradient-to-r from-cyan-950/60 via-blue-950/60 to-slate-900 text-cyan-300'
                    : 'bg-gradient-to-r from-cyan-100 to-blue-100 text-slate-800'
                }`}>
                  <td colSpan={2} className="p-5 text-right pr-6">
                    المجموع الكلي للشعب الأربعة
                  </td>
                  <td className="p-5">
                    <span className="px-3 py-1 rounded-full text-xs font-mono bg-cyan-500/20 text-cyan-300">
                      {item.grandCount}
                    </span>
                  </td>
                  {fields.map((f: any) => {
                    const rawVal = item.grandValues[f.name];
                    const isPercent = isPercentageField(f);
                    const val =
                      rawVal !== undefined && rawVal !== ''
                        ? isPercent
                          ? `${Number(rawVal)}%`
                          : Number(rawVal).toLocaleString()
                        : '-';
                    return (
                      <td key={f.name} className="p-5 font-mono font-black">
                        {val}
                      </td>
                    );
                  })}
                </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {/* Regional Division Cards Mode */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {item.divisionRows.map((division: any) => (
            <div
              key={division.prefix}
              className={`p-6 rounded-[2.5rem] border backdrop-blur-xl space-y-4 ${
                theme === 'dark' ? 'bg-slate-900/70 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200/50 dark:border-slate-800 pb-3">
                <h4 className="text-lg font-black text-cyan-400">{division.division}</h4>
                <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-xl bg-cyan-500/10 text-cyan-400">
                  {division.count} قيود
                </span>
              </div>
              <div className="space-y-2">
                {division.branchRows.map((branch: any) => (
                  <div key={branch.branch} className="flex items-center justify-between p-3 rounded-2xl bg-slate-800/40 text-xs">
                    <span className="font-bold">{branch.branch}</span>
                    <span className="font-mono font-black text-cyan-300">
                      {mainKpi ? (Number(branch.values[mainKpi.name]) || 0).toLocaleString() : `${branch.count} قيود`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// Weekly Infographic Dashboard (Official PDF Generator & Charts)
// -------------------------------------------------------------
const PRODUCT_GROUPS = [
  { name: 'البنزين بأنواعه (محسن، سوبر، عادي، ممتاز)', keys: ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز'] },
  { name: 'النفط الأبيض', keys: ['نفط أبيض'] },
  { name: 'زيت الغاز', keys: ['زيت الغاز'] },
  { name: 'الغاز السائل', keys: ['الغاز السائل'] },
];

function WeeklyInfographicDashboard({ records, selectedMonth, selectedWeek, theme, report, periodText }: any) {
  const allRows = React.useMemo(() => getWeeklyRows(records, report, selectedMonth, selectedWeek), [records, report, selectedMonth, selectedWeek]);
  const [activeGroupIndex, setActiveGroupIndex] = React.useState(0);

  const getGroupStats = React.useCallback(
    (groupKeys: string[], groupName: string) => {
      let grandTotalWeekly = 0;
      let grandTotalPrevious = 0;
      let grandTotalDaily = 0;

      const branchStationsMap = new Map<string, any>();
      const productStats = new Map<string, any>();
      groupKeys.forEach((k) => {
        productStats.set(k, { name: k, weeklyQty: 0, previousQty: 0, dailyAverage: 0, branches: new Map<string, any>(), govQty: 0, privQty: 0 });
      });

      const branchMap = new Map<string, any>();

      allRows.forEach((row: any) => {
        const branch = String(row.branch || '').trim();
        let prod = String(row.product || '').trim();

        if (prod.includes('LPG') || prod.includes('الغاز السائل') || prod.includes('غاز سائل')) {
          prod = 'الغاز السائل';
        }
        if (prod === 'نفط ابيض') prod = 'نفط أبيض';

        const isVirtualTotal = row.id?.startsWith('virtual-total');

        if (!isVirtualTotal && branch !== 'المجموع الكلي للشعب') {
          const gov = Number(row.govStations) || 0;
          const priv = Number(row.privateStations) || 0;
          const current = branchStationsMap.get(branch) || { gov: 0, priv: 0 };
          current.gov = Math.max(current.gov, gov);
          current.priv = Math.max(current.priv, priv);
          branchStationsMap.set(branch, current);
        }

        if (!prod || isVirtualTotal || row.isGrandTotal || row.isEmpty || prod === '—') return;

        const matchedKey = groupKeys.find((k) => prod === k);
        if (!matchedKey) return;

        const wQ = Number(row.weeklyQty) || 0;
        const pQ = Number(row.previousWeekQty) || 0;
        const dQ = Number(row.dailyAverage) || 0;
        const govQ = Number(row.govWeeklyQty) || 0;
        const privQ = Number(row.privateWeeklyQty) || 0;

        if (!branchMap.has(branch)) {
          branchMap.set(branch, { name: branch, division: row.division, weeklyQty: 0, previousQty: 0, dailyAverage: 0, govQty: 0, privQty: 0 });
        }
        const bData = branchMap.get(branch);
        bData.weeklyQty += wQ;
        bData.previousQty += pQ;
        bData.dailyAverage += dQ;
        bData.govQty += govQ;
        bData.privQty += privQ;

        grandTotalWeekly += wQ;
        grandTotalPrevious += pQ;
        grandTotalDaily += dQ;

        const pData = productStats.get(matchedKey);
        pData.weeklyQty += wQ;
        pData.previousQty += pQ;
        pData.dailyAverage += dQ;
        pData.govQty += govQ;
        pData.privQty += privQ;

        if (!pData.branches.has(branch)) {
          pData.branches.set(branch, {
            name: branch,
            division: row.division,
            weeklyQty: 0,
            previousQty: 0,
            dailyAverage: 0,
            govStations: Number(row.govStations) || 0,
            privateStations: Number(row.privateStations) || 0,
          });
        }
        const pbData = pData.branches.get(branch);
        pbData.weeklyQty += wQ;
        pbData.previousQty += pQ;
        pbData.dailyAverage += dQ;
      });

      let totalGovStations = 0;
      let totalPrivStations = 0;
      branchStationsMap.forEach((v) => {
        totalGovStations += v.gov;
        totalPrivStations += v.priv;
      });

      const grandTotalStations = totalGovStations + totalPrivStations;
      const diff = grandTotalWeekly - grandTotalPrevious;
      const diffPercent = grandTotalPrevious ? ((diff / grandTotalPrevious) * 100).toFixed(1) : 0;
      const govPct = grandTotalStations > 0 ? ((totalGovStations / grandTotalStations) * 100).toFixed(1) : 0;

      const branchList = Array.from(branchMap.values()).filter((b) => b.name !== 'المجموع الكلي للشعب');
      branchList.sort((a, b) => b.weeklyQty - a.weeklyQty);
      const highestBranch = branchList.length > 0 ? branchList[0] : null;
      const lowestBranch = branchList.length > 0 ? branchList[branchList.length - 1] : null;

      const activeProducts = Array.from(productStats.values()).filter((p) => p.weeklyQty > 0);
      activeProducts.forEach((p) => {
        const pBranches = Array.from(p.branches.values()).filter((b: any) => b.name !== 'المجموع الكلي للشعب');
        pBranches.sort((a: any, b: any) => b.weeklyQty - a.weeklyQty);
        p.highestBranch = pBranches.length > 0 ? pBranches[0] : null;
        p.lowestBranch = pBranches.length > 0 ? pBranches[pBranches.length - 1] : null;
        p.diff = p.weeklyQty - p.previousQty;
        p.diffPercent = p.previousQty ? ((p.diff / p.previousQty) * 100).toFixed(1) : 0;
      });

      return {
        groupName,
        grandTotalWeekly,
        grandTotalPrevious,
        grandTotalDaily,
        highestBranch,
        lowestBranch,
        grandTotalStations,
        totalGovStations,
        totalPrivStations,
        diff,
        diffPercent,
        govPct,
        pieData: [
          { name: 'حكومية', value: totalGovStations, color: '#14b8a6' },
          { name: 'أهلية', value: totalPrivStations, color: '#10b981' },
        ],
        barData: branchList.slice(0, 10),
        activeProducts,
      };
    },
    [allRows]
  );

  const activeGroup = PRODUCT_GROUPS[activeGroupIndex];
  const stats = React.useMemo(() => getGroupStats(activeGroup.keys, activeGroup.name), [getGroupStats, activeGroup]);

  const printDashboard = async () => {
    const productsData = new Map<string, any>();
    const branchStationsMap = new Map<string, any>();

    allRows.forEach((row: any) => {
      const branch = String(row.branch || '').trim();
      let prod = String(row.product || '').trim();

      if (prod.includes('LPG') || prod.includes('الغاز السائل') || prod.includes('غاز سائل')) {
        prod = 'الغاز السائل';
      }
      if (prod === 'نفط ابيض') prod = 'نفط أبيض';

      const isVirtualTotal = row.id?.startsWith('virtual-total') || row.isGrandTotal;

      if (!isVirtualTotal && branch !== 'المجموع الكلي للشعب') {
        const current = branchStationsMap.get(branch) || {
          division: row.division,
          govStations: 0,
          privateStations: 0,
          totalStations: 0,
        };
        current.govStations = Math.max(current.govStations, Number(row.govStations) || 0);
        current.privateStations = Math.max(current.privateStations, Number(row.privateStations) || 0);
        current.totalStations = current.govStations + current.privateStations;
        branchStationsMap.set(branch, current);
      }

      if (!prod || isVirtualTotal || row.isGrandTotal || row.isEmpty || prod === '—') return;

      if (!productsData.has(prod)) {
        productsData.set(prod, {
          name: prod,
          branches: [],
          totalWeeklyQty: 0,
          totalDailyAverage: 0,
          totalPreviousWeekQty: 0,
        });
      }

      const pData = productsData.get(prod);
      const weeklyQty = Number(row.weeklyQty) || 0;
      const dailyAverage = Number(row.dailyAverage) || 0;
      const previousWeekQty = Number(row.previousWeekQty) || 0;

      let existingBranch = pData.branches.find((b: any) => b.branch === branch);
      if (existingBranch) {
        existingBranch.weeklyQty += weeklyQty;
        existingBranch.dailyAverage += dailyAverage;
        existingBranch.previousWeekQty += previousWeekQty;
        existingBranch.gasOutlets += Number(row.gasOutlets) || 0;
        existingBranch.gasOilOutlets += Number(row.gasOilOutlets) || 0;
        existingBranch.whiteOilOutlets += Number(row.whiteOilOutlets) || 0;
        existingBranch.govStations = Math.max(existingBranch.govStations, Number(row.govStations) || 0);
        existingBranch.privateStations = Math.max(existingBranch.privateStations, Number(row.privateStations) || 0);
      } else {
        pData.branches.push({
          division: row.division,
          branch: branch,
          gasOutlets: Number(row.gasOutlets) || 0,
          gasOilOutlets: Number(row.gasOilOutlets) || 0,
          whiteOilOutlets: Number(row.whiteOilOutlets) || 0,
          govStations: Number(row.govStations) || 0,
          privateStations: Number(row.privateStations) || 0,
          weeklyQty,
          dailyAverage,
          previousWeekQty,
        });
      }

      pData.totalWeeklyQty += weeklyQty;
      pData.totalDailyAverage += dailyAverage;
      pData.totalPreviousWeekQty += previousWeekQty;
    });

    const productsList = Array.from(productsData.values());
    productsList.forEach((p) => {
      p.branches.sort((a: any, b: any) => b.weeklyQty - a.weeklyQty);
      p.highestBranch = p.branches.length > 0 ? p.branches[0] : null;
      p.lowestBranch = p.branches.length > 0 ? p.branches[p.branches.length - 1] : null;
    });

    const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل'];
    productsList.sort((a, b) => {
      const idxA = productsOrder.findIndex((x) => x === a.name);
      const idxB = productsOrder.findIndex((x) => x === b.name);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });

    const { generateInfographicHtml } = await import('@/lib/generateInfographicPdf');

    const currentWeekRange = getWeekRange(selectedMonth, selectedWeek);
    const daysCurrent = currentWeekRange.end - currentWeekRange.start + 1;

    let prevM = Number(selectedMonth.split('-')[1]) - 1;
    let prevY = Number(selectedMonth.split('-')[0]);
    if (prevM === 0) {
      prevM = 12;
      prevY--;
    }
    const prevMonthValue = `${prevY}-${prevM.toString().padStart(2, '0')}`;
    const prevWeekRange = selectedWeek === 1 ? getWeekRange(prevMonthValue, 4) : getWeekRange(selectedMonth, selectedWeek - 1);
    const daysPrevious = prevWeekRange.end - prevWeekRange.start + 1;

    const html = generateInfographicHtml(productsList, branchStationsMap, periodText, daysCurrent, daysPrevious);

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
        setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 500);
    } else {
      const w = window.open('', '_blank');
      if (w) {
        w.document.open();
        w.document.write(html);
        w.document.write('<script>window.print(); window.onafterprint=function(){window.close();};<\\/script>');
        w.document.close();
      }
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print bg-slate-900/40 p-4 rounded-3xl border border-slate-700/50 shadow-lg">
        <div className="flex flex-wrap gap-2">
          {PRODUCT_GROUPS.map((g, i) => (
            <button
              key={i}
              onClick={() => setActiveGroupIndex(i)}
              className={`px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all ${
                activeGroupIndex === i
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/25'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
        <button
          onClick={printDashboard}
          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black flex items-center gap-2 shadow-xl transition-all hover:scale-105 text-sm"
        >
          <Printer className="w-5 h-5" />
          طباعة التقرير الشامل (A4 الإنفوجرافيك)
        </button>
      </div>

      <div className={`p-6 md:p-8 rounded-[2.5rem] border shadow-2xl ${
        theme === 'dark' ? 'bg-slate-900/60 border-slate-700/50' : 'bg-white border-slate-200'
      }`}>
        <div className="text-center mb-8">
          <h2 className="text-2xl md:text-3xl font-black text-cyan-400 mb-2">
            مؤشرات التوزيع الموحد — {stats.groupName}
          </h2>
          <p className="text-slate-400 font-bold">{periodText}</p>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="p-6 rounded-[2rem] border shadow-xl bg-gradient-to-br from-slate-800 to-slate-900 border-blue-900/50">
            <h3 className="text-xs font-bold text-slate-400 mb-2">الكمية المجهزة الكلية (لتر)</h3>
            <div className="text-3xl md:text-4xl font-black text-white font-mono">{stats.grandTotalWeekly.toLocaleString()}</div>
            <div className={`text-xs font-bold mt-3 flex items-center gap-1.5 ${stats.diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} dir="ltr">
              {stats.diff >= 0 ? '+' : ''}{stats.diffPercent}% ({stats.diff.toLocaleString()})
            </div>
          </div>
          <div className="p-6 rounded-[2rem] border shadow-xl bg-gradient-to-br from-slate-800 to-slate-900 border-purple-900/50">
            <h3 className="text-xs font-bold text-slate-400 mb-2">المعدل اليومي الكلي</h3>
            <div className="text-3xl md:text-4xl font-black text-white font-mono">{stats.grandTotalDaily.toLocaleString()}</div>
          </div>
          <div className="p-6 rounded-[2rem] border shadow-xl bg-gradient-to-br from-slate-800 to-slate-900 border-emerald-900/50">
            <h3 className="text-xs font-bold text-slate-400 mb-2">الكمية للأسبوع السابق</h3>
            <div className="text-3xl md:text-4xl font-black text-white font-mono">{stats.grandTotalPrevious.toLocaleString()}</div>
          </div>
        </div>

        {/* Highest / Lowest & Stations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          <div className="p-6 rounded-[2rem] border shadow-xl flex items-center justify-around bg-slate-800/50 border-slate-700">
            <div className="text-center border-l border-slate-700 pl-6">
              <p className="text-xs font-bold text-slate-400 mb-2">أكثر الفروع تجهيزاً</p>
              <p className="text-xl sm:text-2xl font-black text-emerald-400">{stats.highestBranch?.name || '-'}</p>
              <p className="text-lg font-black font-mono mt-1">{stats.highestBranch?.weeklyQty?.toLocaleString() || 0} لتر</p>
            </div>
            <div className="text-center pr-6">
              <p className="text-xs font-bold text-slate-400 mb-2">أقل الفروع تجهيزاً</p>
              <p className="text-xl sm:text-2xl font-black text-rose-400">{stats.lowestBranch?.name || '-'}</p>
              <p className="text-lg font-black font-mono mt-1">{stats.lowestBranch?.weeklyQty?.toLocaleString() || 0} لتر</p>
            </div>
          </div>

          <div className="p-6 rounded-[2rem] border shadow-xl flex items-center justify-around bg-slate-800/50 border-slate-700">
            <div className="h-24 w-24 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats.pieData} cx="50%" cy="50%" innerRadius={30} outerRadius={45} paddingAngle={5} dataKey="value">
                    {stats.pieData.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: any) => value?.toLocaleString() || ''} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex items-center justify-center font-black font-mono text-sm">{stats.grandTotalStations}</div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-400 mb-2">إحصائيات المحطات (لجميع الفروع)</p>
              <div className="space-y-1.5 text-xs font-bold">
                <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full bg-blue-500" /><span>حكومي: {stats.totalGovStations} محطة</span></div>
                <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full bg-emerald-500" /><span>أهلي: {stats.totalPrivStations} محطة</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Sub products breakdown */}
        <h3 className="text-lg font-black mb-4 text-cyan-400 border-b border-slate-800 pb-2">
          تفاصيل المنتجات ضمن ({stats.groupName})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stats.activeProducts.map((p: any, idx: number) => (
            <div key={idx} className="p-6 rounded-[2rem] border border-slate-800 bg-slate-950/40 shadow-lg space-y-4">
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <h4 className="text-base font-black text-cyan-300">{p.name}</h4>
                <div className="text-2xl font-black font-mono text-white">
                  {p.weeklyQty.toLocaleString()} <span className="text-xs text-slate-400">لتر</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-800/40 p-3 rounded-xl">
                  <span className="text-slate-400">المعدل اليومي:</span>
                  <div className="font-black font-mono mt-1">{p.dailyAverage.toLocaleString()}</div>
                </div>
                <div className="bg-slate-800/40 p-3 rounded-xl">
                  <span className="text-slate-400">الأسبوع السابق:</span>
                  <div className="font-black font-mono mt-1">{p.previousQty.toLocaleString()}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function FuelReportsPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center font-black">جاري التحميل...</div>}>
      <FuelReportsContent />
    </Suspense>
  );
}
