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

export default function ReportAuxiliaryModals({ ctx }: { ctx: any }) {
  const {
    allVarianceAlerts,
    canDelete,
    canEdit,
    customFields,
    handleAddCustomColumn,
    handleDownloadAttachment,
    handleRemoveCustomColumn,
    monthAttachment,
    newColumnLabel,
    newColumnType,
    officialReportTitle,
    periodLabel,
    previousPeriodInfo,
    report,
    savingCustomColumn,
    setNewColumnLabel,
    setNewColumnType,
    setShowAddColumnModal,
    setShowAttachmentViewer,
    setShowVarianceModal,
    showAddColumnModal,
    showAttachmentViewer,
    showVarianceModal,
  } = ctx;

  return (
    <>
              {/* نافذة معاينة المرفق الرسمي للموقف */}
              {showAttachmentViewer && monthAttachment && (
                <div className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
                  <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/70">
                      <div className="flex items-center gap-2.5">
                        <Paperclip className="w-5 h-5 text-cyan-400 shrink-0" />
                        <div>
                          <h3 className="text-sm font-black text-white">{monthAttachment.fileName || 'مرفق الموقف الرسمي'}</h3>
                          <p className="text-[11px] text-slate-400">{officialReportTitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadAttachment}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تحميل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAttachmentViewer(false)}
                          className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-slate-950/40 min-h-[400px]">
                      {monthAttachment.fileUrl?.startsWith('data:image/') || (!monthAttachment.fileUrl?.startsWith('data:application/pdf') && !monthAttachment.fileName?.endsWith('.docx') && !monthAttachment.fileName?.endsWith('.doc') && !monthAttachment.fileName?.endsWith('.xlsx') && !monthAttachment.fileName?.endsWith('.xls') && !monthAttachment.fileName?.endsWith('.csv') && !monthAttachment.fileUrl?.includes('firebase')) ? (
                        <DocumentZoomViewer src={monthAttachment.fileUrl} filename={monthAttachment.fileName} />
                      ) : monthAttachment.fileType?.includes('pdf') || monthAttachment.fileName?.endsWith('.pdf') ? (
                        <iframe src={monthAttachment.fileUrl} className="w-full h-[70vh] rounded-2xl border border-slate-800 bg-white" title="معاينة PDF" />
                      ) : monthAttachment.fileName?.endsWith('.docx') || monthAttachment.fileName?.endsWith('.doc') || monthAttachment.fileType?.includes('word') ? (
                        <div className="text-center p-8 space-y-4">
                          <div className="w-20 h-20 rounded-3xl bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center mx-auto shadow-inner">
                            <FileText className="w-10 h-10 text-blue-400" />
                          </div>
                          <div className="space-y-1">
                            <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/30">
                              مستند Word رسمي معتمد (.docx)
                            </span>
                            <h4 className="text-base font-black text-white">{monthAttachment.fileName}</h4>
                            <p className="text-xs text-slate-400 max-w-md mx-auto">
                              هذا المستند هو كتاب الموقف الرسمي بصيغة Word. تم استخراج وحفظ بياناته في جداول النظام تلقائياً ويمكنك تحميل النسخة الأصلية دائماً.
                            </p>
                          </div>
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={handleDownloadAttachment}
                              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg hover:scale-105 transition-all"
                            >
                              <Download className="w-4 h-4" />
                              <span>تحميل وفتح مستند Word</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center p-8 space-y-4">
                          <FileSpreadsheet className="w-16 h-16 text-emerald-400 mx-auto" />
                          <h4 className="text-base font-black text-white">{monthAttachment.fileName}</h4>
                          <p className="text-xs text-slate-400 max-w-md mx-auto">
                            هذا الملف هو جدول إكسل (Excel Spreadsheet). يمكنك تحميله لفتحه على جهازك أو استيراد بياناته إلى الجدول.
                          </p>
                          <button
                            type="button"
                            onClick={handleDownloadAttachment}
                            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg"
                          >
                            <Download className="w-4 h-4" />
                            <span>تحميل وفتح ملف Excel</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* نافذة تحليل الفروقات التحذيرية والمقارنة مع الفترة السابقة للشعبة المعنية */}
              {showVarianceModal && previousPeriodInfo && (
                <div className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5" dir="rtl">
                  <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    {/* الترويسة */}
                    <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-5 h-5 animate-pulse" />
                        </div>
                        <div>
                          <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                            <span>تقرير مقارنة الفروقات والملاحظات التحذيرية</span>
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              {allVarianceAlerts.length} تنبيه
                            </span>
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            مقارنة الموقف الحالي ({periodLabel}) مع {previousPeriodInfo.label} — نسبة التفاوت المعتمدة تنبيهياً: 25% فما فوق
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowVarianceModal(false)}
                        className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* بطاقات الإحصائيات وجدول المقارنة */}
                    <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-slate-400">إجمالي التنبيهات المرصودة</div>
                            <div className="text-xl font-black text-white mt-1 font-mono">{allVarianceAlerts.length}</div>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
                            <BarChart3 className="w-5 h-5" />
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-slate-400">حالات الارتفاع الحاد (+25%+)</div>
                            <div className="text-xl font-black text-amber-400 mt-1 font-mono">
                              {allVarianceAlerts.filter((a: any) => a.isSpike).length}
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
                            <TrendingUp className="w-5 h-5" />
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/50 flex items-center justify-between">
                          <div>
                            <div className="text-[11px] font-bold text-slate-400">حالات الانخفاض الحاد (-25%-)</div>
                            <div className="text-xl font-black text-rose-400 mt-1 font-mono">
                              {allVarianceAlerts.filter((a: any) => !a.isSpike).length}
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center">
                            <TrendingDown className="w-5 h-5" />
                          </div>
                        </div>
                      </div>

                      {allVarianceAlerts.length === 0 ? (
                        <div className="text-center py-10 px-4 rounded-2xl bg-slate-800/40 border border-slate-700/40">
                          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-2" />
                          <h4 className="text-sm font-black text-white">البيانات متطابقة ومستقرة تماماً</h4>
                          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                            لم يتم رصد أي فوارق شاذة أو غير اعتيادية تزيد عن 25% عند مقارنة قيود هذا الموقف مع {previousPeriodInfo.label}.
                          </p>
                        </div>
                      ) : (
                        <div className="border border-slate-700/60 rounded-2xl overflow-hidden shadow-inner bg-slate-950/40">
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-right border-collapse">
                              <thead>
                                <tr className="bg-slate-800 text-slate-300 font-bold border-b border-slate-700">
                                  <th className="p-3 text-center w-12">#</th>
                                  <th className="p-3">البند / المادة / الجهة</th>
                                  <th className="p-3">الحقل المقاس</th>
                                  <th className="p-3 text-center">{previousPeriodInfo.shortLabel}</th>
                                  <th className="p-3 text-center">الموقف الحالي</th>
                                  <th className="p-3 text-center">الفارق العددي</th>
                                  <th className="p-3 text-center">نسبة التغير</th>
                                  <th className="p-3 text-center">طبيعة التغير</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {allVarianceAlerts.map((alert: any, idx: any) => (
                                  <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                                    <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                                    <td className="p-3 font-bold text-white">
                                      <div>{alert.subject}</div>
                                      {alert.branch && <div className="text-[10px] text-slate-400">{alert.branch}</div>}
                                    </td>
                                    <td className="p-3 text-cyan-300 font-medium">{alert.fieldLabel}</td>
                                    <td className="p-3 text-center font-mono font-bold text-slate-400">
                                      {alert.prevVal.toLocaleString()}
                                    </td>
                                    <td className="p-3 text-center font-mono font-bold text-white">
                                      {alert.currVal.toLocaleString()}
                                    </td>
                                    <td className="p-3 text-center font-mono font-bold">
                                      <span className={alert.diff > 0 ? 'text-amber-400' : 'text-rose-400'}>
                                        {alert.diff > 0 ? `+${alert.diff.toLocaleString()}` : alert.diff.toLocaleString()}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-black ${alert.isSpike
                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                        }`}>
                                        {alert.isSpike ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                                        <span>{alert.diffPct > 0 ? `+${alert.diffPct}%` : `${alert.diffPct}%`}</span>
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${alert.isSpike
                                        ? 'bg-amber-900/40 text-amber-200 border border-amber-700/50'
                                        : 'bg-rose-900/40 text-rose-200 border border-rose-700/50'
                                        }`}>
                                        {alert.isSpike ? 'ارتفاع ملحوظ' : 'انخفاض ملحوظ'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ذيل النافذة */}
                    <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
                      <span className="text-xs text-slate-400">
                        يتم قياس التنبيهات للشعبة المعنية تلقائياً لضمان دقة مدخلات المواقف وتطابق البيانات.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowVarianceModal(false)}
                        className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors"
                      >
                        إغلاق النافذة
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* نافذة إضافة فقرة / عمود جديد لأعمدة الجدول */}
              {showAddColumnModal && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[260] bg-black/75 backdrop-blur-md flex items-center justify-center p-4" dir="rtl">
                  <div className="w-full max-w-lg bg-white dark:bg-[#0c1f16] border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
                    <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/80">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-500 flex items-center justify-center">
                          <Columns3 className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900 dark:text-white">إضافة فقرة / عمود جديد للجدول</h3>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{report.title}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddColumnModal(false)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={handleAddCustomColumn} className="p-5 space-y-4">
                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1.5">
                          اسم الفقرة أو العمود الجديد
                        </label>
                        <input
                          type="text"
                          required
                          value={newColumnLabel}
                          onChange={(e) => setNewColumnLabel(e.target.value)}
                          placeholder="مثال: رقم الكتاب، عدد المعاملات الإضافية، ملاحظات المتابعة..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-200 mb-1.5">
                          نوع البيانات في العمود
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setNewColumnType('text')}
                            className={`px-3 py-2.5 rounded-xl border text-xs font-black transition-all ${newColumnType === 'text'
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                          >
                            نصي (بيان / ملاحظة)
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewColumnType('number')}
                            className={`px-3 py-2.5 rounded-xl border text-xs font-black transition-all ${newColumnType === 'number'
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                          >
                            رقمي (يُجمع في المجموع)
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAddColumnModal(false)}
                          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-black"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={savingCustomColumn || !newColumnLabel.trim()}
                          className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-lg"
                        >
                          {savingCustomColumn ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                          <span>إضافة الفقرة للجدول</span>
                        </button>
                      </div>
                    </form>

                    {customFields.length > 0 && (
                      <div className="px-5 pb-5 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-black text-slate-500 dark:text-slate-400">
                          الفقرات والأعمدة المضافة لهذا الجدول ({customFields.length}):
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                          {customFields.map((cf: any) => (
                            <div
                              key={cf.name}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black text-slate-800 dark:text-white">{cf.label}</span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                                  {cf.type === 'number' ? 'رقمي' : 'نصي'}
                                </span>
                              </div>
                              {(canEdit || canDelete) && (
                                <button
                                  type="button"
                                  disabled={savingCustomColumn}
                                  onClick={() => handleRemoveCustomColumn(cf.name, cf.label)}
                                  title="إزالة الفقرة"
                                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 text-rose-500 hover:text-white transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>,
                document.body
              )}
    </>
  );
}
