"use client";

import React, { useMemo } from 'react';
import { 
  Fuel, Building, CreditCard, Droplet, Factory, 
  ShieldCheck, TrendingUp, TrendingDown, ArrowUpRight, CheckCircle2,
  Activity, Award
} from 'lucide-react';
import { DIVISION_PREFIXES, getCollectionName, REPORTS_BY_KEY, matchesReportPeriod, getDivisionReportRows } from '@/lib/branchReports';
import { computeDivisionCompliance } from './DivisionComplianceMatrix';

interface NationalPulseProps {
  records: Record<string, any[]>;
  selectedMonth: string;
  selectedWeek: number | string;
  theme: string;
}

export function computeNationalPulse(
  records: Record<string, any[]>,
  selectedMonth: string,
  selectedWeek: number | string
) {
  const weekId = `${selectedMonth}-W${selectedWeek}`;
  const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;

  // 1. Weekly Quantities
  const weeklyRep = REPORTS_BY_KEY['weekly_quantities'];
  let totalFuelQty = 0;
  let totalFuelPrev = 0;
  let totalGovStations = 0;
  let totalPrivStations = 0;
  let totalGasOutlets = 0;
  let totalGasOilOutlets = 0;
  let totalWhiteOilOutlets = 0;

  const branchStationsSeen = new Set<string>();

  DIVISION_PREFIXES.forEach((prefix) => {
    if (!weeklyRep) return;
    const rows = getDivisionReportRows(records, prefix, weeklyRep);
    const periodRows = rows.filter((r: any) => 
      matchesReportPeriod(r, {
        periodType: 'weekly',
        targetMonth: selectedMonth,
        targetWeek: selectedWeek,
        reportKey: weeklyRep.key
      })
    );

    periodRows.forEach((r: any) => {
      const prod = String(r.product || '').trim();
      const branchKey = `${prefix}-${r.branch}`;

      if (!branchStationsSeen.has(branchKey) && r.branch && r.branch !== 'المجموع الكلي للشعب') {
        branchStationsSeen.add(branchKey);
        totalGovStations += toNumber(r.govStations);
        totalPrivStations += toNumber(r.privateStations);
        totalGasOutlets += toNumber(r.gasOutlets);
        totalGasOilOutlets += toNumber(r.gasOilOutlets);
        totalWhiteOilOutlets += toNumber(r.whiteOilOutlets);
      }

      if (prod && !prod.includes('مجموع') && prod !== '—') {
        totalFuelQty += toNumber(r.weeklyQty);
        totalFuelPrev += toNumber(r.previousWeekQty);
      }
    });
  });

  const fuelDiff = totalFuelQty - totalFuelPrev;
  const fuelDiffPercent = totalFuelPrev ? ((fuelDiff / totalFuelPrev) * 100).toFixed(1) : '0';

  // 2. POS Sales
  const posRep = REPORTS_BY_KEY['pos_sales_monthly'];
  let totalPosSales = 0;
  let totalDirectSales = 0;
  let totalFinancialAmounts = 0;

  DIVISION_PREFIXES.forEach((prefix) => {
    if (!posRep) return;
    const rows = getDivisionReportRows(records, prefix, posRep);
    const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: posRep.key }));
    periodRows.forEach((r: any) => {
      totalPosSales += toNumber(r.posSales);
      totalDirectSales += toNumber(r.directSales);
      totalFinancialAmounts += toNumber(r.totalFinancialAmounts);
    });
  });

  const posAdoptionRate = totalFinancialAmounts > 0 
    ? ((totalPosSales / totalFinancialAmounts) * 100).toFixed(1) 
    : (totalPosSales + totalDirectSales > 0 ? ((totalPosSales / (totalPosSales + totalDirectSales)) * 100).toFixed(1) : '0');

  // 3. LPG Cylinders & Sales
  const lpgCylRep = REPORTS_BY_KEY['lpg_cylinders_sales_monthly'];
  let totalCylinders = 0;
  let totalLpgAgencies = 0;

  DIVISION_PREFIXES.forEach((prefix) => {
    if (!lpgCylRep) return;
    const rows = getDivisionReportRows(records, prefix, lpgCylRep);
    const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: lpgCylRep.key }));
    periodRows.forEach((r: any) => {
      totalCylinders += toNumber(r.equippedCylinders);
      totalLpgAgencies += toNumber(r.workingAgencies);
    });
  });

  // 4. Factories
  const factRep = REPORTS_BY_KEY['factories_monthly'];
  let totalFactoriesEquipped = 0;
  let totalAsphaltQty = 0;

  DIVISION_PREFIXES.forEach((prefix) => {
    if (!factRep) return;
    const rows = getDivisionReportRows(records, prefix, factRep);
    const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: factRep.key }));
    periodRows.forEach((r: any) => {
      totalFactoriesEquipped += toNumber(r.equippedAsphaltFactories) + toNumber(r.equippedGypsumFactories) + toNumber(r.equippedBrickFactories);
      totalAsphaltQty += toNumber(r.asphaltQty);
    });
  });

  // 5. Committees & Projects
  const commRep = REPORTS_BY_KEY['committees_monthly'];
  let totalCommitteesDone = 0;
  let totalCommitteesCases = 0;

  DIVISION_PREFIXES.forEach((prefix) => {
    if (!commRep) return;
    const rows = getDivisionReportRows(records, prefix, commRep);
    const periodRows = rows.filter((r: any) => matchesReportPeriod(r, { periodType: 'monthly', targetMonth: selectedMonth, reportKey: commRep.key }));
    periodRows.forEach((r: any) => {
      totalCommitteesDone += toNumber(r.doneCount);
      totalCommitteesCases += toNumber(r.casesCount);
    });
  });

  const totalStations = totalGovStations + totalPrivStations;

  return {
    totalFuelQty,
    totalFuelPrev,
    fuelDiff,
    fuelDiffPercent,
    totalStations,
    totalGovStations,
    totalPrivStations,
    totalGasOutlets,
    totalPosSales,
    totalDirectSales,
    totalFinancialAmounts,
    posAdoptionRate,
    totalCylinders,
    totalLpgAgencies,
    totalFactoriesEquipped,
    totalAsphaltQty,
    totalCommitteesDone,
    totalCommitteesCases,
  };
}

