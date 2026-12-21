"use client";

import React from 'react';
import { createPortal } from 'react-dom';
import { Eye, X, CheckCircle, Download, FileText, Printer, Trash2, Stamp, History, AlertTriangle, ShieldCheck } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import {
    OfficialDocumentData,
    exportOfficialDocx,
    printOfficialDocumentDirect,
    getSignerForDepartment,
    OFFICIAL_TEMPLATES,
    OfficialDocType,
} from '@/lib/officialDocumentTemplates';
import { safeArray } from './mailHelpers';
import MailLifecycleStepper from './MailLifecycleStepper';
import { AUDIT_ACTION_LABELS, RECEPTION_CHANNEL_LABELS, ReceptionChannel } from './mailAudit';
import { DivisionIncomingPanel, DivisionOutgoingSignatureSection } from '../DivisionHeadMailPanel';
import { DirectorOutgoingSignatureSection } from '../DirectorMarginPanel';
import { OutgoingUnitDetailsSection } from '../OutgoingUnitPanel';

interface MailDetailsModalProps {
    viewMail: any | null;
    setViewMail: (m: any | null) => void;
    mode: 'incoming' | 'outgoing';
    departmentName: string;
    isCentralOutgoingUnit: boolean;
    isProgrammer: boolean;
    branchUnits: string[];
    branchUsers: any[];
    user: any;
    profile: any;
    signatureUrl?: string | null;
    onDeleteMail: (mailId: string, mailNumber?: string) => void;
    onOpenOfficialDoc: (docData: OfficialDocumentData) => void;
    onOpenIssueModal: (target: any) => void;
}

