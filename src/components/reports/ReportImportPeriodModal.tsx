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

export default function ReportImportPeriodModal({ ctx }: { ctx: any }) {
  const {
    availableMonths,
    defaultMonthForReport,
    executeConfirmedImport,
    fields,
    isImporting,
    isWeekly,
    pendingImport,
    report,
    setPendingImport,
  } = ctx;

  return (
    <>
            {/* نافذة تحديد وتأكيد فترة الاستيراد (الشهر والأسبوع) */}
            {pendingImport && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in overflow-y-auto" dir="rtl">
                <div className="w-full max-w-xl max-h-[92vh] flex flex-col bg-slate-900 border border-cyan-500/40 rounded-3xl p-4 sm:p-6 shadow-2xl text-white overflow-hidden">
                  {/* رأس النافذة الثابت مع زر الحفظ الفوري */}
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-purple-400 shrink-0">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-black text-white truncate">تحديد وجهة استيراد {pendingImport.via === 'ai' ? 'القراءة الذكية' : pendingImport.isWord ? 'ملف Word' : 'ملف Excel'}</h3>
                        <p className="text-[11px] text-slate-400 font-bold truncate">{report.title}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => executeConfirmedImport(pendingImport)}
                        disabled={isImporting}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg transition active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        <span>استيراد وحفظ في النظام</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingImport(null)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* محتوى النافذة القابل للتمرير */}
                  <div className="flex-1 overflow-y-auto space-y-4 py-3 pr-1">
                    {/* بطاقة ملخص الملف */}
                    <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-bold">اسم الملف:</span>
                        <span className="font-black text-cyan-300 truncate max-w-[260px]">{pendingImport.file.name}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-bold">عدد السجلات المكتشفة:</span>
                        <span className="font-black text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                          {pendingImport.rowsCount} قيد
                        </span>
                      </div>
                      {pendingImport.branches.length > 0 && (
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-slate-400 font-bold shrink-0">الفروع في الملف:</span>
                          <span className="font-bold text-slate-300 text-left truncate">{pendingImport.branches.join('، ')}</span>
                        </div>
                      )}
                    </div>

                    {/* معاينة البيانات المستخرجة قبل الحفظ */}
                    {(() => {
                      const hdr: string[] = pendingImport.header || [];
                      const idxMap = buildHeaderIndexMap(fields as any, hdr);
                      const cols = fields.filter((f: any) => (idxMap[f.name] ?? -1) >= 0);
                      const missing = fields.filter((f: any) => (idxMap[f.name] ?? -1) < 0 && f.name !== 'notes');
                      const sample = (pendingImport.parsed?.rows || []).slice(0, 6);
                      if (!cols.length) return null;
                      return (
                        <div className="space-y-1.5">
                          <div className="text-xs font-black text-slate-300 flex items-center justify-between">
                            <span>معاينة البيانات المستخرجة{pendingImport.via === 'ai' ? ' (راجعها قبل الحفظ)' : ''}:</span>
                            {pendingImport.rowsCount > sample.length && <span className="text-slate-500">أول {sample.length} من {pendingImport.rowsCount}</span>}
                          </div>
                          <div className="max-h-36 overflow-auto rounded-xl border border-slate-700">
                            <table className="w-full text-[11px] text-right">
                              <thead className="bg-slate-800 sticky top-0">
                                <tr>{cols.map((f: any) => <th key={f.name} className="px-2 py-1.5 font-black text-slate-300 whitespace-nowrap">{f.label}</th>)}</tr>
                              </thead>
                              <tbody>
                                {sample.map((r: any[], i: number) => (
                                  <tr key={i} className="border-t border-slate-800">
                                    {cols.map((f: any) => {
                                      const v = cellToFieldValue(r[idxMap[f.name]], f.type);
                                      return <td key={f.name} className="px-2 py-1 text-slate-200 whitespace-nowrap max-w-[180px] truncate">{f.type === 'number' ? Number(v || 0).toLocaleString('en-US') : String(v ?? '')}</td>;
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {missing.length > 0 && (
                            <div className="text-[11px] text-amber-300 font-bold">أعمدة لم تُعثر في الملف (ستُحفظ فارغة/صفر): {missing.map((f: any) => f.label).join('، ')}</div>
                          )}
                        </div>
                      );
                    })()}

                    {/* تحديد الشهر المستهدف (حقل واحد موحد ونظيف) */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-black text-slate-300">
                        1. تحديد الشهر المستهدف لحفظ البيانات:
                      </label>
                      <select
                        value={pendingImport.targetMonth}
                        onChange={(e) => setPendingImport({ ...pendingImport, targetMonth: e.target.value })}
                        className="w-full bg-slate-800 border border-cyan-500/40 rounded-xl px-3 py-2.5 text-xs font-black text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
                      >
                        <option value={defaultMonthForReport}>موقف شهر {defaultMonthForReport} (الشهر الافتراضي)</option>
                        {availableMonths.filter((m: any) => m !== defaultMonthForReport).map((m: any) => (
                          <option key={m} value={m}>موقف شهر {m}</option>
                        ))}
                      </select>
                    </div>

                    {/* تحديد الأسبوع المستهدف إذا كان الموقف أسبوعياً */}
                    {isWeekly && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-black text-slate-300">
                            2. تحديد الأسبوع المستهدف لإضافة القيود:
                          </label>
                          <span className="text-[11px] text-cyan-400 font-bold">
                            الأسبوع السابق (الافتراضي): أسبوع {getCurrentWeek()}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {[1, 2, 3, 4].map((w) => {
                            const r = getWeekRange(pendingImport.targetMonth, w);
                            const isSelected = pendingImport.targetWeek === w;
                            const isCur = w === getCurrentWeek() && pendingImport.targetMonth === getDefaultWeeklyMonth();
                            return (
                              <button
                                key={w}
                                type="button"
                                onClick={() => setPendingImport({ ...pendingImport, targetWeek: w })}
                                className={`p-2.5 rounded-2xl border text-right transition-all flex flex-col justify-between gap-1 cursor-pointer ${isSelected
                                  ? 'bg-cyan-600/30 border-cyan-400 shadow-lg ring-2 ring-cyan-400/40 text-white'
                                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300'
                                  }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-black text-xs">الأسبوع {w}</span>
                                  {isCur && (
                                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-black">
                                      الافتراضي
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-400 font-bold">من يوم {r.start} إلى {r.end}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* شريط أزرار الإجراء الثابت أسفل النافذة */}
                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800 shrink-0 bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setPendingImport(null)}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                      disabled={isImporting}
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={() => executeConfirmedImport(pendingImport)}
                      disabled={isImporting}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري الحفظ والمعالجة...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>تأكيد واستيراد وحفظ في النظام</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
    </>
  );
}
