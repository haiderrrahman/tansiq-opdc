"use client";

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/firebase';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Mail, Eye, X, CheckCircle, FileText, Plus, Printer, Trash2, Stamp, Loader2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { globalShowAlert } from '@/components/UIProvider';
import { isSameDepartment, isProgrammerRole } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import { logActivity } from '@/lib/activityLog';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import PartyAutocompleteInput from '@/components/PartyAutocompleteInput';
import { registerKnownParty } from '@/lib/knownParties';
import { DEPT_INCOMING_PERMISSION_MAP, IncomingMailFormData } from './shared/mailTypes';
import {
    extractLetterFieldsWithQrAndOcr,
    hasPerm,
    hasWritePerm,
    isPdfAttachment,
    normMailSearch,
    scanDocumentFromBridge,
    uploadMailAttachmentWithMeta,
} from './shared/mailHelpers';
import { buildAuditEntry, ReceptionChannel } from './shared/mailAudit';
import { publishMailVerification, requestStampPdf } from './shared/mailStampRenderer';
import { previewNextMailNumber, reserveNextMailNumber } from '@/lib/mailCounters';

interface IncomingUnitPanelProps {
    departmentName: string;
    mode: 'incoming' | 'outgoing';
    allowAddIncoming: boolean;
    hideArchiveExplorer: boolean;
    isLogisticsDept: boolean;
    mail: any[];
    branchUsers?: any[];
    branchUnits?: string[];
    user: any;
    profile: any;
}

