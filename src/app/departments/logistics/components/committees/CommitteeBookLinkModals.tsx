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

export default function CommitteeBookLinkModals({ ctx }: { ctx: any }) {
  const {
    linkAttLoading,
    linkAttModal,
    linkAttQuery,
    linkAttResults,
    linkAttSaving,
    previewOrderAttachment,
    saveCommitteeAttachmentOverride,
    setLinkAttModal,
    setLinkAttQuery,
    setPreviewOrderAttachment,
  } = ctx;

  return (
    <>
      {/* نافذة تعديل / تغيير / إلغاء ربط الكتاب المرفق للجنة (بدون زيادة مساحة) */}
      {linkAttModal && (
        <div
          className="fixed inset-0 z-[360] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
          onClick={() => setLinkAttModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-[#0d1f17] border border-emerald-500/40 text-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-700/80 flex items-center justify-between bg-slate-900/90">
              <div className="min-w-0">
                <h4 className="text-sm font-black flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-400" />
                  <span>تعديل / ربط الكتاب المرفق</span>
                </h4>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{linkAttModal.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setLinkAttModal(null)}
                className="p-1.5 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 border-b border-slate-800">
              <div className="text-[11px] text-emerald-300/90 font-bold bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2">
                يتم الربط مباشرةً بالنسخة الأصلية في البريد الوارد أو الصادر أو الأرشيف دون نسخ الملف (0 بايت مساحة إضافية).
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={linkAttQuery}
                  onChange={(e) => setLinkAttQuery(e.target.value)}
                  placeholder="ابحث برقم الكتاب المفرد، الموضوع، الجهة، أو رئيس اللجنة..."
                  className="w-full h-10 pr-9 pl-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {linkAttLoading ? (
                <div className="py-10 text-center text-xs text-slate-400 font-bold">جاري البحث في البريد والأرشيف...</div>
              ) : linkAttResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 font-bold">
                  لا توجد كتب مطابقة. جرّب البحث برقم مختلف أو جزء من الموضوع.
                </div>
              ) : (
                linkAttResults.map((r: any) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-xl bg-slate-900/70 hover:bg-emerald-950/40 border border-slate-800 hover:border-emerald-500/40 flex items-center justify-between gap-3 transition-all"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${r.type === 'outgoing' ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'}`}>
                          {r.label}
                        </span>
                        <span className="font-mono font-black text-cyan-300">{r.bookNo || 'بدون رقم'}</span>
                        {r.bookDate && <span className="text-[10px] text-slate-400" dir="ltr">{r.bookDate}</span>}
                      </div>
                      <div className="text-xs font-bold text-slate-200 truncate mt-1">{r.subject || r.fileName}</div>
                      {r.party && <div className="text-[10px] text-slate-400 truncate">{r.party}</div>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewOrderAttachment({
                          url: r.url,
                          downloadUrl: r.downloadUrl,
                          label: r.label,
                          bookNo: r.bookNo,
                          subject: r.subject,
                          bookDate: r.bookDate,
                          fileName: r.fileName,
                        })}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="معاينة قبل الربط"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={linkAttSaving}
                        onClick={() => saveCommitteeAttachmentOverride(r)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black"
                      >
                        ربط هذا الكتاب
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={linkAttSaving}
                  onClick={() => saveCommitteeAttachmentOverride({ none: true })}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold"
                >
                  إلغاء ربط المرفق
                </button>
                <button
                  type="button"
                  disabled={linkAttSaving}
                  onClick={() => saveCommitteeAttachmentOverride(null)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-bold"
                >
                  إعادة الربط التلقائي
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLinkAttModal(null)}
                className="px-4 py-1.5 rounded-xl border border-slate-600 text-slate-300 text-xs font-bold hover:bg-slate-800"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة معاينة مرفق الأمر الإداري المربوط تلقائياً من البريد الوارد/الصادر/الأرشيف */}
      {previewOrderAttachment && (
        <div
          className="fixed inset-0 z-[380] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
          onClick={() => setPreviewOrderAttachment(null)}
        >
          <div
            className="w-full max-w-5xl h-[90vh] rounded-2xl bg-[#0d1f17] border border-emerald-500/40 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 text-white">
              <div className="min-w-0">
                <div className="text-sm font-black truncate">
                  {previewOrderAttachment.label} — رقم ({previewOrderAttachment.bookNo})
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {previewOrderAttachment.subject || previewOrderAttachment.fileName || ''} {previewOrderAttachment.bookDate ? `• ${previewOrderAttachment.bookDate}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewOrderAttachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" /> فتح بنافذة جديدة
                </a>
                <a
                  href={previewOrderAttachment.downloadUrl}
                  download
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> تحميل PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewOrderAttachment(null)}
                  className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={previewOrderAttachment.url}
              className="flex-1 w-full bg-white"
              title={`مرفق ${previewOrderAttachment.bookNo}`}
            />
          </div>
        </div>
      )}
    </>
  );
}