export default function NationalPulseCards({
  records,
  selectedMonth,
  selectedWeek,
  theme
}: NationalPulseProps) {
  const pulse = useMemo(
    () => computeNationalPulse(records, selectedMonth, selectedWeek),
    [records, selectedMonth, selectedWeek]
  );

  const complianceStats = useMemo(
    () => computeDivisionCompliance(records, selectedMonth, selectedWeek),
    [records, selectedMonth, selectedWeek]
  );
  const totalDivisions = complianceStats.length || 4;
  const completedDivisions = complianceStats.filter((d) => d.percent === 100).length;
  const nationalReadinessPct = Math.round(
    complianceStats.reduce((sum, d) => sum + d.percent, 0) / totalDivisions
  );

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {/* 0. مؤشر الجاهزية الوطنية */}
      <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 ${
        theme === 'dark'
          ? 'bg-gradient-to-br from-emerald-950/40 via-slate-900/60 to-slate-900/80 border-emerald-500/30 hover:border-emerald-500/60 shadow-lg'
          : 'bg-gradient-to-br from-emerald-50/80 to-white border-emerald-200 hover:border-emerald-400 shadow-md'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-emerald-400 pointer-events-none">
          <Award className="w-24 h-24" />
        </div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400">الجاهزية الوطنية</span>
          <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400"><Award className="w-5 h-5"/></span>
        </div>
        <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
          {nationalReadinessPct}%
        </div>
        <div className="mt-3 flex items-center justify-between text-xs font-bold pt-2 border-t border-emerald-500/20">
          <span className="text-slate-400">الشعب المكتملة:</span>
          <span className="text-emerald-400 font-black">
            {completedDivisions} / {totalDivisions} شعب
          </span>
        </div>
      </div>
      {/* 1. National Fuel Volume */}
      <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 ${
        theme === 'dark'
          ? 'bg-gradient-to-br from-cyan-950/40 via-slate-900/60 to-slate-900/80 border-cyan-500/30 hover:border-cyan-500/60 shadow-lg'
          : 'bg-gradient-to-br from-cyan-50/80 to-white border-cyan-200 hover:border-cyan-400 shadow-md'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-cyan-400 pointer-events-none">
          <Fuel className="w-24 h-24" />
        </div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400">التجهيز الوطني الكلي</span>
          <span className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400"><Fuel className="w-5 h-5"/></span>
        </div>
        <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
          {pulse.totalFuelQty > 0 ? pulse.totalFuelQty.toLocaleString() : '0'}
          <span className="text-xs font-bold text-slate-400 mr-1.5">لتر/أسبوع</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs font-bold pt-2 border-t border-cyan-500/20">
          <span className="text-slate-400">مقارنة بالأسبوع السابق:</span>
          <span className={`flex items-center gap-1 font-mono font-black ${
            Number(pulse.fuelDiff) >= 0 ? 'text-emerald-400' : 'text-rose-400'
          }`} dir="ltr">
            {Number(pulse.fuelDiff) >= 0 ? '+' : ''}{pulse.fuelDiffPercent}%
          </span>
        </div>
      </div>

      {/* 2. Total Stations Network */}
      <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 ${
        theme === 'dark'
          ? 'bg-gradient-to-br from-blue-950/40 via-slate-900/60 to-slate-900/80 border-blue-500/30 hover:border-blue-500/60 shadow-lg'
          : 'bg-gradient-to-br from-blue-50/80 to-white border-blue-200 hover:border-blue-400 shadow-md'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-blue-400 pointer-events-none">
          <Building className="w-24 h-24" />
        </div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400">شبكة المحطات الوطنية</span>
          <span className="p-2 rounded-xl bg-blue-500/10 text-blue-400"><Building className="w-5 h-5"/></span>
        </div>
        <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
          {pulse.totalStations.toLocaleString()}
          <span className="text-xs font-bold text-slate-400 mr-1.5">محطة عاملة</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs font-bold pt-2 border-t border-blue-500/20">
          <span className="text-blue-400">حكومي: {pulse.totalGovStations}</span>
          <span className="text-emerald-400">أهلي: {pulse.totalPrivStations}</span>
        </div>
      </div>

      {/* 3. National POS Digital Payments */}
      <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 ${
        theme === 'dark'
          ? 'bg-gradient-to-br from-emerald-950/40 via-slate-900/60 to-slate-900/80 border-emerald-500/30 hover:border-emerald-500/60 shadow-lg'
          : 'bg-gradient-to-br from-emerald-50/80 to-white border-emerald-200 hover:border-emerald-400 shadow-md'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-emerald-400 pointer-events-none">
          <CreditCard className="w-24 h-24" />
        </div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400">مبيعات الدفع الإلكتروني POS</span>
          <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400"><CreditCard className="w-5 h-5"/></span>
        </div>
        <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white truncate">
          {pulse.totalPosSales > 0 ? (pulse.totalPosSales / 1_000_000).toFixed(1) : '0'}
          <span className="text-xs font-bold text-slate-400 mr-1.5">مليون دينار</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs font-bold pt-2 border-t border-emerald-500/20">
          <span className="text-slate-400">نسبة التحول الرقمي:</span>
          <span className="text-emerald-400 font-black">{pulse.posAdoptionRate}%</span>
        </div>
      </div>

      {/* 4. LPG Distribution Activity */}
      <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 ${
        theme === 'dark'
          ? 'bg-gradient-to-br from-purple-950/40 via-slate-900/60 to-slate-900/80 border-purple-500/30 hover:border-purple-500/60 shadow-lg'
          : 'bg-gradient-to-br from-purple-50/80 to-white border-purple-200 hover:border-purple-400 shadow-md'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-purple-400 pointer-events-none">
          <Droplet className="w-24 h-24" />
        </div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400">أسطوانات الغاز المجهزة</span>
          <span className="p-2 rounded-xl bg-purple-500/10 text-purple-400"><Droplet className="w-5 h-5"/></span>
        </div>
        <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
          {pulse.totalCylinders > 0 ? pulse.totalCylinders.toLocaleString() : '0'}
          <span className="text-xs font-bold text-slate-400 mr-1.5">أسطوانة</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs font-bold pt-2 border-t border-purple-500/20">
          <span className="text-slate-400">الوكالات الجوالة العاملة:</span>
          <span className="text-purple-400 font-black">{pulse.totalLpgAgencies.toLocaleString()} وكالة</span>
        </div>
      </div>

      {/* 5. Industrial & Committees Performance */}
      <div className={`p-5 rounded-3xl border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 col-span-2 xl:col-span-1 ${
        theme === 'dark'
          ? 'bg-gradient-to-br from-amber-950/40 via-slate-900/60 to-slate-900/80 border-amber-500/30 hover:border-amber-500/60 shadow-lg'
          : 'bg-gradient-to-br from-amber-50/80 to-white border-amber-200 hover:border-amber-400 shadow-md'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-amber-400 pointer-events-none">
          <Factory className="w-24 h-24" />
        </div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400">المعامل المجهزة واللجان</span>
          <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400"><Factory className="w-5 h-5"/></span>
        </div>
        <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
          {pulse.totalFactoriesEquipped.toLocaleString()}
          <span className="text-xs font-bold text-slate-400 mr-1.5">معمل مجهز</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs font-bold pt-2 border-t border-amber-500/20">
          <span className="text-slate-400">قضايا اللجان المنجزة:</span>
          <span className="text-amber-400 font-black">
            {pulse.totalCommitteesDone} / {pulse.totalCommitteesCases}
          </span>
        </div>
      </div>
    </div>
  );
}
