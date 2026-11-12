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
    name: DIVISION_LABELS[prefix].replace('شعبة متابعة ', '').replace('شعبة المتابعة ', ''),
    fullName: DIVISION_LABELS[prefix],
    value: divisionTotals[prefix].totalQty,
    color: divisionColors[prefix] || '#0ea5e9',
    stations: divisionTotals[prefix].govStations + divisionTotals[prefix].privStations,
  }));

  const totalNationalQty = pieData.reduce((acc, d) => acc + d.value, 0);

  // Bar Data
  const barData = DIVISION_PREFIXES.map((prefix) => ({
    name: DIVISION_LABELS[prefix].replace('شعبة متابعة ', '').replace('شعبة المتابعة ', ''),
    'الكمية الحالية': divisionTotals[prefix].totalQty,
    'الأسبوع السابق': divisionTotals[prefix].prevQty,
    'المحطات العاملة': divisionTotals[prefix].govStations + divisionTotals[prefix].privStations,
  }));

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
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 1. Divisional Share Donut Chart */}
      <div className={`p-6 rounded-[2.5rem] border backdrop-blur-xl relative overflow-hidden flex flex-col justify-between ${
        theme === 'dark' 
          ? 'bg-slate-900/70 border-slate-700/60 shadow-xl text-white' 
          : 'bg-white border-slate-200 shadow-lg text-slate-900'
      }`}>
        <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <PieIcon className="w-5 h-5 text-cyan-400" />
            <h3 className="font-black text-lg">الحصة التوزيعية للشعب الأربعة</h3>
          </div>
          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-cyan-500/10 text-cyan-400">
            توزيع وقود
          </span>
        </div>

        <div className="h-64 w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData.pieData}
                cx="50%"
                cy="50%"
                innerRadius={65}
                outerRadius={95}
                paddingAngle={4}
                dataKey="value"
              >
                {chartData.pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} stroke={theme === 'dark' ? '#12201a' : '#fff'} strokeWidth={3} />
                ))}
              </Pie>
              <Tooltip
                formatter={(val: any) => [`${Number(val).toLocaleString()} لتر`, 'الكمية']}
                contentStyle={{
                  backgroundColor: theme === 'dark' ? '#12201ae6' : '#fffffffa',
                  borderRadius: '16px',
                  border: '1px solid #334155',
                  fontWeight: 'bold',
                  direction: 'rtl'
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase">إجمالي التجهيز</span>
            <span className="text-base sm:text-lg font-black font-mono text-cyan-400">
              {chartData.totalNationalQty > 0 
                ? `${(chartData.totalNationalQty / 1_000_000).toFixed(1)}M` 
                : '0'}
            </span>
            <span className="text-[9px] text-slate-500 font-bold">لتر/أسبوع</span>
          </div>
        </div>

        {/* Legend with percentages */}
        <div className="grid grid-cols-2 gap-2 text-xs font-bold pt-4 border-t border-slate-200/50 dark:border-slate-800">
          {chartData.pieData.map((d) => {
            const pct = chartData.totalNationalQty > 0 
              ? ((d.value / chartData.totalNationalQty) * 100).toFixed(1) 
              : '0';
            return (
              <div key={d.name} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <div className="flex items-center gap-1.5 truncate">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
                  <span className="truncate">{d.name}</span>
                </div>
                <span className="font-mono font-black" style={{ color: d.color }}>{pct}%</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Divisional Comparison Bar Chart */}
      <div className={`p-6 rounded-[2.5rem] border backdrop-blur-xl relative overflow-hidden flex flex-col justify-between ${
        theme === 'dark' 
          ? 'bg-slate-900/70 border-slate-700/60 shadow-xl text-white' 
          : 'bg-white border-slate-200 shadow-lg text-slate-900'
      }`}>
        <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-400" />
            <h3 className="font-black text-lg">مقارنة التجهيز (الحالي vs السابق)</h3>
          </div>
          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-400">
            لتر/أسبوع
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData.barData} margin={{ top: 15, right: 10, left: 10, bottom: 5 }} barGap={6}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#ffffff10' : '#00000010'} />
              <XAxis 
                dataKey="name" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: 'bold' }} 
              />
              <YAxis 
                axisLine={false} 
                tickLine={false} 
                tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 'bold' }} 
                tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`} 
              />
              <Tooltip 
                formatter={(val: any) => [`${Number(val).toLocaleString()} لتر`]} 
                contentStyle={{ 
                  backgroundColor: theme === 'dark' ? '#12201ae6' : '#fffffffa', 
                  borderRadius: '16px', 
                  border: '1px solid #334155', 
                  fontWeight: 'bold', 
                  direction: 'rtl' 
                }} 
              />
              <Bar dataKey="الكمية الحالية" fill="#06b6d4" radius={[6, 6, 0, 0]} />
              <Bar dataKey="الأسبوع السابق" fill="#64748b" radius={[6, 6, 0, 0]} opacity={0.6} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center justify-around text-xs font-bold pt-4 border-t border-slate-200/50 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-md bg-cyan-400" />
            <span>الأسبوع الحالي</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-md bg-slate-500 opacity-60" />
            <span>الأسبوع السابق</span>
          </div>
        </div>
      </div>

      {/* 3. Top & Lowest Provinces Ranking */}
      <div className={`p-6 rounded-[2.5rem] border backdrop-blur-xl relative overflow-hidden flex flex-col justify-between ${
        theme === 'dark' 
          ? 'bg-slate-900/70 border-slate-700/60 shadow-xl text-white' 
          : 'bg-white border-slate-200 shadow-lg text-slate-900'
      }`}>
        <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h3 className="font-black text-lg">الترتيب الوطني للمحافظات</h3>
          </div>
          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-400">
            أعلى وأقل
          </span>
        </div>

        <div className="space-y-4">
          {/* Top 3 */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400 mb-2">
              <TrendingUp className="w-4 h-4" />
              <span>المحافظات الأعلى تجهيزاً (توزيعياً)</span>
            </div>
            <div className="space-y-1.5">
              {chartData.topProvinces.slice(0, 3).map((prov, idx) => (
                <div key={prov.name} className="flex items-center justify-between p-2 rounded-xl bg-emerald-500/10 text-xs">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="w-5 h-5 rounded-full bg-emerald-500 text-white font-black text-[10px] flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="text-slate-900 dark:text-white font-black">{prov.name}</span>
                    <span className="text-[10px] text-slate-400">({prov.stations} محطة)</span>
                  </div>
                  <span className="font-mono font-black text-emerald-500">
                    {prov.qty.toLocaleString()} لتر
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Lowest 3 */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-black text-rose-400 mb-2">
              <TrendingDown className="w-4 h-4" />
              <span>المحافظات الأقل تجهيزاً (استهلاك محدود)</span>
            </div>
            <div className="space-y-1.5">
              {chartData.lowestProvinces.slice(0, 3).map((prov, idx) => (
                <div key={prov.name} className="flex items-center justify-between p-2 rounded-xl bg-rose-500/10 text-xs">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="w-5 h-5 rounded-full bg-rose-500 text-white font-black text-[10px] flex items-center justify-center">
                      -
                    </span>
                    <span className="text-slate-900 dark:text-white font-black">{prov.name}</span>
                    <span className="text-[10px] text-slate-400">({prov.stations} محطة)</span>
                  </div>
                  <span className="font-mono font-black text-rose-500">
                    {prov.qty.toLocaleString()} لتر
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="text-[11px] font-bold text-slate-400 pt-3 border-t border-slate-200/50 dark:border-slate-800 text-center">
          يعتمد التصنيف على إجمالي كميات الوقود المجهزة المسجلة رسمياً
        </div>
      </div>
    </div>
  );
}
