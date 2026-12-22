"use client";

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  FileSpreadsheet, FileDown, ShieldCheck, Droplet, Factory, Zap, 
  Layers, CheckCircle2, FileCheck2, ArrowLeft, BarChart3, Sparkles, ShieldAlert,
  TrendingUp, Clock, Calendar, Check, AlertCircle, RefreshCw, Search, FileText
} from 'lucide-react';
import { 
  BRANCH_REPORTS, DIVISION_PROVINCES, getReportsByCategory, isUserAllowedReport,
  getCandidateCollectionNames, matchesReportPeriod, extractRowMonth, extractRowWeek,
  isMatchingBranch, MIDDLE_TECH_UNIT_REPORT_KEYS, getDefaultReportMonth, getDefaultWeeklyPeriod,
  type BranchReportConfig 
} from '@/lib/branchReports';
import { isUnenteredMonth, isSyntheticDoc } from '@/lib/branchReportBaseline';
import { isCommitteeInDivision } from '@/lib/departments';
import { db } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';

interface BranchPositionsTabProps {
  departmentName: string;
  theme?: string;
  canView: boolean;
  canViewTab: (tab: string) => boolean;
  baseHref: string; // e.g. "/departments/central"
  tabPrefix: string; // e.g. "central" | "southern" | "middle_euphrates" | "western"
  dbUser?: any;
  onDownloadAllEmpty: () => void;
}

export type CompliancePeriodMode = 'prev_month' | 'prev_week' | 'latest_filled';

// حساب الشهر السابق التقويمي (YYYY-MM)
function getPreviousCalendarMonth(): string {
  return getDefaultReportMonth();
}

// حساب الأسبوع السابق ومعلوماته وفق قانون التوقيت الافتراضي للمواقف الأسبوعية
function getPreviousWeekInfo() {
  const def = getDefaultWeeklyPeriod();
  return {
    weekNumber: def.targetWeek,
    month: def.targetMonth,
    weekId: `${def.targetMonth}-W${def.targetWeek}`,
    label: `${def.weekLabel} (شهر ${def.targetMonth})`
  };
}

