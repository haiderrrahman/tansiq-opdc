"use client";

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { Mail, Eye, CheckCircle, Clock, Send, Search, Trash2, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { isSameDepartment } from '@/lib/departments';
import { useOfficialSignature } from '@/lib/officialSignatures';
import { OfficialDocumentData } from '@/lib/officialDocumentTemplates';
import { BranchMailSystemProps, DEPT_INCOMING_PERMISSION_MAP } from './mail/shared/mailTypes';
import { hasPerm, safeArray } from './mail/shared/mailHelpers';
import { useBranchMailData } from './mail/shared/useBranchMailData';
import IncomingUnitPanel from './mail/IncomingUnitPanel';
import { DivisionOutgoingCreator } from './mail/DivisionHeadMailPanel';
import { OutgoingUnitFilterToolbar } from './mail/OutgoingUnitPanel';

// تحميل كسول (Lazy Loading) للمكونات والنوافذ الثقيلة لتسريع الفتح الأولي على الموبايل واللابتوب
const LogisticsArchiveExplorer = dynamic(() => import('@/components/LogisticsArchiveExplorer'), { ssr: false });
const MailDetailsModal = dynamic(() => import('./mail/shared/MailDetailsModal'), { ssr: false });
const OutgoingIssuanceModal = dynamic(
    () => import('./mail/OutgoingUnitPanel').then((mod) => ({ default: mod.OutgoingIssuanceModal })),
    { ssr: false }
);
const DivisionOfficialDocModal = dynamic(
    () => import('./mail/DivisionHeadMailPanel').then((mod) => ({ default: mod.DivisionOfficialDocModal })),
    { ssr: false }
);

export default function BranchMailSystem({
    departmentName,
    mode = 'incoming',
    theme = 'dark',
    allowAddIncoming = true,
    hideArchiveExplorer = false,
}: BranchMailSystemProps) {
    const { user, profile } = useAuth() as any;
    const { signatureUrl } = useOfficialSignature(user, profile);

    const {
        mail,
        loading,
        viewMail,
        setViewMail,
        branchUnits,
        branchUsers,
        logisticsArchiveCount,
        isCentralOutgoingUnit,
        isLogisticsDept,
        isProgrammer,
        outgoingStatusFilter,
        setOutgoingStatusFilter,
        outgoingSearchQuery,
        setOutgoingSearchQuery,
        mailSearch,
        setMailSearch,
        mailPartyFilter,
        setMailPartyFilter,
        mailYearFilter,
        setMailYearFilter,
        availableYears,
        hasMore,
        loadMore,
        mailDateFrom,
        setMailDateFrom,
        mailDateTo,
        setMailDateTo,
        mailStatusFilter,
        setMailStatusFilter,
        outgoingCounts,
        displayedList,
        availableParties,
        uncompletedCount,
        handleViewMail,
        handleDeleteMail,
    } = useBranchMailData({ departmentName, mode, user, profile });

    const [showOfficialDocModal, setShowOfficialDocModal] = useState(false);
    const [editingOfficialDoc, setEditingOfficialDoc] = useState<OfficialDocumentData | null>(null);
    const [issueMailTarget, setIssueMailTarget] = useState<any | null>(null);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

    const activeFilterCount =
        (mailPartyFilter ? 1 : 0) +
        (mailDateFrom ? 1 : 0) +
        (mailDateTo ? 1 : 0) +
        (mailStatusFilter !== 'all' ? 1 : 0) +
        (mailYearFilter !== String(new Date().getFullYear()) ? 1 : 0);

    const guidanceText =
        mode === 'incoming'
            ? 'هنا الكتب الواردة — اضغط على أي كتاب لقراءته أو إحالته أو إنجازه.'
            : isCentralOutgoingUnit
                ? 'هنا وحدة الصادر المركزية — اضغط «منح رقم وتصدير» للكتب الموقّعة من المدير أو افتح الكتاب للمعاينة.'
                : 'هنا مسودات وصادر الشعبة — ارفع مسودتك أو اضغط على أي كتاب لمتابعة التوقيع.';

    if (loading) {
        return (
            <div className="p-10 flex justify-center">
                <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    const showLogisticsChairCol = isLogisticsDept && !hideArchiveExplorer;
    const isAdminDept = isSameDepartment(departmentName, 'الإدارة والحاسبة') || isSameDepartment(departmentName, 'مكتب مدير القسم');

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-5 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <div className="space-y-1">
                    <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3 flex-wrap">
                        {mode === 'incoming' ? <Mail className="w-6 h-6 text-indigo-400" /> : <Send className="w-6 h-6 text-sky-400" />}
                        {mode === 'incoming'
                            ? `البريد الوارد (${departmentName})`
                            : (isCentralOutgoingUnit ? 'وحدة الصادر (شعبة الإدارة والحاسبة)' : `البريد الصادر (${departmentName})`)}
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                            {(displayedList.length + (isLogisticsDept ? logisticsArchiveCount : 0)).toLocaleString('en-US')}
                        </span>
                    </h3>
                    <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
                        {guidanceText}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {mode === 'incoming' && uncompletedCount > 0 && (
                        <span className="px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-sm font-black animate-pulse">
                            يوجد {uncompletedCount} بريد قيد الإنجاز
                        </span>
                    )}
                    {isCentralOutgoingUnit && outgoingCounts.ready > 0 && (
                        <span className="px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-black animate-pulse flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            {outgoingCounts.ready} كتاب بانتظار منح رقم الصادر
                        </span>
                    )}

                    {/* لوحة وحدة الوارد (زر التسجيل + السكنر + OCR) */}
                    <IncomingUnitPanel
                        departmentName={departmentName}
                        mode={mode}
                        allowAddIncoming={allowAddIncoming}
                        hideArchiveExplorer={hideArchiveExplorer}
                        isLogisticsDept={isLogisticsDept}
                        mail={mail}
                        branchUsers={branchUsers}
                        branchUnits={branchUnits}
                        user={user}
                        profile={profile}
                    />

                    {/* لوحة إنشاء / رفع مسودة البريد الصادر */}
                    {mode === 'outgoing' && (
                        <DivisionOutgoingCreator
                            departmentName={departmentName}
                            isCentralOutgoingUnit={isCentralOutgoingUnit}
                            isLogisticsDept={isLogisticsDept}
                            hideArchiveExplorer={hideArchiveExplorer}
                            user={user}
                            profile={profile}
                            signatureUrl={signatureUrl}
                        />
                    )}
                </div>
            </div>

            {/* شريط فلترة وحدة الصادر المركزية */}
            {isCentralOutgoingUnit && (
                <OutgoingUnitFilterToolbar
                    outgoingStatusFilter={outgoingStatusFilter}
                    setOutgoingStatusFilter={setOutgoingStatusFilter}
                    outgoingCounts={outgoingCounts}
                    outgoingSearchQuery={outgoingSearchQuery}
                    setOutgoingSearchQuery={setOutgoingSearchQuery}
                />
            )}

            {/* شريط بحث نظيف + زر بحث متقدم / فلاتر قابل للطي */}
            <div className="bg-slate-100/70 dark:bg-slate-800/40 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/60 space-y-2.5 shadow-sm">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1">
                        <input
                            type="text"
                            value={mailSearch}
                            onChange={e => setMailSearch(e.target.value)}
                            placeholder="بحث سريع برقم الكتاب، الموضوع، أو الجهة..."
                            className="w-full h-11 pr-10 pl-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                        />
                        <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowAdvancedFilters((v) => !v)}
                            className={`flex-1 sm:flex-initial h-11 px-4 rounded-xl border text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                showAdvancedFilters || activeFilterCount > 0
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-indigo-400'
                            }`}
                        >
                            <SlidersHorizontal className="w-4 h-4 shrink-0" />
                            <span>بحث متقدم / فلاتر</span>
                            {activeFilterCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-mono">{activeFilterCount}</span>
                            )}
                            <ChevronDown className={`w-4 h-4 transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`} />
                        </button>

                        {(mailSearch || activeFilterCount > 0) && (
                            <button
                                type="button"
                                onClick={() => {
                                    setMailSearch('');
                                    setMailPartyFilter('');
                                    setMailYearFilter(String(new Date().getFullYear()));
                                    setMailDateFrom('');
                                    setMailDateTo('');
                                    setMailStatusFilter('all');
                                }}
                                title="مسح الفلاتر"
                                className="h-11 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-black shrink-0"
                            >
                                مسح
                            </button>
                        )}
                    </div>
                </div>

                {showAdvancedFilters && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/70 animate-in fade-in slide-in-from-top-1 duration-150">
                        <select
                            value={mailYearFilter}
                            onChange={e => setMailYearFilter(e.target.value)}
                            title="فلتر السنة"
                            className="h-10 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-black text-indigo-700 dark:text-indigo-300 focus:outline-none focus:border-indigo-500"
                        >
                            {availableYears.map((yr) => (
                                <option key={yr} value={yr}>سنة {yr}</option>
                            ))}
                            <option value="all">كل السنوات</option>
                        </select>

                        <select
                            value={mailPartyFilter}
                            onChange={e => setMailPartyFilter(e.target.value)}
                            className="h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                        >
                            <option value="">كل الجهات ({availableParties.length})</option>
                            {availableParties.map((p) => (
                                <option key={p} value={p}>{p}</option>
                            ))}
                        </select>

                        <input
                            type="date"
                            value={mailDateFrom}
                            onChange={e => setMailDateFrom(e.target.value)}
                            title="من تاريخ"
                            className="h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                        />

                        <input
                            type="date"
                            value={mailDateTo}
                            onChange={e => setMailDateTo(e.target.value)}
                            title="إلى تاريخ"
                            className="h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                        />

                        <select
                            value={mailStatusFilter}
                            onChange={e => setMailStatusFilter(e.target.value as any)}
                            className="h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                        >
                            <option value="all">كل الحالات</option>
                            <option value="pending">قيد الإنجاز</option>
                            <option value="read">مقروء من الشعبة</option>
                            <option value="completed">منجز</option>
                        </select>
                    </div>
                )}
            </div>

            {/* بطاقات الموبايل العمودية المريحة (تظهر على الهواتف فقط بدون تمرير أفقي — وتُدمج في اللوجستية داخل الجدول الموحّد بالأسفل) */}
            {!showLogisticsChairCol && (
            <div className="md:hidden space-y-3">
                {displayedList.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-white/80 dark:bg-[#0a1c13]/70 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold text-sm">
                        لا يوجد بريد {mode === 'incoming' ? 'وارد' : 'صادر'} مطابق.
                    </div>
                ) : displayedList.map((m) => {
                    const isReadyToIssue = (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) && !m.isIssued;
                    let statusText = 'قيد الإنجاز';
                    let isCompleted = false;
                    if (mode === 'incoming') {
                        const myForward = safeArray(m.forwardedTo).find(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                        isCompleted = myForward?.status === 'منجز' || m.status === 'منجز';
                        statusText = isCompleted ? 'منجز ✓' : (myForward?.readByDivisionAt ? 'مقروء من الشعبة ✓' : 'قيد الإنجاز');
                    } else if (m.isIssued || m.stage === 'archived_outgoing') {
                        isCompleted = true;
                        statusText = `صادر رسمي (${m.number})`;
                    } else if (isReadyToIssue) {
                        statusText = 'موقع — بانتظار رقم الصادر';
                    } else if (m.stage === 'returned_for_amendment') {
                        statusText = 'مُعاد للموظف للتعديل';
                    } else if (m.stage === 'awaiting_division_head_signature' || m.stage === 'employee_draft_submitted') {
                        statusText = 'بانتظار توقيع مسؤول الشعبة';
                    } else if (m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.isDraft) {
                        statusText = 'بانتظار توقيع مدير القسم';
                    }

                    const displayNumber = mode === 'incoming'
                        ? (m.incomingNumber || m.incomingStamp?.incomingNumber || m.number || 'بلا')
                        : (m.number || 'قيد الإصدار');
                    const displayDate = mode === 'incoming'
                        ? (m.incomingDate || m.incomingStamp?.incomingDate || m.date || '-')
                        : (m.date || '-');
                    const displayParty = m.party || (m.isExternal ? 'خارج القسم' : '-');

                    return (
                        <div
                            key={`mob-${m.id}`}
                            className="p-4 rounded-2xl bg-white dark:bg-[#0b1f17] border-2 border-slate-200 dark:border-slate-700/80 shadow-sm space-y-3"
                        >
                            {/* 1. العنوان / الموضوع */}
                            <h4 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                                {m.subject || 'بدون موضوع'}
                            </h4>

                            {/* 2. الجهة + 3. الرقم والتاريخ */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                                <span className="truncate max-w-full">الجهة: <strong className="text-slate-900 dark:text-white">{displayParty}</strong></span>
                                <span className="font-mono text-indigo-600 dark:text-indigo-300 bg-indigo-500/10 px-2.5 py-1 rounded-lg">
                                    {displayNumber} • {displayDate}
                                </span>
                            </div>

                            {/* 4. الحالة + زر فتح واضح */}
                            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                                <span className={`px-2.5 py-1 rounded-lg text-xs font-black border inline-flex items-center gap-1 ${
                                    isCompleted
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                                        : isReadyToIssue
                                            ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                }`}>
                                    {isCompleted ? <CheckCircle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                    <span>{statusText}</span>
                                </span>

                                <div className="flex items-center gap-2">
                                    {isCentralOutgoingUnit && isReadyToIssue && (
                                        <button
                                            type="button"
                                            onClick={() => setIssueMailTarget(m)}
                                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-sm"
                                        >
                                            <CheckCircle className="w-4 h-4" />
                                            <span>منح رقم</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleViewMail(m)}
                                        className={`min-h-[44px] px-4 py-2 rounded-xl text-white font-black text-xs inline-flex items-center gap-1.5 shadow-sm ${
                                            mode === 'incoming' ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-sky-600 hover:bg-sky-500'
                                        }`}
                                    >
                                        <Eye className="w-4 h-4" />
                                        <span>فتح</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
            )}

            {/* جدول البريد (للابتوب والحاسوب — في اللوجستية يُدمج مباشرة في الجدول الموحد بالأسفل) */}
            {!showLogisticsChairCol && (
            <div className="hidden md:block overflow-x-auto custom-scrollbar bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400">
                        <tr>
                            {mode === 'incoming' && isAdminDept && <th className="p-4 font-black">رقم وتاريخ تسجيل الوارد</th>}
                            {mode === 'incoming' && !isAdminDept && <th className="p-4 font-black">تاريخ تسجيل الوارد</th>}
                            <th className="p-4 font-black">{mode === 'incoming' ? 'رقم وتاريخ الكتاب' : 'رقم وتاريخ الصادر'}</th>
                            {isCentralOutgoingUnit && <th className="p-4 font-black">الشعبة المصدر</th>}
                            <th className="p-4 font-black">{mode === 'incoming' ? 'الجهة الوارد منها' : 'الجهة المرسل إليها'}</th>
                            {showLogisticsChairCol && <th className="p-4 font-black text-amber-600 dark:text-amber-400">رئيس اللجنة</th>}
                            <th className="p-4 font-black">الموضوع</th>
                            <th className="p-4 font-black">الحالة</th>
                            <th className="p-4 font-black text-center">إدارة / الإجراء</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                        {displayedList.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={(mode === 'incoming' ? 6 : (isCentralOutgoingUnit ? 6 : 5)) + (showLogisticsChairCol ? 1 : 0)}
                                    className="p-8 text-center text-slate-500 dark:text-slate-400 font-bold"
                                >
                                    لا يوجد بريد {mode === 'incoming' ? 'وارد' : 'صادر'} مطابق.
                                </td>
                            </tr>
                        ) : displayedList.map(m => {
                            let statusText = 'قيد الإنجاز';
                            let isCompleted = false;
                            const isReadyToIssue = (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) && !m.isIssued;

                            if (mode === 'incoming') {
                                const myForward = safeArray(m.forwardedTo).find(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                                const anyDivRead = safeArray(m.forwardedTo).some((f: any) => typeof f === 'object' && (f.readByDivisionAt || f.readAt));
                                const anyDivDone = safeArray(m.forwardedTo).some((f: any) => typeof f === 'object' && f.status === 'منجز');
                                const currentRole = profile?.role || user?.role;
                                const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
                                const canManageBranchMail = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) || hasIncomingPermission;

                                if (canManageBranchMail) {
                                    isCompleted = myForward?.status === 'منجز' || (Boolean(m.directorMargin) && isSameDepartment(departmentName, 'الإدارة والحاسبة') && !myForward);
                                    if (isCompleted) {
                                        statusText = anyDivDone ? 'منجز ✓' : (m.directorMargin && !myForward ? 'مؤرشف بعد هامش المدير ✓' : 'منجز ✓');
                                    } else if (myForward?.readByDivisionAt || anyDivRead) {
                                        statusText = 'مقروء من قبل الشعبة ✓';
                                    } else {
                                        statusText = 'قيد الإنجاز';
                                    }
                                } else {
                                    const uid = profile?.uid || user?.uid;
                                    const assignments = safeArray(myForward?.assignments);
                                    const myAssignments = assignments.filter((a: any) => a.assignedToUid === uid);
                                    if (myAssignments.length > 0) {
                                        isCompleted = myAssignments.every((a: any) => a.status === 'منجز');
                                        statusText = isCompleted ? 'منجز (تم التنفيذ)' : 'مطلوب إنجازه';
                                    } else {
                                        isCompleted = myForward?.status === 'منجز';
                                        statusText = isCompleted ? 'منجز ✓' : (myForward?.readByDivisionAt ? 'مقروء من قبل الشعبة ✓' : 'قيد الإنجاز');
                                    }
                                }
                            } else {
                                if (m.isIssued || m.stage === 'archived_outgoing') {
                                    isCompleted = true;
                                    statusText = `صادر رسمي (${m.number})`;
                                } else if (isReadyToIssue) {
                                    isCompleted = false;
                                    statusText = 'موقع من المدير - بانتظار رقم الصادر';
                                } else if (m.stage === 'returned_for_amendment') {
                                    isCompleted = false;
                                    statusText = 'مُعاد للموظف للتعديل';
                                } else if (m.stage === 'awaiting_division_head_signature' || m.stage === 'employee_draft_submitted') {
                                    isCompleted = false;
                                    statusText = 'بانتظار توقيع ومصادقة مسؤول الشعبة';
                                } else if (m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.isDraft) {
                                    isCompleted = false;
                                    statusText = 'بانتظار توقيع ومصادقة مدير القسم';
                                } else if (m.isExternal) {
                                    isCompleted = !!m.managerSignature;
                                    statusText = isCompleted ? 'تم التوقيع والتصدير' : 'بانتظار توقيع المدير';
                                } else {
                                    const targetForward = safeArray(m.forwardedTo).find(f => f.department !== 'الإدارة والحاسبة' || m.forwardedTo.length === 1);
                                    isCompleted = targetForward?.status === 'منجز';
                                    statusText = isCompleted ? 'أنجزت من الجهة ✓' : ((targetForward?.readByDivisionAt || targetForward?.readAt) ? 'مقروء من قبل الشعبة ✓' : 'تم الإرسال');
                                }
                            }

                            let displayParty = m.party || '-';
                            if (mode === 'outgoing') {
                                if (m.isExternal && (!m.party || m.party === 'خارج القسم')) displayParty = 'خارج القسم';
                                else if (m.party) displayParty = m.party;
                                else {
                                    const targetForward = safeArray(m.forwardedTo).find(f => f.department !== 'الإدارة والحاسبة' || m.forwardedTo.length === 1);
                                    displayParty = targetForward?.department || '-';
                                }
                            }

                            return (
                                <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                    {mode === 'incoming' ? (
                                        <>
                                            <td className="p-4">
                                                {isAdminDept ? (
                                                    <>
                                                        <div className="font-mono font-black text-indigo-600 dark:text-indigo-400 text-sm">
                                                            {m.incomingNumber || m.incomingStamp?.incomingNumber || m.number}
                                                        </div>
                                                        <div className="text-[11px] text-cyan-600 dark:text-cyan-400 mt-0.5 flex items-center gap-1 font-bold">
                                                            <span>تسجيل: {m.incomingDate || m.incomingStamp?.incomingDate || m.date}</span>
                                                            {(m.incomingTime || m.incomingStamp?.incomingTime) && (
                                                                <span className="text-slate-400 text-[10px]">({m.incomingTime || m.incomingStamp?.incomingTime})</span>
                                                            )}
                                                        </div>
                                                    </>
                                                ) : (
                                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 text-xs font-black font-mono">
                                                        {m.incomingDate || m.incomingStamp?.incomingDate || m.date}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-4">
                                                <div className="font-mono font-bold text-slate-800 dark:text-slate-200 text-xs">
                                                    كتاب: {m.number}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                                                    بتاريخ: {m.date}
                                                </div>
                                            </td>
                                        </>
                                    ) : (
                                        <td className="p-4">
                                            <div className="font-mono font-bold">
                                                {m.isIssued ? (
                                                    <span className="text-emerald-600 dark:text-emerald-400">{m.number}</span>
                                                ) : (
                                                    <span className="text-amber-500 text-xs">{m.number || 'قيد التوقيع والإصدار'}</span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-normal">{m.date}</div>
                                        </td>
                                    )}
                                    {isCentralOutgoingUnit && (
                                        <td className="p-4">
                                            <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                {m.sourceDepartment || 'شعبة في القسم'}
                                            </span>
                                            {m.originMailNumber && (
                                                <div className="text-[10px] text-indigo-500 font-bold mt-0.5">
                                                    إجابة على: {m.originMailNumber}
                                                </div>
                                            )}
                                        </td>
                                    )}
                                    <td className="p-4 max-w-[150px] truncate" title={displayParty}>{displayParty}</td>
                                    {showLogisticsChairCol && (
                                        <td className="p-4 max-w-[160px] truncate" title={m.committeeChair || ''}>
                                            {m.committeeChair ? (
                                                <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                                                    {m.committeeChair}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                    )}
                                    <td className="p-4 max-w-[220px]">
                                        <div className="font-bold text-slate-800 dark:text-white truncate" title={m.subject}>{m.subject}</div>
                                        {m.targetEmployeeName && (
                                            <div className="mt-1 flex items-center gap-1 text-[11px] font-black text-purple-600 dark:text-purple-400">
                                                <span>👤 محال للموظف: {m.targetEmployeeName}</span>
                                                {Array.isArray(m.readReceipts) && m.readReceipts.some((r: any) => r.userId === m.targetEmployeeId || r.userName === m.targetEmployeeName) ? (
                                                    <span className="text-emerald-500 font-bold">(تم الاطلاع)</span>
                                                ) : (
                                                    <span className="text-amber-500 font-bold">(بانتظار قراءته)</span>
                                                )}
                                            </div>
                                        )}
                                    </td>
                                    <td className="p-4">
                                        <span className={`px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max ${
                                            isCompleted
                                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                                                : isReadyToIssue
                                                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                                    : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                                        }`}>
                                            {isCompleted ? <CheckCircle className="w-3 h-3" /> : isReadyToIssue ? <Send className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                            {statusText}
                                        </span>
                                    </td>
                                    <td className="p-4 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            {isCentralOutgoingUnit && isReadyToIssue && (
                                                <button
                                                    type="button"
                                                    onClick={() => setIssueMailTarget(m)}
                                                    className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1"
                                                    title="منح رقم صادر وتصدير رسمي"
                                                >
                                                    <CheckCircle className="w-3.5 h-3.5" />
                                                    <span>منح رقم وتصدير</span>
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleViewMail(m)}
                                                className={`px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition-colors ${mode === 'incoming' ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-sky-600 hover:bg-sky-500 text-white'}`}
                                                title="عرض التفاصيل والإحالة للموظف"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                                <span>{mode === 'incoming' && !isAdminDept ? 'عرض / إحالة' : 'عرض'}</span>
                                            </button>
                                            {isProgrammer && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleDeleteMail(m.id, m.number);
                                                    }}
                                                    className="p-2 bg-rose-500/10 text-rose-500 hover:bg-rose-600 hover:text-white rounded-xl transition-colors shadow-sm"
                                                    title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            )}

            {hasMore && (
                <div className="flex justify-center pt-1">
                    <button
                        type="button"
                        onClick={loadMore}
                        className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 text-xs font-black transition-all shadow-sm"
                    >
                        تحميل المزيد (+100 سجل أقدم)
                    </button>
                </div>
            )}

            {showLogisticsChairCol && (
                <div className="mt-6">
                    <LogisticsArchiveExplorer
                        defaultType={mode === 'incoming' ? 'incoming' : 'outgoing'}
                        lockType={true}
                        theme={theme}
                        externalQuery={outgoingSearchQuery || mailSearch}
                        externalDateFrom={mailDateFrom}
                        externalDateTo={mailDateTo}
                        liveDivisionMail={displayedList}
                        onOpenLiveMail={handleViewMail}
                        onDeleteLiveMail={isProgrammer ? handleDeleteMail : undefined}
                    />
                </div>
            )}

            {/* نافذة تفاصيل الكتاب الموحّدة (تُحمَّل فقط عند فتح كتاب) */}
            {viewMail && (
                <MailDetailsModal
                    viewMail={viewMail}
                    setViewMail={setViewMail}
                    mode={mode}
                    departmentName={departmentName}
                    isCentralOutgoingUnit={isCentralOutgoingUnit}
                    isProgrammer={isProgrammer}
                    branchUnits={branchUnits}
                    branchUsers={branchUsers}
                    user={user}
                    profile={profile}
                    signatureUrl={signatureUrl}
                    onDeleteMail={(id, num) => handleDeleteMail(id, num)}
                    onOpenOfficialDoc={(docData) => setEditingOfficialDoc(docData)}
                    onOpenIssueModal={(target) => setIssueMailTarget(target)}
                />
            )}

            {/* مودال منح رقم الصادر وتصدير الكتاب رسمياً (يُحمَّل فقط عند الفتح) */}
            {issueMailTarget && (
                <OutgoingIssuanceModal
                    issueMailTarget={issueMailTarget}
                    onClose={() => setIssueMailTarget(null)}
                    onIssued={(outgoingUpdate) => {
                        if (viewMail?.id === issueMailTarget?.id) {
                            setViewMail({ ...viewMail, ...outgoingUpdate });
                        }
                    }}
                    user={user}
                    profile={profile}
                />
            )}

            {/* مودال المحرر والمخاطبات الرسمية المعتمدة بنموذج Word (يُحمَّل فقط عند الفتح) */}
            {(showOfficialDocModal || !!editingOfficialDoc) && (
                <DivisionOfficialDocModal
                    isOpen={showOfficialDocModal}
                    editingOfficialDoc={editingOfficialDoc}
                    onClose={() => {
                        setShowOfficialDocModal(false);
                        setEditingOfficialDoc(null);
                    }}
                    departmentName={departmentName}
                    user={user}
                    profile={profile}
                />
            )}
        </div>
    );
}
