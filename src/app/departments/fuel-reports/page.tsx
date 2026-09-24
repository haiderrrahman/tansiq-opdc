"use client";
import { Send, Mail, PenTool, ClipboardList, BookOpen, BarChart3, Download, FileDown, FileText, Home, Printer, Table2, ShieldCheck, Droplet, Factory, Zap, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';


import React, { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';

import Link from 'next/link';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { BRANCH_REPORTS, CATEGORY_TITLES, DIVISION_LABELS, DIVISION_PREFIXES, DIVISION_PROVINCES, getCollectionName, type BranchReportConfig, type ReportField } from '@/lib/branchReports';
import { exportReportXlsx, sanitizeXlsxFileName } from '@/lib/xlsxReports';
import { printDetailedTablePdf } from '@/lib/generateInfographicPdf';
import { logActivity } from '@/lib/activityLog';
import { useAuth } from '@/modules/auth/AuthContext';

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
  const { user } = useAuth() as any;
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
        let entries = periodRows.filter((row) => {
          const rowBranch = String(row.branch || '').trim();
          if (rowBranch === province) return true;
          if (province === 'بغداد' && rowBranch.includes('بغداد')) return true;
          if (rowBranch === `فرع ${province}`) return true;
          return false;
        });

        let hasDuplicateWarning = false;
        if (entries.length > 1) {
           hasDuplicateWarning = true;
           entries.sort((a, b) => {
              const ta = a.timestamp?.seconds || a.updatedAt?.seconds || 0;
              const tb = b.timestamp?.seconds || b.updatedAt?.seconds || 0;
              return tb - ta;
           });
           entries = [entries[0]];
        }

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
        return { division: DIVISION_LABELS[prefix], branch: province, count: entries.length, values, entries, hasDuplicateWarning };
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
    await logActivity(user, 'تصدير إكسل (مواقف موحدة)', `تم تصدير الموقف الموحد: ${activeTotal.report.title}`);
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
      <div className={`min-h-screen p-4 sm:p-6 lg:p-8 transition-colors duration-300 ${theme === 'dark' ? 'bg-slate-50 dark:bg-[#0f172a] text-white' : 'bg-slate-100 text-slate-900'}`} dir="rtl">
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

          {activeTotal?.divisionRows.some((d: any) => d.branchRows.some((b: any) => b.hasDuplicateWarning)) && (
            <div className={`p-4 rounded-xl border font-bold text-sm flex items-center gap-3 ${theme === 'dark' ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-rose-50 border-rose-200 text-rose-600'}`}>
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <span>تنبيه: تم اكتشاف إدخالات متكررة لبعض الفروع في هذه الفترة. لضمان دقة المجاميع تم استبعاد التكرار واحتساب أحدث نسخة فقط، يرجى معالجة البيانات القديمة.</span>
            </div>
          )}

          {!activeReport && <ReportCards groupedReports={groupedReports} theme={theme} records={records} selectedMonth={selectedMonth} selectedWeek={selectedWeek} />}
          {activeTotal && !isWeeklyReport(activeTotal.report) && <UnifiedGlassDashboard item={activeTotal} periodText={periodText} theme={theme} exportTotalExcel={exportTotalExcel} printTotalPdf={printTotalPdf} />}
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
    const provinces = DIVISION_PROVINCES[prefix] || [];

    provinces.forEach(province => {
      const entries = periodRows.filter((row: any) => {
        const rowBranch = String(row.branch || '').trim();
        if (rowBranch === province) return true;
        if (province === 'بغداد' && rowBranch.includes('بغداد')) return true;
        if (rowBranch === `فرع ${province}`) return true;
        return false;
      });

      const validEntries = entries.filter((r: any) => {
        const p = String(r.product || '').trim();
        return p && !p.includes('[object') && p !== 'undefined' && p !== 'null' && !p.includes('مجموع');
      });

      if (validEntries.length > 0) {
        validEntries.forEach((r: any) => {
          allRows.push({
            ...r,
            division: DIVISION_LABELS[prefix],
            branch: province,
          });
        });
      } else {
        allRows.push({
          id: `empty-${prefix}-${province}-${weekId}`,
          division: DIVISION_LABELS[prefix],
          branch: province,
          gasOutlets: 0,
          gasOilOutlets: 0,
          whiteOilOutlets: 0,
          govStations: 0,
          privateStations: 0,
          product: '—',
          weeklyQty: 0,
          previousWeekQty: 0,
          dailyAverage: 0,
          govWeeklyQty: 0,
          privateWeeklyQty: 0,
          supplySource: '',
          notes: '',
          isEmpty: true,
        });
      }
    });
  });

  const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'مجموع البنزين', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل', '—'];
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
    const divOrder = DIVISION_PREFIXES.map(p => DIVISION_LABELS[p]);
    const divIdxA = divOrder.indexOf(a.division);
    const divIdxB = divOrder.indexOf(b.division);
    if (divIdxA !== divIdxB) return (divIdxA === -1 ? 99 : divIdxA) - (divIdxB === -1 ? 99 : divIdxB);
    
    if (a.branch !== b.branch) {
      const prefixA = DIVISION_PREFIXES.find(p => DIVISION_LABELS[p] === a.division);
      const provList = prefixA ? DIVISION_PROVINCES[prefixA] : [];
      const provIdxA = provList.indexOf(a.branch);
      const provIdxB = provList.indexOf(b.branch);
      if (provIdxA !== provIdxB && provIdxA !== -1 && provIdxB !== -1) return provIdxA - provIdxB;
      return String(a.branch).localeCompare(String(b.branch));
    }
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
    if (r.isEmpty || prod === '—' || !prod) return;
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

    if (!prod || isVirtualTotal || row.isGrandTotal || row.isEmpty || prod === '—') return;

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
    <div className={`space-y-8 animate-in fade-in zoom-in-95 duration-500 font-sans print:p-0 print:space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
      
      {/* Header / Phygital Element */}
      <div className={`relative overflow-hidden rounded-[2.5rem] p-8 border shadow-2xl backdrop-blur-2xl ${theme === 'dark' ? 'bg-white/70 dark:bg-[#0a0f1c]/70 border-white/10 shadow-[0_0_40px_rgba(6,182,212,0.15)]' : 'bg-white/70 border-slate-200/50 shadow-[0_10px_40px_rgba(0,0,0,0.05)]'}`}>
        <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/20 blur-[100px] rounded-full pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/20 blur-[100px] rounded-full pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex-1 text-right">
            <h1 className="text-4xl md:text-5xl font-black leading-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-500">{report.title} (التفصيلي)</h1>
            <p className={`mt-3 text-lg font-bold ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>الخلاصة الإحصائية الذكية - {periodText}</p>
          </div>
          
          <div className="flex items-center gap-6">
              <div className="flex flex-col gap-3 no-print">
                <button onClick={() => printDetailedTablePdf(allRows, periodText, report.title)} className={`px-5 py-3 rounded-2xl font-black flex items-center justify-center gap-2 transition-all shadow-lg hover:scale-105 ${theme === 'dark' ? 'bg-white/10 hover:bg-white/20 border border-white/10 text-white' : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'}`}>
                  <Printer className="w-5 h-5"/> طباعة التقرير التفصيلي (PDF)
                </button>
              </div>
             <div className={`p-3 rounded-2xl border backdrop-blur-md hidden print:block ${theme === 'dark' ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
               {/* eslint-disable-next-line @next/next/no-img-element */}
               <img src={qrCodeUrl} alt="QR Code" className="w-24 h-24 rounded-lg opacity-90" />
               <p className="text-[9px] font-bold text-center mt-2 opacity-60">امسح لعرض التفاعلي</p>
             </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `@media print { @page { size: landscape; margin: 5mm; } }` }} />
      <div className={`rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl overflow-hidden print:break-before-page print:border-none print:shadow-none print:bg-transparent ${theme === 'dark' ? 'bg-white/60 dark:bg-[#0a0f1c]/60 border-white/10' : 'bg-white/80 border-slate-200'}`}>
        <div className={`p-6 border-b flex items-center gap-3 print:hidden ${theme === 'dark' ? 'border-white/10 bg-white/5' : 'border-slate-100 bg-slate-50'}`}>
           <Table2 className="w-6 h-6 text-cyan-500" />
           <h2 className="text-xl font-black">البيانات التفصيلية (الجدول الذكي)</h2>
        </div>
        <div className="overflow-x-auto max-h-[700px] print:max-h-none print:overflow-visible">
          <table className="w-full min-w-[1400px] print:min-w-0 text-sm print:text-[7px] text-center print:table-auto">
            <thead className="sticky top-0 z-20 shadow-md print:static print:shadow-none">
              <tr className={`${theme === 'dark' ? 'text-slate-400 bg-slate-50 dark:bg-[#0f172a] print:bg-slate-100 print:text-slate-800' : 'text-slate-500 bg-slate-100'}`}>
                <th className="p-4 print:p-1 print:border font-black text-right pr-6">الشعبة</th>
                <th className="p-4 print:p-1 print:border font-black">الفرع / المحافظة</th>
                <th className="p-4 print:p-1 print:border font-black">عدد منافذ الغاز</th>
                <th className="p-4 print:p-1 print:border font-black">زيت الغاز</th>
                <th className="p-4 print:p-1 print:border font-black">النفط الأبيض</th>
                <th className="p-4 print:p-1 print:border font-black">محطات حكومي</th>
                <th className="p-4 print:p-1 print:border font-black">محطات أهلي</th>
                <th className="p-4 print:p-1 print:border font-black text-emerald-500 print:text-emerald-700">المنتوج</th>
                <th className="p-4 print:p-1 print:border font-black text-rose-500 print:text-rose-700">مجهزة أسبوعياً</th>
                <th className="p-4 print:p-1 print:border font-black">تجهيز أسبوع سابق</th>
                <th className="p-4 print:p-1 print:border font-black text-cyan-500 print:text-cyan-700">المعدل اليومي</th>
                <th className="p-4 print:p-1 print:border font-black text-blue-500">تجهيز حكومي</th>
                <th className="p-4 print:p-1 print:border font-black text-emerald-500">تجهيز أهلي</th>
                <th className="p-4 print:p-1 print:border font-black">جهة التجهيز</th>
                <th className="p-4 print:p-1 print:border font-black">ملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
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
                    <tr key={index} className={`transition-colors ${theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-slate-50'} ${isSumRow ? (theme === 'dark' ? 'bg-amber-900/20 font-black' : 'bg-amber-50 font-black') : ''}`}>
                      {isNewDivision && <td rowSpan={divisionRowSpan} className={`p-3 print:p-1 print:border font-black align-middle text-right pr-6 ${theme === 'dark' ? 'text-cyan-400 border-l border-white/5 bg-white/5 print:bg-slate-100 print:text-cyan-800' : 'text-cyan-700 border-l border-slate-100 bg-slate-100/50'}`}>{row.division}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-3 print:p-1 print:border font-bold align-middle ${theme === 'dark' ? 'text-slate-300 border-l border-white/5 print:text-slate-800' : 'text-slate-700 border-l border-slate-100'}`}>{row.branch}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-3 print:p-1 print:border align-middle font-mono ${theme === 'dark' ? 'text-slate-300 border-l border-white/5 print:text-slate-800' : 'text-slate-700 border-l border-slate-100'}`}>{row.gasOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-3 print:p-1 print:border align-middle font-mono ${theme === 'dark' ? 'text-slate-300 border-l border-white/5 print:text-slate-800' : 'text-slate-700 border-l border-slate-100'}`}>{row.gasOilOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-3 print:p-1 print:border align-middle font-mono ${theme === 'dark' ? 'text-slate-300 border-l border-white/5 print:text-slate-800' : 'text-slate-700 border-l border-slate-100'}`}>{row.whiteOilOutlets}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-3 print:p-1 print:border align-middle font-mono ${theme === 'dark' ? 'text-slate-300 border-l border-white/5 print:text-slate-800' : 'text-slate-700 border-l border-slate-100'}`}>{row.govStations}</td>}
                      {isNewBranch && <td rowSpan={branchRowSpan} className={`p-3 print:p-1 print:border align-middle font-mono ${theme === 'dark' ? 'text-slate-300 border-l border-white/5 print:text-slate-800' : 'text-slate-700 border-l border-slate-100'}`}>{row.privateStations}</td>}
                      <td className={`p-3 print:p-1 print:border font-bold ${isSumRow ? 'text-amber-500 print:text-amber-700' : 'text-emerald-500 print:text-emerald-700'}`}>{row.product}</td>
                      <td className="p-3 print:p-1 print:border font-mono font-bold text-rose-500 print:text-rose-700">{(Number(row.weeklyQty) || 0).toLocaleString()}</td>
                      <td className="p-3 print:p-1 print:border font-mono print:text-slate-800">{(Number(row.previousWeekQty) || 0).toLocaleString()}</td>
                      <td className="p-3 print:p-1 print:border font-mono font-black text-cyan-500 print:text-cyan-700">{(Number(row.dailyAverage) || 0).toLocaleString()}</td>
                      <td className="p-3 print:p-1 print:border font-mono font-bold text-blue-500">{row.govWeeklyQty ? (Number(row.govWeeklyQty) || 0).toLocaleString() : ''}</td>
                      <td className="p-3 print:p-1 print:border font-mono font-bold text-emerald-500">{row.privateWeeklyQty ? (Number(row.privateWeeklyQty) || 0).toLocaleString() : ''}</td>
                      <td className="p-3 print:p-1 print:border text-xs opacity-80">{row.supplySource || ''}</td>
                      <td className="p-3 print:p-1 print:border text-xs opacity-70">{row.notes || ''}</td>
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
    <div className={`space-y-8 animate-in fade-in zoom-in-95 duration-500 font-sans print:p-0 print:space-y-6 ${theme === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
      
      {/* Header / Phygital Element */}
      <div className={`relative overflow-hidden rounded-[2.5rem] p-8 border shadow-2xl backdrop-blur-2xl ${theme === 'dark' ? 'bg-white/70 dark:bg-[#0a0f1c]/70 border-white/10 shadow-[0_0_40px_rgba(6,182,212,0.15)]' : 'bg-white/70 border-slate-200/50 shadow-[0_10px_40px_rgba(0,0,0,0.05)]'}`}>
        {/* Glow Effects */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/20 blur-[100px] rounded-full pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/20 blur-[100px] rounded-full pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex-1 text-right">
            <h1 className="text-4xl md:text-5xl font-black leading-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-500">{item.report.title}</h1>
            <p className={`mt-3 text-lg font-bold ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>الخلاصة الإحصائية الذكية - {periodText}</p>
          </div>
          
          <div className="flex items-center gap-6">
             <div className="flex flex-col gap-3 no-print">
               <button onClick={printTotalPdf} className={`px-5 py-3 rounded-2xl font-black flex items-center justify-center gap-2 transition-all shadow-lg hover:scale-105 ${theme === 'dark' ? 'bg-white/10 hover:bg-white/20 border border-white/10 text-white' : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'}`}>
                 <Printer className="w-5 h-5"/> طباعة التقرير التفصيلي (PDF)
               </button>
               <button onClick={exportTotalExcel} className={`px-5 py-3 rounded-2xl font-black flex items-center justify-center gap-2 transition-all shadow-lg hover:scale-105 ${theme === 'dark' ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-400' : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'}`}>
                 <Download className="w-5 h-5"/> تصدير إكسل
               </button>
             </div>
             
             {/* Phygital QR Code (Visible on Print) */}
             <div className={`p-3 rounded-2xl border backdrop-blur-md hidden print:block ${theme === 'dark' ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
               {/* eslint-disable-next-line @next/next/no-img-element */}
               <img src={qrCodeUrl} alt="QR Code" className="w-24 h-24 rounded-lg opacity-90" />
               <p className="text-[9px] font-bold text-center mt-2 opacity-60">امسح لعرض التفاعلي</p>
             </div>
          </div>
        </div>
      </div>

      {/* KPI Glass Cards */}
      {kpiFields.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className={`p-6 rounded-[2rem] border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-2 ${theme === 'dark' ? 'bg-gradient-to-br from-white/5 to-transparent border-white/10 hover:border-cyan-500/50 shadow-[0_0_15px_rgba(0,0,0,0.5)]' : 'bg-white/80 border-slate-200 hover:border-cyan-400 shadow-lg'}`}>
             <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity"><BarChart3 className="w-24 h-24"/></div>
             <p className={`text-sm font-black mb-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>إجمالي الإدخالات</p>
             <h3 className="text-4xl font-black">{item.grandCount.toLocaleString()}</h3>
          </div>
          {kpiFields.map((kpi: any, idx: number) => {
             const colors = ['cyan', 'emerald', 'amber', 'rose'];
             const c = colors[idx % colors.length];
             return (
               <div key={kpi.name} className={`p-6 rounded-[2rem] border backdrop-blur-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-2 ${theme === 'dark' ? 'bg-gradient-to-br from-white/5 to-transparent border-white/10 hover:border-white/20 shadow-[0_0_15px_rgba(0,0,0,0.5)]' : 'bg-white/80 border-slate-200 shadow-lg'}`}>
                  <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-${c}-500`}><PieChart className="w-24 h-24"/></div>
                  <p className={`text-sm font-black mb-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{kpi.label}</p>
                  <h3 className={`text-3xl lg:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-l ${theme === 'dark' ? 'from-white to-slate-400' : 'from-slate-900 to-slate-600'}`}>
                    {(item.grandValues[kpi.name] || 0).toLocaleString()}
                  </h3>
               </div>
             );
          })}
        </div>
      )}

      {/* Isometric / 3D Layout Section */}
      {mainKpi && barChartData.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 print:break-inside-avoid">
          {/* Top/Bottom Branches */}
          <div className="col-span-1 space-y-6 flex flex-col justify-between">
            {topBranch && (
              <div className={`p-6 rounded-[2rem] border backdrop-blur-xl shadow-2xl relative overflow-hidden flex-1 ${theme === 'dark' ? 'bg-[#0f172a]/80 border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.1)]' : 'bg-emerald-50/90 border-emerald-200'}`}>
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/20 blur-[50px] rounded-full pointer-events-none"></div>
                <div className="flex items-center gap-3 mb-4 text-emerald-500">
                  <div className="p-2 rounded-xl bg-emerald-500/10"><TrendingUp className="w-6 h-6"/></div>
                  <h3 className="font-black text-sm">المحافظة الأعلى تسجيلًا</h3>
                </div>
                <p className="text-3xl font-black mb-1">{topBranch.branch}</p>
                <p className={`text-sm font-bold opacity-80`}>{topBranch.division}</p>
                <div className="mt-4 pt-4 border-t border-emerald-500/20 flex justify-between items-end">
                   <div>
                     <p className="text-xs font-bold opacity-70 mb-1">{mainKpi.label}</p>
                     <p className="text-2xl font-black text-emerald-500">{(topBranch.values[mainKpi.name] || 0).toLocaleString()}</p>
                   </div>
                   <div className="text-xs font-black bg-emerald-500/20 text-emerald-500 px-3 py-1 rounded-full">{topBranch.count} قيود</div>
                </div>
              </div>
            )}
            {bottomBranch && (
              <div className={`p-6 rounded-[2rem] border backdrop-blur-xl shadow-2xl relative overflow-hidden flex-1 ${theme === 'dark' ? 'bg-[#0f172a]/80 border-rose-500/30 shadow-[0_0_30px_rgba(225,29,72,0.1)]' : 'bg-rose-50/90 border-rose-200'}`}>
                <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/20 blur-[50px] rounded-full pointer-events-none"></div>
                <div className="flex items-center gap-3 mb-4 text-rose-500">
                  <div className="p-2 rounded-xl bg-rose-500/10"><TrendingDown className="w-6 h-6"/></div>
                  <h3 className="font-black text-sm">المحافظة الأقل تسجيلًا</h3>
                </div>
                <p className="text-3xl font-black mb-1">{bottomBranch.branch}</p>
                <p className={`text-sm font-bold opacity-80`}>{bottomBranch.division}</p>
                <div className="mt-4 pt-4 border-t border-rose-500/20 flex justify-between items-end">
                   <div>
                     <p className="text-xs font-bold opacity-70 mb-1">{mainKpi.label}</p>
                     <p className="text-2xl font-black text-rose-500">{(bottomBranch.values[mainKpi.name] || 0).toLocaleString()}</p>
                   </div>
                   <div className="text-xs font-black bg-rose-500/20 text-rose-500 px-3 py-1 rounded-full">{bottomBranch.count} قيود</div>
                </div>
              </div>
            )}
          </div>
          
          {/* Glassmorphism Bar Chart */}
          <div className={`col-span-1 lg:col-span-2 p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl relative ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-white/10' : 'bg-white/90 border-slate-200'}`}>
            <h3 className="text-xl font-black mb-6 flex items-center gap-2"><BarChart3 className="w-6 h-6 text-cyan-500"/> ترتيب أعلى 10 فروع ({mainKpi.label})</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }} barSize={30}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#ffffff10' : '#00000010'} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 'bold' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: theme === 'dark' ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 'bold' }} tickFormatter={(val) => val.toLocaleString()} />
                  <Tooltip cursor={{ fill: theme === 'dark' ? '#ffffff05' : '#00000005' }} contentStyle={{ backgroundColor: theme === 'dark' ? '#0f172acc' : '#ffffffcc', borderRadius: '16px', border: 'none', backdropFilter: 'blur(10px)', color: theme === 'dark' ? '#fff' : '#000', fontWeight: 'bold', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)' }} itemStyle={{ color: '#06b6d4', fontWeight: '900' }} />
                  <Bar dataKey="value" radius={[10, 10, 10, 10]}>
                    {barChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === 0 ? '#10b981' : index === barChartData.length - 1 ? '#f43f5e' : '#0ea5e9'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* The Glass Table */}
      <style dangerouslySetInnerHTML={{ __html: `@media print { @page { size: landscape; margin: 5mm; } }` }} />
      <div className={`rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl overflow-hidden print:break-before-page print:border-none print:shadow-none print:bg-transparent ${theme === 'dark' ? 'bg-white/60 dark:bg-[#0a0f1c]/60 border-white/10' : 'bg-white/80 border-slate-200'}`}>
        <div className={`p-6 border-b flex items-center gap-3 print:hidden ${theme === 'dark' ? 'border-white/10 bg-white/5' : 'border-slate-100 bg-slate-50'}`}>
           <Table2 className="w-6 h-6 text-cyan-500" />
           <h2 className="text-xl font-black">البيانات التفصيلية (الجدول الذكي)</h2>
        </div>
        <div className="overflow-x-auto print:max-h-none print:overflow-visible">
          <table className="w-full min-w-[1200px] print:min-w-0 text-sm text-center print:text-[8px] print:table-auto">
            <thead className="print:static print:shadow-none">
              <tr className={`${theme === 'dark' ? 'text-slate-400 bg-white/5' : 'text-slate-500 bg-slate-100'}`}>
                <th className="p-4 font-black text-right pr-6">الشعبة</th>
                <th className="p-4 font-black">الفرع / المحافظة</th>
                <th className="p-4 font-black">الإدخالات</th>
                {fields.map((f: any) => (
                  <th key={f.name} className="p-4 font-black">{f.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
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
                              <tr key={`${branch.branch}-entry-${index}`} className={`transition-colors ${theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-slate-50'} ${divIdx % 2 === 0 ? '' : (theme === 'dark' ? 'bg-[#0f172a]/30' : 'bg-slate-50/50')}`}>
                                {renderDivisionCell && <td rowSpan={divisionRowSpan} className={`p-3 font-black align-middle text-right pr-6 ${theme === 'dark' ? 'text-cyan-400 border-l border-white/5 bg-white/5' : 'text-cyan-700 border-l border-slate-100 bg-slate-100/50'}`}>{division.division}</td>}
                                {isBranchFirst && <td rowSpan={branchRowSpan} className={`p-3 font-bold align-middle ${theme === 'dark' ? 'text-slate-300 border-l border-white/5' : 'text-slate-700 border-l border-slate-100'}`}>{branch.branch}</td>}
                                <td className="p-3">
                                  <span className={`px-2 py-1 rounded-full text-xs font-black ${entry.isEmpty ? (theme === 'dark' ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-100 text-rose-600') : (theme === 'dark' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600')}`}>
                                    {entry.isEmpty ? 0 : 1}
                                  </span>
                                </td>
                                {fields.map((f: any) => {
                                  const rawVal = entry[f.name];
                                  const displayVal = entry.isEmpty ? '-' : String(rawVal ?? '-');
                                  const isNumeric = f.type === 'number' || f.total;
                                  return (
                                    <td key={f.name} className={`p-3 whitespace-pre-wrap ${isNumeric ? 'font-mono font-bold' : ''}`}>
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
              {/* Grand Total Row */}
              <tr className={`font-black text-lg shadow-inner ${theme === 'dark' ? 'bg-gradient-to-r from-cyan-900/40 to-blue-900/40 text-white' : 'bg-gradient-to-r from-cyan-100 to-blue-100 text-slate-800'}`}>
                <td colSpan={2} className="p-5 text-right pr-6 rounded-br-[2rem]">المجموع الكلي للشعب الأربعة</td>
                <td className="p-5">
                  <span className={`px-3 py-1 rounded-full text-sm ${theme === 'dark' ? 'bg-white/20' : 'bg-slate-900/10'}`}>{item.grandCount}</span>
                </td>
                {fields.map((f: any) => {
                  const val = item.grandValues[f.name] !== undefined && item.grandValues[f.name] !== '' ? item.grandValues[f.name].toLocaleString() : '-';
                  return (
                    <td key={f.name} className="p-5 font-mono">{val}</td>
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
  
  return <div className="space-y-8 no-print">{groupedReports.map((group:any) => <section key={group.title} className={`rounded-[2rem] border p-4 sm:p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/55 border-slate-700' : 'bg-white border-slate-200'}`}><div className="mb-4 flex items-center justify-between gap-3"><h2 className={`text-xl font-black border-r-4 pr-3 ${theme === 'dark' ? 'border-cyan-400 text-cyan-300' : 'border-cyan-600 text-cyan-700'}`}>{group.title}</h2><span className={`rounded-full px-3 py-1 text-xs font-black ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{group.reports.length} مواقف</span></div><div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-4 gap-4">{group.reports.map((report:any) => {
    // Calculate actual entries count for the selected period
    let entryCount = 0;
    DIVISION_PREFIXES.forEach(prefix => {
      const colName = getCollectionName(prefix, report);
      const rows = records?.[colName] || [];
      const periodRows = rows.filter((row: any) => {
        if (isWeeklyReport(report)) return row.weekId === makeWeekId(selectedMonth, selectedWeek) || (row.periodMonth === selectedMonth && Number(row.weekNumber) === Number(selectedWeek));
        return row.month === selectedMonth || row.periodMonth === selectedMonth;
      });
      entryCount += periodRows.length;
    });

    return <Link key={report.key} href={`/departments/fuel-reports?report=${report.key}`} prefetch={true} className={`group p-6 rounded-[2rem] transition-all text-center flex flex-col items-center gap-4 shadow-lg border hover:-translate-y-1 ${theme === 'dark' ? 'bg-white/60 dark:bg-[#0a0f1c]/60 border-slate-700/50 hover:bg-cyan-600/10 hover:border-cyan-500/50' : 'bg-white border-slate-200 hover:bg-cyan-50 hover:border-cyan-300'}`}>
      <div className={`p-4 rounded-2xl border shadow-xl transition-transform duration-200 group-hover:scale-110 ${theme === 'dark' ? 'bg-slate-800 text-cyan-400 border-slate-700' : 'bg-slate-50 text-cyan-600 border-slate-100'}`}>
        {report.category === 'admin' ? <ShieldCheck className="w-10 h-10" /> : report.category === 'products' ? <Droplet className="w-10 h-10" /> : report.category === 'factories' ? <Factory className="w-10 h-10" /> : <Zap className="w-10 h-10" />}
      </div>
      <div>
        <h3 className={`text-sm sm:text-lg font-black leading-snug mt-2 transition-colors ${theme === 'dark' ? 'text-slate-200 group-hover:text-white' : 'text-slate-800 group-hover:text-cyan-900'}`}>{report.title}</h3>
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

      if (!prod || isVirtualTotal || row.isGrandTotal || row.isEmpty || prod === '—') return;
      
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

  const printDashboard = async () => {
    // 1. Compute productsList and branchStationsMap from allRows (exactly like WeeklyQuantitiesViews does)
    const productsData = new Map<string, any>();
    const branchStationsMap = new Map<string, any>();

    allRows.forEach((row: any) => {
      const branch = String(row.branch || '').trim();
      let prod = String(row.product || '').trim();
      
      // Normalize product names to merge LPG variants
      if (prod.includes('LPG') || prod.includes('الغاز السائل') || prod.includes('غاز سائل')) {
        prod = 'الغاز السائل';
      }
      if (prod === 'نفط ابيض') prod = 'نفط أبيض';

      const isVirtualTotal = row.id?.startsWith('virtual-total') || row.isGrandTotal;
      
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

      if (!prod || isVirtualTotal || row.isGrandTotal || row.isEmpty || prod === '—') return;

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

    const productsList = Array.from(productsData.values());
    productsList.forEach(p => {
      p.branches.sort((a: any, b: any) => b.weeklyQty - a.weeklyQty);
      p.highestBranch = p.branches.length > 0 ? p.branches[0] : null;
      p.lowestBranch = p.branches.length > 0 ? p.branches[p.branches.length - 1] : null;
    });

    const productsOrder = ['بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'نفط أبيض', 'نفط ابيض', 'زيت الغاز', 'الغاز السائل', '(LPG) غاز سائل'];
    productsList.sort((a, b) => {
      const idxA = productsOrder.findIndex(x => x === a.name);
      const idxB = productsOrder.findIndex(x => x === b.name);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });

    // 2. Generate PDF HTML using the same professional generator
    const { generateInfographicHtml } = await import('@/lib/generateInfographicPdf');
    
    // Calculate days for current week and previous week
    const currentWeekRange = getWeekRange(selectedMonth, selectedWeek);
    const daysCurrent = currentWeekRange.end - currentWeekRange.start + 1;
    
    let prevM = Number(selectedMonth.split('-')[1]) - 1;
    let prevY = Number(selectedMonth.split('-')[0]);
    if (prevM === 0) { prevM = 12; prevY--; }
    const prevMonthValue = `${prevY}-${prevM.toString().padStart(2, '0')}`;
    const prevWeekRange = selectedWeek === 1 ? getWeekRange(prevMonthValue, 4) : getWeekRange(selectedMonth, selectedWeek - 1);
    const daysPrevious = prevWeekRange.end - prevWeekRange.start + 1;

    const html = generateInfographicHtml(productsList, branchStationsMap, periodText, daysCurrent, daysPrevious);
    
    // 3. Print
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
  };

  return (
    <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print bg-slate-50/40 dark:bg-slate-800/40 p-3 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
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

        <div className="grid grid-cols-2 md:grid-cols-3 gap-6 mb-8">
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

        <div className="grid grid-cols-2 lg:grid-cols-2 gap-6 mb-10">
          <div className={`p-6 rounded-[2rem] border shadow-xl flex items-center justify-around ${theme === 'dark' ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <div className="text-center border-l border-slate-300/50 dark:border-slate-600/50 pl-6">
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

        <h3 className="text-xl font-black mb-6 text-cyan-400 border-b border-slate-200/50 dark:border-slate-700/50 pb-2">تفاصيل المنتجات ضمن ({stats.groupName})</h3>
        <div className="grid grid-cols-2 md:grid-cols-2 gap-6">
          {stats.activeProducts.map((p: any, idx: number) => (
            <div key={idx} className={`p-6 rounded-[2rem] border shadow-lg transition-transform hover:-translate-y-1 ${theme === 'dark' ? 'bg-slate-950/40 border-slate-700/70 hover:border-cyan-500/50' : 'bg-white border-slate-200 hover:border-cyan-300'}`}>
              <div className="flex justify-between items-center mb-4 border-b border-slate-200/30 dark:border-slate-700/30 pb-4">
                <h4 className="text-sm sm:text-lg font-black text-cyan-300">{p.name}</h4>
                <div className="text-2xl font-black text-slate-800 dark:text-white">{p.weeklyQty.toLocaleString()} <span className="text-xs text-slate-500">لتر</span></div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-slate-50/30 dark:bg-slate-800/30 p-3 rounded-xl">
                  <p className="text-xs text-slate-400 mb-1">المعدل اليومي</p>
                  <p className="font-black">{p.dailyAverage.toLocaleString()}</p>
                </div>
                <div className="bg-slate-50/30 dark:bg-slate-800/30 p-3 rounded-xl">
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

              <div className="bg-white/50 dark:bg-slate-900/50 rounded-xl p-4 border border-slate-800">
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

        {stats.activeProducts.length === 1 && (
          <div className="mt-12">
            <h3 className="text-2xl font-black mb-8 text-cyan-400 border-b-2 border-slate-200/50 dark:border-slate-700/50 pb-4">التفاصيل حسب المناطق والفروع (الانتشار الجغرافي)</h3>
            <div className="grid grid-cols-2 xl:grid-cols-2 gap-6">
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
                  let colorClass = 'text-blue-400 border-blue-600/50';
                  if (divName.includes('شمال')) colorClass = 'text-orange-400 border-orange-600/50';
                  else if (divName.includes('جنوب')) colorClass = 'text-emerald-400 border-emerald-600/50';
                  else if (divName.includes('وسط')) colorClass = 'text-purple-400 border-purple-600/50';
                  else if (divName.includes('مركز')) colorClass = 'text-rose-400 border-rose-600/50';

                  return (
                    <div key={divIdx} className={`p-6 rounded-[2rem] border shadow-xl ${theme === 'dark' ? 'bg-slate-800/40 border-slate-700/50' : 'bg-slate-50 border-slate-200'}`}>
                      <h4 className={`text-xl font-black mb-6 border-b pb-2 inline-block ${colorClass}`}>{divName}</h4>
                      <div className="flex flex-col gap-4">
                        {branches.map((b: any, bIdx: number) => {
                          const diff = b.weeklyQty - b.previousQty;
                          const isP = diff > 0;
                          return (
                            <div key={bIdx} className={`p-4 rounded-xl border flex flex-col gap-3 transition-colors hover:border-cyan-500/50 ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700' : 'bg-white border-slate-300'}`}>
                              <div className="flex justify-between items-center border-b border-slate-200/50 dark:border-slate-700/50 pb-2">
                                <span className={`text-sm sm:text-lg font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{b.name}</span>
                                <span className={`text-xs px-2 py-1 rounded-md font-bold ${theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                                  محطات: {b.govStations} حكومي / {b.privateStations} أهلي
                                </span>
                              </div>
                              <div className="grid grid-cols-4 gap-2 text-center text-sm">
                                <div>
                                  <div className="text-slate-400 text-xs mb-1">المجهزة أسبوعياً</div>
                                  <div className="font-black text-blue-400">{b.weeklyQty.toLocaleString()}</div>
                                </div>
                                <div>
                                  <div className="text-slate-400 text-xs mb-1">الأسبوع السابق</div>
                                  <div className="font-bold">{b.previousQty.toLocaleString()}</div>
                                </div>
                                <div>
                                  <div className="text-slate-400 text-xs mb-1">المعدل اليومي</div>
                                  <div className="font-bold text-slate-500">{b.dailyAverage.toLocaleString()}</div>
                                </div>
                                <div>
                                  <div className="text-slate-400 text-xs mb-1">الفرق</div>
                                  <div className={`font-black ${isP ? 'text-emerald-400' : 'text-rose-400'}`} dir="ltr">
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
