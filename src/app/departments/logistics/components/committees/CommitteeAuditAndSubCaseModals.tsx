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

export default function CommitteeAuditAndSubCaseModals({ ctx }: { ctx: any }) {
  const {
    canEditComms,
    editingSubCase,
    filteredCommittees,
    handleSaveSubCase,
    setEditingSubCase,
    setShowAuditModal,
    setSubCaseModalCommittee,
    showAuditModal,
    subCaseModalCommittee,
  } = ctx;

  return (
    <>
      {/* نافذة تقرير الرقابة المالية الرسمي (8 حقول) مع شهر التوقيع التلقائي */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showAuditModal && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-md shadow-indigo-600/30">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                      مذكرة إعداد موقف - اللجان التحقيقية
                    </h3>
                    <p className="text-xs text-slate-500 font-bold">
                      كتاب رسمي موجه إلى هيأة الشؤون المالية بموجب الـ 8 أعمدة الخاصة بديوان الرقابة المالية
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => exportOfficialAuditDocx(filteredCommittees)}
                    className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-blue-700/20 active:scale-95"
                    title="تحميل الكتاب الرسمي بصيغة Word (.docx) مع شهر التوقيع المحدث تلقائياً"
                  >
                    <FileText className="w-4 h-4" />
                    تحميل Word (.docx)
                  </button>
                  <button
                    onClick={() => exportFinancialAuditXlsx(filteredCommittees)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                    title="تصدير جدول الـ 8 أعمدة بصيغة إكسل"
                  >
                    <Download className="w-4 h-4" />
                    تصدير إكسل
                  </button>
                  <button
                    onClick={() => printFinancialAuditReport(filteredCommittees)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/20 active:scale-95"
                    title="معاينة وطباعة الكتاب الرسمي"
                  >
                    <Printer className="w-4 h-4" />
                    طباعة الكتاب الرسمي
                  </button>
                  <button
                    onClick={() => setShowAuditModal(false)}
                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* محتوى الكتاب الرسمي المطابق 100% للملف المعتمد */}
              <div className="p-6 sm:p-8 overflow-y-auto custom-scrollbar space-y-6 bg-white text-slate-900 font-sans" dir="rtl">
                {/* 1. Official Top Header (الترويسة الرسمية واللوغو) - 3 columns */}
                <div className="w-full flex justify-between items-center border-b-2 border-slate-800 pb-3 mb-5">
                  <div className="w-[35%] text-right font-black text-xs sm:text-sm text-slate-900 leading-relaxed">
                    <div>وزارة النفط</div>
                    <div>شركة توزيع المنتجات النفطية</div>
                    <div>قسم التنسيق والمتابعة المركزي</div>
                  </div>

                  <div className="w-[30%] flex justify-center items-center">
                    <img 
                      src={OPDC_LOGO_DATA_URL} 
                      alt="شعار شركة توزيع المنتجات النفطية" 
                      style={{ width: '70px', height: '70px', objectFit: 'contain' }}
                      className="mx-auto" 
                    />
                  </div>

                  <div className="w-[35%] text-left font-black text-xs sm:text-sm text-slate-900 leading-relaxed">
                    <div>العدد: </div>
                    <div>التاريخ: &nbsp;&nbsp;&nbsp;&nbsp; / &nbsp;&nbsp;&nbsp;&nbsp; / {new Date().getFullYear()}</div>
                  </div>
                </div>

                {/* 2. Addressee, Subject & Salutation */}
                <div className="text-center font-black text-base sm:text-lg text-slate-900 mb-1.5">
                  السيد المدير العام المحترم
                </div>

                <div className="text-center font-black text-sm sm:text-base text-slate-900 mb-4">
                  <span className="border-b-2 border-slate-900 pb-1 px-4 inline-block">
                    م/ موقف اللجان التحقيقية والقضايا الإدارية
                  </span>
                </div>

                <div className="text-right font-black text-sm sm:text-base text-slate-900 mb-2">
                  تحية طيبة..
                </div>

                <div className="text-xs sm:text-sm font-semibold leading-relaxed text-justify text-slate-900 mb-3">
                  نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية في شركتنا وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:
                </div>

                {/* شريط الإحصائيات الموجز */}
                <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-300 p-2.5 rounded-lg text-xs font-bold text-slate-800 mb-3">
                  <div><strong>إجمالي اللجان والقضايا:</strong> {filteredCommittees.length}</div>
                  <div><strong>المنجزة:</strong> <span className="text-emerald-700">{filteredCommittees.filter((c: any) => (c.status || '').includes('منجز')).length}</span></div>
                  <div><strong>قيد الإجراء:</strong> <span className="text-amber-700">{filteredCommittees.filter((c: any) => !(c.status || '').includes('منجز') && !(c.status || '').includes('ملغ')).length}</span></div>
                  <div><strong>متأخرة:</strong> <span className="text-rose-700">{filteredCommittees.filter((c: any) => (c.status || '').includes('متأخر') || (c.status || '').includes('متاخر')).length}</span></div>
                  <div><strong>لجان وقضايا النزاهة:</strong> {filteredCommittees.filter((c: any) => (c.type || '').includes('نزاهة') || (c.subject || '').includes('نزاهة')).length}</div>
                  <div><strong>قيد المصادقة:</strong> {filteredCommittees.filter((c: any) => (c.status || '').includes('مصادقة') || (c.dgApproval || '').includes('انتظار')).length}</div>
                </div>

                <table className="w-full text-xs border-collapse border border-black text-right">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-black">
                      <th className="border border-black p-2 text-center w-8">ت</th>
                      <th className="border border-black p-2 w-48">اسم اللجنة</th>
                      <th className="border border-black p-2 w-28 text-center">رقم وتاريخ أمر تشكيلها</th>
                      <th className="border border-black p-2 w-24 text-center">نوع اللجنة (تحقيقية / تدقيقية)</th>
                      <th className="border border-black p-2">موضوع اللجنة (المهام المكلفة بها)</th>
                      <th className="border border-black p-2 w-24 text-center">حالة اللجنة (منجزة/مستمرة/متأخرة)</th>
                      <th className="border border-black p-2 w-24 text-center">تاريخ تقرير انجاز عمل اللجنة</th>
                      <th className="border border-black p-2 w-28 text-center">أسباب التأخير</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCommittees.map((c: any, idx: any) => (
                      <tr key={idx} className="border border-black hover:bg-slate-50">
                        <td className="border border-black p-1.5 text-center font-bold">{c.seq || idx + 1}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.headAndMembers || '-'}</td>
                        <td className="border border-black p-1.5 text-center font-mono">{c.adminOrderNumberAndDate || '-'}</td>
                        <td className="border border-black p-1.5 text-center">{c.type || 'تحقيقية'}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.subject || c.name || '-'}</td>
                        <td className={`border border-black p-1.5 text-center font-black ${
                          (c.status || '').includes('منجز') ? 'text-emerald-700' : (c.status || '').includes('متأخر') ? 'text-rose-700' : 'text-amber-800'
                        }`}>
                          {c.status || 'مستمر'}
                        </td>
                        <td className="border border-black p-1.5 text-center font-mono">{c.completionReportDate || '-'}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.delayReasons || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Closing Line */}
                <div className="text-center font-black text-sm sm:text-base text-slate-900 mt-4 mb-3">
                  للتفضل بالاطلاع.... مع وافر الاحترام.
                </div>

                {/* 3. Attachments & Department Director Signature Block */}
                <div className="w-full flex justify-between items-start mt-6 mb-7">
                  <div className="text-right font-black text-xs sm:text-sm text-slate-900">
                    المرفقات: موقف تفصيلي
                  </div>

                  <div className="flex justify-start">
                    <div className="w-60 text-center font-black text-slate-900">
                      <div className="text-sm sm:text-base">علي صباح حسن</div>
                      <div className="text-xs sm:text-sm text-slate-800 mt-0.5">مدير قسم التنسيق والمتابعة المركزي</div>
                      <div className="text-xs font-bold text-slate-600 mt-1">
                        &nbsp;&nbsp;&nbsp;&nbsp; / {String(new Date().getMonth() + 1).padStart(2, '0')} / {new Date().getFullYear()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Fixed Official Footer (نسخة منه الى:) */}
                <div className="border-t border-slate-300 pt-2.5 text-right text-xs leading-relaxed text-slate-800 space-y-1">
                  <div className="font-black text-slate-900">نسخة منه الى:</div>
                  <div>- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.</div>
                  <div>- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا</div>
                  <div>- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا</div>
                  <div>- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا</div>
                  <div>- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا</div>
                  <div>- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً</div>
                  <div>- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً</div>
                </div>

                <div className="pt-3 border-t-2 border-black flex justify-between items-center text-[10px] sm:text-[11px] font-bold text-slate-700">
                  <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision Date : {new Date().getFullYear()}</div>
                  <div>شعبة المتابعة اللوجستية / قسم التنسيق والمتابعة المركزي</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة / تعديل قضية مشتقة تابعة للجنة (SubCase Modal) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {canEditComms && subCaseModalCommittee && (
          <div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-emerald-600 text-white rounded-2xl shadow-md shadow-emerald-600/30">
                    <PlusCircle className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                      {editingSubCase ? 'تعديل قضية مشتقة' : 'إضافة قضية خاصة / مشتقة تابعة للجنة'}
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      اللجنة: {subCaseModalCommittee.name || subCaseModalCommittee.adminOrderNumberAndDate}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubCaseModalCommittee(null);
                    setEditingSubCase(null);
                  }}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSubCase} className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">
                    موضوع القضية المشتقة والمهام المكلفة بها <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    name="caseSubject"
                    required
                    rows={3}
                    defaultValue={editingSubCase?.subject || ''}
                    placeholder="بيان موضوع القضية أو المخالفة أو الملف المحال لهذه اللجنة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رقم كتاب / مذكرة الإحالة</label>
                    <input
                      type="text"
                      name="caseNumber"
                      defaultValue={editingSubCase?.caseNumber || ''}
                      placeholder="مثال: مذكرة 439 أو كتاب 28723"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ الإحالة</label>
                    <input
                      type="text"
                      name="caseDate"
                      defaultValue={editingSubCase?.caseDate || ''}
                      placeholder="مثال: 15/5/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة القضية</label>
                    <select
                      name="caseStatus"
                      defaultValue={editingSubCase?.status || 'مستمرة'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="مستمرة">مستمرة (قيد التحقيق)</option>
                      <option value="منجزة">منجزة (تم رفع التوصيات)</option>
                      <option value="متأخرة">متأخرة</option>
                      <option value="قيد المصادقة">قيد المصادقة</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">الجهة المعنية / المحال منها</label>
                    <input
                      type="text"
                      name="caseEntity"
                      defaultValue={editingSubCase?.entity || subCaseModalCommittee.workplace || ''}
                      placeholder="مثال: هيأة التفتيش / هيأة النزاهة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">إجراءات المتابعة والاستفسارات</label>
                  <textarea
                    name="caseFollowup"
                    rows={2}
                    defaultValue={editingSubCase?.followup || ''}
                    placeholder="رقم وتاريخ مذكرات التأكيد أو الاستفسارات الموجهة للجنة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة بخصوص هذه القضية</label>
                  <textarea
                    name="caseResponse"
                    rows={2}
                    defaultValue={editingSubCase?.response || ''}
                    placeholder="إجابة رئيس اللجنة وتاريخ رفع التوصيات أو الإنجاز..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</label>
                    <input
                      type="text"
                      name="caseHeadAndMembers"
                      defaultValue={editingSubCase?.headAndMembers || subCaseModalCommittee.headAndMembers || ''}
                      placeholder="رئيس اللجنة والأعضاء المكلفين بهذه القضية..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات للقانونية</label>
                    <input
                      type="text"
                      name="caseLegalRecommendations"
                      defaultValue={editingSubCase?.legalRecommendations || ''}
                      placeholder="مثال: تم الرفع برقم 102 في 30/7/2026..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">مصادقة المدير العام</label>
                    <input
                      type="text"
                      name="caseDgApproval"
                      defaultValue={editingSubCase?.dgApproval || ''}
                      placeholder="مثال: تمت المصادقة بتاريخ..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير إنجاز القضية</label>
                    <input
                      type="text"
                      name="caseCompletionDate"
                      defaultValue={editingSubCase?.completionDate || ''}
                      placeholder="مثال: 20/6/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">أسباب التأخير / ملاحظات إضافية</label>
                  <textarea
                    name="caseDelayReasons"
                    rows={2}
                    defaultValue={editingSubCase?.delayReasons || editingSubCase?.notes || ''}
                    placeholder="بيان أسباب التأخير أو أية ملاحظات تفصيلية أخرى..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSubCaseModalCommittee(null);
                      setEditingSubCase(null);
                    }}
                    className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-8 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs shadow-lg shadow-emerald-600/20"
                  >
                    {editingSubCase ? 'حفظ التعديلات' : 'إدراج القضية المشتقة'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
    </>
  );
}
