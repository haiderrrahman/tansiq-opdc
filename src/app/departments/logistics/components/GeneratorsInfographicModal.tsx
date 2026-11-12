"use client";

import React, { useRef, useState } from 'react';
import { 
  X, 
  Printer, 
  Download, 
  Sparkles, 
  Building2, 
  Fuel, 
  Gauge, 
  CheckCircle2, 
  TrendingUp, 
  TrendingDown, 
  Activity, 
  BarChart3, 
  PieChart, 
  FileText, 
  Calendar,
  Layers,
  Award
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { globalShowAlert } from '@/components/UIProvider';

interface GeneratorsInfographicModalProps {
  month: string;
  data: any[];
  onClose: () => void;
  previousMonthData?: any[];
}

const MONTH_NAMES_AR: Record<string, string> = {
  '01': 'كانون الثاني',
  '02': 'شباط',
  '03': 'آذار',
  '04': 'نيسان',
  '05': 'أيار',
  '06': 'حزيران',
  '07': 'تموز',
  '08': 'آب',
  '09': 'أيلول',
  '10': 'تشرين الأول',
  '11': 'تشرين الثاني',
  '12': 'كانون الأول',
};

export default function GeneratorsInfographicModal({
  month,
  data,
  onClose,
  previousMonthData = []
}: GeneratorsInfographicModalProps) {
  const infographicRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Month parse
  const [yearStr, monthNum] = (month || '2026-03').split('-');
  const monthNameAr = MONTH_NAMES_AR[monthNum] || monthNum || 'الحالي';

  // Totals current
  const totalRegistered = data.reduce((acc, g) => acc + (Number(g.registeredCount) || 0), 0);
  const totalSupplied = data.reduce((acc, g) => acc + (Number(g.suppliedCount) || 0), 0);
  const totalCapacityKV = data.reduce((acc, g) => acc + (Number(g.totalCapacityKV) || 0), 0);
  const totalActualFuel = data.reduce((acc, g) => acc + (Number(g.totalSuppliedActualLiters) || 0), 0);
  const totalRegisteredGasOil = data.reduce((acc, g) => acc + (Number(g.registeredGasOilActual) || 0), 0);
  const branchesCount = data.length;

  const supplyPercentage = totalRegistered > 0 ? ((totalSupplied / totalRegistered) * 100).toFixed(1) : '0';

  // Previous month comparison
  const prevSupplied = previousMonthData.reduce((acc, g) => acc + (Number(g.suppliedCount) || 0), 0);
  const prevCapacity = previousMonthData.reduce((acc, g) => acc + (Number(g.totalCapacityKV) || 0), 0);
  const prevActualFuel = previousMonthData.reduce((acc, g) => acc + (Number(g.totalSuppliedActualLiters) || 0), 0);

  const calcDiff = (curr: number, prev: number) => {
    if (!prev) return { diffText: 'مستقر', isUp: true, pct: '0' };
    const pct = (((curr - prev) / prev) * 100);
    const absPct = Math.abs(pct).toFixed(1);
    if (pct > 0) return { diffText: `ارتفاع ${absPct}%`, isUp: true, pct: `+${absPct}%` };
    if (pct < 0) return { diffText: `انخفاض ${absPct}%`, isUp: false, pct: `-${absPct}%` };
    return { diffText: 'مستقر', isUp: true, pct: '0%' };
  };

  const diffSupplied = calcDiff(totalSupplied, prevSupplied);
  const diffCapacity = calcDiff(totalCapacityKV, prevCapacity);
  const diffFuel = calcDiff(totalActualFuel, prevActualFuel);

  // Top 5 Provinces by Fuel
  const sortedByFuel = [...data].sort((a, b) => (Number(b.totalSuppliedActualLiters) || 0) - (Number(a.totalSuppliedActualLiters) || 0));
  const topBranches = sortedByFuel.slice(0, 5);
  const maxBranchFuel = Math.max(...data.map(d => Number(d.totalSuppliedActualLiters) || 0), 1);

  // Save PDF
  const handleDownloadPDF = async () => {
    if (!infographicRef.current) return;
    try {
      setIsExporting(true);
      const element = infographicRef.current;
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#0b1c14',
        logging: false,
        onclone: (clonedDoc) => {
          const allText = clonedDoc.querySelectorAll('*');
          allText.forEach((el: any) => {
            el.style.letterSpacing = '0px';
          });
        }
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`انفوجرافيك_المولدات_السكنية_شهر_${monthNameAr}_${yearStr}.pdf`);
      globalShowAlert('تم تنزيل الإنفوجرافيك كملف PDF عالي الدقة بنجاح', 'success');
    } catch (err) {
      console.error(err);
      globalShowAlert('حدث خطأ أثناء حفظ الإنفوجرافيك كـ PDF', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Direct Browser Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] shadow-2xl w-full max-w-5xl flex flex-col max-h-[96vh] overflow-hidden">
        
        {/* Header Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950/80 flex-shrink-0 no-print">
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-gradient-to-tr from-amber-600 to-amber-400 text-white rounded-2xl shadow-lg shadow-amber-500/25">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                لوحة الإنفوجرافيك التحليلي للمولدات السكنية
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  {monthNameAr} {yearStr}
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                ملخص تنفيذي وإحصائي عالي الدقة جاهز للطباعة وتصدير PDF المباشر
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadPDF}
              disabled={isExporting}
              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'جاري التصدير...' : 'حفظ كـ PDF'}</span>
            </button>
            <button
              onClick={handlePrint}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-slate-700 shadow-sm"
              title="طباعة مباشرة"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-rose-400 rounded-xl hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Container with Printable Infographic */}
        <div className="overflow-y-auto custom-scrollbar p-3 sm:p-6 bg-slate-950/50 flex justify-center">
          
          {/* THE INFOGRAPHIC CANVAS */}
          <div
            ref={infographicRef}
            className="w-full max-w-[850px] bg-gradient-to-b from-[#0b1c14] via-[#0e261a] to-[#07110c] text-white p-6 sm:p-8 rounded-[2rem] border border-amber-500/30 shadow-[0_20px_50px_rgba(0,0,0,0.8)] relative overflow-hidden"
            style={{ minHeight: '1150px' }}
          >
            {/* Ambient Background Glows */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute top-1/3 left-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

            {/* TOP HEADER: Ministry and Coordination Logo & Title */}
            <div className="relative z-10 border-b border-slate-700/60 pb-6 mb-6">
              <div className="flex items-center justify-between gap-4">
                <div className="text-right">
                  <div className="text-xs sm:text-sm font-bold text-amber-400 uppercase tracking-wider">
                    جمهورية العراق - وزارة النفط
                  </div>
                  <div className="text-sm sm:text-base font-black text-slate-200">
                    شركة توزيع المنتجات النفطية
                  </div>
                  <div className="text-xs text-slate-400 font-bold">
                    قسم التنسيق والمتابعة المركزي • شعبة المتابعة اللوجستية
                  </div>
                </div>

                <div className="flex flex-col items-center text-center">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-300 p-0.5 shadow-xl shadow-amber-500/30 flex items-center justify-center">
                    <div className="w-full h-full bg-slate-950 rounded-[0.9rem] flex flex-col items-center justify-center text-amber-400">
                      <Fuel className="w-7 h-7 animate-pulse" />
                    </div>
                  </div>
                </div>

                <div className="text-left" dir="ltr">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-mono text-xs font-black">
                    <Calendar className="w-3.5 h-3.5" />
                    {yearStr} - {monthNameAr}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 font-mono">
                    GENERATOR REPORT
                  </div>
                </div>
              </div>

              {/* Main Infographic Banner */}
              <div className="mt-6 text-center">
                <span className="px-3.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> الموقف الشهري التنفيذي الموحد
                </span>
                <h1 className="text-xl sm:text-3xl font-black mt-2 text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-white to-amber-300">
                  إحصائيات وتجهيز المولدات السكنية في عموم المحافظات
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 font-medium mt-1">
                  بيان كميات وقود زيت الغاز المجهزة وعدد المولدات المسجلة والقدرات التوليدية لشهر {monthNameAr} {yearStr}
                </p>
              </div>
            </div>

            {/* KEY METRICS CARDS (4 BIG STATS) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 relative z-10 mb-6">
              
              {/* Stat 1: Registered Count */}
              <div className="bg-slate-900/80 border border-slate-700/60 rounded-2xl p-4 text-center relative overflow-hidden backdrop-blur-sm shadow-lg">
                <div className="w-8 h-8 mx-auto rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center mb-2">
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="text-[11px] font-bold text-slate-400 mb-0.5">المولدات المسجلة</div>
                <div className="text-xl sm:text-2xl font-black text-white font-mono">
                  {totalRegistered.toLocaleString()}
                </div>
                <div className="text-[10px] text-blue-400 font-bold mt-1">
                  في {branchesCount} فرعاً توزيعياً
                </div>
              </div>

              {/* Stat 2: Supplied Count & % */}
              <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-4 text-center relative overflow-hidden backdrop-blur-sm shadow-lg">
                <div className="w-8 h-8 mx-auto rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-2">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="text-[11px] font-bold text-emerald-300 mb-0.5">المولدات المجهزة فعلياً</div>
                <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">
                  {totalSupplied.toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-400 font-bold mt-1 flex items-center justify-center gap-1">
                  <span>نسبة التجهيز:</span>
                  <span className="font-black text-white">{supplyPercentage}%</span>
                </div>
              </div>

              {/* Stat 3: Capacity KV */}
              <div className="bg-slate-900/80 border border-amber-500/30 rounded-2xl p-4 text-center relative overflow-hidden backdrop-blur-sm shadow-lg">
                <div className="w-8 h-8 mx-auto rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-2">
                  <Gauge className="w-4 h-4" />
                </div>
                <div className="text-[11px] font-bold text-amber-300 mb-0.5">القدرة الكلية (KV)</div>
                <div className="text-xl sm:text-2xl font-black text-amber-400 font-mono">
                  {totalCapacityKV.toLocaleString()}
                </div>
                <div className="text-[10px] text-amber-300/80 font-bold mt-1">
                  كيلو فولت أمبير للمنظومة
                </div>
              </div>

              {/* Stat 4: Total Fuel Supplied */}
              <div className="bg-slate-900/80 border border-cyan-500/30 rounded-2xl p-4 text-center relative overflow-hidden backdrop-blur-sm shadow-lg">
                <div className="w-8 h-8 mx-auto rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center mb-2">
                  <Fuel className="w-4 h-4" />
                </div>
                <div className="text-[11px] font-bold text-cyan-300 mb-0.5">زيت الغاز المجهز (لتر)</div>
                <div className="text-xl sm:text-2xl font-black text-cyan-300 font-mono">
                  {totalActualFuel.toLocaleString()}
                </div>
                <div className="text-[10px] text-cyan-400 font-bold mt-1">
                  {(totalActualFuel / 1000000).toFixed(2)} مليون لتر
                </div>
              </div>
            </div>

            {/* COMPARISON METRICS SECTION (Month vs Prev Month) */}
            {previousMonthData.length > 0 && (
              <div className="bg-gradient-to-r from-slate-900/90 via-slate-800/60 to-slate-900/90 border border-slate-700/80 rounded-2xl p-4 mb-6 relative z-10">
                <div className="flex items-center justify-between mb-3 border-b border-slate-700/50 pb-2">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-black text-white">
                      مؤشرات النمو والمقارنة التحليلية مع الشهر السابق:
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 font-mono">
                    M-o-M PERFORMANCE
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold mb-1">المولدات المجهزة</div>
                    <div className="text-sm font-black font-mono flex items-center justify-center gap-1.5">
                      {diffSupplied.isUp ? (
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-rose-400" />
                      )}
                      <span className={diffSupplied.isUp ? 'text-emerald-400' : 'text-rose-400'}>
                        {diffSupplied.diffText}
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold mb-1">القدرة الكهربائية (KV)</div>
                    <div className="text-sm font-black font-mono flex items-center justify-center gap-1.5">
                      {diffCapacity.isUp ? (
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-rose-400" />
                      )}
                      <span className={diffCapacity.isUp ? 'text-emerald-400' : 'text-rose-400'}>
                        {diffCapacity.diffText}
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold mb-1">كميات زيت الغاز المجهزة</div>
                    <div className="text-sm font-black font-mono flex items-center justify-center gap-1.5">
                      {diffFuel.isUp ? (
                        <TrendingUp className="w-4 h-4 text-cyan-400" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-rose-400" />
                      )}
                      <span className={diffFuel.isUp ? 'text-cyan-400' : 'text-rose-400'}>
                        {diffFuel.diffText}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TOP 5 PROVINCES VISUAL BARS */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5 mb-6 relative z-10">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs sm:text-sm font-black text-white">
                    أعلى 5 فروع توزيعية في استهلاك وتجهيز زيت الغاز:
                  </span>
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  الحصص الفعلية باللتر
                </span>
              </div>

              <div className="space-y-3">
                {topBranches.map((tb, idx) => {
                  const fuelVal = Number(tb.totalSuppliedActualLiters) || 0;
                  const pct = Math.round((fuelVal / maxBranchFuel) * 100);
                  const isTop = idx === 0;

                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <span className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${isTop ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
                            {idx + 1}
                          </span>
                          <span className="text-slate-200">{tb.province}</span>
                        </span>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="text-slate-400 text-[11px]">{Number(tb.suppliedCount).toLocaleString()} مولدة</span>
                          <span className="text-amber-300 font-black">{fuelVal.toLocaleString()} لتر</span>
                        </div>
                      </div>
                      <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden p-0.5">
                        <div 
                          className={`h-full rounded-full transition-all duration-500 ${isTop ? 'bg-gradient-to-r from-amber-500 to-amber-300' : 'bg-gradient-to-r from-cyan-600 to-blue-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FULL COMPACT DATA TABLE FOR ACCURACY */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden mb-6 relative z-10 shadow-xl">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex justify-between items-center">
                <span className="text-xs font-black text-slate-200 flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                  جدول بيانات المحافظات التفصيلي المعتمد (الكميات والقدرات):
                </span>
                <span className="text-[10px] text-slate-400 font-bold">
                  إجمالي 15 فرعاً توزيعياً
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center text-[11px] font-bold border-collapse">
                  <thead>
                    <tr className="bg-slate-950/70 text-slate-300 border-b border-slate-800">
                      <th className="py-2 px-1 text-center border-l border-slate-800">ت</th>
                      <th className="py-2 px-2 text-right border-l border-slate-800">الفرع التوزيعي</th>
                      <th className="py-2 px-1 text-center border-l border-slate-800">المسجلة</th>
                      <th className="py-2 px-1 text-center border-l border-slate-800 text-emerald-400">المجهزة</th>
                      <th className="py-2 px-1 text-center border-l border-slate-800 text-amber-400">القدرة (KV)</th>
                      <th className="py-2 px-1 text-center border-l border-slate-800">المخصصة</th>
                      <th className="py-2 px-2 text-center border-l border-slate-800 text-cyan-300">المجهز الفعلي (لتر)</th>
                      <th className="py-2 px-2 text-center">المسجل الفعلي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {data.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-800/40">
                        <td className="py-1.5 px-1 border-l border-slate-800/60 text-slate-400">{i + 1}</td>
                        <td className="py-1.5 px-2 text-right font-sans border-l border-slate-800/60 text-slate-200">{row.province}</td>
                        <td className="py-1.5 px-1 border-l border-slate-800/60">{Number(row.registeredCount).toLocaleString()}</td>
                        <td className="py-1.5 px-1 border-l border-slate-800/60 text-emerald-400 font-black">{Number(row.suppliedCount).toLocaleString()}</td>
                        <td className="py-1.5 px-1 border-l border-slate-800/60 text-amber-400">{Number(row.totalCapacityKV).toLocaleString()}</td>
                        <td className="py-1.5 px-1 border-l border-slate-800/60 text-slate-300">{row.allocatedQuantity}</td>
                        <td className="py-1.5 px-2 border-l border-slate-800/60 text-cyan-300 font-black">{Number(row.totalSuppliedActualLiters).toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-slate-300">{Number(row.registeredGasOilActual).toLocaleString()}</td>
                      </tr>
                    ))}
                    {/* TOTALS FOOTER */}
                    <tr className="bg-slate-950 font-black text-xs border-t-2 border-amber-500/50">
                      <td colSpan={2} className="py-2 px-2 text-center text-amber-400 border-l border-slate-800">
                        المجموع الكلي العام
                      </td>
                      <td className="py-2 px-1 border-l border-slate-800 text-white font-mono">{totalRegistered.toLocaleString()}</td>
                      <td className="py-2 px-1 border-l border-slate-800 text-emerald-400 font-mono">{totalSupplied.toLocaleString()}</td>
                      <td className="py-2 px-1 border-l border-slate-800 text-amber-400 font-mono">{totalCapacityKV.toLocaleString()}</td>
                      <td className="py-2 px-1 border-l border-slate-800 text-slate-400">-</td>
                      <td className="py-2 px-2 border-l border-slate-800 text-cyan-300 font-mono">{totalActualFuel.toLocaleString()}</td>
                      <td className="py-2 px-2 text-slate-200 font-mono">{totalRegisteredGasOil.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* OFFICIAL SIGNATURES AND APPROVAL FOOTER */}
            <div className="relative z-10 pt-4 border-t border-slate-700/60 flex justify-between items-end text-xs">
              <div className="text-right space-y-1">
                <div className="text-slate-400 font-bold">إعداد وتدقيق شعبة المتابعة اللوجستية:</div>
                <div className="font-black text-slate-200">مسؤول شعبة المتابعة اللوجستية</div>
                <div className="text-[11px] text-amber-400 font-bold">حيدر رحمن خليف</div>
              </div>

              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-full border border-dashed border-amber-500/40 mx-auto flex items-center justify-center text-amber-400/60 text-[9px] font-bold">
                  الختم الرسمي
                </div>
                <div className="text-[10px] text-slate-400">شركة توزيع المنتجات النفطية</div>
              </div>

              <div className="text-left space-y-1">
                <div className="text-slate-400 font-bold">مصادقة قسم التنسيق والمتابعة:</div>
                <div className="font-black text-slate-200">مدير قسم التنسيق والمتابعة المركزي</div>
                <div className="text-[11px] text-amber-400 font-bold">عمر چالي منصور</div>
              </div>
            </div>

            {/* Bottom Disclaimer */}
            <div className="text-center text-[10px] text-slate-400 mt-5 pt-3 border-t border-slate-800/80">
              * علماً أن تسجيل وتدقيق المولدات السكنية الأهلية وتحديث بيانات السعات والعدادات مستمر دورياً بالتنسيق مع مجالس المحافظات والفروع التوزيعية.
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

