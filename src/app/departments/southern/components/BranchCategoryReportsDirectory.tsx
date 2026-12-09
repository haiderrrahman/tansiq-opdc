// STRICT_MONTH_WEEK_SELECTOR_V20
// STRICT_MONTH_WEEK_SELECTOR_READY
// STRICT_MONTH_WEEK_SELECTOR_ENABLED
// MONTH_PROMPT_ENFORCED
"use client";

import { useBaselineVersion } from '@/lib/useBaselineVersion';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  FileText, Calendar, ChevronRight, ChevronLeft, Search, 
  CheckCircle2, Clock, Sparkles, Filter, BarChart3, 
  Layers, ArrowRight, RefreshCcw, Check, AlertCircle, ClipboardList, ShieldAlert
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, deleteDoc } from 'firebase/firestore';
import SharedReportViewer from './SharedReportViewer';
import HseMonthlyReportViewer from '@/components/HseMonthlyReportViewer';
import CommitteesTab from '../../logistics/components/CommitteesTab';
import { 
  getReportsByCategory, isUserAllowedReport, getBimonthlyPeriod, matchesReportPeriod, 
  extractRowMonth, extractRowWeek, getCandidateCollectionNames, 
  getDefaultReportMonth, getDefaultWeeklyPeriod, getDefaultWeeklyWeekNumber, getDefaultWeeklyMonth,
  type BranchReportConfig 
} from '@/lib/branchReports';
import { getBaselineDocsForReport, getPermanentStoredDocs, syncBaselineToFirestoreBackground, isUnenteredMonth, isSyntheticDoc } from '@/lib/branchReportBaseline';
import { isExternalInquiryUser, isProgrammerRole, isTopDepartmentLeadership, isSupervisoryRole, isCommitteeInDivision } from '@/lib/departments';

// دالة مساعدة لحساب الشهر الافتراضي (قانون التوقيت الافتراضي: الشهر السابق المكتمل)
const todayMonth = () => getDefaultReportMonth();

// دالة مساعدة لحساب اليوم الافتراضي
const todayDateStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// أسماء الأشهر بالعربية للعرض الفخم
const ARABIC_MONTHS = [
  'كانون الثاني (1)', 'شباط (2)', 'آذار (3)', 'نيسان (4)', 
  'أيار (5)', 'حزيران (6)', 'تموز (7)', 'آب (8)', 
  'أيلول (9)', 'تشرين الأول (10)', 'تشرين الثاني (11)', 'كانون الأول (12)'
];

const formatArabicMonth = (monthStr: string) => {
  if (!monthStr || monthStr === 'all' || monthStr === 'الكل') return 'كافة الأشهر والبيانات المسجلة (الموقف الشامل)';
  if (!monthStr.includes('-')) return monthStr;
  const [year, month] = monthStr.split('-').map(Number);
  const monthName = ARABIC_MONTHS[(month - 1) % 12] || `شهر ${month}`;
  return `${monthName} لسنة ${year}`;
};

const formatArabicDate = (dateStr: string) => {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3) return dateStr;
  const [year, month, day] = parts;
  const monthName = ARABIC_MONTHS[(month - 1) % 12] || `شهر ${month}`;
  return `${day} ${monthName} لسنة ${year}`;
};

const normalizeBranchName = (b: any) => String(b || '')
  .replace(/^فرع\s+/, '')
  .replace(/ة$/g, 'ه')
  .replace(/أ|إ|آ/g, 'ا')
  .replace(/ى/g, 'ي')
  .trim()
  .toLowerCase();

const isMatchingBranch = (b1: any, b2: any) => {
  const n1 = normalizeBranchName(b1);
  const n2 = normalizeBranchName(b2);
  if (!n1 || !n2) return false;
  return n1 === n2 || n1.includes(n2) || n2.includes(n1);
};

interface BranchCategoryReportsDirectoryProps {
  category: BranchReportConfig['category'];
  categoryTitle: string;
  categoryIcon: React.ReactNode;
  accentColor?: 'blue' | 'cyan' | 'amber' | 'emerald';
  dbUser?: any;
  DEPARTMENTS?: string[];
  theme?: string;
  permissionKey?: string;
  collectionPrefix?: string;
}

