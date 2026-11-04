"use client";

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  FileSpreadsheet, FileDown, ShieldCheck, Droplet, Factory, Zap, 
  Layers, CheckCircle2, FileCheck2, ArrowLeft, BarChart3, Sparkles, ShieldAlert,
  TrendingUp, Clock, Calendar, Check, AlertCircle, RefreshCw
} from 'lucide-react';
import { 
  BRANCH_REPORTS, DIVISION_PROVINCES, getReportsByCategory, isUserAllowedReport,
  getCandidateCollectionNames, matchesReportPeriod, extractRowMonth, extractRowWeek,
  isMatchingBranch, type BranchReportConfig 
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
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// حساب الأسبوع السابق ومعلوماته
function getPreviousWeekInfo() {
  const now = new Date();
  const day = now.getDate();
  const currentWeek = Math.min(Math.max(Math.ceil(day / 7), 1), 4);
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let prevWeekNum = currentWeek - 1;
  let targetMonth = currentMonth;

  if (prevWeekNum < 1) {
    prevWeekNum = 4;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    targetMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  }

  return {
    weekNumber: prevWeekNum,
    month: targetMonth,
    weekId: `${targetMonth}-W${prevWeekNum}`,
    label: `الأسبوع ${prevWeekNum} (شهر ${targetMonth})`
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

  // خريطة السجلات المحدثة لحظياً لكل مجموعة
  const [recordsMap, setRecordsMap] = useState<Record<string, any[]>>({});
  const [isLoadingRecords, setIsLoadingRecords] = useState(true);

  // حساب عدد المواقف الرسمية المعتمدة لكل تصنيف من الكتالوج المركزي
  const adminReportsCount = useMemo(() => getReportsByCategory('admin', tabPrefix).length, [tabPrefix]);
  const productsReportsCount = useMemo(() => getReportsByCategory('products', tabPrefix).length, [tabPrefix]);
  const factoriesReportsCount = useMemo(() => getReportsByCategory('factories', tabPrefix).length, [tabPrefix]);
  const stationsReportsCount = useMemo(() => getReportsByCategory('stations', tabPrefix).length, [tabPrefix]);
  const hseReportsCount = useMemo(() => getReportsByCategory('hse', tabPrefix).length, [tabPrefix]);
  const totalReportsCount = isCentral
    ? (adminReportsCount + productsReportsCount + factoriesReportsCount)
    : (adminReportsCount + productsReportsCount + factoriesReportsCount + stationsReportsCount + (isWestern ? hseReportsCount : 0));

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

  const userAdminCount = useMemo(() => getReportsByCategory('admin', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'admin')).length, [dbUser, tabPrefix]);
  const userProductsCount = useMemo(() => getReportsByCategory('products', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'products')).length, [dbUser, tabPrefix]);
  const userFactoriesCount = useMemo(() => getReportsByCategory('factories', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'factories')).length, [dbUser, tabPrefix]);
  const userStationsCount = useMemo(() => getReportsByCategory('stations', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'stations')).length, [dbUser, tabPrefix]);
  const userHseCount = useMemo(() => getReportsByCategory('hse', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'hse')).length, [dbUser, tabPrefix]);
  const userTotalCount = isCentral
    ? (userAdminCount + userProductsCount + userFactoriesCount)
    : (userAdminCount + userProductsCount + userFactoriesCount + userStationsCount + (isWestern ? userHseCount : 0));

  // المواقف المعنية بهذه الشعبة
  const applicableReports = useMemo(() => {
    return BRANCH_REPORTS.filter((report) => {
      if (report.allowedDivisions && !report.allowedDivisions.includes(normalizedPrefix as any)) {
        return false;
      }
      if (normalizedPrefix === 'central' && (report.category === 'stations' || report.category === 'electricity' || report.category === 'hse')) {
        return false;
      }
      return true;
    });
  }, [normalizedPrefix]);

  const allowedReports = useMemo(() => {
    if (!isRestricted) return applicableReports;
    return applicableReports.filter(r => isUserAllowedReport(dbUser, r.key, r.category));
  }, [applicableReports, isRestricted, dbUser]);

  // الاشتراك اللحظي بمجموعات المواقف وقراءة الكاش الفوري
  useEffect(() => {
    const unsubs: (() => void)[] = [];
    const initialMap: Record<string, any[]> = {};

    applicableReports.forEach((report) => {
      if (report.key === 'committees_monthly') {
        const divScope = normalizedPrefix === 'central' ? 'central' : normalizedPrefix === 'middle' ? 'middle' : normalizedPrefix === 'western' ? 'western' : 'south';
        try {
          const unsubComm = onSnapshot(collection(db, 'committees'), (snap) => {
            const docs = snap.docs
              .map(d => ({ id: d.id, ...d.data() } as any))
              .filter(d => d && d.isDeleted !== true && isCommitteeInDivision(d, divScope));
            setRecordsMap(prev => ({
              ...prev,
              [`${normalizedPrefix}_rep_committees_monthly`]: docs
            }));
            setIsLoadingRecords(false);
          });
          unsubs.push(unsubComm);
        } catch {}
        return;
      }

      const candidates = getCandidateCollectionNames(normalizedPrefix, report);
      candidates.forEach((colName) => {
        // قراءة فورية من التخزين المحلي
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
            setIsLoadingRecords(false);
          }, (err) => {
            console.warn(`Error loading records for ${colName}:`, err);
          });
          unsubs.push(unsub);
        } catch {}
      });
    });

    if (Object.keys(initialMap).length > 0) {
      setRecordsMap(prev => ({ ...initialMap, ...prev }));
      setIsLoadingRecords(false);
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
    return sorted[0] || '2026-09';
  }, [recordsMap]);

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
      hse: { total: 0, completed: 0, pct: 0 },
    };

    let totalApplicable = 0;
    let totalCompleted = 0;

    allowedReports.forEach((report) => {
      const catKey = report.category || 'admin';
      if (!catStats[catKey]) {
        catStats[catKey] = { total: 0, completed: 0, pct: 0 };
      }
      catStats[catKey].total += 1;
      totalApplicable += 1;

      // تجميع سجلات هذا الموقف من خريطة السجلات
      const candidates = getCandidateCollectionNames(normalizedPrefix, report);
      let rows: any[] = [];
      candidates.forEach((c) => {
        if (Array.isArray(recordsMap[c])) {
          rows = rows.concat(recordsMap[c]);
        }
      });

      // مطابقة الفترة
      const periodRows = rows.filter((r) => {
        if (!r || r.isReportMeta) return false;
        if (isSyntheticDoc(r) && isUnenteredMonth(r)) return false;

        const targetMonth = evaluationMeta.month;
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
      if (report.key === 'committees_monthly') {
        isComplete = rows.length > 0;
      } else if (isRestricted && cleanUserBranch) {
        isComplete = periodRows.some(r => isMatchingBranch(r.branch, cleanUserBranch));
      } else if (provinces.length <= 1) {
        isComplete = periodRows.length > 0;
      } else {
        const submitted = provinces.filter(p => periodRows.some(r => isMatchingBranch(r.branch, p)));
        isComplete = submitted.length === provinces.length || (submitted.length > 0 && periodRows.length >= provinces.length);
      }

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
      totalApplicable,
      totalCompleted,
      overallPct
    };
  }, [allowedReports, normalizedPrefix, recordsMap, evaluationMeta, isRestricted, cleanUserBranch, provinces, prevWeekInfo]);

  const categories = [
    {
      id: 'admin',
      permKey: `${tabPrefix}_admin`,
      title: 'الإدارة والأمن',
      desc: 'اللجان، الجولات، المشاريع، الكوادر، والعمليات الإدارية',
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
        : `عداد: ${adminReportsCount} مواقف رسمية (اللجان، الجولات، المشاريع...)`,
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
    ...(isWestern ? [{
      id: 'hse',
      permKey: `western_hse`,
      title: 'الصحة والسلامة والبيئة (HSE)',
      desc: 'تقرير تقييم الأداء الشهري للصحة والسلامة والبيئة، إحصائيات الحوادث، والبيئة والحرائق',
      reportsCount: isRestricted ? userHseCount : hseReportsCount,
      completedCount: complianceData.catStats['hse']?.completed || 0,
      completionPct: complianceData.catStats['hse']?.pct || 0,
      icon: <ShieldAlert className="w-8 h-8 sm:w-12 sm:h-12" />,
      color: 'emerald',
      badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
      iconBoxBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
      hoverBorder: 'hover:border-emerald-500/50 hover:shadow-emerald-500/10',
      bottomSummary: isRestricted 
        ? `مخصص لك: ${userHseCount} من ${hseReportsCount} موقف` 
        : `عداد: ${hseReportsCount} مواقف رسمية (تقييم الأداء الشهري، السلامة، الحرائق...)`,
    }] : []),
  ];

  return (
    <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 space-y-6 animate-in fade-in duration-300">
      
      {/* 1. الشريط العلوي: العنوان الرئيسي وأزرار التبديل القياسي وزر تحميل المواقف الفارغة */}
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center shadow-sm">
            <FileSpreadsheet className="w-6 h-6 text-teal-500 dark:text-teal-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">المواقف الرسمية</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                {departmentName}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
              متابعة وتدقيق وتصدير كافة المواقف التوزيعية مع قياس دقيق لنسب الإدخال للشهر والأسبوع السابق
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* أزرار اختيار فترة قياس نسبة الإدخال */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-inner">
            <button
              type="button"
              onClick={() => setPeriodMode('prev_month')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                periodMode === 'prev_month'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 scale-[1.02]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title={`قياس على الشهر السابق: ${prevCalendarMonth}`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>الشهر السابق ({prevCalendarMonth})</span>
            </button>

            <button
              type="button"
              onClick={() => setPeriodMode('prev_week')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                periodMode === 'prev_week'
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 scale-[1.02]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title={`قياس على الأسبوع السابق: W${prevWeekInfo.weekNumber}`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>الأسبوع السابق (W{prevWeekInfo.weekNumber})</span>
            </button>

            {latestRecordedMonth && latestRecordedMonth !== prevCalendarMonth && (
              <button
                type="button"
                onClick={() => setPeriodMode('latest_filled')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  periodMode === 'latest_filled'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 scale-[1.02]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={`قياس على آخر شهر مدخل: ${latestRecordedMonth}`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>آخر شهر مدخل ({latestRecordedMonth})</span>
              </button>
            )}
          </div>

          {canView && (
            <button 
              type="button"
              onClick={onDownloadAllEmpty} 
              className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <FileDown className="w-4 h-4" />
              <span className="hidden sm:inline">تحميل المواقف الفارغة (Excel)</span>
              <span className="sm:hidden">إكسل فارغ</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. شريط العداد الإجمالي الشامل لكافة تصنيفات ومواقف الشعبة مع بطاقة نسبة الإدخال الذكية */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* أ) إجمالي التصنيفات */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تصنيفات المواقف</span>
            <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center font-black">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
              {isCentral ? 3 : (isWestern ? 5 : 4)}
            </span>
            <span className="text-xs font-bold text-teal-600 dark:text-teal-400">تصنيفات رئيسية</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 font-semibold truncate">
            {isCentral ? 'الإدارة، المنتجات، المعامل' : 'الإدارة، المنتجات، المعامل، المحطات'}
          </p>
        </div>

        {/* ب) إجمالي المواقف المعتمدة */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {isRestricted ? 'المواقف المصرح بها لحسابك' : 'إجمالي المواقف الرسمية'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black">
              <FileCheck2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-blue-600 dark:text-blue-400 font-mono">
              {isRestricted ? `${userTotalCount} / ${totalReportsCount}` : totalReportsCount}
            </span>
            <span className="text-xs font-bold text-slate-500">
              {isRestricted ? 'موقف مصرح لك' : 'موقف رسمي معتمد'}
            </span>
          </div>
          <p className="text-[11px] text-blue-600/80 dark:text-blue-400/80 mt-1 font-semibold truncate">
            {isRestricted ? 'مصنفة ومقيدة لحسابك بدقة' : 'معتمدة في سجلات قسم التنسيق'}
          </p>
        </div>

        {/* ج) أكبر تصنيف بالتقارير */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">توزيع تقارير المواقف</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center font-black">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 font-mono">
              {productsReportsCount}
            </span>
            <span className="text-xs font-bold text-slate-500">موقف لحركة المنتجات</span>
          </div>
          <p className="text-[11px] text-purple-600/80 dark:text-purple-400/80 mt-1 font-semibold truncate">
            {adminReportsCount} إدارة و {factoriesReportsCount} معامل {stationsReportsCount > 0 ? `و ${stationsReportsCount} محطات` : ''}
          </p>
        </div>

        {/* د) بطاقة نسبة إدخال المواقف المقاسة (بدلاً من الجاهزية الثابتة 100%) */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md flex flex-col justify-between relative overflow-hidden">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">نسبة إدخال المواقف</span>
              <div className="flex items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  complianceData.overallPct >= 80 
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    : complianceData.overallPct >= 40
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                }`}>
                  {evaluationMeta.badgeText}
                </span>
                <div className="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-black">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className={`text-2xl sm:text-3xl font-black font-mono ${
                complianceData.overallPct >= 80 ? 'text-emerald-600 dark:text-emerald-400' :
                complianceData.overallPct >= 40 ? 'text-amber-600 dark:text-amber-400' :
                'text-rose-600 dark:text-rose-400'
              }`}>
                {complianceData.overallPct}%
              </span>
              <span className="text-xs font-bold text-slate-500">
                ({complianceData.totalCompleted} من {complianceData.totalApplicable} موقف)
              </span>
            </div>

            {/* شريط التقدم الفخم لنسبة الإدخال */}
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full mt-2.5 overflow-hidden">
              <div 
                className={`h-full transition-all duration-700 rounded-full ${
                  complianceData.overallPct >= 80 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' :
                  complianceData.overallPct >= 40 ? 'bg-gradient-to-r from-amber-500 to-yellow-400' :
                  complianceData.overallPct > 0 ? 'bg-gradient-to-r from-rose-500 to-orange-400' : 'bg-slate-300 dark:bg-slate-700'
                }`}
                style={{ width: `${complianceData.overallPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
            <span className="truncate">{evaluationMeta.label}</span>
            <span className="font-mono text-cyan-600 dark:text-cyan-400 font-bold shrink-0">
              {complianceData.overallPct === 100 ? 'مكتمل بنسبة 100%' : `${complianceData.totalApplicable - complianceData.totalCompleted} موقف شاغر`}
            </span>
          </div>
        </div>
      </div>

      {/* 3. شبكة بطاقات تصنيفات المواقف مع العداد البارز ونسبة إدخال كل تصنيف */}
      <div className={`grid grid-cols-2 md:grid-cols-2 ${isCentral ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3 sm:gap-6 justify-center items-stretch pt-2`}>
        {categories.filter((cat) => {
          if (isCentral && cat.id === 'stations') return false;
          return cat.reportsCount > 0;
        }).map((cat) => {
          if (!canViewTab(cat.permKey)) return null;

          return (
            <Link
              key={cat.id}
              href={`${baseHref}?tab=${cat.id}`}
              prefetch={true}
              className={`group relative p-5 sm:p-6 rounded-[2rem] border shadow-lg transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl overflow-hidden text-center flex flex-col justify-between items-center h-full bg-white border-slate-200 dark:bg-[#0a0f1c]/70 dark:border-slate-700/80 ${cat.hoverBorder}`}
            >
              {/* توهج خفيف للبطاقة */}
              <div className="absolute top-0 right-0 w-28 h-28 bg-cyan-500/5 rounded-full blur-2xl group-hover:bg-cyan-500/10 transition-colors pointer-events-none" />

              {/* بادج العداد العلوي ونسبة الإدخال */}
              <div className="w-full flex items-center justify-between mb-3 gap-2">
                <span className={`text-[11px] font-black px-2.5 py-1 rounded-full border shadow-sm ${cat.badgeBg}`}>
                  {cat.reportsCount} موقف رسمي
                </span>
                
                {/* نسبة إدخال التصنيف */}
                <span className={`text-[11px] font-black px-2 py-0.5 rounded-full border ${
                  cat.completionPct >= 80 ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' :
                  cat.completionPct >= 40 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' :
                  'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                }`}>
                  إدخال: {cat.completionPct}%
                </span>
              </div>

              {/* أيقونة التصنيف الفخمة */}
              <div className={`p-4 sm:p-5 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${cat.iconBoxBg}`}>
                {cat.icon}
              </div>

              {/* عنوان ووصف التصنيف */}
              <div className="flex-1 flex flex-col justify-center my-3">
                <h4 className="text-base sm:text-xl font-black leading-snug text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                  {cat.title}
                </h4>
                <p className="text-xs font-bold mt-2 text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {cat.desc}
                </p>
              </div>

              {/* شريط تقدم نسبة الإنجاز للتصنيف للشهر/الأسبوع السابق */}
              <div className="w-full my-2 px-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mb-1">
                  <span>مكتمل ({cat.completedCount} من {cat.reportsCount})</span>
                  <span className="font-mono font-black">{cat.completionPct}%</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      cat.completionPct >= 80 ? 'bg-emerald-500' :
                      cat.completionPct >= 40 ? 'bg-amber-500' :
                      cat.completionPct > 0 ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    style={{ width: `${cat.completionPct}%` }}
                  />
                </div>
              </div>

              {/* العداد السفلي التفصيلي للتصنيف مع رابط فتح */}
              <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-black text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <div className="flex items-center gap-1.5 truncate">
                  <BarChart3 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span className="truncate">{cat.bottomSummary}</span>
                </div>
                <span className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-0.5 shrink-0">
                  <span>فتح</span>
                  <ArrowLeft className="w-3 h-3 group-hover:-translate-x-1 transition-transform" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

    </div>
  );
}
