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
const isWeeklyReport = (report?: BranchReportConfig | null) => report?.period === 'weekly' || report?.key === 'weekly_analytical';
const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const analyticalReportItem: BranchReportConfig = {
  key: 'weekly_analytical',
  category: 'products',
  period: 'weekly',
  title: 'الموقف التحليلي التفصيلي (حسب المنتوج)',
  dbCollection: 'rep_weekly_quantities',
  fields: []
};

function FuelReportsContent() {
  const searchParams = useSearchParams();
  const activeReportKey = searchParams.get('report') || '';
  const activeReport = activeReportKey === 'weekly_analytical' ? analyticalReportItem : (BRANCH_REPORTS.find((r) => r.key === activeReportKey) || null);
  const [theme, setTheme] = useState('dark');
  const [selectedMonth, setSelectedMonth] = useState(todayMonth());
  const [selectedWeek, setSelectedWeek] = useState(getCurrentWeek());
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
  const groupedReports = useMemo(() => {
    const groups = Object.entries(CATEGORY_TITLES).map(([category, title]) => ({ 
      title, 
      reports: BRANCH_REPORTS.filter((r: any) => r.category === category) 
    }));
    const productsGroup = groups.find(g => g.title === CATEGORY_TITLES['products']);
    if (productsGroup) productsGroup.reports.push(analyticalReportItem as any);
    return groups;
  }, []);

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
    const columnCount = fields.length + 1;
    const fontSize = columnCount > 18 ? 5.8 : columnCount > 14 ? 6.5 : columnCount > 10 ? 7.5 : 9;
    const colWidthPct = (100 / columnCount).toFixed(2);
    const colGroup = `<col style="width:28px"/>` + fields.map(() => `<col style="width:${colWidthPct}%"/>`).join('');

    let htmlRows = '';
    let globalIndex = 1;
    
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
          
          let rowHtml = `<tr style="${rowStyle}"><td>${globalIndex++}</td>`;
          if (bIndex === 0 && rIndex === 0) {
            rowHtml += `<td rowspan="${divRowSpan}">${printEscape(row.division ?? '')}</td>`;
          }
          if (rIndex === 0) {
            rowHtml += `<td rowspan="${branchRowSpan}">${printEscape(row.branch ?? '')}</td>`;
          }
          
          const branchLevelFields = ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
          
          fields.slice(2).forEach(f => {
            if (branchLevelFields.includes(f.name)) {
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

          {!activeReport && <ReportCards groupedReports={groupedReports} theme={theme} records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} />}
          {activeTotal && !isWeeklyReport(activeTotal.report) && <ReportTotalView item={activeTotal} periodText={periodText} theme={theme} />}
          {activeTotal && isWeeklyReport(activeTotal.report) && <WeeklyQuantitiesViews records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} theme={theme} report={activeTotal.report} periodText={periodText} />}
        </div>
      </div>
    </DashboardLayout>
  );
}

