"use client";

import React, { useMemo } from 'react';
import { 
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend 
} from 'recharts';
import { 
  BarChart3, PieChart as PieIcon, TrendingUp, TrendingDown, 
  MapPin, Award, Activity 
} from 'lucide-react';
import { 
  DIVISION_LABELS, DIVISION_PREFIXES, DIVISION_PROVINCES, 
  getCollectionName, REPORTS_BY_KEY, matchesReportPeriod, getDivisionReportRows 
} from '@/lib/branchReports';

interface NationalChartsProps {
  records: Record<string, any[]>;
  selectedMonth: string;
  selectedWeek: number | string;
  theme: string;
}

const SHORT_DIVISION_LABELS: Record<string, string> = {
  central: 'المركزية وبغداد',
  middle: 'الفرات الأوسط',
  south: 'الجنوبية وواسط',
  western: 'الغربية وكركوك وديالى',
};

const COMPACT_AXIS_LABELS: Record<string, string> = {
  central: 'المركزية وبغداد',
  middle: 'الفرات الأوسط',
  south: 'الجنوبية وواسط',
  western: 'الغربية وكركوك',
};

function formatCompactLiters(val: number): string {
  if (!val) return '0';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString();
}

export function computeNationalChartData(
  records: Record<string, any[]>,
  selectedMonth: string,
  selectedWeek: number | string
) {
  const weekId = `${selectedMonth}-W${selectedWeek}`;
  const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;
  const weeklyRep = REPORTS_BY_KEY['weekly_quantities'];

  const divisionTotals: Record<string, {
    name: string;
    prefix: string;
    totalQty: number;
    prevQty: number;
    govStations: number;
    privStations: number;
    branches: { name: string; qty: number; stations: number }[];
  }> = {};

  DIVISION_PREFIXES.forEach((prefix) => {
    divisionTotals[prefix] = {
      name: DIVISION_LABELS[prefix],
      prefix,
      totalQty: 0,
      prevQty: 0,
      govStations: 0,
      privStations: 0,
      branches: [],
    };
  });

  const branchMap = new Map<string, { name: string; division: string; qty: number; stations: number }>();

  if (weeklyRep) {
    DIVISION_PREFIXES.forEach((prefix) => {
      const rows = getDivisionReportRows(records, prefix, weeklyRep);
      const periodRows = rows.filter((r: any) =>
        matchesReportPeriod(r, {
          periodType: 'weekly',
          targetMonth: selectedMonth,
          targetWeek: selectedWeek,
          reportKey: weeklyRep.key
        })
      );

      const branchStationsSeen = new Set<string>();

      periodRows.forEach((r: any) => {
        const branchName = String(r.branch || '').trim();
        const prod = String(r.product || '').trim();
        if (!branchName || branchName === 'المجموع الكلي للشعب') return;

        if (!branchStationsSeen.has(branchName)) {
          branchStationsSeen.add(branchName);
          const gov = toNumber(r.govStations);
          const priv = toNumber(r.privateStations);
          divisionTotals[prefix].govStations += gov;
          divisionTotals[prefix].privStations += priv;

          if (!branchMap.has(branchName)) {
            branchMap.set(branchName, { name: branchName, division: DIVISION_LABELS[prefix], qty: 0, stations: gov + priv });
          } else {
            branchMap.get(branchName)!.stations = Math.max(branchMap.get(branchName)!.stations, gov + priv);
          }
        }

        if (prod && !prod.includes('مجموع') && prod !== '—') {
          const wQ = toNumber(r.weeklyQty);
          const pQ = toNumber(r.previousWeekQty);
          divisionTotals[prefix].totalQty += wQ;
          divisionTotals[prefix].prevQty += pQ;

          if (!branchMap.has(branchName)) {
            branchMap.set(branchName, { name: branchName, division: DIVISION_LABELS[prefix], qty: wQ, stations: 0 });
          } else {
            branchMap.get(branchName)!.qty += wQ;
          }
        }
      });
    });
  }

  // Division Share Pie Data
  const divisionColors: Record<string, string> = {
    central: '#06b6d4', // Cyan
    south: '#10b981',   // Emerald
    middle: '#8b5cf6',  // Purple
    western: '#c9951a', // Amber
  };

  const pieData = DIVISION_PREFIXES.map((prefix) => ({
    prefix,
    name: SHORT_DIVISION_LABELS[prefix] || DIVISION_LABELS[prefix].replace('شعبة متابعة ', '').replace('شعبة المتابعة ', ''),
    fullName: DIVISION_LABELS[prefix],
    value: divisionTotals[prefix].totalQty,
    prevValue: divisionTotals[prefix].prevQty,
    color: divisionColors[prefix] || '#0ea5e9',
    stations: divisionTotals[prefix].govStations + divisionTotals[prefix].privStations,
  }));

  const totalNationalQty = pieData.reduce((acc, d) => acc + d.value, 0);

  // Bar Data
  const barData = DIVISION_PREFIXES.map((prefix) => {
    const curr = divisionTotals[prefix].totalQty;
    const prev = divisionTotals[prefix].prevQty;
    const diffPct = prev > 0 ? Number((((curr - prev) / prev) * 100).toFixed(1)) : 0;
    return {
      prefix,
      name: COMPACT_AXIS_LABELS[prefix] || SHORT_DIVISION_LABELS[prefix] || DIVISION_LABELS[prefix],
      shortName: SHORT_DIVISION_LABELS[prefix] || DIVISION_LABELS[prefix],
      color: divisionColors[prefix] || '#06b6d4',
      diffPct,
      'الأسبوع الحالي': curr,
      'الأسبوع السابق': prev,
      'المحطات العاملة': divisionTotals[prefix].govStations + divisionTotals[prefix].privStations,
    };
  });

  // Top & Bottom Provinces
  const allProvinces = Array.from(branchMap.values()).filter((p) => p.qty > 0);
  allProvinces.sort((a, b) => b.qty - a.qty);

  const topProvinces = allProvinces.slice(0, 5);
  const lowestProvinces = allProvinces.slice(-5).reverse();

  return {
    pieData,
    barData,
    totalNationalQty,
    topProvinces,
    lowestProvinces,
  };
}

