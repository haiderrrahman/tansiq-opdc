"use client";

import { enrichErrorMessage } from '@/lib/smartErrors';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, storage } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, writeBatch, getDocs, where, setDoc, getDoc, getDocFromServer } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { AlertCircle, AlertTriangle, ArrowRight, ArrowUpRight, ArrowDownRight, CheckCircle2, Download, FileDown, FileText, Plus, Printer, Save, Trash2, Upload, X, Paperclip, Eye, FileSpreadsheet, Loader2, Sparkles, Building, BarChart3, Clock, TrendingUp, TrendingDown, ChevronDown, ChevronUp, PieChart, Activity, Fuel, Droplets, Gauge, MessageSquareCode, ChevronRight, ChevronLeft, SlidersHorizontal, ZoomIn, ZoomOut, LayoutGrid, Table, Check, Pencil, Columns3 } from 'lucide-react';
import {
  DIVISION_LABELS, type BranchReportConfig, type ReportField,
  getBimonthlyPeriod, getPrevBimonthly, getNextBimonthly, getBimonthlyOptionsForYear,
  normalizeMonthKey, extractRowMonth, extractRowWeek, matchesReportPeriod,
  getReportRowValue, isPercentageField, getCandidateCollectionNames,
  getDefaultReportMonth, getDefaultWeeklyPeriod, getDefaultWeeklyWeekNumber, getDefaultWeeklyMonth
} from '@/lib/branchReports';
import {
  getBaselineDocsForReport,
  getPermanentStoredDocs,
  savePermanentRecord,
  removePermanentRecord,
  markPendingRecords,
  clearPendingRecords,
  getPendingRecords,
  toUploadableRecord,
  dropPendingForPeriods,
  isPendingSuperseded,
  syncBaselineToFirestoreBackground,
  isUnenteredMonth,
  isSyntheticDoc
} from '@/lib/branchReportBaseline';
import { cellToFieldValue, exportReportXlsx, readReportWorkbook, sanitizeXlsxFileName, parseExcelFileForFields, cleanArabicHeader } from '@/lib/xlsxReports';
import { smartReadNonSpreadsheet, isSpreadsheetFile, notifyUploadDone } from '@/lib/smartImport';
import { buildHeaderIndexMap } from '@/lib/branchReports';
import { parseDocxReportData } from '@/lib/docxReports';
import { getWeekDaysCount, evaluatePeriodVariance, dispatchReportVarianceNotification } from '@/lib/reportVarianceAlerts';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { logActivity, logActivityEvent } from '@/lib/activityLog';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';
import { isSupervisoryRole, isExternalInquiryUser, isProgrammerRole, isTopDepartmentLeadership } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import TableControlToolbar from '@/components/TableControlToolbar';
import { useBaselineVersion } from '@/lib/useBaselineVersion';
import { useAuth } from '@/modules/auth/AuthContext';
import { canDo, hasExplicitActions } from '@/lib/permissionActions';
import { normalizeBranchName, isMatchingBranch, SUBJECT_META_KEYS, shortHash, getPayloadSubject, getRowSubjectKey, makeDeterministicDocId, todayMonth, getCurrentWeek, toNumber, getDaysInMonth, getWeekRange, makeWeekId, printEscape, openPdfPrintWindow, type Toast } from "./sharedReportHelpers";

