"use client";

import React, { useState, useRef } from 'react';
import { 
  Building, GitBranch, Users, Download, ZoomIn, ZoomOut, RotateCcw, 
  Search, ShieldCheck, Printer, Check, Monitor, Target, Truck, Car, MapPin, Package, Award
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { globalShowAlert } from '@/components/UIProvider';

interface UnitItem {
  id: string;
  name: string;
}

interface BranchColumn {
  id: string;
  name: string;
  badge?: string;
  colorTheme: {
    headerBg: string;
    headerText: string;
    border: string;
    unitBg: string;
    unitText: string;
    lineColor: string;
  };
  units: UnitItem[];
}

// ─── OFFICIAL STRUCTURE MATCHING THE OFFICIAL DOCUMENT EXACTLY ───────────────
const OFFICIAL_CHART_DATA: {
  title: string;
  verticalUnit: { id: string; name: string; type: string };
  branches: BranchColumn[];
  stats: { branchesCount: number; verticalUnitsCount: number; connectedUnitsCount: number };
} = {
  title: "مخطط هيكلة قسم التنسيق والمتابعة المركزي",
  verticalUnit: {
    id: "indep_quality",
    name: "وحدة الجودة وتقييم الأداء المؤسسي",
    type: "وحدة رأسية مرتبطة بالقسم مباشرة"
  },
  branches: [
    // العمود 1 (اليمين)
    {
      id: "branch_admin",
      name: "شعبة الادارة والحاسبة",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_fingerprint", name: "وحدة البصمة" },
        { id: "u_incoming", name: "وحدة الوارد" },
        { id: "u_outgoing", name: "وحدة الصادر" },
        { id: "u_archive", name: "وحدة الارشفة" },
        { id: "u_telegraph", name: "وحدة الابراق" },
      ]
    },
    // العمود 2
    {
      id: "branch_central",
      name: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_general_hq", name: "وحدة المتابعة العامة في مقر الشركة" },
        { id: "u_tech_baghdad", name: "وحدة المتابعة الفنية لهيأة توزيع بغداد" },
        { id: "u_elec_stations", name: "وحدة متابعة محطات الكهرباء" },
        { id: "u_depots_private_trans", name: "وحدة متابعة المستودعات والشركات الناقلة الاهلية" },
        { id: "u_transport_cabling", name: "وحدة متابعة نشاط النقل والتكبيل" },
      ]
    },
    // العمود 3
    {
      id: "branch_tankers",
      name: "شعبة متابعة الحوضيات",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_tankers_baghdad", name: "وحدة متابعة الحوضيات / بغداد-كركوك - ديالى -واسط" },
        { id: "u_tankers_middle", name: "وحدة متابعة الحوضيات/الفرات الاوسط" },
        { id: "u_tankers_south", name: "وحدة متابعة الحوضيات / الجنوبية" },
        { id: "u_tankers_west", name: "وحدة متابعة الحوضيات / الغربية" },
        { id: "u_archive_mgmt", name: "وحدة إدارة الارشفة" },
      ]
    },
    // العمود 4
    {
      id: "branch_private_trans",
      name: "شعبة النقل الاهلي",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_loading_sites", name: "وحدة متابعة مواقع التحميل والتفريغ" },
        { id: "u_admin", name: "وحدة الادارة" },
        { id: "u_ban_remove_ban", name: "وحدة منع ورفع المنع الخاصة بالسائقين والحوضيات" },
        { id: "u_accreditation", name: "وحدة الاعتمادية" },
      ]
    },
    // العمود 5
    {
      id: "branch_middle_euph",
      name: "شعبة متابعة فروع الفرات الاوسط",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_depots_middle", name: "وحدة متابعة المستودعات" },
        { id: "u_tech_middle", name: "وحدة المتابعة الفنية لهيأة توزيع الفرات الاوسط" },
      ]
    },
    // العمود 6
    {
      id: "branch_western",
      name: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_depots_western", name: "وحدة المستودعات والشركات الناقلة الاهلية" },
        { id: "u_tech_western", name: "وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربيه وفرعي كركوك وديالى" },
      ]
    },
    // العمود 7
    {
      id: "branch_southern",
      name: "شعبة متابعة المنطقة الجنوبية وفرع واسط",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_depots_south", name: "وحدة متابعة المستودعات" },
        { id: "u_tech_south", name: "وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط" },
      ]
    },
    // العمود 8 (اليسار)
    {
      id: "branch_logistics",
      name: "شعبة المتابعة اللوجستية",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_investigation", name: "وحدة متابعة اللجان التحقيقية" },
        { id: "u_audit", name: "وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات" },
        { id: "u_correspondence", name: "وحدة متابعة اجابات المراسلات" },
      ]
    }
  ],
  stats: {
    branchesCount: 8,
    verticalUnitsCount: 1,
    connectedUnitsCount: 28
  }
};

