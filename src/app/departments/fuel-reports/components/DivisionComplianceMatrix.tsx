"use client";

import React, { useState } from 'react';
import { 
  CheckCircle2, AlertCircle, Clock, ChevronDown, ChevronUp, 
  MapPin, ShieldAlert, Award, ArrowUpRight, Filter
} from 'lucide-react';
import { 
  BRANCH_REPORTS, DIVISION_LABELS, DIVISION_PREFIXES, 
  DIVISION_PROVINCES, getCollectionName, matchesReportPeriod, isMatchingBranch,
  getDivisionReportRows, getDefaultReportMonth, getDefaultWeeklyMonth, getDefaultWeeklyWeekNumber,
  type BranchReportConfig 
} from '@/lib/branchReports';

interface DivisionComplianceProps {
  records: Record<string, any[]>;
  selectedMonth: string;
  selectedWeek: number | string;
  theme: string;
  onSelectDivision?: (prefix: string) => void;
  onSelectReport?: (reportKey: string) => void;
}

export interface DivisionStat {
  prefix: string;
  label: string;
  provinces: string[];
  totalReports: number;
  completedReports: number;
  partialReports: number;
  missingReports: number;
  percent: number;
  status: 'complete' | 'partial' | 'empty';
  reportStatuses: {
    report: BranchReportConfig;
    submittedProvinces: string[];
    missingProvinces: string[];
    isComplete: boolean;
    hasAnyData: boolean;
    entriesCount: number;
  }[];
}

export function computeDivisionCompliance(
  records: Record<string, any[]>,
  selectedMonth: string,
  selectedWeek: number | string
): DivisionStat[] {
  const isWeekly = (r: BranchReportConfig) => r.period === 'weekly';
  const weekId = `${selectedMonth}-W${selectedWeek}`;

  return DIVISION_PREFIXES.map((prefix) => {
    const provinces = DIVISION_PROVINCES[prefix] || [];
    const label = DIVISION_LABELS[prefix];
    
    let completedCount = 0;
    let partialCount = 0;
    let missingCount = 0;

    // تصفية المواقف المعتمدة لكل شعبة بدقة (استبعاد المواقف الخاصة بالمنطقة الغربية أو الصحة والسلامة عن باقي الشعب)
    const applicableReports = BRANCH_REPORTS.filter((report) => {
      if (report.allowedDivisions && !report.allowedDivisions.includes(prefix as any)) {
        return false;
      }
      // شعبة بغداد / المركزية ليس لديها محطات أو كهرباء أو HSE
      if (prefix === 'central' && (report.category === 'stations' || report.category === 'electricity' || report.category === 'hse')) {
        return false;
      }
      return true;
    });

    const reportStatuses = applicableReports.map((report) => {
      const rows = getDivisionReportRows(records, prefix, report);
      const effectiveTargetMonth = (report.period === 'weekly' && selectedMonth === getDefaultReportMonth())
        ? getDefaultWeeklyMonth()
        : selectedMonth;
      const effectiveTargetWeek = report.period === 'weekly'
        ? (selectedWeek === 'all' && selectedMonth === getDefaultReportMonth() ? getDefaultWeeklyWeekNumber() : selectedWeek)
        : selectedWeek;
      
      const periodRows = rows.filter((row: any) => {
        return matchesReportPeriod(row, {
          periodType: report.period,
          targetMonth: effectiveTargetMonth,
          targetWeek: effectiveTargetWeek,
          reportKey: report.key
        });
      });

      const submittedProvinces: string[] = [];
      const missingProvinces: string[] = [];

      provinces.forEach((province) => {
        const hasEntry = periodRows.some((row: any) => {
          return isMatchingBranch(row.branch, province);
        });

        if (hasEntry) {
          submittedProvinces.push(province);
        } else {
          missingProvinces.push(province);
        }
      });

      const isComplete = submittedProvinces.length === provinces.length && provinces.length > 0;
      const hasAnyData = submittedProvinces.length > 0;

      if (isComplete) completedCount++;
      else if (hasAnyData) partialCount++;
      else missingCount++;

      return {
        report,
        submittedProvinces,
        missingProvinces,
        isComplete,
        hasAnyData,
        entriesCount: periodRows.length,
      };
    });

    const totalReports = applicableReports.length;
    const percent = totalReports > 0 ? Math.round((completedCount / totalReports) * 100) : 100;
    const status: 'complete' | 'partial' | 'empty' = 
      percent === 100 ? 'complete' : (completedCount > 0 || partialCount > 0) ? 'partial' : 'empty';

    return {
      prefix,
      label,
      provinces,
      totalReports,
      completedReports: completedCount,
      partialReports: partialCount,
      missingReports: missingCount,
      percent,
      status,
      reportStatuses,
    };
  });
}

