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

export default function PermanentCommitteeModals({ ctx }: { ctx: any }) {
  const {
    canEditComms,
    divisionBranches,
    divisionName,
    editingPermanentGroup,
    handleSaveCaseToPermCommittee,
    handleSaveNewPermanentCommittee,
    handleSavePermanentCommittee,
    handleSaveTrainStage,
    isDivisionView,
    isUserRestrictedToEntity,
    normDivisionScope,
    permanentCommitteesList,
    savingStage,
    selectedPermanentKey,
    setEditingPermanentGroup,
    setShowAddCaseToPermModal,
    setShowAddPermanentModal,
    setTargetPermKeyForCase,
    setTrainStageEditModal,
    showAddCaseToPermModal,
    showAddPermanentModal,
    targetPermKeyForCase,
    trainStageEditModal,
    userExternalEntity,
  } = ctx;

  return (
    <>
      <AnimatePresence>
        {/* نافذة تشكيل وإضافة لجنة دائمية جديدة (New Permanent Committee Modal) */}
        {/* ========================================================================= */}
        {showAddPermanentModal && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-2xl shadow-lg shadow-cyan-600/20">
                    <Building className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      تشكيل وإضافة لجنة تحقيقية دائمية جديدة
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      إنشاء تبويب مستقل وخاص باللجنة وقضاياها التابعة
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAddPermanentModal(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveNewPermanentCommittee} className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    عنوان أو اسم اللجنة الدائمية <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="permTitle"
                    required
                    placeholder="مثال: دائمية سابعة نزاهة أو لجنة خاصة بالتحقيقات المالية..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم الأمر الإداري بتشكيلها
                    </label>
                    <input
                      type="text"
                      name="permOrderNo"
                      placeholder="مثال: 450"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      تاريخ الأمر الإداري
                    </label>
                    <input
                      type="text"
                      name="permOrderDate"
                      placeholder="مثال: 2026/02/10"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    رئيس اللجنة الدائمية
                  </label>
                  <input
                    type="text"
                    name="permHeadName"
                    placeholder="اسم رئيس اللجنة الدائمية"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    أعضاء اللجنة والتشكيل
                  </label>
                  <input
                    type="text"
                    name="permMembers"
                    placeholder="أسماء الأعضاء والصفات التشكيلية..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    الهيأة أو الجهة المعنية (المقر أو الفرع)
                  </label>
                  {isUserRestrictedToEntity ? (
                    <>
                      <input
                        type="text"
                        name="permEntity"
                        value={userExternalEntity}
                        readOnly
                        className="w-full px-3.5 py-2.5 rounded-xl border border-cyan-500 bg-slate-100 dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 font-black text-xs cursor-not-allowed"
                      />
                      <p className="text-[10px] text-cyan-600 dark:text-cyan-400 mt-1 font-bold">
                        تم تثبيت الجهة تلقائياً بحسب حسابكم ({userExternalEntity}) لتوثيق اللجنة الدائمية ضمن فرعكم أصولياً.
                      </p>
                    </>
                  ) : isDivisionView && normDivisionScope !== 'logistics' && divisionBranches.length > 0 ? (
                    <>
                      <select
                        name="permEntity"
                        required
                        defaultValue={divisionBranches[0].startsWith('فرع') ? divisionBranches[0] : `فرع ${divisionBranches[0]}`}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      >
                        {divisionBranches.map((b: any, idx: any) => {
                          const bName = b.startsWith('فرع') ? b : `فرع ${b}`;
                          return <option key={idx} value={bName}>{bName}</option>;
                        })}
                        <option value={divisionName || 'الشعبة'}>{divisionName || 'الشعبة'}</option>
                      </select>
                      <p className="text-[10px] text-slate-400 mt-1 font-medium">
                        حدد الفرع التابع للشعبة الذي تتشكل اللجنة الدائمية وتنعقد قضاياه ضمنه أصولياً.
                      </p>
                    </>
                  ) : (
                    <input
                      type="text"
                      name="permEntity"
                      defaultValue="مقر الشركة / بغداد"
                      placeholder="مقر الشركة / هيأة النقل / فرع..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddPermanentModal(false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs shadow-md shadow-cyan-600/30 flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>تشكيل اللجنة وإنشاء التبويب</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة إضافة قضية / محور تحقيقي إلى لجنة دائمية (Add Case to Perm Modal) */}
        {/* ========================================================================= */}
        {showAddCaseToPermModal && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-emerald-600 to-teal-600 text-white rounded-2xl shadow-lg shadow-emerald-600/20">
                    <Scale className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      إضافة قضية / محور تحقيقي للجنة دائمية
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      تسجيل قضية جديدة وربطها باللجنة الدائمية المختارة ومتابعة إجراءاتها
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAddCaseToPermModal(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveCaseToPermCommittee} className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    اللجنة التحقيقية الدائمية المعنية <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="targetPermKey"
                    value={
                      permanentCommitteesList.some((p: any) => p.key === targetPermKeyForCase)
                        ? targetPermKeyForCase
                        : (permanentCommitteesList.some((p: any) => p.key === selectedPermanentKey)
                            ? selectedPermanentKey
                            : (permanentCommitteesList[0]?.key || ''))
                    }
                    onChange={(e) => setTargetPermKeyForCase(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {permanentCommitteesList.map((perm: any) => (
                      <option key={perm.key} value={perm.key}>
                        {perm.title} ({perm.cases.length} قضية مسجلة)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    موضوع القضية والمحور التحقيقي <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    name="caseSubject"
                    required
                    rows={3}
                    placeholder="تفاصيل موضوع القضية والمحور التحقيقي..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم الأمر / كتاب الإحالة
                    </label>
                    <input
                      type="text"
                      name="caseOrderNo"
                      placeholder="مثال: 120"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      تاريخ الإحالة / الأمر
                    </label>
                    <input
                      type="text"
                      name="caseOrderDate"
                      placeholder="مثال: 2026/02/15"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      الموقف الحالي
                    </label>
                    <select
                      name="caseStatus"
                      defaultValue="مستمر"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="مستمر">مستمر</option>
                      <option value="منجز">منجز</option>
                      <option value="متوقف">متوقف</option>
                      <option value="محال">محال</option>
                      <option value="ملغى">ملغى</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    إجراءاتنا (مذكرات واستفسارات المتابعة)
                  </label>
                  <textarea
                    name="followupInquiries"
                    rows={2}
                    placeholder="أي كتب أو مذكرات أو استفسارات تم توجيهها من قِبل المتابعة..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    إجابة رئيس اللجنة الدائمية والموقف الفعلي
                  </label>
                  <textarea
                    name="headResponse"
                    rows={2}
                    placeholder="آخر إجابة أو كتاب ورد من رئيس اللجنة..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    التوصيات والإجراءات القانونية
                  </label>
                  <textarea
                    name="legalRecs"
                    rows={2}
                    placeholder="التوصيات المتخذة أصولياً..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    ملاحظات المتابعة والتنسيق
                  </label>
                  <textarea
                    name="notes"
                    rows={2}
                    placeholder="أي ملاحظات إضافية للمتابعة اللوجستية..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddCaseToPermModal(false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-md shadow-emerald-600/30 flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>حفظ القضية وربطها باللجنة</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* نافذة تعديل بيانات ورئيس اللجنة التحقيقية الدائمية وتعميم التعديل */}
        {/* ========================================================================= */}
        {editingPermanentGroup && (
          <div className="fixed inset-0 z-[290] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-[#07110c] border border-amber-500/40 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <span className="p-3 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-2xl shadow-lg shadow-blue-600/20">
                    <Edit3 className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      تعديل بيانات ورئيس اللجنة التحقيقية الدائمية
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      تغيير اسم رئيس اللجنة، الأعضاء، أمر التشكيل، ومقر العمل مع تعميم التعديل على كافة القضايا
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPermanentGroup(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSavePermanentCommittee} className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    عنوان اللجنة التحقيقية الدائمية <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title"
                    required
                    defaultValue={editingPermanentGroup.title}
                    placeholder="مثال: دائمية ثانية (مقر الشركة)..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      اسم رئيس اللجنة <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="headName"
                      required
                      defaultValue={editingPermanentGroup.headName}
                      placeholder="اسم رئيس اللجنة..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      مقر العمل / الهيأة أو الفرع
                    </label>
                    <input
                      type="text"
                      name="entity"
                      defaultValue={editingPermanentGroup.entity}
                      placeholder="مثال: مقر الشركة / بغداد أو هيأة النقل..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                    أسماء رئيس وأعضاء اللجنة والتفاصيل
                  </label>
                  <textarea
                    name="members"
                    rows={2}
                    defaultValue={editingPermanentGroup.members}
                    placeholder="مثال: انتصار جابر حبيب / الهيأة القانونية / ر. اللجنة..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم أمر التشكيل
                    </label>
                    <input
                      type="text"
                      name="orderNo"
                      defaultValue={editingPermanentGroup.orderNo}
                      placeholder="مثال: 2830"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                      تاريخ أمر التشكيل
                    </label>
                    <input
                      type="text"
                      name="orderDate"
                      defaultValue={editingPermanentGroup.orderDate}
                      placeholder="مثال: 26/1/2026 أو 15/5/2027"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* خيار تعميم التعديل على كافة القضايا */}
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="syncAllCases"
                    name="syncAllCases"
                    defaultChecked={true}
                    className="mt-0.5 w-4 h-4 rounded accent-amber-500 cursor-pointer"
                  />
                  <label htmlFor="syncAllCases" className="text-xs text-slate-700 dark:text-slate-200 font-bold cursor-pointer">
                    تعميم وتحديث بيانات رئيس اللجنة وأمر التشكيل فوراً على كافة القضايا المسجلة تحت هذه اللجنة في قاعدة البيانات
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal mt-0.5">
                      عند التفعيل، سيتم تحديث اسم رئيس اللجنة، الهيأة، وأمر التشكيل لجميع القضايا لتبقى متطابقة رسمياً في الجداول والتقارير.
                    </span>
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPermanentGroup(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-black shadow-lg shadow-amber-600/30 flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>حفظ وتعميم التعديلات</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {canEditComms && trainStageEditModal && (() => {
          const c = trainStageEditModal.committee;
          const sid = trainStageEditModal.stageId;
          const inputCls = 'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-white';
          const labelCls = 'block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1';
          return (
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 print:hidden">
              <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-800 dark:text-white">
                    تحديث المرحلة {sid}: {trainStageEditModal.stageTitle}
                  </h3>
                  <button type="button" onClick={() => setTrainStageEditModal(null)} className="p-2 text-slate-400 hover:text-rose-500">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form onSubmit={handleSaveTrainStage} className="p-4 space-y-3" dir="rtl">
                  {sid === 1 && (
                    <>
                      <div><label className={labelCls}>رقم الأمر الإداري</label><input name="stageOrderNo" defaultValue={c.orderNumber || c.adminOrderNumber || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>تاريخ الأمر</label><input name="stageOrderDate" defaultValue={c.orderDate || c.adminOrderDate || ''} className={inputCls} /></div>
                    </>
                  )}
                  {sid === 2 && (
                    <div><label className={labelCls}>إجراءات ومخاطبات الشعبة</label><textarea name="stageFollowup" rows={4} defaultValue={c.followupInquiries || ''} className={inputCls} /></div>
                  )}
                  {sid === 3 && (
                    <div><label className={labelCls}>إجابة رئيس اللجنة</label><textarea name="stageResponse" rows={4} defaultValue={c.headResponse || ''} className={inputCls} /></div>
                  )}
                  {sid === 4 && (
                    <div><label className={labelCls}>التوصيات المرفوعة إلى القانونية</label><textarea name="stageLegalRecs" rows={4} defaultValue={c.legalRecommendations || ''} className={inputCls} /></div>
                  )}
                  {sid === 5 && (
                    <>
                      <div><label className={labelCls}>رقم المصادقة</label><input name="stageApprovalNo" defaultValue={c.approvalNumber || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>تاريخ المصادقة</label><input name="stageApprovalDate" defaultValue={c.approvalDate || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>نص المصادقة</label><input name="stageDgApproval" defaultValue={c.dgApproval || ''} className={inputCls} /></div>
                    </>
                  )}
                  {sid === 6 && (
                    <>
                      <div>
                        <label className={labelCls}>حالة القضية</label>
                        <select name="stageStatus" defaultValue={c.status || 'منجز'} className={inputCls}>
                          <option value="مستمر">مستمر</option>
                          <option value="مصادق عليها">مصادق عليها</option>
                          <option value="منجز">منجز</option>
                        </select>
                      </div>
                      <div><label className={labelCls}>الأمر الإداري بالتوصيات</label><input name="stageOrderIssued" defaultValue={c.orderIssued || ''} className={inputCls} /></div>
                      <div><label className={labelCls}>ملاحظات</label><textarea name="stageNotes" rows={2} defaultValue={c.notes || ''} className={inputCls} /></div>
                    </>
                  )}
                  <div><label className={labelCls}>ملاحظة إضافية للسجل (اختياري)</label><input name="stageActionNote" className={inputCls} /></div>
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                    <button type="button" onClick={() => setTrainStageEditModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300">إلغاء</button>
                    <button type="submit" disabled={savingStage} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
                      <Save className="w-4 h-4" />
                      <span>{savingStage ? 'جارٍ الحفظ...' : 'حفظ'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

    </>
  );
}
