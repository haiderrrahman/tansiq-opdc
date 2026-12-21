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

export default function CommitteeFormModal({ ctx }: { ctx: any }) {
  const {
    CANONICAL_PERM_KEY_SET,
    allCommittees,
    canEditComms,
    currentDataEntrantName,
    dbUser,
    divisionBranches,
    editingItem,
    executeDeleteCommitteeItem,
    formCommitteeType,
    getNormalizedTempHeadKey,
    isDivisionView,
    isPermanentCommitteeItem,
    isUserRestrictedToEntity,
    loadingLogisticsMails,
    logisticsIncomingMails,
    logisticsMailSearch,
    matchesUserEntity,
    normalizeTempOrderDateKey,
    normalizeTempOrderNoKey,
    notifyCommitteeAction,
    permanentCommitteesList,
    permanentConfigs,
    selectedLogisticsMailId,
    selectedMonthSection,
    selectedPermanentKey,
    selectedYear,
    setCommitteesViewMode,
    setEditingItem,
    setFirestoreCommittees,
    setFormCommitteeType,
    setLogisticsMailSearch,
    setPermanentConfigs,
    setSelectedLogisticsMailId,
    setSelectedMonthSection,
    setSelectedPermanentKey,
    setSelectedYear,
    setShowCommitteeForm,
    setSmartCategory,
    setTrainCommittee,
    showCommitteeForm,
    showToast,
    smartCategory,
    uniqueEntities,
    user,
    userExternalEntities,
    userExternalEntity,
  } = ctx;

  return (
    <>
      {/* نافذة إضافة / تعديل لجنة (كافة الأعمدة الـ 14) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showCommitteeForm && (() => {
          const isPermItem = formCommitteeType === 'دائمية' || formCommitteeType === 'تحقيقية دائمية';
          const editRefInfo = editingItem ? extractReferralInfo(editingItem) : { num: '', date: '' };

          return (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <Edit className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">
                      {editingItem
                        ? isPermItem
                          ? 'تعديل بيانات اللجنة / القضية الدائمية'
                          : 'تعديل بيانات اللجنة التحقيقية'
                        : isPermItem
                        ? 'إضافة لجنة / قضية ضمن اللجان الدائمية'
                        : 'إضافة لجنة ضمن اللجان التحقيقية'}
                    </h3>
                    <span className={`inline-flex items-center gap-1 mt-0.5 text-[11px] font-black px-2 py-0.5 rounded-full border ${
                      isPermItem
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
                        : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30'
                    }`}>
                      {isPermItem
                        ? '⚖️ ستُضاف وتُعتمد ضمن تبويب (اللجان التحقيقية الدائمية)'
                        : '📋 ستُضاف وتُعتمد ضمن تبويب (اللجان التحقيقية المؤقتة)'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCommitteeForm(false)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  if (!canEditComms) {
                    globalShowAlert('عذراً، صلاحيتك على وحدة اللجان التحقيقية هي (عرض فقط).', 'error');
                    return;
                  }
                  const form = e.target;
                  const formWorkplace = form.workplace?.value || (isUserRestrictedToEntity ? userExternalEntity : '');
                  const orderNum = form.orderNumber?.value?.trim() || '';
                  const orderDt = form.orderDate?.value?.trim() || '';
                  const combo = orderNum && orderDt ? `${orderNum} في ${orderDt}` : (orderNum || orderDt || '');

                  const { year: extYear, monthName: extMonth } = extractCommitteeYearAndMonth({
                    orderDate: orderDt,
                    adminOrderDate: orderDt,
                    adminOrderNumberAndDate: combo,
                  });

                  const formYear = form.orderYear?.value?.trim() || extYear || (selectedYear !== 'all' ? selectedYear : String(new Date().getFullYear()));
                  const formMonth = form.orderMonth?.value?.trim() || extMonth || '';
                  const formMonthSection = formMonth ? `شهر ${formMonth}` : (editingItem?.monthSection || (extMonth ? `شهر ${extMonth}` : ''));

                  const formEntrant = form.dataEntryName?.value?.trim() || currentDataEntrantName;
                  const selectedType = String(form.type?.value || formCommitteeType || 'تحقيقية').trim();
                  const chosenAsPermanent = selectedType === 'دائمية' || selectedType === 'تحقيقية دائمية';

                  const payload: any = {
                    seq: form.seq.value ? Number(form.seq.value) : allCommittees.length + 1,
                    name: form.name.value,
                    orderNumber: orderNum,
                    orderDate: orderDt,
                    adminOrderNumber: orderNum,
                    adminOrderDate: orderDt,
                    orderYear: formYear,
                    orderMonth: formMonth,
                    monthSection: formMonthSection,
                    adminOrderNumberAndDate: combo,
                    headName: form.headAndMembers.value ? form.headAndMembers.value.split('/')[0].trim() : '',
                    headAndMembers: form.headAndMembers.value,
                    type: chosenAsPermanent ? 'دائمية' : selectedType,
                    subject: form.subject.value,
                    workplace: formWorkplace,
                    ownerEntity: isUserRestrictedToEntity ? (formWorkplace || userExternalEntity) : ((editingItem as any)?.ownerEntity || formWorkplace),
                    enteredByEntity: isUserRestrictedToEntity ? (formWorkplace || userExternalEntity) : ((editingItem as any)?.enteredByRestrictedEntity ? (editingItem as any)?.enteredByEntity : ''),
                    enteredByRestrictedEntity: isUserRestrictedToEntity ? true : Boolean((editingItem as any)?.enteredByRestrictedEntity),
                    division: getDivisionKeyFromWorkplace(formWorkplace),
                    divisionName: DIVISION_BRANCH_MAP[getDivisionKeyFromWorkplace(formWorkplace)]?.divisionName || '',
                    status: form.status.value,
                    statusRaw: form.status.value,
                    _statusManuallyEdited: true,
                    _typeManuallySet: true,
                    legalRecommendations: form.legalRecommendations.value,
                    dgApproval: form.dgApproval.value,
                    orderIssued: form.orderIssued?.value || '',
                    completionReportDate: form.completionReportDate?.value || '',
                    delayReasons: form.delayReasons?.value || '',
                    followupInquiries: form.followupInquiries.value,
                    ourActions: form.followupInquiries.value,
                    headResponse: form.headResponse.value,
                    responses: form.headResponse.value,
                    notes: form.notes?.value || '',
                    subCases: editingItem?.subCases || [],
                    dataEntryName: formEntrant,
                    createdByName: editingItem?.createdByName || formEntrant,
                    createdBy: editingItem?.createdBy || user?.uid || formEntrant,
                    userId: editingItem?.userId || user?.uid || '',
                    userEmail: (editingItem as any)?.userEmail || user?.email || '',
                    updatedByName: currentDataEntrantName,
                    updatedAt: new Date().toISOString(),
                  };

                  let customPermConfigToSave: { key: string; configData: any } | null = null;

                  if (chosenAsPermanent) {
                    payload.referralNumber = orderNum;
                    payload.referralDate = orderDt;
                    payload.caseNumber = orderNum;
                    payload.caseDate = orderDt;
                    payload.orderNumber = orderNum;
                    payload.orderDate = orderDt;
                    payload.adminOrderNumber = orderNum;
                    payload.adminOrderDate = orderDt;
                    payload.adminOrderNumberAndDate = combo;
                    payload.isPermanent = true;
                    payload.isTemporary = false;
                    payload.category = 'permanent';
                    payload.categoryLabel = 'لجان تحقيقية دائمية';
                    payload.type = 'دائمية';

                    const rawTargetKey = form.targetPermanentKey?.value?.trim() || '';
                    let resolvedTargetKey = '';
                    if (rawTargetKey && rawTargetKey !== '__by_committee_name__') {
                      const rawCfg = permanentConfigs[rawTargetKey];
                      const rawBr = parseBranchPermKey(rawTargetKey);
                      const rawTargetEnt = rawBr?.entity || (rawCfg?.entity && rawCfg.entity !== '-' ? rawCfg.entity : '');
                      if (isUserRestrictedToEntity && rawTargetEnt && isRealBranchEntity(rawTargetEnt) && !matchesUserEntity(rawTargetEnt)) {
                        return globalShowAlert('هذه اللجنة الدائمية تابعة لفرع آخر ولا يمكن إدراج القضية ضمنها.', 'error');
                      }
                      if (
                        isUserRestrictedToEntity &&
                        !isHqEntity(formWorkplace) &&
                        PERM_COMMITTEE_DEFINITIONS.some((d) => d.key === rawTargetKey && d.key !== 'perm_shortage_basra')
                      ) {
                        resolvedTargetKey = makeBranchPermKey(formWorkplace, rawTargetKey);
                      } else {
                        resolvedTargetKey = rawTargetKey;
                      }
                    } else if (editingItem?.permanentKey && !rawTargetKey) {
                      resolvedTargetKey = editingItem.permanentKey;
                    } else {
                      const cleanNameSlug = String(payload.name || payload.subject || 'لجنة_دائمية')
                        .trim()
                        .replace(/[\s/\\.]+/g, '_')
                        .replace(/_+/g, '_')
                        .slice(0, 48);
                      const cleanEntSlug = String(formWorkplace || userExternalEntity || 'عام')
                        .trim()
                        .replace(/[\s/\\.]+/g, '_')
                        .replace(/_+/g, '_')
                        .slice(0, 30);
                      resolvedTargetKey = `perm_custom_${cleanEntSlug}_${cleanNameSlug}`;
                    }

                    const def = PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === resolvedTargetKey);
                    const cfg = permanentConfigs[resolvedTargetKey];
                    const isCustomByName = rawTargetKey === '__by_committee_name__' || (!def && !cfg);
                    const newTitle = isCustomByName
                      ? (payload.name || cfg?.title || def?.title || `لجنة تحقيقية دائمية - ${formWorkplace || ''}`)
                      : (cfg?.title || getCanonicalPermanentTitle(resolvedTargetKey) || def?.title || payload.name || editingItem?.permanentTitle || 'لجنة تحقيقية دائمية');
                    const newSheet = isCustomByName
                      ? newTitle
                      : ((cfg as any)?.sheetName || getCanonicalPermanentSheet(resolvedTargetKey) || def?.sheetName || newTitle);

                    payload.permanentKey = resolvedTargetKey;
                    payload.permanentTitle = newTitle;
                    payload.sheetName = newSheet;
                    payload.isManuallyTransferred = true;
                    payload._manuallyAssignedPermKey = resolvedTargetKey;

                    // إذا كانت لجنة دائمية مخصصة جديدة غير مسجلة بعد في permanentConfigs، نثبت إعداداتها لتظهر بتبويبها فوراً (دون الكتابة فوق إعدادات لجنة قائمة عند تعديل قضية مفردة)
                    if (!CANONICAL_PERM_KEY_SET.has(resolvedTargetKey) && !cfg) {
                      const cfgData = {
                        key: resolvedTargetKey,
                        title: newTitle,
                        headName: payload.headName || '-',
                        members: payload.headAndMembers || '-',
                        orderNo: orderNum || '-',
                        orderDate: orderDt || '-',
                        entity: formWorkplace || userExternalEntity || '',
                        updatedAt: new Date().toISOString(),
                        updatedBy: currentDataEntrantName || user?.email || '',
                      };
                      customPermConfigToSave = { key: resolvedTargetKey, configData: cfgData };
                      setPermanentConfigs((prev: any) => {
                        const next = { ...prev, [resolvedTargetKey]: cfgData };
                        try {
                          localStorage.setItem('opdc_permanent_configs_v1', JSON.stringify(next));
                        } catch {}
                        return next;
                      });
                    } else if (editingItem?.permanentKey && editingItem.permanentKey !== resolvedTargetKey) {
                      // عند نقل القضية إلى لجنة دائمية مركزية أخرى، نحدّث اسم اللجنة وأعضاءها تلقائياً
                      payload.name = newTitle;
                      if (cfg?.headName && cfg.headName !== '-') payload.headName = cfg.headName;
                      if (cfg?.members && cfg.members !== '-') payload.headAndMembers = cfg.members;
                      if (cfg?.entity && cfg.entity !== '-') payload.workplace = cfg.entity;
                    }
                  } else {
                    // المستخدم اختار (تحقيقية) أو نوعاً مؤقتاً: تُدرج حصراً ضمن اللجان التحقيقية المؤقتة وتُفرّغ أي مفاتيح دائمية سابقة
                    payload.isPermanent = false;
                    payload.isTemporary = true;
                    payload.category = 'investigative';
                    payload.categoryLabel = 'أوامر إدارية تحقيقية';
                    payload.permanentKey = '';
                    payload.permanentTitle = '';
                    payload._manuallyAssignedPermKey = '';
                    payload.isManuallyTransferred = false;
                    payload.sheetName = 'الأوامر الإدارية (ورقة1)';
                  }

                    // في اللجان المؤقتة عند الإضافة اليدوية: إذا طابق (رقم الأمر الإداري + التاريخ + اسم رئيس اللجنة) لجنة مؤقتة قائمة،
                    // يُعد تكراراً وتُدمج معلوماته مع اللجنة القائمة بدلاً من إنشاء سجل مكرر؛ أما إذا اختلف رئيس اللجنة فتُضاف كلجنة مستقلة
                    let matchedTempDuplicate: CommitteeItem | null = null;
                    if (!editingItem && !chosenAsPermanent) {
                      const newOrdNo = normalizeTempOrderNoKey(payload);
                      const newOrdDt = normalizeTempOrderDateKey(payload.orderDate || payload.adminOrderDate || '');
                      const newHeadKey = getNormalizedTempHeadKey(payload);
                      if (newOrdNo && newHeadKey) {
                        matchedTempDuplicate =
                          allCommittees.find((c: any) => {
                            if (isPermanentCommitteeItem(c)) return false;
                            if (normalizeTempOrderNoKey(c) !== newOrdNo) return false;
                            const exDt = normalizeTempOrderDateKey(c.orderDate || c.adminOrderDate || '');
                            if (newOrdDt && exDt && newOrdDt !== exDt) return false;
                            return getNormalizedTempHeadKey(c) === newHeadKey;
                          }) || null;
                      }
                    }

                    if (matchedTempDuplicate) {
                      const mergeUniqueLines = (a?: string, b?: string) => {
                        const lines = [
                          ...String(a || '').split('\n').map((s) => s.trim()).filter(Boolean),
                          ...String(b || '').split('\n').map((s) => s.trim()).filter(Boolean),
                        ];
                        return Array.from(new Set(lines)).join('\n');
                      };
                      const existingSubs = Array.isArray(matchedTempDuplicate.subCases) ? [...matchedTempDuplicate.subCases] : [];
                      const incomingSubj = String(payload.subject || '').trim();
                      const existingSubj = String(matchedTempDuplicate.subject || '').trim();
                      if (incomingSubj && existingSubj && incomingSubj !== existingSubj && !existingSubs.some((sc) => String(sc.subject || '').trim() === incomingSubj)) {
                        existingSubs.push({
                          id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                          caseNumber: payload.orderNumber || matchedTempDuplicate.orderNumber || '',
                          caseDate: payload.orderDate || matchedTempDuplicate.orderDate || '',
                          subject: incomingSubj,
                          status: payload.status || 'مستمرة',
                          entity: payload.workplace || matchedTempDuplicate.workplace || '',
                          headAndMembers: payload.headAndMembers || matchedTempDuplicate.headAndMembers || '',
                          followup: payload.followupInquiries || '',
                          response: payload.headResponse || '',
                          legalRecommendations: payload.legalRecommendations || '',
                          dgApproval: payload.dgApproval || '',
                          notes: payload.notes || '',
                        });
                      }
                      payload.seq = matchedTempDuplicate.seq || payload.seq;
                      payload.name = matchedTempDuplicate.name || payload.name;
                      payload.subject = existingSubj || incomingSubj;
                      payload.headName = matchedTempDuplicate.headName && matchedTempDuplicate.headName !== '-' ? matchedTempDuplicate.headName : payload.headName;
                      payload.headAndMembers = mergeUniqueLines(matchedTempDuplicate.headAndMembers, payload.headAndMembers);
                      payload.followupInquiries = mergeUniqueLines(matchedTempDuplicate.followupInquiries || matchedTempDuplicate.ourActions, payload.followupInquiries);
                      payload.ourActions = payload.followupInquiries;
                      payload.headResponse = mergeUniqueLines(matchedTempDuplicate.headResponse || matchedTempDuplicate.responses, payload.headResponse);
                      payload.responses = payload.headResponse;
                      payload.legalRecommendations = mergeUniqueLines(matchedTempDuplicate.legalRecommendations, payload.legalRecommendations);
                      payload.dgApproval = mergeUniqueLines(matchedTempDuplicate.dgApproval, payload.dgApproval);
                      payload.orderIssued = mergeUniqueLines(matchedTempDuplicate.orderIssued, payload.orderIssued);
                      payload.completionReportDate = payload.completionReportDate || matchedTempDuplicate.completionReportDate || '';
                      payload.delayReasons = mergeUniqueLines(matchedTempDuplicate.delayReasons, payload.delayReasons);
                      payload.notes = mergeUniqueLines(matchedTempDuplicate.notes, payload.notes);
                      payload.workplace = payload.workplace || matchedTempDuplicate.workplace || '';
                      payload.subCases = existingSubs;
                      payload.subCasesCount = existingSubs.length;
                    }

                  try {
                    const effectiveBaseItem = editingItem || matchedTempDuplicate;
                    const oldFirestoreDocId = String((effectiveBaseItem as any)?.firestoreDocId || '').trim();
                    // عند التعديل على سجل موجود: نحدّث نفس مستند Firestore الفعلي (oldFirestoreDocId) ولا نحذفه أبداً لمنع اختفاء اللجنة بعد التعديل
                    const docId = oldFirestoreDocId || effectiveBaseItem?.id || doc(collection(db, 'committees')).id;
                    const rawSeedId = String((effectiveBaseItem as any)?.seedId || effectiveBaseItem?.id || docId).trim();
                    const seedId = chosenAsPermanent
                      ? (payload.permanentKey ? `comm_perm_${payload.permanentKey}_${docId}` : rawSeedId)
                      : (rawSeedId.startsWith('comm_perm_') ? docId : rawSeedId);
                    const mergedGroupIds: string[] = Array.isArray((effectiveBaseItem as any)?._mergedGroupIds)
                      ? (effectiveBaseItem as any)._mergedGroupIds
                      : [];

                    const isTransfer = Boolean(chosenAsPermanent && form.targetPermanentKey?.value && editingItem?.permanentKey && editingItem.permanentKey !== payload.permanentKey);

                    const fullItem: CommitteeItem = {
                      ...(effectiveBaseItem || {}),
                      ...payload,
                      ...(chosenAsPermanent && payload.permanentKey ? { _manuallyAssignedPermKey: payload.permanentKey, isManuallyTransferred: true } : {}),
                      id: docId,
                      seedId,
                      firestoreDocId: docId,
                    };

                    // 1. التحديث اللحظي الفوري للواجهة ومحرك الحالة (Optimistic UI) قبل أي طلب شبكة
                    setFirestoreCommittees((prev: any) => {
                      const next = [...prev];
                      const isUpdatingExisting = Boolean(editingItem || matchedTempDuplicate);
                      const idx = isUpdatingExisting
                        ? next.findIndex(
                            (p) => (p.id && docId && p.id === docId) ||
                                   (editingItem?.id && p.id === editingItem.id) ||
                                   (oldFirestoreDocId && ((p as any).firestoreDocId === oldFirestoreDocId || p.id === oldFirestoreDocId)) ||
                                   (editingItem && p.permanentKey && fullItem.permanentKey && p.permanentKey === fullItem.permanentKey && (
                                     (editingItem.name && p.name === editingItem.name) ||
                                     (editingItem.subject && p.subject === editingItem.subject)
                                   ))
                          )
                        : next.findIndex((p) => p.id && docId && p.id === docId);
                      if (idx !== -1) {
                        next[idx] = { ...next[idx], ...fullItem };
                      } else {
                        next.unshift(fullItem);
                      }
                      // إزالة أي نسخ مكررة قديمة بنفس المجموعة المدمجة
                      const filtered = next.filter((p, i) => {
                        if (i === (idx !== -1 ? idx : 0)) return true;
                        const pId = String(p.id || '').trim();
                        const pFsId = String((p as any).firestoreDocId || '').trim();
                        if (oldFirestoreDocId && oldFirestoreDocId !== docId && (pId === oldFirestoreDocId || pFsId === oldFirestoreDocId)) {
                          return false;
                        }
                        if (mergedGroupIds.length > 0 && pId !== docId && (mergedGroupIds.includes(pId) || (pFsId && mergedGroupIds.includes(pFsId)))) {
                          return false;
                        }
                        return true;
                      });
                      try {
                        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(filtered));
                      } catch {}
                      return filtered;
                    });

                    // التوجيه التلقائي الفوري إلى التبويب المطابق لاختيار المستخدم (دائمية -> اللجان الدائمية | تحقيقية -> اللجان التحقيقية)
                    if (chosenAsPermanent) {
                      setCommitteesViewMode('permanent');
                      setSelectedPermanentKey(payload.permanentKey || 'all');
                      if (smartCategory === 'investigative') setSmartCategory('all');
                    } else {
                      setCommitteesViewMode('investigative');
                      if (smartCategory === 'permanent') setSmartCategory('all');
                      if (selectedYear !== 'all' && selectedYear !== formYear) setSelectedYear('all');
                      if (selectedMonthSection !== 'all' && selectedMonthSection !== formMonth) setSelectedMonthSection('all');
                    }

                    const isEditCommittee = Boolean(editingItem);
                    setTrainCommittee((prev: any) => (prev && (prev.id === docId || prev.seq === fullItem.seq) ? { ...prev, ...fullItem } : prev));
                    setShowCommitteeForm(false);
                    setEditingItem(null);

                    // 2. الحفظ الفعلي في قاعدة البيانات والتأكد من الوصول قبل إظهار الإشعار الذكي
                    const [fsMainRes, apiMainRes] = await Promise.allSettled([
                      setDoc(doc(db, 'committees', docId), {
                        ...fullItem,
                        createdAt: editingItem?.createdAt || serverTimestamp(),
                        updatedAt: new Date().toISOString(),
                      }, { merge: true }),
                      fetch('/api/committees/save', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'save_item',
                          item: fullItem,
                          docId,
                          firestoreDocId: oldFirestoreDocId || docId,
                          seedId,
                        }),
                      }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
                      ...(customPermConfigToSave
                        ? [
                            setDoc(doc(db, 'permanent_committee_configs', customPermConfigToSave.key), customPermConfigToSave.configData, { merge: true }),
                            fetch('/api/committees/save', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'save_config', key: customPermConfigToSave.key, configData: customPermConfigToSave.configData }),
                            }),
                          ]
                        : []),
                    ]);

                    const bgOps: Promise<any>[] = [
                      addDoc(collection(db, `committees/${docId}/actions`), {
                        action: isEditCommittee ? 'تعديل بيانات اللجنة' : 'إضافة لجنة جديدة',
                        details: `${payload.name || payload.subject} - الحالة: ${payload.status} - أمر ${payload.orderNumber || '-'}`,
                        committeeId: docId,
                        performedBy: currentDataEntrantName || user?.displayName || user?.email || '',
                        userId: user?.uid || '',
                        timestamp: new Date().toISOString(),
                      }),
                      logActivityEvent({
                        action: isEditCommittee ? 'تعديل لجنة' : 'إضافة لجنة',
                        module: 'اللجان التحقيقية',
                        performedBy: dbUser || user || currentDataEntrantName,
                        department: 'شعبة المتابعة اللوجستية',
                        details: `${isEditCommittee ? 'تعديل' : 'إضافة'} اللجنة: ${payload.name || payload.subject} (أمر ${payload.orderNumber || '-'})`,
                        extra: { committeeId: docId, workplace: formWorkplace },
                      }),
                      logActivity(
                        dbUser || user,
                        isEditCommittee ? 'تعديل لجنة' : 'إضافة لجنة',
                        `تم ${isEditCommittee ? 'تعديل بيانات' : 'إضافة'} اللجنة: ${payload.name || payload.subject} (رقم الأمر: ${payload.orderNumber || '-'})`,
                        { committeeId: docId, workplace: formWorkplace }
                      ),
                    ];

                    Promise.allSettled(bgOps).catch((bgErr) => console.warn('Background save committee warning:', bgErr));

                    const mainCommConfirmed = fsMainRes.status === 'fulfilled' || apiMainRes.status === 'fulfilled';
                    if (mainCommConfirmed) {
                      const targetTabName = chosenAsPermanent ? 'تبويب اللجان التحقيقية الدائمية' : 'تبويب اللجان التحقيقية المؤقتة';
                      showToast(
                        isEditCommittee
                          ? isTransfer
                            ? `تم نقل القضية وتحديث بياناتها بنجاح إلى (${payload.permanentTitle || 'اللجنة الدائمية المختارة'})`
                            : `تم حفظ وتحديث بيانات اللجنة ضمن (${targetTabName})`
                          : matchedTempDuplicate
                          ? `تم دمج معلومات اللجنة المكررة (نفس رقم وتاريخ الأمر الإداري واسم رئيس اللجنة) ضمن (${targetTabName})`
                          : `تمت إضافة اللجنة وحفظها ضمن (${targetTabName})`,
                        'success'
                      );
                      globalShowAlert(
                        `تم إرسال وحفظ ${isEditCommittee ? 'تحديث بيانات اللجنة' : 'اللجنة الجديدة'} (${payload.name || payload.subject || 'لجنة'}) ضمن (${targetTabName}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
                        'success',
                        isEditCommittee ? 'تم تحديث بيانات اللجنة وتم الاعتماد عليها رسمياً' : 'تم إرسال اللجنة وتم الاعتماد عليها رسمياً'
                      );
                    } else {
                      globalShowAlert('لم يتأكد وصول بيانات اللجنة إلى قاعدة البيانات المركزية بعد — يرجى التحقق من الاتصال.', 'warning');
                    }

                    // إشعار فوري للشعبة المشرفة واللوجستية والإدارة
                    notifyCommitteeAction({
                      actionType: isEditCommittee ? 'update' : 'create',
                      committeeId: docId,
                      committeeTitle: payload.name || payload.subject || 'لجنة تحقيقية',
                      orderNumber: payload.orderNumber,
                      orderDate: payload.orderDate,
                      entityName: formWorkplace || userExternalEntity,
                    });
                  } catch (err) {
                    console.error('Error saving committee, saving locally:', err);
                    const docId = editingItem?.id || `comm_local_${Date.now()}`;
                    const fullItem: CommitteeItem = {
                      ...(editingItem || {}),
                      ...payload,
                      id: docId,
                    };
                    setFirestoreCommittees((prev: any) => {
                      const idx = prev.findIndex(
                        (p: any) => (p.id && p.id === docId) || (p.seq !== undefined && p.seq === fullItem.seq)
                      );
                      const next = [...prev];
                      if (idx !== -1) {
                        next[idx] = { ...next[idx], ...fullItem };
                      } else {
                        next.unshift(fullItem);
                      }
                      try {
                        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(next));
                      } catch {}
                      return next;
                    });
                    showToast('تم حفظ التعديل محلياً وسيتم المزامنة تلقائياً', 'success');
                    setShowCommitteeForm(false);
                    setEditingItem(null);
                  }
                }}
                className="p-6 overflow-y-auto custom-scrollbar space-y-4"
              >
                {/* قسم تحديد اللجنة الدائمية (يظهر تلقائياً عند اختيار نوع اللجنة = دائمية سواء عند الإضافة أو التعديل) */}
                {isPermItem && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 border-2 border-amber-500/40 shadow-md space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-center gap-2">
                        <span className="p-1.5 rounded-xl bg-amber-500/20 text-amber-500 border border-amber-500/30">
                          <Scale className="w-4 h-4" />
                        </span>
                        <span>تحديد تبويب اللجنة التحقيقية الدائمية</span>
                      </label>
                      <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30 flex items-center gap-1">
                        <span>⚖️</span>
                        <span>تُدرج في تبويب اللجان الدائمية</span>
                      </span>
                    </div>

                    <select
                      name="targetPermanentKey"
                      defaultValue={
                        (editingItem && isPermanentCommitteeItem(editingItem))
                          ? (editingItem.permanentKey || resolveCanonicalPermanentKey(editingItem) || permanentCommitteesList[0]?.key || '__by_committee_name__')
                          : (selectedPermanentKey !== 'all' && permanentCommitteesList.some((p: any) => p.key === selectedPermanentKey)
                              ? selectedPermanentKey
                              : (permanentCommitteesList[0]?.key || '__by_committee_name__'))
                      }
                      className="w-full h-11 bg-white dark:bg-slate-900 border-2 border-amber-500/50 rounded-xl px-3 text-xs sm:text-sm font-black text-slate-800 dark:text-amber-200 outline-none focus:border-amber-500 ring-2 ring-amber-500/20 shadow-inner"
                    >
                      {permanentCommitteesList.map((perm: any) => (
                        <option key={perm.key} value={perm.key}>
                          {perm.title} ({perm.entity})
                        </option>
                      ))}
                      {!isUserRestrictedToEntity && PERM_COMMITTEE_DEFINITIONS.map((def) => {
                        if (permanentCommitteesList.some((p: any) => p.key === def.key)) return null;
                        const cfg = permanentConfigs[def.key];
                        return (
                          <option key={def.key} value={def.key}>
                            {cfg?.title || def.title} {def.sheetName ? `(${def.sheetName})` : ''}
                          </option>
                        );
                      })}
                      <option value="__by_committee_name__">
                        ✨ إنشاء تبويب لجنة دائمية جديدة باسم حقل (اسم اللجنة) أدناه
                      </option>
                    </select>

                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      💡 عند اختيار «دائمية»، ستنزل اللجنة مباشرة ضمن تبويب «اللجان التحقيقية الدائمية» وتظهر تحت اللجنة الدائمية المختارة أو بتبويب مستقل باسمها.
                    </p>
                  </div>
                )}

                {/* جلب تلقائي لرقم الأمر ورقم الإحالة والقضية من البريد الوارد لشعبة المتابعة اللوجستية (حصراً لموظفي شعبة اللوجستية) */}
                {!isUserRestrictedToEntity && (
                  <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 shrink-0" />
                        جلب رقم الأمر والإحالة والقضية من البريد الوارد لشعبة اللوجستية
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300">
                        {loadingLogisticsMails ? 'جاري التحميل...' : `${logisticsIncomingMails.length} كتاب وارد متاح`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={logisticsMailSearch}
                        onChange={(e) => setLogisticsMailSearch(e.target.value)}
                        placeholder="ابحث برقم الكتاب أو الجهة أو الموضوع..."
                        className="sm:col-span-5 h-10 rounded-xl px-3 text-xs font-bold bg-white dark:bg-slate-900 border border-sky-300/60 dark:border-sky-700/60 text-slate-800 dark:text-white outline-none focus:border-sky-500"
                      />
                      <select
                        value={selectedLogisticsMailId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedLogisticsMailId(id);
                          const m = logisticsIncomingMails.find((x: any) => x.id === id);
                          if (!m) return;
                          const formEl = e.currentTarget.form as any;
                          if (!formEl) return;
                          const num = String(m.number || '').trim();
                          const dt = String(m.date || '').trim();
                          const sender = String(m.sender || '').trim();
                          const subj = String(m.subject || '').trim();
                          if (formEl.orderNumber && num) formEl.orderNumber.value = num;
                          if (formEl.orderDate && dt) formEl.orderDate.value = dt;
                          if (formEl.subject) {
                            const refSuffix = [
                              sender ? `وارد من: ${sender}` : '',
                              num ? `كتاب رقم ${num}` : '',
                              dt ? `في ${dt}` : '',
                            ].filter(Boolean).join(' — ');
                            formEl.subject.value = subj
                              ? (refSuffix && !subj.includes(num) ? `${subj} (${refSuffix})` : subj)
                              : refSuffix;
                          }
                          if (formEl.name && !formEl.name.value?.trim()) {
                            formEl.name.value = isPermItem ? (subj || `قضية رقم ${num}`) : `لجنة تحقيقية (${num || subj.slice(0, 30)})`;
                          }
                          globalShowAlert(`تم تعبئة رقم الأمر (${num || '-'}) وتاريخه وموضوع الإحالة من البريد الوارد تلقائياً!`, 'success');
                        }}
                        className="sm:col-span-7 h-10 rounded-xl px-3 text-xs font-bold bg-white dark:bg-slate-900 border border-sky-300/60 dark:border-sky-700/60 text-slate-800 dark:text-white outline-none focus:border-sky-500"
                      >
                        <option value="">— اختر كتاباً وارداً لتعبئة رقم الأمر / الإحالة / القضية تلقائياً —</option>
                        {logisticsIncomingMails
                          .filter((m: any) => {
                            const q = logisticsMailSearch.trim().toLowerCase();
                            if (!q) return true;
                            return `${m.number || ''} ${m.date || ''} ${m.sender || ''} ${m.subject || ''}`.toLowerCase().includes(q);
                          })
                          .map((m: any) => (
                            <option key={m.id} value={m.id}>
                              رقم {m.number || 'بدون رقم'} | {m.date || '-'} | {m.sender || '-'} — {String(m.subject || '').slice(0, 65)}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* الصف الأول: ت، اسم اللجنة، نوع اللجنة */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-1">
                    <label className="text-xs text-slate-400 font-bold block mb-1">التسلسل ت</label>
                    <input
                      type="number"
                      name="seq"
                      defaultValue={editingItem?.seq || allCommittees.length + 1}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم اللجنة</label>
                    <input
                      type="text"
                      name="name"
                      required
                      defaultValue={editingItem?.name || editingItem?.subject || ''}
                      placeholder="اسم اللجنة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div className="md:col-span-1">
                    <label className="text-xs text-slate-400 font-bold block mb-1">نوع اللجنة (يحدد التبويب)</label>
                    <select
                      name="type"
                      required
                      value={formCommitteeType}
                      onChange={(e) => setFormCommitteeType(e.target.value)}
                      className={`w-full h-11 rounded-xl px-3 text-sm font-black outline-none border-2 transition-all ${
                        isPermItem
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-800 dark:text-amber-200'
                          : 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-500 text-cyan-800 dark:text-cyan-200'
                      }`}
                    >
                      <option value="تحقيقية">تحقيقية (تنزل في اللجان التحقيقية)</option>
                      <option value="دائمية">دائمية (تنزل في اللجان الدائمية)</option>
                      <option value="تحقيقية دائمية">تحقيقية دائمية (تنزل في اللجان الدائمية)</option>
                      <option value="تدقيقية">تدقيقية (تنزل في اللجان التحقيقية)</option>
                      <option value="جردية">جردية (تنزل في اللجان التحقيقية)</option>
                      <option value="فنية">فنية (تنزل في اللجان التحقيقية)</option>
                      <option value="انضباطية">انضباطية (تنزل في اللجان التحقيقية)</option>
                      <option value="خاصة">خاصة (تنزل في اللجان التحقيقية)</option>
                      <option value="أخرى">أخرى (تنزل في اللجان التحقيقية)</option>
                    </select>
                  </div>
                </div>

                {/* الصف الثاني: رقم الامر، تاريخ الامر، اسم الهيأة أو الفرع، حالة اللجنة */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">
                      {isPermItem ? 'رقم كتاب الإحالة' : 'رقم الامر'}
                    </label>
                    <input
                      type="text"
                      name="orderNumber"
                      required
                      defaultValue={
                        isPermItem
                          ? (editRefInfo.num !== '-' ? editRefInfo.num : (editingItem?.referralNumber || editingItem?.caseNumber || editingItem?.orderNumber || ''))
                          : (editingItem?.orderNumber ||
                            (editingItem?.adminOrderNumberAndDate && editingItem.adminOrderNumberAndDate.includes('في')
                              ? editingItem.adminOrderNumberAndDate.split('في')[0].trim()
                              : editingItem?.adminOrderNumber || editingItem?.adminOrderNumberAndDate || ''))
                      }
                      placeholder={isPermItem ? 'مثال: 202 أو 32150' : 'مثال: 111'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">
                      {isPermItem ? 'تاريخ كتاب الإحالة' : 'تاريخ الامر'}
                    </label>
                    <input
                      type="text"
                      name="orderDate"
                      defaultValue={
                        isPermItem
                          ? (editRefInfo.date || editingItem?.referralDate || editingItem?.caseDate || editingItem?.orderDate || '')
                          : (editingItem?.orderDate ||
                            (editingItem?.adminOrderNumberAndDate && editingItem.adminOrderNumberAndDate.includes('في')
                              ? editingItem.adminOrderNumberAndDate.split('في')[1].trim()
                              : editingItem?.adminOrderDate || ''))
                      }
                      placeholder={isPermItem ? 'مثال: 18/1/2026' : 'مثال: 4/1/2026 أو 15/5/2027'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم الهيأة او الفرع</label>
                    {isUserRestrictedToEntity ? (
                      <div>
                        {userExternalEntities.length > 1 ? (
                          <select
                            name="workplace"
                            required
                            defaultValue={editingItem?.workplace || userExternalEntity}
                            className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-cyan-500 rounded-xl px-3 text-sm font-bold text-cyan-700 dark:text-cyan-300 outline-none"
                          >
                            {userExternalEntities.map((ent: any, idx: any) => (
                              <option key={idx} value={ent}>{ent}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="relative">
                            <input
                              type="text"
                              name="workplace"
                              readOnly
                              value={editingItem?.workplace || userExternalEntity}
                              className="w-full h-11 bg-slate-100 dark:bg-slate-800/80 border border-cyan-500/50 rounded-xl px-3 text-sm font-bold text-cyan-700 dark:text-cyan-300 outline-none cursor-not-allowed select-none"
                            />
                            <span className="absolute left-2.5 top-2.5 px-2 py-0.5 rounded text-[10px] font-black bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                              خاص بهيأتكم
                            </span>
                          </div>
                        )}
                        <p className="text-[10px] text-cyan-500/80 mt-1 font-bold">
                          جهة الإدخال معتمدة وفق الصلاحية الممنوحة لهيأتكم ({userExternalEntity})
                        </p>
                      </div>
                    ) : (
                      <>
                        <input
                          type="text"
                          name="workplace"
                          required
                          list="departments-list"
                          defaultValue={editingItem?.workplace || (isDivisionView && divisionBranches[0] ? (divisionBranches[0].startsWith('فرع') ? divisionBranches[0] : `فرع ${divisionBranches[0]}`) : '')}
                          placeholder={isDivisionView ? `مثال: ${divisionBranches.map((b: any) => b.startsWith('فرع') ? b : `فرع ${b}`).join(' / ')}` : "مثال: الهيأة القانونية / هيأة التفتيش..."}
                          className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                        />
                        <datalist id="departments-list">
                          {uniqueEntities.map((ent: any, idx: any) => (
                            <option key={idx} value={ent} />
                          ))}
                        </datalist>
                      </>
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة اللجنة</label>
                    <select
                      name="status"
                      required
                      defaultValue={editingItem?.status || 'مستمر'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="مستمر">مستمر</option>
                      <option value="منجز">منجز</option>
                      <option value="متأخر">متأخر</option>
                      <option value="ملغاة">ملغاة</option>
                    </select>
                  </div>
                </div>

                {/* الصف المخصص: تحديد السنة والشهر للأمر الإداري (تلقائي من التاريخ أو اختياري لأي سنة وشهر) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
                  <div>
                    <label className="text-xs text-slate-500 dark:text-slate-400 font-bold block mb-1">
                      السنة الإدارية <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-normal">(تُستخرج تلقائياً من التاريخ أو أدخل أي سنة)</span>
                    </label>
                    <input
                      type="text"
                      name="orderYear"
                      defaultValue={editingItem?.orderYear || (editingItem ? extractCommitteeYearAndMonth(editingItem).year : (selectedYear !== 'all' ? selectedYear : ''))}
                      placeholder={`مثال: ${new Date().getFullYear()} أو ${new Date().getFullYear() + 1}`}
                      className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-500 dark:text-slate-400 font-bold block mb-1">
                      الشهر / الفترة <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-normal">(يُستخرج تلقائياً من التاريخ أو اختر الشهر يدوياً)</span>
                    </label>
                    <select
                      name="orderMonth"
                      defaultValue={editingItem?.orderMonth || (editingItem ? extractCommitteeYearAndMonth(editingItem).monthName : (selectedMonthSection !== 'all' ? selectedMonthSection : ''))}
                      className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="">تحديد تلقائي من تاريخ الأمر</option>
                      {MONTH_SECTIONS_LIST.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* الصف الثالث: اسماء رئيس واعضاء اللجنة */}
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">اسماء رئيس واعضاء اللجنة</label>
                  <textarea
                    name="headAndMembers"
                    required
                    rows={3}
                    defaultValue={editingItem?.headAndMembers || ''}
                    placeholder="اسم رئيس اللجنة / جهة العمل / العنوان الوظيفي / الدور...&#10;اسم العضو / جهة العمل..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                {/* الصف الرابع: الموضوع ورقم كتاب الاحالة */}
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">
                    {isPermItem ? 'موضوع القضية والمحور التحقيقي' : 'الموضوع ورقم كتاب الاحالة'}
                  </label>
                  <textarea
                    name="subject"
                    required
                    rows={3}
                    defaultValue={editingItem?.subject || editingItem?.name || ''}
                    placeholder={isPermItem ? 'موضوع القضية ومحور التحقيق بالتفصيل...' : 'تفاصيل المهام وموضوع التحقيق أو التدقيق ورقم كتاب الإحالة...'}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                {/* الصف الخامس: اجراءاتنا واجابات رؤوساء اللجان */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اجراءاتنا</label>
                    <textarea
                      name="followupInquiries"
                      rows={2}
                      defaultValue={editingItem?.followupInquiries || (editingItem as any)?.ourActions || ''}
                      placeholder="كتب المتابعة، الاستفسارات، الإجراءات..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اجابات رؤوساء اللجان</label>
                    <textarea
                      name="headResponse"
                      rows={2}
                      defaultValue={editingItem?.headResponse || (editingItem as any)?.responses || ''}
                      placeholder="إجابة رئيس اللجنة، مواقف الإنجاز..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* الصف السادس: رفع التوصيات، المصادقة، صدر الأمر الإداري، ملاحظات */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات الى الهيأة القانونية</label>
                    <input
                      type="text"
                      name="legalRecommendations"
                      defaultValue={editingItem?.legalRecommendations || ''}
                      placeholder="رقم وتاريخ رفع التوصيات..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">المصادقة (رقم وتاريخ المصادقة)</label>
                    <input
                      type="text"
                      name="dgApproval"
                      defaultValue={editingItem?.dgApproval || ''}
                      placeholder="مثال: 9582 في 29/3/2026 أو تمت المصادقة"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">صدر الامر الاداري بالتوصيات (الرقم والتاريخ)</label>
                    <input
                      type="text"
                      name="orderIssued"
                      defaultValue={editingItem?.orderIssued || ''}
                      placeholder="مثال: أمر 432 في 10/5/2026..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">ملاحظات</label>
                    <input
                      type="text"
                      name="notes"
                      defaultValue={editingItem?.notes || editingItem?.delayReasons || ''}
                      placeholder="أي ملاحظات إضافية..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* الصف السابع: اسم المدخل (ياخذه من مدخل البيانات في النظام) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم المدخل (المسجل في النظام)</label>
                    <div className="relative">
                      <input
                        type="text"
                        name="dataEntryName"
                        defaultValue={editingItem?.dataEntryName || editingItem?.createdByName || currentDataEntrantName}
                        placeholder="اسم مدخل البيانات..."
                        className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 pl-9 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                      />
                      <User className="w-4 h-4 text-cyan-500 absolute left-3 top-3.5" />
                    </div>
                  </div>
                </div>

                <div className="flex justify-between items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 flex-wrap">
                  {canEditComms && editingItem && (
                    <button
                      type="button"
                      onClick={() => {
                        const itemToDelete = editingItem;
                        const title = itemToDelete.subject || itemToDelete.name || 'هذه القضية / اللجنة';
                        globalShowConfirm(
                          `هل أنت متأكد من حذف ${isPermItem ? 'هذه القضية' : 'هذه اللجنة'} نهائياً؟\n\n📌 التفاصيل: ${title}\n\n⚠️ سيتم الحذف نهائياً وتوثيق الحركة في سجل العمليات.`,
                          async () => {
                            setShowCommitteeForm(false);
                            setEditingItem(null);
                            await executeDeleteCommitteeItem(itemToDelete, {
                              toastText: 'تم حذف السجل فوراً من النظام وتوثيقه بسجل العمليات',
                              activityType: 'حذف قضية / لجنة',
                              activityDesc: `تم حذف ${isPermItem ? 'قضية دائمية' : 'لجنة تحقيقية'}: (${title}) من قبل موظف المتابعة اللوجستية`,
                            });
                          }
                        );
                      }}
                      className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-500/20 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>حذف {isPermItem ? 'القضية' : 'اللجنة'}</span>
                    </button>
                  )}
                  <div className="flex items-center gap-3 mr-auto">
                    <button
                      type="button"
                      onClick={() => setShowCommitteeForm(false)}
                      className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="px-8 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-black text-xs shadow-lg shadow-cyan-600/20"
                    >
                      حفظ البيانات
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
          );
        })()}
      </AnimatePresence>

      {/* ========================================================================= */}
    </>
  );
}
