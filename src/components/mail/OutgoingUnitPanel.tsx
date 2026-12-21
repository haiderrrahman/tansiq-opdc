"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/firebase';
import { arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { CheckCircle, Clock, Search, Send, X, Sparkles } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { globalShowAlert } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import PartyAutocompleteInput from '@/components/PartyAutocompleteInput';
import { OutgoingStatusFilter } from './shared/mailTypes';
import { extractLetterFieldsWithQrAndOcr, safeArray } from './shared/mailHelpers';
import { buildAuditEntry } from './shared/mailAudit';
import { publishMailVerification, requestStampPdf } from './shared/mailStampRenderer';
import { previewNextMailNumber, reserveNextMailNumber } from '@/lib/mailCounters';

export function OutgoingUnitFilterToolbar({
    outgoingStatusFilter,
    setOutgoingStatusFilter,
    outgoingCounts,
    outgoingSearchQuery,
    setOutgoingSearchQuery,
}: {
    outgoingStatusFilter: OutgoingStatusFilter;
    setOutgoingStatusFilter: (val: OutgoingStatusFilter) => void;
    outgoingCounts: { all: number; ready: number; issued: number; drafts: number };
    outgoingSearchQuery: string;
    setOutgoingSearchQuery: (val: string) => void;
}) {
    return (
        <div className="bg-slate-100/70 dark:bg-slate-800/40 p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => setOutgoingStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                        outgoingStatusFilter === 'all'
                            ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                    }`}
                >
                    <span>📋 كافة الكتب</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/20 text-white font-mono">{outgoingCounts.all}</span>
                </button>

                <button
                    type="button"
                    onClick={() => setOutgoingStatusFilter('ready_for_issuance')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                        outgoingStatusFilter === 'ready_for_issuance'
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-400'
                            : 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50'
                    }`}
                >
                    <span className="relative flex h-2 w-2">
                        {outgoingCounts.ready > 0 && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span>⚡ بانتظار منح رقم الصادر</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono">{outgoingCounts.ready}</span>
                </button>

                <button
                    type="button"
                    onClick={() => setOutgoingStatusFilter('issued')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                        outgoingStatusFilter === 'issued'
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                            : 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50'
                    }`}
                >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>الكتب الصادرة المنجزة</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono">{outgoingCounts.issued}</span>
                </button>

                <button
                    type="button"
                    onClick={() => setOutgoingStatusFilter('draft_awaiting_signature')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                        outgoingStatusFilter === 'draft_awaiting_signature'
                            ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                            : 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50'
                    }`}
                >
                    <Clock className="w-3.5 h-3.5" />
                    <span>مسودات قيد توقيع المدير</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono">{outgoingCounts.drafts}</span>
                </button>
            </div>

            <div className="relative min-w-[220px]">
                <input
                    type="text"
                    value={outgoingSearchQuery}
                    onChange={e => setOutgoingSearchQuery(e.target.value)}
                    placeholder="بحث برقم الصادر، الموضوع، الجهة..."
                    className="w-full h-9 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500"
                />
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
        </div>
    );
}