export default function IncomingUnitPanel({
    departmentName,
    mode,
    allowAddIncoming,
    hideArchiveExplorer,
    isLogisticsDept,
    mail,
    branchUsers = [],
    branchUnits = [],
    user,
    profile,
}: IncomingUnitPanelProps) {
    const [showIncomingMailForm, setShowIncomingMailForm] = useState(false);
    const [incomingMailData, setIncomingMailData] = useState<IncomingMailFormData>({
        incomingNumber: '',
        incomingDate: '',
        incomingTime: '',
        number: '',
        date: '',
        party: '',
        subject: '',
        committeeChair: '',
    });
    const [attachment, setAttachment] = useState<string | null>(null);
    const [ocrBusy, setOcrBusy] = useState(false);
    const [ocrStatus, setOcrStatus] = useState('');
    const [previewAttachmentZoom, setPreviewAttachmentZoom] = useState(false);
    const [autoIncomingNumber, setAutoIncomingNumber] = useState(true);
    const [receptionChannel, setReceptionChannel] = useState<ReceptionChannel>('hand_scanner');
    const [assignedUnit, setAssignedUnit] = useState<string>('');
    const [assignedEmployeeId, setAssignedEmployeeId] = useState<string>('');
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const effectiveRole = profile?.role || user?.role;
    const incomingPermKey = DEPT_INCOMING_PERMISSION_MAP[departmentName];
    const isPrivilegedIncomingRole =
        ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager', 'unit_manager'].includes(effectiveRole) ||
        isProgrammerRole(effectiveRole);
    const hasExplicitIncomingWritePerm = hasWritePerm(profile?.permissions, incomingPermKey);
    const isSameDeptDefaultStaff =
        profile?.permissionsCustomized !== true &&
        Boolean(profile?.department && isSameDepartment(profile.department, departmentName));

    // صلاحية التسجيل الفعلية (الإضافة/التعديل فقط؛ الموظف ذو صلاحية المشاهدة فقط أو المحروم لا يُسمح له بالإضافة)
    const canSubmitIncoming =
        allowAddIncoming &&
        mode === 'incoming' &&
        (isPrivilegedIncomingRole || hasExplicitIncomingWritePerm || isSameDeptDefaultStaff);

    const canAddIncoming = canSubmitIncoming;
    const isAdminCentralIncoming =
        isSameDepartment(departmentName, 'الإدارة والحاسبة') ||
        isSameDepartment(departmentName, 'مكتب مدير القسم');

    const getNextIncomingNumber = () => {
        const incNums = mail
            .filter(m => m.type === 'وارد')
            .map(m => parseInt(m.incomingNumber || m.number || '0', 10))
            .filter(n => !isNaN(n) && n > 0);
        const maxNum = incNums.length > 0 ? Math.max(...incNums) : 3211;
        return String(maxNum + 1);
    };

    const handleOpenIncomingForm = () => {
        const nextNum = isAdminCentralIncoming ? getNextIncomingNumber() : '';
        const now = new Date();
        const timeStr = now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
        setAutoIncomingNumber(isAdminCentralIncoming);
        setReceptionChannel('hand_scanner');
        setIncomingMailData({
            incomingNumber: nextNum,
            incomingDate: now.toISOString().split('T')[0],
            incomingTime: timeStr,
            number: '',
            date: now.toISOString().split('T')[0],
            party: '',
            subject: '',
            committeeChair: '',
        });
        setAttachment(null);
        setOcrStatus('');
        setAssignedUnit('');
        setAssignedEmployeeId('');
        setShowIncomingMailForm(true);

        // معاينة الرقم الذرّي التالي من mail_counters فقط لوحدة الوارد المركزية (الإدارة والحاسبة)
        if (isAdminCentralIncoming) {
            void previewNextMailNumber('IN', now.getFullYear(), mail).then((previewNum) => {
                if (previewNum) {
                    setIncomingMailData((prev) => ({ ...prev, incomingNumber: previewNum }));
                }
            });
        }
    };

    const runAutoReadLetter = async (compressedImage: string) => {
        setOcrBusy(true);
        setOcrStatus('جاري استخراج بيانات الكتاب...');
        const result = await extractLetterFieldsWithQrAndOcr({
            compressedImage,
            direction: 'incoming',
            departmentName,
            isLogistics: isLogisticsDept,
        });
        if (result.fields) {
            const f = result.fields;
            // تعبئة بيانات الكتاب الأصلي فقط (number, date, party, subject) دون المساس برقم الوارد التسلسلي الذرّي (incomingNumber)
            setIncomingMailData(prev => ({
                ...prev,
                number: f.number || prev.number,
                date: f.date || prev.date,
                party: f.party || prev.party,
                subject: f.subject || prev.subject,
                ...(isLogisticsDept && f.committeeChair ? { committeeChair: f.committeeChair } : {}),
            }));
            globalShowAlert('تم سحب البيانات تلقائياً — يمكنك المراجعة والتعديل ✓', 'success');
        }
        setOcrStatus(result.statusMessage);
        setOcrBusy(false);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            const compressed = await compressDocumentScan(file);
            setAttachment(compressed);
            void runAutoReadLetter(compressed);
        } catch (err) {
            console.error('Compression error:', err);
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = reader.result as string;
                setAttachment(res);
                void runAutoReadLetter(res);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleScanner = async () => {
        const compressedImage = await scanDocumentFromBridge();
        if (compressedImage) {
            setAttachment(compressedImage);
            void runAutoReadLetter(compressedImage);
        }
    };

    const handleAddIncomingMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submittingRef.current) return;

        if (!canSubmitIncoming) {
            globalShowAlert('عذراً، لا تملك صلاحية تسجيل البريد الوارد.', 'error');
            return;
        }

        const cleanSubject = incomingMailData.subject?.trim() || '';
        const cleanParty = incomingMailData.party?.trim() || '';
        if (!cleanSubject || !cleanParty) {
            globalShowAlert('يرجى إدخال الجهة الوارد منها وموضوع الكتاب أولاً.', 'warning');
            return;
        }

        const now = new Date();
        const origDate = (incomingMailData.date || now.toISOString().split('T')[0]).trim();
        const origNumber = incomingMailData.number?.trim() || 'بلا';
        const incDate = incomingMailData.incomingDate || now.toISOString().split('T')[0];
        const incTime = incomingMailData.incomingTime || now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
        const incYear = parseInt(incDate.slice(0, 4), 10) || now.getFullYear();

        // منع التكرار: إذا تطابق (رقم الكتاب الأصلي + تاريخ الكتاب + العنوان/الموضوع + الجهة) مع كتاب وارد مسجل مسبقاً
        const normNum = normMailSearch(origNumber);
        const normDate = normMailSearch(origDate);
        const normSubj = normMailSearch(cleanSubject);
        const normParty = normMailSearch(cleanParty);
        const duplicateItem = mail.find((m) => {
            if (!m || m.type !== 'وارد') return false;
            return (
                normMailSearch(m.number || 'بلا') === normNum &&
                normMailSearch(m.date || '') === normDate &&
                normMailSearch(m.subject || '') === normSubj &&
                normMailSearch(m.party || '') === normParty
            );
        });
        if (duplicateItem) {
            const dupNo = duplicateItem.incomingNumber || duplicateItem.incomingStamp?.incomingNumber || duplicateItem.number || '';
            globalShowAlert(
                `هذا الكتاب مسجّل مسبقاً بنفس الرقم والتاريخ والعنوان والجهة${dupNo ? ` (رقم الوارد: ${dupNo})` : ''} — لا يمكن تكرار التسجيل!`,
                'warning'
            );
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);

        try {
            let incNumber = incomingMailData.incomingNumber?.trim() || '';
            let counterIdUsed: string | undefined;

            if (cleanParty) {
                registerKnownParty(cleanParty);
            }

            // تنفيذ حجز الرقم الذرّي (لوحدة الوارد المركزية فقط) ورفع المرفق بالتوازي
            const needAtomicReserve = isAdminCentralIncoming && (autoIncomingNumber || !incNumber);
            const [reserved, uploaded] = await Promise.all([
                needAtomicReserve
                    ? reserveNextMailNumber({
                          type: 'IN',
                          year: incYear,
                          updatedBy: profile?.name || user?.email || `موظف وارد (${departmentName})`,
                          updatedByUid: profile?.uid || user?.uid || '',
                          localMailList: mail,
                      })
                    : Promise.resolve(null),
                uploadMailAttachmentWithMeta(attachment, 'incoming', incYear),
            ]);

            if (!isAdminCentralIncoming) {
                incNumber = '';
            } else if (reserved) {
                incNumber = reserved.number;
                counterIdUsed = reserved.counterId;
            }

            const selectedEmployee = !isAdminCentralIncoming && assignedEmployeeId
                ? branchUsers.find((u: any) => String(u.uid || u.id || u.name) === assignedEmployeeId)
                : null;
            const selectedEmpUid = selectedEmployee ? String(selectedEmployee.uid || selectedEmployee.id || '') : '';
            const selectedEmpName = selectedEmployee ? String(selectedEmployee.name || '') : '';
            const selectedUnitClean = !isAdminCentralIncoming ? assignedUnit.trim() : '';

            const initialStage = isAdminCentralIncoming ? 'awaiting_director_margin' : 'at_division';
            const initialStatus = isAdminCentralIncoming
                ? 'بانتظار تهميش الإدارة العليا'
                : selectedEmpName
                    ? `محال للموظف (${selectedEmpName})`
                    : selectedUnitClean
                        ? `محال لوحدة (${selectedUnitClean})`
                        : 'بانتظار إحالة مسؤول الشعبة';
            const initialForwardedTo = isAdminCentralIncoming
                ? [
                      {
                          department: 'مكتب مدير القسم',
                          directive: 'يرجى الاطلاع والتهميش',
                          status: 'قيد الإنجاز',
                          timestamp: new Date().toISOString(),
                      },
                  ]
                : [
                      {
                          department: departmentName,
                          directive: selectedEmpName
                              ? `إحالة مباشرة للموظف: ${selectedEmpName}${selectedUnitClean ? ` (${selectedUnitClean})` : ''}`
                              : selectedUnitClean
                                  ? `إحالة مباشرة لوحدة: ${selectedUnitClean}`
                                  : 'وارد الشعبة المباشر — بانتظار إحالة مسؤول الشعبة',
                          status: 'قيد الإنجاز',
                          timestamp: new Date().toISOString(),
                          ...(selectedUnitClean ? { targetUnit: selectedUnitClean } : {}),
                          ...(selectedEmpName
                              ? {
                                    assignments: [
                                        {
                                            assignedToUid: selectedEmpUid,
                                            assignedToName: selectedEmpName,
                                            assignedBy: profile?.name || user?.email || 'مسؤول الشعبة',
                                            assignedAt: new Date().toISOString(),
                                            directive: 'للاطلاع وإجراء اللازم',
                                            status: 'قيد الإنجاز',
                                            ...(selectedUnitClean ? { unit: selectedUnitClean } : {}),
                                        },
                                    ],
                                }
                              : {}),
                      },
                  ];

            const createdRef = await addDoc(collection(db, 'admin_mail'), {
                // ── بيانات تسجيل الوارد ──
                incomingNumber: incNumber,
                incomingDate: incDate,
                incomingTime: incTime,
                ...(counterIdUsed ? { incomingCounterId: counterIdUsed } : {}),

                // ── بيانات الكتاب الوارد الأصلي القادم ──
                number: origNumber,
                date: origDate,
                party: cleanParty,
                subject: cleanSubject,
                ...(isLogisticsDept && incomingMailData.committeeChair?.trim() ? { committeeChair: incomingMailData.committeeChair.trim() } : {}),

                type: 'وارد',
                receptionChannel,
                stage: initialStage,
                status: initialStatus,
                divisionOnly: !isAdminCentralIncoming,
                attachment: uploaded.url,
                ...(uploaded.sha256 ? { attachmentSha256: uploaded.sha256 } : {}),
                ...(uploaded.sizeBytes ? { attachmentSizeBytes: uploaded.sizeBytes } : {}),
                timestamp: serverTimestamp(),
                auditTrail: [
                    buildAuditEntry({
                        action: 'incoming_registered',
                        profile,
                        user,
                        department: departmentName,
                        stage: initialStage,
                        note: `رقم الوارد: ${incNumber} | ${isAdminCentralIncoming ? 'محال إلى مدير القسم للتهميش' : `وارد خاص بشعبة (${departmentName}) بانتظار إحالة مسؤول الشعبة`} | قناة الاستلام: ${receptionChannel === 'external_email' ? 'بريد إلكتروني / منظومة خارجية' : 'ورقي / سحب سكنر يدوي'}`,
                    }),
                ],
                forwardedTo: initialForwardedTo,
                sourceDepartment: departmentName,
                ...(selectedEmpName
                    ? {
                          targetEmployeeId: selectedEmpUid,
                          targetEmployeeName: selectedEmpName,
                          targetEmployeeDepartment: departmentName,
                      }
                    : {}),
                ...(selectedUnitClean ? { targetUnit: selectedUnitClean } : {}),
                isExternal: true,
                requiresManagerSignature: isAdminCentralIncoming,
                incomingStamp: {
                    incomingNumber: incNumber,
                    incomingDate: incDate,
                    incomingTime: incTime,
                    registeredBy: profile?.name || user?.email || `موظف وارد (${departmentName})`,
                    department: 'قسم التنسيق والمتابعة المركزي',
                    unit: isAdminCentralIncoming ? 'شعبة الإدارة والحاسبة / وحدة الوارد' : departmentName,
                },
            });

            // إغلاق النافذة وإشعار النجاح فوراً دون انتظار الختم وسجل الحركات في الخلفية
            setShowIncomingMailForm(false);
            setIncomingMailData({ incomingNumber: '', incomingDate: '', incomingTime: '', subject: '', number: '', date: '', party: '', committeeChair: '' });
            setAttachment(null);
            setOcrStatus('');
            globalShowAlert(
                isAdminCentralIncoming
                    ? `تم تسجيل البريد الوارد بنجاح ومنحه رقم الوارد (${incNumber})!`
                    : `تم تسجيل الكتاب مباشرةً في سجل بريد الشعبة (${departmentName}) بنجاح!`,
                'success'
            );

            // مهام ما بعد التسجيل تعمل في الخلفية بصمت حتى لا تبطئ الزر أو تُظهر أخطاء ثانوية بعد نجاح الحفظ
            void (async () => {
                try {
                    await logActivity(
                        profile || user,
                        'تسجيل بريد وارد',
                        `تم تسجيل كتاب وارد رقم (${incNumber}) بعدد (${origNumber}) من (${cleanParty || 'جهة خارجية'}) بموضوع: ${cleanSubject}`,
                        { department: departmentName, mailId: createdRef.id, incomingNumber: incNumber }
                    );
                } catch {}

                let finalSha = uploaded.sha256;
                if (uploaded.url) {
                    try {
                        const stamped = await requestStampPdf({
                            mailId: createdRef.id,
                            type: 'incoming',
                            year: incYear,
                            attachmentUrl: uploaded.url.startsWith('/api/files/') ? uploaded.url : undefined,
                            attachmentBase64: uploaded.url.startsWith('data:') ? uploaded.url : undefined,
                            stampSpec: {
                                type: 'incoming',
                                number: incNumber,
                                date: incDate,
                                time: incTime,
                                department: departmentName === 'الإدارة والحاسبة' ? 'وحدة الوارد المركزي' : departmentName,
                            },
                        });
                        if (stamped.ok && stamped.url) {
                            finalSha = stamped.sha256 || finalSha;
                            await updateDoc(doc(db, 'admin_mail', createdRef.id), {
                                stampedAttachmentUrl: stamped.url,
                                ...(stamped.sha256 ? { stampedAttachmentSha256: stamped.sha256 } : {}),
                            }).catch(() => {});
                        }
                    } catch {}
                }

                try {
                    await publishMailVerification({
                        mailId: createdRef.id,
                        type: 'وارد',
                        number: incNumber,
                        date: incDate,
                        party: cleanParty,
                        statusLabel: 'مسجل وموثّق في وحدة الوارد المركزي',
                        department: 'قسم التنسيق والمتابعة المركزي',
                        sha256: finalSha,
                    });
                } catch {}
            })();
        } catch (err: any) {
            console.error(err);
            const msg = String(err?.message || '');
            globalShowAlert(msg ? `تعذر تسجيل البريد الوارد: ${msg}` : 'حدث خطأ أثناء إضافة البريد الوارد', 'error');
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    };

    if (!canAddIncoming) return null;

    return (
        <>
            <button
                type="button"
                onClick={handleOpenIncomingForm}
                className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30"
            >
                <Plus className="w-4 h-4" /> تسجيل بريد وارد بالسكنر
            </button>

            {typeof document !== 'undefined' && createPortal(
                <>
                    <AnimatePresence>
                        {showIncomingMailForm && (
                            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                                <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_50px_rgb(0,0,0,0.5)] w-full max-w-2xl overflow-hidden border border-slate-300/60 dark:border-slate-700 flex flex-col max-h-[92vh]">
                                    <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40 shrink-0">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/30">
                                                <Mail className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                                                    تسجيل بريد وارد جديد
                                                </h3>
                                                <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                                    {isAdminCentralIncoming
                                                        ? 'قسم التنسيق والمتابعة المركزي • وحدة الوارد'
                                                        : `${departmentName} • بريد الشعبة الداخلي (بدون رقم وارد مركزي)`}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button type="button" onClick={() => setShowIncomingMailForm(false)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                        </div>
                                    </div>

                                    <form onSubmit={handleAddIncomingMail} className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
                                        {/* ── المرفقات (السكنر / إرفاق ملف يدوياً) في الأعلى مباشرةً لقراءة وتعبئة الحقول تلقائياً ── */}
                                        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-indigo-500/5 to-purple-500/10 border-2 border-emerald-500/30 dark:border-emerald-500/40 space-y-2.5">
                                            <label className="block text-xs font-black text-emerald-700 dark:text-emerald-300">
                                                المرفقات (السكنر / صورة الكتاب) — اسحب أو أرفق أولاً لتعبئة الحقول تلقائياً
                                            </label>
                                            <div className="flex gap-3">
                                                <button type="button" onClick={handleScanner} className="flex-1 h-11 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs flex justify-center items-center gap-2 shadow-md shadow-emerald-600/20 transition-colors">
                                                    <Printer className="w-4 h-4" /> سحب من السكنر
                                                </button>
                                                <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,.pdf" className="hidden" />
                                                <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-1 h-11 bg-white hover:bg-slate-100 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 rounded-xl font-black text-xs flex justify-center items-center gap-2 border border-slate-300 dark:border-slate-600 transition-colors">
                                                    إرفاق ملف يدوياً
                                                </button>
                                            </div>
                                            {attachment && (
                                                <div className="mt-2 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewAttachmentZoom(true)}
                                                        title="اضغط للاستعراض المكبّر"
                                                        className="w-16 h-22 shrink-0 rounded-xl overflow-hidden border-2 border-emerald-500/40 bg-white dark:bg-slate-950 flex items-center justify-center hover:scale-105 transition-transform"
                                                    >
                                                        {isPdfAttachment(attachment) ? (
                                                            <FileText className="w-7 h-7 text-emerald-600" />
                                                        ) : (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img src={attachment} alt="معاينة الكتاب" className="w-full h-full object-cover" />
                                                        )}
                                                    </button>
                                                    <div className="flex-1 min-w-0 space-y-1">
                                                        <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                            <CheckCircle className="w-4 h-4 shrink-0" />
                                                            <span className="truncate">{ocrBusy ? 'جاري قراءة الكتاب وتعبئة الحقول...' : (ocrStatus || 'تم ضغط وإرفاق المستند بنجاح')}</span>
                                                        </div>
                                                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                                            الحجم بعد الضغط: {Math.max(1, Math.round((attachment.length * 0.75) / 1024))} KB
                                                        </div>
                                                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setPreviewAttachmentZoom(true)}
                                                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1"
                                                            >
                                                                <Eye className="w-3.5 h-3.5" /> معاينة مكبّرة
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={ocrBusy}
                                                                onClick={() => void runAutoReadLetter(attachment)}
                                                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black disabled:opacity-50"
                                                            >
                                                                {ocrBusy ? 'جاري القراءة...' : 'قراءة وتعبئة الحقول'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => { setAttachment(null); setOcrStatus(''); }}
                                                                className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-black inline-flex items-center gap-1"
                                                            >
                                                                <Trash2 className="w-3 h-3" /> حذف
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* ── القسم الأول: بيانات قيد الوارد ── */}
                                        <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-indigo-500/10 border-2 border-indigo-500/30 dark:border-indigo-500/40 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <Stamp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                                    <span className="text-xs font-black text-indigo-800 dark:text-indigo-300">
                                                        {isAdminCentralIncoming
                                                            ? 'قيد وتسجيل الوارد المركزي (وحدة الوارد)'
                                                            : `تاريخ تسجيل الكتاب في ${departmentName}`}
                                                    </span>
                                                </div>
                                                {isAdminCentralIncoming && (
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                                                        سيتم طباعة الختم تلقائياً على الكتاب
                                                    </span>
                                                )}
                                            </div>

                                            <div className={`grid grid-cols-1 ${isAdminCentralIncoming ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                                                {isAdminCentralIncoming && (
                                                    <div>
                                                        <div className="flex items-center justify-between mb-1">
                                                            <label className="text-xs font-black text-slate-700 dark:text-slate-300">رقم الوارد *</label>
                                                            <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 font-mono">
                                                                {autoIncomingNumber ? 'ترقيم ذرّي تلقائي' : 'رقم يدوي'}
                                                            </span>
                                                        </div>
                                                        <input
                                                            required
                                                            type="text"
                                                            value={incomingMailData.incomingNumber}
                                                            onChange={e => {
                                                                setAutoIncomingNumber(false);
                                                                setIncomingMailData({ ...incomingMailData, incomingNumber: e.target.value });
                                                            }}
                                                            className="w-full h-11 rounded-xl border-2 border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-800 px-3 text-base font-black font-mono text-indigo-700 dark:text-indigo-300 focus:outline-none focus:border-indigo-500 shadow-sm"
                                                            placeholder="رقم الوارد..."
                                                        />
                                                    </div>
                                                )}
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">تاريخ تسجيل الوارد *</label>
                                                    <input
                                                        required
                                                        type="date"
                                                        value={incomingMailData.incomingDate}
                                                        onChange={e => setIncomingMailData({ ...incomingMailData, incomingDate: e.target.value })}
                                                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">وقت التسجيل</label>
                                                    <input
                                                        type="text"
                                                        value={incomingMailData.incomingTime}
                                                        onChange={e => setIncomingMailData({ ...incomingMailData, incomingTime: e.target.value })}
                                                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                                                        placeholder="مثال: 10:30 ص"
                                                    />
                                                </div>
                                            </div>

                                            {/* قناة استلام الكتاب */}
                                            <div className="pt-1">
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">قناة استلام الكتاب *</label>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setReceptionChannel('hand_scanner')}
                                                        className={`px-3 py-2.5 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-2 ${
                                                            receptionChannel === 'hand_scanner'
                                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/25'
                                                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:border-indigo-400'
                                                        }`}
                                                    >
                                                        <Printer className="w-4 h-4 shrink-0" />
                                                        <span>ورقي / سحب سكنر يدوي</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setReceptionChannel('external_email')}
                                                        className={`px-3 py-2.5 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-2 ${
                                                            receptionChannel === 'external_email'
                                                                ? 'bg-sky-600 text-white border-sky-600 shadow-md shadow-sky-600/25'
                                                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:border-sky-400'
                                                        }`}
                                                    >
                                                        <Mail className="w-4 h-4 shrink-0" />
                                                        <span>بريد إلكتروني / منظومة خارجية</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* ── القسم الثاني: بيانات الكتاب الوارد الأصلي القادم ── */}
                                        <div className="space-y-4 pt-1">
                                            <div className="flex items-center gap-2 pb-1 border-b border-slate-200 dark:border-slate-700/60">
                                                <FileText className="w-4 h-4 text-slate-500" />
                                                <h4 className="text-xs font-black text-slate-700 dark:text-slate-300">بيانات الكتاب الأصلي القادم</h4>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                                                    الجهة الوارد منها الكتاب *
                                                </label>
                                                <PartyAutocompleteInput
                                                    id="branch-incoming-party"
                                                    required
                                                    value={incomingMailData.party}
                                                    onChange={(val) => setIncomingMailData({ ...incomingMailData, party: val })}
                                                    placeholder="اختر أو ابحث عن الجهة الوارد منها (فروع الشركة، هيآت، وزارات...)"
                                                />
                                            </div>

                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">رقم الكتاب الأصلي *</label>
                                                    <input
                                                        required
                                                        type="text"
                                                        value={incomingMailData.number}
                                                        onChange={e => setIncomingMailData({ ...incomingMailData, number: e.target.value })}
                                                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                                                        placeholder="مثال: 2699 / 1062"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">تاريخ الكتاب الأصلي *</label>
                                                    <input
                                                        required
                                                        type="date"
                                                        value={incomingMailData.date}
                                                        onChange={e => setIncomingMailData({ ...incomingMailData, date: e.target.value })}
                                                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">موضوع الكتاب *</label>
                                                <input
                                                    required
                                                    type="text"
                                                    value={incomingMailData.subject}
                                                    onChange={e => setIncomingMailData({ ...incomingMailData, subject: e.target.value })}
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                                                    placeholder="مثال: تزويدنا بالموقف اليومي لحركة الحوضيات..."
                                                />
                                            </div>

                                            {isLogisticsDept && !hideArchiveExplorer && (
                                                <div>
                                                    <label className="block text-xs font-bold text-amber-600 dark:text-amber-400 mb-1.5">اسم رئيس اللجنة (إن وجد)</label>
                                                    <input
                                                        type="text"
                                                        value={incomingMailData.committeeChair}
                                                        onChange={e => setIncomingMailData({ ...incomingMailData, committeeChair: e.target.value })}
                                                        className="w-full h-11 rounded-xl border border-amber-400/50 dark:border-amber-500/40 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                                                        placeholder="مثال: رئيس لجنة / ..."
                                                    />
                                                </div>
                                            )}

                                            {!isAdminCentralIncoming && (branchUnits.length > 0 || branchUsers.length > 0) && (
                                                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2.5">
                                                    <div className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                                                        إحالة فورية داخل الشعبة (اختياري — حسب الوحدة أو الموظف)
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {branchUnits.length > 0 && (
                                                            <div>
                                                                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">الوحدة داخل الشعبة</label>
                                                                <select
                                                                    value={assignedUnit}
                                                                    onChange={e => setAssignedUnit(e.target.value)}
                                                                    className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                                                                >
                                                                    <option value="">— كل الوحدات / بدون تحديد —</option>
                                                                    {branchUnits.map((u) => (
                                                                        <option key={u} value={u}>{u}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        )}
                                                        {branchUsers.length > 0 && (
                                                            <div>
                                                                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">إحالة إلى موظف داخل الشعبة</label>
                                                                <select
                                                                    value={assignedEmployeeId}
                                                                    onChange={e => setAssignedEmployeeId(e.target.value)}
                                                                    className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                                                                >
                                                                    <option value="">— بانتظار إحالة مسؤول الشعبة —</option>
                                                                    {branchUsers
                                                                        .filter((u: any) => !assignedUnit || !u.unit || String(u.unit).includes(assignedUnit) || assignedUnit.includes(String(u.unit)))
                                                                        .map((u: any) => {
                                                                            const val = String(u.uid || u.id || u.name);
                                                                            return (
                                                                                <option key={val} value={val}>
                                                                                    {u.name}{u.unit ? ` (${u.unit})` : ''}
                                                                                </option>
                                                                            );
                                                                        })}
                                                                </select>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-4 shrink-0">
                                            <button type="button" disabled={submitting} onClick={() => setShowIncomingMailForm(false)} className="px-5 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors text-sm disabled:opacity-50">إلغاء</button>
                                            <button type="submit" disabled={submitting} className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black rounded-xl shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 text-sm disabled:opacity-60 disabled:cursor-wait">
                                                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Stamp className="w-4 h-4" />}
                                                <span>{submitting ? 'جاري التسجيل...' : 'تسجيل واعتماد الوارد الرسمي'}</span>
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            </div>
                        )}
                    </AnimatePresence>

                    {previewAttachmentZoom && attachment && (
                        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 p-4" dir="rtl" onClick={() => setPreviewAttachmentZoom(false)}>
                            <div className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-between px-5 py-3 bg-emerald-700 text-white">
                                    <span className="font-black text-sm">معاينة الكتاب الممسوح</span>
                                    <button type="button" onClick={() => setPreviewAttachmentZoom(false)} className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center">
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                                <div className="flex-1 overflow-auto p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
                                    {isPdfAttachment(attachment) ? (
                                        <iframe src={attachment} title="معاينة PDF" className="w-full h-[78vh] rounded-xl border-0" />
                                    ) : (
                                        <DocumentZoomViewer src={attachment} alt="معاينة الكتاب الممسوح" />
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </>,
                document.body
            )}
        </>
    );
}
