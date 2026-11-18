"use client";

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, X, ShieldCheck, Droplet, Factory, Zap, 
  ChevronLeft, CheckCircle2, Clock, AlertCircle, FileText, 
  Filter, Sparkles, ArrowLeft
} from 'lucide-react';
import { 
  BRANCH_REPORTS, CATEGORY_TITLES, DIVISION_PREFIXES, getReportDivisionPrefixes, 
  getCollectionName, matchesReportPeriod, getDivisionReportRows,
  getDefaultReportMonth, getDefaultWeeklyMonth, getDefaultWeeklyWeekNumber,
  type BranchReportConfig 
} from '@/lib/branchReports';

interface SmartReportDirectoryProps {
  records: Record<string, any[]>;
  selectedMonth: string;
  selectedWeek: number | string;
  theme: string;
  initialCategory?: string;
  initialDivision?: string | null;
}

export default function SmartReportDirectory({
  records,
  selectedMonth,
  selectedWeek,
  theme,
  initialCategory = 'all',
  initialDivision = null,
}: SmartReportDirectoryProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeDivisionFilter, setActiveDivisionFilter] = useState<string | null>(initialDivision);

  const isWeekly = (r: BranchReportConfig) => r.period === 'weekly';
  const weekId = `${selectedMonth}-W${selectedWeek}`;

  // Compute status for each report
  const reportStatuses = useMemo(() => {
    return BRANCH_REPORTS.map((report) => {
      let totalEntries = 0;
      const submittingDivisions: string[] = [];

      getReportDivisionPrefixes(report).forEach((prefix) => {
        const rows = getDivisionReportRows(records, prefix, report);
        const effectiveTargetMonth = (report.period === 'weekly' && selectedMonth === getDefaultReportMonth())
          ? getDefaultWeeklyMonth()
          : selectedMonth;
        const effectiveTargetWeek = report.period === 'weekly'
          ? (selectedWeek === 'all' && selectedMonth === getDefaultReportMonth() ? getDefaultWeeklyWeekNumber() : selectedWeek)
          : selectedWeek;
        const periodRows = rows.filter((r: any) => {
          return matchesReportPeriod(r, {
            periodType: report.period,
            targetMonth: effectiveTargetMonth,
            targetWeek: effectiveTargetWeek,
            reportKey: report.key
          });
        });

        if (periodRows.length > 0) {
          totalEntries += periodRows.length;
          submittingDivisions.push(prefix);
        }
      });

      return {
        report,
        totalEntries,
        submittingDivisions,
        divisionsCount: submittingDivisions.length,
        isFullySubmitted: submittingDivisions.length === getReportDivisionPrefixes(report).length,
      };
    });
  }, [records, selectedMonth, selectedWeek, weekId]);

  // Filter reports
  const filteredReports = useMemo(() => {
    return reportStatuses.filter(({ report, submittingDivisions }) => {
      // Category filter
      if (selectedCategory !== 'all' && report.category !== selectedCategory) {
        return false;
      }
      // Division filter
      if (activeDivisionFilter && !submittingDivisions.includes(activeDivisionFilter)) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = report.title.toLowerCase().includes(q);
        const matchSub = (report.subtitle || '').toLowerCase().includes(q);
        const matchCat = (CATEGORY_TITLES[report.category] || '').toLowerCase().includes(q);
        return matchTitle || matchSub || matchCat;
      }
      return true;
    });
  }, [reportStatuses, selectedCategory, activeDivisionFilter, searchQuery]);

  const categories = [
    { key: 'all', label: 'كافة المواقف', count: BRANCH_REPORTS.length, icon: Sparkles },
    { key: 'stations', label: 'محطات التعبئة والتوزيع', count: BRANCH_REPORTS.filter(r => r.category === 'stations').length, icon: Zap },
    { key: 'admin', label: 'الإدارة والأمن واللجان', count: BRANCH_REPORTS.filter(r => r.category === 'admin').length, icon: ShieldCheck },
    { key: 'products', label: 'حركة المنتجات والمبيعات', count: BRANCH_REPORTS.filter(r => r.category === 'products').length, icon: Droplet },
    { key: 'factories', label: 'المعامل ودوائر الدولة', count: BRANCH_REPORTS.filter(r => r.category === 'factories').length, icon: Factory },
  ];

  const getReportIcon = (cat: string) => {
    switch (cat) {
      case 'stations': return <Zap className="w-6 h-6 text-cyan-400" />;
      case 'admin': return <ShieldCheck className="w-6 h-6 text-emerald-400" />;
      case 'products': return <Droplet className="w-6 h-6 text-purple-400" />;
      case 'factories': return <Factory className="w-6 h-6 text-amber-400" />;
      default: return <FileText className="w-6 h-6 text-cyan-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Pills & Live Search Bar */}
      <div className={`p-4 sm:p-6 rounded-[2.5rem] border backdrop-blur-xl space-y-4 ${
        theme === 'dark' 
          ? 'bg-slate-900/60 border-slate-700/60' 
          : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {categories.map((c) => {
              const Icon = c.icon;
              const isActive = selectedCategory === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelectedCategory(c.key)}
                  className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 transition-all ${
                    isActive
                      ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/25 scale-[1.02]'
                      : theme === 'dark'
                      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 border border-slate-700/50'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{c.label}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                    isActive 
                      ? 'bg-white/20 text-white' 
                      : theme === 'dark' ? 'bg-slate-700 text-slate-400' : 'bg-slate-200 text-slate-500'
                  }`}>
                    {c.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في أسماء المواقف..."
              className={`w-full pr-10 pl-9 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border outline-none transition-all ${
                theme === 'dark'
                  ? 'bg-slate-800/80 border-slate-700 text-white placeholder-slate-400 focus:border-cyan-500'
                  : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-cyan-600'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Division Filter Indicator if applied */}
        {activeDivisionFilter && (
          <div className="flex items-center gap-2 text-xs font-bold pt-2 border-t border-slate-200/50 dark:border-slate-800">
            <span className="text-slate-400">تصفية حسب الشعبة النشطة:</span>
            <span className="px-2.5 py-1 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center gap-1.5 font-black">
              {activeDivisionFilter}
              <button onClick={() => setActiveDivisionFilter(null)} className="hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          </div>
        )}
      </div>

      {/* Grid of Report Cards */}
      {filteredReports.length === 0 ? (
        <div className={`p-12 rounded-[2.5rem] border text-center font-bold ${
          theme === 'dark' ? 'bg-slate-900/50 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
        }`}>
          لا توجد مواقف مطابقة لمعايير البحث الحالية
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredReports.map(({ report, totalEntries, submittingDivisions, divisionsCount, isFullySubmitted }) => {
            const periodLabel = isWeekly(report) ? 'أسبوعي' : 'شهري';

            return (
              <Link
                key={report.key}
                href={`/departments/fuel-reports?tab=iraq_master&report=${report.key}`}
                className={`group p-6 rounded-[2rem] border transition-all duration-300 backdrop-blur-xl relative overflow-hidden flex flex-col justify-between hover:-translate-y-1.5 ${
                  theme === 'dark'
                    ? 'bg-slate-900/70 border-slate-800 hover:border-cyan-500/50 hover:shadow-[0_10px_30px_rgba(6,182,212,0.15)] text-white'
                    : 'bg-white border-slate-200 hover:border-cyan-400 hover:shadow-xl text-slate-900'
                }`}
              >
                {/* Background ambient glow */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/10 blur-2xl rounded-full pointer-events-none group-hover:bg-cyan-500/20 transition-colors" />

                <div>
                  {/* Top Meta */}
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 group-hover:scale-110 transition-transform">
                      {getReportIcon(report.category)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-black px-2.5 py-1 rounded-xl border ${
                        isWeekly(report)
                          ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
                          : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                      }`}>
                        {periodLabel}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        {CATEGORY_TITLES[report.category] || report.category}
                      </span>
                    </div>
                  </div>

                  {/* Title & Subtitle */}
                  <h3 className="font-black text-base sm:text-lg leading-snug group-hover:text-cyan-400 transition-colors mb-2">
                    {report.title}
                  </h3>
                  {report.subtitle && (
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-4">
                      {report.subtitle}
                    </p>
                  )}
                </div>

                {/* Bottom Footer Info */}
                <div className="pt-4 border-t border-slate-200/50 dark:border-slate-800/80 mt-4 space-y-3">
                  {/* Divisions indicators */}
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-400">الشعب المسلمة:</span>
                    <div className="flex items-center gap-1 font-black">
                      <span className={isFullySubmitted ? 'text-emerald-400' : divisionsCount > 0 ? 'text-amber-400' : 'text-slate-400'}>
                        {getReportDivisionPrefixes(report).length === 1 ? (divisionsCount ? 'مُسلَّم' : 'غير مُسلَّم') : `${divisionsCount} / ${getReportDivisionPrefixes(report).length} شعب`}
                      </span>
                      {isFullySubmitted ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : divisionsCount > 0 ? (
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                      )}
                    </div>
                  </div>

                  {/* Entries count & Click CTA */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-mono font-bold text-slate-400">
                      {totalEntries > 0 ? `${totalEntries} قيد مسجل` : 'لا توجد قيود مسجلة'}
                    </span>
                    <span className="text-xs font-black text-cyan-500 group-hover:translate-x-[-4px] transition-transform flex items-center gap-1">
                      عرض الموقف الموحد <ArrowLeft className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
