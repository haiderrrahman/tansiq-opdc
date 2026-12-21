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

export default function ReportExecutiveDashboard({ ctx }: { ctx: any }) {
  const {
    executiveStats,
    isWeekly,
    setShowExecutiveDashboard,
    showExecutiveDashboard,
  } = ctx;

  return (
    <>
              {/* لوحة المؤشرات والنمو بالمنتجات (مضغوطة افتراضياً حتى يظهر الجدول مباشرةً) */}
              {executiveStats && (
                <div className="rounded-2xl bg-slate-900/80 border border-cyan-500/25 px-4 py-3 shadow-md relative overflow-hidden no-print">
                  <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 relative z-10 ${showExecutiveDashboard ? 'pb-4 border-b border-slate-700/60' : ''}`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center text-white shrink-0">
                        <Activity className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-black text-white">
                          لوحة المؤشرات والتحليل الإحصائي (اختياري)
                        </h3>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowExecutiveDashboard((prev: any) => !prev)}
                      className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs font-bold transition-all border border-slate-700 hover:border-cyan-500/50 cursor-pointer"
                    >
                      {showExecutiveDashboard ? (
                        <>
                          <span>إخفاء المؤشرات</span>
                          <ChevronUp className="w-4 h-4 text-cyan-400" />
                        </>
                      ) : (
                        <>
                          <span>عرض تفاصيل المؤشرات والنمو</span>
                          <ChevronDown className="w-4 h-4 text-cyan-400" />
                        </>
                      )}
                    </button>
                  </div>

                  {showExecutiveDashboard && (
                    <div className="mt-6 space-y-6 relative z-10">
                      {/* البطاقات الإحصائية الرئيسية */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* 1. إجمالي الكمية المجهزة ونسبة النمو */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-400 truncate">إجمالي الكميات المجهزة</span>
                            <div className={`shrink-0 flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-lg border ${executiveStats.growthPercent >= 0
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                              }`}>
                              {executiveStats.growthPercent >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                              <span>{executiveStats.growthPercent > 0 ? '+' : ''}{executiveStats.growthPercent.toFixed(1)}%</span>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                            <span className="text-xl xl:text-2xl font-black text-cyan-300 font-mono tabular-nums tracking-tight break-all">
                              {Math.round(executiveStats.currentTotal).toLocaleString()}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400 shrink-0">لتر / وحدة</span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-700/50 pt-2 font-medium">
                            <span className="shrink-0">الفترة السابقة:</span>
                            <span className="font-mono tabular-nums text-slate-300 font-bold truncate">{executiveStats.previousTotal > 0 ? Math.round(executiveStats.previousTotal).toLocaleString() : 'غير مسجلة'}</span>
                          </div>
                        </div>

                        {/* 2. المعدل اليومي */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-400 truncate">المعدل اليومي للتجهيز</span>
                            <Gauge className="w-4 h-4 text-blue-400 shrink-0" />
                          </div>
                          <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                            <span className="text-xl xl:text-2xl font-black text-blue-400 font-mono tabular-nums tracking-tight break-all">
                              {Math.round(executiveStats.dailyAvgTotal > 0 ? executiveStats.dailyAvgTotal : executiveStats.currentTotal / (isWeekly ? 7 : 30)).toLocaleString()}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400 shrink-0">لتر / يوم</span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-700/50 pt-2 font-medium">
                            <span className="shrink-0">متوسط التدفق اليومي:</span>
                            <span className="text-blue-300 font-bold truncate">{isWeekly ? 'على مدار 7 أيام' : 'شهري تراكمي'}</span>
                          </div>
                        </div>

                        {/* 3. توزيع التجهيز حكومي vs أهلي */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-400 truncate">حصة التجهيز (حكومي / مشيد)</span>
                            <PieChart className="w-4 h-4 text-purple-400 shrink-0" />
                          </div>
                          <div className="mt-2.5 space-y-1.5">
                            <div className="flex justify-between gap-2 text-xs font-bold">
                              <span className="text-emerald-400">حكومي: {executiveStats.govShare.toFixed(1)}%</span>
                              <span className="text-amber-400">مشيد: {executiveStats.privateShare.toFixed(1)}%</span>
                            </div>
                            {/* شريط النسبة المئوية */}
                            <div className="w-full h-3 rounded-full bg-slate-700/80 overflow-hidden flex">
                              <div
                                style={{ width: `${Math.max(executiveStats.govShare, 5)}%` }}
                                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                                title={`حكومي: ${Math.round(executiveStats.govTotal).toLocaleString()}`}
                              />
                              <div
                                style={{ width: `${Math.max(executiveStats.privateShare, 5)}%` }}
                                className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-500"
                                title={`مشيد: ${Math.round(executiveStats.privateTotal).toLocaleString()}`}
                              />
                            </div>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-400 border-t border-slate-700/50 pt-2 font-medium">
                            <span className="whitespace-nowrap">حكومي: <strong className="text-slate-200 font-mono tabular-nums">{Math.round(executiveStats.govTotal).toLocaleString()}</strong></span>
                            <span className="whitespace-nowrap">مشيد: <strong className="text-slate-200 font-mono tabular-nums">{Math.round(executiveStats.privateTotal).toLocaleString()}</strong></span>
                          </div>
                        </div>

                        {/* 4. البنية التحتية والمنافذ */}
                        <div className="min-w-0 overflow-hidden p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 hover:border-cyan-500/40 transition-all shadow-md">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-400">المحطات والمنافذ التوزيعية</span>
                            <Fuel className="w-4 h-4 text-amber-400" />
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/50">
                              <span className="text-[10px] text-slate-400 block font-semibold">محطات حكومية</span>
                              <span className="text-lg font-black text-emerald-400 font-mono">{executiveStats.totalGovStations || '-'}</span>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/50">
                              <span className="text-[10px] text-slate-400 block font-semibold">محطات مشيدة</span>
                              <span className="text-lg font-black text-amber-400 font-mono">{executiveStats.totalPrivateStations || '-'}</span>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-700/50 pt-1.5 font-medium">
                            <span>منافذ الغاز: <strong className="text-slate-200">{executiveStats.totalGasOutlets || '-'}</strong></span>
                            <span>زيت الغاز: <strong className="text-slate-200">{executiveStats.totalGasOilOutlets || '-'}</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* مصفوفة نمو المنتجات وحصصها السوقية */}
                      {executiveStats.productStats.length > 0 && (
                        <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/70">
                          <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                              <Fuel className="w-4 h-4 text-cyan-400" />
                              <h4 className="text-sm font-black text-white tracking-wide">
                                مصفوفة مؤشرات المنتجات والنمو والحصص التوزيعية
                              </h4>
                            </div>
                            <span className="text-xs text-slate-400 font-medium">
                              {executiveStats.productStats.length} منتجات محللة
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {executiveStats.productStats.map((prod: any) => (
                              <div
                                key={prod.name}
                                className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/60 hover:border-cyan-500/40 transition-all"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${prod.color}`} />
                                    <span className="text-xs font-black text-slate-200">{prod.name}</span>
                                  </div>
                                  <div className={`flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded border ${prod.growth >= 0
                                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                    : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                    }`}>
                                    {prod.growth >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                    <span>{prod.growth > 0 ? '+' : ''}{prod.growth.toFixed(1)}%</span>
                                  </div>
                                </div>

                                <div className="mt-2.5 flex items-baseline justify-between">
                                  <div>
                                    <span className="text-lg font-black text-white font-mono">{prod.current.toLocaleString()}</span>
                                    <span className="text-[10px] text-slate-400 mr-1">لتر</span>
                                  </div>
                                  <span className="text-xs font-bold text-cyan-400 font-mono">
                                    {prod.share.toFixed(1)}% من الإجمالي
                                  </span>
                                </div>

                                {/* Progress bar for product share */}
                                <div className="w-full h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                                  <div
                                    style={{ width: `${Math.min(Math.max(prod.share, 2), 100)}%` }}
                                    className={`h-full bg-gradient-to-r ${prod.color} transition-all duration-500`}
                                  />
                                </div>

                                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-800 pt-1.5">
                                  <span>سابق: {prod.prev > 0 ? prod.prev.toLocaleString() : '-'}</span>
                                  <span>معدل يومي: {prod.dailyAvg > 0 ? prod.dailyAvg.toLocaleString() : Math.round(prod.current / (isWeekly ? 7 : 30)).toLocaleString()}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* تصنيف ومساهمة الفروع */}
                      {executiveStats.branchStats.length > 0 && (
                        <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/70">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <Building className="w-4 h-4 text-indigo-400" />
                              <h4 className="text-sm font-black text-white tracking-wide">
                                ترتيب ومساهمة الفروع التوزيعية في التجهيز
                              </h4>
                            </div>
                            <span className="text-xs text-slate-400 font-medium">
                              مرتب حسب حجم التجهيز
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            {executiveStats.branchStats.map((b: any, idx: any) => (
                              <div key={b.branch} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-black text-slate-200">
                                    <span className="text-slate-500 ml-1 font-mono">#{idx + 1}</span>
                                    {b.branch}
                                  </span>
                                  <span className="text-indigo-400 font-mono font-black">{b.share.toFixed(1)}%</span>
                                </div>
                                <div className="mt-1.5 text-base font-black text-white font-mono">
                                  {b.total.toLocaleString()}
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                                  <div
                                    style={{ width: `${Math.min(Math.max(b.share, 4), 100)}%` }}
                                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
    </>
  );
}