export default function ReportEntryFormModal({ ctx }: { ctx: any }) {
  const {
    activeModalField,
    bimonthlyInfo,
    branchSuffix,
    cleanUserBranch,
    divisionLabel,
    editingItem,
    fields,
    handleFillModalFromExcel,
    handleSubmit,
    inputClass,
    isBimonthly,
    isDaily,
    isRestrictedBranch,
    isWeekly,
    modalEntryMode,
    modalFileRef,
    modalScrollContainerRef,
    modalTableContainerRef,
    modalTableZoom,
    modalZoom,
    prefillBranch,
    report,
    scrollToModalField,
    selectedDate,
    selectedMonth,
    setEditingItem,
    setKeepOpenOnSave,
    setModalEntryMode,
    setModalTableZoom,
    setModalZoom,
    setShowForm,
    showForm,
    weekRange,
  } = ctx;

  return (
    <>
              {showForm && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[250] bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto" dir="rtl">
                  <div className="w-full max-w-5xl max-h-[94vh] flex flex-col bg-white dark:bg-[#0c1f16] border border-slate-200 dark:border-slate-700 rounded-3xl sm:rounded-[2rem] shadow-2xl overflow-hidden transition-all">

                    {/* 1. ترويسة نافذة الإدخال اليدوي */}
                    <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                              {editingItem ? 'تعديل بيانات القيد' : 'إدخال يدوي جديد'}
                            </h3>
                            <span className="px-3 py-0.5 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 font-mono">
                              {isDaily ? `موقف يوم ${selectedDate}` : isWeekly ? `${weekRange.label} — شهر ${selectedMonth}` : isBimonthly ? (bimonthlyInfo?.label || `دورة ${selectedMonth}`) : `موقف شهر ${selectedMonth}`}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                            {report.title} — {divisionLabel}{branchSuffix}
                          </p>
                        </div>
                      </div>

                      {/* أدوات التعبئة والاستيراد والإغلاق */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          ref={modalFileRef}
                          type="file"
                          accept=".docx,.doc,.xlsx,.xls,.csv"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFillModalFromExcel(f);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => modalFileRef.current?.click()}
                          className="px-3.5 py-2 rounded-xl border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                          title="استيراد وتعبئة حقول هذا السجل مباشرة من ملف Word أو إكسل"
                        >
                          <Upload className="w-4 h-4 text-blue-500" />
                          <span>تعبئة تلقائية من ملف (Word / Excel)</span>
                        </button>

                        {/* مفتاح تبديل النمط: نموذج بطاقات vs جدول مباشر */}
                        <div className="flex items-center bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl border border-slate-300 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => setModalEntryMode('form')}
                            className={`px-3 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${modalEntryMode === 'form'
                              ? 'bg-white dark:bg-slate-900 text-cyan-600 dark:text-cyan-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            title="عرض بنمط بطاقات الحقول المنظمة والواضحة"
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>نموذج</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalEntryMode('table')}
                            className={`px-3 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${modalEntryMode === 'table'
                              ? 'bg-white dark:bg-slate-900 text-cyan-600 dark:text-cyan-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            title="عرض بنمط جدول إكسل مع مسطرة التمرير الأفقية"
                          >
                            <Table className="w-3.5 h-3.5" />
                            <span>جدول بالمسطرة</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => { setShowForm(false); setEditingItem(null); }}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
                          title="إغلاق"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* 2. شريط مسطرة عناوين الحقول والتنقل السريع (Interactive Ruler Toolbar) */}
                    <div className="px-4 sm:px-6 py-2.5 bg-cyan-500/5 dark:bg-cyan-950/20 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
                      <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar py-1">
                        <span className="flex items-center gap-1.5 text-xs font-black text-cyan-700 dark:text-cyan-300 shrink-0">
                          <SlidersHorizontal className="w-4 h-4 text-cyan-500" />
                          <span>مسطرة عناوين الحقول ({fields.length}):</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {fields.map((f: any, fIdx: any) => (
                            <button
                              key={f.name}
                              type="button"
                              onClick={() => scrollToModalField(f.name)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-black whitespace-nowrap transition-all border ${activeModalField === f.name
                                ? 'bg-cyan-500 text-white border-cyan-600 shadow-sm scale-105'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                                }`}
                              title={`انتقل إلى حقل: ${f.label}`}
                            >
                              <span className="opacity-75 font-mono ml-1">#{fIdx + 1}</span>
                              <span>{f.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* أدوات تكبير وتصغير حجم الخط والعرض */}
                      <div className="flex items-center gap-1.5 justify-end shrink-0">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الحجم:</span>
                        <div className="flex items-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-0.5">
                          <button
                            type="button"
                            onClick={() => setModalZoom((prev: any) => Math.max(0.85, Number((prev - 0.05).toFixed(2))))}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                            title="تصغير"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalZoom(1.0)}
                            className="px-2 py-0.5 text-[11px] font-black text-slate-800 dark:text-white font-mono hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md"
                            title="إعادة ضبط الحجم الطبيعي 100%"
                          >
                            {Math.round(modalZoom * 100)}%
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalZoom((prev: any) => Math.min(1.25, Number((prev + 0.05).toFixed(2))))}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                            title="تكبير"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 3. جسم النافذة: نمط النموذج المنظم أو نمط الجدول المباشر */}
                    <div
                      ref={modalScrollContainerRef}
                      className="flex-1 overflow-y-auto overflow-x-auto p-4 sm:p-6 custom-scrollbar"
                      style={{ zoom: modalZoom }}
                    >
                      {modalEntryMode === 'form' ? (
                        /* ── نمط النموذج المنظم (Form Mode) ── */
                        <form
                          key={editingItem ? JSON.stringify(editingItem) : `empty_${prefillBranch}`}
                          onSubmit={handleSubmit}
                          className="space-y-5"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                            {fields.map((field: any, fieldIdx: any) => {
                              const isFullWidth = field.type === 'textarea' || (fieldIdx === fields.length - 1 && fields.length % 2 !== 0);
                              const isHighlighted = activeModalField === field.name;

                              return (
                                <div
                                  key={field.name}
                                  id={`modal-field-card-${field.name}`}
                                  className={`p-4 rounded-2xl border transition-all ${isFullWidth ? 'md:col-span-2' : ''
                                    } ${isHighlighted
                                      ? 'bg-cyan-50/80 dark:bg-cyan-950/30 border-cyan-400 ring-2 ring-cyan-400/40'
                                      : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                    } shadow-sm`}
                                >
                                  {/* ترويسة الحقل وعنوانه البارز عالي التباين */}
                                  <div className="flex items-center justify-between gap-2 mb-2.5">
                                    <label className="flex items-center gap-2 text-sm sm:text-base font-black text-slate-900 dark:text-white">
                                      <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 flex items-center justify-center text-xs font-mono font-black border border-cyan-500/30 shrink-0">
                                        {fieldIdx + 1}
                                      </span>
                                      <span>{field.label}</span>
                                      {field.required && (
                                        <span className="text-rose-500 text-xs font-bold shrink-0">* مطلوب</span>
                                      )}
                                    </label>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {field.type === 'number' && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                          قيمة رقمية / عدد
                                        </span>
                                      )}
                                      {field.type === 'textarea' && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                          بيان تفصيلي
                                        </span>
                                      )}
                                      {field.type === 'select' && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                          قائمة خيارات
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* عنصر الإدخال */}
                                  {field.type === 'select' ? (
                                    <select
                                      name={field.name}
                                      defaultValue={(field.name === 'branch' && isRestrictedBranch && cleanUserBranch) ? cleanUserBranch : (editingItem?.[field.name] ?? (field.name === 'branch' ? prefillBranch : ''))}
                                      required={field.required}
                                      disabled={field.name === 'branch' && isRestrictedBranch}
                                      className={inputClass}
                                    >
                                      <option value="">-- اضغط لاختيار {field.label} --</option>
                                      {(field.options || []).map((opt: any) => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                  ) : field.type === 'textarea' ? (
                                    <textarea
                                      name={field.name}
                                      defaultValue={editingItem?.[field.name] ?? ''}
                                      rows={3}
                                      placeholder={`اكتب هنا ${field.label}...`}
                                      className={inputClass}
                                    />
                                  ) : (
                                    <input
                                      name={field.name}
                                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                                      step="any"
                                      defaultValue={editingItem?.[field.name] ?? ''}
                                      required={field.required}
                                      placeholder={`أدخل ${field.label}...`}
                                      className={inputClass}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* 4. شريط أزرار الإجراءات في أسفل النموذج */}
                          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                              * يرجى تدقيق البيانات قبل الحفظ لضمان سلامة المواقف الرسمية
                            </span>
                            <div className="flex items-center gap-3 w-full sm:w-auto justify-end flex-wrap">
                              <button
                                type="button"
                                onClick={() => { setShowForm(false); setEditingItem(null); }}
                                className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-sm transition-all"
                              >
                                إلغاء
                              </button>
                              {!editingItem && (
                                <button
                                  type="submit"
                                  onClick={() => setKeepOpenOnSave(true)}
                                  className="px-5 py-2.5 rounded-xl border border-cyan-500/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-black text-sm transition-all"
                                >
                                  حفظ وإدخال قيد آخر
                                </button>
                              )}
                              <button
                                type="submit"
                                onClick={() => setKeepOpenOnSave(false)}
                                className="px-7 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-sm shadow-lg shadow-cyan-600/30 transition-all flex items-center gap-2"
                              >
                                <Save className="w-4 h-4" />
                                <span>{editingItem ? 'حفظ التعديلات' : 'حفظ الموقف'}</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        /* ── نمط جدول الإدخال المباشر (Table Grid Mode مع المسطرة الكاملة) ── */
                        <form
                          key={`table-${editingItem ? JSON.stringify(editingItem) : 'empty'}`}
                          onSubmit={handleSubmit}
                          className="space-y-4"
                        >
                          <TableControlToolbar
                            containerRef={modalTableContainerRef}
                            zoom={modalTableZoom}
                            onZoomChange={setModalTableZoom}
                            targetContentWidth={1400}
                            tableName="مسطرة إدخال الحقول المباشرة"
                            className="mb-3"
                          />

                          <div
                            ref={modalTableContainerRef}
                            className="overflow-x-auto custom-scrollbar border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 shadow-sm"
                            style={{ zoom: modalTableZoom }}
                          >
                            <table className="w-full min-w-[1000px] text-center text-sm border-collapse">
                              <thead>
                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-black">
                                  <th className="border border-slate-200 dark:border-slate-700 p-3 w-14">#</th>
                                  {fields.map((f: any, i: any) => (
                                    <th key={f.name} className="border border-slate-200 dark:border-slate-700 p-3 text-right">
                                      <div className="flex items-center gap-1.5">
                                        <span className="w-5 h-5 rounded bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center justify-center text-xs font-mono font-black shrink-0">
                                          {i + 1}
                                        </span>
                                        <span>{f.label}</span>
                                        {f.required && <span className="text-rose-500 text-xs">*</span>}
                                      </div>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="bg-white dark:bg-slate-950/60">
                                  <td className="border border-slate-200 dark:border-slate-700 p-2 font-black text-cyan-600 dark:text-cyan-400 font-mono">
                                    {editingItem ? 'تعديل' : 'جديد'}
                                  </td>
                                  {fields.map((field: any) => (
                                    <td key={field.name} className="border border-slate-200 dark:border-slate-700 p-2 text-right">
                                      {field.type === 'select' ? (
                                        <select
                                          name={field.name}
                                          defaultValue={(field.name === 'branch' && isRestrictedBranch && cleanUserBranch) ? cleanUserBranch : (editingItem?.[field.name] ?? (field.name === 'branch' ? prefillBranch : ''))}
                                          required={field.required}
                                          disabled={field.name === 'branch' && isRestrictedBranch}
                                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                        >
                                          <option value="">اختر...</option>
                                          {(field.options || []).map((opt: any) => <option key={opt} value={opt}>{opt}</option>)}
                                        </select>
                                      ) : field.type === 'textarea' ? (
                                        <textarea
                                          name={field.name}
                                          defaultValue={editingItem?.[field.name] ?? ''}
                                          rows={2}
                                          placeholder={field.label}
                                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                        />
                                      ) : (
                                        <input
                                          name={field.name}
                                          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                                          step="any"
                                          defaultValue={editingItem?.[field.name] ?? ''}
                                          required={field.required}
                                          placeholder={field.label}
                                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                                        />
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 flex-wrap">
                            <button
                              type="button"
                              onClick={() => { setShowForm(false); setEditingItem(null); }}
                              className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-sm"
                            >
                              إلغاء
                            </button>
                            {!editingItem && (
                              <button
                                type="submit"
                                onClick={() => setKeepOpenOnSave(true)}
                                className="px-5 py-2.5 rounded-xl border border-cyan-500/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-black text-sm"
                              >
                                حفظ وإضافة قيد آخر
                              </button>
                            )}
                            <button
                              type="submit"
                              onClick={() => setKeepOpenOnSave(false)}
                              className="px-7 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-sm shadow-lg shadow-cyan-600/30 flex items-center gap-2"
                            >
                              <Save className="w-4 h-4" />
                              <span>{editingItem ? 'حفظ التعديلات' : 'حفظ الموقف'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                  </div>
                </div>
              , document.body)}

    </>
  );
}