const getWeeklyRows = (records: any, report: any, selectedMonth: string, selectedWeek: number) => {
  if (!report || (report.key !== 'weekly_quantities' && report.key !== 'weekly_analytical')) return [];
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

  // Patch all rows with the maximum stations count for their branch
  const branchMaxStations = new Map<string, any>();
  allRows.forEach(row => {
    const branch = String(row.branch || '').trim();
    if (!branch) return;
    if (!branchMaxStations.has(branch)) {
      branchMaxStations.set(branch, {
        govStations: Number(row.govStations) || 0,
        privateStations: Number(row.privateStations) || 0,
        gasOutlets: Number(row.gasOutlets) || 0,
        gasOilOutlets: Number(row.gasOilOutlets) || 0,
        whiteOilOutlets: Number(row.whiteOilOutlets) || 0,
      });
    } else {
      const existing = branchMaxStations.get(branch);
      existing.govStations = Math.max(existing.govStations, Number(row.govStations) || 0);
      existing.privateStations = Math.max(existing.privateStations, Number(row.privateStations) || 0);
      existing.gasOutlets = Math.max(existing.gasOutlets, Number(row.gasOutlets) || 0);
      existing.gasOilOutlets = Math.max(existing.gasOilOutlets, Number(row.gasOilOutlets) || 0);
      existing.whiteOilOutlets = Math.max(existing.whiteOilOutlets, Number(row.whiteOilOutlets) || 0);
    }
  });

  allRows = allRows.map(row => {
    const branch = String(row.branch || '').trim();
    const maxData = branchMaxStations.get(branch);
    if (maxData) {
      return {
        ...row,
        govStations: maxData.govStations,
        privateStations: maxData.privateStations,
        gasOutlets: maxData.gasOutlets,
        gasOilOutlets: maxData.gasOilOutlets,
        whiteOilOutlets: maxData.whiteOilOutlets,
      };
    }
    return row;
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

  const grandTotals = new Map<string, any>();
  allRows.forEach(r => {
    const prod = String(r.product || '').trim();
    if (!grandTotals.has(prod)) {
      grandTotals.set(prod, {
        division: 'المجموع الكلي',
        branch: 'المجموع الكلي للشعب',
        product: prod,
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
    const isVirtualTotal = row.id?.startsWith('virtual-total');
    
    // Stations per branch (take max across all rows in case data is entered on a specific product row)
    if (!isVirtualTotal && branch) {
      if (!branchStationsMap.has(branch)) {
        branchStationsMap.set(branch, {
          division: row.division,
          govStations: Number(row.govStations) || 0,
          privateStations: Number(row.privateStations) || 0,
          gasOutlets: Number(row.gasOutlets) || 0,
          gasOilOutlets: Number(row.gasOilOutlets) || 0,
          whiteOilOutlets: Number(row.whiteOilOutlets) || 0,
        });
      } else {
        const existing = branchStationsMap.get(branch);
        existing.govStations = Math.max(existing.govStations, Number(row.govStations) || 0);
        existing.privateStations = Math.max(existing.privateStations, Number(row.privateStations) || 0);
        existing.gasOutlets = Math.max(existing.gasOutlets, Number(row.gasOutlets) || 0);
        existing.gasOilOutlets = Math.max(existing.gasOilOutlets, Number(row.gasOilOutlets) || 0);
        existing.whiteOilOutlets = Math.max(existing.whiteOilOutlets, Number(row.whiteOilOutlets) || 0);
      }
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
      {report.key === 'weekly_quantities' && (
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
                const divisionRowCounts: Record<string, number> = {};

                allRows.forEach(row => {
                  const div = String(row.division || '').trim();
                  divisionRowCounts[div] = (divisionRowCounts[div] || 0) + 1;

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

                const divisionSeen = new Set<string>();

                return groupedRows.map((group, groupIndex) => 
                  group.rows.map((row, rowIndex) => {
                    const isFirstInBranch = rowIndex === 0;
                    const branchRowSpan = group.rows.length;
                    
                    const div = String(row.division || '').trim();
                    const isFirstInDivision = !divisionSeen.has(div);
                    if (isFirstInDivision) divisionSeen.add(div);
                    const divisionRowSpan = divisionRowCounts[div];

                    const branchData = branchStationsMap.get(String(row.branch || '').trim()) || { gasOutlets: 0, gasOilOutlets: 0, whiteOilOutlets: 0, govStations: 0, privateStations: 0 };
                    
                    const isSumRow = String(row.product).includes('المجموع');
                    return (
                      <tr key={`${groupIndex}-${rowIndex}`} className={`odd:bg-slate-950/20 hover:bg-slate-800/50 ${isSumRow ? 'bg-amber-900/20 font-black' : ''}`}>
                        {isFirstInDivision && <td rowSpan={divisionRowSpan} className="border border-slate-700 p-2 font-bold align-middle">{row.division}</td>}
                        {isFirstInBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 font-bold text-cyan-300 align-middle">{row.branch}</td>}
                        <td className="border border-slate-700 p-2 font-bold text-emerald-300">{row.product}</td>
                        {isFirstInBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{branchData.gasOutlets}</td>}
                        {isFirstInBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{branchData.gasOilOutlets}</td>}
                        {isFirstInBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{branchData.whiteOilOutlets}</td>}
                        {isFirstInBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{branchData.govStations}</td>}
                        {isFirstInBranch && <td rowSpan={branchRowSpan} className="border border-slate-700 p-2 align-middle">{branchData.privateStations}</td>}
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
      )}

      {report.key === 'weekly_quantities' && (
        <div className="space-y-4">
          <h3 className="text-lg font-black text-cyan-400 border-b border-slate-700 pb-2 mt-6">إحصائيات عدد المحطات والمنافذ (لجميع الفروع)</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 mb-1">منافذ غاز</p>
              <p className="text-xl font-black text-white">{Array.from(branchStationsMap.values()).reduce((s, b) => s + b.gasOutlets, 0).toLocaleString()}</p>
            </div>
            <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 mb-1">زيت الغاز</p>
              <p className="text-xl font-black text-white">{Array.from(branchStationsMap.values()).reduce((s, b) => s + b.gasOilOutlets, 0).toLocaleString()}</p>
            </div>
            <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 mb-1">النفط الأبيض</p>
              <p className="text-xl font-black text-white">{Array.from(branchStationsMap.values()).reduce((s, b) => s + b.whiteOilOutlets, 0).toLocaleString()}</p>
            </div>
            <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 mb-1">محطات حكومية</p>
              <p className="text-xl font-black text-white">{totalGovStations.toLocaleString()}</p>
            </div>
            <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 mb-1">محطات أهلية</p>
              <p className="text-xl font-black text-white">{totalPrivStations.toLocaleString()}</p>
            </div>
            <div className="bg-slate-800 p-3 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 mb-1">المجموع الكلي للمحطات</p>
              <p className="text-xl font-black text-cyan-300">{grandTotalStations.toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}

      {report.key === 'weekly_analytical' && (
      <div className={`rounded-[2rem] border shadow-2xl overflow-hidden ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
        <div className="p-5 flex flex-wrap gap-4 items-center justify-between border-b border-slate-700 bg-gradient-to-r from-transparent via-purple-900/30 to-transparent">
          <div className="text-right">
            <h2 className="text-2xl font-black leading-10">الموقف التحليلي التفصيلي (حسب المنتوج)</h2>
            <p className="font-bold text-purple-400 mt-1">مقارنات وتحليلات إحصائية تفصيلية لكل منتوج على حدة</p>
          </div>
          <div className="flex items-center gap-3 no-print">
            <button
              onClick={() => {
                const htmlParts: string[] = [];
                productsList.forEach(prod => {
                  htmlParts.push(`<h3 style="background:#064e3b;color:#fff;padding:8px;margin-top:20px;font-size:14px;">منتوج: ${prod.name} (المجموع المجهز: ${prod.totalWeeklyQty.toLocaleString()})</h3>`);
                  htmlParts.push(`<table><thead><tr><th>الشعبة</th><th>الفرع</th><th>الكمية الأسبوعية</th><th>المعدل اليومي</th><th>أسبوع سابق</th><th>الفرق</th></tr></thead><tbody>`);
                  prod.branches.forEach((b: any) => {
                    const diff = b.weeklyQty - b.previousWeekQty;
                    htmlParts.push(`<tr><td>${b.division}</td><td>${b.branch}</td><td>${b.weeklyQty.toLocaleString()}</td><td>${b.dailyAverage.toLocaleString()}</td><td>${b.previousWeekQty.toLocaleString()}</td><td dir="ltr">${diff > 0 ? '+' : ''}${diff.toLocaleString()}</td></tr>`);
                  });
                  const diffT = prod.totalWeeklyQty - prod.totalPreviousWeekQty;
                  htmlParts.push(`<tr style="background:#e2e8f0;font-weight:900;"><td colspan="2">المجموع الكلي</td><td>${prod.totalWeeklyQty.toLocaleString()}</td><td>${prod.totalDailyAverage.toLocaleString()}</td><td>${prod.totalPreviousWeekQty.toLocaleString()}</td><td dir="ltr">${diffT > 0 ? '+' : ''}${diffT.toLocaleString()}</td></tr>`);
                  htmlParts.push(`</tbody></table>`);
                });
                const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>الموقف التحليلي</title><style>@page{size:portrait;margin:10mm}*{box-sizing:border-box}html,body{width:100%;direction:rtl;font-family:Arial,sans-serif;color:#111;background:#fff}.title{background:#1e3a8a;color:#fff;text-align:center;font-weight:900;font-size:16px;padding:10px}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #111;text-align:center;padding:5px;font-size:12px;font-weight:800}th{background:#e5e7eb}</style></head><body><div class="title">الموقف التحليلي التفصيلي (حسب المنتوج) / ${periodText}</div>${htmlParts.join('')}</body></html>`;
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
      )}
    </div>
  );
};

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

function ReportCards({ groupedReports, theme, records, selectedMonth, selectedWeek }: any) {
  const isWeeklyReport = (report: any) => report?.period === 'weekly';
  const makeWeekId = (monthValue: string, weekNumber: number) => `${monthValue}-W${weekNumber}`;
  
  return <div className="space-y-8 no-print">{groupedReports.map((group:any) => <section key={group.title} className={`rounded-[2rem] border p-4 sm:p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/55 border-slate-700' : 'bg-white border-slate-200'}`}><div className="mb-4 flex items-center justify-between gap-3"><h2 className={`text-xl font-black border-r-4 pr-3 ${theme === 'dark' ? 'border-cyan-400 text-cyan-300' : 'border-cyan-600 text-cyan-700'}`}>{group.title}</h2><span className={`rounded-full px-3 py-1 text-xs font-black ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{group.reports.length} مواقف</span></div><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">{group.reports.map((report:any) => {
    // Calculate actual entries count for the selected period
    let entryCount = 0;
    const prefixes = ['central', 'western', 'southern', 'middle']; // DIVISION_PREFIXES equivalents
    prefixes.forEach(prefix => {
      const colName = getCollectionName(prefix, report);
      const rows = records?.[colName] || [];
      const periodRows = rows.filter((row: any) => {
        if (isWeeklyReport(report)) return row.weekId === makeWeekId(selectedMonth, selectedWeek) || (row.periodMonth === selectedMonth && Number(row.weekNumber) === Number(selectedWeek));
        return row.month === selectedMonth || row.periodMonth === selectedMonth;
      });
      entryCount += periodRows.length;
    });

    return <Link key={report.key} href={`/departments/fuel-reports?report=${report.key}`} className={`rounded-3xl border p-5 hover:-translate-y-1 transition-all shadow-lg ${theme === 'dark' ? 'bg-slate-950/50 border-slate-700 hover:border-cyan-500/60' : 'bg-slate-50 border-slate-200 hover:border-cyan-400'}`}><div className="flex items-center gap-3"><Table2 className="w-8 h-8 text-cyan-400"/><div><h3 className={`font-black leading-7 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{report.title}</h3><p className={`text-xs font-bold mt-1 ${entryCount > 0 ? 'text-emerald-500' : 'text-slate-500'}`}>{isWeeklyReport(report) ? 'أسبوعي' : 'شهري'} — {entryCount > 0 ? `تم تسجيل ${entryCount} إدخال` : 'لا توجد إدخالات مسجلة'}</p></div></div></Link>
  })}</div></section>)}</div>;
}


export default function FuelReportsPage() {
  return <Suspense fallback={null}><FuelReportsContent /></Suspense>;
}
