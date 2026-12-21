"use client";

import { getCommitteeScope, scopeIncludesHq, HQ_SCOPE_ENTITY } from '@/lib/committeeScope';
import { enrichErrorMessage } from '@/lib/smartErrors';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  setDoc,
  serverTimestamp,
  query,
  orderBy,
  deleteDoc,
  doc,
  getDocs,
  writeBatch,
  arrayUnion,
  where,
  limit,
} from 'firebase/firestore';
import {
  Users,
  User,
  Search,
  Trash2,
  Edit,
  Edit3,
  CheckCircle2,
  AlertCircle,
  FileText,
  Plus,
  X,
  Printer,
  ChevronRight,
  ChevronLeft,
  Layers,
  Zap,
  Download,
  Clock,
  Upload,
  FileDown,
  ShieldAlert,
  AlertTriangle,
  Eye,
  RefreshCw,
  FileCheck,
  Building,
  CheckCircle,
  XCircle,
  Sliders,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  Link2,
  PlusCircle,
  FolderPlus,
  Send,
  CornerDownLeft,
  Sparkles,
  MoveHorizontal,
  BookmarkCheck,
  RotateCcw,
  Copy,
  Check,
  Scale,
  Stamp,
  ShieldCheck,
  MessageSquare,
  Calendar,
  Activity,
  GitCommit,
  Save,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import {
  exportComprehensiveCommitteesXlsx,
  exportFinancialAuditXlsx,
  exportOfficialAuditDocx,
  exportMultiSheetCommitteesXlsx,
  exportCurrentTabCommitteesXlsx,
  exportSampleCommitteesXlsx,
  printFinancialAuditReport,
  printComprehensiveCommitteesReport,
  printSmartDashboardReport,
  printSynchronizedPdfReport,
  parseCommitteesExcelFile,
  normalizeCommitteeStatus,
  detectCommitteeEntity,
  extractHeadMemberLine,
  detectEntityFromHeadLineOnly,
  extractReferralInfo,
  parseCommitteeOrderDate,
  isTemporaryCommitteeDelayed,
  PERM_COMMITTEE_DEFINITIONS,
  resolveCanonicalPermanentKey,
  resolveCommitteeWorkplace,
  getCanonicalPermanentTitle,
  getCanonicalPermanentSheet,
  isHqEntity,
  parseBranchPermKey,
  makeBranchPermKey,
  isRealBranchEntity,
  caseBranchOwner,
  normalizePermanentKey,
  type PermCommitteeDefinition,
  type CommitteeItem,
  type CommitteeSubCase,
} from '@/lib/committeesReports';
import { 
  isProgrammerRole, 
  isExternalEntityUser, 
  getUserExternalEntity, 
  getUserExternalEntities, 
  getMatchedExternalEntity, 
  normalizeEntityString,
  isCommitteeInDivision,
  getBranchesForDivisionScope,
  getDivisionKeyFromWorkplace,
  getSupervisingDivision,
  DIVISION_BRANCH_MAP,
  normalizeDivisionKey
} from '@/lib/departments';
import { logActivity, logActivityEvent } from '@/lib/activityLog';
import { OPDC_LOGO_DATA_URL } from '@/lib/opdcLogoBase64';
import seedCommitteesRaw from '@/data/committees_2026_seed.json';
import CommitteesChartsModule from "../CommitteesChartsModule";
import { EXACT_NAZAHA_QUOTAS, EXACT_OFFICIAL_QUOTAS_MAP, NAZAHA_EXACT_QUOTAS, seedCommittees, STORAGE_CACHE_KEY, DELETED_COMMITTEES_STORAGE_KEY, DELETED_PERM_KEYS_STORAGE_KEY, DELETED_RESET_STORAGE_KEY, getDocTimestampMs, isCommitteeMarkedDeleted, MONTH_SECTIONS_LIST, extractCommitteeYearAndMonth, getSafeWorkplace, COMMITTEES_FIELDS, safeArray, normalizeSearchDigits, safeStringIncludes, normalizeStatus, isIntegrityCase, isNonResponseText, getElapsedDaysSinceAdded, getCommitteeWorkflow } from "./committeesHelpers";

export default function CommitteeDetailsAndWorkflowModals({ ctx }: { ctx: any }) {
  const {
    canEditComms,
    entrantLabelOf,
    selectedDetail,
    selectedWorkflowItem,
    setEditingItem,
    setSelectedDetail,
    setSelectedLetterItem,
    setSelectedWorkflowItem,
    setShowCommitteeForm,
  } = ctx;

  return (
    <>
      {/* نافذة بطاقة التفاصيل الكاملة للجنة (الـ 14 حقلاً + القضايا المشتقة) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedDetail && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <FileCheck className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">
                      بطاقة المتابعة التفصيلية للجنة ت ({selectedDetail.seq || '-'})
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      {selectedDetail.adminOrderNumberAndDate || 'أمر إداري'}
                    </p>
                    {entrantLabelOf(selectedDetail) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">مدخل البيانات: {entrantLabelOf(selectedDetail)}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 text-sm">
                {/* مسار المراحل الإجرائية الستة للجنة */}
                {(() => {
                  const detailWorkflow = getCommitteeWorkflow(selectedDetail);
                  return (
                    <div className="bg-slate-100/90 dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-cyan-600 text-white rounded-lg">
                            <GitCommit className="w-4 h-4" />
                          </span>
                          <span className="text-xs font-black text-slate-800 dark:text-white">
                            مسار المراحل الإجرائية الستة للجنة:
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-lg border ${
                            detailWorkflow.isCompleted
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300'
                              : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300 border-cyan-300'
                          }`}>
                            المرحلة الحالية ({detailWorkflow.currentStageNumber} من 6): {detailWorkflow.currentStageTitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWorkflowItem(selectedDetail);
                              setSelectedDetail(null);
                            }}
                            className="text-[10px] font-black px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-all shadow-xs"
                          >
                            فتح المخطط التفاعلي الكامل
                          </button>
                        </div>
                      </div>

                      {/* كتل المراحل الستة */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                        {detailWorkflow.stages.map((st) => (
                          <div
                            key={st.id}
                            className={`p-2.5 rounded-xl border text-center transition-all ${
                              st.status === 'completed'
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                                : st.status === 'active'
                                ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-500 text-cyan-900 dark:text-cyan-100 ring-2 ring-cyan-400/40 font-black shadow-sm'
                                : 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="text-[10px] font-black">{st.id}. {st.title}</div>
                            <div className="text-[9px] mt-0.5 truncate">{st.subtitle}</div>
                            <div className="mt-1">
                              <span className={`inline-block px-1.5 py-0.2 rounded text-[8.5px] font-bold ${
                                st.status === 'completed'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : st.status === 'active'
                                  ? 'text-cyan-600 dark:text-cyan-400 font-black'
                                  : 'text-slate-400'
                              }`}>
                                {st.status === 'completed' ? '✓ مكتمل' : st.status === 'active' ? '● جاري' : '○ معلق'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">اسم اللجنة</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.name || selectedDetail.subject || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">التبويب / الشيت</span>
                    <div className="text-sm font-black text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span>{selectedDetail.sheetName || 'الأوامر الإدارية'}</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">رقم وتاريخ الأمر</span>
                    <div className="text-sm font-black text-cyan-600 dark:text-cyan-400 font-mono">
                      {selectedDetail.orderNumber || (selectedDetail.adminOrderNumberAndDate && selectedDetail.adminOrderNumberAndDate.includes('في') ? selectedDetail.adminOrderNumberAndDate.split('في')[0].trim() : selectedDetail.adminOrderNumberAndDate || '-')}
                      {(selectedDetail.orderDate || (selectedDetail.adminOrderNumberAndDate && selectedDetail.adminOrderNumberAndDate.includes('في') ? selectedDetail.adminOrderNumberAndDate.split('في')[1].trim() : '')) ? ` في ${selectedDetail.orderDate || selectedDetail.adminOrderNumberAndDate?.split('في')[1].trim()}` : ''}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">القسم / النوع</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.categoryLabel || selectedDetail.type || 'تحقيقية'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">اسم الهيأة او الفرع</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Building className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span>{getSafeWorkplace(selectedDetail)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</span>
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.headAndMembers || '-'}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">موضوع اللجنة والمهام المكلفة بها</span>
                  <div className="text-sm font-bold text-slate-800 dark:text-white whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.subject || selectedDetail.name || '-'}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">حالة الإنجاز</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.status || 'مستمر'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات للقانونية</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.legalRecommendations || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">مصادقة المدير العام</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.dgApproval || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">صدر الامر الاداري بالتوصيات</span>
                    <div className="text-xs font-black text-blue-600 dark:text-blue-400">{selectedDetail.orderIssued || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير الإنجاز</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.completionReportDate || '-'}</div>
                  </div>
                </div>

                {selectedDetail.delayReasons && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60">
                    <span className="text-xs text-rose-600 dark:text-rose-400 font-black block mb-1">أسباب التأخير المسجلة</span>
                    <div className="text-sm font-bold text-rose-800 dark:text-rose-200 whitespace-pre-wrap">{selectedDetail.delayReasons}</div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">الاستفسارات من قبل المتابعة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selectedDetail.followupInquiries || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selectedDetail.headResponse || '-'}</div>
                  </div>
                </div>

                {(selectedDetail.notes || selectedDetail.delayReasons) && (
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">الملاحظات</span>
                    <div className="text-sm font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {selectedDetail.notes || selectedDetail.delayReasons}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex justify-end">
                <button
                  onClick={() => setSelectedDetail(null)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-all"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة المخطط التفاعلي لمسار ومراحل إنجاز اللجنة (قطار المراحل الستة) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedWorkflowItem && (() => {
          const c = selectedWorkflowItem;
          const workflow = getCommitteeWorkflow(c);
          const completedCount = workflow.stages.filter(s => s.status === 'completed').length;
          const progressPercent = Math.round((completedCount / 6) * 100);

          return (
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in print:hidden">
              <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
                {/* الرأس */}
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white">
                  <div className="flex items-center gap-3">
                    <span className="p-2.5 bg-teal-500 text-slate-950 rounded-2xl shadow-lg shadow-teal-500/30">
                      <GitCommit className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-black text-white flex items-center gap-2">
                        مسار إنجاز اللجنة ومراحلها الستة
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-400/20 text-teal-300 border border-teal-400/30">
                          ت ({c.seq || '-'})
                        </span>
                      </h3>
                      <p className="text-xs text-teal-200/80 font-medium">
                        {c.name || c.subject || 'لجنة إدارية'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedWorkflowItem(null)}
                    className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* شريط مؤشر الإنجاز العام */}
                <div className="bg-slate-50 dark:bg-slate-950/70 p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">الهيأة / القسم:</span>
                      <span className="text-xs font-black text-slate-800 dark:text-white px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {getSafeWorkplace(c)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">الأمر الإداري:</span>
                      <span className="text-xs font-black text-cyan-600 dark:text-cyan-400">
                        {c.orderNumber ? `رقم ${c.orderNumber}` : ''} {c.orderDate ? `بتاريخ ${c.orderDate}` : (c.adminOrderNumberAndDate || '-')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">نسبة الإنجاز الإجرائي</span>
                      <span className="text-sm font-black text-teal-600 dark:text-teal-400">{progressPercent}% ({completedCount} من 6 مراحل)</span>
                    </div>
                    <div className="w-24 sm:w-32 bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* محتوى المراحل الستة (الخط الزمني) */}
                <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                  {workflow.stages.map((st) => {
                    const isCompleted = st.status === 'completed';
                    const isActive = st.status === 'active';

                    return (
                      <div
                        key={st.id}
                        className={`relative p-4 rounded-2xl border transition-all ${
                          isCompleted
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60'
                            : isActive
                            ? 'bg-cyan-50/80 dark:bg-cyan-950/30 border-cyan-400 dark:border-cyan-600 shadow-md ring-2 ring-cyan-400/20'
                            : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          {/* أيقونة الحالة والرقم */}
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-sm shadow-xs ${
                              isCompleted
                                ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                                : isActive
                                ? 'bg-cyan-500 text-white shadow-cyan-500/20 animate-pulse'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {isCompleted ? '✓' : st.id}
                          </div>

                          {/* التفاصيل */}
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                              <div className="flex items-center gap-2">
                                <h4 className={`text-sm font-black ${
                                  isCompleted
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : isActive
                                    ? 'text-cyan-900 dark:text-cyan-100 font-extrabold'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}>
                                  المرحلة {st.id}: {st.title}
                                </h4>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  isCompleted
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                                    : isActive
                                    ? 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-800 dark:text-cyan-300'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500'
                                }`}>
                                  {isCompleted ? 'مكتملة' : isActive ? 'المرحلة الحالية' : 'معلقة / لم تبدأ بعد'}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                {st.subtitle}
                              </span>
                            </div>

                            {/* النص التوضيحي للبيانات المحققة */}
                            <div className="mt-2 text-xs leading-relaxed bg-white/80 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 whitespace-pre-wrap font-medium">
                              <p className="text-slate-700 dark:text-slate-200">{st.details}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* التذييل والأزرار */}
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDetail(c);
                        setSelectedWorkflowItem(null);
                      }}
                      className="px-4 py-2 bg-cyan-600/10 hover:bg-cyan-600 text-cyan-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" />
                      عرض البطاقة التفصيلية (14 حقلاً)
                    </button>
                    {canEditComms && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(c);
                          setShowCommitteeForm(true);
                          setSelectedWorkflowItem(null);
                        }}
                        className="px-4 py-2 bg-blue-600/10 hover:bg-blue-600 text-blue-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                      >
                        <Edit className="w-4 h-4" />
                        تعديل بيانات اللجنة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLetterItem(c);
                        setSelectedWorkflowItem(null);
                      }}
                      className="px-4 py-2 bg-amber-600/10 hover:bg-amber-600 text-amber-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                    >
                      <FileText className="w-4 h-4" />
                      توليد كتاب مخاطبة دوري
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedWorkflowItem(null)}
                    className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-all"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ========================================================================= */}
    </>
  );
}
