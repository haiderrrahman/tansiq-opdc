'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Calendar, 
  CalendarCheck2, 
  FileSpreadsheet, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  X, 
  Check, 
  Eye, 
  ChevronDown, 
  ChevronUp, 
  Layers, 
  ArrowRight
} from 'lucide-react';
import { ARABIC_MONTHS, DetectedMonthInfo, formatArabicMonthYear } from '@/lib/xlsxReports';

export interface SummaryMetric {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  color?: string;
}

export interface PreviewColumn {
  key: string;
  label: string;
  align?: 'right' | 'center' | 'left';
}

export interface ExcelImportMonthModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportTitle: string;
  fileName: string;
  initialMonthKey?: string;
  detectedMonthInfo?: DetectedMonthInfo | null;
  items: any[];
  summaryMetrics?: SummaryMetric[];
  previewColumns?: PreviewColumn[];
  onConfirm: (confirmedMonthKey: string, items: any[]) => Promise<void>;
}

export default function ExcelImportMonthModal({
  isOpen,
  onClose,
  reportTitle,
  fileName,
  initialMonthKey,
  detectedMonthInfo,
  items,
  summaryMetrics,
  previewColumns,
  onConfirm
}: ExcelImportMonthModalProps) {
  // شهر البداية: الشهر المكتشف تلقائياً أو الشهر الممرر أو الشهر الحالي
  const defaultMonth = useMemo(() => {
    if (detectedMonthInfo?.monthKey) return detectedMonthInfo.monthKey;
    if (initialMonthKey) return initialMonthKey;
    try {
      return new Date().toISOString().slice(0, 7);
    } catch {
      return '2026-02';
    }
  }, [detectedMonthInfo, initialMonthKey]);

  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [selectedYear, setSelectedYear] = useState(() => defaultMonth.slice(0, 4) || '2026');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPreviewTable, setShowPreviewTable] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedMonth(defaultMonth);
      setSelectedYear(defaultMonth.slice(0, 4) || '2026');
      setIsSubmitting(false);
      setShowPreviewTable(false);
    }
  }, [isOpen, defaultMonth]);

  const selectedMonthNum = useMemo(() => {
    const parts = selectedMonth.split('-');
    return parts[1] || '01';
  }, [selectedMonth]);

  const handleSelectMonth = (monthNum: string) => {
    const newMonth = `${selectedYear}-${monthNum}`;
    setSelectedMonth(newMonth);
  };

  const handleYearChange = (year: string) => {
    setSelectedYear(year);
    setSelectedMonth(`${year}-${selectedMonthNum}`);
  };

  const handleConfirm = async () => {
    if (!selectedMonth) return;
    try {
      setIsSubmitting(true);
      await onConfirm(selectedMonth, items);
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const currentMonthLabel = formatArabicMonthYear(selectedMonth);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl sm:rounded-3xl shadow-2xl shadow-black/60 overflow-hidden my-auto"
          dir="rtl"
        >
          {/* شريط الإشعاع العلوي */}
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-emerald-500 to-cyan-500" />

          {/* ترويسة المودال */}
          <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-800 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-inner">
                <CalendarCheck2 className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                  تأكيد واستيراد {reportTitle}
                </h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  التعرف التلقائي وتحديد الشهر المستهدف لتغذية الموقف في قاعدة البيانات
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={isSubmitting}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
            {/* بطاقة معلومات الملف والشهر المكتشف */}
            <div className="rounded-2xl p-4 bg-slate-800/60 border border-slate-700/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span className="text-slate-400">الملف المرفوع:</span>
                  <span className="font-bold text-white truncate max-w-xs">{fileName || 'ملف إكسل'}</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>تمت قراءة ({items.length}) سجلاً بنجاح</span>
                </div>
              </div>

              {detectedMonthInfo ? (
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-r from-emerald-500/15 to-teal-500/10 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm font-bold shadow-sm">
                  <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 animate-bounce" />
                  <div className="flex-1">
                    <span>تم التعرف التلقائي على الشهر من ملف الإكسل: </span>
                    <span className="text-white underline decoration-emerald-400 font-black text-sm sm:text-base mr-1">
                      {detectedMonthInfo.monthLabel}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs sm:text-sm font-medium">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>يرجى اختيار وتأكيد الشهر الذي يخصه هذا الموقف قبل حفظ البيانات.</span>
                </div>
              )}
            </div>

            {/* قسم اختيار وتأكيد الشهر */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-black text-slate-200 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  تأكيد شهر وسنة الموقف:
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 font-medium">السنة:</span>
                  <select
                    value={selectedYear}
                    onChange={(e) => handleYearChange(e.target.value)}
                    className="bg-slate-800 border border-slate-700 text-white font-bold text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                  >
                    <option value="2024">2024</option>
                    <option value="2025">2025</option>
                    <option value="2026">2026</option>
                    <option value="2027">2027</option>
                  </select>
                </div>
              </div>

              {/* شبكة الأشهر الـ 12 السريعة */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {ARABIC_MONTHS.map((m) => {
                  const isSelected = selectedMonthNum === m.num;
                  const isDetected = detectedMonthInfo?.monthNum === m.num && detectedMonthInfo?.year === selectedYear;

                  return (
                    <button
                      key={m.num}
                      type="button"
                      onClick={() => handleSelectMonth(m.num)}
                      className={`relative p-2.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                        isSelected
                          ? 'bg-gradient-to-br from-amber-500/20 to-amber-600/30 border-amber-500 text-white font-black shadow-lg shadow-amber-500/20 scale-[1.02]'
                          : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800 text-slate-300 hover:text-white font-bold'
                      }`}
                    >
                      {isDetected && (
                        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center text-[10px] font-black shadow" title="الشهر المكتشف تلقائياً">
                          ✓
                        </span>
                      )}
                      <span className="text-xs sm:text-sm">{m.label}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        ({m.num})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* محدد الشهر الرقمي القياسي للتحكم الدقيق */}
              <div className="flex items-center gap-3 pt-1">
                <span className="text-xs text-slate-400 font-medium">أو حدد التاريخ مباشرة:</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSelectedMonth(e.target.value);
                      setSelectedYear(e.target.value.slice(0, 4));
                    }
                  }}
                  className="bg-slate-800 border border-slate-700 text-white font-bold text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* بطاقات الإحصائيات الموجزة */}
            {summaryMetrics && summaryMetrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {summaryMetrics.map((met, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-800/40 border border-slate-700/60 text-center"
                  >
                    <span className="text-[11px] text-slate-400 font-bold block mb-0.5">
                      {met.label}
                    </span>
                    <span className="text-sm sm:text-base font-black text-amber-400">
                      {met.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* قسم معاينة البيانات المقروءة */}
            {previewColumns && previewColumns.length > 0 && (
              <div className="border border-slate-700/60 rounded-xl overflow-hidden bg-slate-800/30">
                <button
                  type="button"
                  onClick={() => setShowPreviewTable(!showPreviewTable)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    معاينة عينة من السجلات المقروءة ({Math.min(5, items.length)} من أصل {items.length})
                  </span>
                  {showPreviewTable ? <ChevronUp className="w-4 h-4"/> : <ChevronDown className="w-4 h-4"/>}
                </button>

                {showPreviewTable && (
                  <div className="overflow-x-auto max-h-48 border-t border-slate-700/60 p-2">
                    <table className="w-full text-[11px] text-right">
                      <thead className="bg-slate-800 text-slate-300 font-bold">
                        <tr>
                          <th className="p-1.5 text-center">ت</th>
                          {previewColumns.map((col) => (
                            <th key={col.key} className="p-1.5 text-center">
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/40 text-slate-300">
                        {items.slice(0, 5).map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-slate-800/40">
                            <td className="p-1.5 text-center text-slate-500 font-mono">{rIdx + 1}</td>
                            {previewColumns.map((col) => (
                              <td key={col.key} className="p-1.5 text-center font-medium">
                                {String(row[col.key] ?? '-')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* أزرار الإجراء السفلية */}
          <div className="px-5 sm:px-6 py-4 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-slate-400 font-medium text-center sm:text-right">
              سيتم حفظ وتغذية السجلات المعتمدة لشهر <strong className="text-amber-400 font-black">{currentMonthLabel}</strong>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs transition-colors disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isSubmitting || !selectedMonth}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>جاري الحفظ والتغذية...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-white" />
                    <span>تأكيد وتغذية الموقف ({currentMonthLabel})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