export function OutgoingUnitDetailsSection({
    viewMail,
    isCentralOutgoingUnit,
    onOpenIssueModal,
}: {
    viewMail: any;
    isCentralOutgoingUnit: boolean;
    onOpenIssueModal: (target: any) => void;
}) {
    return (
        <>
            {/* Official Outgoing Unit Issuance Stamp */}
            {(viewMail.isIssued || viewMail.outgoingUnitStamp) && (
                <div className="bg-emerald-500/10 p-5 rounded-2xl border border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-500">
                            <CheckCircle className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400">توثيق وحدة الصادر المركزية (شعبة الإدارة والحاسبة)</p>
                            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">رقم الصادر الرسمي: <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{viewMail.number}</span></p>
                            <p className="text-xs font-bold text-slate-500">
                                تاريخ الإصدار: {viewMail.date} {viewMail.dispatchMethod ? `| طريقة الإرسال: ${viewMail.dispatchMethod}` : ''}
                            </p>
                            {viewMail.issuanceNotes && (
                                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">
                                    ملاحظات الصادر: {viewMail.issuanceNotes}
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="inline-block p-3 bg-white dark:bg-slate-800 rounded-xl border border-emerald-500/40 shadow-sm text-center">
                        <div className="text-[10px] font-black text-emerald-600 dark:text-emerald-400">ختم الصادر الرسمي</div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">{viewMail.issuedBy || 'مسؤول وحدة الصادر'}</p>
                        <p className="text-[10px] text-slate-400 mt-1 font-mono" dir="ltr">
                            {viewMail.issuedAt ? new Date(viewMail.issuedAt).toLocaleString('ar-IQ') : ''}
                        </p>
                    </div>
                </div>
            )}

            {/* Outgoing Unit Issuance Action Prompt */}
            {isCentralOutgoingUnit && !viewMail.isIssued && (viewMail.managerSignature || viewMail.stage === 'ready_for_outgoing_issuance' || viewMail.status?.includes('محال لوحدة الصادر')) && (
                <div className="bg-emerald-50 dark:bg-emerald-950/20 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-between gap-4">
                    <div>
                        <p className="text-sm font-black text-emerald-700 dark:text-emerald-300">الكتاب مصادق وموقع من الإدارة العليا</p>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">جاهز لمنح رقم الصادر وتصديره رسمياً من قبل وحدة الصادر.</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onOpenIssueModal(viewMail)}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm rounded-xl shadow-lg shadow-emerald-600/30 transition-all flex items-center gap-2 flex-shrink-0"
                    >
                        <CheckCircle className="w-4 h-4" /> منح رقم الصادر وتصدير رسمي
                    </button>
                </div>
            )}
        </>
    );
}

export function OutgoingIssuanceModal({
    issueMailTarget,
    onClose,
    onIssued,
    user,
    profile,
}: {
    issueMailTarget: any | null;
    onClose: () => void;
    onIssued: (updatedFields: Record<string, any>) => void;
    user: any;
    profile: any;
}) {
    const [issueNumber, setIssueNumber] = useState('');
    const [autoIssueNumber, setAutoIssueNumber] = useState(true);
    const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
    const [issueParty, setIssueParty] = useState('');
    const [issueDispatchMethod, setIssueDispatchMethod] = useState('بريد رسمي');
    const [issueNotes, setIssueNotes] = useState('');
    const [issuing, setIssuing] = useState(false);
    const [issueOcrBusy, setIssueOcrBusy] = useState(false);
    const [issueOcrStatus, setIssueOcrStatus] = useState('');

    const handleOcrFromAttachment = async () => {
        const src = issueMailTarget?.attachment;
        if (!src || typeof src !== 'string') return;
        setIssueOcrBusy(true);
        setIssueOcrStatus('جاري استخراج بيانات الكتاب...');
        try {
            let dataUrl = src;
            if (src.startsWith('/api/files/')) {
                const resp = await fetch(src);
                if (resp.ok) {
                    const blob = await resp.blob();
                    dataUrl = await new Promise<string>((resolve) => {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve(String(reader.result || ''));
                        reader.readAsDataURL(blob);
                    });
                }
            }
            if (dataUrl.startsWith('data:')) {
                const res = await extractLetterFieldsWithQrAndOcr({
                    compressedImage: dataUrl,
                    direction: 'outgoing',
                    departmentName: issueMailTarget?.sourceDepartment || 'الإدارة والحاسبة',
                    isLogistics: false,
                });
                if (res.fields) {
                    if (res.fields.party) setIssueParty(res.fields.party);
                    if (res.fields.date) setIssueDate(res.fields.date);
                    globalShowAlert('تم سحب البيانات تلقائياً — يمكنك المراجعة والتعديل ✓', 'success');
                }
                setIssueOcrStatus(res.statusMessage);
            }
        } catch {
            setIssueOcrStatus('تعذّر قراءة المرفق تلقائياً');
        } finally {
            setIssueOcrBusy(false);
        }
    };

    useEffect(() => {
        if (!issueMailTarget) return;
        const todayStr = new Date().toISOString().split('T')[0];
        setIssueParty(issueMailTarget.party && issueMailTarget.party !== 'خارج القسم' ? issueMailTarget.party : '');
        setIssueDate(todayStr);
        const existingValidNum =
            issueMailTarget.number &&
            issueMailTarget.number !== 'قيد التوقيع والإصدار' &&
            issueMailTarget.number !== 'بلا' &&
            issueMailTarget.number !== 'قيد الإصدار'
                ? String(issueMailTarget.number).trim()
                : '';

        if (existingValidNum) {
            setAutoIssueNumber(false);
            setIssueNumber(existingValidNum);
        } else {
            setAutoIssueNumber(true);
            setIssueNumber('');
            const year = parseInt(todayStr.slice(0, 4), 10) || new Date().getFullYear();
            void previewNextMailNumber('OUT', year).then((previewNum) => {
                if (previewNum) {
                    setIssueNumber((prev) => (prev ? prev : previewNum));
                }
            });
        }
        setIssueDispatchMethod('بريد رسمي');
        setIssueNotes('');
    }, [issueMailTarget]);

    const handleIssueOfficialOutgoing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!issueMailTarget) return;
        if (!autoIssueNumber && !issueNumber.trim()) {
            globalShowAlert('يرجى إدخال رقم الصادر الرسمي', 'warning');
            return;
        }

        setIssuing(true);
        try {
            const timestamp = new Date().toISOString();
            const issuerName = profile?.name || user?.email || 'موظف وحدة الصادر';
            const issuerUid = profile?.uid || user?.uid;
            const effectiveDate = issueDate || new Date().toISOString().split('T')[0];
            const outYear = parseInt(effectiveDate.slice(0, 4), 10) || new Date().getFullYear();

            let finalOutgoingNumber = issueNumber.trim();
            let outgoingCounterIdUsed: string | undefined;

            // إذا كان الترقيم تلقائياً (لم يُعدَّل يدوياً) نحجز رقماً ذرّياً عبر runTransaction
            if (autoIssueNumber || !finalOutgoingNumber) {
                const reserved = await reserveNextMailNumber({
                    type: 'OUT',
                    year: outYear,
                    updatedBy: issuerName,
                    updatedByUid: issuerUid || '',
                });
                finalOutgoingNumber = reserved.number;
                outgoingCounterIdUsed = reserved.counterId;
            }

            const forwards = safeArray(issueMailTarget.forwardedTo);
            const updatedForwards = forwards.map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === 'الإدارة والحاسبة') {
                    return {
                        ...(typeof f === 'string' ? { department: f } : f),
                        status: 'منجز',
                        completionNote: `تم منح رقم الصادر (${finalOutgoingNumber}) وتصدير الكتاب رسمياً`,
                        completionDate: timestamp,
                    };
                }
                return f;
            });

            updatedForwards.push({
                department: 'الإدارة والحاسبة',
                unit: 'وحدة الأرشفة',
                directive: `نسخة مؤرشفة من الصادر النهائي رقم (${finalOutgoingNumber}) بتاريخ (${effectiveDate}) إلى (${issueParty.trim() || issueMailTarget.party}).`,
                status: 'مؤرشف_صادر_نهائي',
                timestamp: timestamp,
                isArchiveCopy: true,
                archiveStage: 'outgoing_issuance',
                archiveNumber: finalOutgoingNumber,
                archiveDate: effectiveDate,
                archivedBy: issuerName,
            });

            const currentArchiveCopies = Array.isArray(issueMailTarget.archivedCopies) ? [...issueMailTarget.archivedCopies] : [];
            currentArchiveCopies.push({
                unit: 'وحدة الأرشفة',
                stage: 'outgoing_issuance',
                type: 'صادر_نهائي',
                timestamp: timestamp,
                outgoingNumber: finalOutgoingNumber,
                outgoingDate: effectiveDate,
                destination: issueParty.trim() || issueMailTarget.party,
                dispatchMethod: issueDispatchMethod,
                archivedBy: issuerName,
                notes: issueNotes.trim() || null,
            });

            const outgoingUpdate: any = {
                number: finalOutgoingNumber,
                date: effectiveDate,
                party: issueParty.trim() || issueMailTarget.party,
                ...(outgoingCounterIdUsed ? { outgoingCounterId: outgoingCounterIdUsed } : {}),
                isIssued: true,
                isDraft: false,
                stage: 'archived_outgoing',
                status: 'صادر رسمياً ومؤرشف',
                dispatchMethod: issueDispatchMethod,
                issuanceNotes: issueNotes.trim() || null,
                issuedAt: timestamp,
                issuedBy: issuerName,
                issuedByUid: issuerUid,
                forwardedTo: updatedForwards,
                archivedCopies: currentArchiveCopies,
                hasOutgoingArchiveCopy: true,
                outgoingUnitStamp: {
                    number: finalOutgoingNumber,
                    date: effectiveDate,
                    issuedBy: issuerName,
                    timestamp: timestamp,
                },
            };

            if (issueMailTarget.officialDocData) {
                outgoingUpdate.officialDocData = {
                    ...issueMailTarget.officialDocData,
                    outgoingNumber: finalOutgoingNumber,
                    outgoingDate: effectiveDate,
                };
            }

            const auditEntry = buildAuditEntry({
                action: 'outgoing_issued',
                profile,
                user,
                department: 'الإدارة والحاسبة',
                stage: 'archived_outgoing',
                note: `رقم الصادر الرسمي: ${finalOutgoingNumber} | إلى: ${issueParty.trim() || issueMailTarget.party} | طريقة الإرسال: ${issueDispatchMethod}`,
            });

            // ختم ملف الصادر النهائي إلكترونياً (رقم الصادر + التاريخ + التوقيع الرسمي + QR) مع حفظ الأصل دون حذف
            let stampedOutgoingSha = issueMailTarget.attachmentSha256;
            const srcAtt = issueMailTarget.attachment;
            if (typeof srcAtt === 'string' && srcAtt) {
                const stamped = await requestStampPdf({
                    mailId: issueMailTarget.id,
                    type: 'outgoing',
                    year: outYear,
                    attachmentUrl: srcAtt.startsWith('/api/files/') ? srcAtt : undefined,
                    attachmentBase64: srcAtt.startsWith('data:') ? srcAtt : undefined,
                    stampSpec: {
                        type: 'outgoing',
                        number: finalOutgoingNumber,
                        date: effectiveDate,
                        department: 'قسم التنسيق والمتابعة المركزي / وحدة الصادر',
                        signerName: issueMailTarget.managerSignature?.name || issueMailTarget.officialDocData?.signerName || 'مدير القسم',
                    },
                    signatureImageUrl: issueMailTarget.managerSignature?.signatureImage || null,
                });
                if (stamped.ok && stamped.url) {
                    outgoingUpdate.stampedOutgoingUrl = stamped.url;
                    if (stamped.sha256) {
                        outgoingUpdate.stampedOutgoingSha256 = stamped.sha256;
                        stampedOutgoingSha = stamped.sha256;
                    }
                }
            }

            await updateDoc(doc(db, 'admin_mail', issueMailTarget.id), {
                ...outgoingUpdate,
                auditTrail: arrayUnion(auditEntry),
            });
            outgoingUpdate.auditTrail = [...safeArray(issueMailTarget.auditTrail), auditEntry];

            await publishMailVerification({
                mailId: issueMailTarget.id,
                type: 'صادر',
                number: finalOutgoingNumber,
                date: effectiveDate,
                party: issueParty.trim() || issueMailTarget.party,
                statusLabel: 'معتمد وصادر رسمياً',
                signerName: issueMailTarget.managerSignature?.name || issueMailTarget.officialDocData?.signerName || issuerName,
                department: 'قسم التنسيق والمتابعة المركزي',
                sha256: stampedOutgoingSha,
            });

            try {
                await logActivity(
                    profile || user,
                    'منح رقم صادر وتصدير رسمي',
                    `تم منح رقم الصادر (${finalOutgoingNumber}) وتصدير الكتاب (${issueMailTarget.subject}) إلى (${issueParty.trim() || issueMailTarget.party}) عبر (${issueDispatchMethod})`,
                    { department: 'الإدارة والحاسبة', outgoingNumber: finalOutgoingNumber, mailId: issueMailTarget.id }
                );
            } catch {}

            if (issueMailTarget.originMailId) {
                try {
                    await updateDoc(doc(db, 'admin_mail', issueMailTarget.originMailId), {
                        replyOutgoingNumber: finalOutgoingNumber,
                        replyOutgoingDate: effectiveDate,
                        replyOutgoingMailId: issueMailTarget.id,
                        status: 'منجز بالكامل - صدر كتاب إجابة رسمي',
                        stage: 'completed',
                        completedAt: timestamp,
                    });
                } catch (err) {
                    console.warn('Could not update origin incoming mail doc:', err);
                }
            }

            soundEffects.playSuccessChime();
            globalShowAlert(`تم منح رقم الصادر (${finalOutgoingNumber}) وتصدير الكتاب رسمياً بنجاح!`, 'success');
            onIssued(outgoingUpdate);
            onClose();
            setIssueNumber('');
            setIssueNotes('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء إصدار وأرشفة الكتاب الصادر', 'error');
        } finally {
            setIssuing(false);
        }
    };

    if (typeof document === 'undefined') return null;

    return createPortal(
        <AnimatePresence>
            {issueMailTarget && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                    <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_50px_rgb(0,0,0,0.5)] w-full max-w-lg overflow-hidden border border-slate-300/60 dark:border-slate-700">
                        <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                <Send className="w-5 h-5 text-emerald-500" />
                                منح رقم الصادر وتصدير الكتاب رسمياً
                            </h3>
                            <button
                                type="button"
                                onClick={onClose}
                                className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleIssueOfficialOutgoing} className="p-6 space-y-4">
                            <div className="bg-emerald-500/10 p-3.5 rounded-2xl border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 font-bold space-y-2">
                                <div className="font-black text-sm">موضوع الكتاب: {issueMailTarget.subject}</div>
                                <div className="text-slate-600 dark:text-slate-400">
                                    الشعبة المصدر: {issueMailTarget.sourceDepartment || 'شعبة في القسم'}
                                    {issueMailTarget.originMailNumber && ` | إجابة على كتاب الوارد: ${issueMailTarget.originMailNumber}`}
                                </div>
                                {issueMailTarget.attachment && (
                                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                                        <button
                                            type="button"
                                            disabled={issueOcrBusy}
                                            onClick={() => void handleOcrFromAttachment()}
                                            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-black inline-flex items-center gap-1.5 disabled:opacity-50"
                                        >
                                            <Sparkles className="w-3.5 h-3.5" />
                                            <span>{issueOcrBusy ? 'جاري استخراج بيانات الكتاب...' : 'قراءة بيانات الكتاب تلقائياً (OCR)'}</span>
                                        </button>
                                        {issueOcrStatus && (
                                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">{issueOcrStatus}</span>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">رقم الصادر الرسمي *</label>
                                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                                            {autoIssueNumber ? 'ترقيم ذرّي تلقائي' : 'رقم يدوي'}
                                        </span>
                                    </div>
                                    <input
                                        required
                                        type="text"
                                        value={issueNumber}
                                        onChange={e => {
                                            setAutoIssueNumber(false);
                                            setIssueNumber(e.target.value);
                                        }}
                                        placeholder="مثال: 582"
                                        className="w-full h-11 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">تاريخ الصادر *</label>
                                    <input
                                        required
                                        type="date"
                                        value={issueDate}
                                        onChange={e => setIssueDate(e.target.value)}
                                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">الجهة الصادر إليها (إلى) *</label>
                                <PartyAutocompleteInput
                                    id="issue-party-input"
                                    required
                                    value={issueParty}
                                    onChange={val => setIssueParty(val)}
                                    placeholder="مثال: وزارة النفط / مكتب السيد الوزير"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">طريقة الإرسال</label>
                                <select
                                    value={issueDispatchMethod}
                                    onChange={e => setIssueDispatchMethod(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none"
                                >
                                    <option value="بريد رسمي">بريد رسمي (معتمد)</option>
                                    <option value="تسليم باليد">تسليم باليد (ذمة)</option>
                                    <option value="إلكتروني">إلكتروني (المنظومة)</option>
                                    <option value="بريد سريع">بريد سريع</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">ملاحظات الإصدار (اختياري)</label>
                                <textarea
                                    value={issueNotes}
                                    onChange={e => setIssueNotes(e.target.value)}
                                    rows={2}
                                    placeholder="أي ملاحظات حول المرفقات أو الأوليات..."
                                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-4">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors text-xs"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={issuing}
                                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2 text-xs disabled:opacity-50"
                                >
                                    <CheckCircle className="w-4 h-4" />
                                    {issuing ? 'جاري الإصدار والأرشفة...' : 'تأكيد منح الرقم وتصدير الكتاب رسمياً'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
}

export default OutgoingUnitFilterToolbar;
