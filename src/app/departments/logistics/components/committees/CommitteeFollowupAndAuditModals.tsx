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

export default function CommitteeFollowupAndAuditModals({ ctx }: { ctx: any }) {
  const {
    actionModalItem,
    canEditComms,
    entrantLabelOf,
    excelAuditResult,
    generateOfficialLetterText,
    getSubCasesForCommittee,
    handleAddNewAction,
    handleApplyAuditChanges,
    handleCopyOfficialLetter,
    handlePrintOfficialLetter,
    isSyncingSeed,
    isUserRestrictedToEntity,
    letterCopied,
    newActionStatus,
    newActionText,
    newActionType,
    renderDetailedCaseCard,
    selectedLetterItem,
    setActionModalItem,
    setEditingSubCase,
    setExcelAuditResult,
    setNewActionStatus,
    setNewActionText,
    setNewActionType,
    setSelectedLetterItem,
    setShowAuditDiffModal,
    setSlideDrawerItem,
    setSubCaseModalCommittee,
    showAuditDiffModal,
    slideDrawerItem,
    userExternalEntity,
  } = ctx;

  return (
    <>
      {/* نافذة إضافة إجراء متابعة سريع */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {actionModalItem && (
          <div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-black text-slate-800 dark:text-white">
                  إضافة إجراء أو استفسار للجنة
                </h3>
                <button onClick={() => setActionModalItem(null)} className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">نوع الإجراء</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewActionType('followup')}
                    className={`py-2 text-xs font-black rounded-xl border transition-all ${
                      newActionType === 'followup'
                        ? 'bg-cyan-600 text-white border-cyan-500 shadow-md'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    استفسار متابعة (إجراءاتنا)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewActionType('response')}
                    className={`py-2 text-xs font-black rounded-xl border transition-all ${
                      newActionType === 'response'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    إجابة رئيس اللجنة
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">نص الإجراء ورقم وتاريخ الكتاب</label>
                <textarea
                  rows={3}
                  value={newActionText}
                  onChange={(e) => setNewActionText(e.target.value)}
                  placeholder="مثال: مذكرة تأكيدية 1098 في 12/4/2026 أو تم رفع التوصيات..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">تحديث حالة اللجنة (اختياري)</label>
                <select
                  value={newActionStatus}
                  onChange={(e) => setNewActionStatus(e.target.value)}
                  className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none"
                >
                  <option value="unchanged">إبقاء الحالة الحالية دون تغيير</option>
                  <option value="مستمر">مستمر</option>
                  <option value="منجز">منجز</option>
                  <option value="متأخر">متأخر</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActionModalItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNewAction(actionModalItem.id!, newActionText, newActionType, newActionStatus)}
                  className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black shadow-md"
                >
                  حفظ الإجراء
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 2. السلايد الجانبي السحاب للجنة (Slide-Over Drawer) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {slideDrawerItem && (
          <div className="fixed inset-0 z-[260] flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in print:hidden">
            <div onClick={() => setSlideDrawerItem(null)} className="flex-1" />
            <div className="w-full max-w-3xl sm:max-w-4xl lg:max-w-5xl bg-white dark:bg-[#07110c] h-full shadow-2xl flex flex-col border-r border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-300 overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/90">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <Sliders className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-800 dark:text-white">
                      ملف ومتابعة الأمر الإداري
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      {slideDrawerItem.adminOrderNumberAndDate || slideDrawerItem.adminOrderNumber || '-'}
                    </p>
                    {entrantLabelOf(slideDrawerItem) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">مدخل البيانات: {entrantLabelOf(slideDrawerItem)}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSlideDrawerItem(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
                <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    الهيكل الإداري وموضوع اللجنة
                  </h4>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {slideDrawerItem.name || slideDrawerItem.subject}
                  </div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-pre-wrap pt-2 border-t border-slate-200 dark:border-slate-800">
                    {slideDrawerItem.headAndMembers}
                  </div>
                </div>

                {/* القضايا المشتقة والمرتبطة التابعة للأمر الإداري بتفاصيل كاملة */}
                {(() => {
                  const { directSubCases, relatedFromOther, totalCount } = getSubCasesForCommittee(slideDrawerItem);
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                          <FolderPlus className="w-4 h-4 text-cyan-500" />
                          <span>القضايا واللجان الضمنية التابعة للأمر ({totalCount})</span>
                        </h4>
                        {canEditComms && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubCaseModalCommittee(slideDrawerItem);
                            setEditingSubCase(null);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة قضية مشتقة
                        </button>
                        )}
                      </div>

                      {totalCount === 0 ? (
                        <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
                          <FolderPlus className="w-6 h-6 mx-auto mb-1 opacity-50 text-cyan-500" />
                          <p className="text-xs font-bold">لا توجد قضايا مشتقة مسجلة لهذا الأمر الإداري حتى الآن.</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {directSubCases.map((sc: any, scIdx: any) => renderDetailedCaseCard(sc, scIdx, true, slideDrawerItem))}
                          {relatedFromOther.map((rc: any, rcIdx: any) => renderDetailedCaseCard(rc, directSubCases.length + rcIdx, false, slideDrawerItem))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSlideDrawerItem(null)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs"
                >
                  إغلاق السلايد
                </button>
              </div>
            </div>
          </div>
        )}

        {/* نافذة معاينة كتاب مخاطبة رئيس اللجنة المخصص (دوري كل 10 أيام) */}
        {selectedLetterItem && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[90vh]">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-2 text-amber-500 font-black text-sm">
                  <FileText className="w-5 h-5" />
                  <span>نموذج كتاب مخاطبة رئيس اللجنة (دوري كل 10 أيام)</span>
                </div>
                <button
                  onClick={() => setSelectedLetterItem(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar bg-slate-50 dark:bg-slate-950/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed select-all">
                {generateOfficialLetterText(selectedLetterItem)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-4">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  كتاب متابعة رسمي جاهز للطباعة والتصدير أصولياً
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyOfficialLetter(selectedLetterItem)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                  >
                    {letterCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    <span>{letterCopied ? 'تم النسخ بنجاح' : 'نسخ النص'}</span>
                  </button>
                  <button
                    onClick={() => handlePrintOfficialLetter(selectedLetterItem)}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-amber-600/30"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة الكتاب</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة التدقيق الذكي لملف الإكسل (Smart Audit & Verification Modal) */}
        {/* ========================================================================= */}
        {showAuditDiffModal && excelAuditResult && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              {/* ترويسة النافذة */}
              <div className="flex justify-between items-center pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-amber-600 to-amber-400 text-white rounded-2xl shadow-lg shadow-amber-500/20">
                    <ShieldCheck className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span>فحص وتدقيق ملف الإكسل ومطابقة السجلات</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 font-bold border border-amber-300 dark:border-amber-800">
                        Smart Audit
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      الملف: <span className="font-bold text-slate-800 dark:text-slate-200">{excelAuditResult.fileName}</span> — مطابقة دقيقة تمنع الكتابة العمياء وتكشف الفروقات
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowAuditDiffModal(false);
                    setExcelAuditResult(null);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* بطاقات الإحصائيات الأربع */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">إجمالي في الملف</div>
                  <div className="text-lg font-black text-slate-800 dark:text-white">{excelAuditResult.totalParsed}</div>
                  <div className="text-[10px] text-slate-400">سجل مقروء أصولياً</div>
                </div>

                <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mb-1">بحاجة لتحديث (فروقات)</div>
                  <div className="text-lg font-black text-amber-600 dark:text-amber-400">
                    {excelAuditResult.diffList?.length || 0}
                  </div>
                  <div className="text-[10px] text-amber-600/80 dark:text-amber-400/70">سجل متطابق بتعديلات</div>
                </div>

                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">سجلات جديدة (إضافة)</div>
                  <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {excelAuditResult.toInsert?.length || 0}
                  </div>
                  <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/70">تضاف للسجل المركزي</div>
                </div>

                <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-2xl p-3 text-center">
                  <div className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400 mb-1">متطابقة تماماً</div>
                  <div className="text-lg font-black text-cyan-600 dark:text-cyan-400">
                    {excelAuditResult.unchangedCount || 0}
                  </div>
                  <div className="text-[10px] text-cyan-600/80 dark:text-cyan-400/70">لا تحتاج لأي تعديل</div>
                </div>
              </div>

              {/* تنبيه نطاق الفرع المعتمد لحسابات الفروع */}
              {isUserRestrictedToEntity && (
                <div className="mb-3 p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center gap-2.5 text-cyan-800 dark:text-cyan-300 text-xs font-bold">
                  <Building className="w-5 h-5 text-cyan-500 shrink-0" />
                  <span>
                    نطاق حساب الفرع المعتمد: <strong className="underline">{userExternalEntity}</strong> — سيتم ترميز وحفظ كافة السجلات المضافة والمحدثة لحساب فرعكم أصولياً مع ضمان عدم المساس أو التداخل مع لجان الفروع الأخرى.
                  </span>
                </div>
              )}

              {/* محتوى التدقيق القابل للتمرير */}
              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                {/* 1. قائمة السجلات التي فيها فروقات */}
                {excelAuditResult.diffList && excelAuditResult.diffList.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span>السجلات الحالية التي سيتم تحديث حقولها وفق ملف الإكسل ({excelAuditResult.diffList.length}):</span>
                    </div>

                    <div className="space-y-2.5">
                      {excelAuditResult.diffList.map((diffItem: any, idx: number) => (
                        <div
                          key={`diff_${idx}`}
                          className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-amber-500/30 hover:border-amber-500/60 transition-all space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 font-black">
                                ت: {diffItem.seq}
                              </span>
                              <span className="font-bold text-slate-800 dark:text-slate-100">
                                أمر إداري: {diffItem.orderNum || '—'}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                              {diffItem.name || diffItem.subject}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {diffItem.changes.map((ch: any, cIdx: number) => (
                              <div
                                key={`ch_${cIdx}`}
                                className="p-2 rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex flex-col gap-1 text-[11px]"
                              >
                                <span className="font-bold text-slate-600 dark:text-slate-400">{ch.label}:</span>
                                <div className="flex items-center gap-2 text-[10px]">
                                  <span className="line-through text-rose-500/80 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded truncate max-w-[45%]">
                                    {String(ch.oldVal || 'فارغ')}
                                  </span>
                                  <span className="text-slate-400">←</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded truncate max-w-[45%]">
                                    {String(ch.newVal || '—')}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. قائمة السجلات الجديدة للإضافة */}
                {excelAuditResult.toInsert && excelAuditResult.toInsert.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center gap-2 text-xs font-black text-emerald-600 dark:text-emerald-400">
                      <FolderPlus className="w-4 h-4" />
                      <span>سجلات جديدة سيتم إنشاؤها وإضافتها للنظام ({excelAuditResult.toInsert.length}):</span>
                    </div>

                    <div className="space-y-2">
                      {excelAuditResult.toInsert.slice(0, 50).map((newItem: any, nIdx: number) => (
                        <div
                          key={`ins_${nIdx}`}
                          className="p-3 bg-emerald-500/5 dark:bg-emerald-950/20 rounded-xl border border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                              جديد
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              أمر إداري: {newItem.orderNumber || newItem.adminOrderNumber || '—'}
                            </span>
                            {newItem.orderDate && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                في {newItem.orderDate}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 max-w-sm truncate">
                            {newItem.name || newItem.subject || '—'}
                          </div>
                          <div className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300">
                            {newItem.permanentTitle || newItem.monthSection || 'لجنة تحقيقية'}
                          </div>
                        </div>
                      ))}
                      {excelAuditResult.toInsert.length > 50 && (
                        <div className="text-center text-xs font-bold text-slate-400 py-1">
                          والمزيد من السجلات الجديدة ({excelAuditResult.toInsert.length - 50} سجل إضافي)...
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* حالة عدم وجود أي تغييرات */}
                {(!excelAuditResult.diffList || excelAuditResult.diffList.length === 0) &&
                  (!excelAuditResult.toInsert || excelAuditResult.toInsert.length === 0) && (
                    <div className="p-8 text-center bg-cyan-50 dark:bg-cyan-950/20 rounded-2xl border border-cyan-200 dark:border-cyan-800 space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-cyan-600 dark:text-cyan-400 mx-auto" />
                      <h4 className="text-sm font-black text-cyan-900 dark:text-cyan-200">
                        بيانات الملف متطابقة بالكامل مع النظام
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        تمت مطابقة جميع سجلات الملف ولم يتم العثور على أي فروقات أو سجلات جديدة بحاجة للإضافة.
                      </p>
                    </div>
                  )}
              </div>

              {/* أزرار الإجراءات في أسفل النافذة */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAuditDiffModal(false);
                    setExcelAuditResult(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
                >
                  إلغاء الأمر
                </button>

                <button
                  type="button"
                  onClick={handleApplyAuditChanges}
                  disabled={
                    isSyncingSeed ||
                    ((!excelAuditResult.diffList || excelAuditResult.diffList.length === 0) &&
                      (!excelAuditResult.toInsert || excelAuditResult.toInsert.length === 0))
                  }
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSyncingSeed ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    اعتماد وتطبيق التحديثات وحفظها في النظام (
                    {(excelAuditResult.diffList?.length || 0) + (excelAuditResult.toInsert?.length || 0)} عملية)
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
      </AnimatePresence>
    </>
  );
}
