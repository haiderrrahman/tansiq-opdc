"use client";

import React, { useMemo } from 'react';
import { 
  BarChart3, Sparkles, Printer, Download, CheckCircle2, 
  AlertCircle, TrendingUp, TrendingDown, Fuel, Building, 
  CreditCard, Droplet, Factory, ShieldCheck, MapPin
} from 'lucide-react';
import { 
  DIVISION_LABELS, DIVISION_PREFIXES, DIVISION_PROVINCES, 
  getCollectionName, REPORTS_BY_KEY, matchesReportPeriod, getDivisionReportRows,
  getDefaultReportMonth, getDefaultWeeklyMonth, getDefaultWeeklyWeekNumber
} from '@/lib/branchReports';
import { computeDivisionCompliance } from './DivisionComplianceMatrix';

interface CrossDivisionMatrixProps {
  records: Record<string, any[]>;
  selectedMonth: string;
  selectedWeek: number | string;
  theme: string;
}

export default function CrossDivisionMatrix({
  records,
  selectedMonth,
  selectedWeek,
  theme,
}: CrossDivisionMatrixProps) {
  const weekId = `${selectedMonth}-W${selectedWeek}`;
  const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;

  const compliance = useMemo(
    () => computeDivisionCompliance(records, selectedMonth, selectedWeek),
    [records, selectedMonth, selectedWeek]
  );

  // Compute detailed figures for each division
  const matrixData = useMemo(() => {
    const weeklyRep = REPORTS_BY_KEY['weekly_quantities'];
    const posReps = [REPORTS_BY_KEY['pos_sales_monthly'], REPORTS_BY_KEY['pos_sales_private_monthly']].filter(Boolean);
    const lpgCylRep = REPORTS_BY_KEY['lpg_cylinders_sales_monthly'];
    const factRep = REPORTS_BY_KEY['factories_monthly'];

    const divData: Record<string, {
      totalFuel: number;
      benzene: number;
      whiteOil: number;
      gasOil: number;
      lpg: number;
      govStations: number;
      privStations: number;
      totalStations: number;
      posSales: number;
      cylinders: number;
      factories: number;
    }> = {};

    DIVISION_PREFIXES.forEach((p) => {
      divData[p] = {
        totalFuel: 0,
        benzene: 0,
        whiteOil: 0,
        gasOil: 0,
        lpg: 0,
        govStations: 0,
        privStations: 0,
        totalStations: 0,
        posSales: 0,
        cylinders: 0,
        factories: 0,
      };
    });

    // 1. Weekly Fuel & Stations
    if (weeklyRep) {
      const effectiveWeeklyMonth = selectedMonth === getDefaultReportMonth() ? getDefaultWeeklyMonth() : selectedMonth;
      const effectiveWeeklyWeek = selectedWeek === 'all' && selectedMonth === getDefaultReportMonth() ? getDefaultWeeklyWeekNumber() : selectedWeek;
      DIVISION_PREFIXES.forEach((prefix) => {
        const rows = getDivisionReportRows(records, prefix, weeklyRep);
        const periodRows = rows.filter((r: any) =>
          matchesReportPeriod(r, {
            periodType: 'weekly',
            targetMonth: effectiveWeeklyMonth,
            targetWeek: effectiveWeeklyWeek,
            reportKey: weeklyRep.key
          })
        );

        const seenBranches = new Set<string>();

        periodRows.forEach((r: any) => {
          const branchName = String(r.branch || '').trim();
          const prod = String(r.product || '').trim();
          if (!branchName || branchName === 'المجموع الكلي للشعب') return;

          if (!seenBranches.has(branchName)) {
            seenBranches.add(branchName);
            const gov = toNumber(r.govStations);
            const priv = toNumber(r.privateStations);
            divData[prefix].govStations += gov;
            divData[prefix].privStations += priv;
            divData[prefix].totalStations += (gov + priv);
          }

          if (prod && !prod.includes('مجموع') && prod !== '—') {
            const wQ = toNumber(r.weeklyQty);
            divData[prefix].totalFuel += wQ;

            if (prod.includes('بنزين') || prod === 'سوبر' || prod === 'محسن' || prod === 'عادي' || prod === 'ممتاز') {
              divData[prefix].benzene += wQ;
            } else if (prod.includes('نفط')) {
              divData[prefix].whiteOil += wQ;
            } else if (prod.includes('زيت الغاز') || prod.includes('كاز')) {
              divData[prefix].gasOil += wQ;
            } else if (prod.includes('غاز') || prod.includes('LPG')) {
              divData[prefix].lpg += wQ;
            }
          }
        });
      });
    }

    // 2. POS (الحكومي + الأهلي)
    posReps.forEach((posRep) => {
      if (!posRep) return;
      DIVISION_PREFIXES.forEach((prefix) => {
        const rows = getDivisionReportRows(records, prefix, posRep);
        const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: posRep.key }));
        periodRows.forEach((r: any) => {
          divData[prefix].posSales += toNumber(r.posSales);
        });
      });
    });

    // 3. LPG Cylinders
    if (lpgCylRep) {
      DIVISION_PREFIXES.forEach((prefix) => {
        const rows = getDivisionReportRows(records, prefix, lpgCylRep);
        const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: lpgCylRep.key }));
        periodRows.forEach((r: any) => {
          divData[prefix].cylinders += toNumber(r.equippedCylinders);
        });
      });
    }

    // 4. Factories
    if (factRep) {
      DIVISION_PREFIXES.forEach((prefix) => {
        const rows = getDivisionReportRows(records, prefix, factRep);
        const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: factRep.key }));
        periodRows.forEach((r: any) => {
          divData[prefix].factories += toNumber(r.equippedAsphaltFactories) + toNumber(r.equippedGypsumFactories) + toNumber(r.equippedBrickFactories);
        });
      });
    }

    // Compute Grand Totals
    const grand = {
      totalFuel: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].totalFuel, 0),
      benzene: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].benzene, 0),
      whiteOil: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].whiteOil, 0),
      gasOil: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].gasOil, 0),
      lpg: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].lpg, 0),
      govStations: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].govStations, 0),
      privStations: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].privStations, 0),
      totalStations: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].totalStations, 0),
      posSales: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].posSales, 0),
      cylinders: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].cylinders, 0),
      factories: DIVISION_PREFIXES.reduce((a, p) => a + divData[p].factories, 0),
    };

    return { divData, grand };
  }, [records, selectedMonth, selectedWeek, weekId]);

  const rows = [
    { label: 'إجمالي كميات الوقود المجهزة (لتر/أسبوع)', key: 'totalFuel', isVolume: true, icon: Fuel, highlight: true },
    { label: 'كميات البنزين المجهزة بأنواعه (لتر)', key: 'benzene', isVolume: true },
    { label: 'كميات النفط الأبيض المجهزة (لتر)', key: 'whiteOil', isVolume: true },
    { label: 'كميات زيت الغاز المجهزة (لتر)', key: 'gasOil', isVolume: true },
    { label: 'كميات الغاز السائل السائبة (لتر)', key: 'lpg', isVolume: true },
    { label: 'محطات التعبئة الحكومية', key: 'govStations', isCount: true, icon: Building },
    { label: 'محطات التعبئة الأهلية / المشيدة', key: 'privStations', isCount: true },
    { label: 'إجمالي المحطات العاملة', key: 'totalStations', isCount: true, highlight: true },
    { label: 'مبيعات ومقبوضات الدفع الإلكتروني POS (دينار)', key: 'posSales', isCurrency: true, icon: CreditCard },
    { label: 'أسطوانات الغاز السائل المجهزة', key: 'cylinders', isCount: true, icon: Droplet },
    { label: 'المعامل المجهزة (إسفلت + جص + طابوق)', key: 'factories', isCount: true, icon: Factory },
  ];

  const printMatrix = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Strategic Executive Insights Banner */}
      <div className={`p-6 sm:p-8 rounded-[2.5rem] border backdrop-blur-xl relative overflow-hidden ${
        theme === 'dark' 
          ? 'bg-gradient-to-br from-indigo-950/40 via-slate-900/60 to-slate-900/80 border-indigo-500/30 text-white shadow-xl' 
          : 'bg-gradient-to-br from-indigo-50/70 to-white border-indigo-200 text-slate-900 shadow-md'
      }`}>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/40">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black">
                الملخص التحليلي المقارن للشعب الأربعة
              </h2>
              <p className="text-xs sm:text-sm font-bold text-slate-400 mt-0.5">
                مقارنة قيادية شاملة تعكس التوزيع والأنشطة والجاهزية على مستوى العراق
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 no-print">
            <button
              onClick={printMatrix}
              className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-lg transition-all"
            >
              <Printer className="w-4 h-4" /> طباعة المقارنة
            </button>
          </div>
        </div>

        {/* 4 Cards Summary of Division Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          {DIVISION_PREFIXES.map((prefix) => {
            const label = DIVISION_LABELS[prefix];
            const data = matrixData.divData[prefix];
            const comp = compliance.find((c) => c.prefix === prefix);
            const share = matrixData.grand.totalFuel > 0 
              ? ((data.totalFuel / matrixData.grand.totalFuel) * 100).toFixed(1) 
              : '0';

            return (
              <div
                key={prefix}
                className="p-4 rounded-2xl bg-slate-900/40 dark:bg-slate-800/40 border border-white/5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm text-cyan-400">{label}</span>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${
                    comp?.percent === 100
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}>
                    جاهزية {comp?.percent || 0}%
                  </span>
                </div>
                <div className="text-xl font-black font-mono">
                  {data.totalFuel > 0 ? data.totalFuel.toLocaleString() : '0'}
                  <span className="text-xs text-slate-400 font-bold mr-1">لتر</span>
                </div>
                <div className="text-xs text-slate-400 font-bold flex justify-between">
                  <span>الحصة الكلية: <b className="text-white">{share}%</b></span>
                  <span>المحطات: <b className="text-white">{data.totalStations}</b></span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Head-to-Head Comparative Table */}
      <div className={`rounded-[2.5rem] border backdrop-blur-xl shadow-2xl overflow-hidden ${
        theme === 'dark' 
          ? 'bg-slate-900/70 border-slate-700/60 text-white' 
          : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div className="p-6 border-b border-slate-200/50 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-500" />
            <h3 className="font-black text-lg">جدول المقارنة المباشرة (Head-to-Head Matrix)</h3>
          </div>
          <span className="text-xs font-mono font-bold text-slate-400">
            فترة التقرير: {selectedMonth}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs sm:text-sm">
            <thead>
              <tr className={theme === 'dark' ? 'bg-slate-800/80 text-slate-300' : 'bg-slate-100 text-slate-700'}>
                <th className="p-4 text-right pr-6 font-black w-1/4">المؤشر / البيان الموحد</th>
                <th className="p-4 font-black text-cyan-400">شعبة المركز (بغداد)</th>
                <th className="p-4 font-black text-emerald-400">شعبة متابعة الجنوبية</th>
                <th className="p-4 font-black text-purple-400">شعبة الفرات الأوسط</th>
                <th className="p-4 font-black text-amber-400">شعبة متابعة الغربية</th>
                <th className="p-4 font-black bg-cyan-600/10 text-cyan-300">الموقف الكلي للشعب</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800">
              {rows.map((row) => {
                const grandVal = (matrixData.grand as any)[row.key];
                return (
                  <tr
                    key={row.key}
                    className={`transition-colors ${
                      row.highlight
                        ? theme === 'dark'
                          ? 'bg-cyan-950/20 font-black'
                          : 'bg-cyan-50/50 font-black'
                        : theme === 'dark'
                        ? 'hover:bg-slate-800/40'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="p-3.5 text-right pr-6 font-bold flex items-center gap-2">
                      {row.icon && <row.icon className="w-4 h-4 text-slate-400 flex-shrink-0" />}
                      <span>{row.label}</span>
                    </td>
                    {DIVISION_PREFIXES.map((prefix) => {
                      const val = (matrixData.divData[prefix] as any)[row.key];
                      return (
                        <td key={prefix} className="p-3.5 font-mono font-bold">
                          {val > 0 ? val.toLocaleString() : '—'}
                        </td>
                      );
                    })}
                    <td className="p-3.5 font-mono font-black text-cyan-400 bg-cyan-600/5">
                      {grandVal > 0 ? grandVal.toLocaleString() : '—'}
                    </td>
                  </tr>
                );
              })}

              {/* Compliance Row */}
              <tr className={theme === 'dark' ? 'bg-slate-800/40 font-black' : 'bg-slate-100/60 font-black'}>
                <td className="p-4 text-right pr-6 font-black text-slate-400">
                  نسبة اكتمال المواقف الرسمية (%)
                </td>
                {DIVISION_PREFIXES.map((prefix) => {
                  const comp = compliance.find((c) => c.prefix === prefix);
                  const pct = comp?.percent || 0;
                  return (
                    <td key={prefix} className="p-4">
                      <span className={`px-2.5 py-1 rounded-xl font-mono text-xs font-black ${
                        pct === 100 
                          ? 'bg-emerald-500/20 text-emerald-400' 
                          : pct >= 50 
                          ? 'bg-amber-500/20 text-amber-400' 
                          : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {pct}%
                      </span>
                    </td>
                  );
                })}
                <td className="p-4 bg-cyan-600/10 text-cyan-300 font-mono text-sm font-black">
                  {(() => {
                    const totCompleted = compliance.reduce((a, c) => a + c.completedReports, 0);
                    const totPossible = compliance.reduce((a, c) => a + c.totalReports, 0);
                    return totPossible > 0 ? Math.round((totCompleted / totPossible) * 100) : 100;
                  })()}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
