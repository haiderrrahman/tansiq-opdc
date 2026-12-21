"use client";

import { scannerPing, scannerFetchScan, openScannerSetup } from '@/lib/scannerBridge';
import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, addDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { buildAuditEntry } from '@/components/mail/shared/mailAudit';
import { extractLetterFieldsWithQrAndOcr } from '@/components/mail/shared/mailHelpers';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { Mail, CheckCircle2, Clock, Eye, Download, Send, AlertCircle, FileText, UserCheck, Check, X, Building, ArrowLeft, Printer, UploadCloud, PenTool, Sparkles, HelpCircle } from 'lucide-react';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import PartyAutocompleteInput from '@/components/PartyAutocompleteInput';
import { compressDocumentScan } from '@/lib/imageCompression';
import { uploadMailAttachmentWithMeta } from '@/components/mail/shared/mailHelpers';
import { logActivity } from '@/lib/activityLog';
import OfficialDocumentModal from '@/components/OfficialDocumentModal';
import { OfficialDocumentData } from '@/lib/officialDocumentTemplates';

export default function EmployeeForwardedMailTab() {
    const { user, profile } = useAuth() as any;
    const [mailList, setMailList] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedMail, setSelectedMail] = useState<any | null>(null);
    const [viewAttachmentUrl, setViewAttachmentUrl] = useState<string | null>(null);

    // Form for Action / Completion
    const [showCompleteModal, setShowCompleteModal] = useState(false);
    const [actionNote, setActionNote] = useState('');
    const [replyLetterNumber, setReplyLetterNumber] = useState('');
    const [completing, setCompleting] = useState(false);

    // New Outgoing Draft States
    const [completionType, setCompletionType] = useState<'with_outgoing' | 'internal_only'>('with_outgoing');
    const [draftSubject, setDraftSubject] = useState('');
    const [draftParty, setDraftParty] = useState('');
    const [draftAttachment, setDraftAttachment] = useState<string | null>(null);
    const [draftFileUploading, setDraftFileUploading] = useState(false);
    const [showOfficialDocModal, setShowOfficialDocModal] = useState(false);
    const [officialDocData, setOfficialDocData] = useState<OfficialDocumentData | null>(null);

    const handleSaveOfficialDocFromEmployee = async (docData: OfficialDocumentData) => {
        setOfficialDocData(docData);
        if (docData.subject) setDraftSubject(docData.subject);
        if (docData.targetParty) setDraftParty(docData.targetParty);
        setShowOfficialDocModal(false);
        globalShowAlert('تم إعداد وحفظ مسودة النموذج الرسمي بنجاح في الإجراء!', 'success');
    };

    const currentUid = user?.uid;
    const currentName = profile?.name || user?.displayName || 'الموظف';

    useEffect(() => {
        if (!user) return;

        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allMail = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

            // تصفية البريد المحال إلى هذا الموظف حصراً
            const myMail = allMail.filter((m: any) => {
                const isTargetDirectly = m.targetEmployeeId === currentUid || (m.targetEmployeeName && currentName && m.targetEmployeeName.trim() === currentName.trim());
                
                const hasBranchAssignment = Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) =>
                    Array.isArray(f.assignments) && f.assignments.some((a: any) => 
                        a.assignedToUid === currentUid || 
                        (a.assignedToName && currentName && a.assignedToName.trim() === currentName.trim())
                    )
                );

                return isTargetDirectly || hasBranchAssignment;
            });

            setMailList(myMail);
            setLoading(false);
        }, (error) => {
            console.error(error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [user, currentUid, currentName]);

    // تسجيل ختم القراءة عند فتح الموظف للكتاب
    const handleOpenMail = async (m: any) => {
        setSelectedMail(m);

        try {
            await logActivity(
                profile || user,
                'قراءة كتاب',
                `قام الموظف بقراءة/معاينة الكتاب رقم: ${m.number || '-'} بعنوان: "${m.subject || '-'}"`,
                {
                    mailId: m.id,
                    mailNumber: m.number,
                    subject: m.subject,
                    uid: currentUid,
                    employeeId: currentUid
                }
            );
        } catch {}

        const receipts = Array.isArray(m.readReceipts) ? [...m.readReceipts] : [];
        const alreadyRead = receipts.some((r: any) => r.userId === currentUid);

        if (!alreadyRead) {
            try {
                receipts.push({
                    userId: currentUid,
                    userName: currentName,
                    readAt: new Date().toISOString()
                });

                await updateDoc(doc(db, 'admin_mail', m.id), {
                    readReceipts: receipts
                });
                soundEffects.playSuccessChime();
            } catch (err) {
                console.error("Failed to mark as read:", err);
            }
        }
    };

    const openCompletionModalForMail = (m: any) => {
        setSelectedMail(m);
        setDraftSubject(`إجابة وموقف بخصوص: ${m.subject || ''}`);
        setDraftParty(m.party || '');
        setDraftAttachment(null);
        setDraftOcrStatus('');
        setActionNote('');
        setReplyLetterNumber('');
        setCompletionType('with_outgoing');
        setShowCompleteModal(true);
    };

    const [draftOcrBusy, setDraftOcrBusy] = useState(false);
    const [draftOcrStatus, setDraftOcrStatus] = useState('');

    const runDraftAutoRead = async (compressed: string) => {
        setDraftOcrBusy(true);
        setDraftOcrStatus('جاري استخراج بيانات الكتاب...');
        try {
            const dept = profile?.department || user?.department || selectedMail?.targetEmployeeDepartment || '';
            const res = await extractLetterFieldsWithQrAndOcr({
                compressedImage: compressed,
                direction: 'outgoing',
                departmentName: dept,
                isLogistics: String(dept).includes('اللوجستية'),
            });
            if (res.fields) {
                if (res.fields.subject) setDraftSubject(res.fields.subject);
                if (res.fields.party) setDraftParty(res.fields.party);
                if (res.fields.number) setReplyLetterNumber(res.fields.number);
                globalShowAlert('تم سحب البيانات تلقائياً — يمكنك المراجعة والتعديل ✓', 'success');
            }
            setDraftOcrStatus(res.statusMessage);
        } catch {
            setDraftOcrStatus('تم ضغط وإرفاق الكتاب بنجاح — يمكنك المراجعة أو إكمال الحقول');
        } finally {
            setDraftOcrBusy(false);
        }
    };

    const handleDraftFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setDraftFileUploading(true);
            const compressed = await compressDocumentScan(file);
            setDraftAttachment(compressed);
            void runDraftAutoRead(compressed);
        } catch (err) {
            console.error(err);
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = reader.result as string;
                setDraftAttachment(res);
                void runDraftAutoRead(res);
            };
            reader.readAsDataURL(file);
        } finally {
            setDraftFileUploading(false);
        }
    };

    const handleDraftScanner = async () => {
        globalShowAlert('جاري فحص اتصال السكنر...', 'info');
        try {
            const pingCheck = await scannerPing();
            if (!pingCheck.ok) throw new Error('Bridge offline');
        } catch {
            openScannerSetup();
            return;
        }

        try {
            globalShowAlert('تم الاتصال بالسكنر! يرجى وضع المستند وتأكيد السحب...', 'info');
            const response = await scannerFetchScan();
            if (!response.ok) throw new Error('فشل السحب من الماسح الضوئي');
            const data = await response.json();
            if (data?.image) {
                const compressed = await compressDocumentScan(data.image);
                setDraftAttachment(compressed);
                void runDraftAutoRead(compressed);
            }
        } catch (err: any) {
            globalShowAlert(err?.message || 'تعذر سحب المستند من السكنر', 'error');
        }
    };

    // حفظ إجراء الموظف وإنجاز المعاملة مع رفع كتاب صادر لمدير القسم
    const handleCompleteAction = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedMail) return;

        if (completionType === 'with_outgoing') {
            if (!draftSubject.trim()) {
                globalShowAlert('يرجى كتابة موضوع الكتاب الصادر الجديد', 'warning');
                return;
            }
            if (!draftParty.trim()) {
                globalShowAlert('يرجى تحديد الجهة المرسل إليها الكتاب الصادر', 'warning');
                return;
            }
        }

        setCompleting(true);

        try {
            const timestamp = new Date().toISOString();
            const dateStr = new Date().toLocaleDateString('en-CA');

            const employeeBranch = profile?.department || user?.department || selectedMail.targetEmployeeDepartment || 'شعبة المتابعة اللوجستية';

            const currentAssignments = Array.isArray(selectedMail.employeeActions) ? [...selectedMail.employeeActions] : [];
            currentAssignments.push({
                employeeId: currentUid,
                employeeName: currentName,
                actionNote: actionNote,
                completionType: completionType,
                draftSubject: completionType === 'with_outgoing' ? draftSubject : null,
                draftParty: completionType === 'with_outgoing' ? draftParty : null,
                replyLetterNumber: replyLetterNumber || null,
                completedAt: timestamp,
                status: completionType === 'with_outgoing' ? 'منجز - رُفعت مسودة لمسؤول الشعبة' : 'منجز'
            });

            // مسار الإحالات المحدث بحيث يظهر لمسؤول الشعبة للتدقيق والمصادقة
            const forwards = Array.isArray(selectedMail.forwardedTo) ? [...selectedMail.forwardedTo] : [];
            let updatedForwards = forwards;

            if (completionType === 'with_outgoing') {
                const branchIdx = updatedForwards.findIndex(f => {
                    const dept = typeof f === 'string' ? f : f.department;
                    return dept === employeeBranch;
                });

                const branchDirective = {
                    department: employeeBranch,
                    directive: `مسودة إجراء مرفوعة من الموظف (${currentName}) لمسؤول الشعبة للتدقيق والمصادقة والتوقيع قبل الإحالة للإدارة ومدير القسم.`,
                    status: 'بانتظار مصادقة وتوقيع مسؤول الشعبة',
                    timestamp: timestamp,
                    preparedBy: currentName,
                    draftSubject: draftSubject
                };

                if (branchIdx >= 0) {
                    updatedForwards[branchIdx] = {
                        ...(typeof updatedForwards[branchIdx] === 'string' ? { department: updatedForwards[branchIdx] } : updatedForwards[branchIdx]),
                        ...branchDirective
                    };
                } else {
                    updatedForwards.push(branchDirective);
                }
            }

            const wasReturned = selectedMail.stage === 'returned_for_amendment';
            const nextStage = completionType === 'with_outgoing' ? 'awaiting_division_head_signature' : 'completed';
            const auditEntry = buildAuditEntry({
                action: completionType === 'with_outgoing'
                    ? (wasReturned ? 'draft_resubmitted' : 'draft_submitted')
                    : 'completed_by_division',
                profile,
                user,
                department: employeeBranch,
                stage: nextStage,
                note: completionType === 'with_outgoing'
                    ? `مسودة صادر: ${draftSubject} (إلى: ${draftParty})`
                    : actionNote,
            });

            const updatePayload: any = {
                employeeActions: currentAssignments,
                employeeStatus: completionType === 'with_outgoing' ? 'مسودة إجراء مرفوعة لمسؤول الشعبة' : 'منجز',
                status: completionType === 'with_outgoing' ? 'مسودة إجراء مرفوعة لمسؤول الشعبة للتدقيق والمصادقة' : 'منجز',
                stage: nextStage,
                forwardedTo: updatedForwards,
                lastActionAt: timestamp,
                auditTrail: arrayUnion(auditEntry),
                ...(wasReturned ? { returnNote: null, returnedBy: null, returnedAt: null } : {}),
            };

            if (completionType === 'with_outgoing') {
                // رفع مسودة الكتاب مرة واحدة فقط على قرص VPS دون تخزين Base64 في Firestore
                let uploadedDraftUrl: string | null = draftAttachment || null;
                if (draftAttachment && draftAttachment.startsWith('data:')) {
                    const uploaded = await uploadMailAttachmentWithMeta(draftAttachment, 'outgoing', new Date().getFullYear());
                    uploadedDraftUrl = uploaded.url;
                }
                // حفظ إجراء الصادر ومسودته على نفس سجل المعاملة مباشرة في قاعدة البيانات دون تكرار
                updatePayload.outgoingProcedure = {
                    subject: draftSubject,
                    party: draftParty,
                    attachment: uploadedDraftUrl,
                    preparedBy: currentName,
                    preparedByUid: currentUid,
                    employeeNotes: actionNote,
                    sourceDepartment: employeeBranch,
                    date: dateStr,
                    preparedAt: timestamp,
                    status: 'بانتظار مصادقة وتوقيع مسؤول الشعبة'
                };
                if (officialDocData) {
                    updatePayload.officialDocData = officialDocData;
                }
                updatePayload.requiresBranchHeadSignature = true;
                updatePayload.requiresManagerSignature = true;
                updatePayload.isDraft = true;
            }

            await updateDoc(doc(db, 'admin_mail', selectedMail.id), updatePayload);

            try {
                await logActivity(
                    profile || user,
                    completionType === 'with_outgoing' ? 'رفع مسودة إجراء لمسؤول الشعبة' : 'إنجاز بريد محال للموظف',
                    completionType === 'with_outgoing'
                        ? `قام الموظف (${currentName}) بإنجاز البريد ورفع مسودة إجراء إلى مسؤول شعبته (${employeeBranch}) بعنوان: (${draftSubject})`
                        : `قام الموظف بإنجاز البريد المحال: (${selectedMail.subject}) بملاحظة: (${actionNote})`,
                    { department: employeeBranch, mailId: selectedMail.id }
                );
            } catch {}

            soundEffects.playSuccessChime();
            if (completionType === 'with_outgoing') {
                globalShowAlert('تم رفع مسودة الإجراء بنجاح إلى مسؤول شعبتك للتدقيق والمصادقة والتوقيع تمهيداً لرفعها لمدير القسم والإدارة!', 'success');
            } else {
                globalShowAlert('تم توثيق إنجاز المعاملة وحفظها بنجاح', 'success');
            }
            setShowCompleteModal(false);
            setActionNote('');
            setDraftSubject('');
            setDraftParty('');
            setDraftAttachment(null);
            setReplyLetterNumber('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء حفظ الإنجاز', 'error');
        } finally {
            setCompleting(false);
        }
    };

    if (loading) {
        return (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
                <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-sm font-bold text-slate-500">جاري تحميل بريدك المحال...</span>
            </div>
        );
    }

    if (mailList.length === 0) {
        return (
            <div className="p-12 text-center rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-cyan-500/10 flex items-center justify-center text-cyan-500">
                    <Mail className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-slate-800 dark:text-white mb-1">لا يوجد بريد محال إليك حالياً</h3>
                <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    أي كتاب رسمي يُحال إلى عهدتك من قبل مدير القسم أو الوكيل أو مسؤول الشعبة سيظهر هنا فوراً مع إشعار مسرحي وتنبيه صوتي.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
                <div>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <Mail className="w-6 h-6 text-cyan-500" />
                        <span>البريد والكتب الرسمية المحالة إلى عهدتك ({mailList.length})</span>
                    </h3>
                    <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 mt-1">
                        هنا الكتب المحالة لك — اضغط على أي كتاب لقراءته أو الرد عليه ورفع مسودة الصادر بسهولة.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {mailList.map((item) => {
                    const myReceipt = Array.isArray(item.readReceipts) && item.readReceipts.find((r: any) => r.userId === currentUid);
                    const isRead = !!myReceipt;
                    const myActions = Array.isArray(item.employeeActions) ? item.employeeActions.filter((a: any) => a.employeeId === currentUid) : [];
                    const isReturnedForAmendment = item.stage === 'returned_for_amendment';
                    const isCompleted = !isReturnedForAmendment && (myActions.some((a: any) => a.status === 'منجز' || a.status === 'منجز - رُفع كتاب صادر') || item.employeeStatus?.includes('منجز'));

                    return (
                        <div 
                            key={item.id}
                            className={`p-5 rounded-2xl border transition-all ${
                                isCompleted
                                    ? 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-90'
                                    : !isRead 
                                        ? 'bg-gradient-to-r from-cyan-500/10 via-blue-500/5 to-white dark:to-slate-900 border-cyan-500/40 shadow-lg shadow-cyan-500/5 ring-1 ring-cyan-500/20'
                                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 shadow-sm'
                            }`}
                        >
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700/60">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-black">
                                        كتاب رقم: {item.number || 'بلا'}
                                    </span>
                                    <span className="text-xs text-slate-500 font-bold flex items-center gap-1">
                                        <Clock className="w-3.5 h-3.5" /> {item.date || '-'}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold">
                                        الجهة: {item.party || '-'}
                                    </span>
                                </div>

                                <div className="flex items-center gap-2">
                                    {isReturnedForAmendment ? (
                                        <span className="px-3 py-1 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-black flex items-center gap-1.5 animate-pulse">
                                            <Clock className="w-3.5 h-3.5" />
                                            <span>مُعاد للتعديل من مسؤول الشعبة</span>
                                        </span>
                                    ) : isCompleted ? (
                                        <span className="px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-black flex items-center gap-1.5">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            <span>{item.employeeStatus || 'تم الإنجاز'}</span>
                                        </span>
                                    ) : (
                                        <span className="px-3 py-1 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-xs font-black flex items-center gap-1.5 animate-pulse">
                                            <Clock className="w-3.5 h-3.5" />
                                            <span>مطلوب الإجراء</span>
                                        </span>
                                    )}

                                    {!isRead && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                                            جديد لم يُقرأ
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* موضوع وتوجيه الكتاب */}
                            <div className="py-3 space-y-2">
                                <h4 className="text-base font-black text-slate-900 dark:text-white">
                                    {item.subject}
                                </h4>

                                {isReturnedForAmendment && item.returnNote && (
                                    <div className="p-3.5 rounded-xl bg-rose-500/10 border-2 border-rose-500/35 text-xs space-y-1">
                                        <span className="font-black text-rose-700 dark:text-rose-300 block">
                                            ⚠️ ملاحظة مسؤول الشعبة ({item.returnedBy || 'مسؤول الشعبة'}) — يرجى التعديل وإعادة الرفع:
                                        </span>
                                        <p className="font-bold text-slate-900 dark:text-white leading-relaxed">
                                            {item.returnNote}
                                        </p>
                                    </div>
                                )}

                                {item.directorMargin && (
                                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs">
                                        <span className="font-black text-amber-700 dark:text-amber-400 block mb-1">
                                            ✍️ تهميش وتوجيه الإدارة العليا:
                                        </span>
                                        <p className="font-bold text-slate-800 dark:text-slate-200">
                                            {item.directorMargin.marginText || item.directorMargin}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* الإجراءات والأزرار */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-700/60">
                                <div className="text-xs text-slate-400 font-bold flex items-center gap-1">
                                    {isRead ? (
                                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                            <CheckCircle2 className="w-3.5 h-3.5" /> تم فتح الكتاب والاطلاع
                                        </span>
                                    ) : (
                                        <span>بانتظار قراءتك لتوثيق الختم</span>
                                    )}
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => handleOpenMail(item)}
                                        className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                        <Eye className="w-4 h-4 text-cyan-500" />
                                        <span>عرض الكتاب والمرفق</span>
                                    </button>

                                    {!isCompleted && (
                                        <button
                                            onClick={() => openCompletionModalForMail(item)}
                                            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
                                        >
                                            <Check className="w-4 h-4" />
                                            <span>{isReturnedForAmendment ? 'تعديل وإعادة رفع المسودة' : 'إنجاز ورفع كتاب صادر جديد'}</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* سجل إجراءات الموظف السابقة إن وجدت */}
                            {myActions.length > 0 && (
                                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700/60 text-xs space-y-2">
                                    <span className="font-black text-slate-600 dark:text-slate-300">سجل إجراءاتك وكتب الصادر المرفوعة:</span>
                                    {myActions.map((act: any, idx: number) => (
                                        <div key={idx} className="bg-slate-100 dark:bg-slate-700/50 p-3 rounded-xl font-bold text-slate-700 dark:text-slate-300 space-y-1">
                                            <p className="text-slate-800 dark:text-white">{act.actionNote}</p>
                                            {act.draftSubject && (
                                                <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400 font-black text-xs">
                                                    <PenTool className="w-3.5 h-3.5" />
                                                    <span>مسودة الصادر المرفوعة: {act.draftSubject} (إلى: {act.draftParty})</span>
                                                </div>
                                            )}
                                            {act.replyLetterNumber && (
                                                <p className="text-emerald-600 dark:text-emerald-400 font-mono">رقم كتاب الإجابة: {act.replyLetterNumber}</p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* نافذة عرض الكتاب والمرفق */}
            {selectedMail && !showCompleteModal && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
                    <div className="relative w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                            <div>
                                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                                    تفاصيل الكتاب: {selectedMail.subject}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    رقم: {selectedMail.number} | تاريخ: {selectedMail.date} | الجهة: {selectedMail.party}
                                </p>
                            </div>
                            <button 
                                onClick={() => setSelectedMail(null)}
                                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar flex-1">
                            {selectedMail.directorMargin && (
                                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                                    <h4 className="font-black text-amber-600 dark:text-amber-400 text-sm mb-1">
                                        ✍️ تهميش الإدارة العليا:
                                    </h4>
                                    <p className="text-sm font-bold text-slate-800 dark:text-white whitespace-pre-wrap">
                                        {selectedMail.directorMargin.marginText || selectedMail.directorMargin}
                                    </p>
                                    <span className="text-[11px] text-slate-400 block mt-2">
                                        بواسطة: {selectedMail.directorMargin.marginedBy || 'مدير القسم'}
                                    </span>
                                </div>
                            )}

                            {selectedMail.attachment ? (
                                <div className="space-y-2">
                                    <h4 className="text-sm font-black text-slate-800 dark:text-white">مرفق الكتاب الرسمي:</h4>
                                    <DocumentZoomViewer 
                                        src={selectedMail.attachment} 
                                        alt={`مرفق كتاب ${selectedMail.number || ''}`}
                                        filename={`كتاب_${selectedMail.number || 'رسمي'}`}
                                    />
                                </div>
                            ) : (
                                <div className="p-8 text-center bg-slate-50 dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 font-bold text-sm">
                                    لا يوجد مرفق مصور لهذا الكتاب
                                </div>
                            )}
                        </div>

                        <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                            <button
                                onClick={() => openCompletionModalForMail(selectedMail)}
                                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-600/30"
                            >
                                <Check className="w-4 h-4" /> إنجاز ورفع كتاب صادر جديد
                            </button>
                            <button
                                onClick={() => setSelectedMail(null)}
                                className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-sm"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة توثيق الإنجاز ورفع كتاب صادر جديد لمدير القسم */}
            {showCompleteModal && selectedMail && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in overflow-y-auto">
                    <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl p-6 sm:p-8 my-8 max-h-[92vh] overflow-y-auto custom-scrollbar">
                        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-slate-700">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                                    <PenTool className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-slate-900 dark:text-white">
                                        إنجاز المعاملة وإعداد كتاب الصادر
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                                        الكتاب الوارد رقم: {selectedMail.number} | {selectedMail.subject}
                                    </p>
                                </div>
                            </div>
                            <button onClick={() => setShowCompleteModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* تنويه النظام حول مسار الصادر المعتمد */}
                        <div className="p-3.5 mb-5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-800 dark:text-cyan-200 font-bold flex items-start gap-2.5">
                            <Sparkles className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                            <span>
                                سياق الأتمتة الحكومية: عند رفع مسودة الإجراء أو الكتاب الصادر، تتحول أولاً إلى <strong>مسؤول شعبتك</strong> للتدقيق والمصادقة والتوقيع، ثم يرفعها مسؤول الشعبة إلى <strong>مدير قسم التنسيق والمتابعة المركزي</strong> (مروراً بالإدارة)، وبعد توقيع المدير تتحول تلقائياً إلى <strong>وحدة الصادر بشعبة الإدارة</strong> لمنح رقم وتاريخ الصادر وتصديره وتوزيعه رسمياً.
                            </span>
                        </div>

                        <form onSubmit={handleCompleteAction} className="space-y-4">
                            {/* اختيار نوع الإنجاز */}
                            <div>
                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-2">نوع الإجراء:</label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setCompletionType('with_outgoing')}
                                        className={`p-3 rounded-2xl border text-right font-bold transition-all flex items-center justify-between ${
                                            completionType === 'with_outgoing'
                                                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 ring-2 ring-emerald-500/30'
                                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                        }`}
                                    >
                                        <div>
                                            <p className="text-xs font-black">رفع مسودة إجراء / كتاب صادر جديد</p>
                                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">يُرفع لمسؤول الشعبة للتدقيق والمصادقة ثم الإدارة والمدير</p>
                                        </div>
                                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${completionType === 'with_outgoing' ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-400'}`}>
                                            {completionType === 'with_outgoing' && <Check className="w-3 h-3" />}
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setCompletionType('internal_only')}
                                        className={`p-3 rounded-2xl border text-right font-bold transition-all flex items-center justify-between ${
                                            completionType === 'internal_only'
                                                ? 'bg-slate-500/20 border-slate-500 text-slate-900 dark:text-slate-100 ring-2 ring-slate-500/30'
                                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                        }`}
                                    >
                                        <div>
                                            <p className="text-xs font-black">إنجاز داخلي / حفظ المعاملة</p>
                                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">دون الحاجة لإصدار كتاب صادر خارجي</p>
                                        </div>
                                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${completionType === 'internal_only' ? 'border-slate-500 bg-slate-500 text-white' : 'border-slate-400'}`}>
                                            {completionType === 'internal_only' && <Check className="w-3 h-3" />}
                                        </div>
                                    </button>
                                </div>
                            </div>

                            {/* حقول مسودة كتاب الصادر */}
                            {completionType === 'with_outgoing' && (
                                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4 animate-in fade-in">
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                                        <h4 className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                                            <PenTool className="w-4 h-4" />
                                            <span>بيانات مسودة الكتاب الصادر الجديد:</span>
                                        </h4>
                                        <button
                                            type="button"
                                            onClick={() => setShowOfficialDocModal(true)}
                                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all"
                                        >
                                            <FileText className="w-3.5 h-3.5" />
                                            <span>فتح محرر Word الرسمي (نموذج فارغ مطابق)</span>
                                        </button>
                                    </div>

                                    {officialDocData && (
                                        <div className="p-2.5 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl flex items-center justify-between text-xs">
                                            <span className="font-bold text-blue-700 dark:text-blue-300">
                                                📄 تم ربط نموذج: {officialDocData.titleBadge} - {officialDocData.subject || 'نموذج فارغ'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setShowOfficialDocModal(true)}
                                                className="text-blue-600 dark:text-blue-400 hover:underline font-black text-xs"
                                            >
                                                تعديل النموذج
                                            </button>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                            موضوع الكتاب الصادر المقترح <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required={completionType === 'with_outgoing'}
                                            value={draftSubject}
                                            onChange={(e) => setDraftSubject(e.target.value)}
                                            placeholder="مثال: إجابة كتاب هيأة توزيع بغداد بخصوص حصة الوقود..."
                                            className="w-full h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                            الجهة المرسل إليها الكتاب <span className="text-red-500">*</span>
                                        </label>
                                        <PartyAutocompleteInput
                                            id="outgoing-draft-party"
                                            required={completionType === 'with_outgoing'}
                                            value={draftParty}
                                            onChange={setDraftParty}
                                            placeholder="اختر أو اكتب الجهة (فرع، هيأة، وزارة، شركة...)"
                                            className="w-full h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>

                                    {/* رفع المستند أو السكنر */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                            إرفاق كتاب الصادر المطبوع (صورة أو PDF):
                                        </label>
                                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                            <input
                                                type="file"
                                                accept="image/*,application/pdf"
                                                onChange={handleDraftFileUpload}
                                                className="flex-1 text-xs text-slate-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-slate-200 dark:file:bg-slate-700 file:text-slate-800 dark:file:text-white hover:file:bg-slate-300 transition-colors"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleDraftScanner}
                                                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
                                            >
                                                <Printer className="w-3.5 h-3.5" />
                                                <span>سحب من السكنر</span>
                                            </button>
                                        </div>

                                        {draftAttachment && (
                                            <div className="mt-2.5 p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl space-y-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate">
                                                        {draftOcrBusy ? 'جاري استخراج بيانات الكتاب...' : (draftOcrStatus || 'تم ضغط وإرفاق وثيقة الكتاب الصادر بنجاح')}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        disabled={draftOcrBusy}
                                                        onClick={() => void runDraftAutoRead(draftAttachment)}
                                                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-black shrink-0 disabled:opacity-50"
                                                    >
                                                        {draftOcrBusy ? 'جاري القراءة...' : 'إعادة القراءة (OCR)'}
                                                    </button>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="flex items-center gap-1.5">
                                                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                                        تم إرفاق وضغط المستند بنجاح
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setDraftAttachment(null); setDraftOcrStatus(''); }}
                                                        className="text-rose-500 hover:underline text-[11px]"
                                                    >
                                                        إزالة
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    مطالعة وتفاصيل الإجراء المتخذ <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    required
                                    rows={3}
                                    value={actionNote}
                                    onChange={(e) => setActionNote(e.target.value)}
                                    placeholder="اكتب تفاصيل المعالجة والمطالعة الموجهة للإدارة العليا..."
                                    className="w-full p-3.5 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                                />
                            </div>

                            <div className="flex items-center gap-3 pt-3">
                                <button
                                    type="submit"
                                    disabled={completing || draftFileUploading}
                                    className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 disabled:opacity-50 transition-all"
                                >
                                    {completing ? 'جاري الرفع والإحالة...' : completionType === 'with_outgoing' ? 'إنجاز ورفع الإجراء لمسؤول الشعبة للتدقيق والمصادقة' : 'حفظ الإنجاز الداخلي'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowCompleteModal(false)}
                                    className="h-12 px-5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                                >
                                    إلغاء
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* محرر Word الرسمي للكتب والمذكرات */}
            {showOfficialDocModal && (
                <OfficialDocumentModal
                    isOpen={showOfficialDocModal}
                    onClose={() => setShowOfficialDocModal(false)}
                    defaultDepartment={profile?.department || user?.department || 'شعبة المتابعة'}
                    initialDocType="div_memo"
                    initialSubject={draftSubject}
                    initialParty={draftParty}
                    initialData={officialDocData}
                    onSaveToSystem={handleSaveOfficialDocFromEmployee}
                />
            )}
        </div>
    );
}