export default function NationalCharts({
  records,
  selectedMonth,
  selectedWeek,
  theme
}: NationalChartsProps) {
  const chartData = useMemo(
    () => computeNationalChartData(records, selectedMonth, selectedWeek),
    [records, selectedMonth, selectedWeek]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 1. Divisional Share Donut Chart */}
        <div className={`p-5 sm:p-6 rounded-3xl border backdrop-blur-xl relative flex flex-col justify-between ${
          theme === 'dark'
            ? 'bg-slate-900/70 border-slate-700/60 shadow-xl text-white'
            : 'bg-white border-slate-200 shadow-lg text-slate-900'
        }`}>
          <div className="flex items-start justify-between gap-3 mb-4 border-b border-slate-200/50 dark:border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <PieIcon className="w-5 h-5 text-cyan-400 shrink-0" />
                <h3 className="font-black text-base sm:text-lg">الحصة التوزيعية للشعب الأربعة</h3>
              </div>
              <p className="text-xs font-bold text-slate-400 mt-1">
                نسبة وكمية تجهيز الوقود الأسبوعي لكل شعبة من المجموع الوطني
              </p>
            </div>
            <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-400 shrink-0">
              لتر / أسبوع
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center my-auto">
            {/* Donut */}
            <div className="sm:col-span-5 h-56 w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData.pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={88}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {chartData.pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke={theme === 'dark' ? '#0f172a' : '#fff'} strokeWidth={3} />
                    ))}
                  </Pie>
                  <Tooltip
                    wrapperStyle={{ zIndex: 40 }}
                    formatter={(val: any, _name: any, item: any) => [
                      `${Number(val).toLocaleString()} لتر`,
                      item?.payload?.name || 'الكمية',
                    ]}
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#0f172af5' : '#fffffffa',
                      borderRadius: '14px',
                      border: '1px solid #334155',
                      fontWeight: 'bold',
                      fontSize: '12px',
                      direction: 'rtl',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                <span className="text-[10px] font-bold text-slate-400">إجمالي التجهيز</span>
                <span className="text-xl font-black font-mono text-cyan-400 leading-tight mt-0.5" dir="ltr">
                  {formatCompactLiters(chartData.totalNationalQty)}
                </span>
                <span className="text-[10px] text-slate-500 font-bold">لتر / أسبوع</span>
              </div>
            </div>

            {/* Full readable legend rows (never truncated) */}
            <div className="sm:col-span-7 space-y-2.5">
              {chartData.pieData.map((d) => {
                const pct = chartData.totalNationalQty > 0
                  ? ((d.value / chartData.totalNationalQty) * 100).toFixed(1)
                  : '0.0';
                return (
                  <div
                    key={d.prefix}
                    className={`p-3 rounded-2xl border ${
                      theme === 'dark'
                        ? 'bg-slate-800/50 border-slate-700/60'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                        <span className="text-slate-900 dark:text-white leading-snug">{d.name}</span>
                      </div>
                      <span className="font-mono font-black shrink-0" style={{ color: d.color }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700/70 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(Math.max(Number(pct), d.value > 0 ? 3 : 0), 100)}%`,
                            backgroundColor: d.color,
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                        {d.value > 0 ? `${d.value.toLocaleString()} لتر` : 'لا توجد بيانات'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. Divisional Comparison Bar Chart */}
        <div className={`p-5 sm:p-6 rounded-3xl border backdrop-blur-xl relative flex flex-col justify-between ${
          theme === 'dark'
            ? 'bg-slate-900/70 border-slate-700/60 shadow-xl text-white'
            : 'bg-white border-slate-200 shadow-lg text-slate-900'
        }`}>
          <div className="flex items-start justify-between gap-3 mb-4 border-b border-slate-200/50 dark:border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-400 shrink-0" />
                <h3 className="font-black text-base sm:text-lg">مقارنة التجهيز الأسبوعي</h3>
              </div>
              <p className="text-xs font-bold text-slate-400 mt-1">
                الأسبوع الحالي مقارنةً بالأسبوع السابق لكل شعبة
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold shrink-0">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" />
                الحالي
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-500/70 inline-block" />
                السابق
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData.barData} margin={{ top: 12, right: 8, left: 4, bottom: 8 }} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#ffffff12' : '#00000012'} />
                <XAxis
                  dataKey="name"
                  interval={0}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: theme === 'dark' ? '#cbd5e1' : '#334155', fontSize: 11, fontWeight: 800 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={42}
                  tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 'bold' }}
                  tickFormatter={(v) => formatCompactLiters(Number(v))}
                />
                <Tooltip
                  wrapperStyle={{ zIndex: 40 }}
                  formatter={(val: any, name: any) => [`${Number(val).toLocaleString()} لتر`, name]}
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#0f172af5' : '#fffffffa',
                    borderRadius: '14px',
                    border: '1px solid #334155',
                    fontWeight: 'bold',
                    fontSize: '12px',
                    direction: 'rtl',
                  }}
                />
                <Bar dataKey="الأسبوع الحالي" fill="#06b6d4" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="الأسبوع السابق" fill="#64748b" radius={[6, 6, 0, 0]} opacity={0.65} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Direct readable comparison strips (no hover needed on tablets) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4 mt-2 border-t border-slate-200/50 dark:border-slate-800">
            {chartData.barData.map((row) => {
              const curr = Number(row['الأسبوع الحالي'] || 0);
              const prev = Number(row['الأسبوع السابق'] || 0);
              const isUp = row.diffPct >= 0;
              return (
                <div
                  key={row.prefix}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                    theme === 'dark'
                      ? 'bg-slate-800/45 border-slate-700/60'
                      : 'bg-slate-50 border-slate-200/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-black text-slate-900 dark:text-white truncate">{row.shortName}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5" dir="ltr">
                      {formatCompactLiters(curr)} <span className="text-slate-500">/ {formatCompactLiters(prev)}</span>
                    </div>
                  </div>
                  <span
                    dir="ltr"
                    className={`px-2 py-0.5 rounded-lg font-mono font-black text-[11px] shrink-0 ${
                      prev === 0
                        ? 'bg-slate-500/15 text-slate-400'
                        : isUp
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {prev === 0 ? '—' : `${isUp ? '+' : ''}${row.diffPct}%`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Top & Lowest Provinces Ranking (Clean 2-column horizontal strip) */}
      {(chartData.topProvinces.length > 0 || chartData.lowestProvinces.length > 0) && (
        <div className={`p-5 sm:p-6 rounded-3xl border backdrop-blur-xl ${
          theme === 'dark'
            ? 'bg-slate-900/70 border-slate-700/60 shadow-xl text-white'
            : 'bg-white border-slate-200 shadow-lg text-slate-900'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-200/50 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-400" />
              <h3 className="font-black text-base sm:text-lg">الترتيب الوطني للمحافظات حسب حجم التجهيز</h3>
            </div>
            <span className="text-xs font-bold text-slate-400">
              الأعلى والأقل تجهيزاً للفترة المحددة
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Top 3 */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400 mb-2">
                <TrendingUp className="w-4 h-4" />
                <span>الأعلى تجهيزاً</span>
              </div>
              {chartData.topProvinces.slice(0, 3).map((prov, idx) => (
                <div key={prov.name} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                  <div className="flex items-center gap-2 font-bold min-w-0">
                    <span className="w-5 h-5 rounded-full bg-emerald-500 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-slate-900 dark:text-white font-black truncate">{prov.name}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">({prov.stations} محطة)</span>
                  </div>
                  <span className="font-mono font-black text-emerald-400 shrink-0">
                    {prov.qty.toLocaleString()} لتر
                  </span>
                </div>
              ))}
            </div>

            {/* Lowest 3 */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-rose-400 mb-2">
                <TrendingDown className="w-4 h-4" />
                <span>الأقل تجهيزاً</span>
              </div>
              {chartData.lowestProvinces.slice(0, 3).map((prov) => (
                <div key={prov.name} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs">
                  <div className="flex items-center gap-2 font-bold min-w-0">
                    <span className="w-5 h-5 rounded-full bg-rose-500 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                      -
                    </span>
                    <span className="text-slate-900 dark:text-white font-black truncate">{prov.name}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">({prov.stations} محطة)</span>
                  </div>
                  <span className="font-mono font-black text-rose-400 shrink-0">
                    {prov.qty.toLocaleString()} لتر
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
