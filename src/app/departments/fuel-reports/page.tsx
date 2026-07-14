"use client";

import React, { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { BarChart3, Download, FileDown, FileText, Home, Printer, Table2, ShieldCheck, Droplet, Factory, Zap, TrendingUp, TrendingDown } from 'lucide-react';
import Link from 'next/link';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { BRANCH_REPORTS, CATEGORY_TITLES, DIVISION_LABELS, DIVISION_PREFIXES, DIVISION_PROVINCES, getCollectionName, type BranchReportConfig, type ReportField } from '@/lib/branchReports';
import { exportReportXlsx, sanitizeXlsxFileName } from '@/lib/xlsxReports';

const todayMonth = () => {
  const d = new Date();
  if (d.getDate() <= 7) d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;
const getDaysInMonth = (monthValue: string) => {
  const [year, month] = String(monthValue || todayMonth()).split('-').map(Number);
  return new Date(year || new Date().getFullYear(), month || 1, 0).getDate();
};
const getWeekRange = (monthValue: string, weekNumber: number) => {
  const days = getDaysInMonth(monthValue);
  const week = Math.min(Math.max(Number(weekNumber) || 1, 1), 4);
  const startDay = (week - 1) * 7 + 1;
  let endDay = week * 7;
  if (week === 4) endDay = days;
  return { start: startDay, end: endDay, label: `الأسبوع ${week} (${startDay} - ${endDay})` };
};
const getCurrentWeek = () => { const d = new Date().getDate(); return d <= 7 ? 4 : d <= 14 ? 1 : d <= 21 ? 2 : 3; };
const makeWeekId = (monthValue: string, weekNumber: number) => `${monthValue}-W${weekNumber}`;
const isWeeklyReport = (report?: BranchReportConfig | null) => report?.period === 'weekly';
const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function FuelReportsContent() {
  const searchParams = useSearchParams();
  const activeReportKey = searchParams.get('report') || '';
  const activeReport = BRANCH_REPORTS.find((r) => r.key === activeReportKey) || null;
  const [theme, setTheme] = useState('dark');
  const [selectedMonth, setSelectedMonth] = useState(todayMonth());
  const [selectedWeek, setSelectedWeek] = useState(getCurrentWeek());
  const [weeklyViewMode, setWeeklyViewMode] = useState<'tables' | 'dashboard'>('tables');
  const [records, setRecords] = useState<Record<string, any[]>>({});

  useEffect(() => {
    const currentTheme = localStorage.getItem('opdc_theme') || 'dark';
    setTheme(currentTheme);
    const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', handleThemeChange);
    return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => {
    const unsubs = DIVISION_PREFIXES.flatMap((prefix) => BRANCH_REPORTS.map((report) => {
      const collectionName = getCollectionName(prefix, report);
      const q = query(collection(db, collectionName), orderBy('timestamp', 'asc'));
      return onSnapshot(q, (snap) => {
        setRecords((prev) => ({ ...prev, [collectionName]: snap.docs.map((d) => ({ id: d.id, ...d.data() })) }));
      }, () => setRecords((prev) => ({ ...prev, [collectionName]: [] })));
    }));
    return () => unsubs.forEach((u) => u());
  }, []);

  const weekRange = useMemo(() => getWeekRange(selectedMonth, selectedWeek), [selectedMonth, selectedWeek]);
  const groupedReports = useMemo(() => Object.entries(CATEGORY_TITLES).map(([category, title]) => ({ title, reports: BRANCH_REPORTS.filter((r: any) => r.category === category) })), []);

  const buildTotal = useCallback((report: BranchReportConfig) => {
    const dataFields = report.fields.filter((f) => f.name !== 'branch');
    const numericKeys = report.totalFields || dataFields.filter((f) => f.type === 'number' || f.total).map((f) => f.name);
    const divisionRows = DIVISION_PREFIXES.map((prefix) => {
      const provinces = DIVISION_PROVINCES[prefix] || [];
      const rows = records[getCollectionName(prefix, report)] || [];
      const periodRows = rows.filter((row) => {
        if (isWeeklyReport(report)) return row.weekId === makeWeekId(selectedMonth, selectedWeek) || (row.periodMonth === selectedMonth && Number(row.weekNumber) === Number(selectedWeek));
        return row.month === selectedMonth || row.periodMonth === selectedMonth;
      });
      const branchRows = provinces.map((province) => {
        const entries = periodRows.filter((row) => {
          const rowBranch = String(row.branch || '').trim();
          if (rowBranch === province) return true;
          // For Baghdad, allow "هيئة توزيع بغداد", "هيأة توزيع بغداد", etc.
          if (province === 'بغداد' && rowBranch.includes('بغداد')) return true;
          // General fallback for "فرع X"
          if (rowBranch === `فرع ${province}`) return true;
          return false;
        });
        const branchLevelFields = ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
        const values: Record<string, any> = {};
        dataFields.forEach((field) => {
          if (numericKeys.includes(field.name) || field.type === 'number') {
            if (report.key === 'weekly_quantities' && branchLevelFields.includes(field.name)) {
              values[field.name] = entries.length > 0 ? Math.max(...entries.map((e: any) => toNumber(e[field.name]))) : 0;
            } else {
              values[field.name] = entries.reduce((sum, row) => sum + toNumber(row[field.name]), 0);
            }
          } else {
            values[field.name] = Array.from(new Set(entries.map((row) => String(row[field.name] ?? '').trim()).filter(Boolean))).slice(0, 4).join(' / ');
          }
        });
        return { division: DIVISION_LABELS[prefix], branch: province, count: entries.length, values, entries };
      });
      const totalValues: Record<string, any> = {};
      dataFields.forEach((field) => {
        if (numericKeys.includes(field.name) || field.type === 'number') totalValues[field.name] = branchRows.reduce((sum, row) => sum + toNumber(row.values[field.name]), 0);
        else totalValues[field.name] = '';
      });
      return { prefix, division: DIVISION_LABELS[prefix], branchRows, count: branchRows.reduce((s, r) => s + r.count, 0), values: totalValues };
    });
    const grandValues: Record<string, any> = {};
    dataFields.forEach((field) => {
      if (numericKeys.includes(field.name) || field.type === 'number') grandValues[field.name] = divisionRows.reduce((sum, row) => sum + toNumber(row.values[field.name]), 0);
      else grandValues[field.name] = '';
    });
    return { report, dataFields, divisionRows, grandCount: divisionRows.reduce((s, r) => s + r.count, 0), grandValues };
  }, [records, selectedMonth, selectedWeek]);

  const activeTotal = useMemo(() => activeReport ? buildTotal(activeReport) : null, [activeReport, buildTotal]);
  const periodText = activeReport ? (isWeeklyReport(activeReport) ? `${weekRange.label} / ${selectedMonth}` : `شهر ${selectedMonth}`) : `شهر ${selectedMonth}`;

  const getExportRows = (total: any) => {
    if (!total) return [];
    if (total.report.key === 'weekly_quantities') {
      const wRows = getWeeklyRows(records, total.report, selectedMonth, selectedWeek);
      return wRows.map(r => ({ ...r, count: 1 }));
    }

    const rows: any[] = [];
    total.divisionRows.forEach((division: any) => {
      division.branchRows.forEach((branch: any) => {
        if (branch.entries && branch.entries.length > 0) {
          branch.entries.forEach((entry: any) => {
            rows.push({ division: division.division, branch: branch.branch, count: 1, ...entry });
          });
        } else {
          rows.push({ division: division.division, branch: branch.branch, count: 0 });
        }
      });
    });
    return rows;
  };

  const exportTotalExcel = async () => {
    if (!activeTotal) return;
    const fields: ReportField[] = [{ name: 'division', label: 'الشعبة' }, { name: 'branch', label: 'الفرع / المحافظة' }, ...activeTotal.dataFields];
    await exportReportXlsx({
      fileName: `${sanitizeXlsxFileName(activeTotal.report.title)} - ${periodText}`,
      sheetName: activeTotal.report.title,
      title: 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي',
      meta: `${activeTotal.report.title} / ${periodText}`,
      fields,
      rows: getExportRows(activeTotal),
      totals: [],
    });
  };

  const printTotalPdf = () => {
    if (!activeTotal) return;
    const og = document.title;
    document.title = activeTotal.report.title || 'تقرير';
    window.print();
    document.title = og;
  };

  return (
    <DashboardLayout>
      <div className={`min-h-screen p-4 sm:p-6 lg:p-8 transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0f172a] text-white' : 'bg-slate-100 text-slate-900'}`} dir="rtl">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className={`rounded-[2rem] border p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/70 border-slate-700' : 'bg-white border-slate-200'} print:hidden`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div><h1 className="text-2xl sm:text-3xl font-black flex items-center gap-3 leading-10"><FileText className="w-7 h-7 text-cyan-400" /> شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h1><p className="text-sm font-bold text-slate-400 mt-2">كل المواقف شهرية ما عدا موقف تجهيز محطات تعبئة الوقود فهو أسبوعي.</p></div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <input type="month" value={selectedMonth} onChange={(e)=>setSelectedMonth(e.target.value)} className={`border rounded-xl px-4 py-2.5 text-sm font-black outline-none ${theme === 'dark' ? 'bg-slate-800 border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                {activeReport && isWeeklyReport(activeReport) && <select value={selectedWeek} onChange={(e)=>setSelectedWeek(Number(e.target.value))} className={`border rounded-xl px-4 py-2.5 text-sm font-black outline-none ${theme === 'dark' ? 'bg-slate-800 border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}>{[1,2,3,4].map((week) => { const r = getWeekRange(selectedMonth, week); return <option key={week} value={week}>{r.label}</option>; })}</select>}
                {activeTotal && <><button type="button" onClick={printTotalPdf} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black flex items-center gap-2"><Printer className="w-4 h-4"/> حفظ PDF</button><button type="button" onClick={exportTotalExcel} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black flex items-center gap-2"><Download className="w-4 h-4"/> حفظ Excel</button></>}
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pt-4 print:hidden"><TabBtn href="/departments/fuel-reports" active={!activeReport} icon={<Home className="w-4 h-4"/>} text="الرئيسية" theme={theme} /></div>
          </div>

          {!activeReport && <ReportCards groupedReports={groupedReports} theme={theme} records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} />}
          {activeTotal && <UnifiedGlassDashboard item={activeTotal} periodText={periodText} theme={theme} exportTotalExcel={exportTotalExcel} printTotalPdf={printTotalPdf} />}
          {activeTotal && isWeeklyReport(activeTotal.report) && (
            <div className="space-y-6 print:break-before-page">
              <div className="flex justify-center gap-2 print:hidden">
                <button type="button" onClick={() => setWeeklyViewMode('tables')} className={`px-6 py-3 rounded-xl font-black transition-colors ${weeklyViewMode === 'tables' ? 'bg-cyan-600 text-white shadow-lg' : theme === 'dark' ? 'bg-slate-800 text-slate-400 hover:bg-slate-700' : 'bg-white text-slate-500 hover:bg-slate-100'}`}>الموقف التحليلي (جداول)</button>
                <button type="button" onClick={() => setWeeklyViewMode('dashboard')} className={`px-6 py-3 rounded-xl font-black transition-colors ${weeklyViewMode === 'dashboard' ? 'bg-indigo-600 text-white shadow-lg' : theme === 'dark' ? 'bg-slate-800 text-slate-400 hover:bg-slate-700' : 'bg-white text-slate-500 hover:bg-slate-100'}`}>المؤشرات والنمو (Dashboard)</button>
              </div>
              {weeklyViewMode === 'tables' ? (
                <WeeklyQuantitiesViews records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} theme={theme} report={activeTotal.report} periodText={periodText} />
              ) : (
                <WeeklyInfographicDashboard records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} theme={theme} report={activeTotal.report} periodText={periodText} />
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

const getWeeklyRows = (records: any, report: any, selectedMonth: string, selectedWeek: number) => {
  if (!report || report.key !== 'weekly_quantities') return [];
  const weekId = makeWeekId(selectedMonth, selectedWeek);
  let allRows: any[] = [];
  DIVISION_PREFIXES.forEach(prefix => {
    const colName = getCollectionName(prefix, report);
    const rows = records[colName] || [];
    const periodRows = rows.filter((r: any) => r.weekId === weekId || (r.periodMonth === selectedMonth && Number(r.weekNumber) === Number(selectedWeek)));
    const filteredPeriodRows = periodRows.filter((r: any) => {
      const p = String(r.product || '').trim();
      return p && !p.includes('[object') && p !== 'undefined' && p !== 'null';
    });
    allRows = allRows.concat(filteredPeriodRows.map((r: any) => ({ ...r, division: DIVISION_LABELS[prefix] })));
  });

  const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'مجموع البنزين', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل'];
  const getProductOrder = (p: string) => {
    const idx = productsOrder.findIndex(x => x === String(p).trim());
    return idx === -1 ? 99 : idx;
  };

  const benzeneProducts = ['بنزين سوبر', 'سوبر', 'بنزين محسن', 'محسن', 'بنزين عادي', 'عادي', 'بنزين ممتاز', 'ممتاز'];
  const processedRows: any[] = [];
  const branchRowsMap = new Map<string, any[]>();
  
  const filteredRows = allRows.filter(r => !String(r.product || '').trim().includes('مجموع'));

  filteredRows.forEach(r => {
    const b = `${r.division}-${r.branch}`;
    if (!branchRowsMap.has(b)) branchRowsMap.set(b, []);
    branchRowsMap.get(b)!.push(r);
  });

  branchRowsMap.forEach((branchRows, branchKey) => {
    const benzeneRows: any[] = [];
    
    branchRows.forEach(r => {
      processedRows.push(r);
      const prod = String(r.product || '').trim();
      if (benzeneProducts.includes(prod)) benzeneRows.push(r);
    });
    
    if (benzeneRows.length > 0) {
      const anyR = benzeneRows[0];
      const totalRow = {
        ...anyR,
        product: 'مجموع البنزين',
        weeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.weeklyQty) || 0), 0),
        previousWeekQty: benzeneRows.reduce((sum, r) => sum + (Number(r.previousWeekQty) || 0), 0),
        dailyAverage: benzeneRows.reduce((sum, r) => sum + (Number(r.dailyAverage) || 0), 0),
        govWeeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.govWeeklyQty) || 0), 0),
        privateWeeklyQty: benzeneRows.reduce((sum, r) => sum + (Number(r.privateWeeklyQty) || 0), 0),
        id: `virtual-total-${branchKey}`
      };
      processedRows.push(totalRow);
    }
  });
  
  allRows = processedRows;

  allRows.sort((a, b) => {
    if (a.division !== b.division) return String(a.division).localeCompare(String(b.division));
    if (a.branch !== b.branch) return String(a.branch).localeCompare(String(b.branch));
    return getProductOrder(a.product) - getProductOrder(b.product);
  });

  let totalGasOutlets = 0;
  let totalGasOilOutlets = 0;
  let totalWhiteOilOutlets = 0;
  let totalGovStations = 0;
  let totalPrivStations = 0;

  branchRowsMap.forEach((rows) => {
    totalGasOutlets += Math.max(0, ...rows.map(r => Number(r.gasOutlets) || 0));
    totalGasOilOutlets += Math.max(0, ...rows.map(r => Number(r.gasOilOutlets) || 0));
    totalWhiteOilOutlets += Math.max(0, ...rows.map(r => Number(r.whiteOilOutlets) || 0));
    totalGovStations += Math.max(0, ...rows.map(r => Number(r.govStations) || 0));
    totalPrivStations += Math.max(0, ...rows.map(r => Number(r.privateStations) || 0));
  });

  const grandTotals = new Map<string, any>();
  allRows.forEach(r => {
    const prod = String(r.product || '').trim();
    if (!grandTotals.has(prod)) {
      grandTotals.set(prod, {
        division: 'المجموع الكلي',
        branch: 'المجموع الكلي للشعب',
        product: prod,
        gasOutlets: totalGasOutlets,
        gasOilOutlets: totalGasOilOutlets,
        whiteOilOutlets: totalWhiteOilOutlets,
        govStations: totalGovStations,
        privateStations: totalPrivStations,
        weeklyQty: 0,
        previousWeekQty: 0,
        dailyAverage: 0,
        govWeeklyQty: 0,
        privateWeeklyQty: 0,
        id: `grand-total-${prod}`,
        isGrandTotal: true
      });
    }
    const t = grandTotals.get(prod);
    t.weeklyQty += Number(r.weeklyQty) || 0;
    t.previousWeekQty += Number(r.previousWeekQty) || 0;
    t.dailyAverage += Number(r.dailyAverage) || 0;
    t.govWeeklyQty += Number(r.govWeeklyQty) || 0;
    t.privateWeeklyQty += Number(r.privateWeeklyQty) || 0;
  });

  const grandRows = Array.from(grandTotals.values()).sort((a, b) => getProductOrder(a.product) - getProductOrder(b.product));

  return [...allRows, ...grandRows];
};

function WeeklyQuantitiesViews({ records, selectedMonth, selectedWeek, theme, report, periodText }: any) {
  const allRows = useMemo(() => getWeeklyRows(records, report, selectedMonth, selectedWeek), [records, report, selectedMonth, selectedWeek]);

  // Derived Analytical Data (Per Product Breakdown)
  const productsData = new Map<string, any>();
  const branchStationsMap = new Map<string, any>();

  allRows.forEach(row => {
    const branch = String(row.branch || '').trim();
    let prod = String(row.product || '').trim();
    
    // Normalize product names to merge LPG variants
    if (prod.includes('LPG') || prod.includes('الغاز السائل') || prod.includes('غاز سائل')) {
      prod = 'الغاز السائل';
    }
    if (prod === 'نفط ابيض') prod = 'نفط أبيض';

    const isVirtualTotal = row.id?.startsWith('virtual-total') || row.isGrandTotal;
    
    // Stations per branch
    if (!isVirtualTotal && branch !== 'المجموع الكلي للشعب') {
      const current = branchStationsMap.get(branch) || {
        division: row.division,
        govStations: 0,
        privateStations: 0,
        totalStations: 0,
      };
      
      current.govStations = Math.max(current.govStations, Number(row.govStations) || 0);
      current.privateStations = Math.max(current.privateStations, Number(row.privateStations) || 0);
      current.totalStations = current.govStations + current.privateStations;
      
      branchStationsMap.set(branch, current);
    }

    if (!prod || isVirtualTotal) return;

    if (!productsData.has(prod)) {
      productsData.set(prod, {
        name: prod,
        branches: [],
        totalWeeklyQty: 0,
        totalDailyAverage: 0,
        totalPreviousWeekQty: 0,
      });
    }

    const pData = productsData.get(prod);
    const weeklyQty = Number(row.weeklyQty) || 0;
    const dailyAverage = Number(row.dailyAverage) || 0;
    const previousWeekQty = Number(row.previousWeekQty) || 0;

    let existingBranch = pData.branches.find((b: any) => b.branch === branch);
    if (existingBranch) {
      existingBranch.weeklyQty += weeklyQty;
      existingBranch.dailyAverage += dailyAverage;
      existingBranch.previousWeekQty += previousWeekQty;
      existingBranch.gasOutlets += Number(row.gasOutlets) || 0;
      existingBranch.gasOilOutlets += Number(row.gasOilOutlets) || 0;
      existingBranch.whiteOilOutlets += Number(row.whiteOilOutlets) || 0;
      existingBranch.govStations = Math.max(existingBranch.govStations, Number(row.govStations) || 0);
      existingBranch.privateStations = Math.max(existingBranch.privateStations, Number(row.privateStations) || 0);
    } else {
      pData.branches.push({
        division: row.division,
        branch: branch,
        gasOutlets: Number(row.gasOutlets) || 0,
        gasOilOutlets: Number(row.gasOilOutlets) || 0,
        whiteOilOutlets: Number(row.whiteOilOutlets) || 0,
        govStations: Number(row.govStations) || 0,
        privateStations: Number(row.privateStations) || 0,
        weeklyQty,
        dailyAverage,
        previousWeekQty,
      });
    }

    pData.totalWeeklyQty += weeklyQty;
    pData.totalDailyAverage += dailyAverage;
    pData.totalPreviousWeekQty += previousWeekQty;
  });

  const productStats = Array.from(productsData.values());
  const grandTotalWeekly = productStats.reduce((s, p) => s + p.totalWeeklyQty, 0);
  const grandTotalPrevious = productStats.reduce((s, p) => s + p.totalPreviousWeekQty, 0);
  const grandTotalDaily = productStats.reduce((s, p) => s + p.totalDailyAverage, 0);

  const totalGovStations = Array.from(branchStationsMap.values()).reduce((s, b) => s + b.govStations, 0);
  const totalPrivStations = Array.from(branchStationsMap.values()).reduce((s, b) => s + b.privateStations, 0);
  const grandTotalStations = totalGovStations + totalPrivStations;

  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=weekly-quantities`;

  return (
    <div className={`space-y-10 animate-in fade-in zoom-in-95 duration-700 font-sans print:p-0 print:space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
      
      {/* 1. Header / Phygital Element (Ultra Cinematic) */}
      <div className={`relative overflow-visible rounded-[3rem] p-10 border shadow-2xl backdrop-blur-3xl print:break-after-avoid ${theme === 'dark' ? 'bg-[#020617]/80 border-cyan-500/20 shadow-[0_0_80px_rgba(6,182,212,0.15)]' : 'bg-white/80 border-slate-300/50 shadow-[0_20px_60px_rgba(0,0,0,0.1)]'}`}>
        
        {/* Cinematic Orbs & Lighting */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/20 blur-[120px] rounded-full pointer-events-none mix-blend-screen"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-500/20 blur-[120px] rounded-full pointer-events-none mix-blend-screen"></div>
        
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-10">
          
          {/* 3D Asset Decoration (Floating) */}
          <div className="hidden lg:block absolute -left-12 -top-16 opacity-30 hover:opacity-100 transition-opacity duration-700 pointer-events-none print:hidden transform hover:scale-110 hover:rotate-6">
            <img src="/3d-fuel.png" alt="3D Isometric Fuel" className="w-64 h-64 object-contain filter drop-shadow-[0_0_30px_rgba(6,182,212,0.8)]" />
          </div>

          <div className="flex-1 text-right z-10 lg:pr-10">
            <h1 className={`text-5xl md:text-6xl font-black leading-tight tracking-tight mb-4 ${theme === 'dark' ? 'bg-clip-text text-transparent bg-gradient-to-l from-cyan-300 via-cyan-400 to-indigo-400 drop-shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'text-slate-900 drop-shadow-md'}`}>{report.title} (التفصيلي)</h1>
            <p className={`text-xl font-bold tracking-wide flex items-center gap-3 ${theme === 'dark' ? 'text-cyan-100/70' : 'text-slate-500'}`}>
               <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
               لوحة القيادة الذكية (Phygital Smart UI) - {periodText}
            </p>
          </div>
          
          <div className="flex items-center gap-6 z-20">
             <div className="flex flex-col gap-4 print:hidden">
               <button onClick={() => { const og = document.title; document.title = report?.title || 'تقرير'; window.print(); document.title = og; }} className={`px-6 py-4 rounded-3xl font-black flex items-center justify-center gap-3 transition-all duration-300 shadow-[0_10px_30px_rgba(0,0,0,0.3)] hover:scale-105 hover:shadow-[0_0_40px_rgba(6,182,212,0.4)] ${theme === 'dark' ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border border-cyan-400/30' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
                 <Printer className="w-6 h-6"/> طباعة التقرير الفاخر
               </button>
             </div>
             
             {/* Phygital QR Code Scanner Module (Visible on Print) */}
             <div className={`p-4 rounded-[2rem] border-2 backdrop-blur-xl flex flex-col items-center justify-center relative hidden print:flex ${theme === 'dark' ? 'bg-[#020617] border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.4)]' : 'bg-white border-slate-300 shadow-xl'}`}>
               <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-cyan-500"></div>
               <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-cyan-500"></div>
               <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-cyan-500"></div>
               <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-cyan-500"></div>
               <img src={qrCodeUrl} alt="QR Code" className="w-28 h-28 rounded-xl opacity-90 mix-blend-luminosity hover:mix-blend-normal transition-all" />
               <p className={`text-[10px] font-black text-center mt-3 tracking-widest uppercase ${theme === 'dark' ? 'text-cyan-400' : 'text-slate-800'}`}>Scan For Interactive 3D</p>
             </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print { 
          @page { size: landscape; margin: 5mm; }
          table { min-width: 0 !important; width: 100% !important; table-layout: fixed !important; }
          th, td { font-size: 8px !important; padding: 2px !important; white-space: normal !important; overflow-wrap: break-word !important; }
        }
      ` }} />
      <div className={`rounded-[3rem] border backdrop-blur-3xl shadow-2xl overflow-hidden print:break-before-page print:border-none print:shadow-none print:bg-transparent ${theme === 'dark' ? 'bg-[#020617]/80 border-cyan-500/20' : 'bg-white/90 border-slate-300'}`}>
        <div className={`p-8 border-b-2 flex items-center gap-4 print:hidden ${theme === 'dark' ? 'border-cyan-500/20 bg-white/5' : 'border-slate-200 bg-slate-50'}`}>
           <Table2 className="w-8 h-8 text-cyan-400 drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
           <h2 className="text-2xl font-black tracking-wide">البيانات التفصيلية (Smart Data Grid)</h2>
        </div>
        <div className="overflow-x-auto max-h-[700px] print:max-h-none print:overflow-visible p-1">
          <table className="w-full min-w-[1400px] print:min-w-0 text-sm print:text-[8px] text-center print:table-fixed border-collapse">
            <thead className="sticky top-0 z-20 shadow-md print:static print:shadow-none">
              <tr className={`${theme === 'dark' ? 'text-cyan-100/70 bg-gradient-to-r from-[#0f172a] to-[#020617] border-b border-cyan-500/30' : 'text-slate-600 bg-slate-200/50'}`}>
                <th className="p-5 font-black text-right pr-8 uppercase tracking-widest">الشعبة</th>
                <th className="p-5 font-black uppercase tracking-widest">الفرع / المحافظة</th>
                <th className="p-5 font-black uppercase tracking-widest text-emerald-500 print:text-emerald-700">المنتوج</th>
                <th className="p-5 font-black uppercase tracking-widest">منافذ الغاز</th>
                <th className="p-5 font-black uppercase tracking-widest">منافذ زيت الغاز</th>
                <th className="p-5 font-black uppercase tracking-widest">منافذ النفط الأبيض</th>
                <th className="p-5 font-black uppercase tracking-widest">محطات حكومية</th>
                <th className="p-5 font-black uppercase tracking-widest">محطات أهلية</th>
                <th className="p-5 font-black uppercase tracking-widest text-rose-500 print:text-rose-700">مجهزة أسبوعياً</th>
                <th className="p-5 font-black uppercase tracking-widest">تجهيز أسبوع سابق</th>
                <th className="p-5 font-black uppercase tracking-widest text-cyan-500 print:text-cyan-700">المعدل اليومي</th>
                <th className="p-5 font-black uppercase tracking-widest text-blue-500">تجهيز حكومي</th>
                <th className="p-5 font-black uppercase tracking-widest text-emerald-500">تجهيز أهلي</th>
                <th className="p-5 font-black uppercase tracking-widest">جهة التجهيز</th>
                <th className="p-5 font-black uppercase tracking-widest">ملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 print:divide-slate-300">
              {(() => {
                if (allRows.length === 0) {
                  return <tr><td colSpan={15} className="p-8 text-slate-400 font-bold">لا توجد بيانات مسجلة لهذا الأسبوع</td></tr>;
                }

                let currentDivision = '';
                
                return allRows.map((row, index) => {
                  const isNewDivision = row.division !== currentDivision;
                  let divisionRowSpan = 0;
                  if (isNewDivision) {
                    currentDivision = row.division;
                    divisionRowSpan = allRows.filter((r: any) => r.division === currentDivision).length;
                  }
                  
                  const prevRow = allRows[index - 1];
                  const isNewBranch = !prevRow || row.division !== prevRow.division || row.branch !== prevRow.branch;
                  const branchRowSpan = isNewBranch ? allRows.filter((r: any) => r.division === row.division && r.branch === row.branch).length : 0;
                  
                  const isSumRow = String(row.product).includes('المجموع') || row.isGrandTotal;
                  
                  return (
                    <tr key={index} className={`transition-all duration-300 hover:scale-[1.01] ${theme === 'dark' ? 'hover:bg-cyan-900/20' : 'hover:bg-slate-100'} ${isSumRow ? (theme === 'dark' ? 'bg-gradient-to-r from-amber-900/40 to-[#020617]/90 font-black border-t border-amber-500/30' : 'bg-gradient-to-r from-amber-100 to-amber-50 font-black border-t border-amber-300') : (index % 2 === 0 ? '' : (theme === 'dark' ? 'bg-[#0f172a]/40' : 'bg-slate-50/80'))}`}>
                      {isNewDivision && <td rowSpan={divisionRowSpan} className={`p-4 print:p-2 print:border font-black align-middle text-right pr-8 ${theme === 'dark' ? 'text-cyan-400 border-l border-white/10 bg-gradient-to-l from-white/5 to-transparent print:bg-slate-100 print:text-cyan-800' : 'text-cyan-700 border-l border-slate-200 bg-slate-100/50'}`}>{row.division}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-4 print:p-2 print:border font-bold align-middle ${theme === 'dark' ? 'text-slate-200 border-l border-white/10 print:text-slate-800' : 'text-slate-800 border-l border-slate-200'}`}>{row.branch}</td>}
                      <td className={`p-4 print:p-2 print:border font-black text-lg ${isSumRow ? 'text-amber-500 print:text-amber-700 drop-shadow-[0_0_8px_rgba(245,158,11,0.5)]' : 'text-emerald-500 print:text-emerald-700'}`}>{row.product}</td>
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-4 print:p-2 print:border align-middle font-mono font-bold text-lg ${theme === 'dark' ? 'text-slate-300 border-l border-white/10 print:text-slate-800' : 'text-slate-700 border-l border-slate-200'}`}>{row.gasOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-4 print:p-2 print:border align-middle font-mono font-bold text-lg ${theme === 'dark' ? 'text-slate-300 border-l border-white/10 print:text-slate-800' : 'text-slate-700 border-l border-slate-200'}`}>{row.gasOilOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-4 print:p-2 print:border align-middle font-mono font-bold text-lg ${theme === 'dark' ? 'text-slate-300 border-l border-white/10 print:text-slate-800' : 'text-slate-700 border-l border-slate-200'}`}>{row.whiteOilOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-4 print:p-2 print:border align-middle font-mono font-bold text-lg ${theme === 'dark' ? 'text-slate-300 border-l border-white/10 print:text-slate-800' : 'text-slate-700 border-l border-slate-200'}`}>{row.govStations}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-4 print:p-2 print:border align-middle font-mono font-bold text-lg ${theme === 'dark' ? 'text-slate-300 border-l border-white/10 print:text-slate-800' : 'text-slate-700 border-l border-slate-200'}`}>{row.privateStations}</td>}
                      <td className="p-4 print:p-2 print:border font-mono font-black text-xl text-rose-500 print:text-rose-700 drop-shadow-[0_0_8px_rgba(225,29,72,0.5)]">{(Number(row.weeklyQty) || 0).toLocaleString()}</td>
                      <td className="p-4 print:p-2 print:border font-mono font-bold text-lg print:text-slate-800 text-slate-400">{(Number(row.previousWeekQty) || 0).toLocaleString()}</td>
                      <td className="p-4 print:p-2 print:border font-mono font-black text-xl text-cyan-500 print:text-cyan-700 drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]">{(Number(row.dailyAverage) || 0).toLocaleString()}</td>
                      <td className="p-4 print:p-2 print:border font-mono font-black text-lg text-blue-500 drop-shadow-[0_0_8px_rgba(59,130,246,0.3)]">{row.govWeeklyQty ? (Number(row.govWeeklyQty) || 0).toLocaleString() : ''}</td>
                      <td className="p-4 print:p-2 print:border font-mono font-black text-lg text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.3)]">{row.privateWeeklyQty ? (Number(row.privateWeeklyQty) || 0).toLocaleString() : ''}</td>
                      <td className="p-4 print:p-2 print:border text-sm opacity-80">{row.supplySource || ''}</td>
                      <td className="p-4 print:p-2 print:border text-sm opacity-70">{row.notes || ''}</td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function UnifiedGlassDashboard({ item, periodText, theme, exportTotalExcel, printTotalPdf }: any) {
  const fields = item.dataFields || [];
  
  // Extract KPIs (Numeric fields)
  const kpiFields = fields.filter((f: any) => f.type === 'number' || f.total).slice(0, 4);
  const mainKpi = kpiFields[0];

  // Find Top/Bottom Branches
  let topBranch: any = null;
  let bottomBranch: any = null;
  let barChartData: any[] = [];
  
  if (mainKpi) {
    const branchesData = item.divisionRows.flatMap((d: any) => d.branchRows).filter((b: any) => b.count > 0);
    branchesData.sort((a: any, b: any) => (Number(b.values[mainKpi.name]) || 0) - (Number(a.values[mainKpi.name]) || 0));
    if (branchesData.length > 0) {
      topBranch = branchesData[0];
      bottomBranch = branchesData[branchesData.length - 1];
      barChartData = branchesData.slice(0, 10).map((b: any) => ({
        name: b.branch,
        value: Number(b.values[mainKpi.name]) || 0
      }));
    }
  }

  // QR Code Fake Implementation for Phygital Effect
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=report-${item.report.key}`;

  return (
    <div className={`space-y-10 animate-in fade-in zoom-in-95 duration-700 font-sans print:p-0 print:space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
      
      {/* 1. Header / Phygital Element (Ultra Cinematic) */}
      <div className={`relative overflow-visible rounded-[3rem] p-10 border shadow-2xl backdrop-blur-3xl print:break-after-avoid ${theme === 'dark' ? 'bg-[#020617]/80 border-cyan-500/20 shadow-[0_0_80px_rgba(6,182,212,0.15)]' : 'bg-white/80 border-slate-300/50 shadow-[0_20px_60px_rgba(0,0,0,0.1)]'}`}>
        
        {/* Cinematic Orbs & Lighting */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/20 blur-[120px] rounded-full pointer-events-none mix-blend-screen"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-500/20 blur-[120px] rounded-full pointer-events-none mix-blend-screen"></div>
        
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-10">
          
          {/* 3D Asset Decoration (Floating) */}
          <div className="hidden lg:block absolute -left-12 -top-16 opacity-30 hover:opacity-100 transition-opacity duration-700 pointer-events-none print:hidden transform hover:scale-110 hover:rotate-6">
            <img src="/3d-fuel.png" alt="3D Isometric Fuel" className="w-64 h-64 object-contain filter drop-shadow-[0_0_30px_rgba(6,182,212,0.8)]" />
          </div>

          <div className="flex-1 text-right z-10 lg:pr-10">
            <h1 className={`text-5xl md:text-6xl font-black leading-tight tracking-tight mb-4 ${theme === 'dark' ? 'bg-clip-text text-transparent bg-gradient-to-l from-cyan-300 via-cyan-400 to-indigo-400 drop-shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'text-slate-900 drop-shadow-md'}`}>{item.report.title}</h1>
            <p className={`text-xl font-bold tracking-wide flex items-center gap-3 ${theme === 'dark' ? 'text-cyan-100/70' : 'text-slate-500'}`}>
               <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
               لوحة القيادة الذكية (Phygital Smart UI) - {periodText}
            </p>
          </div>
          
          <div className="flex items-center gap-6 z-20">
             <div className="flex flex-col gap-4 print:hidden">
               <button onClick={() => { const og = document.title; document.title = item?.report?.title || 'تقرير'; window.print(); document.title = og; }} className={`px-6 py-4 rounded-3xl font-black flex items-center justify-center gap-3 transition-all duration-300 shadow-[0_10px_30px_rgba(0,0,0,0.3)] hover:scale-105 hover:shadow-[0_0_40px_rgba(6,182,212,0.4)] ${theme === 'dark' ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border border-cyan-400/30' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
                 <Printer className="w-6 h-6"/> طباعة التقرير الفاخر
               </button>
               <button onClick={exportTotalExcel} className={`px-6 py-4 rounded-3xl font-black flex items-center justify-center gap-3 transition-all duration-300 shadow-xl hover:scale-105 ${theme === 'dark' ? 'bg-white/5 hover:bg-white/10 border border-emerald-500/30 text-emerald-400 hover:shadow-[0_0_30px_rgba(16,185,129,0.3)]' : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'}`}>
                 <Download className="w-6 h-6"/> تصدير إكسل الذكي
               </button>
             </div>
             
             {/* Phygital QR Code Scanner Module (Visible on Print) */}
             <div className={`p-4 rounded-[2rem] border-2 backdrop-blur-xl flex flex-col items-center justify-center relative hidden print:flex ${theme === 'dark' ? 'bg-[#020617] border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.4)]' : 'bg-white border-slate-300 shadow-xl'}`}>
               <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-cyan-500"></div>
               <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-cyan-500"></div>
               <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-cyan-500"></div>
               <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-cyan-500"></div>
               <img src={qrCodeUrl} alt="QR Code" className="w-28 h-28 rounded-xl opacity-90 mix-blend-luminosity hover:mix-blend-normal transition-all" />
               <p className={`text-[10px] font-black text-center mt-3 tracking-widest uppercase ${theme === 'dark' ? 'text-cyan-400' : 'text-slate-800'}`}>Scan For Interactive 3D</p>
             </div>
          </div>
        </div>
      </div>

      {/* 2. Smart KPI Glass Cards */}
      {kpiFields.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 print:grid-cols-4 print:gap-4 print:break-inside-avoid">
          {/* Main Total Card */}
          <div className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-3 ${theme === 'dark' ? 'bg-gradient-to-br from-[#0f172a]/90 to-[#020617]/90 border-cyan-500/30 hover:border-cyan-400 shadow-[0_10px_40px_rgba(0,0,0,0.5)] hover:shadow-[0_0_50px_rgba(6,182,212,0.3)]' : 'bg-white border-slate-200 shadow-xl'}`}>
             <div className="absolute -right-4 -top-4 p-8 opacity-5 group-hover:opacity-20 transition-all duration-500 group-hover:scale-110 group-hover:rotate-12"><BarChart3 className="w-40 h-40 text-cyan-400"/></div>
             <p className={`text-base font-black mb-3 tracking-wide uppercase ${theme === 'dark' ? 'text-cyan-200/60' : 'text-slate-500'}`}>إجمالي الإدخالات الرقمية</p>
             <h3 className={`text-6xl font-black ${theme === 'dark' ? 'text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]' : 'text-slate-900'}`}>{item.grandCount.toLocaleString()}</h3>
          </div>
          
          {/* Sub KPIs */}
          {kpiFields.map((kpi: any, idx: number) => {
             const styles = [
               { color: 'text-emerald-400', glow: 'shadow-[0_0_40px_rgba(16,185,129,0.2)]', border: 'border-emerald-500/30', gradient: 'from-emerald-300 to-emerald-500' },
               { color: 'text-amber-400', glow: 'shadow-[0_0_40px_rgba(245,158,11,0.2)]', border: 'border-amber-500/30', gradient: 'from-amber-300 to-amber-500' },
               { color: 'text-rose-400', glow: 'shadow-[0_0_40px_rgba(225,29,72,0.2)]', border: 'border-rose-500/30', gradient: 'from-rose-300 to-rose-500' },
               { color: 'text-blue-400', glow: 'shadow-[0_0_40px_rgba(59,130,246,0.2)]', border: 'border-blue-500/30', gradient: 'from-blue-300 to-blue-500' }
             ];
             const style = styles[idx % styles.length];
             
             return (
               <div key={kpi.name} className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-3 ${theme === 'dark' ? `bg-[#0f172a]/80 hover:bg-[#0f172a] ${style.border} hover:${style.glow}` : 'bg-white border-slate-200 shadow-xl'}`}>
                  <div className={`absolute -right-4 -top-4 p-8 opacity-5 group-hover:opacity-10 transition-all duration-500 group-hover:scale-110 ${style.color}`}><PieChart className="w-40 h-40"/></div>
                  <p className={`text-sm font-black mb-3 tracking-wide uppercase ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{kpi.label}</p>
                  <h3 className={`text-4xl xl:text-5xl font-black bg-clip-text text-transparent bg-gradient-to-l ${theme === 'dark' ? style.gradient : 'from-slate-900 to-slate-600'}`}>
                    {(item.grandValues[kpi.name] || 0).toLocaleString()}
                  </h3>
               </div>
             );
          })}
        </div>
      )}

      {/* 3. Isometric / 3D Layout Section (Pseudo-3D) */}
      {mainKpi && barChartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 print:grid-cols-3 print:gap-4 print:break-inside-avoid">
          {/* Top/Bottom Isometric Branches */}
          <div className="col-span-1 space-y-8 flex flex-col justify-between print:space-y-4">
            {topBranch && (
              <div className={`p-8 rounded-[3rem] border backdrop-blur-3xl shadow-2xl relative overflow-visible flex-1 transition-transform hover:scale-105 ${theme === 'dark' ? 'bg-gradient-to-b from-[#020617]/90 to-[#0f172a]/90 border-emerald-500/40 shadow-[0_20px_50px_rgba(16,185,129,0.15)]' : 'bg-emerald-50 border-emerald-200'}`}>
                {/* 3D Drop effect */}
                <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full bg-emerald-500 blur-xl opacity-30 animate-pulse"></div>
                <div className="flex items-center gap-4 mb-6 text-emerald-500">
                  <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 backdrop-blur-md shadow-[0_0_15px_rgba(16,185,129,0.5)]"><TrendingUp className="w-8 h-8"/></div>
                  <h3 className="font-black text-lg tracking-wide">الذروة (Top Performer)</h3>
                </div>
                <p className={`text-4xl font-black mb-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{topBranch.branch}</p>
                <p className={`text-lg font-bold opacity-70`}>{topBranch.division}</p>
                <div className="mt-8 pt-6 border-t border-emerald-500/20 flex justify-between items-end relative">
                   <div>
                     <p className="text-sm font-bold opacity-60 mb-2">{mainKpi.label}</p>
                     <p className="text-3xl font-black text-emerald-400 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]">{(topBranch.values[mainKpi.name] || 0).toLocaleString()}</p>
                   </div>
                   <div className="text-sm font-black bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 px-4 py-2 rounded-full shadow-[0_0_15px_rgba(16,185,129,0.3)]">{topBranch.count} عمليات</div>
                </div>
              </div>
            )}
            {bottomBranch && (
              <div className={`p-8 rounded-[3rem] border backdrop-blur-3xl shadow-2xl relative overflow-visible flex-1 transition-transform hover:scale-105 ${theme === 'dark' ? 'bg-gradient-to-b from-[#020617]/90 to-[#0f172a]/90 border-rose-500/40 shadow-[0_20px_50px_rgba(225,29,72,0.15)]' : 'bg-rose-50 border-rose-200'}`}>
                <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full bg-rose-500 blur-xl opacity-20"></div>
                <div className="flex items-center gap-4 mb-6 text-rose-500">
                  <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-500/30 backdrop-blur-md shadow-[0_0_15px_rgba(225,29,72,0.5)]"><TrendingDown className="w-8 h-8"/></div>
                  <h3 className="font-black text-lg tracking-wide">الأدنى (Low Volume)</h3>
                </div>
                <p className={`text-4xl font-black mb-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{bottomBranch.branch}</p>
                <p className={`text-lg font-bold opacity-70`}>{bottomBranch.division}</p>
                <div className="mt-8 pt-6 border-t border-rose-500/20 flex justify-between items-end relative">
                   <div>
                     <p className="text-sm font-bold opacity-60 mb-2">{mainKpi.label}</p>
                     <p className="text-3xl font-black text-rose-400 drop-shadow-[0_0_10px_rgba(225,29,72,0.5)]">{(bottomBranch.values[mainKpi.name] || 0).toLocaleString()}</p>
                   </div>
                   <div className="text-sm font-black bg-rose-500/20 border border-rose-500/30 text-rose-400 px-4 py-2 rounded-full shadow-[0_0_15px_rgba(225,29,72,0.3)]">{bottomBranch.count} عمليات</div>
                </div>
              </div>
            )}
          </div>
          
          {/* Glassmorphism Pseudo-3D Bar Chart */}
          <div className={`col-span-1 lg:col-span-2 p-8 rounded-[3rem] border backdrop-blur-3xl shadow-2xl relative ${theme === 'dark' ? 'bg-[#020617]/90 border-cyan-500/20' : 'bg-white/90 border-slate-300'}`}>
            <h3 className="text-2xl font-black mb-8 flex items-center gap-3"><BarChart3 className="w-8 h-8 text-cyan-400 drop-shadow-[0_0_10px_rgba(6,182,212,0.8)]"/> تصنيف المحافظات (أعلى 10)</h3>
            <div className="h-[350px] w-full print:h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }} barSize={40}>
                  {/* Pseudo-3D effect using multiple dropshadows via CSS/SVG filters if possible, but here we'll use heavy gradients on Bars */}
                  <defs>
                    <linearGradient id="neonCyan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.4}/>
                    </linearGradient>
                    <linearGradient id="neonEmerald" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#047857" stopOpacity={0.4}/>
                    </linearGradient>
                    <linearGradient id="neonRose" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" stopOpacity={1}/>
                      <stop offset="100%" stopColor="#be123c" stopOpacity={0.4}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#ffffff10' : '#00000010'} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 13, fontWeight: '900' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 13, fontWeight: '900' }} tickFormatter={(val) => val.toLocaleString()} />
                  <Tooltip cursor={{ fill: theme === 'dark' ? '#ffffff05' : '#00000005' }} contentStyle={{ backgroundColor: theme === 'dark' ? '#0f172acc' : '#ffffffcc', borderRadius: '24px', border: '1px solid rgba(6,182,212,0.3)', backdropFilter: 'blur(20px)', color: theme === 'dark' ? '#fff' : '#000', fontWeight: '900', boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.5)' }} itemStyle={{ color: '#06b6d4', fontWeight: '900', fontSize: '18px' }} />
                  <Bar dataKey="value" radius={[15, 15, 0, 0]}>
                    {barChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === 0 ? 'url(#neonEmerald)' : index === barChartData.length - 1 ? 'url(#neonRose)' : 'url(#neonCyan)'} style={{ filter: 'drop-shadow(0 0 10px rgba(6,182,212,0.3))' }} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 4. The Glass Table (Advanced UI) */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print { 
          @page { size: landscape; margin: 5mm; }
          table { min-width: 0 !important; width: 100% !important; table-layout: fixed !important; }
          th, td { font-size: 8px !important; padding: 2px !important; white-space: normal !important; overflow-wrap: break-word !important; }
        }
      ` }} />
      <div className={`rounded-[3rem] border backdrop-blur-3xl shadow-2xl overflow-hidden print:break-before-page print:border-none print:shadow-none print:bg-transparent ${theme === 'dark' ? 'bg-[#020617]/80 border-cyan-500/20' : 'bg-white/90 border-slate-300'}`}>
        <div className={`p-8 border-b-2 flex items-center gap-4 print:hidden ${theme === 'dark' ? 'border-cyan-500/20 bg-white/5' : 'border-slate-200 bg-slate-50'}`}>
           <Table2 className="w-8 h-8 text-cyan-400 drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
           <h2 className="text-2xl font-black tracking-wide">البيانات التفصيلية (Smart Data Grid)</h2>
        </div>
        <div className="overflow-x-auto print:max-h-none print:overflow-visible p-1">
          <table className="w-full min-w-[1200px] print:min-w-0 text-sm text-center print:text-[8px] print:table-fixed border-collapse">
            <thead className="print:static print:shadow-none">
              <tr className={`${theme === 'dark' ? 'text-cyan-100/70 bg-gradient-to-r from-[#0f172a] to-[#020617] border-b border-cyan-500/30' : 'text-slate-600 bg-slate-200/50'}`}>
                <th className="p-5 font-black text-right pr-8 uppercase tracking-widest">الشعبة</th>
                <th className="p-5 font-black uppercase tracking-widest">الفرع / المحافظة</th>
                <th className="p-5 font-black uppercase tracking-widest">الإدخالات</th>
                {fields.map((f: any) => (
                  <th key={f.name} className="p-5 font-black uppercase tracking-widest">{f.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 print:divide-slate-300">
              {item.divisionRows.map((division: any, divIdx: number) => {
                let isDivisionFirst = true;
                const divisionRowSpan = division.branchRows.reduce((acc: number, b: any) => acc + (b.entries?.length || 1), 0);

                return (
                  <React.Fragment key={division.prefix}>
                    {division.branchRows.map((branch: any, brIdx: number) => {
                      const branchRowSpan = branch.entries?.length || 1;
                      const entriesList = branch.entries && branch.entries.length > 0 ? branch.entries : [{ isEmpty: true }];

                      return (
                        <React.Fragment key={`${division.prefix}-${branch.branch}`}>
                          {entriesList.map((entry: any, index: number) => {
                            const isBranchFirst = index === 0;
                            const renderDivisionCell = isDivisionFirst && isBranchFirst;
                            if (renderDivisionCell) isDivisionFirst = false;

                            return (
                              <tr key={`${branch.branch}-entry-${index}`} className={`transition-all duration-300 hover:scale-[1.01] ${theme === 'dark' ? 'hover:bg-cyan-900/20' : 'hover:bg-slate-100'} ${divIdx % 2 === 0 ? '' : (theme === 'dark' ? 'bg-[#0f172a]/40' : 'bg-slate-50/80')}`}>
                                {renderDivisionCell && <td rowSpan={divisionRowSpan} className={`p-4 font-black align-middle text-right pr-8 ${theme === 'dark' ? 'text-cyan-400 border-l border-white/10 bg-gradient-to-l from-white/5 to-transparent print:text-cyan-800' : 'text-cyan-700 border-l border-slate-200 bg-slate-100/50'}`}>{division.division}</td>}
                                {isBranchFirst && <td rowSpan={branchRowSpan} className={`p-4 font-bold align-middle ${theme === 'dark' ? 'text-slate-200 border-l border-white/10 print:text-slate-800' : 'text-slate-800 border-l border-slate-200'}`}>{branch.branch}</td>}
                                <td className="p-4">
                                  <span className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${entry.isEmpty ? (theme === 'dark' ? 'bg-rose-500/10 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-600 border-rose-200') : (theme === 'dark' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.2)]' : 'bg-emerald-50 text-emerald-600 border-emerald-200')}`}>
                                    {entry.isEmpty ? 0 : 1}
                                  </span>
                                </td>
                                {fields.map((f: any) => {
                                  const rawVal = entry[f.name];
                                  const displayVal = entry.isEmpty ? '-' : String(rawVal ?? '-');
                                  const isNumeric = f.type === 'number' || f.total;
                                  return (
                                    <td key={f.name} className={`p-4 whitespace-pre-wrap ${isNumeric ? 'font-mono font-bold text-lg' : ''} ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                      {isNumeric && rawVal ? Number(rawVal).toLocaleString() : displayVal}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </React.Fragment>
                );
              })}
              {/* Grand Total Row (Neon Styling) */}
              <tr className={`font-black text-xl shadow-[inset_0_20px_40px_rgba(0,0,0,0.5)] ${theme === 'dark' ? 'bg-gradient-to-r from-cyan-600 to-blue-700 text-white border-t border-cyan-400' : 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white'}`}>
                <td colSpan={2} className="p-8 text-right pr-8 rounded-br-[3rem] drop-shadow-md">المجموع الكلي للشعب الأربعة</td>
                <td className="p-8">
                  <span className="px-4 py-2 rounded-full text-base bg-white/20 border border-white/30 backdrop-blur-md shadow-inner">{item.grandCount}</span>
                </td>
                {fields.map((f: any) => {
                  const val = item.grandValues[f.name] !== undefined && item.grandValues[f.name] !== '' ? item.grandValues[f.name].toLocaleString() : '-';
                  return (
                    <td key={f.name} className="p-8 font-mono drop-shadow-md">{val}</td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ReportTotalView({ item, periodText, theme }: any) {
  // We keep this empty or remove it. Replacing it entirely with UnifiedGlassDashboard.
  return null;
}

function TabBtn({ href, active, icon, text, theme }: any) {
  return <Link href={href} className={`px-4 py-2 rounded-xl border flex items-center gap-2 text-sm font-black whitespace-nowrap ${active ? 'bg-cyan-600 text-white border-cyan-500' : theme === 'dark' ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>{icon}{text}</Link>;
}

function ReportCards({ groupedReports, theme, records, selectedMonth, selectedWeek }: any) {
  const isWeeklyReport = (report: any) => report?.period === 'weekly';
  const makeWeekId = (monthValue: string, weekNumber: number) => `${monthValue}-W${weekNumber}`;
  
  return <div className="space-y-8 print:hidden">{groupedReports.map((group:any) => <section key={group.title} className={`rounded-[2rem] border p-4 sm:p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/55 border-slate-700' : 'bg-white border-slate-200'}`}><div className="mb-4 flex items-center justify-between gap-3"><h2 className={`text-xl font-black border-r-4 pr-3 ${theme === 'dark' ? 'border-cyan-400 text-cyan-300' : 'border-cyan-600 text-cyan-700'}`}>{group.title}</h2><span className={`rounded-full px-3 py-1 text-xs font-black ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{group.reports.length} مواقف</span></div><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">{group.reports.map((report:any) => {
    // Calculate actual entries count for the selected period
    let entryCount = 0;
    const prefixes = ['central', 'western', 'southern', 'middle']; // DIVISION_PREFIXES equivalents
    prefixes.forEach(prefix => {
      const colName = `${prefix}_${report.key}`;
      const rows = records?.[colName] || [];
      const periodRows = rows.filter((row: any) => {
        if (isWeeklyReport(report)) return row.weekId === makeWeekId(selectedMonth, selectedWeek) || (row.periodMonth === selectedMonth && Number(row.weekNumber) === Number(selectedWeek));
        return row.month === selectedMonth || row.periodMonth === selectedMonth;
      });
      entryCount += periodRows.length;
    });

    return <Link key={report.key} href={`/departments/fuel-reports?report=${report.key}`} prefetch={true} className={`group p-6 rounded-[2rem] transition-all text-center flex flex-col items-center gap-4 shadow-lg border hover:-translate-y-1 ${theme === 'dark' ? 'bg-[#0a0f1c]/60 border-slate-700/50 hover:bg-cyan-600/10 hover:border-cyan-500/50' : 'bg-white border-slate-200 hover:bg-cyan-50 hover:border-cyan-300'}`}>
      <div className={`p-4 rounded-2xl border shadow-xl transition-transform duration-200 group-hover:scale-110 ${theme === 'dark' ? 'bg-slate-800 text-cyan-400 border-slate-700' : 'bg-slate-50 text-cyan-600 border-slate-100'}`}>
        {report.category === 'admin' ? <ShieldCheck className="w-10 h-10" /> : report.category === 'products' ? <Droplet className="w-10 h-10" /> : report.category === 'factories' ? <Factory className="w-10 h-10" /> : <Zap className="w-10 h-10" />}
      </div>
      <div>
        <h3 className={`text-lg font-black leading-snug mt-2 transition-colors ${theme === 'dark' ? 'text-slate-200 group-hover:text-white' : 'text-slate-800 group-hover:text-cyan-900'}`}>{report.title}</h3>
        <p className={`text-xs font-bold mt-2 px-3 py-1 rounded-full inline-block ${entryCount > 0 ? (theme === 'dark' ? 'bg-emerald-900/30 text-emerald-400' : 'bg-emerald-100 text-emerald-700') : (theme === 'dark' ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
          {isWeeklyReport(report) ? 'أسبوعي' : 'شهري'} — {entryCount > 0 ? `تم تسجيل ${entryCount} إدخال` : 'لا توجد إدخالات مسجلة'}
        </p>
      </div>
    </Link>;
  })}</div></section>)}</div>;
}


export default function FuelReportsPage() {
  return <Suspense fallback={null}><FuelReportsContent /></Suspense>;
}




const PRODUCT_GROUPS = [
  { name: 'البنزين بأنواعه (محسن، سوبر، عادي، ممتاز)', keys: ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز'] },
  { name: 'النفط الأبيض', keys: ['نفط أبيض'] },
  { name: 'زيت الغاز', keys: ['زيت الغاز'] },
  { name: 'الغاز السائل', keys: ['الغاز السائل'] }
];


function WeeklyInfographicDashboard({ records, selectedMonth, selectedWeek, theme, report, periodText }: any) {
  const allRows = React.useMemo(() => getWeeklyRows(records, report, selectedMonth, selectedWeek), [records, report, selectedMonth, selectedWeek]);
  const [activeGroupIndex, setActiveGroupIndex] = React.useState(0);

  const getGroupStats = React.useCallback((groupKeys: string[], groupName: string) => {
    // Top-level stats
    let grandTotalWeekly = 0;
    let grandTotalPrevious = 0;
    let grandTotalDaily = 0;

    const branchStationsMap = new Map<string, any>();

    // Per-product stats
    const productStats = new Map<string, any>();
    groupKeys.forEach(k => {
      productStats.set(k, { name: k, weeklyQty: 0, previousQty: 0, dailyAverage: 0, branches: new Map<string, any>(), govQty: 0, privQty: 0 });
    });

    const branchMap = new Map<string, any>(); // Aggregate for the whole group

    allRows.forEach((row: any) => {
      const branch = String(row.branch || '').trim();
      let prod = String(row.product || '').trim();
      
      // Normalize LPG and White Oil
      if (prod.includes('LPG') || prod.includes('الغاز السائل') || prod.includes('غاز سائل')) {
        prod = 'الغاز السائل';
      }
      if (prod === 'نفط ابيض') prod = 'نفط أبيض';

      const isVirtualTotal = row.id?.startsWith('virtual-total');
      
      if (!isVirtualTotal && branch !== 'المجموع الكلي للشعب') {
        const gov = Number(row.govStations) || 0;
        const priv = Number(row.privateStations) || 0;
        const current = branchStationsMap.get(branch) || { gov: 0, priv: 0 };
        current.gov = Math.max(current.gov, gov);
        current.priv = Math.max(current.priv, priv);
        branchStationsMap.set(branch, current);
      }

      if (!prod || isVirtualTotal || row.isGrandTotal) return;
      
      const matchedKey = groupKeys.find(k => prod === k);
      if (!matchedKey) return;

      const wQ = Number(row.weeklyQty) || 0;
      const pQ = Number(row.previousWeekQty) || 0;
      const dQ = Number(row.dailyAverage) || 0;
      const govQ = Number(row.govWeeklyQty) || 0;
      const privQ = Number(row.privateWeeklyQty) || 0;

      // Group Aggregate
      if (!branchMap.has(branch)) {
        branchMap.set(branch, { name: branch, division: row.division, weeklyQty: 0, previousQty: 0, dailyAverage: 0, govQty: 0, privQty: 0 });
      }
      const bData = branchMap.get(branch);
      bData.weeklyQty += wQ;
      bData.previousQty += pQ;
      bData.dailyAverage += dQ;
      bData.govQty += govQ;
      bData.privQty += privQ;

      grandTotalWeekly += wQ;
      grandTotalPrevious += pQ;
      grandTotalDaily += dQ;

      // Per-product Aggregate
      const pData = productStats.get(matchedKey);
      pData.weeklyQty += wQ;
      pData.previousQty += pQ;
      pData.dailyAverage += dQ;
      pData.govQty += govQ;
      pData.privQty += privQ;
      
      if (!pData.branches.has(branch)) {
        pData.branches.set(branch, { 
          name: branch, 
          division: row.division,
          weeklyQty: 0, 
          previousQty: 0,
          dailyAverage: 0,
          govStations: Number(row.govStations) || 0,
          privateStations: Number(row.privateStations) || 0
        });
      }
      const pbData = pData.branches.get(branch);
      pbData.weeklyQty += wQ;
      pbData.previousQty += pQ;
      pbData.dailyAverage += dQ;
    });

    let totalGovStations = 0;
    let totalPrivStations = 0;
    branchStationsMap.forEach(v => {
      totalGovStations += v.gov;
      totalPrivStations += v.priv;
    });

    const grandTotalStations = totalGovStations + totalPrivStations;
    const diff = grandTotalWeekly - grandTotalPrevious;
    const diffPercent = grandTotalPrevious ? ((diff / grandTotalPrevious) * 100).toFixed(1) : 0;
    const govPct = grandTotalStations > 0 ? (totalGovStations / grandTotalStations * 100).toFixed(1) : 0;

    // Process branch aggregates
    const branchList = Array.from(branchMap.values()).filter(b => b.name !== 'المجموع الكلي للشعب');
    branchList.sort((a, b) => b.weeklyQty - a.weeklyQty);
    const highestBranch = branchList.length > 0 ? branchList[0] : null;
    const lowestBranch = branchList.length > 0 ? branchList[branchList.length - 1] : null;

    // Process per-product details
    const activeProducts = Array.from(productStats.values()).filter(p => p.weeklyQty > 0);
    activeProducts.forEach(p => {
      const pBranches = Array.from(p.branches.values()).filter((b:any) => b.name !== 'المجموع الكلي للشعب');
      pBranches.sort((a:any, b:any) => b.weeklyQty - a.weeklyQty);
      p.highestBranch = pBranches.length > 0 ? pBranches[0] : null;
      p.lowestBranch = pBranches.length > 0 ? pBranches[pBranches.length - 1] : null;
      p.diff = p.weeklyQty - p.previousQty;
      p.diffPercent = p.previousQty ? ((p.diff / p.previousQty) * 100).toFixed(1) : 0;
    });

    return {
      groupName,
      grandTotalWeekly,
      grandTotalPrevious,
      grandTotalDaily,
      highestBranch,
      lowestBranch,
      grandTotalStations,
      totalGovStations,
      totalPrivStations,
      diff,
      diffPercent,
      govPct,
      pieData: [
        { name: 'حكومية', value: totalGovStations, color: '#3b82f6' },
        { name: 'أهلية', value: totalPrivStations, color: '#10b981' }
      ],
      barData: branchList.slice(0, 10),
      activeProducts
    };
  }, [allRows]);

  const activeGroup = PRODUCT_GROUPS[activeGroupIndex];
  const stats = React.useMemo(() => getGroupStats(activeGroup.keys, activeGroup.name), [getGroupStats, activeGroup]);

  const printDashboard = () => {
    const og = document.title;
    document.title = report?.title || 'التحليل الشامل';
    window.print();
    document.title = og;
  };

  return (
    <div className="space-y-10 animate-in fade-in zoom-in-95 duration-700 font-sans">
      
      {/* 1. Header / Phygital Element (Ultra Cinematic) */}
      <div className={`relative overflow-visible rounded-[3rem] p-10 border shadow-2xl backdrop-blur-3xl print:hidden ${theme === 'dark' ? 'bg-[#020617]/80 border-cyan-500/20 shadow-[0_0_80px_rgba(6,182,212,0.15)]' : 'bg-white/80 border-slate-300/50 shadow-[0_20px_60px_rgba(0,0,0,0.1)]'}`}>
        
        {/* Cinematic Orbs & Lighting */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/20 blur-[120px] rounded-full pointer-events-none mix-blend-screen"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-500/20 blur-[120px] rounded-full pointer-events-none mix-blend-screen"></div>
        
        <div className="relative z-10 flex flex-col xl:flex-row justify-between items-center gap-10">
          
          <div className="flex-1 text-right z-10 lg:pr-6">
            <h1 className={`text-4xl md:text-5xl font-black leading-tight tracking-tight mb-4 ${theme === 'dark' ? 'bg-clip-text text-transparent bg-gradient-to-l from-cyan-300 via-cyan-400 to-indigo-400 drop-shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'text-slate-900 drop-shadow-md'}`}>التحليل الشامل - {periodText}</h1>
            <p className={`text-xl font-bold tracking-wide flex items-center gap-3 ${theme === 'dark' ? 'text-cyan-100/70' : 'text-slate-500'}`}>
               <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
               لوحة القيادة الذكية التفاعلية (Interactive Smart UI)
            </p>
          </div>
          
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-4 z-20 justify-center">
             <div className={`flex flex-wrap gap-3 p-3 rounded-[2rem] border backdrop-blur-2xl ${theme === 'dark' ? 'bg-white/5 border-white/10 shadow-[0_0_30px_rgba(0,0,0,0.3)]' : 'bg-slate-100/50 border-slate-200'}`}>
               {PRODUCT_GROUPS.map((g, i) => (
                 <button
                   key={i}
                   onClick={() => setActiveGroupIndex(i)}
                   className={`px-6 py-3 rounded-2xl text-sm font-black transition-all duration-300 hover:scale-105 ${activeGroupIndex === i ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-[0_10px_20px_rgba(6,182,212,0.4)] border border-cyan-400/50' : theme === 'dark' ? 'bg-transparent text-slate-400 hover:text-cyan-300 hover:bg-white/5 border border-transparent' : 'bg-transparent text-slate-500 hover:text-cyan-600 border border-transparent'}`}
                 >
                   {g.name}
                 </button>
               ))}
             </div>
             
             <button onClick={printDashboard} className={`px-8 py-4 rounded-[2rem] font-black flex items-center justify-center gap-3 transition-all duration-300 shadow-[0_10px_30px_rgba(0,0,0,0.3)] hover:scale-105 hover:shadow-[0_0_40px_rgba(6,182,212,0.4)] ${theme === 'dark' ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white border border-cyan-400/30' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
               <Printer className="w-6 h-6"/> طباعة (A4)
             </button>
          </div>
        </div>
      </div>

      <div className={`p-8 md:p-12 rounded-[3rem] border backdrop-blur-3xl shadow-2xl ${theme === 'dark' ? 'bg-gradient-to-b from-[#020617]/90 to-[#0f172a]/90 border-cyan-500/20' : 'bg-white/90 border-slate-300'}`}>
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-black text-cyan-400 mb-3 drop-shadow-[0_0_10px_rgba(6,182,212,0.5)]">مؤشرات التوزيع - {stats.groupName}</h2>
          <p className="text-xl font-bold text-slate-400">{periodText}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
          <div className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl shadow-xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-3 ${theme === 'dark' ? 'bg-[#0f172a]/80 border-blue-500/30 hover:shadow-[0_0_40px_rgba(59,130,246,0.3)]' : 'bg-blue-50/50 border-blue-200'}`}>
            <div className="absolute -right-4 -top-4 p-8 opacity-10 group-hover:scale-110 transition-transform"><TrendingUp className="w-40 h-40 text-blue-500"/></div>
            <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">الكمية المجهزة الكلية (لتر)</h3>
            <div className={`text-4xl md:text-5xl font-black mb-4 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{stats.grandTotalWeekly.toLocaleString()}</div>
            <div className={`text-base font-black flex items-center gap-2 ${stats.diff > 0 ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'text-rose-400 drop-shadow-[0_0_8px_rgba(225,29,72,0.5)]'}`} dir="ltr">
              {stats.diff > 0 ? '+' : ''}{stats.diffPercent}% ({stats.diff.toLocaleString()})
            </div>
          </div>
          <div className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl shadow-xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-3 ${theme === 'dark' ? 'bg-[#0f172a]/80 border-purple-500/30 hover:shadow-[0_0_40px_rgba(168,85,247,0.3)]' : 'bg-purple-50/50 border-purple-200'}`}>
            <div className="absolute -right-4 -top-4 p-8 opacity-10 group-hover:scale-110 transition-transform"><BarChart3 className="w-40 h-40 text-purple-500"/></div>
            <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">المعدل اليومي الكلي</h3>
            <div className={`text-4xl md:text-5xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{stats.grandTotalDaily.toLocaleString()}</div>
          </div>
          <div className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl shadow-xl relative overflow-hidden group transition-all duration-500 hover:-translate-y-3 ${theme === 'dark' ? 'bg-[#0f172a]/80 border-emerald-500/30 hover:shadow-[0_0_40px_rgba(16,185,129,0.3)]' : 'bg-emerald-50/50 border-emerald-200'}`}>
            <div className="absolute -right-4 -top-4 p-8 opacity-10 group-hover:scale-110 transition-transform"><TrendingDown className="w-40 h-40 text-emerald-500"/></div>
            <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">الكمية للأسبوع السابق</h3>
            <div className={`text-4xl md:text-5xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{stats.grandTotalPrevious.toLocaleString()}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
          <div className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl shadow-xl flex items-center justify-around ${theme === 'dark' ? 'bg-gradient-to-b from-[#0f172a]/60 to-[#020617]/60 border-cyan-500/20' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-center border-l-2 border-slate-700/50 pl-8 w-1/2">
              <p className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">أكثر الفروع تجهيزاً</p>
              <p className={`text-3xl md:text-4xl font-black drop-shadow-md mb-2 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`}>{stats.highestBranch?.name || '-'}</p>
              <p className="text-2xl font-black text-white">{stats.highestBranch?.weeklyQty?.toLocaleString() || 0}</p>
            </div>
            <div className="text-center pr-8 w-1/2">
              <p className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">أقل الفروع تجهيزاً</p>
              <p className={`text-3xl md:text-4xl font-black drop-shadow-md mb-2 ${theme === 'dark' ? 'text-rose-400' : 'text-rose-600'}`}>{stats.lowestBranch?.name || '-'}</p>
              <p className="text-2xl font-black text-white">{stats.lowestBranch?.weeklyQty?.toLocaleString() || 0}</p>
            </div>
          </div>

          <div className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl shadow-xl flex items-center justify-around ${theme === 'dark' ? 'bg-gradient-to-b from-[#0f172a]/60 to-[#020617]/60 border-cyan-500/20' : 'bg-slate-50 border-slate-200'}`}>
            <div className="h-32 w-32 relative drop-shadow-[0_0_15px_rgba(6,182,212,0.3)]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats.pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={8} dataKey="value" stroke="none" isAnimationActive={true}>
                    {stats.pieData.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip cursor={{ fill: theme === 'dark' ? '#ffffff05' : '#00000005' }} contentStyle={{ backgroundColor: theme === 'dark' ? '#0f172acc' : '#ffffffcc', borderRadius: '16px', border: '1px solid rgba(6,182,212,0.3)', backdropFilter: 'blur(10px)', color: theme === 'dark' ? '#fff' : '#000', fontWeight: '900' }} formatter={(value: any) => value?.toLocaleString() || ''} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex items-center justify-center font-black text-2xl text-cyan-400 drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]">{stats.grandTotalStations}</div>
            </div>
            <div>
              <p className="text-base font-black text-slate-400 uppercase tracking-widest mb-4">إحصائيات المحطات (العدد الكلي)</p>
              <div className="space-y-4">
                <div className="flex items-center gap-3"><div className="w-4 h-4 rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.8)]"></div><span className="font-black text-lg">حكومي: <span className="text-blue-400">{stats.totalGovStations} محطة</span></span></div>
                <div className="flex items-center gap-3"><div className="w-4 h-4 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)]"></div><span className="font-black text-lg">أهلي: <span className="text-emerald-400">{stats.totalPrivStations} محطة</span></span></div>
              </div>
            </div>
          </div>
        </div>

        <h3 className="text-3xl font-black mb-8 text-cyan-400 border-b-2 border-cyan-500/30 pb-4 drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]">تفاصيل المنتجات ضمن ({stats.groupName})</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12 print:block">
          {stats.activeProducts.map((p: any, idx: number) => (
            <div key={idx} className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl shadow-xl transition-all duration-500 hover:-translate-y-2 ${theme === 'dark' ? 'bg-[#0f172a]/50 border-cyan-500/30 hover:border-cyan-400 hover:shadow-[0_0_40px_rgba(6,182,212,0.2)]' : 'bg-white border-slate-200 hover:border-cyan-300'} print:break-before-page print:w-full print:mb-8 print:shadow-none print:border-slate-300`}>
              <div className="flex justify-between items-center mb-6 border-b-2 border-slate-700/50 pb-6 print:border-slate-300">
                <h4 className="text-2xl font-black text-cyan-300 drop-shadow-[0_0_5px_rgba(6,182,212,0.5)] print:text-cyan-800">{p.name}</h4>
                <div className="text-3xl font-black text-white print:text-slate-900">{p.weeklyQty.toLocaleString()} <span className="text-sm text-slate-500">لتر</span></div>
              </div>
              
              <div className="grid grid-cols-2 gap-6 mb-6">
                <div className="bg-slate-800/40 p-5 rounded-[1.5rem] border border-slate-700/50 print:bg-slate-50 print:border-slate-200">
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">المعدل اليومي</p>
                  <p className="text-xl font-black text-white print:text-slate-900">{p.dailyAverage.toLocaleString()}</p>
                </div>
                <div className="bg-slate-800/40 p-5 rounded-[1.5rem] border border-slate-700/50 print:bg-slate-50 print:border-slate-200">
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">الأسبوع السابق</p>
                  <p className="text-xl font-black text-white print:text-slate-900">{p.previousQty.toLocaleString()}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-8">
                <div className="border-2 border-blue-500/30 bg-blue-900/20 p-5 rounded-[1.5rem] shadow-[0_0_15px_rgba(59,130,246,0.1)] print:border-blue-200 print:bg-blue-50 print:shadow-none">
                  <p className="text-xs font-black text-blue-400 uppercase tracking-widest mb-2 print:text-blue-700">تجهيز الحكومي</p>
                  <p className="text-xl font-black text-blue-100 print:text-blue-900">{p.govQty.toLocaleString()}</p>
                </div>
                <div className="border-2 border-emerald-500/30 bg-emerald-900/20 p-5 rounded-[1.5rem] shadow-[0_0_15px_rgba(16,185,129,0.1)] print:border-emerald-200 print:bg-emerald-50 print:shadow-none">
                  <p className="text-xs font-black text-emerald-400 uppercase tracking-widest mb-2 print:text-emerald-700">تجهيز الأهلي</p>
                  <p className="text-xl font-black text-emerald-100 print:text-emerald-900">{p.privQty.toLocaleString()}</p>
                </div>
              </div>

              <div className="bg-slate-900/60 rounded-[1.5rem] p-6 border-2 border-slate-700/50 shadow-inner print:bg-slate-50 print:border-slate-200 print:shadow-none">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-base font-black text-emerald-400 drop-shadow-[0_0_5px_rgba(16,185,129,0.5)] print:text-emerald-700 print:drop-shadow-none">الفرع الأعلى تجهيزاً</span>
                  <span className="text-lg font-black text-white print:text-slate-900">{p.highestBranch?.name || '-'} <span className="text-slate-400 text-sm">({p.highestBranch?.weeklyQty?.toLocaleString() || 0})</span></span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-base font-black text-rose-400 drop-shadow-[0_0_5px_rgba(225,29,72,0.5)] print:text-rose-700 print:drop-shadow-none">الفرع الأقل تجهيزاً</span>
                  <span className="text-lg font-black text-white print:text-slate-900">{p.lowestBranch?.name || '-'} <span className="text-slate-400 text-sm">({p.lowestBranch?.weeklyQty?.toLocaleString() || 0})</span></span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {stats.activeProducts.length === 1 && (
          <div className="mt-16 animate-in fade-in slide-in-from-bottom-10 duration-700">
            <h3 className="text-3xl font-black mb-10 text-cyan-400 border-b-2 border-cyan-500/30 pb-4 drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]">التفاصيل حسب المناطق والفروع (الانتشار الجغرافي)</h3>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
              {(() => {
                const p = stats.activeProducts[0];
                const divMap = new Map<string, any[]>();
                Array.from(p.branches.values()).forEach((b: any) => {
                  if (b.name === 'المجموع الكلي للشعب') return;
                  const div = b.division || 'أخرى';
                  if (!divMap.has(div)) divMap.set(div, []);
                  divMap.get(div)!.push(b);
                });
                return Array.from(divMap.entries()).map(([divName, branches], divIdx) => {
                  // Determine a theme color based on division name
                  let colorClass = 'text-blue-400 border-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.3)] bg-blue-900/10';
                  if (divName.includes('شمال')) colorClass = 'text-orange-400 border-orange-500/50 shadow-[0_0_15px_rgba(249,115,22,0.3)] bg-orange-900/10';
                  else if (divName.includes('جنوب')) colorClass = 'text-emerald-400 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.3)] bg-emerald-900/10';
                  else if (divName.includes('وسط')) colorClass = 'text-purple-400 border-purple-500/50 shadow-[0_0_15px_rgba(168,85,247,0.3)] bg-purple-900/10';
                  else if (divName.includes('مركز')) colorClass = 'text-rose-400 border-rose-500/50 shadow-[0_0_15px_rgba(225,29,72,0.3)] bg-rose-900/10';

                  return (
                    <div key={divIdx} className={`p-8 rounded-[2.5rem] border backdrop-blur-2xl transition-all duration-300 hover:scale-[1.01] ${theme === 'dark' ? `border-slate-700/50 ${colorClass.split(' ')[3]}` : 'bg-slate-50 border-slate-200'} ${colorClass.split(' ')[2]}`}>
                      <h4 className={`text-2xl font-black mb-8 border-b-2 pb-3 inline-block drop-shadow-md ${colorClass.split(' ')[0]} ${theme === 'dark' ? colorClass.split(' ')[1] : 'border-slate-300'}`}>{divName}</h4>
                      <div className="flex flex-col gap-5">
                        {branches.map((b: any, bIdx: number) => {
                          const diff = b.weeklyQty - b.previousQty;
                          const isP = diff > 0;
                          return (
                            <div key={bIdx} className={`p-6 rounded-[1.5rem] border-2 flex flex-col gap-5 transition-all duration-300 hover:border-cyan-500/70 hover:shadow-[0_0_20px_rgba(6,182,212,0.2)] ${theme === 'dark' ? 'bg-[#0f172a]/80 border-slate-700/50' : 'bg-white border-slate-300'}`}>
                              <div className="flex justify-between items-center border-b-2 border-slate-700/30 pb-3">
                                <span className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{b.name}</span>
                                <span className={`text-xs px-3 py-1.5 rounded-xl font-black border ${theme === 'dark' ? 'bg-slate-800/80 text-slate-300 border-slate-600' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                                  محطات: {b.govStations} حكومي / {b.privateStations} أهلي
                                </span>
                              </div>
                              <div className="grid grid-cols-4 gap-4 text-center text-sm">
                                <div>
                                  <div className="text-slate-400 text-[10px] uppercase tracking-widest font-black mb-2">المجهزة أسبوعياً</div>
                                  <div className="font-black text-lg text-blue-400 drop-shadow-[0_0_5px_rgba(59,130,246,0.5)]">{b.weeklyQty.toLocaleString()}</div>
                                </div>
                                <div>
                                  <div className="text-slate-400 text-[10px] uppercase tracking-widest font-black mb-2">الأسبوع السابق</div>
                                  <div className="font-black text-lg text-slate-200">{b.previousQty.toLocaleString()}</div>
                                </div>
                                <div>
                                  <div className="text-slate-400 text-[10px] uppercase tracking-widest font-black mb-2">المعدل اليومي</div>
                                  <div className="font-black text-lg text-cyan-400">{b.dailyAverage.toLocaleString()}</div>
                                </div>
                                <div>
                                  <div className="text-slate-400 text-[10px] uppercase tracking-widest font-black mb-2">الفرق</div>
                                  <div className={`font-black text-lg drop-shadow-md ${isP ? 'text-emerald-400' : 'text-rose-400'}`} dir="ltr">
                                    {isP ? '+' : ''}{diff.toLocaleString()}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
