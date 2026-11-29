"use client";

import { enrichErrorMessage } from '@/lib/smartErrors';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ShieldAlert, Upload, Printer, FileSpreadsheet, Save, ArrowRight,
  CheckCircle2, Clock, Plus, Trash2, Calendar, ChevronRight, ChevronLeft,
  FileText, Sparkles, Edit3, Check, RefreshCw, Paperclip, Eye, X, Image as ImageIcon
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { doc, onSnapshot, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';
import type * as XLSX from 'xlsx';
import { loadXLSX } from '@/lib/lazyLibs';
import {
  HSE_METRICS_DEFINITIONS,
  PAGE_LABELS,
  createEmptyHseReportData,
  getOctober2026OfficialHseData,
  getMonthArabicName,
  parseAndMergeHseFile,
  type HseMonthlyReportData,
  type HseMetricDef,
} from '@/lib/hseReportParser';
import { getDefaultReportMonth } from '@/lib/branchReports';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { rtlSheetJsWorkbook } from '@/lib/exportRtl';

interface HseMonthlyReportViewerProps {
  onBack: () => void;
  dbUser?: any;
  theme?: string;
  initialMonth?: string;
}

const COLLECTION_NAME = 'western_rep_hse_monthly_performance';

export default function HseMonthlyReportViewer({
  onBack,
  dbUser,
  theme = 'dark',
  initialMonth,
}: HseMonthlyReportViewerProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (initialMonth && /^\d{4}-\d{2}$/.test(initialMonth)) return initialMonth;
    return getDefaultReportMonth();
  });

  const [reportData, setReportData] = useState<HseMonthlyReportData>(() => {
    const m = initialMonth && /^\d{4}-\d{2}$/.test(initialMonth) ? initialMonth : getDefaultReportMonth();
    if (m === '2026-10') return getOctober2026OfficialHseData();
    return createEmptyHseReportData(m);
  });

  const [activePageTab, setActivePageTab] = useState<'all' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 'attachments'>('all');
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [targetUploadPage, setTargetUploadPage] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pageSpecificInputRef = useRef<HTMLInputElement>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    if (type === 'error') text = enrichErrorMessage(text);
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // تحميل ومزامنة بيانات الشهر المختار من التخزين المحلي و Firestore
  useEffect(() => {
    const docId = `hse_${selectedMonth}`;
    const localKey = `opdc_hse_unified_${selectedMonth}`;

    // 1. فحص التخزين المحلي أولاً
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(localKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.metrics) {
            setReportData(parsed);
          }
        } else if (selectedMonth === '2026-10') {
          const octData = getOctober2026OfficialHseData();
          setReportData(octData);
          localStorage.setItem(localKey, JSON.stringify(octData));
        } else {
          setReportData(createEmptyHseReportData(selectedMonth));
        }
      } catch {
        setReportData(selectedMonth === '2026-10' ? getOctober2026OfficialHseData() : createEmptyHseReportData(selectedMonth));
      }
    }

    // 2. الاشتراك اللحظي بمستند الشهر في Firestore
    const docRef = doc(db, COLLECTION_NAME, docId);
    const unsub = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const cloudData = snap.data() as any;
          if (cloudData && cloudData.metrics) {
            setReportData(cloudData as HseMonthlyReportData);
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(localKey, JSON.stringify(cloudData));
              } catch {}
            }
          }
        } else if (selectedMonth === '2026-10') {
          // حفظ البيانات الرسمية لشهر 2026-10 في السحابة تلقائياً عند فتحها لأول مرة
          const octData = getOctober2026OfficialHseData();
          setReportData(octData);
          setDoc(
            docRef,
            {
              ...octData,
              id: docId,
              branch: 'الأنبار',
              month: '2026-10',
              periodMonth: '2026-10',
              reportMonth: '2026-10',
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          ).catch(() => {});
        }
      },
      () => {}
    );

    return () => unsub();
  }, [selectedMonth]);

  // حفظ البيانات في Firestore + localStorage وتحديث عداد المواقف
  const persistReportData = async (nextData: HseMonthlyReportData, customToast?: string) => {
    setIsSaving(true);
    const docId = `hse_${selectedMonth}`;
    const localKey = `opdc_hse_unified_${selectedMonth}`;
    const rawCacheKey = `opdc_shared_raw_${COLLECTION_NAME}`;

    const payload = {
      ...nextData,
      id: docId,
      branch: 'الأنبار',
      month: selectedMonth,
      periodMonth: selectedMonth,
      reportMonth: selectedMonth,
      empCount: nextData.metrics?.emp_count?.total || '70',
      monthWorkHours: nextData.metrics?.month_work_hours?.total || '8,402',
      accumWorkHours: nextData.metrics?.accum_work_hours?.total || '94,116',
      completedTablesCount: `${(nextData.completedPages || []).filter((p) => p <= 8).length} / 8`,
      updatedAt: new Date().toISOString(),
      updatedBy: dbUser?.arabicName || dbUser?.name || 'موظف الشعبة',
    };

    setReportData(payload);

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(localKey, JSON.stringify(payload));
        // تحديث كاش المجموعات ليعرف دليل المواقف أن الشهر مكتمل
        const existingRaw = localStorage.getItem(rawCacheKey);
        const rawList = existingRaw ? JSON.parse(existingRaw) : [];
        const filtered = Array.isArray(rawList) ? rawList.filter((r: any) => r.id !== docId) : [];
        filtered.push(payload);
        localStorage.setItem(rawCacheKey, JSON.stringify(filtered));
      } catch {}
    }

    try {
      await setDoc(
        doc(db, COLLECTION_NAME, docId),
        {
          ...payload,
          entryTimestamp: serverTimestamp(),
        },
        { merge: true }
      );
      void emitDivisionReportBroadcast({
        divisionKey: 'western',
        reportKey: 'hse_monthly_performance_report',
        reportTitle: 'الصحة والسلامة والبيئة (HSE)',
        tab: 'positions',
        targetUrl: '/departments/western?tab=positions&report=hse_monthly_performance_report',
        extraPermKeys: ['western_hse', 'hse_monthly_performance_report', 'western_positions', 'western_follow_up'],
        actorName: String(dbUser?.name || dbUser?.displayName || 'موظف الشعبة'),
        actorUid: String(dbUser?.uid || ''),
      });
      showToast(customToast || 'تم حفظ بيانات موقف الصحة والسلامة والبيئة (HSE) بنجاح');
    } catch (e) {
      console.error(e);
      showToast(customToast || 'تم الحفظ محلياً بنجاح', 'success');
    } finally {
      setIsSaving(false);
    }
  };

  // معالجة إرفاق ملف أو عدة ملفات (ملف بعد ملف لإكمال الموقف)
  const handleFilesSelected = async (files: FileList | null, explicitPage?: number | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    try {
      let workingData: HseMonthlyReportData = JSON.parse(JSON.stringify(reportData));
      const allDetectedPages = new Set<number>();
      const fileNames: string[] = [];

      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        fileNames.push(f.name);
        const res = await parseAndMergeHseFile(f, workingData);
        if (explicitPage && !res.detectedPages.includes(explicitPage)) {
          res.detectedPages.push(explicitPage);
          if (!res.mergedData.completedPages.includes(explicitPage)) {
            res.mergedData.completedPages.push(explicitPage);
            res.mergedData.completedPages.sort((a, b) => a - b);
          }
        }
        workingData = res.mergedData;
        res.detectedPages.forEach((p) => allDetectedPages.add(p));
      }

      const pagesList = Array.from(allDetectedPages).sort((a, b) => a - b);
      const completed8Count = (workingData.completedPages || []).filter((p) => p <= 8).length;
      const msg =
        files.length === 1
          ? `تم إرفاق "${fileNames[0]}" وإكمال صفحة (${pagesList.map((p) => (p === 9 ? 'المذكرة' : p)).join('، ')}) — المكتمل الآن: ${completed8Count} من 8 جداول`
          : `تم إرفاق ${files.length} ملفات ودمجها في الموقف الموحد — المكتمل الآن: ${completed8Count} من 8 جداول`;

      await persistReportData(workingData, msg);
    } catch (err: any) {
      console.error(err);
      globalShowAlert(err?.message || 'حدث خطأ أثناء قراءة الملف المرفق.');
    } finally {
      setIsUploading(false);
      setTargetUploadPage(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (pageSpecificInputRef.current) pageSpecificInputRef.current.value = '';
    }
  };

  // استيراد النموذج الرسمي الكامل لشهر تشرين الأول 2026 من الملفات المعتمدة
  const handleLoadOctoberOfficialData = () => {
    globalShowConfirm(
      'هل ترغب في تحميل النموذج الرسمي المكتمل لشهر تشرين الأول 2026 (المطابق لملفات الجداول الثمانية والمذكرة الوزارية المرفقة)؟',
      async () => {
        const octData = getOctober2026OfficialHseData();
        await persistReportData(
          octData,
          'تم تحميل بيانات موقف تشرين الأول 2026 بنجاح (8 جداول + المذكرة مكتملة 100%)'
        );
      }
    );
  };

  // حذف مرفق محدد
  const handleDeleteAttachment = (fileName: string) => {
    globalShowConfirm(
      `هل أنت متأكد من رغبتك في حذف المرفق "${fileName}"؟`,
      async () => {
        const target = reportData.attachedFiles.find((f) => f.fileName === fileName);
        const nextAttached = reportData.attachedFiles.filter((f) => f.fileName !== fileName);
        let nextCompleted = [...(reportData.completedPages || [])];

        if (target && target.detectedPages) {
          target.detectedPages.forEach((p) => {
            const hasOther = nextAttached.some((af) => af.detectedPages?.includes(p));
            if (!hasOther) {
              nextCompleted = nextCompleted.filter((cp) => cp !== p);
            }
          });
        }

        const nextData = {
          ...reportData,
          attachedFiles: nextAttached,
          completedPages: nextCompleted,
        };
        await persistReportData(nextData, `تم حذف المرفق "${fileName}" بنجاح`);
      }
    );
  };

  const handleResetMonth = () => {
    globalShowConfirm(
      `هل أنت متأكد من تصفير بيانات شهر (${selectedMonth}) للبدء بإرفاق الجداول من جديد؟`,
      async () => {
        const empty = createEmptyHseReportData(selectedMonth);
        const docId = `hse_${selectedMonth}`;
        const localKey = `opdc_hse_unified_${selectedMonth}`;
        if (typeof window !== 'undefined') {
          localStorage.removeItem(localKey);
        }
        try {
          await deleteDoc(doc(db, COLLECTION_NAME, docId));
        } catch {}
        setReportData(empty);
        showToast('تم تصفير بيانات الشهر، يمكنك الآن إرفاق ملف تلو الآخر لإكمال الموقف');
      }
    );
  };

  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const updateMetricCell = (metricKey: string, col: 'company' | 'contractor' | 'total', val: string) => {
    setReportData((prev) => ({
      ...prev,
      metrics: {
        ...prev.metrics,
        [metricKey]: {
          ...(prev.metrics[metricKey] || { company: '', contractor: '', total: '' }),
          [col]: val,
        },
      },
    }));
  };

  // تصدير الموقف الكامل إلى ملف Excel متعدد الأوراق
  const handleExportExcel = async () => {
    const XLSX = await loadXLSX();
    const wb = XLSX.utils.book_new();

    // ورقة 1: الجداول الإحصائية (صفحات 1، 2، 3، 5)
    const statsRows: any[][] = [
      ['تقرير تقييم الأداء الشهري للصحة والسلامة والبيئة - Monthly HSE Performance Report (Sf – 4.5.1-01)'],
      [`اسم الشركة: ${reportData.companyName}`, '', `الشهر: ${reportData.monthLabelAr}`, `العام: ${reportData.yearLabel}`],
      [],
      ['الصفحة', 'البيان (العربي)', 'الكلي (Total)', 'المقاول (Contractor)', 'الشركة (Company)', 'Description (English)'],
    ];

    HSE_METRICS_DEFINITIONS.forEach((def) => {
      if (def.sectionTitleAr) {
        statsRows.push([`صفحة ${def.page}`, def.sectionTitleAr, 'الكلي', 'المقاول', 'الشركة', def.sectionTitleEn || '']);
      }
      const m = reportData.metrics[def.key] || { total: '', contractor: '', company: '' };
      statsRows.push([`صفحة ${def.page}`, def.labelAr, m.total, m.contractor, m.company, def.labelEn]);
    });

    const wsStats = XLSX.utils.aoa_to_sheet(statsRows);
    XLSX.utils.book_append_sheet(wb, wsStats, 'الجداول الإحصائية 1-5');

    // ورقة 2: حرائق الشركات النفطية (صفحة 6)
    const firesSheetRows: any[][] = [
      ['(( حرائق الشركات النفطية - Page 6 of 8 ))'],
      ['ت', 'شركة', 'تاريخ الحريق', 'موقع الحريق', 'سبب الحريق', 'وصف الحريق', 'مواد الإطفاء المستخدمة', 'الأضرار التي حصلت', 'نسبة توفر أجهزة السلامة', 'الإصابات البشرية', 'التوصيات'],
      ...(reportData.firesRows || []).map((r, idx) => [
        r.seq || idx + 1,
        r.company,
        r.fireDate,
        r.fireLocation,
        r.fireCause,
        r.fireDesc,
        r.extinguishingMaterials,
        r.damages,
        r.safetyEquipRatio,
        r.humanCasualties,
        r.recommendations,
      ]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(firesSheetRows), 'جدول 6 الحرائق');

    // ورقة 3: الحوادث وإصابات العمل (صفحة 7)
    const injuriesSheetRows: any[][] = [
      ['(( الحوادث وإصابات العمل - Page 7 of 8 ))'],
      ['ت', 'شركة', 'تاريخ الحادث', 'سبب الحادث ووصفه', 'موقع الحادث', 'الأضرار', 'اسم المصاب', 'نوع الإصابة', 'نوع الإصابة بالنسبة للجسم', 'أيام العطل', 'التوصيات لمنع تكرار الحادث'],
      ...(reportData.workInjuriesRows || []).map((r, idx) => [
        r.seq || idx + 1,
        r.company,
        r.accidentDate,
        r.causeAndDesc,
        r.accidentLocation,
        r.damages,
        r.injuredName,
        r.injuryType,
        r.injuryBodyPart,
        r.lostDays,
        r.recommendations,
      ]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(injuriesSheetRows), 'جدول 7 إصابات العمل');

    // ورقة 4: حوادث خطوط الأنابيب (صفحة 8)
    const pipeSheetRows: any[][] = [
      ['(( حوادث خطوط الأنابيب النفطية - Page 8 of 8 ))'],
      ['ت', 'اسم الأنبوب', 'نوع المنتوج', 'تاريخ الحادث', 'موقع الحادث', 'نوع الحادث (تخريب/سرقة/تأكل)', 'الكمية المتسربة أو المسروقة (برميل)', 'مساحة التلوث (م2)', 'تاريخ التصليح وإعادة الضخ', 'الإجراءات المتخذة'],
      ...(reportData.pipelineIncidentsRows || []).map((r, idx) => [
        r.seq || idx + 1,
        r.pipelineName,
        r.productType,
        r.incidentDate,
        r.incidentLocation,
        r.incidentType,
        r.spilledQtyBarrels,
        r.pollutionAreaM2,
        r.repairDate,
        r.proceduresTaken,
      ]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pipeSheetRows), 'جدول 8 الأنابيب');

    rtlSheetJsWorkbook(wb);

    const outBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([outBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير_الأداء_الشهري_HSE_${selectedMonth}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // طباعة التقرير الرسمي بصفحاته الـ 8 والمذكرة
  const handlePrintOfficialReport = () => {
    window.print();
  };

  const completed8Count = useMemo(
    () => (reportData.completedPages || []).filter((p) => p >= 1 && p <= 8).length,
    [reportData.completedPages]
  );

  const triggerPageUpload = (pageNum: number) => {
    setTargetUploadPage(pageNum);
    pageSpecificInputRef.current?.click();
  };

  // مكون الترويسة الرسمية لوزارة النفط لكل صفحة (Page X of 8 | Sf – 4.5.1-01)
  const renderOfficialPageHeader = (pageNumber: number) => {
    const isDone = (reportData.completedPages || []).includes(pageNumber);
    return (
      <div className="space-y-2 mb-3">
        <div className="no-print flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-700/60 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full font-black text-[11px] border flex items-center gap-1.5 ${
                isDone
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isDone ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
              <span>{isDone ? 'هذا الجدول مكتمل ✓' : 'هذا الجدول شاغر / بانتظار الإرفاق'}</span>
            </span>
            <span className="font-bold text-slate-500 dark:text-slate-400">
              {PAGE_LABELS[pageNumber] || `صفحة ${pageNumber} من 8`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => triggerPageUpload(pageNumber)}
            className="px-3 py-1 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-300 font-black text-[11px] border border-emerald-500/30 flex items-center gap-1.5 cursor-pointer transition-all"
            title={`إرفاق ملف هذا الجدول (${pageNumber}) تحديداً (Word أو صورة)`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>إرفاق ملف هذا الجدول تحديداً</span>
          </button>
        </div>
        <div className="border-2 border-slate-800 dark:border-slate-500 bg-slate-50 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100">
          <div className="grid grid-cols-12 items-center">
            <div className="col-span-3 border-l-2 border-slate-800 dark:border-slate-500 p-2 flex flex-col items-center justify-center text-center">
              <div className="text-xs font-black text-sky-800 dark:text-sky-400">وزارة النفط</div>
              <div className="text-[10px] font-bold tracking-wider text-slate-600 dark:text-slate-400">MINISTRY OF OIL</div>
            </div>
            <div className="col-span-9 flex flex-col">
              <div className="border-b-2 border-slate-800 dark:border-slate-500 py-1.5 px-3 text-center font-black text-sm sm:text-base" dir="ltr">
                Performance measurement &amp; monitoring
              </div>
              <div className="grid grid-cols-2 text-center font-black text-xs sm:text-sm" dir="ltr">
                <div className="py-1.5 px-2 border-r-2 border-slate-800 dark:border-slate-500">
                  Sf – 4.5.1-01
                </div>
                <div className="py-1.5 px-2">
                  Page {pageNumber} of 8
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // مكون التذييل الرسمي لكل صفحة
  const renderOfficialPageFooter = () => (
    <div className="border-2 border-slate-800 dark:border-slate-500 bg-slate-50 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 mt-3 grid grid-cols-3 text-center text-[11px] font-black">
      <div className="p-1.5 border-l-2 border-slate-800 dark:border-slate-500">
        <div>ISSUE DATE : OCT , 2015</div>
        <div>تاريخ الإصدار / تشرين الأول / 2015</div>
      </div>
      <div className="p-1.5 border-l-2 border-slate-800 dark:border-slate-500">
        <div>Revision (1)</div>
        <div>مراجعة رقم (1)</div>
      </div>
      <div className="p-1.5">
        <div>ISSUE (A)</div>
        <div>إصدار رقم (1)</div>
      </div>
    </div>
  );

  // مكون عرض جدول المؤشرات للصفحات (1، 2، 3، 5)
  const renderMetricsTableForPage = (pageNum: 1 | 2 | 3 | 5) => {
    const pageMetrics = HSE_METRICS_DEFINITIONS.filter((m) => m.page === pageNum);

    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border-2 border-slate-800 dark:border-slate-500 text-xs sm:text-sm">
          {pageNum === 1 && (
            <thead>
              <tr className="bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black">
                <th className="border border-slate-800 dark:border-slate-500 p-2 text-right w-[36%]">البيان</th>
                <th className="border border-slate-800 dark:border-slate-500 p-2 text-center w-[12%]">Total</th>
                <th className="border border-slate-800 dark:border-slate-500 p-2 text-center w-[10%]">Contractor</th>
                <th className="border border-slate-800 dark:border-slate-500 p-2 text-center w-[10%]">Company</th>
                <th className="border border-slate-800 dark:border-slate-500 p-2 text-left w-[32%]" dir="ltr">Description</th>
              </tr>
            </thead>
          )}
          <tbody>
            {pageMetrics.map((def) => {
              const val = reportData.metrics[def.key] || { company: '', contractor: '', total: '' };
              return (
                <React.Fragment key={def.key}>
                  {def.sectionTitleAr && (
                    <tr className="bg-slate-200/90 dark:bg-slate-800/95 font-black text-slate-900 dark:text-amber-300">
                      <td className="border border-slate-800 dark:border-slate-500 p-2 text-right">
                        {def.sectionTitleAr}
                      </td>
                      <td className="border border-slate-800 dark:border-slate-500 p-1.5 text-center">
                        <div>Total</div>
                        <div className="text-[11px]">الكلي</div>
                      </td>
                      <td className="border border-slate-800 dark:border-slate-500 p-1.5 text-center">
                        <div>Contractor</div>
                        <div className="text-[11px]">المقاول</div>
                      </td>
                      <td className="border border-slate-800 dark:border-slate-500 p-1.5 text-center">
                        <div>Company</div>
                        <div className="text-[11px]">الشركة</div>
                      </td>
                      <td className="border border-slate-800 dark:border-slate-500 p-2 text-left" dir="ltr">
                        {def.sectionTitleEn}
                      </td>
                    </tr>
                  )}
                  <tr className="hover:bg-cyan-500/5 transition-colors">
                    <td className="border border-slate-800 dark:border-slate-600 p-2 font-bold text-slate-900 dark:text-slate-100 text-right">
                      {def.labelAr}
                    </td>
                    <td className="border border-slate-800 dark:border-slate-600 p-1.5 text-center font-black text-emerald-700 dark:text-emerald-300">
                      {isEditing ? (
                        <input
                          type="text"
                          value={val.total}
                          onChange={(e) => updateMetricCell(def.key, 'total', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-cyan-500/50 rounded px-1.5 py-1 text-center text-xs font-black text-slate-900 dark:text-white"
                        />
                      ) : (
                        <span>{val.total}</span>
                      )}
                    </td>
                    <td className="border border-slate-800 dark:border-slate-600 p-1.5 text-center font-bold text-slate-700 dark:text-slate-300">
                      {isEditing ? (
                        <input
                          type="text"
                          value={val.contractor}
                          onChange={(e) => updateMetricCell(def.key, 'contractor', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 rounded px-1.5 py-1 text-center text-xs text-slate-900 dark:text-white"
                        />
                      ) : (
                        <span>{val.contractor}</span>
                      )}
                    </td>
                    <td className="border border-slate-800 dark:border-slate-600 p-1.5 text-center font-bold text-slate-700 dark:text-slate-300">
                      {isEditing ? (
                        <input
                          type="text"
                          value={val.company}
                          onChange={(e) => updateMetricCell(def.key, 'company', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 rounded px-1.5 py-1 text-center text-xs text-slate-900 dark:text-white"
                        />
                      ) : (
                        <span>{val.company}</span>
                      )}
                    </td>
                    <td className="border border-slate-800 dark:border-slate-600 p-2 font-semibold text-slate-700 dark:text-slate-300 text-left text-xs" dir="ltr">
                      {def.labelEn}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* إشعار الحفظ أو الإرفاق */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 left-6 z-50 px-5 py-3.5 rounded-2xl font-black text-xs sm:text-sm shadow-2xl border flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-4 ${
            toastMsg.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-200'
              : 'bg-rose-950/95 border-rose-500/60 text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* 1. الشريط العلوي الموحد للموقف */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-3xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shadow-sm">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                تقرير تقييم الأداء الشهري للصحة والسلامة والبيئة (HSE)
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                موقف موحد شامل (8 صفحات + المذكرة)
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
              شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى • ضمن مواقف الإدارة والأمن (Sf – 4.5.1-01)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* اختيار الشهر */}
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700">
            <Calendar className="w-4 h-4 text-cyan-500 mr-1" />
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
              title="الشهر السابق"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-black text-slate-800 dark:text-white outline-none"
            />
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
              title="الشهر التالي"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black flex items-center gap-2 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى المواقف</span>
          </button>
        </div>
      </div>

      {/* 2. لوحة الإرفاق التراكمي الذكي (إرفاق ملف بعد ملف لإكمال الموقف) */}
      <div className="no-print p-5 rounded-3xl bg-gradient-to-br from-emerald-950/40 via-slate-900/90 to-teal-950/40 border border-emerald-500/40 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h4 className="text-sm sm:text-base font-black text-white">
                نظام الإرفاق التراكمي للملفات (إرفاق ملف بعد ملف لإكمال الموقف الموحد)
              </h4>
            </div>
            <p className="text-xs text-slate-300 font-bold leading-relaxed">
              يمكنك إرفاق ملفات الـ Word أو الصور واحداً تلو الآخر (<span className="text-emerald-300">جدول رقم 1</span> ثم <span className="text-emerald-300">جدول رقم 2</span> ... حتى <span className="text-emerald-300">جدول رقم 8</span> و<span className="text-emerald-300">المذكرة</span>) أو تحديدها معاً؛ كل ملف ترفقه يكمل الملفات السابقة تلقائياً دون مسحها.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.pdf"
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            <input
              ref={pageSpecificInputRef}
              type="file"
              accept=".docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.pdf"
              onChange={(e) => handleFilesSelected(e.target.files, targetUploadPage)}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all hover:scale-[1.02] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{isUploading ? 'جارٍ قراءة وإكمال الموقف...' : 'إرفاق ملف (أو عدة ملفات) لإكمال الموقف'}</span>
            </button>

            <button
              type="button"
              onClick={handleLoadOctoberOfficialData}
              className="px-3.5 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
              title="تحميل البيانات المعتمدة لشهر تشرين الأول 2026 المطابقة للجداول الثمانية المرفقة"
            >
              <Sparkles className="w-4 h-4 text-yellow-300" />
              <span>نموذج 10-2026 المعتمد</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isEditing) {
                  persistReportData(reportData, 'تم حفظ التعديلات اليدوية بنجاح');
                  setIsEditing(false);
                } else {
                  setIsEditing(true);
                }
              }}
              className={`px-3.5 py-2.5 rounded-2xl font-black text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                isEditing
                  ? 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-400 shadow-lg'
                  : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-cyan-500/40'
              }`}
            >
              {isEditing ? <Save className="w-4 h-4" /> : <Edit3 className="w-4 h-4" />}
              <span>{isEditing ? 'حفظ التعديلات' : 'تعديل الحقول يدوياً'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel</span>
            </button>

            <button
              type="button"
              onClick={handlePrintOfficialReport}
              className="px-3.5 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة التقرير (1-8)</span>
            </button>

            <button
              type="button"
              onClick={handleResetMonth}
              className="px-3 py-2.5 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-black text-xs flex items-center gap-1 transition-all cursor-pointer"
              title="تصفير بيانات الشهر لإعادة إرفاق الجداول من الصفر"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تصفير الشهر</span>
            </button>
          </div>
        </div>

        {/* مؤشر اكتمال الجداول الثمانية + المذكرة */}
        <div className="pt-2 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between text-xs font-black">
            <span className="text-slate-300">
              حالة اكتمال صفحات الموقف الرسمي لشهر ({reportData.monthLabelAr} {reportData.yearLabel}):
            </span>
            <span className="text-emerald-400 font-mono">
              مكتمل: {completed8Count} من 8 صفحات ({Math.round((completed8Count / 8) * 100)}%)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-11 gap-2">
            <button
              type="button"
              onClick={() => setActivePageTab('all')}
              className={`p-2 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activePageTab === 'all'
                  ? 'bg-cyan-600 text-white border-cyan-400 shadow-md'
                  : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:border-cyan-500/50'
              }`}
            >
              <span>الملف الكامل (1-8)</span>
            </button>

            {[
              { p: 1 as const, label: 'جدول 1 (الإحصائية)' },
              { p: 2 as const, label: 'جدول 2 (المخاطر)' },
              { p: 3 as const, label: 'جدول 3 (النقل)' },
              { p: 4 as const, label: 'جدول 4 (السلامة)' },
              { p: 5 as const, label: 'جدول 5 (البيئة)' },
              { p: 6 as const, label: 'جدول 6 (الحرائق)' },
              { p: 7 as const, label: 'جدول 7 (الإصابات)' },
              { p: 8 as const, label: 'جدول 8 (الأنابيب)' },
              { p: 9 as const, label: 'المذكرة الرسمية' },
            ].map((item) => {
              const isDone = (reportData.completedPages || []).includes(item.p);
              const isSelected = activePageTab === item.p;
              return (
                <button
                  key={item.p}
                  type="button"
                  onClick={() => setActivePageTab(item.p)}
                  className={`p-2 rounded-xl border text-[11px] font-black flex items-center justify-between gap-1 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-300 shadow-md scale-[1.02]'
                      : isDone
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                        : 'bg-slate-800/70 text-slate-400 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {isDone ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setActivePageTab('attachments')}
              className={`p-2 rounded-xl border text-[11px] font-black flex items-center justify-between gap-1 transition-all cursor-pointer ${
                activePageTab === 'attachments'
                  ? 'bg-purple-600 text-white border-purple-300 shadow-md scale-[1.02]'
                  : 'bg-slate-800/70 text-purple-300 border-purple-500/30 hover:border-purple-400'
              }`}
            >
              <span className="truncate">المرفقات ({reportData.attachedFiles?.length || 0})</span>
              <Paperclip className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            </button>
          </div>

          {/* شريط الملفات المرفقة */}
          {reportData.attachedFiles && reportData.attachedFiles.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-2">
              <span className="text-[11px] font-black text-slate-400 flex items-center gap-1">
                <Paperclip className="w-3.5 h-3.5 text-emerald-400" />
                الملفات المرفقة في هذا الموقف ({reportData.attachedFiles.length}):
              </span>
              {reportData.attachedFiles.map((f, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5"
                  title={f.pageLabel}
                >
                  <FileText className="w-3 h-3 text-emerald-400" />
                  <span>{f.fileName}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. عرض الصفحات الرسمية (المذكرة + الصفحات 1 إلى 8 المطابقة للصور وملفات الـ Word) */}
      <div className="space-y-8 print:space-y-6">
        {/* ================= المذكرة الرسمية (قسم البيئة المركزي) ================= */}
        {(activePageTab === 'all' || activePageTab === 9) && (
          <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-4">
            <div className="text-center space-y-1 border-b pb-4 border-slate-200 dark:border-slate-800">
              <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                إلى / {reportData.memoTo || 'قسم البيئة المركزي'}
              </div>
              <div className="text-sm sm:text-base font-black text-emerald-700 dark:text-emerald-400">
                م / {reportData.memoSubject || 'تقرير الأداء الشهري للصحة والسلامة والبيئة HSE'}
              </div>
            </div>

            <div className="py-3 text-sm sm:text-base font-bold text-slate-800 dark:text-slate-200 leading-relaxed text-center">
              {isEditing ? (
                <textarea
                  value={reportData.memoBody}
                  onChange={(e) => setReportData((prev) => ({ ...prev, memoBody: e.target.value }))}
                  rows={2}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-cyan-500/50 rounded-xl p-3 text-center font-bold"
                />
              ) : (
                <p>{reportData.memoBody}</p>
              )}
              <p className="mt-2 font-black">... مــع وافر الاحترام</p>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-black text-slate-800 dark:text-slate-200">
              <div>
                <div>المرافقات:</div>
                <div className="text-emerald-600 dark:text-emerald-400">جدول عدد / 8</div>
              </div>
              <div className="text-center">
                <div>{reportData.memoManagerName || 'علي صباح حسن'}</div>
                <div>مدير قسم التنسيق والمتابعة المركزي</div>
              </div>
            </div>

            <div className="pt-3 border-t border-dashed border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 space-y-1">
              <div>صورة عنه إلى:</div>
              <div>- قسم التنسيق والمتابعة المركزي / شعبة متابعة المنطقة الغربية / للمتابعة.</div>
              <div>- قسم التنسيق والمتابعة المركزي / شعبة الإدارة والحاسبة / للحفظ.</div>
              <div className="flex items-center justify-between pt-1 text-slate-600 dark:text-slate-300">
                <span>إعداد: {reportData.memoPreparedBy || 'حيدر هادي'}</span>
                <span>مسؤول الشعبة: {reportData.memoDivisionHeadName || 'علي جبار'}</span>
              </div>
            </div>
          </div>
        )}

        {/* ================= PAGE 1 OF 8 (جدول رقم 1) ================= */}
        {(activePageTab === 'all' || activePageTab === 1) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl">
            {renderOfficialPageHeader(1)}

            {/* عنوان التقرير وبيانات الشركة والشهر */}
            <div className="border-2 border-slate-800 dark:border-slate-500 mb-3">
              <div className="bg-slate-200 dark:bg-slate-800 p-2 text-center font-black text-sm sm:text-base text-slate-900 dark:text-white border-b-2 border-slate-800 dark:border-slate-500">
                <div>تقرير تقييم الأداء الشهري للصحة والسلامة والبيئة</div>
                <div dir="ltr" className="text-xs sm:text-sm">Monthly HSE Performance Report</div>
              </div>
              <div className="divide-y divide-slate-800 dark:divide-slate-600 text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100">
                <div className="p-2 flex items-center justify-between gap-2">
                  <span>اسم الشركة : {reportData.companyName}</span>
                  <span dir="ltr">Company Name :</span>
                </div>
                <div className="p-2 flex items-center justify-between gap-2">
                  <span>الشهر : {reportData.monthLabelAr}</span>
                  <span dir="ltr">Month :</span>
                </div>
                <div className="p-2 flex items-center justify-between gap-2">
                  <span>العام : {reportData.yearLabel}</span>
                  <span dir="ltr">Year :</span>
                </div>
              </div>
            </div>

            {renderMetricsTableForPage(1)}
            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= PAGE 2 OF 8 (جدول رقم 2) ================= */}
        {(activePageTab === 'all' || activePageTab === 2) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl">
            {renderOfficialPageHeader(2)}
            {renderMetricsTableForPage(2)}
            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= PAGE 3 OF 8 (جدول رقم 3) ================= */}
        {(activePageTab === 'all' || activePageTab === 3) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl">
            {renderOfficialPageHeader(3)}
            {renderMetricsTableForPage(3)}

            {/* البند 6 في أسفل الصفحة 3 */}
            <div className="border-2 border-t-0 border-slate-800 dark:border-slate-500 p-2 bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between text-xs font-black text-slate-900 dark:text-white">
              <span>6ـ أهم الأحداث الخاصة بالسلامة والصحة والبيئة خلال الشهر</span>
              <span dir="ltr">6 – significant H &amp; S Events during this month</span>
            </div>
            <div className="border-2 border-slate-800 dark:border-slate-500 mt-3 p-2.5 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 space-y-1">
              <div dir="ltr">
                Please write outline the following data in the section :- upsides and downsides , significant event , problems, successes , investigations , awards , certification , KPI status.
              </div>
              <div>
                الرجاء القيام بإضافة البيانات التالية من هذا البند : - الإيجابيات والسلبيات والأحداث الهامة والمشاكل والإنجازات والتحقيقات والتكريم والمنح والشهادات وحالة معايير قياس الأداء
              </div>
            </div>
            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= PAGE 4 OF 8 (جدول رقم 4) ================= */}
        {(activePageTab === 'all' || activePageTab === 4) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-4">
            {renderOfficialPageHeader(4)}

            <div className="border-2 border-slate-800 dark:border-slate-500 divide-y-2 divide-slate-800 dark:divide-slate-500">
              <div className="p-3 min-h-[110px]">
                <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white mb-2" dir="ltr">
                  A ) Safety (السلامة) :
                </div>
                {isEditing ? (
                  <textarea
                    value={reportData.safetyNotes}
                    onChange={(e) => setReportData((prev) => ({ ...prev, safetyNotes: e.target.value }))}
                    placeholder="اكتب ملاحظات السلامة (أو اتركه فارغاً حسب الجدول الرسمي)..."
                    rows={3}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-400 dark:border-slate-600 rounded-xl p-2 text-xs font-bold"
                  />
                ) : (
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {reportData.safetyNotes || ' '}
                  </div>
                )}
              </div>

              <div className="p-3 min-h-[110px]">
                <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white mb-2" dir="ltr">
                  B ) Occupational Health (الصحة المهنية) :
                </div>
                {isEditing ? (
                  <textarea
                    value={reportData.occupationalHealthNotes}
                    onChange={(e) => setReportData((prev) => ({ ...prev, occupationalHealthNotes: e.target.value }))}
                    placeholder="اكتب ملاحظات الصحة المهنية..."
                    rows={3}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-400 dark:border-slate-600 rounded-xl p-2 text-xs font-bold"
                  />
                ) : (
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {reportData.occupationalHealthNotes || ' '}
                  </div>
                )}
              </div>
            </div>

            <div className="border-2 border-slate-800 dark:border-slate-500 p-2.5 flex items-center justify-between text-xs font-black text-slate-900 dark:text-white" dir="ltr">
              <span>OH &amp; S Department head</span>
              <span>/</span>
              <span>Area Department Manage</span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs font-black text-slate-800 dark:text-slate-200 px-2" dir="ltr">
              <div className="space-y-2">
                <div>Name : {reportData.ohsDeptHeadName || '........................................'}</div>
                <div>Sign : ........................................</div>
              </div>
              <div className="space-y-2">
                <div>Name : {reportData.areaDeptManagerNamePage4 || '........................................'}</div>
                <div>Sign : ........................................</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 space-y-1" dir="ltr">
              <div>• LTI Frequency Rate &quot;LTIFR&quot; = number of LTI * 1.000.000 / Total man – hours worked during the report period</div>
              <div>• LTI Severity Rate &quot;LTISR&quot; = number of lost workdays * 1.000.000 / Total man – hours worked during the report period</div>
              <div>• Total Recordable injuries Rate &quot;TRIR&quot; = (LTI + MTO + RWC) * 1.000.000 / Total man – hours worked during the report period</div>
              <div>• Near miss reporting rate = No Of Near miss Reports x 100 / worked man hours during this month</div>
              <div>• car accidents frequency rate = No Of accidents * 1.000.000 / total No Of kilometers covers by cars during the report period</div>
            </div>
          </div>
        )}

        {/* ================= PAGE 5 OF 8 (جدول رقم 5) ================= */}
        {(activePageTab === 'all' || activePageTab === 5) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-4">
            {renderOfficialPageHeader(5)}
            {renderMetricsTableForPage(5)}

            <div className="border-2 border-slate-800 dark:border-slate-500 p-2.5 flex items-center justify-between text-xs font-black text-slate-900 dark:text-white" dir="ltr">
              <span>Environment Department Head</span>
              <span>/</span>
              <span>Area Department Manage</span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm font-black text-slate-800 dark:text-slate-200 px-4">
              <div className="space-y-1 text-center">
                <div className="text-emerald-700 dark:text-emerald-400">{reportData.areaDeptManagerNamePage5 || 'علي صباح حسن'}</div>
                <div dir="ltr" className="text-xs text-slate-500">Name : ........................................</div>
                <div dir="ltr" className="text-xs text-slate-500">Sign : ........................................</div>
              </div>
              <div className="space-y-1 text-center">
                <div className="text-emerald-700 dark:text-emerald-400">{reportData.envDeptHeadName || 'حيدر هادي طعمة'}</div>
                <div dir="ltr" className="text-xs text-slate-500">Name : ........................................</div>
                <div dir="ltr" className="text-xs text-slate-500">Sign : ........................................</div>
              </div>
            </div>

            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= PAGE 6 OF 8 (جدول رقم 6 - حرائق الشركات النفطية) ================= */}
        {(activePageTab === 'all' || activePageTab === 6) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-3">
            {renderOfficialPageHeader(6)}

            <div className="flex items-center justify-between">
              <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mx-auto">
                (( حرائق الشركات النفطية ))
              </h4>
              {isEditing && (
                <button
                  type="button"
                  onClick={() =>
                    setReportData((prev) => ({
                      ...prev,
                      firesRows: [
                        ...(prev.firesRows || []),
                        {
                          seq: String((prev.firesRows?.length || 0) + 1),
                          company: '',
                          fireDate: '',
                          fireLocation: '',
                          fireCause: '',
                          fireDesc: '',
                          extinguishingMaterials: '',
                          damages: '',
                          safetyEquipRatio: '',
                          humanCasualties: '',
                          recommendations: '',
                        },
                      ],
                    }))
                  }
                  className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> إضافة صف
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border-2 border-slate-800 dark:border-slate-500 text-xs text-center">
                <thead>
                  <tr className="bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black">
                    <th className="border border-slate-800 dark:border-slate-500 p-2">ت</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">شركة</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">تاريخ الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">موقع الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">سبب الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">وصف الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">مواد الإطفاء المستخدمة لإطفاء الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">أضرار التي حصلت بسبب الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">نسبة توفر أجهزة السلامة لإطفاء الحريق</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">الإصابات البشرية</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">التوصيات</th>
                    {isEditing && <th className="border border-slate-800 dark:border-slate-500 p-2">حذف</th>}
                  </tr>
                </thead>
                <tbody>
                  {(reportData.firesRows || []).map((row, rIdx) => (
                    <tr key={rIdx} className="font-bold text-slate-800 dark:text-slate-200">
                      {(
                        [
                          'seq',
                          'company',
                          'fireDate',
                          'fireLocation',
                          'fireCause',
                          'fireDesc',
                          'extinguishingMaterials',
                          'damages',
                          'safetyEquipRatio',
                          'humanCasualties',
                          'recommendations',
                        ] as const
                      ).map((fieldKey) => (
                        <td key={fieldKey} className="border border-slate-800 dark:border-slate-600 p-2">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row[fieldKey]}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReportData((prev) => {
                                  const nextRows = [...(prev.firesRows || [])];
                                  nextRows[rIdx] = { ...nextRows[rIdx], [fieldKey]: val };
                                  return { ...prev, firesRows: nextRows };
                                });
                              }}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-400 rounded px-1 py-0.5 text-center text-xs"
                            />
                          ) : (
                            <span>{row[fieldKey]}</span>
                          )}
                        </td>
                      ))}
                      {isEditing && (
                        <td className="border border-slate-800 dark:border-slate-600 p-1">
                          <button
                            type="button"
                            onClick={() =>
                              setReportData((prev) => ({
                                ...prev,
                                firesRows: prev.firesRows.filter((_, i) => i !== rIdx),
                              }))
                            }
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= PAGE 7 OF 8 (جدول رقم 7 - الحوادث وإصابات العمل) ================= */}
        {(activePageTab === 'all' || activePageTab === 7) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-3">
            {renderOfficialPageHeader(7)}

            <div className="flex items-center justify-between">
              <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mx-auto">
                (( الحوادث وإصابات العمل ))
              </h4>
              {isEditing && (
                <button
                  type="button"
                  onClick={() =>
                    setReportData((prev) => ({
                      ...prev,
                      workInjuriesRows: [
                        ...(prev.workInjuriesRows || []),
                        {
                          seq: String((prev.workInjuriesRows?.length || 0) + 1),
                          company: '',
                          accidentDate: '',
                          causeAndDesc: '',
                          accidentLocation: '',
                          damages: '',
                          injuredName: '',
                          injuryType: '',
                          injuryBodyPart: '',
                          lostDays: '',
                          recommendations: '',
                        },
                      ],
                    }))
                  }
                  className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> إضافة صف
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border-2 border-slate-800 dark:border-slate-500 text-xs text-center">
                <thead>
                  <tr className="bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black">
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">ت</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">شركة</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">تاريخ الحادث</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">سبب الحادث ووصفه</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">موقع الحادث</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">الأضرار</th>
                    <th colSpan={3} className="border border-slate-800 dark:border-slate-500 p-2">الإصابات المهنية</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">أيام العطل</th>
                    <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">التوصيات لمنع تكرار الحادث</th>
                    {isEditing && <th rowSpan={2} className="border border-slate-800 dark:border-slate-500 p-2">حذف</th>}
                  </tr>
                  <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-white font-black">
                    <th className="border border-slate-800 dark:border-slate-500 p-1.5">اسم المصاب</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-1.5">نوع الإصابة</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-1.5">نوع الإصابة بالنسبة للجسم</th>
                  </tr>
                </thead>
                <tbody>
                  {(reportData.workInjuriesRows || []).map((row, rIdx) => (
                    <tr key={rIdx} className="font-bold text-slate-800 dark:text-slate-200">
                      {(
                        [
                          'seq',
                          'company',
                          'accidentDate',
                          'causeAndDesc',
                          'accidentLocation',
                          'damages',
                          'injuredName',
                          'injuryType',
                          'injuryBodyPart',
                          'lostDays',
                          'recommendations',
                        ] as const
                      ).map((fieldKey) => (
                        <td key={fieldKey} className="border border-slate-800 dark:border-slate-600 p-2">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row[fieldKey]}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReportData((prev) => {
                                  const nextRows = [...(prev.workInjuriesRows || [])];
                                  nextRows[rIdx] = { ...nextRows[rIdx], [fieldKey]: val };
                                  return { ...prev, workInjuriesRows: nextRows };
                                });
                              }}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-400 rounded px-1 py-0.5 text-center text-xs"
                            />
                          ) : (
                            <span>{row[fieldKey]}</span>
                          )}
                        </td>
                      ))}
                      {isEditing && (
                        <td className="border border-slate-800 dark:border-slate-600 p-1">
                          <button
                            type="button"
                            onClick={() =>
                              setReportData((prev) => ({
                                ...prev,
                                workInjuriesRows: prev.workInjuriesRows.filter((_, i) => i !== rIdx),
                              }))
                            }
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= PAGE 8 OF 8 (جدول رقم 8 - حوادث خطوط الأنابيب النفطية) ================= */}
        {(activePageTab === 'all' || activePageTab === 8) && (
          <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-3">
            {renderOfficialPageHeader(8)}

            <div className="flex items-center justify-between">
              <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mx-auto">
                (( حوادث خطوط الأنابيب النفطية ))
              </h4>
              {isEditing && (
                <button
                  type="button"
                  onClick={() =>
                    setReportData((prev) => ({
                      ...prev,
                      pipelineIncidentsRows: [
                        ...(prev.pipelineIncidentsRows || []),
                        {
                          seq: String((prev.pipelineIncidentsRows?.length || 0) + 1),
                          pipelineName: '',
                          productType: '',
                          incidentDate: '',
                          incidentLocation: '',
                          incidentType: '',
                          spilledQtyBarrels: '',
                          pollutionAreaM2: '',
                          repairDate: '',
                          proceduresTaken: '',
                        },
                      ],
                    }))
                  }
                  className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> إضافة صف
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border-2 border-slate-800 dark:border-slate-500 text-xs text-center">
                <thead>
                  <tr className="bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black">
                    <th className="border border-slate-800 dark:border-slate-500 p-2">ت</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">اسم الأنبوب</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">نوع المنتوج</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">تاريخ الحادث</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">موقع الحادث</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">نوع الحادث (تخريب/سرقة/تأكل)</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">الكمية المتسربة أو المسروقة (برميل)</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">مساحة التلوث (م2)</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">تاريخ التصليح وإعادة الضخ</th>
                    <th className="border border-slate-800 dark:border-slate-500 p-2">الإجراءات المتخذة</th>
                    {isEditing && <th className="border border-slate-800 dark:border-slate-500 p-2">حذف</th>}
                  </tr>
                </thead>
                <tbody>
                  {(reportData.pipelineIncidentsRows || []).map((row, rIdx) => (
                    <tr key={rIdx} className="font-bold text-slate-800 dark:text-slate-200">
                      {(
                        [
                          'seq',
                          'pipelineName',
                          'productType',
                          'incidentDate',
                          'incidentLocation',
                          'incidentType',
                          'spilledQtyBarrels',
                          'pollutionAreaM2',
                          'repairDate',
                          'proceduresTaken',
                        ] as const
                      ).map((fieldKey) => (
                        <td key={fieldKey} className="border border-slate-800 dark:border-slate-600 p-2">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row[fieldKey]}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReportData((prev) => {
                                  const nextRows = [...(prev.pipelineIncidentsRows || [])];
                                  nextRows[rIdx] = { ...nextRows[rIdx], [fieldKey]: val };
                                  return { ...prev, pipelineIncuries: nextRows, pipelineIncidentsRows: nextRows };
                                });
                              }}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-400 rounded px-1 py-0.5 text-center text-xs"
                            />
                          ) : (
                            <span>{row[fieldKey]}</span>
                          )}
                        </td>
                      ))}
                      {isEditing && (
                        <td className="border border-slate-800 dark:border-slate-600 p-1">
                          <button
                            type="button"
                            onClick={() =>
                              setReportData((prev) => ({
                                ...prev,
                                pipelineIncidentsRows: prev.pipelineIncidentsRows.filter((_, i) => i !== rIdx),
                              }))
                            }
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {renderOfficialPageFooter()}
          </div>
        )}

        {/* ================= تبويب الملفات والمرفقات الرسمية والمعاينة ================= */}
        {activePageTab === 'attachments' && (
          <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                  <Paperclip className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    الملفات والمرفقات الرسمية للموقف ({reportData.attachedFiles?.length || 0} ملفات)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                    سجل الملفات والصور التي تم إرفاقها تراكمياً لإكمال جداول الموقف الشهري
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-2 cursor-pointer transition-all self-start sm:self-auto"
              >
                <Upload className="w-4 h-4" />
                <span>إرفاق ملف جديد</span>
              </button>
            </div>

            {(!reportData.attachedFiles || reportData.attachedFiles.length === 0) ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6">
                <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <h4 className="text-sm font-black text-slate-700 dark:text-slate-300">لم يتم إرفاق أي ملفات لهذا الشهر حتى الآن</h4>
                <p className="text-xs text-slate-400 mt-1">انقر على زر &quot;إرفاق ملف&quot; أعلاه للبدء بإرفاق الجداول ملفاً بعد ملف</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {reportData.attachedFiles.map((file, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between gap-3 group hover:border-purple-500/50 transition-all"
                  >
                    <div className="flex items-start gap-3">
                      {file.imageUrl ? (
                        <div
                          onClick={() => setPreviewImage({ url: file.imageUrl!, title: file.fileName })}
                          className="w-14 h-14 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-purple-500/30 cursor-pointer relative group/img shadow-sm"
                        >
                          <img src={file.imageUrl} alt={file.fileName} className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye className="w-4 h-4 text-white" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30 flex items-center justify-center shrink-0">
                          <FileText className="w-6 h-6" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h5 className="text-xs font-black text-slate-800 dark:text-white truncate" title={file.fileName}>
                          {file.fileName}
                        </h5>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-[10px] font-black truncate max-w-full">
                          {file.pageLabel}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>{file.attachedAt}</span>
                          {file.fileSize && <span>• {file.fileSize}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                      {file.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage({ url: file.imageUrl!, title: file.fileName })}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>معاينة</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(file.fileName)}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* مودال معاينة الصور بالحجم الكامل */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[90vh] bg-slate-900 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h4 className="text-sm font-black text-white truncate">{previewImage.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-auto flex-1 flex items-center justify-center max-h-[75vh]">
              <img src={previewImage.url} alt={previewImage.title} className="max-w-full max-h-full object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