export default function MailDetailsModal({
    viewMail,
    setViewMail,
    mode,
    departmentName,
    isCentralOutgoingUnit,
    isProgrammer,
    branchUnits,
    branchUsers,
    user,
    profile,
    signatureUrl,
    onDeleteMail,
    onOpenOfficialDoc,
    onOpenIssueModal,
}: MailDetailsModalProps) {
    if (typeof document === 'undefined') return null;

    return createPortal(
        <AnimatePresence>
            {viewMail && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                    <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-700 flex flex-col max-h-[90vh]">
                        <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                <FileText className={`w-5 h-5 ${mode === 'incoming' ? 'text-indigo-400' : 'text-sky-400'}`} />
                                {mode === 'incoming' ? 'تفاصيل البريد الوارد' : 'تفاصيل البريد الصادر'}
                            </h3>
                            <div className="flex items-center gap-2">
                                {isProgrammer && (
                                    <button
                                        type="button"
                                        onClick={() => onDeleteMail(viewMail.id, viewMail.number)}
                                        className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border border-rose-500/30 shadow-sm"
                                        title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                        <span>حذف البريد (المبرمج)</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setViewMail(null)}
                                    className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                            {/* شريط التتبع الحي الكامل لمسار الكتاب من البداية للنهاية */}
                            <MailLifecycleStepper mail={viewMail} />

                            <div className="space-y-4">
                                {(mode === 'incoming' || viewMail.type === 'وارد') && (
                                    <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-indigo-500/10 border-2 border-indigo-500/30 dark:border-indigo-500/40 shadow-sm space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                                                <Stamp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                                قيد الوارد الرسمي (قسم التنسيق والمتابعة المركزي)
                                            </span>
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono">
                                                وحدة الوارد
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-3">
                                            <div className="bg-white/80 dark:bg-slate-800/80 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">رقم الوارد</div>
                                                <div className="text-lg font-black font-mono text-indigo-700 dark:text-indigo-300 mt-0.5">
                                                    {viewMail.incomingNumber || viewMail.incomingStamp?.incomingNumber || viewMail.number}
                                                </div>
                                            </div>
                                            <div className="bg-white/80 dark:bg-slate-800/80 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">تاريخ تسجيل الوارد</div>
                                                <div className="text-sm font-bold font-mono text-slate-800 dark:text-white mt-1">
                                                    {viewMail.incomingDate || viewMail.incomingStamp?.incomingDate || viewMail.date}
                                                </div>
                                            </div>
                                            <div className="bg-white/80 dark:bg-slate-800/80 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">وقت التسجيل</div>
                                                <div className="text-sm font-bold font-mono text-slate-800 dark:text-white mt-1">
                                                    {viewMail.incomingTime || viewMail.incomingStamp?.incomingTime || '-'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">الموضوع</p>
                                        <p className="font-black text-slate-800 dark:text-white">{viewMail.subject}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">{mode === 'incoming' ? 'الجهة الواردة منها' : 'الجهة المرسل إليها'}</p>
                                        <p className="font-black text-slate-800 dark:text-white">
                                            {mode === 'incoming' ? (viewMail.party || '-') :
                                                (viewMail.isExternal ? 'خارج القسم' : (safeArray(viewMail.forwardedTo).find(f => f.department !== 'الإدارة والحاسبة' || viewMail.forwardedTo.length === 1)?.department || '-'))}
                                        </p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">{mode === 'incoming' ? 'رقم وتاريخ الكتاب الأصلي' : 'رقم وتاريخ الكتاب'}</p>
                                        <p className="font-black text-slate-800 dark:text-white font-mono">{viewMail.number} | {viewMail.date}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">نوع البريد</p>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className={`px-3 py-1 rounded-lg text-xs font-black border ${viewMail.type === 'صادر' ? 'bg-sky-500/10 text-sky-500 border-sky-500/20' : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'}`}>{viewMail.type}</span>
                                            {viewMail.receptionChannel && RECEPTION_CHANNEL_LABELS[viewMail.receptionChannel as ReceptionChannel] && (
                                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
                                                    {RECEPTION_CHANNEL_LABELS[viewMail.receptionChannel as ReceptionChannel]}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {viewMail.stage === 'returned_for_amendment' && viewMail.returnNote && (
                                    <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500/35 space-y-1.5">
                                        <div className="text-xs font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                                            <AlertTriangle className="w-4 h-4 shrink-0" />
                                            <span>مُعاد للموظف للتعديل بواسطة: {viewMail.returnedBy || 'مسؤول الشعبة'}</span>
                                        </div>
                                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                                            {viewMail.returnNote}
                                        </p>
                                    </div>
                                )}

                                {/* ── بطاقة الوثيقة الرسمية المعتمدة (Word Template Card & Actions) ── */}
                                {viewMail.officialDocData ? (
                                    <div className="bg-gradient-to-r from-blue-900/30 via-indigo-900/20 to-slate-900/40 p-4 rounded-2xl border-2 border-blue-500/30 dark:border-blue-500/40 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md">
                                        <div className="flex items-center gap-3">
                                            <div className="w-12 h-12 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-cyan-300">
                                                <FileText className="w-6 h-6" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-black text-cyan-400">وثيقة رسمية معتمدة ({viewMail.officialDocData.titleBadge || 'Word'})</span>
                                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono">IMS/04/F2</span>
                                                </div>
                                                <p className="text-sm font-bold text-slate-800 dark:text-white mt-0.5">
                                                    الموقع: <span className="font-black">{viewMail.officialDocData.signerName}</span> ({viewMail.officialDocData.signerTitle})
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                                            <button
                                                type="button"
                                                onClick={() => onOpenOfficialDoc(viewMail.officialDocData)}
                                                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                                            >
                                                <Eye className="w-4 h-4 text-cyan-400" />
                                                <span>معاينة وتعديل</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => exportOfficialDocx(viewMail.officialDocData)}
                                                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-600/30"
                                            >
                                                <Download className="w-4 h-4" />
                                                <span>تحميل Word (.docx)</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => printOfficialDocumentDirect(viewMail.officialDocData)}
                                                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                                            >
                                                <Printer className="w-4 h-4" />
                                                <span>طباعة A4</span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-3 bg-slate-100 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                            تحويل هذا البريد إلى وثيقة رسمية معتمدة بصيغة Word (كود IMS/04/F2)
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const isDiv = departmentName !== 'مكتب مدير القسم' && departmentName !== 'الإدارة والحاسبة';
                                                const dType: OfficialDocType = isDiv ? 'div_memo' : 'dept_memo';
                                                const template = { ...OFFICIAL_TEMPLATES[dType] };
                                                const signer = getSignerForDepartment(departmentName, dType);
                                                onOpenOfficialDoc({
                                                    ...template,
                                                    sourceDepartment: departmentName,
                                                    targetParty: '',
                                                    subject: '',
                                                    outgoingNumber: '',
                                                    outgoingDate: new Date().toISOString().split('T')[0],
                                                    bodyText: '',
                                                    signerName: signer.name,
                                                    signerTitle: signer.title,
                                                    signerRoleType: signer.roleType,
                                                });
                                            }}
                                            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
                                        >
                                            <FileText className="w-3.5 h-3.5" />
                                            <span>فتح في محرر Word الرسمي</span>
                                        </button>
                                    </div>
                                )}
                            </div>

                            {mode === 'incoming' && (
                                <DivisionIncomingPanel
                                    viewMail={viewMail}
                                    setViewMail={setViewMail}
                                    departmentName={departmentName}
                                    branchUnits={branchUnits}
                                    branchUsers={branchUsers}
                                    user={user}
                                    profile={profile}
                                    signatureUrl={signatureUrl}
                                />
                            )}

                            {mode === 'outgoing' && (
                                <div className="space-y-4">
                                    <DivisionOutgoingSignatureSection
                                        viewMail={viewMail}
                                        setViewMail={setViewMail}
                                        departmentName={departmentName}
                                        user={user}
                                        profile={profile}
                                        signatureUrl={signatureUrl}
                                    />
                                    <DirectorOutgoingSignatureSection
                                        viewMail={viewMail}
                                        setViewMail={setViewMail}
                                        user={user}
                                        profile={profile}
                                        signatureUrl={signatureUrl}
                                    />
                                    <OutgoingUnitDetailsSection
                                        viewMail={viewMail}
                                        isCentralOutgoingUnit={isCentralOutgoingUnit}
                                        onOpenIssueModal={onOpenIssueModal}
                                    />
                                </div>
                            )}

                            {(viewMail.stampedOutgoingUrl || viewMail.stampedAttachmentUrl) && (
                                <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-cyan-500/15 border-2 border-emerald-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-500 shrink-0">
                                            <ShieldCheck className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <div className="text-xs font-black text-emerald-700 dark:text-emerald-300">النسخة المختومة إلكترونياً (PDF + QR)</div>
                                            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                                                تتضمن الختم الإلكتروني ورمز التحقق من صحة الصدور مع بقاء النسخة الأصلية محفوظة
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <a
                                            href={viewMail.stampedOutgoingUrl || viewMail.stampedAttachmentUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-md shadow-emerald-600/25"
                                        >
                                            <Download className="w-4 h-4" />
                                            <span>فتح النسخة المختومة</span>
                                        </a>
                                        <a
                                            href={`/track/mail/${encodeURIComponent(viewMail.id)}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-black inline-flex items-center gap-1.5 border border-cyan-500/30"
                                        >
                                            <ShieldCheck className="w-4 h-4" />
                                            <span>صفحة صحة الصدور</span>
                                        </a>
                                    </div>
                                </div>
                            )}

                            {viewMail.attachment && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                                            <FileText className="w-4 h-4 text-indigo-500" />
                                            <span>مرفق الكتاب الرسمي:</span>
                                        </h4>
                                        {(mode === 'incoming' || viewMail.type === 'وارد') && (
                                            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                                <Stamp className="w-3 h-3" />
                                                <span>مطبوع عليه ختم الوارد الرسمي</span>
                                            </span>
                                        )}
                                    </div>
                                    <DocumentZoomViewer
                                        src={viewMail.attachment}
                                        alt={`مرفق كتاب ${viewMail.number || ''}`}
                                        filename={`كتاب_${viewMail.number || 'رسمي'}`}
                                        stamp={mode === 'incoming' || viewMail.type === 'وارد' ? {
                                            type: 'incoming',
                                            number: String(viewMail.incomingNumber || viewMail.incomingStamp?.incomingNumber || viewMail.number || ''),
                                            date: String(viewMail.incomingDate || viewMail.incomingStamp?.incomingDate || viewMail.date || ''),
                                            time: viewMail.incomingTime || viewMail.incomingStamp?.incomingTime || '',
                                            party: viewMail.party,
                                        } : (viewMail.isIssued ? {
                                            type: 'outgoing',
                                            number: String(viewMail.number || ''),
                                            date: String(viewMail.date || ''),
                                            party: viewMail.party,
                                        } : undefined)}
                                    />
                                </div>
                            )}

                            {(viewMail.lastCompletionAttachment || viewMail.completionAttachment || (Array.isArray(viewMail.forwardedTo) && viewMail.forwardedTo.some((f: any) => f?.completionAttachment))) && (
                                <div className="space-y-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                                            <CheckCircle className="w-4 h-4" />
                                            <span>كتاب الرد / أوليات الإنجاز المتخذة (سكنر):</span>
                                        </h4>
                                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                            <Stamp className="w-3 h-3" />
                                            <span>مرفق الإجراء المنفذ</span>
                                        </span>
                                    </div>
                                    <DocumentZoomViewer
                                        src={viewMail.lastCompletionAttachment || viewMail.completionAttachment || (Array.isArray(viewMail.forwardedTo) ? viewMail.forwardedTo.find((f: any) => f?.completionAttachment)?.completionAttachment : '')}
                                        alt={`كتاب الرد - ${viewMail.number || ''}`}
                                        filename={`كتاب_رد_${viewMail.number || 'منجز'}`}
                                    />
                                </div>
                            )}
                            {Array.isArray(viewMail.auditTrail) && viewMail.auditTrail.length > 0 && (
                                <div className="space-y-2.5 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                                    <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                                        <History className="w-4 h-4 text-cyan-500" />
                                        <span>سجل التدقيق وحركة الكتاب ({viewMail.auditTrail.length})</span>
                                    </h4>
                                    <div className="space-y-2">
                                        {[...viewMail.auditTrail].reverse().map((entry: any, idx: number) => (
                                            <div key={idx} className="p-3 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                                <div className="space-y-0.5">
                                                    <div className="font-black text-slate-800 dark:text-white flex items-center gap-2 flex-wrap">
                                                        <span>{AUDIT_ACTION_LABELS[entry.action] || entry.action}</span>
                                                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                                            {entry.actorName || 'موظف'}
                                                        </span>
                                                        {entry.department && (
                                                            <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400">
                                                                ({entry.department})
                                                            </span>
                                                        )}
                                                    </div>
                                                    {entry.note && (
                                                        <p className="text-slate-600 dark:text-slate-300 font-bold leading-relaxed">{entry.note}</p>
                                                    )}
                                                </div>
                                                <span className="text-[10px] text-slate-400 font-mono shrink-0" dir="ltr">
                                                    {entry.timestamp ? new Date(entry.timestamp).toLocaleString('ar-IQ') : ''}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
}
