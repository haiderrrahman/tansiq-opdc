"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { 
  FileSpreadsheet, FileDown, ShieldCheck, Droplet, Factory, Zap, 
  Layers, CheckCircle2, FileCheck2, ArrowLeft, BarChart3, Sparkles, ShieldAlert 
} from 'lucide-react';
import { getReportsByCategory, isUserAllowedReport } from '@/lib/branchReports';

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

  const userAdminCount = useMemo(() => getReportsByCategory('admin', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'admin')).length, [dbUser, tabPrefix]);
  const userProductsCount = useMemo(() => getReportsByCategory('products', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'products')).length, [dbUser, tabPrefix]);
  const userFactoriesCount = useMemo(() => getReportsByCategory('factories', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'factories')).length, [dbUser, tabPrefix]);
  const userStationsCount = useMemo(() => getReportsByCategory('stations', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'stations')).length, [dbUser, tabPrefix]);
  const userHseCount = useMemo(() => getReportsByCategory('hse', tabPrefix).filter(r => isUserAllowedReport(dbUser, r.key, 'hse')).length, [dbUser, tabPrefix]);
  const userTotalCount = isCentral
    ? (userAdminCount + userProductsCount + userFactoriesCount)
    : (userAdminCount + userProductsCount + userFactoriesCount + userStationsCount + (isWestern ? userHseCount : 0));

  const categories = [
    {
      id: 'admin',
      permKey: `${tabPrefix}_admin`,
      title: 'الإدارة والأمن',
      desc: 'اللجان، الجولات، المشاريع، الكوادر، والعمليات الإدارية',
      reportsCount: isRestricted ? userAdminCount : adminReportsCount,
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
      
      {/* 1. الشريط العلوي: العنوان وزر تحميل المواقف الفارغة */}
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
              متابعة وتدقيق وتصدير كافة المواقف التوزيعية مع عداد إجمالي للتصنيفات والتقارير
            </p>
          </div>
        </div>

        {canView && (
          <button 
            type="button"
            onClick={onDownloadAllEmpty} 
            className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-2.5 shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <FileDown className="w-5 h-5" />
            <span>تحميل المواقف الفارغة (Excel)</span>
          </button>
        )}
      </div>

      {/* 2. شريط العداد الإجمالي الشامل لكافة تصنيفات ومواقف الشعبة */}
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
              4
            </span>
            <span className="text-xs font-bold text-teal-600 dark:text-teal-400">تصنيفات رئيسية</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 font-semibold truncate">
            الإدارة، المنتجات، المعامل، المحطات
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
            + 7 إدارة و 6 معامل ومحطات
          </p>
        </div>

        {/* د) الجاهزية والنماذج */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-white/90 via-white/70 to-slate-50/50 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-slate-950/90 border border-slate-200 dark:border-slate-700/80 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">جاهزية النظام</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
              100%
            </span>
            <span className="text-xs font-bold text-slate-500">نماذج مؤتمتة</span>
          </div>
          <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1 font-semibold truncate">
            استيراد، تصدير Excel وإرفاق رسمي
          </p>
        </div>
      </div>

      {/* 3. شبكة بطاقات تصنيفات المواقف مع العداد البارز لكل تصنيف */}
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

              {/* بادج العداد العلوي */}
              <div className="w-full flex items-center justify-between mb-3">
                <span className={`text-[11px] font-black px-2.5 py-1 rounded-full border shadow-sm ${cat.badgeBg}`}>
                  {cat.reportsCount} موقف رسمي
                </span>
                <span className="text-[11px] font-bold text-slate-400 group-hover:text-cyan-500 transition-colors flex items-center gap-1">
                  <span>فتح</span>
                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" />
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

              {/* العداد السفلي التفصيلي للتصنيف */}
              <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-black text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span className="truncate">{cat.bottomSummary}</span>
              </div>
            </Link>
          );
        })}
      </div>

    </div>
  );
}