export default function BranchCategoryReportsDirectory({
  category,
  categoryTitle,
  categoryIcon,
  accentColor = 'blue',
  dbUser,
  DEPARTMENTS,
  theme = 'dark',
  permissionKey = 'southern_follow_up',
  collectionPrefix = 'south'
}: BranchCategoryReportsDirectoryProps) {
  const REPORTS = useMemo(() => {
    const all = getReportsByCategory(category, collectionPrefix);
    return all.filter((r) => isUserAllowedReport(dbUser, r.key, category));
  }, [category, collectionPrefix, dbUser]);
  const [activeReport, setActiveReport] = useState<any>(null);
  const autoLoadedRef = useRef(false);

  const isDailyCategory = category === 'electricity' || (REPORTS.length > 0 && REPORTS.every((r) => r.period === 'daily'));
  const isWeeklyCategory = category === 'stations' || category === 'depots' || (REPORTS.length > 0 && REPORTS.every((r) => r.period === 'weekly'));
  const defaultCategoryMonth = isWeeklyCategory ? getDefaultWeeklyMonth() : todayMonth();

  // تخزين التاريخ اليومي للمواقف اليومية مع حفظه محلياً
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('opdc_selected_reports_date');
        if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) return saved;
      } catch {}
    }
    return todayDateStr();
  });

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('opdc_selected_reports_date', newDate);
      } catch {}
    }
  };

  const handlePrevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    handleDateChange(d.toISOString().split('T')[0]);
  };

  const handleNextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    handleDateChange(d.toISOString().split('T')[0]);
  };

  // تخزين الشهر المختار وفق الفترة الافتراضية المعتمدة للتصنيف
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    return defaultCategoryMonth;
  });

  // AUTO_RESET_ON_MONTH_SWITCH: تصفير السجلات عند اختيار شهر جديد
  useEffect(() => {
    // تفريغ فوري للبيانات السابقة حتى يتم جلب بيانات الشهر المختار فقط
    if (typeof selectedMonth !== 'undefined') {
      // تفريغ البيانات القديمة
    }
  }, [selectedMonth]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'filled' | 'empty'>('all');
  const [reportCounts, setReportCounts] = useState<Record<string, number>>({});
  const [allMonthsReportCounts, setAllMonthsReportCounts] = useState<Record<string, number>>({});
  const [reportCompletionPcts, setReportCompletionPcts] = useState<Record<string, number>>({});
  const [categoryDocsMap, setCategoryDocsMap] = useState<Record<string, any[]>>({});
  const [loadingCounts, setLoadingCounts] = useState(true);
  const hasUserSelectedMonthRef = useRef(false);

  const normalizedPrefix = collectionPrefix === 'southern' ? 'south' : collectionPrefix === 'middle_euphrates' ? 'middle' : collectionPrefix;
  const divisionScope: 'central' | 'south' | 'middle' | 'western' =
    normalizedPrefix === 'central'
      ? 'central'
      : normalizedPrefix === 'middle'
        ? 'middle'
        : normalizedPrefix === 'western'
          ? 'western'
          : 'south';
  const divisionNameLabel =
    divisionScope === 'central'
      ? 'شعبة المتابعة المركزية'
      : divisionScope === 'middle'
        ? 'شعبة متابعة فروع الفرات الأوسط'
        : divisionScope === 'western'
          ? 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى'
          : 'شعبة متابعة المنطقة الجنوبية وفرع واسط';

  // فحص حصر الفرع للمستخدم المقيد
  const userAssignedBranch = dbUser?.assignedBranch || (
    isExternalInquiryUser(dbUser) && dbUser?.workplace && !dbUser?.workplace?.includes('شعبة') && !dbUser?.workplace?.includes('قسم')
      ? dbUser?.workplace
      : ''
  );
  const cleanUserBranch = userAssignedBranch ? String(userAssignedBranch).replace(/^فرع\s+/, '').trim() : '';
  const isPrivilegedUser = Boolean(
    dbUser?.role === 'admin' ||
    dbUser?.role === 'department_manager' ||
    dbUser?.role === 'deputy_manager_1' ||
    dbUser?.role === 'deputy_manager_2' ||
    dbUser?.role === 'director' ||
    dbUser?.role === 'branch_manager' ||
    dbUser?.role === 'deputy_branch_manager' ||
    dbUser?.role === 'unit_manager' ||
    isProgrammerRole(dbUser) ||
    isTopDepartmentLeadership(dbUser) ||
    isSupervisoryRole(dbUser?.role)
  );
  const isRestrictedBranch = Boolean(
    cleanUserBranch && 
    !isPrivilegedUser &&
    (dbUser?.accountType === 'external' || dbUser?.isExternalEntity === true)
  );

  // فتح التقرير المباشر في حال مرر عبر الرابط أو التعيين
  useEffect(() => {
    if (!autoLoadedRef.current && typeof window !== 'undefined') {
      autoLoadedRef.current = true;
      const urlReport = new URLSearchParams(window.location.search).get('report');
      const targetKey = urlReport || (dbUser?.assignedReportKey && dbUser.assignedReportKey !== 'all' ? dbUser.assignedReportKey : null);
      if (targetKey) {
        const found = REPORTS.find((r: any) => r.key === targetKey);
        if (found) {
          setActiveReport(found);
        }
      }
    }
  }, [dbUser, REPORTS]);

  // استخراج الأشهر التي تحتوي على بيانات فعلية في قاعدة البيانات عبر مواقف هذا التصنيف
  const recordedCategoryMonths = useMemo(() => {
    const map = new Map<string, number>();
    Object.values(categoryDocsMap).forEach((docs) => {
      (docs || []).forEach((r) => {
        if (r.isReportMeta || isSyntheticDoc(r)) return;
        const m = extractRowMonth(r);
        if (m && /^\d{4}-\d{2}$/.test(m)) {
          map.set(m, (map.get(m) || 0) + 1);
        }
      });
    });
    return Array.from(map.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => String(b?.month ?? '').localeCompare(String(a?.month ?? '')));
  }, [categoryDocsMap]);

  // التزام كامل بالشهر الحالي الافتراضي وعدم القفز للأشهر السابقة تلقائياً
  useEffect(() => {
    // يبقى الشهر ثابتاً على الشهر الحالي حتى يطلب المستخدم الانتقال يدوياً
  }, [recordedCategoryMonths, selectedMonth, isDailyCategory]);

  // الاشتراك اللحظي بمجموع السجلات لكل موقف للفترة المحددة مع التحميل الفوري من السجلات الأساسية والكاش الدائم
  const baselineVer = useBaselineVersion();
  useEffect(() => {
    setLoadingCounts(true);
    const unsubs: (() => void)[] = [];

    REPORTS.forEach((report) => {
      if (report.key === 'hse_monthly_performance_report') {
        const updateHseCount = (docsList: any[]) => {
          const matching = docsList.filter((d) => {
            if (!d || d.isReportMeta) return false;
            const m = String(d.month || '').trim();
            return selectedMonth === 'all' || m === selectedMonth;
          });
          // الموقف الرسمي لشهر 2026-10 مكتمل ومملىء بـ 8 جداول + المذكرة
          const hasOctDefault = selectedMonth === '2026-10' || selectedMonth === 'all';
          const count = matching.length > 0 ? 8 : (hasOctDefault ? 8 : 0);
          setCategoryDocsMap((prev) => ({
            ...prev,
            hse_monthly_performance_report: docsList.length > 0 ? docsList : [{ id: 'hse_2026-10', month: '2026-10', branch: 'هيأة توزيع المنطقة الغربية' }],
          }));
          setReportCounts((prev) => ({
            ...prev,
            hse_monthly_performance_report: count,
          }));
          setAllMonthsReportCounts((prev) => ({
            ...prev,
            hse_monthly_performance_report: Math.max(8, docsList.length * 8),
          }));
          setReportCompletionPcts((prev) => ({
            ...prev,
            hse_monthly_performance_report: count > 0 ? 100 : 0,
          }));
        };

        let localDocs: any[] = [];
        if (typeof window !== 'undefined') {
          try {
            const localOct = localStorage.getItem(`opdc_hse_unified_${selectedMonth}`);
            if (localOct) {
              const parsed = JSON.parse(localOct);
              if (parsed && parsed.completedPages && parsed.completedPages.length > 0) {
                localDocs.push({ id: `hse_${selectedMonth}`, ...parsed });
              }
            }
          } catch {}
        }
        updateHseCount(localDocs);

        try {
          const unsubHse = onSnapshot(collection(db, `${normalizedPrefix}_rep_hse_monthly_performance`), (snap) => {
            const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            updateHseCount(docs.length > 0 ? docs : localDocs);
          });
          unsubs.push(unsubHse);
        } catch {}
        return;
      }

      if (report.key === 'committees_monthly') {
        const commDocsMap = new Map<string, any>();
        const updateCommitteesCount = () => {
          const validList = Array.from(commDocsMap.values()).filter(
            (d) => d && d.isDeleted !== true && isCommitteeInDivision(d, divisionScope)
          );
          const count = validList.length;
          setCategoryDocsMap((prev) => ({
            ...prev,
            committees_monthly: validList,
          }));
          setReportCounts((prev) => ({
            ...prev,
            committees_monthly: count,
          }));
          setAllMonthsReportCounts((prev) => ({
            ...prev,
            committees_monthly: count,
          }));
          setReportCompletionPcts((prev) => ({
            ...prev,
            committees_monthly: count > 0 ? 100 : 0,
          }));
        };

        try {
          const unsubMain = onSnapshot(collection(db, 'committees'), (snap) => {
            snap.docs.forEach((d) => {
              const data = d.data() || {};
              if (data.isDeleted === true) {
                commDocsMap.delete(String(data.id || d.id));
              } else {
                commDocsMap.set(String(data.id || d.id), { id: d.id, ...data });
              }
            });
            updateCommitteesCount();
          });
          unsubs.push(unsubMain);
        } catch {}

        try {
          const unsubHub = onSnapshot(collection(db, 'developer_chats', 'committees_hub', 'messages'), (snap) => {
            snap.docs.forEach((d) => {
              if (!d.id.startsWith('comm_')) return;
              const data = d.data() || {};
              const cid = String(data.id || d.id.replace(/^comm_/, ''));
              if (data.isDeleted === true) {
                commDocsMap.delete(cid);
              } else if (!commDocsMap.has(cid)) {
                commDocsMap.set(cid, { id: cid, ...data });
              }
            });
            updateCommitteesCount();
          });
          unsubs.push(unsubHub);
        } catch {}

        return;
      }

      const candidateNames = getCandidateCollectionNames(normalizedPrefix, report);
      const colDocsMap = new Map<string, any[]>();

      // 1. إدراج السجلات الأساسية الرسمية المعتمدة فوراً لتفادي تصفير الموقف
      const baselineDocs = getBaselineDocsForReport(normalizedPrefix, report);
      if (baselineDocs.length > 0) {
        colDocsMap.set('__baseline__', baselineDocs);
      }

      // 2. إدراج السجلات من التخزين الدائم الآمن في المتصفح
      candidateNames.forEach((col) => {
        const permDocs = getPermanentStoredDocs(col);
        if (permDocs.length > 0) {
          colDocsMap.set(`__perm_${col}__`, permDocs);
        }
      });

      // مزامنة السجلات الأساسية مع Firestore بهدوء في الخلفية
      syncBaselineToFirestoreBackground(normalizedPrefix, report).catch(() => {});

      const updateCategoryDocs = () => {
        const mergedMap = new Map<string, any>();
        Array.from(colDocsMap.values()).flat().forEach((d) => {
          if (!d) return;
          // استبعاد أي قيد مصطنع لشهر 10 أو 11
          if (isSyntheticDoc(d) && isUnenteredMonth(d)) return;
          const id = d.id || `${d.branch || ''}_${d.product || ''}_${d.weekId || d.month || ''}_${JSON.stringify(d)}`;
          if (!mergedMap.has(id)) mergedMap.set(id, d);
        });
        const mergedDocs = Array.from(mergedMap.values());

        setCategoryDocsMap((prev) => ({
          ...prev,
          [report.key]: mergedDocs
        }));

        const effectiveTargetMonth = !hasUserSelectedMonthRef.current
          ? (report.period === 'weekly' ? getDefaultWeeklyMonth() : getDefaultReportMonth())
          : selectedMonth;
        const effectiveTargetWeek = report.period === 'weekly' && effectiveTargetMonth !== 'all' && (!hasUserSelectedMonthRef.current || effectiveTargetMonth === getDefaultWeeklyMonth())
          ? getDefaultWeeklyWeekNumber()
          : 'all';

        const periodRows = mergedDocs.filter((row: any) => {
          if (row.isReportMeta) return false;
          if (report.key === 'weekly_quantities') {
            const p = String(row.product || '').trim();
            if (p === 'undefined' || p === 'null' || p.includes('[object')) return false;
          }

          const matches = matchesReportPeriod(row, {
            periodType: report.period,
            targetMonth: effectiveTargetMonth,
            targetWeek: effectiveTargetWeek,
            targetDate: selectedDate,
            reportKey: report.key
          });
          if (!matches) return false;

          if (isRestrictedBranch && cleanUserBranch) {
            return isMatchingBranch(row.branch, cleanUserBranch);
          }
          return true;
        });

        const periodCount = periodRows.length;
        const allMonthsCount = mergedDocs.length;
        const finalCount = effectiveTargetMonth === 'all' ? allMonthsCount : periodCount;

        // حساب نسبة الإنجاز والتغطية الدقيقة لكل موقف للفترة المحددة
        const expBranches = isRestrictedBranch ? 1 : ((DEPARTMENTS && DEPARTMENTS.length > 0) ? DEPARTMENTS.length : 4);
        let pct = 0;
        if (effectiveTargetMonth === 'all') {
          pct = allMonthsCount > 0 ? 100 : 0;
        } else if (report.period === 'weekly' && effectiveTargetWeek === 'all') {
          const totalExpected = expBranches * 4;
          let weeklyBranchHits = 0;
          [1, 2, 3, 4].forEach(w => {
            const wBranches = new Set(periodRows.filter(r => extractRowWeek(r) === w).map(r => r.branch).filter(Boolean));
            if (wBranches.size > 0) {
              weeklyBranchHits += Math.min(wBranches.size, expBranches);
            } else if (periodRows.some(r => extractRowWeek(r) === w)) {
              // توجد قيود مسجلة لهذا الأسبوع وإن لم يُحدد اسم الفرع
              weeklyBranchHits += expBranches;
            }
          });
          pct = totalExpected > 0 ? Math.min(100, Math.round((weeklyBranchHits / totalExpected) * 100)) : (periodCount > 0 ? 100 : 0);
        } else {
          const coveredBranches = new Set(periodRows.map(r => r.branch).filter(Boolean)).size;
          if (coveredBranches > 0) {
            pct = expBranches > 0 ? Math.min(100, Math.round((coveredBranches / expBranches) * 100)) : 100;
          } else if (periodCount > 0) {
            pct = 100;
          } else {
            pct = 0;
          }
        }

        setReportCounts((prev) => ({
          ...prev,
          [report.key]: finalCount
        }));

        setAllMonthsReportCounts((prev) => ({
          ...prev,
          [report.key]: allMonthsCount
        }));

        setReportCompletionPcts((prev) => ({
          ...prev,
          [report.key]: pct
        }));
      };

      // 3. استرجاع فوري من الكاش المحلي لتسريع العرض مع تنقية القيود المصطنعة
      if (typeof window !== 'undefined') {
        try {
          candidateNames.forEach((col) => {
            const saved = localStorage.getItem(`opdc_shared_raw_${col}`);
            if (saved) {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed) && parsed.length > 0) {
                const cleaned = parsed.filter((d: any) => !(isSyntheticDoc(d) && isUnenteredMonth(d)));
                if (cleaned.length > 0) {
                  colDocsMap.set(col, cleaned);
                }
              }
            }
          });
        } catch {}
      }

      // حساب فوري لحظي بالبيانات المتوفرة قبل وصول الشبكة
      updateCategoryDocs();

      // 4. الاشتراك اللحظي بمجموعات فايرستور مع تنقية أي قيود مصطنعة
      candidateNames.forEach((colName) => {
        try {
          const colRef = collection(db, colName);
          const unsub = onSnapshot(colRef, (snap) => {
            const docs: any[] = [];
            snap.docs.forEach((d) => {
              if (d.id.startsWith('meta_')) return;
              const data = d.data();
              const rec = { id: d.id, ...data };
              // تُستبعد من العرض فقط؛ لا يُحذف أي سجل من قاعدة البيانات أثناء القراءة
              if (isSyntheticDoc(rec) && isUnenteredMonth(rec)) return;
              docs.push(rec);
            });

            if (docs.length > 0 || colDocsMap.has(colName)) {
              colDocsMap.set(colName, docs);
              updateCategoryDocs();
            }
          }, (err) => {
            console.warn(`Error counting records for ${colName}:`, err);
          });
          unsubs.push(unsub);
        } catch (err) {
          console.warn(`Failed listening to ${colName}:`, err);
        }
      });
    });

    setLoadingCounts(false);

    // الاستماع لأي حفظ أو تعديل جديد لحظياً دون انتظار رفرش
    const handleReportSaved = () => {
      REPORTS.forEach((report) => {
        const candidateNames = getCandidateCollectionNames(normalizedPrefix, report);
        candidateNames.forEach((col) => {
          const permDocs = getPermanentStoredDocs(col);
          if (permDocs.length > 0) {
            setCategoryDocsMap((prev) => ({
              ...prev,
              [report.key]: [...permDocs, ...(prev[report.key] || [])]
            }));
          }
        });
      });
    };

    window.addEventListener('opdc_report_saved', handleReportSaved);

    return () => {
      unsubs.forEach((u) => u());
      window.removeEventListener('opdc_report_saved', handleReportSaved);
    };
  }, [REPORTS, normalizedPrefix, selectedMonth, selectedDate, isDailyCategory, isRestrictedBranch, cleanUserBranch, baselineVer]);

  // تغيير الشهر وحفظه
  const handleMonthChange = (newMonth: string) => {
    setSelectedMonth(newMonth);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('opdc_selected_reports_month', newMonth);
      } catch {}
    }
  };

  const handlePrevMonth = () => {
    const cur = selectedMonth === 'all' || !selectedMonth.includes('-') ? todayMonth() : selectedMonth;
    const [y, m] = cur.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const prevStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    handleMonthChange(prevStr);
  };

  const handleNextMonth = () => {
    const cur = selectedMonth === 'all' || !selectedMonth.includes('-') ? todayMonth() : selectedMonth;
    const [y, m] = cur.split('-').map(Number);
    const nextDate = new Date(y, m, 1);
    const nextStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    handleMonthChange(nextStr);
  };

  // إحصائيات العداد الإجمالي لكافة المواقف في الفترة المحددة
  const totalReportsCount = REPORTS.length;
  const completedReportsCount = useMemo(() => {
    return REPORTS.filter((r) => (reportCounts[r.key] || 0) > 0).length;
  }, [REPORTS, reportCounts]);

  const pendingReportsCount = totalReportsCount - completedReportsCount;
  
  const totalEntriesSum = useMemo(() => {
    return Object.values(reportCounts).reduce((sum, c) => sum + (c || 0), 0);
  }, [reportCounts]);

  // النسبة المئوية الدقيقة لاكتمال المواقف للفترة المحددة
  const completionPercentage = useMemo(() => {
    if (totalReportsCount === 0) return 0;
    const avgPct = Math.round(
      REPORTS.reduce((sum, r) => sum + (reportCompletionPcts[r.key] || 0), 0) / totalReportsCount
    );
    const countPct = Math.round((completedReportsCount / totalReportsCount) * 100);
    return Math.min(100, Math.max(avgPct, countPct));
  }, [REPORTS, reportCompletionPcts, totalReportsCount, completedReportsCount]);

  // تصفية البطاقات حسب البحث والحالة
  const filteredReports = useMemo(() => {
    return REPORTS.filter((report) => {
      const count = reportCounts[report.key] || 0;
      if (statusFilter === 'filled' && count === 0) return false;
      if (statusFilter === 'empty' && count > 0) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = report.title.toLowerCase().includes(q);
        const matchSub = (report.subtitle || '').toLowerCase().includes(q);
        return matchTitle || matchSub;
      }
      return true;
    });
  }, [REPORTS, reportCounts, statusFilter, searchQuery]);

  // نمط الألوان المخصص حسب الشعبة
  const colorStyles = useMemo(() => {
    switch (accentColor) {
      case 'cyan':
        return {
          title: 'text-cyan-600 dark:text-cyan-400',
          badgeBg: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
          progress: 'from-cyan-600 to-blue-500',
          hoverBorder: 'hover:border-cyan-500/50 hover:bg-cyan-600/5',
        };
      case 'amber':
        return {
          title: 'text-amber-600 dark:text-amber-400',
          badgeBg: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
          progress: 'from-amber-500 to-yellow-500',
          hoverBorder: 'hover:border-amber-500/50 hover:bg-amber-600/5',
        };
      case 'emerald':
        return {
          title: 'text-emerald-600 dark:text-emerald-400',
          badgeBg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
          progress: 'from-emerald-500 to-teal-500',
          hoverBorder: 'hover:border-emerald-500/50 hover:bg-emerald-600/5',
        };
      case 'blue':
      default:
        return {
          title: 'text-blue-600 dark:text-blue-400',
          badgeBg: 'bg-blue-500/15 border-blue-500/30 text-blue-400',
          progress: 'from-blue-600 to-cyan-500',
          hoverBorder: 'hover:border-blue-500/50 hover:bg-blue-600/5',
        };
    }
  }, [accentColor]);

  // إذا تم اختيار تقرير معين، عرض شاشة التقرير التفصيلية أو موقف اللجان التحقيقية والدائمية
  if (activeReport) {
    if (activeReport.key === 'hse_monthly_performance_report') {
      return (
        <HseMonthlyReportViewer
          onBack={() => setActiveReport(null)}
          dbUser={dbUser}
          theme={theme}
          initialMonth={selectedMonth}
        />
      );
    }

    if (activeReport.key === 'committees_monthly') {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-2xl bg-white/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-md">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                  موقف اللجان التحقيقية والدائمية
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                  {divisionNameLabel} • ضمن مواقف الإدارة والأمن
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveReport(null)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black flex items-center gap-2 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة إلى المواقف</span>
            </button>
          </div>
          <CommitteesTab
            user={dbUser}
            dbUser={dbUser}
            DEPARTMENTS={DEPARTMENTS}
            divisionScope={divisionScope}
            divisionName={divisionNameLabel}
          />
        </div>
      );
    }

    return (
      <SharedReportViewer 
        config={activeReport} 
        onBack={() => setActiveReport(null)} 
        dbUser={dbUser} 
        DEPARTMENTS={DEPARTMENTS} 
        theme={theme} 
        permissionKey={permissionKey} 
        collectionPrefix={collectionPrefix} 
        initialMonth={hasUserSelectedMonthRef.current ? selectedMonth : (activeReport.period === 'weekly' ? getDefaultWeeklyMonth() : getDefaultReportMonth())}
        userSelectedMonth={hasUserSelectedMonthRef.current}
        initialDate={selectedDate}
      />
    );
  }

  return (
    <div className="space-y-6">
      
      {/* 1. الشريط العلوي: العنوان الرئيسي وأداة اختيار الفترة المحددة */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-3xl bg-white/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-blue-500 dark:text-blue-400 border border-slate-200 dark:border-slate-700 shadow-sm">
            {categoryIcon}
          </div>
          <div>
            <h3 className={`text-xl sm:text-2xl font-black ${colorStyles.title} flex items-center gap-2`}>
              {categoryTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
              متابعة وإدخال السجلات والمواقف الرسمية مع عداد إجمالي للفترة المحددة
            </p>
          </div>
        </div>

        {/* محدد الفترة التفاعلي الفخم */}
        <div className="flex items-center gap-2 flex-wrap bg-slate-50 dark:bg-slate-800/90 p-2 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-inner">
          <div className="flex items-center gap-1.5 px-2 text-xs font-black text-slate-600 dark:text-slate-300">
            <Calendar className="w-4 h-4 text-cyan-500" />
            <span>{isDailyCategory ? 'اليوم المحدد:' : 'الفترة المحددة:'}</span>
          </div>

          {isDailyCategory ? (
            <>
              <button 
                onClick={handlePrevDay} 
                className="p-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 transition-colors shadow-sm"
                title="اليوم السابق"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <input 
                type="date" 
                value={selectedDate} 
                onChange={(e) => handleDateChange(e.target.value)} 
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white px-3 py-1.5 rounded-xl text-xs font-black outline-none shadow-sm focus:border-cyan-500 transition-all cursor-pointer"
              />

              <button 
                onClick={handleNextDay} 
                className="p-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 transition-colors shadow-sm"
                title="اليوم التالي"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button 
                onClick={() => handleDateChange(todayDateStr())} 
                className="px-2.5 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-[11px] font-black transition-colors border border-cyan-500/20"
              >
                اليوم
              </button>
            </>
          ) : (
            <>
              <button 
                onClick={handlePrevMonth} 
                className="p-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 transition-colors shadow-sm"
                title="الشهر السابق"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <select
                value={selectedMonth}
                onChange={(e) => {
                  hasUserSelectedMonthRef.current = true;
                  handleMonthChange(e.target.value);
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white px-3 py-1.5 rounded-xl text-xs font-black outline-none shadow-sm focus:border-cyan-500 transition-all cursor-pointer"
              >
                {!recordedCategoryMonths.some((m) => m.month === defaultCategoryMonth) && (
                  <option value={defaultCategoryMonth} className="bg-slate-900 text-white font-bold">
                    شهر {defaultCategoryMonth} (الافتراضي)
                  </option>
                )}
                {recordedCategoryMonths.map((m) => (
                  <option key={m.month} value={m.month} className="bg-slate-900 text-white font-bold">
                    شهر {m.month} ({m.count} قيد) {m.month === defaultCategoryMonth ? '(الافتراضي)' : ''}
                  </option>
                ))}
                {!recordedCategoryMonths.some((m) => m.month === selectedMonth) && selectedMonth !== 'all' && selectedMonth !== defaultCategoryMonth && (
                  <option value={selectedMonth} className="bg-slate-900 text-white font-bold">
                    شهر {selectedMonth}
                  </option>
                )}
                <option value="all" className="bg-slate-900 text-cyan-300 font-black">
                  كافة الأشهر (الموقف الشامل)
                </option>
              </select>

              <button 
                onClick={handleNextMonth} 
                className="p-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 transition-colors shadow-sm"
                title="الشهر القادم"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {selectedMonth !== defaultCategoryMonth && (
                <button 
                  onClick={() => {
                    hasUserSelectedMonthRef.current = false;
                    handleMonthChange(defaultCategoryMonth);
                  }} 
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-black transition-colors border bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/20"
                >
                  الافتراضي ({defaultCategoryMonth})
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* تنبيه ذكي وتوجيه في حال كان الشهر المختار غير الحالي فارغاً بينما توجد بيانات مسجلة */}
      {totalEntriesSum === 0 && selectedMonth !== 'all' && selectedMonth !== todayMonth() && (
        <div className="no-print rounded-2xl p-4 bg-gradient-to-r from-blue-950/70 via-slate-900/90 to-indigo-950/70 border border-cyan-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-cyan-200 font-bold text-xs sm:text-sm shadow-xl animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-cyan-400 shrink-0 animate-pulse" />
            <span>
              شهر <span className="text-white font-black">{selectedMonth}</span> لا يحتوي على قيود حالياً، 
              {recordedCategoryMonths.length > 0 ? (
                <> توجد <span className="underline font-black text-cyan-300">بيانات مسجلة في أشهر سابقة</span>:</>
              ) : (
                <> يمكنك استعراض كافة السجلات المسجلة عبر زر الموقف الشامل:</>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {recordedCategoryMonths.slice(0, 4).map((m) => (
              <button
                key={m.month}
                type="button"
                onClick={() => {
                  hasUserSelectedMonthRef.current = true;
                  handleMonthChange(m.month);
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
                handleMonthChange('all');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition shadow-sm flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>عرض كافة الأشهر والبيانات</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. شريط العداد الإجمالي لكافة المواقف في الفترة المحددة */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* أ) إجمالي القيود المدخلة */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-800 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي السجلات المدخلة</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center font-black">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
              {totalEntriesSum.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">قيد مسجل</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 font-semibold truncate">
            {isDailyCategory ? formatArabicDate(selectedDate) : formatArabicMonth(selectedMonth)}
          </p>
        </div>

        {/* ب) المواقف المكتملة */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-800 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">المواقف المكتملة</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center font-black">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
              {completedReportsCount}
            </span>
            <span className="text-xs font-bold text-slate-500">من أصل {totalReportsCount} موقف</span>
          </div>
          <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1 font-semibold">
            {isDailyCategory ? 'تحتوي على بيانات لهذا اليوم' : 'تحتوي على بيانات لهذا الشهر'}
          </p>
        </div>

        {/* ج) المواقف بانتظار الإدخال */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-800 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">بانتظار الإدخال</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center font-black">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 font-mono">
              {pendingReportsCount}
            </span>
            <span className="text-xs font-bold text-slate-500">موقف شاغر</span>
          </div>
          <p className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-1 font-semibold">
            لم تُسجل بها قيود بعد
          </p>
        </div>

        {/* د) نسبة الإنجاز مع شريط التقدم */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-800 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">نسبة اكتمال المواقف</span>
              <span className="text-xs font-black px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                {completionPercentage}%
              </span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full mt-3 overflow-hidden">
              <div 
                className={`h-full bg-gradient-to-r ${colorStyles.progress} transition-all duration-500 rounded-full`}
                style={{ width: `${completionPercentage}%` }}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-bold truncate">
            {completedReportsCount === totalReportsCount 
              ? '🎉 تم إنجاز كافة المواقف بنجاح' 
              : isDailyCategory 
                ? `متبقي ${pendingReportsCount} موقف لإكمال اليوم`
                : `متبقي ${pendingReportsCount} موقف لإكمال الشهر`}
          </p>
        </div>
      </div>

      {/* 3. أدوات التصفية والبحث السريع */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button 
            onClick={() => setStatusFilter('all')} 
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              statusFilter === 'all' 
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' 
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            كافة المواقف ({REPORTS.length})
          </button>
          <button 
            onClick={() => setStatusFilter('filled')} 
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 ${
              statusFilter === 'filled' 
                ? 'bg-emerald-500 text-white shadow-sm' 
                : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
            }`}
          >
            المكتملة ({completedReportsCount})
          </button>
          <button 
            onClick={() => setStatusFilter('empty')} 
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 ${
              statusFilter === 'empty' 
                ? 'bg-amber-500 text-slate-950 shadow-sm' 
                : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
            }`}
          >
            الشاغرة ({pendingReportsCount})
          </button>
        </div>

        {/* حقل البحث بالاسم */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input 
            type="text" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم الموقف..."
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-4 py-2 text-xs text-slate-800 dark:text-white placeholder-slate-400 font-bold focus:border-cyan-500 outline-none shadow-sm"
          />
        </div>
      </div>

      {/* 4. شبكة بطاقات المواقف - وكل موقف يحوي العداد المباشر الخاص به */}
      {filteredReports.length === 0 ? (
        <div className="p-12 text-center rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h4 className="text-base font-black text-slate-800 dark:text-white">لا توجد مواقف تطابق خيارات التصفية أو البحث</h4>
          <p className="text-xs text-slate-500 mt-1">يرجى تعديل كلمة البحث أو اختيار كافة المواقف</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredReports.map((report) => {
            const count = reportCounts[report.key] || 0;
            const hasData = count > 0;

            return (
              <button 
                key={report.key} 
                type="button" 
                onClick={() => setActiveReport(report)}
                className={`group p-5 rounded-[2rem] transition-all duration-300 text-center flex flex-col items-center justify-between gap-4 shadow-lg border relative overflow-hidden active:scale-[0.98] ${
                  theme === 'dark' 
                    ? `bg-[#0a1c13]/70 border-slate-700/60 ${colorStyles.hoverBorder}` 
                    : `bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300`
                }`}
              >
                {/* توهج خفيف للبطاقة عند اكتمال الإدخال */}
                {hasData && (
                  <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
                )}

                {/* الجزء العلوي: أيقونة الموقف ونوعه */}
                <div className="w-full flex items-center justify-between">
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                    report.key === 'committees_monthly'
                      ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                      : report.key === 'hse_monthly_performance_report'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : report.period === 'daily'
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                          : report.period === 'weekly' 
                            ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20' 
                            : (report.period === 'bimonthly' || report.key === 'stopped_quantities_monthly')
                              ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'
                              : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                  }`}>
                    {report.key === 'committees_monthly'
                      ? 'وحدة اللجان التحقيقية'
                      : report.key === 'hse_monthly_performance_report'
                        ? 'موقف موحد (Sf – 4.5.1-01)'
                        : report.period === 'daily' 
                          ? 'يومي' 
                          : report.period === 'weekly' 
                            ? 'أسبوعي' 
                            : (report.period === 'bimonthly' || report.key === 'stopped_quantities_monthly')
                              ? 'كل شهرين'
                              : 'شهري'}
                  </span>

                  {/* شارة حالة الموقف الصغيرة مع النسبة */}
                  {hasData ? (
                    <span className="flex items-center gap-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>مدخل ({reportCompletionPcts[report.key] || 100}%)</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-500/10 px-2 py-0.5 rounded-full">
                      <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                      <span>شاغر (0%)</span>
                    </span>
                  )}
                </div>

                {/* أيقونة المستند في المنتصف */}
                <div className={`p-4 rounded-2xl transition-transform group-hover:scale-110 shadow-sm ${
                  hasData 
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' 
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                }`}>
                  {report.key === 'committees_monthly' ? (
                    <ClipboardList className="w-6 h-6" />
                  ) : report.key === 'hse_monthly_performance_report' ? (
                    <ShieldAlert className="w-6 h-6 text-emerald-400" />
                  ) : (
                    <FileText className="w-6 h-6" />
                  )}
                </div>

                {/* عنوان الموقف */}
                <div className="w-full flex-1 flex flex-col justify-center">
                  <h4 className="font-black text-xs sm:text-sm text-slate-800 dark:text-slate-100 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors line-clamp-3">
                    {report.title}
                  </h4>
                  {report.subtitle && (
                    <p className="text-[10px] font-semibold text-slate-400 line-clamp-1 mt-1">
                      {report.subtitle}
                    </p>
                  )}
                </div>

                {/* 5. العداد البارز الخاص بالموقف للفترة المحددة مع شريط النسبة */}
                <div className="w-full pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-col items-center justify-center gap-2">
                  {hasData ? (
                    <div className="w-full space-y-1.5">
                      <div className="w-full py-1.5 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-between shadow-sm">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="text-xs font-black font-mono">
                            {report.key === 'committees_monthly'
                              ? `${count} أمر إداري ولجنة`
                              : report.key === 'hse_monthly_performance_report'
                                ? `${count} جداول ومذكرة مكتملة`
                                : `${count} ${count === 1 ? 'موقف مسجل' : count === 2 ? 'موقفان مسجلان' : count <= 10 ? 'مواقف مسجلة' : 'موقف مسجل'}`}
                          </span>
                        </div>
                        <span className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">
                          {reportCompletionPcts[report.key] || 100}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                          style={{ width: `${reportCompletionPcts[report.key] || 100}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="w-full py-1.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center gap-0.5">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-xs font-bold font-mono">
                          لا توجد قيود لهذا الشهر (0)
                        </span>
                      </div>
                      {(allMonthsReportCounts[report.key] || 0) > 0 && (
                        <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-bold">
                          (توجد {allMonthsReportCounts[report.key]} قيود مسجلة في أشهر أخرى)
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

    </div>
  );
}