export default function OrgChart({ canEdit = true }: { canEdit?: boolean }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Zoom controls
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.1, 1.5));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.1, 0.6));
  const handleResetZoom = () => setZoomLevel(1);

  // Export PDF
  const exportPDF = async () => {
    const chart = chartRef.current;
    if (!chart) return;
    setIsExporting(true);

    try {
      const prevTransform = chart.style.transform;
      chart.style.transform = 'scale(1)';

      const canvas = await html2canvas(chart, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });

      chart.style.transform = prevTransform;

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [canvas.width, canvas.height]
      });

      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
      pdf.save(`مخطط_هيكلة_قسم_التنسيق_والمتابعة_المركزي_${new Date().toISOString().split('T')[0]}.pdf`);
      globalShowAlert("تم تصدير الهيكلية كملف PDF بنجاح", "success");
    } catch (err) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء تصدير ملف PDF", "error");
    } finally {
      setIsExporting(false);
    }
  };

  // Export Image
  const exportImage = async () => {
    const chart = chartRef.current;
    if (!chart) return;
    setIsExporting(true);

    try {
      const prevTransform = chart.style.transform;
      chart.style.transform = 'scale(1)';

      const canvas = await html2canvas(chart, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });

      chart.style.transform = prevTransform;

      const link = document.createElement('a');
      link.download = `مخطط_هيكلة_قسم_التنسيق_والمتابعة_المركزي.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      globalShowAlert("تم تصدير الهيكلية كصورة عالية الدقة بنجاح", "success");
    } catch (err) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء تصدير الصورة", "error");
    } finally {
      setIsExporting(false);
    }
  };

  // Matching search
  const isMatch = (text: string) => {
    if (!searchTerm.trim()) return false;
    return text.toLowerCase().includes(searchTerm.toLowerCase());
  };

  return (
    <div className="space-y-4" dir="rtl">
      {/* Top Toolbar */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="بحث عن تشكيل، شعبة، أو وحدة..."
            className="w-full h-10 pr-9 pl-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Zoom & Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Zoom Buttons */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={handleZoomIn}
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 transition"
              title="تكبير"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-xs font-black px-2 text-slate-600 dark:text-slate-300">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              onClick={handleZoomOut}
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 transition"
              title="تصغير"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 transition"
              title="إعادة ضبط الحجم"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Export PNG */}
          <button
            onClick={exportImage}
            disabled={isExporting}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-4 h-4 text-teal-500" />
            <span>تصدير صورة</span>
          </button>

          {/* Export PDF */}
          <button
            onClick={exportPDF}
            disabled={isExporting}
            className="px-4 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-lg transition"
          >
            <Download className="w-4 h-4 text-rose-400" />
            <span>تصدير PDF</span>
          </button>
        </div>
      </div>

      {/* Main Canvas Container */}
      <div className="overflow-x-auto custom-scrollbar bg-slate-100/70 dark:bg-[#080d19] rounded-[2.5rem] border border-slate-200 dark:border-slate-800/80 p-6 sm:p-10 shadow-inner">
        <div 
          ref={chartRef}
          style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top center' }}
          className="min-w-[1450px] mx-auto p-8 rounded-3xl bg-white dark:bg-[#0b1222] border border-slate-300 dark:border-slate-800 shadow-2xl transition-transform duration-200 text-slate-900 dark:text-white"
        >
          {/* ── 1. TOP HEADER & VERTICAL UNIT ── */}
          <div className="relative flex justify-center items-center mb-10">
            {/* Top Central Department Box */}
            <div className="relative z-10 px-10 py-5 bg-white dark:bg-[#0f172a] rounded-2xl border-4 border-slate-800 dark:border-slate-400 shadow-2xl text-center max-w-md w-full">
              <h1 className="text-xl sm:text-2xl font-black tracking-wide text-slate-900 dark:text-white">
                {OFFICIAL_CHART_DATA.title}
              </h1>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
                شركة توزيع المنتجات النفطية • قسم التنسيق والمتابعة المركزي
              </p>
            </div>

            {/* Vertical Independent Unit (Upper Right - Matching Paper) */}
            <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center">
              <div className="w-16 h-0.5 bg-slate-700 dark:bg-slate-400" />
              <div className={`px-5 py-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border-2 border-amber-600 dark:border-amber-400 shadow-lg text-center ${isMatch(OFFICIAL_CHART_DATA.verticalUnit.name) ? 'ring-4 ring-amber-400 animate-pulse' : ''}`}>
                <p className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200">
                  {OFFICIAL_CHART_DATA.verticalUnit.name}
                </p>
                <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200/60 dark:bg-amber-800/60 text-amber-950 dark:text-amber-100 rounded-md mt-1 inline-block">
                  {OFFICIAL_CHART_DATA.verticalUnit.type}
                </span>
              </div>
            </div>

            {/* Stem Line Dropping from Department Box */}
            <div className="absolute top-full left-1/2 -translate-x-1/2 w-0.5 h-10 bg-slate-700 dark:bg-slate-400" />
          </div>

          {/* ── 2. MAIN HORIZONTAL TRUNK LINE ── */}
          <div className="relative mb-8">
            {/* The continuous horizontal bar across all 8 columns */}
            <div className="mx-auto w-[92%] h-0.5 bg-slate-700 dark:bg-slate-400" />
          </div>

          {/* ── 3. THE 8 COLUMNS GRID ── */}
          <div className="grid grid-cols-8 gap-3 sm:gap-4 items-start relative">
            {OFFICIAL_CHART_DATA.branches.map((branch, colIdx) => (
              <div key={branch.id} className="relative flex flex-col items-center">
                {/* Vertical Drop Line connecting from Horizontal Trunk */}
                <div className="w-0.5 h-8 bg-slate-700 dark:bg-slate-400 -mt-8 mb-0" />

                {/* Division Header Box */}
                <div 
                  className={`w-full min-h-[90px] p-3 rounded-2xl ${branch.colorTheme.headerBg} ${branch.colorTheme.headerText} border-2 ${branch.colorTheme.border} shadow-lg text-center flex flex-col justify-center items-center relative z-10 transition-transform hover:-translate-y-1 ${
                    isMatch(branch.name) ? 'ring-4 ring-indigo-400 ring-offset-2' : ''
                  }`}
                >
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-white/20 rounded-md mb-1">
                    الشعبة #{colIdx + 1}
                  </span>
                  <h3 className="font-black text-xs sm:text-sm leading-snug">
                    {branch.name}
                  </h3>
                </div>

                {/* Vertical Stem Line Connecting All Units */}
                <div className="w-full flex flex-col items-center mt-0">
                  {branch.units.map((unit, uIdx) => (
                    <div key={unit.id} className="w-full flex flex-col items-center">
                      {/* Vertical connector line between units */}
                      <div className="w-0.5 h-6 bg-slate-500 dark:bg-slate-500" />

                      {/* Unit Card */}
                      <div 
                        className={`w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 ${branch.colorTheme.unitBg} ${branch.colorTheme.unitText} shadow-sm text-center transition-all hover:scale-[1.02] flex items-center justify-center min-h-[55px] ${
                          isMatch(unit.name) ? 'bg-amber-200 dark:bg-amber-900/60 ring-2 ring-amber-500 font-black' : ''
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight">
                          {unit.name}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* ── 4. OFFICIAL STATISTICS TABLE (BOTTOM RIGHT - MATCHING PAPER) ── */}
          <div className="mt-14 pt-6 border-t border-slate-200 dark:border-slate-800 flex justify-between items-end">
            <div className="text-xs font-bold text-slate-400">
              قسم التنسيق والمتابعة المركزي • الهيكل التنظيمي المعتمد رسمياً
            </div>

            {/* Official Stats Box */}
            <div className="w-64 rounded-2xl overflow-hidden border-2 border-slate-800 dark:border-slate-600 bg-white dark:bg-slate-900 shadow-xl">
              <div className="bg-slate-800 dark:bg-slate-700 text-white px-3 py-1.5 text-center text-xs font-black">
                إحصائية التشكيلات
              </div>
              <table className="w-full text-xs font-bold divide-y divide-slate-200 dark:divide-slate-800">
                <tbody>
                  <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-2 text-right text-slate-700 dark:text-slate-300">عدد الشعب:</td>
                    <td className="p-2 text-center font-black text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/40 w-16">
                      {OFFICIAL_CHART_DATA.stats.branchesCount}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-2 text-right text-slate-700 dark:text-slate-300">عدد الوحدات الرأسية:</td>
                    <td className="p-2 text-center font-black text-amber-600 dark:text-amber-400 bg-slate-50 dark:bg-slate-800/40 w-16">
                      {OFFICIAL_CHART_DATA.stats.verticalUnitsCount}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-2 text-right text-slate-700 dark:text-slate-300">عدد الوحدات المرتبطة بالشعب:</td>
                    <td className="p-2 text-center font-black text-indigo-600 dark:text-indigo-400 bg-slate-50 dark:bg-slate-800/40 w-16">
                      {OFFICIAL_CHART_DATA.stats.connectedUnitsCount}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