export default function DivisionComplianceMatrix({
  records,
  selectedMonth,
  selectedWeek,
  theme,
  onSelectDivision,
  onSelectReport
}: DivisionComplianceProps) {
  const [expandedDivision, setExpandedDivision] = useState<string | null>(null);

  const stats = computeDivisionCompliance(records, selectedMonth, selectedWeek);
  const totalCompleted = stats.reduce((acc, s) => acc + s.completedReports, 0);
  const totalReportsPossible = stats.reduce((acc, s) => acc + s.totalReports, 0);
  const overallNationalPercent = totalReportsPossible > 0 ? Math.round((totalCompleted / totalReportsPossible) * 100) : 100;

  const divisionColorMap: Record<string, {
    border: string;
    bgGlow: string;
    bar: string;
    text: string;
    badge: string;
    accent: string;
  }> = {
    central: {
      border: 'border-cyan-500/30',
      bgGlow: 'from-cyan-500/10 to-transparent',
      bar: 'bg-gradient-to-r from-cyan-500 to-blue-500',
      text: 'text-cyan-400',
      badge: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
      accent: 'cyan'
    },
    south: {
      border: 'border-emerald-500/30',
      bgGlow: 'from-emerald-500/10 to-transparent',
      bar: 'bg-gradient-to-r from-emerald-500 to-teal-500',
      text: 'text-emerald-400',
      badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      accent: 'emerald'
    },
    middle: {
      border: 'border-purple-500/30',
      bgGlow: 'from-purple-500/10 to-transparent',
      bar: 'bg-gradient-to-r from-purple-500 to-indigo-500',
      text: 'text-purple-400',
      badge: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
      accent: 'purple'
    },
    western: {
      border: 'border-amber-500/30',
      bgGlow: 'from-amber-500/10 to-transparent',
      bar: 'bg-gradient-to-r from-amber-500 to-orange-500',
      text: 'text-amber-400',
      badge: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
      accent: 'amber'
    },
  };

  return (
    <div className="space-y-4">
      {/* Top Banner / Compliance Summary */}
      <div className={`p-4 sm:p-5 rounded-3xl border flex flex-col md:flex-row items-center justify-between gap-4 backdrop-blur-xl ${
        theme === 'dark' 
          ? 'bg-slate-900/60 border-slate-700/60 text-white' 
          : 'bg-white/80 border-slate-200 text-slate-900 shadow-sm'
      }`}>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-black text-lg sm:text-xl flex items-center gap-2">
              مؤشر اكتمال وجاهزية مواقف الشعب الأربعة
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-black ${
                overallNationalPercent >= 90 
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                  : overallNationalPercent >= 60 
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' 
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              }`}>
                الجاهزية الكلية: {overallNationalPercent}%
              </span>
            </h3>
            <p className="text-xs sm:text-sm font-bold text-slate-400 mt-0.5">
              متابعة تسليم واستلام المواقف الـ 14 من الشعب الأربعة (15 محافظة) للفترة المحددة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-bold">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>مكتمل ({stats.filter(s => s.status === 'complete').length})</span>
          </div>
          <div className="flex items-center gap-1.5 text-amber-400">
            <Clock className="w-4 h-4" />
            <span>قيد الإنجاز ({stats.filter(s => s.status === 'partial').length})</span>
          </div>
          <div className="flex items-center gap-1.5 text-rose-400">
            <AlertCircle className="w-4 h-4" />
            <span>متأخر ({stats.filter(s => s.status === 'empty').length})</span>
          </div>
        </div>
      </div>

      {/* 4 Division Compliance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((div) => {
          const colors = divisionColorMap[div.prefix] || divisionColorMap.central;
          const isExpanded = expandedDivision === div.prefix;

          return (
            <div
              key={div.prefix}
              className={`rounded-3xl border p-5 transition-all duration-300 backdrop-blur-xl relative overflow-hidden flex flex-col justify-between ${
                theme === 'dark'
                  ? `bg-slate-900/70 ${colors.border} hover:border-opacity-80 shadow-lg`
                  : `bg-white ${colors.border} hover:shadow-xl`
              }`}
            >
              {/* Subtle Ambient Light */}
              <div className={`absolute top-0 right-0 w-36 h-36 bg-gradient-to-br ${colors.bgGlow} blur-2xl pointer-events-none rounded-full`} />

              <div>
                {/* Header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h4 className="font-black text-base sm:text-lg leading-tight text-slate-900 dark:text-white">
                      {div.label}
                    </h4>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {div.provinces.map((prov) => (
                        <span
                          key={prov}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        >
                          {prov}
                        </span>
                      ))}
                    </div>
                  </div>

                  <span className={`text-[11px] font-black px-2.5 py-1 rounded-xl border whitespace-nowrap ${
                    div.percent === 100
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      : div.percent > 0
                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                  }`}>
                    {div.percent === 100 ? 'مكتمل 100%' : div.percent > 0 ? `${div.percent}% منجز` : 'لم يبدأ'}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mt-4 mb-3">
                  <div className="flex justify-between text-xs font-black mb-1">
                    <span className="text-slate-400">اكتمال المواقف:</span>
                    <span className={colors.text}>
                      {div.completedReports} / {div.totalReports} موقفاً
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${colors.bar}`}
                      style={{ width: `${Math.max(div.percent, 3)}%` }}
                    />
                  </div>
                </div>

                {/* Metrics Breakdown */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs py-2 border-t border-slate-200/50 dark:border-slate-800">
                  <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-500 font-bold">
                    <div className="text-[10px] opacity-75">مكتمل</div>
                    <div className="font-black text-sm">{div.completedReports}</div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-500 font-bold">
                    <div className="text-[10px] opacity-75">جزئي</div>
                    <div className="font-black text-sm">{div.partialReports}</div>
                  </div>
                  <div className="p-1.5 rounded-xl bg-rose-500/10 text-rose-500 font-bold">
                    <div className="text-[10px] opacity-75">متبقي</div>
                    <div className="font-black text-sm">{div.missingReports}</div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200/50 dark:border-slate-800 flex items-center justify-between gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setExpandedDivision(isExpanded ? null : div.prefix)}
                  className="text-xs font-black flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
                >
                  {isExpanded ? (
                    <>إخفاء التفاصيل <ChevronUp className="w-3.5 h-3.5" /></>
                  ) : (
                    <>كشف المواقف المتأخرة <ChevronDown className="w-3.5 h-3.5" /></>
                  )}
                </button>

                {onSelectDivision && (
                  <button
                    type="button"
                    onClick={() => onSelectDivision(div.prefix)}
                    className={`text-xs font-black px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1 ${colors.badge}`}
                  >
                    تصفية <Filter className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Collapsible Report Details */}
              {isExpanded && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  <div className="text-[11px] font-black text-slate-400 mb-1">
                    حالة المواقف الـ 14 بالتفصيل:
                  </div>
                  {div.reportStatuses.map(({ report, isComplete, hasAnyData, entriesCount, missingProvinces }) => (
                    <div
                      key={report.key}
                      onClick={() => onSelectReport?.(report.key)}
                      className={`text-xs p-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-all ${
                        isComplete
                          ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                          : hasAnyData
                          ? 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                          : 'bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {isComplete ? (
                          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 text-emerald-400" />
                        ) : hasAnyData ? (
                          <Clock className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 text-rose-400" />
                        )}
                        <span className="truncate font-bold">{report.title}</span>
                      </div>
                      <span className="text-[10px] font-mono whitespace-nowrap font-black">
                        {isComplete ? 'مكتمل' : hasAnyData ? `${entriesCount} قيد` : 'لم يسجل'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
