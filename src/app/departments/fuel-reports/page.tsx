"use client";

import React, { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { BarChart3, Download, FileDown, FileText, Home, Printer, Table2, ShieldCheck, Droplet, Factory, Zap } from 'lucide-react';
import Link from 'next/link';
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
        const entries = periodRows.filter((row) => String(row.branch || '').trim() === province);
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
    const fields: ReportField[] = [{ name: 'division', label: 'الشعبة' }, { name: 'branch', label: 'الفرع / المحافظة' }, ...activeTotal.dataFields];
    const rows = getExportRows(activeTotal);
    const columnCount = fields.length;
    const fontSize = columnCount > 18 ? 7 : columnCount > 14 ? 8 : columnCount > 10 ? 10 : 12;
    const colWidthPct = (100 / columnCount).toFixed(2);
    const colGroup = fields.map(() => `<col style="width:${colWidthPct}%"/>`).join('');

    let htmlRows = '';
    
    const divGroups: { div: string, branches: { branch: string, rows: any[] }[] }[] = [];
    rows.forEach(r => {
      const d = String(r.division || '').trim();
      const b = String(r.branch || '').trim();
      let dGroup = divGroups.find(g => g.div === d);
      if (!dGroup) {
        dGroup = { div: d, branches: [] };
        divGroups.push(dGroup);
      }
      let bGroup = dGroup.branches.find(g => g.branch === b);
      if (!bGroup) {
        bGroup = { branch: b, rows: [] };
        dGroup.branches.push(bGroup);
      }
      bGroup.rows.push(r);
    });

    divGroups.forEach(dGroup => {
      const divRowSpan = dGroup.branches.reduce((sum, bg) => sum + bg.rows.length, 0);
      dGroup.branches.forEach((bGroup, bIndex) => {
        const branchRowSpan = bGroup.rows.length;
        bGroup.rows.forEach((row, rIndex) => {
          const isTotal = String(row.branch).includes('مجموع');
          const style = isTotal ? 'background:#e2e8f0;font-weight:900;' : '';
          const isGrandTotal = row.isGrandTotal || row.division === 'المجموع الكلي';
          const rowStyle = isGrandTotal ? 'background:#fef3c7;font-weight:900;' : style;
          
          let rowHtml = `<tr style="${rowStyle}">`;
          if (bIndex === 0 && rIndex === 0) {
            rowHtml += `<td rowspan="${divRowSpan}">${printEscape(row.division ?? '')}</td>`;
          }
          if (rIndex === 0) {
            rowHtml += `<td rowspan="${branchRowSpan}">${printEscape(row.branch ?? '')}</td>`;
          }
          
          const mergeableKeys = ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
          fields.slice(2).forEach(f => {
            if (mergeableKeys.includes(f.name)) {
              if (rIndex === 0) {
                rowHtml += `<td rowspan="${branchRowSpan}">${printEscape(row[f.name] ?? '')}</td>`;
              }
            } else {
              rowHtml += `<td>${printEscape(row[f.name] ?? '')}</td>`;
            }
          });
          
          rowHtml += '</tr>';
          htmlRows += rowHtml;
        });
      });
    });
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>${printEscape(activeTotal.report.title)}</title><style>@page{size:landscape;margin:5mm 4mm}*{box-sizing:border-box;margin:0;padding:0}html,body{width:100%;direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#111827;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.title{background:#1e3a8a;color:#fff;text-align:center;font-weight:900;font-size:18px;line-height:1.6;padding:10px 4px;border:1px solid #111}.meta{background:#dbeafe;color:#111;text-align:center;font-weight:900;font-size:14px;padding:8px 4px;border:1px solid #111;border-top:0;margin-bottom:8px}table{width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl}th,td{border:1px solid #111;text-align:center;vertical-align:middle;padding:5px 2px;font-size:${fontSize}px;font-weight:800;line-height:1.4;white-space:normal;word-break:break-all;overflow-wrap:anywhere}th{background:#e5e7eb;font-weight:900;font-size:${Math.max(fontSize, 8)}px}tr:nth-child(even) td{background:#f8fafc}</style></head><body><div class="title">شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</div><div class="meta">${printEscape(activeTotal.report.title)} / ${printEscape(periodText)}</div><table><colgroup>${colGroup}</colgroup><thead><tr>${fields.map((f) => `<th>${printEscape(f.label)}</th>`).join('')}</tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;
    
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

          {!activeReport && <ReportCards groupedReports={groupedReports} theme={theme} records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} />}
          {activeTotal && !isWeeklyReport(activeTotal.report) && <ReportTotalView item={activeTotal} periodText={periodText} theme={theme} />}
          {activeTotal && isWeeklyReport(activeTotal.report) && (
            <div className="space-y-6">
              <div className="flex justify-center gap-2 no-print">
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
    const prod = String(row.product || '').trim();
    const isVirtualTotal = row.id?.startsWith('virtual-total') || row.isGrandTotal;
    
    // Stations per branch (only count once per branch)
    if (!branchStationsMap.has(branch) && !isVirtualTotal) {
      branchStationsMap.set(branch, {
        division: row.division,
        govStations: Number(row.govStations) || 0,
        privateStations: Number(row.privateStations) || 0,
        totalStations: (Number(row.govStations) || 0) + (Number(row.privateStations) || 0),
      });
    }

    if (!prod || isVirtualTotal) return; // We will use raw products, and we'll ignore the virtual total if we want to show raw products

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

    pData.totalWeeklyQty += weeklyQty;
    pData.totalDailyAverage += dailyAverage;
    pData.totalPreviousWeekQty += previousWeekQty;
  });

  // Calculate highest/lowest and sort branches per product
  const productsList = Array.from(productsData.values());
  productsList.forEach(p => {
    // Sort branches by weeklyQty descending
    p.branches.sort((a: any, b: any) => b.weeklyQty - a.weeklyQty);
    p.highestBranch = p.branches.length > 0 ? p.branches[0] : null;
    p.lowestBranch = p.branches.length > 0 ? p.branches[p.branches.length - 1] : null;
  });

  // Reorder productsList to match productsOrder
  const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل'];
  productsList.sort((a, b) => {
    const idxA = productsOrder.findIndex(x => x === a.name);
    const idxB = productsOrder.findIndex(x => x === b.name);
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });

  const totalGovStations = Array.from(branchStationsMap.values()).reduce((s, b) => s + b.govStations, 0);
  const totalPrivStations = Array.from(branchStationsMap.values()).reduce((s, b) => s + b.privateStations, 0);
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
                if (allRows.length === 0) {
                  return <tr><td colSpan={11} className="p-8 text-slate-400">لا توجد بيانات مسجلة لهذا الأسبوع</td></tr>;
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
                    <tr key={index} className={`odd:bg-slate-950/20 hover:bg-slate-800/50 ${isSumRow ? 'bg-amber-900/20 font-black' : ''}`}>
                      {isNewDivision && <td rowSpan={divisionRowSpan} className="border border-slate-700 p-2 font-bold align-middle">{row.division}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 font-bold text-cyan-300 align-middle">{row.branch}</td>}
                      <td className="border border-slate-700 p-2 font-bold text-emerald-300">{row.product}</td>
                      {isNewBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{row.gasOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{row.gasOilOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{row.whiteOilOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{row.govStations}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{row.privateStations}</td>}
                      <td className="border border-slate-700 p-2 text-rose-300">{(Number(row.weeklyQty) || 0).toLocaleString()}</td>
                      <td className="border border-slate-700 p-2">{(Number(row.previousWeekQty) || 0).toLocaleString()}</td>
                      <td className="border border-slate-700 p-2 font-black text-cyan-200">{(Number(row.dailyAverage) || 0).toLocaleString()}</td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`rounded-[2rem] border shadow-2xl overflow-hidden ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
        <div className="p-5 flex flex-wrap gap-4 items-center justify-between border-b border-slate-700 bg-gradient-to-r from-transparent via-purple-900/30 to-transparent">
          <div className="text-right">
            <h2 className="text-2xl font-black leading-10">الموقف التحليلي التفصيلي (حسب المنتوج)</h2>
            <p className="font-bold text-purple-400 mt-1">مقارنات وتحليلات إحصائية تفصيلية لكل منتوج على حدة</p>
          </div>
          <div className="flex items-center gap-3 no-print">
            <button
              onClick={() => {
                const productGroups: { title: string, products: any[] }[] = [];
                const benzeneProducts = productsList.filter(p => p.name.includes('بنزين'));
                const otherProducts = productsList.filter(p => !p.name.includes('بنزين'));

                if (benzeneProducts.length > 0) {
                  productGroups.push({
                    title: 'البنزين بأنواعه (محسن، سوبر، عادي، ممتاز)',
                    products: benzeneProducts
                  });
                }
                otherProducts.forEach(p => {
                  productGroups.push({
                    title: p.name,
                    products: [p]
                  });
                });

                const htmlParts: string[] = [];

                productGroups.forEach(group => {
                  htmlParts.push(`<div class="page">
                    <div class="header">
                      <h2 style="font-size: 16px; margin: 0 0 5px; color: #93c5fd;">شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h2>
                      <h1>الموقف التحليلي التفصيلي - ${group.title}</h1>
                      <p>${periodText}</p>
                    </div>
                  `);

                  group.products.forEach(prod => {
                    let totalGov = 0, totalPriv = 0, totalStations = 0;
                    prod.branches.forEach((b: any) => {
                      totalGov += b.govStations;
                      totalPriv += b.privateStations;
                      totalStations += b.govStations + b.privateStations;
                    });

                    const sortedByStations = [...prod.branches].sort((a: any, b: any) => (b.govStations + b.privateStations) - (a.govStations + a.privateStations));
                    const highestStations = sortedByStations.length > 0 ? sortedByStations[0] : null;
                    const lowestStations = sortedByStations.length > 0 ? sortedByStations[sortedByStations.length - 1] : null;

                    const diffT = prod.totalWeeklyQty - prod.totalPreviousWeekQty;
                    const diffPct = prod.totalPreviousWeekQty ? ((diffT / prod.totalPreviousWeekQty) * 100).toFixed(1) : 0;
                    const diffColor = diffT > 0 ? 'positive' : (diffT < 0 ? 'negative' : '');
                    const diffSign = diffT > 0 ? '+' : '';

                    htmlParts.push(`
                      <div class="product-section">
                        <div class="product-title">${prod.name}</div>
                        
                        <div class="cards-grid">
                          <div class="card">
                            <div class="card-icon">📊</div>
                            <div class="card-title">إجمالي التجهيز الأسبوعي</div>
                            <div class="card-value" style="color: #1d4ed8;">${prod.totalWeeklyQty.toLocaleString()} لتر</div>
                            <div class="card-sub ${diffColor}">${diffSign}${diffT.toLocaleString()} (${diffSign}${diffPct}%) عن السابق</div>
                          </div>
                          <div class="card">
                            <div class="card-icon">📈</div>
                            <div class="card-title">المعدل اليومي الكلي</div>
                            <div class="card-value" style="color: #059669;">${prod.totalDailyAverage.toLocaleString()} لتر</div>
                            <div class="card-sub" style="color: #64748b;">السابق: ${prod.totalPreviousWeekQty.toLocaleString()}</div>
                          </div>
                          <div class="card">
                            <div class="card-icon">🏆</div>
                            <div class="card-title">أعلى الفروع وأقلها تجهيزاً</div>
                            <div class="data-row" style="margin-top: 5px;">
                              <span class="data-label" style="color: #059669; font-weight: bold;">أعلى: ${prod.highestBranch?.name || '-'}</span>
                              <span class="data-value">${prod.highestBranch?.weeklyQty?.toLocaleString() || 0}</span>
                            </div>
                            <div class="data-row">
                              <span class="data-label" style="color: #e11d48; font-weight: bold;">أقل: ${prod.lowestBranch?.name || '-'}</span>
                              <span class="data-value">${prod.lowestBranch?.weeklyQty?.toLocaleString() || 0}</span>
                            </div>
                          </div>
                          <div class="card">
                            <div class="card-icon">⛽</div>
                            <div class="card-title">إحصائيات المحطات (كلي: ${totalStations})</div>
                            <div class="data-row" style="margin-top: 5px;">
                              <span class="data-label" style="color: #3b82f6; font-weight: bold;">حكومي: ${totalGov}</span>
                              <span class="data-label" style="color: #10b981; font-weight: bold;">أهلي: ${totalPriv}</span>
                            </div>
                            <div class="data-row" style="font-size: 10px; margin-top: 5px;">
                              <span class="data-label">أعلى محطات: ${highestStations?.branch || '-'} (${highestStations ? highestStations.govStations + highestStations.privateStations : 0})</span>
                            </div>
                            <div class="data-row" style="font-size: 10px;">
                              <span class="data-label">أقل محطات: ${lowestStations?.branch || '-'} (${lowestStations ? lowestStations.govStations + lowestStations.privateStations : 0})</span>
                            </div>
                          </div>
                        </div>

                        <div class="branches-grid">
                    `);

                    prod.branches.forEach((b: any) => {
                      const bDiff = b.weeklyQty - b.previousWeekQty;
                      const bDiffColor = bDiff > 0 ? '#059669' : (bDiff < 0 ? '#e11d48' : '#64748b');
                      const bDiffSign = bDiff > 0 ? '+' : '';
                      const bTotalStations = b.govStations + b.privateStations;
                      const govPct = bTotalStations ? (b.govStations / bTotalStations) * 100 : 0;

                      htmlParts.push(`
                          <div class="branch-card">
                            <div class="branch-header">
                              <div class="branch-name">${b.branch}</div>
                              <div class="branch-div">${b.division}</div>
                            </div>
                            <div class="data-row">
                              <span class="data-label">المجهزة:</span>
                              <span class="data-value" style="color: #1d4ed8;">${b.weeklyQty.toLocaleString()}</span>
                            </div>
                            <div class="data-row">
                              <span class="data-label">السابق:</span>
                              <span class="data-value">${b.previousWeekQty.toLocaleString()}</span>
                            </div>
                            <div class="data-row">
                              <span class="data-label">المعدل:</span>
                              <span class="data-value">${b.dailyAverage.toLocaleString()}</span>
                            </div>
                            <div class="data-row" style="margin-top: 4px; padding-top: 4px; border-top: 1px dashed #e2e8f0;">
                              <span class="data-label font-bold" style="font-weight:bold;">الفرق:</span>
                              <span class="data-diff" style="color: ${bDiffColor}; font-weight:900;">${bDiffSign}${bDiff.toLocaleString()}</span>
                            </div>
                            <div style="margin-top: 6px; padding-top: 6px; border-top: 1px solid #e2e8f0;">
                              <div class="data-row" style="font-size: 10px;">
                                <span class="data-label">محطات (${bTotalStations}):</span>
                                <span class="data-value"><span style="color: #3b82f6;">${b.govStations}ح</span> | <span style="color: #10b981;">${b.privateStations}أ</span></span>
                              </div>
                              <div class="stations-bar">
                                <div class="stations-gov" style="width: ${govPct}%"></div>
                                <div class="stations-priv" style="flex: 1"></div>
                              </div>
                            </div>
                          </div>
                      `);
                    });

                    htmlParts.push(`
                        </div>
                      </div>
                    `);
                  });

                  htmlParts.push(`</div>`);
                });

                const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>الموقف التحليلي الإنفوجرافيك</title><style>
                  @page { size: A4 landscape; margin: 10mm; }
                  @media print {
                    .page { page-break-after: always; }
                    .branch-card { break-inside: avoid; }
                    .product-title { break-after: avoid; }
                    .cards-grid { break-inside: avoid; }
                    .header { break-inside: avoid; }
                  }
                  body { font-family: 'Arial', sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                  .page { width: 100%; box-sizing: border-box; }
                  .header { text-align: center; background: linear-gradient(135deg, #1e3a8a, #312e81); color: white; padding: 20px; border-radius: 16px; margin-bottom: 20px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }
                  .header h1 { margin: 0; font-size: 24px; font-weight: 900; text-shadow: 0 2px 4px rgba(0,0,0,0.3); }
                  .header p { margin: 5px 0 0; font-size: 14px; color: #bfdbfe; }
                  .product-section { margin-bottom: 30px; }
                  .product-title { font-size: 20px; color: #1e293b; border-bottom: 3px solid #3b82f6; padding-bottom: 5px; margin-bottom: 15px; font-weight: 900; }
                  .cards-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 20px; }
                  .card { background: white; border-radius: 12px; padding: 15px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); border: 1px solid #e2e8f0; text-align: center; position: relative; overflow: hidden; }
                  .card-icon { position: absolute; top: -5px; right: -5px; opacity: 0.1; font-size: 60px; }
                  .card-title { font-size: 12px; color: #64748b; font-weight: bold; margin-bottom: 5px; }
                  .card-value { font-size: 20px; font-weight: 900; color: #0f172a; }
                  .card-sub { font-size: 11px; font-weight: bold; margin-top: 5px; }
                  .card-sub.positive { color: #059669; }
                  .card-sub.negative { color: #e11d48; }
                  .branches-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
                  .branch-card { background: white; border-radius: 10px; padding: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); border: 1px solid #e2e8f0; font-size: 11px; }
                  .branch-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 5px; margin-bottom: 5px; }
                  .branch-name { font-size: 14px; font-weight: 900; color: #1d4ed8; }
                  .branch-div { background: #e0e7ff; color: #3730a3; padding: 2px 6px; border-radius: 10px; font-size: 9px; font-weight: bold; }
                  .data-row { display: flex; justify-content: space-between; margin-bottom: 3px; align-items: center; }
                  .data-label { color: #64748b; }
                  .data-value { font-weight: bold; color: #0f172a; }
                  .data-diff { font-weight: 900; }
                  .stations-bar { display: flex; height: 6px; border-radius: 3px; overflow: hidden; margin-top: 5px; background: #e2e8f0; }
                  .stations-gov { background: #3b82f6; }
                  .stations-priv { background: #10b981; }
                </style></head><body>${htmlParts.join('')}</body></html>`;
                const iframe = document.createElement('iframe');
                iframe.style.position = 'fixed'; iframe.style.right = '0'; iframe.style.bottom = '0'; iframe.style.width = '0'; iframe.style.height = '0'; iframe.style.border = '0';
                document.body.appendChild(iframe);
                const doc = iframe.contentWindow?.document;
                if (doc) {
                  doc.open(); doc.write(html); doc.close();
                  setTimeout(() => { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1000); }, 500);
                } else {
                  const w = window.open('', '_blank');
                  if (w) { w.document.open(); w.document.write(html); w.document.write('<script>window.print(); window.onafterprint=function(){window.close();};<\\/script>'); w.document.close(); }
                }
              }}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-sm flex items-center gap-2 shadow-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
              طباعة التحليلي
            </button>
            <button
              onClick={async () => {
                const ExcelJS = await import('exceljs');
                const { saveAs } = await import('file-saver');
                const wb = new ExcelJS.Workbook();
                wb.creator = 'نظام التنسيق والمتابعة المركزي';
                
                productsList.forEach(prod => {
                  const ws = wb.addWorksheet(prod.name.replace(/[\\/*?:\[\]]/g, '_').substring(0, 31), { views: [{ rightToLeft: true }] });
                  ws.columns = [
                    { header: 'الشعبة', key: 'div', width: 20 },
                    { header: 'الفرع / المحافظة', key: 'branch', width: 25 },
                    { header: 'الكمية الأسبوعية', key: 'qty', width: 20 },
                    { header: 'المعدل اليومي', key: 'avg', width: 20 },
                    { header: 'أسبوع سابق', key: 'prev', width: 20 },
                    { header: 'الفرق', key: 'diff', width: 20 },
                  ];
                  
                  ws.getRow(1).font = { bold: true, size: 12 };
                  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD3D3D3' } };
                  
                  prod.branches.forEach((b: any) => {
                    ws.addRow({
                      div: b.division,
                      branch: b.branch,
                      qty: b.weeklyQty,
                      avg: b.dailyAverage,
                      prev: b.previousWeekQty,
                      diff: b.weeklyQty - b.previousWeekQty
                    });
                  });
                  
                  const totalRow = ws.addRow({
                    div: 'المجموع الكلي',
                    branch: '',
                    qty: prod.totalWeeklyQty,
                    avg: prod.totalDailyAverage,
                    prev: prod.totalPreviousWeekQty,
                    diff: prod.totalWeeklyQty - prod.totalPreviousWeekQty
                  });
                  totalRow.font = { bold: true };
                  totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
                });
                
                const buffer = await wb.xlsx.writeBuffer();
                saveAs(new Blob([buffer]), `الموقف_التحليلي_${selectedMonth}_W${selectedWeek}.xlsx`);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center gap-2 shadow-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              تصدير إكسل
            </button>
          </div>
        </div>
        
        <div className="p-6 space-y-12">
          {productsList.map((prod, i) => (
            <div key={i} className={`rounded-2xl border ${theme === 'dark' ? 'bg-slate-950/50 border-slate-700' : 'bg-white border-slate-300'} p-5 space-y-5 shadow-lg`}>
              <h3 className="text-xl font-black text-emerald-400 border-b border-slate-700 pb-3 flex items-center justify-between">
                <span>منتوج: {prod.name}</span>
                <span className="text-sm font-bold bg-slate-800 text-slate-300 px-3 py-1 rounded-full">المجموع الكلي المجهز: {prod.totalWeeklyQty.toLocaleString()}</span>
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-emerald-950/30 border border-emerald-900/50 p-4 rounded-xl flex justify-between items-center">
                  <div>
                    <p className="text-sm text-emerald-300 font-bold mb-1">الفرع الأعلى تجهيزاً</p>
                    <p className="text-xl font-black text-white">{prod.highestBranch?.branch || '-'}</p>
                  </div>
                  <div className="text-left">
                    <p className="text-xs text-slate-400">الكمية الأسبوعية</p>
                    <span className="text-emerald-200 font-black text-lg">{prod.highestBranch?.weeklyQty?.toLocaleString() || 0}</span>
                  </div>
                </div>
                <div className="bg-rose-950/30 border border-rose-900/50 p-4 rounded-xl flex justify-between items-center">
                  <div>
                    <p className="text-sm text-rose-300 font-bold mb-1">الفرع الأقل تجهيزاً</p>
                    <p className="text-xl font-black text-white">{prod.lowestBranch?.branch || '-'}</p>
                  </div>
                  <div className="text-left">
                    <p className="text-xs text-slate-400">الكمية الأسبوعية</p>
                    <span className="text-rose-200 font-black text-lg">{prod.lowestBranch?.weeklyQty?.toLocaleString() || 0}</span>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-700">
                <table className="w-full text-sm text-center">
                  <thead>
                    <tr className="bg-slate-800 text-emerald-200">
                      <th className="p-3 border-b border-slate-700 border-l">الشعبة</th>
                      <th className="p-3 border-b border-slate-700 border-l">الفرع / المحافظة</th>
                      <th className="p-3 border-b border-slate-700 border-l">الكمية الأسبوعية</th>
                      <th className="p-3 border-b border-slate-700 border-l">المعدل اليومي</th>
                      <th className="p-3 border-b border-slate-700 border-l">أسبوع سابق</th>
                      <th className="p-3 border-b border-slate-700">الفرق عن السابق</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prod.branches.map((b: any, j: number) => {
                      const diff = b.weeklyQty - b.previousWeekQty;
                      return (
                        <tr key={j} className="bg-slate-900/40 hover:bg-slate-800/50 transition-colors">
                          <td className="p-2 border-b border-slate-700 border-l">{b.division}</td>
                          <td className="p-2 border-b border-slate-700 border-l font-bold text-cyan-200">{b.branch}</td>
                          <td className="p-2 border-b border-slate-700 border-l text-emerald-300 font-black">{b.weeklyQty.toLocaleString()}</td>
                          <td className="p-2 border-b border-slate-700 border-l">{b.dailyAverage.toLocaleString()}</td>
                          <td className="p-2 border-b border-slate-700 border-l text-slate-300">{b.previousWeekQty.toLocaleString()}</td>
                          <td className={`p-2 border-b border-slate-700 font-black ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : ''}`} dir="ltr">
                            {diff > 0 ? '+' : ''}{diff.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-emerald-900/30 font-black text-emerald-100">
                      <td colSpan={2} className="p-3 border-slate-700 border-l">المجموع الكلي ({prod.name})</td>
                      <td className="p-3 border-slate-700 border-l text-emerald-300">{prod.totalWeeklyQty.toLocaleString()}</td>
                      <td className="p-3 border-slate-700 border-l">{prod.totalDailyAverage.toLocaleString()}</td>
                      <td className="p-3 border-slate-700 border-l">{prod.totalPreviousWeekQty.toLocaleString()}</td>
                      <td className={`p-3 border-slate-700 ${(prod.totalWeeklyQty - prod.totalPreviousWeekQty) > 0 ? 'text-emerald-400' : 'text-rose-400'}`} dir="ltr">
                        {(prod.totalWeeklyQty - prod.totalPreviousWeekQty) > 0 ? '+' : ''}{(prod.totalWeeklyQty - prod.totalPreviousWeekQty).toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          <div className="space-y-4">
            <h3 className="text-lg font-black text-cyan-400 border-b border-slate-700 pb-2 mt-6">إحصائيات عدد المحطات (لجميع الفروع)</h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
                <p className="text-xs text-slate-400 mb-1">محطات حكومية</p>
                <p className="text-xl font-black text-white">{totalGovStations.toLocaleString()}</p>
              </div>
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
                <p className="text-xs text-slate-400 mb-1">محطات أهلية</p>
                <p className="text-xl font-black text-white">{totalPrivStations.toLocaleString()}</p>
              </div>
              <div className="bg-cyan-900/30 p-3 rounded-xl border border-cyan-800">
                <p className="text-xs text-cyan-300 mb-1">العدد الكلي للمحطات</p>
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
            <tr className={`font-black text-lg ${theme === 'dark' ? 'bg-amber-900/40 text-amber-300' : 'bg-amber-100 text-amber-800'}`}>
              <td colSpan={2} className="border border-slate-700 p-3">المجموع الكلي للشعب الأربعة</td>
              <td className="border border-slate-700 p-3">{item.grandCount}</td>
              {fields.map((f: any) => {
                const val = item.grandValues[f.name] !== undefined && item.grandValues[f.name] !== '' ? item.grandValues[f.name].toLocaleString() : '-';
                return (
                  <td key={f.name} className="border border-slate-700 p-3">{val}</td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TabBtn({ href, active, icon, text, theme }: any) {
  return <Link href={href} className={`px-4 py-2 rounded-xl border flex items-center gap-2 text-sm font-black whitespace-nowrap ${active ? 'bg-cyan-600 text-white border-cyan-500' : theme === 'dark' ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>{icon}{text}</Link>;
}

function ReportCards({ groupedReports, theme, records, selectedMonth, selectedWeek }: any) {
  const isWeeklyReport = (report: any) => report?.period === 'weekly';
  const makeWeekId = (monthValue: string, weekNumber: number) => `${monthValue}-W${weekNumber}`;
  
  return <div className="space-y-8 no-print">{groupedReports.map((group:any) => <section key={group.title} className={`rounded-[2rem] border p-4 sm:p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/55 border-slate-700' : 'bg-white border-slate-200'}`}><div className="mb-4 flex items-center justify-between gap-3"><h2 className={`text-xl font-black border-r-4 pr-3 ${theme === 'dark' ? 'border-cyan-400 text-cyan-300' : 'border-cyan-600 text-cyan-700'}`}>{group.title}</h2><span className={`rounded-full px-3 py-1 text-xs font-black ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{group.reports.length} مواقف</span></div><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">{group.reports.map((report:any) => {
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



import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';

const PRODUCT_GROUPS = [
  { name: 'البنزين بأنواعه (محسن، سوبر، عادي، ممتاز)', keys: ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز'] },
  { name: 'النفط الأبيض', keys: ['نفط أبيض', 'نفط ابيض'] },
  { name: 'زيت الغاز', keys: ['زيت الغاز'] },
  { name: 'الغاز السائل', keys: ['الغاز السائل', '(LPG) غاز سائل'] }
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
    let totalGovStations = 0;
    let totalPrivStations = 0;

    // Per-product stats
    const productStats = new Map<string, any>();
    groupKeys.forEach(k => {
      productStats.set(k, { name: k, weeklyQty: 0, previousQty: 0, dailyAverage: 0, branches: new Map<string, any>(), govQty: 0, privQty: 0 });
    });

    const branchMap = new Map<string, any>(); // Aggregate for the whole group

    allRows.forEach((row: any) => {
      const branch = String(row.branch || '').trim();
      const prod = String(row.product || '').trim();
      const isVirtualTotal = row.id?.startsWith('virtual-total');
      
      if (!branchStationsMap.has(branch) && !isVirtualTotal && branch !== 'المجموع الكلي للشعب') {
        const gov = Number(row.govStations) || 0;
        const priv = Number(row.privateStations) || 0;
        branchStationsMap.set(branch, { gov, priv });
        totalGovStations += gov;
        totalPrivStations += priv;
      }

      if (!prod || isVirtualTotal || row.isGrandTotal) return;
      
      // We handle exact match for the group keys, except for white oil / LPG which might have slight variations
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
        pData.branches.set(branch, { name: branch, weeklyQty: 0, previousQty: 0 });
      }
      const pbData = pData.branches.get(branch);
      pbData.weeklyQty += wQ;
      pbData.previousQty += pQ;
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
    const htmlParts = PRODUCT_GROUPS.map(g => {
      const s = getGroupStats(g.keys, g.name);
      if (s.grandTotalWeekly === 0) return ''; // Skip empty pages

      return `
        <div style="page-break-after: always; padding: 20px;">
          <div class="header">
            <h2 style="margin: 0 0 5px; font-size: 16px; color: #93c5fd;">شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h2>
            <h1>مؤشرات توزيع المنتجات النفطية - ${s.groupName}</h1>
            <p>${periodText}</p>
          </div>
          
          <div class="grid-3">
            <div class="card" style="border-bottom: 5px solid #3b82f6;">
              <h3>الكمية المجهزة الكلية</h3>
              <div class="value">${s.grandTotalWeekly.toLocaleString()} لتر</div>
              <div class="sub-value ${s.diff < 0 ? 'negative' : ''}" dir="ltr">${s.diff > 0 ? '+' : ''}${s.diffPercent}% (${s.diff.toLocaleString()})</div>
            </div>
            <div class="card" style="border-bottom: 5px solid #8b5cf6;">
              <h3>المعدل اليومي الكلي</h3>
              <div class="value">${s.grandTotalDaily.toLocaleString()} لتر</div>
            </div>
            <div class="card" style="border-bottom: 5px solid #10b981;">
              <h3>الكمية للأسبوع السابق</h3>
              <div class="value">${s.grandTotalPrevious.toLocaleString()} لتر</div>
            </div>
          </div>

          <div style="display: flex; gap: 20px; margin-bottom: 20px;">
            <div style="flex: 1; background: white; padding: 15px; border-radius: 15px; border: 2px solid #e2e8f0; display: flex; align-items: center; justify-content: space-around;">
              <div style="text-align: center;">
                <div style="font-size: 14px; color: #64748b; font-weight: bold;">أكثر الفروع تجهيزاً</div>
                <div style="font-size: 20px; font-weight: bold; color: #059669;">${s.highestBranch?.name || '-'} (${s.highestBranch?.weeklyQty?.toLocaleString() || 0})</div>
              </div>
              <div style="text-align: center; border-right: 2px solid #e2e8f0; padding-right: 20px;">
                <div style="font-size: 14px; color: #64748b; font-weight: bold;">أقل الفروع تجهيزاً</div>
                <div style="font-size: 20px; font-weight: bold; color: #e11d48;">${s.lowestBranch?.name || '-'} (${s.lowestBranch?.weeklyQty?.toLocaleString() || 0})</div>
              </div>
            </div>
            
            <div style="flex: 1; background: white; padding: 15px; border-radius: 15px; border: 2px solid #e2e8f0; display: flex; align-items: center; justify-content: space-around;">
               <div class="donut" style="background: conic-gradient(#3b82f6 ${s.govPct}%, #10b981 0); width: 80px; height: 80px; margin: 0;">
                <span class="donut-text" style="font-size: 16px;">${s.grandTotalStations}</span>
               </div>
               <div>
                <div style="font-size: 14px; font-weight: bold; color: #3b82f6;">حكومي: ${s.totalGovStations} محطة</div>
                <div style="font-size: 14px; font-weight: bold; color: #10b981;">أهلي: ${s.totalPrivStations} محطة</div>
               </div>
            </div>
          </div>

          <h2 style="font-size: 18px; color: #1e293b; margin-bottom: 10px; border-bottom: 2px solid #e2e8f0; padding-bottom: 5px;">تفاصيل المنتجات ضمن هذه المجموعة</h2>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-bottom: 20px;">
            ${s.activeProducts.map((p: any) => `
              <div style="background: white; padding: 15px; border-radius: 15px; border: 2px solid #cbd5e1; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px;">
                  <h4 style="margin: 0; font-size: 16px; color: #0f172a;">${p.name}</h4>
                  <div style="font-size: 18px; font-weight: bold; color: #1e3a8a;">${p.weeklyQty.toLocaleString()} لتر</div>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 5px;">
                  <span style="color: #64748b;">المعدل اليومي: <strong style="color: #0f172a;">${p.dailyAverage.toLocaleString()}</strong></span>
                  <span style="color: #64748b;">السابق: <strong style="color: #0f172a;">${p.previousQty.toLocaleString()}</strong></span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 10px;">
                  <span style="color: #64748b;">تجهيز حكومي: <strong style="color: #3b82f6;">${p.govQty.toLocaleString()}</strong></span>
                  <span style="color: #64748b;">تجهيز أهلي: <strong style="color: #10b981;">${p.privQty.toLocaleString()}</strong></span>
                </div>
                <div style="background: #f8fafc; padding: 8px; border-radius: 8px; font-size: 11px;">
                  <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                    <span style="color: #059669; font-weight: bold;">أعلى: ${p.highestBranch?.name || '-'}</span>
                    <span>${p.highestBranch?.weeklyQty?.toLocaleString() || 0}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between;">
                    <span style="color: #e11d48; font-weight: bold;">أقل: ${p.lowestBranch?.name || '-'}</span>
                    <span>${p.lowestBranch?.weeklyQty?.toLocaleString() || 0}</span>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>

        </div>
      `;
    }).join('');

    const html = `
      <!doctype html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8"/>
        <title>مؤشرات التوزيع</title>
        <style>
          @page { size: A4 portrait; margin: 0; }
          body { font-family: 'Arial', sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
          .header { text-align: center; background: #1e3a8a; color: white; padding: 20px; border-radius: 15px; margin-bottom: 20px; }
          .header h1 { margin: 0; font-size: 24px; }
          .header p { margin: 5px 0 0; font-size: 16px; color: #bfdbfe; }
          .grid-3 { display: flex; gap: 20px; margin-bottom: 20px; }
          .card { flex: 1; background: white; padding: 15px; border-radius: 15px; text-align: center; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); border: 2px solid #e2e8f0; }
          .card h3 { margin: 0 0 5px; color: #64748b; font-size: 12px; }
          .card .value { font-size: 20px; font-weight: bold; color: #1e293b; }
          .card .sub-value { font-size: 12px; color: #10b981; margin-top: 2px; font-weight: bold; }
          .card .sub-value.negative { color: #ef4444; }
          .donut { border-radius: 50%; position: relative; display: flex; align-items: center; justify-content: center; }
          .donut::after { content: ""; width: 60%; height: 60%; border-radius: 50%; background: white; position: absolute; }
          .donut-text { position: relative; z-index: 10; font-weight: bold; color: #1e293b; }
        </style>
      </head>
      <body>
        ${htmlParts}
      </body>
      </html>
    `;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed'; iframe.style.right = '0'; iframe.style.bottom = '0'; iframe.style.width = '0'; iframe.style.height = '0'; iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open(); doc.write(html); doc.close();
      setTimeout(() => { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1000); }, 500);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print bg-slate-800/40 p-4 rounded-3xl border border-slate-700/50 shadow-lg">
        <div className="flex flex-wrap gap-2">
          {PRODUCT_GROUPS.map((g, i) => (
            <button
              key={i}
              onClick={() => setActiveGroupIndex(i)}
              className={`px-5 py-2.5 rounded-xl text-sm font-black transition-all ${activeGroupIndex === i ? 'bg-cyan-600 text-white shadow-md' : theme === 'dark' ? 'bg-slate-900/50 text-slate-400 hover:text-cyan-300' : 'bg-white text-slate-500 hover:text-cyan-600'}`}
            >
              {g.name}
            </button>
          ))}
        </div>
        <button onClick={printDashboard} className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black flex items-center gap-2 shadow-xl transition-all hover:scale-105">
          <Printer className="w-5 h-5" />
          طباعة التقرير الشامل (A4)
        </button>
      </div>

      <div className={`p-6 md:p-8 rounded-[2.5rem] border shadow-2xl ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700/50' : 'bg-white border-slate-200'}`}>
        <div className="text-center mb-8">
          <h2 className="text-2xl md:text-3xl font-black text-cyan-500 mb-2">مؤشرات التوزيع - {stats.groupName}</h2>
          <p className="text-slate-400 font-bold">{periodText}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className={`p-6 rounded-[2rem] border shadow-xl bg-gradient-to-br ${theme === 'dark' ? 'from-slate-800 to-slate-900 border-blue-900/50' : 'from-blue-50 to-white border-blue-200'}`}>
            <h3 className="text-sm font-bold text-slate-500 mb-2">الكمية المجهزة الكلية (لتر)</h3>
            <div className={`text-3xl md:text-4xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{stats.grandTotalWeekly.toLocaleString()}</div>
            <div className={`text-sm font-bold mt-3 flex items-center gap-2 ${stats.diff > 0 ? 'text-emerald-500' : 'text-rose-500'}`} dir="ltr">
              {stats.diff > 0 ? '+' : ''}{stats.diffPercent}% ({stats.diff.toLocaleString()})
            </div>
          </div>
          <div className={`p-6 rounded-[2rem] border shadow-xl bg-gradient-to-br ${theme === 'dark' ? 'from-slate-800 to-slate-900 border-purple-900/50' : 'from-purple-50 to-white border-purple-200'}`}>
            <h3 className="text-sm font-bold text-slate-500 mb-2">المعدل اليومي الكلي</h3>
            <div className={`text-3xl md:text-4xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{stats.grandTotalDaily.toLocaleString()}</div>
          </div>
          <div className={`p-6 rounded-[2rem] border shadow-xl bg-gradient-to-br ${theme === 'dark' ? 'from-slate-800 to-slate-900 border-emerald-900/50' : 'from-emerald-50 to-white border-emerald-200'}`}>
            <h3 className="text-sm font-bold text-slate-500 mb-2">الكمية للأسبوع السابق</h3>
            <div className={`text-3xl md:text-4xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{stats.grandTotalPrevious.toLocaleString()}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          <div className={`p-6 rounded-[2rem] border shadow-xl flex items-center justify-around ${theme === 'dark' ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-center border-l border-slate-600/50 pl-6">
              <p className="text-sm font-bold text-slate-400 mb-2">أكثر الفروع تجهيزاً</p>
              <p className={`text-2xl font-black ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`}>{stats.highestBranch?.name || '-'}</p>
              <p className="text-xl font-black mt-1">{stats.highestBranch?.weeklyQty?.toLocaleString() || 0}</p>
            </div>
            <div className="text-center pr-6">
              <p className="text-sm font-bold text-slate-400 mb-2">أقل الفروع تجهيزاً</p>
              <p className={`text-2xl font-black ${theme === 'dark' ? 'text-rose-400' : 'text-rose-600'}`}>{stats.lowestBranch?.name || '-'}</p>
              <p className="text-xl font-black mt-1">{stats.lowestBranch?.weeklyQty?.toLocaleString() || 0}</p>
            </div>
          </div>

          <div className={`p-6 rounded-[2rem] border shadow-xl flex items-center justify-around ${theme === 'dark' ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <div className="h-24 w-24 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats.pieData} cx="50%" cy="50%" innerRadius={30} outerRadius={45} paddingAngle={5} dataKey="value" isAnimationActive={false}>
                    {stats.pieData.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip formatter={(value: any) => value?.toLocaleString() || ''} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex items-center justify-center font-black text-lg">{stats.grandTotalStations}</div>
            </div>
            <div>
              <p className="text-sm font-bold text-slate-400 mb-3">إحصائيات المحطات (لجميع الفروع)</p>
              <div className="space-y-2">
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-blue-500"></div><span className="font-bold">حكومي: {stats.totalGovStations} محطة</span></div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-emerald-500"></div><span className="font-bold">أهلي: {stats.totalPrivStations} محطة</span></div>
              </div>
            </div>
          </div>
        </div>

        <h3 className="text-xl font-black mb-6 text-cyan-400 border-b border-slate-700/50 pb-2">تفاصيل المنتجات ضمن ({stats.groupName})</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {stats.activeProducts.map((p: any, idx: number) => (
            <div key={idx} className={`p-6 rounded-[2rem] border shadow-lg transition-transform hover:-translate-y-1 ${theme === 'dark' ? 'bg-slate-950/40 border-slate-700/70 hover:border-cyan-500/50' : 'bg-white border-slate-200 hover:border-cyan-300'}`}>
              <div className="flex justify-between items-center mb-4 border-b border-slate-700/30 pb-4">
                <h4 className="text-lg font-black text-cyan-300">{p.name}</h4>
                <div className="text-2xl font-black text-white">{p.weeklyQty.toLocaleString()} <span className="text-xs text-slate-500">لتر</span></div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-slate-800/30 p-3 rounded-xl">
                  <p className="text-xs text-slate-400 mb-1">المعدل اليومي</p>
                  <p className="font-black">{p.dailyAverage.toLocaleString()}</p>
                </div>
                <div className="bg-slate-800/30 p-3 rounded-xl">
                  <p className="text-xs text-slate-400 mb-1">الأسبوع السابق</p>
                  <p className="font-black">{p.previousQty.toLocaleString()}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-5">
                <div className="border border-blue-900/30 bg-blue-950/20 p-3 rounded-xl">
                  <p className="text-xs text-blue-400 mb-1">تجهيز الحكومي</p>
                  <p className="font-black">{p.govQty.toLocaleString()}</p>
                </div>
                <div className="border border-emerald-900/30 bg-emerald-950/20 p-3 rounded-xl">
                  <p className="text-xs text-emerald-400 mb-1">تجهيز الأهلي</p>
                  <p className="font-black">{p.privQty.toLocaleString()}</p>
                </div>
              </div>

              <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-800">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm font-bold text-emerald-400">الفرع الأعلى تجهيزاً</span>
                  <span className="font-bold">{p.highestBranch?.name || '-'} <span className="text-slate-400 text-xs">({p.highestBranch?.weeklyQty?.toLocaleString() || 0})</span></span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-rose-400">الفرع الأقل تجهيزاً</span>
                  <span className="font-bold">{p.lowestBranch?.name || '-'} <span className="text-slate-400 text-xs">({p.lowestBranch?.weeklyQty?.toLocaleString() || 0})</span></span>
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