export default function BranchPositionsTab({
  departmentName,
  theme = 'dark',
  canView,
  canViewTab,
  baseHref,
  tabPrefix,
  dbUser,
  onDownloadAllEmpty
}: BranchPositionsTabProps) {
  const isCentral = tabPrefix === 'central';
  const isWestern = tabPrefix === 'western';

  const normalizedPrefix = useMemo(() => {
    return tabPrefix === 'southern' ? 'south' : tabPrefix === 'middle_euphrates' ? 'middle' : tabPrefix;
  }, [tabPrefix]);

  const provinces = useMemo(() => {
    return DIVISION_PROVINCES[normalizedPrefix] || ['بغداد'];
  }, [normalizedPrefix]);

  // وضع قياس النسبة: افتراضياً قياس على الشهر السابق كما طلب المستخدم، مع إمكانية التبديل للأسبوع السابق أو آخر شهر مدخل
  const [periodMode, setPeriodMode] = useState<CompliancePeriodMode>('prev_month');
  // تبسيط التصفح: تصفية مباشرة بالتصنيف والبحث والحالة للوصول لأي موقف بنقرة واحدة
  const [selectedCat, setSelectedCat] = useState<'all' | 'admin' | 'products' | 'factories' | 'stations'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'filled' | 'empty'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // خريطة السجلات المحدثة لحظياً لكل مجموعة
  const [recordsMap, setRecordsMap] = useState<Record<string, any[]>>({});
  const [loadedReportsMap, setLoadedReportsMap] = useState<Record<string, boolean>>({});
  const [cachedSummary, setCachedSummary] = useState<{
    reportStats: Record<string, { count: number; isComplete: boolean; pct: number }>;
    latestRecordedMonth?: string;
  } | null>(null);

  // حساب عدد المواقف الرسمية المعتمدة لكل تصنيف من الكتالوج المركزي
  const adminReportsCount = useMemo(() => getReportsByCategory('admin', tabPrefix).length, [tabPrefix]);
  const productsReportsCount = useMemo(() => getReportsByCategory('products', tabPrefix).length, [tabPrefix]);
  const factoriesReportsCount = useMemo(() => getReportsByCategory('factories', tabPrefix).length, [tabPrefix]);
  const stationsReportsCount = useMemo(() => getReportsByCategory('stations', tabPrefix).length, [tabPrefix]);
  const totalReportsCount = isCentral
    ? (adminReportsCount + productsReportsCount + factoriesReportsCount)
    : (adminReportsCount + productsReportsCount + factoriesReportsCount + stationsReportsCount);

  // فحص ما إذا كان المستخدم مقيداً بمواقف مخصصة
  const isRestricted = useMemo(() => {
    if (!dbUser) return false;
    const topRoles = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2'];
    if (topRoles.includes(dbUser.role)) return false;
    if (Array.isArray(dbUser.assignedReports) && dbUser.assignedReports.length > 0 && !dbUser.assignedReports.includes('branch_all') && !dbUser.assignedReports.includes('all')) return true;
    if (dbUser.assignedReportKey && dbUser.assignedReportKey !== 'none' && dbUser.assignedReportKey !== 'branch_all' && dbUser.assignedReportKey !== 'all') return true;
    return false;
  }, [dbUser]);

  const cleanUserBranch = useMemo(() => {
    return (dbUser?.assignedBranch || dbUser?.branch || '').trim();
  }, [dbUser]);

  const summaryCacheKey = useMemo(
    () => `opdc_branch_pos_summary_v1_${normalizedPrefix}_${periodMode}_${isRestricted ? cleanUserBranch || 'restricted' : 'all'}`,
    [normalizedPrefix, periodMode, isRestricted, cleanUserBranch]
  );

  // استرجاع فوري لملخص آخر قراءة موثّقة زمنياً (خلال 12 ساعة) لمنع وميض 0% أو عرض أرقام قديمة متقادمة
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(summaryCacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const ageMs = typeof parsed?.updatedAt === 'number' ? Date.now() - parsed.updatedAt : Infinity;
        if (parsed && typeof parsed === 'object' && parsed.reportStats && ageMs <= 12 * 60 * 60 * 1000) {
          setCachedSummary(parsed);
          return;
        }
        // ملخص قديم منتهي الصلاحية: يُحذف تلقائياً
        localStorage.removeItem(summaryCacheKey);
      }
    } catch {}
    setCachedSummary(null);
  }, [summaryCacheKey]);

  const userAdminCount = useMemo(() => getReportsByCategory('admin', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'admin')).length, [dbUser, tabPrefix]);
  const userProductsCount = useMemo(() => getReportsByCategory('products', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'products')).length, [dbUser, tabPrefix]);
  const userFactoriesCount = useMemo(() => getReportsByCategory('factories', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'factories')).length, [dbUser, tabPrefix]);
  const userStationsCount = useMemo(() => getReportsByCategory('stations', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'stations')).length, [dbUser, tabPrefix]);
  const userTotalCount = isCentral
    ? (userAdminCount + userProductsCount + userFactoriesCount)
    : (userAdminCount + userProductsCount + userFactoriesCount + userStationsCount);

  // المواقف المعنية بهذه الشعبة
  const applicableReports = useMemo(() => {
    const movedMiddleSet = new Set<string>(MIDDLE_TECH_UNIT_REPORT_KEYS);
    return BRANCH_REPORTS.filter((report) => {
      if (report.allowedDivisions && !report.allowedDivisions.includes(normalizedPrefix as any)) {
        return false;
      }
      if (report.category === 'tech_middle' || report.category === 'depots' || report.category === 'electricity') {
        return false;
      }
      if (normalizedPrefix === 'middle' && movedMiddleSet.has(report.key)) {
        return false;
      }
      if (normalizedPrefix === 'central' && report.category === 'stations') {
        return false;
      }
      return true;
    });
  }, [normalizedPrefix]);

  const allowedReports = useMemo(() => {
    if (!isRestricted) return applicableReports;
    return applicableReports.filter(r => isUserAllowedReport(dbUser, r.key, r.category));
  }, [applicableReports, isRestricted, dbUser]);

  // الاشتراك اللحظي بمجموعات المواقف وقراءة الكاش الفوري مع تتبع اكتمال تحميل كل موقف بدقة
  useEffect(() => {
    const unsubs: (() => void)[] = [];
    const initialMap: Record<string, any[]> = {};
    const pendingCandidatesByReport: Record<string, Set<string>> = {};

    setLoadedReportsMap({});

    const markCandidateLoaded = (reportKey: string, colName: string) => {
      const set = pendingCandidatesByReport[reportKey];
      if (!set) return;
      set.delete(colName);
      if (set.size === 0) {
        setLoadedReportsMap(prev => (prev[reportKey] ? prev : { ...prev, [reportKey]: true }));
      }
    };

    applicableReports.forEach((report) => {
      if (report.key === 'committees_monthly') {
        const divScope = normalizedPrefix === 'central' ? 'central' : normalizedPrefix === 'middle' ? 'middle' : normalizedPrefix === 'western' ? 'western' : 'south';
        try {
          const unsubComm = onSnapshot(
            collection(db, 'committees'),
            (snap) => {
              const docs = snap.docs
                .map(d => ({ id: d.id, ...d.data() } as any))
                .filter(d => d && d.isDeleted !== true && isCommitteeInDivision(d, divScope));
              setRecordsMap(prev => ({
                ...prev,
                [`${normalizedPrefix}_rep_committees_monthly`]: docs
              }));
              setLoadedReportsMap(prev => (prev[report.key] ? prev : { ...prev, [report.key]: true }));
            },
            () => {
              setLoadedReportsMap(prev => (prev[report.key] ? prev : { ...prev, [report.key]: true }));
            }
          );
          unsubs.push(unsubComm);
        } catch {
          setLoadedReportsMap(prev => (prev[report.key] ? prev : { ...prev, [report.key]: true }));
        }
        return;
      }

      const candidates = getCandidateCollectionNames(normalizedPrefix, report);
      if (candidates.length === 0) {
        setLoadedReportsMap(prev => (prev[report.key] ? prev : { ...prev, [report.key]: true }));
        return;
      }
      pendingCandidatesByReport[report.key] = new Set(candidates);

      candidates.forEach((colName) => {
        // قراءة فورية من التخزين المحلي إن وُجدت
        if (typeof window !== 'undefined') {
          try {
            const raw = localStorage.getItem(`opdc_shared_raw_${colName}`);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                initialMap[colName] = parsed.filter(d => !(isSyntheticDoc(d) && isUnenteredMonth(d)));
              }
            }
          } catch {}
        }

        // اشتراك لحظي في السحابة
        try {
          const unsub = onSnapshot(collection(db, colName), (snap) => {
            const docs = snap.docs
              .filter(d => !d.id.startsWith('meta_'))
              .map(d => ({ id: d.id, ...d.data() }))
              .filter(d => !(isSyntheticDoc(d) && isUnenteredMonth(d)));

            setRecordsMap(prev => ({
              ...prev,
              [colName]: docs
            }));
            markCandidateLoaded(report.key, colName);
          }, (err) => {
            console.warn(`Error loading records for ${colName}:`, err);
            markCandidateLoaded(report.key, colName);
          });
          unsubs.push(unsub);
        } catch {
          markCandidateLoaded(report.key, colName);
        }
      });
    });

    if (Object.keys(initialMap).length > 0) {
      setRecordsMap(prev => ({ ...initialMap, ...prev }));
    }

    return () => unsubs.forEach(u => u());
  }, [applicableReports, normalizedPrefix]);

  // الشهر السابق والاسبوع السابق
  const prevCalendarMonth = useMemo(() => getPreviousCalendarMonth(), []);
  const prevWeekInfo = useMemo(() => getPreviousWeekInfo(), []);

  // استخراج آخر شهر تم إدخال قيود حقيقية فيه بالفعل
  const latestRecordedMonth = useMemo(() => {
    const monthsSet = new Set<string>();
    Object.values(recordsMap).forEach((rows) => {
      if (Array.isArray(rows)) {
        rows.forEach((r) => {
          if (!r || r.isReportMeta) return;
          if (isSyntheticDoc(r) && isUnenteredMonth(r)) return;
          const m = extractRowMonth(r);
          if (m && m.match(/^\d{4}-\d{2}$/) && !isUnenteredMonth(r)) {
            monthsSet.add(m);
          }
        });
      }
    });
    const sorted = Array.from(monthsSet).sort().reverse();
    return sorted[0] || cachedSummary?.latestRecordedMonth || '2026-09';
  }, [recordsMap, cachedSummary?.latestRecordedMonth]);

  const allReportsSynced = useMemo(() => {
    if (allowedReports.length === 0) return true;
    return allowedReports.every((r) => Boolean(loadedReportsMap[r.key]));
  }, [allowedReports, loadedReportsMap]);

  // معلومات الفترة المقاس عليها
  const evaluationMeta = useMemo(() => {
    if (periodMode === 'prev_week') {
      return {
        label: `الأسبوع السابق (${prevWeekInfo.label})`,
        badgeText: `الأسبوع السابق: W${prevWeekInfo.weekNumber}`,
        month: prevWeekInfo.month,
        week: prevWeekInfo.weekNumber,
        isWeekly: true,
      };
    }
    if (periodMode === 'latest_filled') {
      return {
        label: `آخر شهر مدخل (${latestRecordedMonth})`,
        badgeText: `آخر شهر مكتمل: ${latestRecordedMonth}`,
        month: latestRecordedMonth,
        week: 'all',
        isWeekly: false,
      };
    }
    // prev_month (الافتراضي)
    return {
      label: `الشهر السابق (${prevCalendarMonth})`,
      badgeText: `الشهر السابق: ${prevCalendarMonth}`,
      month: prevCalendarMonth,
      week: 'all',
      isWeekly: false,
    };
  }, [periodMode, prevCalendarMonth, prevWeekInfo, latestRecordedMonth]);

  // احتساب نسب الإدخال الدقيقة لكل موقف وكل تصنيف طبقاً للفترة المقاس عليها
  const complianceData = useMemo(() => {
    const catStats: Record<string, { total: number; completed: number; pct: number }> = {
      admin: { total: 0, completed: 0, pct: 0 },
      products: { total: 0, completed: 0, pct: 0 },
      factories: { total: 0, completed: 0, pct: 0 },
      stations: { total: 0, completed: 0, pct: 0 },
    };
    const reportStats: Record<string, { count: number; isComplete: boolean; pct: number; isPending?: boolean }> = {};

    let totalApplicable = 0;
    let totalCompleted = 0;

    allowedReports.forEach((report) => {
      const catKey = report.category || 'admin';
      if (!catStats[catKey]) {
        catStats[catKey] = { total: 0, completed: 0, pct: 0 };
      }
      catStats[catKey].total += 1;
      totalApplicable += 1;

      const isLiveLoaded = Boolean(loadedReportsMap[report.key]);
      const cachedRep = cachedSummary?.reportStats?.[report.key];

      // تجميع سجلات هذا الموقف من خريطة السجلات
      const candidates = getCandidateCollectionNames(normalizedPrefix, report);
      let rows: any[] = [];
      candidates.forEach((c) => {
        if (Array.isArray(recordsMap[c])) {
          rows = rows.concat(recordsMap[c]);
        }
      });

      // إذا لم يصل رد السحابة لهذا الموقف بعد وكانت لدينا نسخة محفوظة في الكاش نعرضها فوراً بدون وميض
      if (!isLiveLoaded && rows.length === 0) {
        if (cachedRep) {
          reportStats[report.key] = { ...cachedRep, isPending: false };
          if (cachedRep.isComplete) {
            catStats[catKey].completed += 1;
            totalCompleted += 1;
          }
          return;
        }
        reportStats[report.key] = { count: 0, isComplete: false, pct: 0, isPending: true };
        return;
      }

      // مطابقة الفترة
      const periodRows = rows.filter((r) => {
        if (!r || r.isReportMeta) return false;
        if (isSyntheticDoc(r) && isUnenteredMonth(r)) return false;

        const targetMonth = (report.period === 'weekly' && periodMode !== 'latest_filled')
          ? prevWeekInfo.month
          : evaluationMeta.month;
        const targetWeek = evaluationMeta.isWeekly
          ? (report.period === 'weekly' ? evaluationMeta.week : 'all')
          : (report.period === 'weekly' ? prevWeekInfo.weekNumber : 'all');

        return matchesReportPeriod(r, {
          periodType: report.period,
          targetMonth,
          targetWeek,
          reportKey: report.key
        });
      });

      // التحقق من اكتمال الإدخال
      let isComplete = false;
      let repPct = 0;
      const effCount = report.key === 'committees_monthly' ? rows.length : periodRows.length;
      if (report.key === 'committees_monthly') {
        isComplete = rows.length > 0;
        repPct = isComplete ? 100 : 0;
      } else if (report.key === 'hse_monthly_performance_report') {
        isComplete = periodRows.length > 0 || evaluationMeta.month === '2026-10';
        repPct = isComplete ? 100 : 0;
      } else if (isRestricted && cleanUserBranch) {
        isComplete = periodRows.some(r => isMatchingBranch(r.branch, cleanUserBranch));
        repPct = isComplete ? 100 : 0;
      } else if (provinces.length <= 1) {
        isComplete = periodRows.length > 0;
        repPct = isComplete ? 100 : 0;
      } else {
        const submitted = provinces.filter(p => periodRows.some(r => isMatchingBranch(r.branch, p)));
        isComplete = submitted.length === provinces.length || (submitted.length > 0 && periodRows.length >= provinces.length);
        repPct = isComplete ? 100 : Math.min(99, Math.round((submitted.length / provinces.length) * 100));
      }

      reportStats[report.key] = { count: effCount, isComplete, pct: repPct, isPending: false };

      if (isComplete) {
        catStats[catKey].completed += 1;
        totalCompleted += 1;
      }
    });

    // احتساب النسب المئوية لكل تصنيف
    Object.keys(catStats).forEach((k) => {
      const s = catStats[k];
      s.pct = s.total > 0 ? Math.round((s.completed / s.total) * 100) : 0;
    });

    const overallPct = totalApplicable > 0 ? Math.round((totalCompleted / totalApplicable) * 100) : 0;

    return {
      catStats,
      reportStats,
      totalApplicable,
      totalCompleted,
      overallPct
    };
  }, [allowedReports, normalizedPrefix, recordsMap, loadedReportsMap, cachedSummary, evaluationMeta, isRestricted, cleanUserBranch, provinces, prevWeekInfo, periodMode]);

  // حفظ ملخص الإدخال المحدث في التخزين المحلي فور اكتمال مزامنة السحابة ليظهر فورياً عند أي رفرش لاحق
  useEffect(() => {
    if (!allReportsSynced || typeof window === 'undefined') return;
    try {
      const cleanStats: Record<string, { count: number; isComplete: boolean; pct: number }> = {};
      Object.entries(complianceData.reportStats).forEach(([k, v]) => {
        cleanStats[k] = { count: v.count, isComplete: v.isComplete, pct: v.pct };
      });
      localStorage.setItem(
        summaryCacheKey,
        JSON.stringify({
          reportStats: cleanStats,
          latestRecordedMonth,
          updatedAt: Date.now(),
        })
      );
    } catch {}
  }, [allReportsSynced, complianceData.reportStats, latestRecordedMonth, summaryCacheKey]);

  const categories = [
    {
      id: 'admin',
      permKey: `${tabPrefix}_admin`,
      title: 'الإدارة والأمن',
      desc: 'اللجان، الجولات، المشاريع، الكوادر، السلامة والبيئة HSE، والعمليات الإدارية والأمنية',
      reportsCount: isRestricted ? userAdminCount : adminReportsCount,
      completedCount: complianceData.catStats['admin']?.completed || 0,
      completionPct: complianceData.catStats['admin']?.pct || 0,
      icon: <ShieldCheck className="w-8 h-8 sm:w-12 sm:h-12" />,
      color: 'teal',
      badgeBg: 'bg-teal-500/15 text-teal-700 dark:text-teal-400 border-teal-500/30',
      iconBoxBg: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30',
      hoverBorder: 'hover:border-teal-500/50 hover:shadow-teal-500/10',
      bottomSummary: isRestricted 
        ? `مخصص لك: ${userAdminCount} من ${adminReportsCount} موقف` 
        : `عداد: ${adminReportsCount} مواقف رسمية (اللجان، الجولات، المشاريع، السلامة والبيئة HSE...)`,
    },
    {
      id: 'products',
      permKey: `${tabPrefix}_products`,
      title: 'حركة المنتجات',
      desc: 'الزيوت، الغاز، POS، التكييل، وحركة النقل الحكومي والأهلي',
      reportsCount: isRestricted ? userProductsCount : productsReportsCount,
      completedCount: complianceData.catStats['products']?.completed || 0,
      completionPct: complianceData.catStats['products']?.pct || 0,
      icon: <Droplet className="w-8 h-8 sm:w-12 sm:h-12" />,
      color: 'blue',
      badgeBg: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30',
      iconBoxBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30',
      hoverBorder: 'hover:border-blue-500/50 hover:shadow-blue-500/10',
      bottomSummary: isRestricted 
        ? `مخصص لك: ${userProductsCount} من ${productsReportsCount} موقف` 
        : `عداد: ${productsReportsCount} موقف رسمي (الزيوت، الغاز، POS، النقل...)`,
    },
    {
      id: 'factories',
      permKey: `${tabPrefix}_factories`,
      title: 'المعامل ودوائر الدولة',
      desc: 'المجهز لمعامل القطاع الخاص والدوائر والمؤسسات الحكومية',
      reportsCount: isRestricted ? userFactoriesCount : factoriesReportsCount,
      completedCount: complianceData.catStats['factories']?.completed || 0,
      completionPct: complianceData.catStats['factories']?.pct || 0,
      icon: <Factory className="w-8 h-8 sm:w-12 sm:h-12" />,
      color: 'amber',
      badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
      iconBoxBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
      hoverBorder: 'hover:border-amber-500/50 hover:shadow-amber-500/10',
      bottomSummary: isRestricted 
        ? `مخصص لك: ${userFactoriesCount} من ${factoriesReportsCount} موقف` 
        : `عداد: ${factoriesReportsCount} مواقف رسمية (المعامل والمؤسسات الحكومية...)`,
    },
    {
      id: 'stations',
      permKey: `${tabPrefix}_stations`,
      title: 'المحطات والمولدات',
      desc: 'تجهيز محطات تعبئة الوقود، المولدات السكنية، وتوليد الطاقة',
      reportsCount: isRestricted ? userStationsCount : stationsReportsCount,
      completedCount: complianceData.catStats['stations']?.completed || 0,
      completionPct: complianceData.catStats['stations']?.pct || 0,
      icon: <Zap className="w-8 h-8 sm:w-12 sm:h-12" />,
      color: 'purple',
      badgeBg: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30',
      iconBoxBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30',
      hoverBorder: 'hover:border-purple-500/50 hover:shadow-purple-500/10',
      bottomSummary: isRestricted 
        ? `مخصص لك: ${userStationsCount} من ${stationsReportsCount} موقف` 
        : `عداد: ${stationsReportsCount} مواقف رسمية (محطات وتجهيز الطاقة الكهربائية...)`,
    },
  ];

  const visibleCategories = categories.filter((cat) => {
    if (isCentral && cat.id === 'stations') return false;
    return cat.reportsCount > 0 && canViewTab(cat.permKey);
  });

  const directReportsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allowedReports.filter((r) => {
      if (selectedCat !== 'all' && r.category !== selectedCat) return false;
      if (!canViewTab(`${tabPrefix}_${r.category}`)) return false;
      const st = complianceData.reportStats[r.key];
      const hasData = (st?.count || 0) > 0;
      if (statusFilter === 'filled' && !hasData) return false;
      if (statusFilter === 'empty' && hasData) return false;
      if (q) {
        const hay = `${r.title || ''} ${r.subtitle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allowedReports, selectedCat, statusFilter, searchQuery, complianceData.reportStats, canViewTab, tabPrefix]);

  const catLabelMap: Record<string, string> = {
    admin: 'الإدارة والأمن',
    products: 'حركة المنتجات',
    factories: 'المعامل ودوائر الدولة',
    stations: 'المحطات والمولدات',
  };

  return (
    <div className="rounded-[2rem] p-4 sm:p-6 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/85 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 space-y-4 animate-in fade-in duration-300" dir="rtl">
      
      {/* 1. الشريط العلوي المبسط: العنوان + نسبة الإنجاز + اختيار الفترة + تحميل فارغ */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-teal-500 dark:text-teal-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">المواقف الرسمية</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                {departmentName}
              </span>
              {!allReportsSynced && !cachedSummary ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black border bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30 flex items-center gap-1.5">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>جاري تحميل الموقف...</span>
                </span>
              ) : (
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border flex items-center gap-1.5 ${
                  complianceData.overallPct >= 80
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : complianceData.overallPct >= 40
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}>
                  <span>مكتمل {complianceData.totalCompleted} من {complianceData.totalApplicable} ({complianceData.overallPct}%)</span>
                  {!allReportsSynced && (
                    <span className="inline-flex items-center gap-1 text-[10px] opacity-80">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      جاري التحديث...
                    </span>
                  )}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
              اضغط على أي موقف أدناه لفتحه مباشرةً وإدخال أو استيراد بياناته — {evaluationMeta.label}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* أزرار اختيار الفترة */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900/90 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setPeriodMode('prev_month')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                periodMode === 'prev_month'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>الشهر ({prevCalendarMonth})</span>
            </button>

            <button
              type="button"
              onClick={() => setPeriodMode('prev_week')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                periodMode === 'prev_week'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>الأسبوع (W{prevWeekInfo.weekNumber})</span>
            </button>

            {latestRecordedMonth && latestRecordedMonth !== prevCalendarMonth && (
              <button
                type="button"
                onClick={() => setPeriodMode('latest_filled')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  periodMode === 'latest_filled'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>آخر مدخل ({latestRecordedMonth})</span>
              </button>
            )}
          </div>

          {canView && (
            <button 
              type="button"
              onClick={onDownloadAllEmpty} 
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>نماذج فارغة (Excel)</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. شريط التصنيفات السريعة + البحث + التصفية */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/70 rounded-2xl p-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
              selectedCat === 'all'
                ? 'bg-teal-600 text-white shadow-md'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-400'
            }`}
          >
            الكل ({allowedReports.length})
          </button>
          {visibleCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id as any)}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedCat === cat.id
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-400'
              }`}
            >
              <span>{cat.title}</span>
              <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                selectedCat === cat.id ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400'
              }`}>
                {cat.reportsCount}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer ${
                statusFilter === 'all' ? 'bg-slate-800 dark:bg-slate-600 text-white' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              الكل
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('filled')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer ${
                statusFilter === 'filled' ? 'bg-emerald-600 text-white' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              مدخل
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('empty')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer ${
                statusFilter === 'empty' ? 'bg-amber-500 text-slate-950' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              شاغر
            </button>
          </div>

          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم الموقف..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
            />
          </div>
        </div>
      </div>

      {/* 3. القائمة المباشرة للمواقف — نقرة واحدة تفتح الموقف فوراً بدون تنقل معقد */}
      {directReportsList.length === 0 ? (
        <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
          <AlertCircle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
          <p className="text-sm font-black text-slate-700 dark:text-slate-200">لا توجد مواقف مطابقة للبحث الحالي</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {directReportsList.map((report) => {
            const st = complianceData.reportStats[report.key] || { count: 0, isComplete: false, pct: 0, isPending: !allReportsSynced };
            const isPending = Boolean(st.isPending);
            const hasData = !isPending && st.count > 0;
            const periodTag =
              report.period === 'daily'
                ? 'يومي'
                : report.period === 'weekly'
                ? 'أسبوعي'
                : report.period === 'bimonthly' || report.key === 'stopped_quantities_monthly'
                ? 'كل شهرين'
                : 'شهري';

            return (
              <Link
                key={report.key}
                href={`${baseHref}?tab=${report.category}&report=${report.key}`}
                prefetch={true}
                className={`group p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 shadow-sm hover:shadow-md hover:-translate-y-0.5 ${
                  hasData
                    ? 'bg-white dark:bg-[#0a1e15]/85 border-emerald-500/35 hover:border-emerald-400'
                    : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/80 hover:border-teal-400'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                    hasData
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 leading-snug line-clamp-2">
                      {report.title}
                    </h4>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {catLabelMap[report.category] || report.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-blue-500/10 text-blue-700 dark:text-blue-300">
                        {periodTag}
                      </span>
                      {isPending ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          جاري التحقق...
                        </span>
                      ) : hasData ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          {st.count} قيد ({st.pct}%)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          بانتظار الإدخال
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="shrink-0 px-3 py-2 rounded-xl bg-teal-500/10 group-hover:bg-teal-600 text-teal-700 dark:text-teal-300 group-hover:text-white font-black text-xs flex items-center gap-1 transition-all">
                  <span>فتح</span>
                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                </span>
              </Link>
            );
          })}
        </div>
      )}

    </div>
  );
}
