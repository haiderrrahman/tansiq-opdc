"use client";

import React, { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { BarChart3, Download, FileDown, FileText, Home, Printer, Table2 } from 'lucide-react';
import Link from 'next/link';
import { BRANCH_REPORTS, CATEGORY_TITLES, DIVISION_LABELS, DIVISION_PREFIXES, DIVISION_PROVINCES, getCollectionName, type BranchReportConfig, type ReportField } from '@/lib/branchReports';
import { exportReportXlsx, sanitizeXlsxFileName } from '@/lib/xlsxReports';

const todayMonth = () => `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;
const getDaysInMonth = (monthValue: string) => {
  const [year, month] = String(monthValue || todayMonth()).split('-').map(Number);
  return new Date(year || new Date().getFullYear(), month || 1, 0).getDate();
};
const getWeekRange = (monthValue: string, weekNumber: number) => {
  const days = getDaysInMonth(monthValue);
  const week = Math.min(Math.max(Number(weekNumber) || 1, 1), 4);
  const start = week === 1 ? 1 : week === 2 ? 8 : week === 3 ? 15 : 22;
  const end = week === 1 ? 7 : week === 2 ? 14 : week === 3 ? 21 : days;
  return { start, end, label: `الأسبوع ${week}: من يوم ${start} إلى ${end}` };
};
const makeWeekId = (monthValue: string, weekNumber: number) => `${monthValue}-W${weekNumber}`;
const isWeeklyReport = (report?: BranchReportConfig | null) => report?.period === 'weekly';
const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function FuelReportsContent() {
  const searchParams = useSearchParams();
  const activeReportKey = searchParams.get('report') || '';
  const activeReport = BRANCH_REPORTS.find((r) => r.key === activeReportKey) || null;
  const [theme, setTheme] = useState('dark');
  const [selectedMonth, setSelectedMonth] = useState(todayMonth());
  const [selectedWeek, setSelectedWeek] = useState(1);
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
        const entries = periodRows.filter((row) => String(row.branch || '').trim() === province);
        const values: Record<string, any> = {};
        dataFields.forEach((field) => {
          if (numericKeys.includes(field.name) || field.type === 'number') values[field.name] = entries.reduce((sum, row) => sum + toNumber(row[field.name]), 0);
          else values[field.name] = Array.from(new Set(entries.map((row) => String(row[field.name] ?? '').trim()).filter(Boolean))).slice(0, 4).join(' / ');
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
    const fields: ReportField[] = [{ name: 'division', label: 'الشعبة' }, { name: 'branch', label: 'الفرع / المحافظة' }, { name: 'count', label: 'عدد الإدخالات', type: 'number' }, ...activeTotal.dataFields];
    await exportReportXlsx({
      fileName: `الموقف_الكلي_${sanitizeXlsxFileName(activeTotal.report.title)}_${isWeeklyReport(activeTotal.report) ? makeWeekId(selectedMonth, selectedWeek) : selectedMonth}`,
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
    const fields: ReportField[] = [{ name: 'division', label: 'الشعبة' }, { name: 'branch', label: 'الفرع / المحافظة' }, { name: 'count', label: 'عدد الإدخالات', type: 'number' }, ...activeTotal.dataFields];
    const rows = getExportRows(activeTotal);
    const columnCount = fields.length + 1;
    const fontSize = columnCount > 18 ? 5.8 : columnCount > 14 ? 6.5 : columnCount > 10 ? 7.5 : 9;
    const colWidthPct = (100 / columnCount).toFixed(2);
    const colGroup = `<col style="width:28px"/>` + fields.map(() => `<col style="width:${colWidthPct}%"/>`).join('');
    const htmlRows = rows.map((row, index) => {
      const isTotal = String(row.branch).includes('مجموع');
      const style = isTotal ? 'background:#e2e8f0;font-weight:900;' : '';
      return `<tr style="${style}"><td>${index + 1}</td>${fields.map((f) => `<td>${printEscape(row[f.name] ?? '')}</td>`).join('')}</tr>`;
    }).join('');
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>${printEscape(activeTotal.report.title)}</title><style>@page{size:landscape;margin:5mm 4mm}*{box-sizing:border-box;margin:0;padding:0}html,body{width:100%;direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#111827;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.title{background:#1e3a8a;color:#fff;text-align:center;font-weight:900;font-size:13px;line-height:1.6;padding:6px 4px;border:1px solid #111}.meta{background:#dbeafe;color:#111;text-align:center;font-weight:900;font-size:10px;padding:5px 4px;border:1px solid #111;border-top:0;margin-bottom:4px}table{width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl}th,td{border:1px solid #111;text-align:center;vertical-align:middle;padding:2px 1px;font-size:${fontSize}px;font-weight:800;line-height:1.3;white-space:normal;word-break:break-all;overflow-wrap:anywhere}th{background:#e5e7eb;font-weight:900;font-size:${Math.max(fontSize - 0.5, 5)}px}tr:nth-child(even) td{background:#f8fafc}</style></head><body><div class="title">شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</div><div class="meta">${printEscape(activeTotal.report.title)} / ${printEscape(periodText)}</div><table><colgroup>${colGroup}</colgroup><thead><tr><th>ت</th>${fields.map((f) => `<th>${printEscape(f.label)}</th>`).join('')}</tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;
    
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 500);
    } else {
      const w = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
      if (!w) return window.print();
      w.document.open(); w.document.write(html); w.document.write('<script>window.print(); window.onafterprint=function(){window.close();};<\\/script>'); w.document.close();
    }
  };

  return (
    <DashboardLayout>
      <div className={`min-h-screen p-4 sm:p-6 lg:p-8 transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0f172a] text-white' : 'bg-slate-100 text-slate-900'}`} dir="rtl">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className={`rounded-[2rem] border p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/70 border-slate-700' : 'bg-white border-slate-200'}`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div><h1 className="text-2xl sm:text-3xl font-black flex items-center gap-3 leading-10"><FileText className="w-7 h-7 text-cyan-400" /> شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h1><p className="text-sm font-bold text-slate-400 mt-2">كل المواقف شهرية ما عدا موقف تجهيز محطات تعبئة الوقود فهو أسبوعي.</p></div>
              <div className="flex flex-wrap gap-2 no-print">
                <input type="month" value={selectedMonth} onChange={(e)=>setSelectedMonth(e.target.value)} className={`border rounded-xl px-4 py-2.5 text-sm font-black outline-none ${theme === 'dark' ? 'bg-slate-800 border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                {activeReport && isWeeklyReport(activeReport) && <select value={selectedWeek} onChange={(e)=>setSelectedWeek(Number(e.target.value))} className={`border rounded-xl px-4 py-2.5 text-sm font-black outline-none ${theme === 'dark' ? 'bg-slate-800 border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}>{[1,2,3,4].map((week) => { const r = getWeekRange(selectedMonth, week); return <option key={week} value={week}>{r.label}</option>; })}</select>}
                {activeTotal && <><button type="button" onClick={printTotalPdf} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black flex items-center gap-2"><Printer className="w-4 h-4"/> حفظ PDF</button><button type="button" onClick={exportTotalExcel} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black flex items-center gap-2"><Download className="w-4 h-4"/> حفظ Excel</button></>}
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pt-4 no-print"><TabBtn href="/departments/fuel-reports" active={!activeReport} icon={<Home className="w-4 h-4"/>} text="الرئيسية" theme={theme} /></div>
          </div>

          {!activeReport && <ReportCards groupedReports={groupedReports} theme={theme} />}
          {activeTotal && !isWeeklyReport(activeTotal.report) && <ReportTotalView item={activeTotal} periodText={periodText} theme={theme} />}
          {activeTotal && isWeeklyReport(activeTotal.report) && <WeeklyQuantitiesViews records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} theme={theme} report={activeTotal.report} periodText={periodText} />}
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
    allRows = allRows.concat(periodRows.map((r: any) => ({ ...r, division: DIVISION_LABELS[prefix] })));
  });

  const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'المجموع', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل'];
  const getProductOrder = (p: string) => {
    const idx = productsOrder.findIndex(x => x === String(p).trim());
    return idx === -1 ? 99 : idx;
  };

  const benzeneProducts = ['بنزين سوبر', 'سوبر', 'بنزين محسن', 'محسن', 'بنزين عادي', 'عادي', 'بنزين ممتاز', 'ممتاز'];
  const processedRows: any[] = [];
  const branchRowsMap = new Map<string, any[]>();
  
  allRows.forEach(r => {
    const b = `${r.division}-${r.branch}`;
    if (!branchRowsMap.has(b)) branchRowsMap.set(b, []);
    branchRowsMap.get(b)!.push(r);
  });

  branchRowsMap.forEach((branchRows, branchKey) => {
    let hasTotal = false;
    const benzeneRows: any[] = [];
    
    branchRows.forEach(r => {
      processedRows.push(r);
      const prod = String(r.product || '').trim();
      if (prod === 'المجموع') hasTotal = true;
      if (benzeneProducts.includes(prod)) benzeneRows.push(r);
    });
    
    if (!hasTotal && benzeneRows.length > 0) {
      const anyR = benzeneRows[0];
      const totalRow = {
        ...anyR,
        product: 'المجموع',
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

  return allRows;
};

function WeeklyQuantitiesViews({ records, selectedMonth, selectedWeek, theme, report, periodText }: any) {
  const allRows = useMemo(() => getWeeklyRows(records, report, selectedMonth, selectedWeek), [records, report, selectedMonth, selectedWeek]);

  // Derived Analytical Data
  const branchMap = new Map<string, any>();
  const productMap = new Map<string, any>();
  
  allRows.forEach(row => {
    const branch = String(row.branch || '').trim();
    const prod = String(row.product || '').trim();
    const isBenzeneSum = prod === 'المجموع';
    
    // Stations per branch (only count once per branch)
    if (!branchMap.has(branch)) {
      branchMap.set(branch, {
        division: row.division,
        govStations: Number(row.govStations) || 0,
        privateStations: Number(row.privateStations) || 0,
        totalStations: (Number(row.govStations) || 0) + (Number(row.privateStations) || 0),
        totalWeeklyQty: 0,
        totalPrevQty: 0
      });
    }
    
    // Accumulate total qty per branch (excluding 'المجموع' to avoid double counting if individual benzenes are present)
    if (!isBenzeneSum) {
      const b = branchMap.get(branch);
      b.totalWeeklyQty += Number(row.weeklyQty) || 0;
      b.totalPrevQty += Number(row.previousWeekQty) || 0;
    }
    
    // Accumulate per product
    if (!isBenzeneSum && !['بنزين سوبر', 'بنزين محسن', 'بنزين عادي'].includes(prod) || (isBenzeneSum && prod === 'المجموع')) {
      const pKey = isBenzeneSum ? 'مجموع البنزين' : prod;
      if (!productMap.has(pKey)) {
        productMap.set(pKey, { weeklyQty: 0, dailyAvg: 0, prevQty: 0 });
      }
      const p = productMap.get(pKey);
      p.weeklyQty += Number(row.weeklyQty) || 0;
      p.dailyAvg += Number(row.dailyAverage) || 0;
      p.prevQty += Number(row.previousWeekQty) || 0;
    }
  });

  const branchStats = Array.from(branchMap.entries()).map(([name, data]) => ({ name, ...data }));
  branchStats.sort((a, b) => b.totalWeeklyQty - a.totalWeeklyQty);
  
  const highestBranch = branchStats[0];
  const lowestBranch = branchStats[branchStats.length - 1];
  
  const highestGov = [...branchStats].sort((a, b) => b.govStations - a.govStations)[0];
  const lowestGov = [...branchStats].sort((a, b) => a.govStations - b.govStations)[0];
  const highestPriv = [...branchStats].sort((a, b) => b.privateStations - a.privateStations)[0];
  const lowestPriv = [...branchStats].sort((a, b) => a.privateStations - b.privateStations)[0];

  const totalGovStations = branchStats.reduce((s, b) => s + b.govStations, 0);
  const totalPrivStations = branchStats.reduce((s, b) => s + b.privateStations, 0);
  const grandTotalStations = totalGovStations + totalPrivStations;

  return (
    <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
      <div className={`rounded-[2rem] border shadow-2xl overflow-hidden ${theme === 'dark' ? 'bg-slate-900/70 border-slate-700' : 'bg-white border-slate-200'}`}>
        <div className="p-5 text-center border-b border-slate-700 bg-gradient-to-r from-transparent via-cyan-950/30 to-transparent">
          <h2 className="text-2xl font-black leading-10">{report.title} (التفصيلي)</h2>
          <p className="font-bold text-cyan-400 mt-1">{periodText}</p>
        </div>
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full min-w-[1200px] text-sm text-center relative">
            <thead className="sticky top-0 z-10 shadow-md">
              <tr className={theme === 'dark' ? 'bg-slate-800 text-cyan-300' : 'bg-slate-100 text-cyan-800'}>
                <th className="border border-slate-700 p-3">الشعبة</th>
                <th className="border border-slate-700 p-3">الفرع / المحافظة</th>
                <th className="border border-slate-700 p-3">المنتوج</th>
                <th className="border border-slate-700 p-3">عدد منافذ الغاز</th>
                <th className="border border-slate-700 p-3">زيت الغاز</th>
                <th className="border border-slate-700 p-3">النفط الأبيض</th>
                <th className="border border-slate-700 p-3">محطات حكومي</th>
                <th className="border border-slate-700 p-3">محطات أهلي</th>
                <th className="border border-slate-700 p-3">مجهزة أسبوعياً</th>
                <th className="border border-slate-700 p-3">تجهيز أسبوع سابق</th>
                <th className="border border-slate-700 p-3">المعدل اليومي</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const groupedRows: { branch: string, rows: any[] }[] = [];
                let currentGroup: { branch: string, rows: any[] } | null = null;
                allRows.forEach(row => {
                  const branchKey = `${row.division}-${row.branch}`;
                  if (!currentGroup || currentGroup.branch !== branchKey) {
                    currentGroup = { branch: branchKey, rows: [] };
                    groupedRows.push(currentGroup);
                  }
                  currentGroup.rows.push(row);
                });

                if (groupedRows.length === 0) {
                  return <tr><td colSpan={11} className="p-8 text-slate-400">لا توجد بيانات مسجلة لهذا الأسبوع</td></tr>;
                }

                return groupedRows.map((group, groupIndex) => 
                  group.rows.map((row, rowIndex) => {
                    const isFirst = rowIndex === 0;
                    const rowSpan = group.rows.length;
                    const isSumRow = String(row.product).includes('المجموع');
                    return (
                      <tr key={`${groupIndex}-${rowIndex}`} className={`odd:bg-slate-950/20 hover:bg-slate-800/50 ${isSumRow ? 'bg-amber-900/20 font-black' : ''}`}>
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 font-bold align-middle">{row.division}</td>}
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 font-bold text-cyan-300 align-middle">{row.branch}</td>}
                        <td className="border border-slate-700 p-2 font-bold text-emerald-300">{row.product}</td>
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 align-middle">{row.gasOutlets}</td>}
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 align-middle">{row.gasOilOutlets}</td>}
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 align-middle">{row.whiteOilOutlets}</td>}
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 align-middle">{row.govStations}</td>}
                        {isFirst && <td rowSpan={rowSpan} className="border border-slate-700 p-2 align-middle">{row.privateStations}</td>}
                        <td className="border border-slate-700 p-2 text-rose-300">{(Number(row.weeklyQty) || 0).toLocaleString()}</td>
                        <td className="border border-slate-700 p-2">{(Number(row.previousWeekQty) || 0).toLocaleString()}</td>
                        <td className="border border-slate-700 p-2 font-black text-cyan-200">{(Number(row.dailyAverage) || 0).toLocaleString()}</td>
                      </tr>
                    );
                  })
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`rounded-[2rem] border shadow-2xl overflow-hidden ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
        <div className="p-5 text-center border-b border-slate-700 bg-gradient-to-r from-transparent via-purple-900/30 to-transparent">
          <h2 className="text-2xl font-black leading-10">الموقف التحليلي (الملخص الأسبوعي)</h2>
          <p className="font-bold text-purple-400 mt-1">مقارنات وتحليلات إحصائية</p>
        </div>
        
        <div className="p-6 grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="text-lg font-black text-emerald-400 border-b border-slate-700 pb-2">الكميات المجهزة لكل منتوج</h3>
            <table className="w-full text-sm text-center">
              <thead>
                <tr className="bg-slate-800 text-emerald-200">
                  <th className="p-3 border border-slate-700">المنتوج</th>
                  <th className="p-3 border border-slate-700">مجهزة هذا الأسبوع</th>
                  <th className="p-3 border border-slate-700">مجهزة أسبوع سابق</th>
                  <th className="p-3 border border-slate-700">الفرق</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(productMap.entries()).map(([name, p], i) => {
                  const diff = p.weeklyQty - p.prevQty;
                  return (
                    <tr key={i} className="bg-slate-900/40">
                      <td className="p-3 border border-slate-700 font-bold text-emerald-300">{name}</td>
                      <td className="p-3 border border-slate-700">{p.weeklyQty.toLocaleString()}</td>
                      <td className="p-3 border border-slate-700">{p.prevQty.toLocaleString()}</td>
                      <td className={`p-3 border border-slate-700 font-black ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : ''}`} dir="ltr">{diff > 0 ? '+' : ''}{diff.toLocaleString()}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          
          <div className="space-y-4">
            <h3 className="text-lg font-black text-amber-400 border-b border-slate-700 pb-2">مقارنة الفروع (الأعلى والأقل)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-emerald-950/30 border border-emerald-900/50 p-4 rounded-xl">
                <p className="text-sm text-emerald-300 font-bold mb-1">أكثر الفروع تجهيزاً</p>
                <p className="text-xl font-black text-white">{highestBranch?.name || '-'}</p>
                <p className="text-xs text-slate-400 mt-2">كمية الأسبوع: <span className="text-emerald-200 font-bold">{highestBranch?.totalWeeklyQty?.toLocaleString() || 0}</span></p>
              </div>
              <div className="bg-rose-950/30 border border-rose-900/50 p-4 rounded-xl">
                <p className="text-sm text-rose-300 font-bold mb-1">أقل الفروع تجهيزاً</p>
                <p className="text-xl font-black text-white">{lowestBranch?.name || '-'}</p>
                <p className="text-xs text-slate-400 mt-2">كمية الأسبوع: <span className="text-rose-200 font-bold">{lowestBranch?.totalWeeklyQty?.toLocaleString() || 0}</span></p>
              </div>
            </div>

            <h3 className="text-lg font-black text-cyan-400 border-b border-slate-700 pb-2 mt-6">إحصائيات المحطات</h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
                <p className="text-xs text-slate-400 mb-1">حكومية</p>
                <p className="text-xl font-black text-white">{totalGovStations.toLocaleString()}</p>
              </div>
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
                <p className="text-xs text-slate-400 mb-1">أهلية</p>
                <p className="text-xl font-black text-white">{totalPrivStations.toLocaleString()}</p>
              </div>
              <div className="bg-cyan-900/30 p-3 rounded-xl border border-cyan-800">
                <p className="text-xs text-cyan-300 mb-1">العدد الكلي</p>
                <p className="text-xl font-black text-white">{grandTotalStations.toLocaleString()}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReportTotalView({ item, periodText, theme }: any) {
  const fields = item.dataFields || [];
  return (
    <div className={`rounded-[2rem] border shadow-2xl overflow-hidden ${theme === 'dark' ? 'bg-slate-900/70 border-slate-700' : 'bg-white border-slate-200'}`}>
      <div className="p-5 text-center border-b border-slate-700 bg-gradient-to-r from-transparent via-cyan-950/30 to-transparent">
        <h2 className="text-2xl font-black leading-10">{item.report.title} (التفصيلي الموحد)</h2>
        <p className="font-bold text-cyan-400 mt-1">{periodText}</p>
      </div>
      <div className="overflow-x-auto max-h-[600px]">
        <table className="w-full min-w-[1200px] text-sm text-center relative">
          <thead className="sticky top-0 z-10 shadow-md">
            <tr className={theme === 'dark' ? 'bg-slate-800 text-cyan-300' : 'bg-slate-100 text-cyan-800'}>
              <th className="border border-slate-700 p-3">الشعبة</th>
              <th className="border border-slate-700 p-3">الفرع / المحافظة</th>
              <th className="border border-slate-700 p-3">عدد الإدخالات</th>
              {fields.map((f: any) => (
                <th key={f.name} className="border border-slate-700 p-3">{f.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {item.divisionRows.map((division: any) => {
              let isDivisionFirst = true;
              const divisionRowSpan = division.branchRows.reduce((acc: number, b: any) => acc + (b.entries?.length || 1), 0);

              return (
                <React.Fragment key={division.prefix}>
                  {division.branchRows.map((branch: any) => {
                    const branchRowSpan = branch.entries?.length || 1;
                    const entriesList = branch.entries && branch.entries.length > 0 ? branch.entries : [{ isEmpty: true }];

                    return (
                      <React.Fragment key={`${division.prefix}-${branch.branch}`}>
                        {entriesList.map((entry: any, index: number) => {
                          const isBranchFirst = index === 0;
                          const renderDivisionCell = isDivisionFirst && isBranchFirst;
                          if (renderDivisionCell) isDivisionFirst = false;

                          return (
                            <tr key={`${branch.branch}-entry-${index}`} className="odd:bg-slate-950/20 hover:bg-slate-800/50">
                              {renderDivisionCell && <td rowSpan={divisionRowSpan} className="border border-slate-700 p-2 font-black align-middle bg-slate-900/40 text-cyan-100">{division.division}</td>}
                              {isBranchFirst && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 font-bold text-cyan-300 align-middle bg-slate-900/20">{branch.branch}</td>}
                              <td className="border border-slate-700 p-2">{entry.isEmpty ? 0 : 1}</td>
                              {fields.map((f: any) => (
                                <td key={f.name} className="border border-slate-700 p-2 whitespace-pre-wrap">{entry.isEmpty ? '-' : String(entry[f.name] ?? '-')}</td>
                              ))}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TabBtn({ href, active, icon, text, theme }: any) {
  return <Link href={href} className={`px-4 py-2 rounded-xl border flex items-center gap-2 text-sm font-black whitespace-nowrap ${active ? 'bg-cyan-600 text-white border-cyan-500' : theme === 'dark' ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>{icon}{text}</Link>;
}

function ReportCards({ groupedReports, theme }: any) {
  return <div className="space-y-8 no-print">{groupedReports.map((group:any) => <section key={group.title} className={`rounded-[2rem] border p-4 sm:p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/55 border-slate-700' : 'bg-white border-slate-200'}`}><div className="mb-4 flex items-center justify-between gap-3"><h2 className={`text-xl font-black border-r-4 pr-3 ${theme === 'dark' ? 'border-cyan-400 text-cyan-300' : 'border-cyan-600 text-cyan-700'}`}>{group.title}</h2><span className={`rounded-full px-3 py-1 text-xs font-black ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{group.reports.length} مواقف</span></div><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">{group.reports.map((report:any) => <Link key={report.key} href={`/departments/fuel-reports?report=${report.key}`} className={`rounded-3xl border p-5 hover:-translate-y-1 transition-all shadow-lg ${theme === 'dark' ? 'bg-slate-950/50 border-slate-700 hover:border-cyan-500/60' : 'bg-slate-50 border-slate-200 hover:border-cyan-400'}`}><div className="flex items-center gap-3"><Table2 className="w-8 h-8 text-cyan-400"/><div><h3 className={`font-black leading-7 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{report.title}</h3><p className="text-xs font-bold text-slate-500 mt-1">{isWeeklyReport(report) ? 'أسبوعي' : 'شهري'} — تفصيل كل فرع ومجموع كل شعبة</p></div></div></Link>)}</div></section>)}</div>;
}


export default function FuelReportsPage() {
  return <Suspense fallback={null}><FuelReportsContent /></Suspense>;
}
