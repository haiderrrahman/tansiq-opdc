"use client";

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/firebase';
import { collection, doc, updateDoc, addDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { Mail, Eye, X, CheckCircle, Clock, FileText, Send, AlertTriangle, Plus, PenTool, Printer, Trash2, RotateCcw } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { globalShowAlert } from '@/components/UIProvider';
import { isSameDepartment, isProgrammerRole } from '@/lib/departments';
import { soundEffects } from '@/lib/soundEffects';
import { compressDocumentScan } from '@/lib/imageCompression';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import { logActivity } from '@/lib/activityLog';
import OfficialDocumentModal from '@/components/OfficialDocumentModal';
import { OfficialSignatureButton, OfficialSignatureStamp } from '@/components/OfficialSignatureManager';
import { OfficialDocumentData } from '@/lib/officialDocumentTemplates';
import { scannerPing, scannerFetchScan, openScannerSetup } from '@/lib/scannerBridge';
import {
    ALL_DEPARTMENTS,
    DEPT_INCOMING_PERMISSION_MAP,
    NewOutgoingMailData,
    QUICK_ASSIGN_MARGINS,
} from './shared/mailTypes';
import {
    extractLetterFieldsWithQrAndOcr,
    hasPerm,
    isPdfAttachment,
    parseArchiveFileNameMetadata,
    safeArray,
    scanDocumentFromBridge,
    uploadMailAttachmentWithMeta,
} from './shared/mailHelpers';
import { buildAuditEntry, isAwaitingDivisionHeadStage } from './shared/mailAudit';
import { DirectorIncomingActionButtons, DirectorRerouteForm } from './DirectorMarginPanel';

/**
 * 1) لوحة الوارد الخاصة بمسؤول الشعبة داخل نافذة تفاصيل الكتاب
 */
export function DivisionIncomingPanel({
    viewMail,
    setViewMail,
    departmentName,
    branchUnits,
    branchUsers,
    user,
    profile,
    signatureUrl,
}: {
    viewMail: any;
    setViewMail: (m: any) => void;
    departmentName: string;
    branchUnits: string[];
    branchUsers: any[];
    user: any;
    profile: any;
    signatureUrl?: string | null;
}) {
    const [showCompleteForm, setShowCompleteForm] = useState(false);
    const [completionNote, setCompletionNote] = useState('');
    const [replyNumber, setReplyNumber] = useState('');
    const [completionAttachment, setCompletionAttachment] = useState<string | null>(null);
    const [completionAttachmentName, setCompletionAttachmentName] = useState('');
    const [completionUploading, setCompletionUploading] = useState(false);
    const completionFileInputRef = useRef<HTMLInputElement>(null);

    const [showRerouteForm, setShowRerouteForm] = useState(false);
    const [showAssignForm, setShowAssignForm] = useState(false);
    const [assignUserUid, setAssignUserUid] = useState('');
    const [assignDirective, setAssignDirective] = useState('');
    const [editingAssignmentIdx, setEditingAssignmentIdx] = useState<number | null>(null);
    const [attachSigReroute, setAttachSigReroute] = useState(true);

    let myForward = safeArray(viewMail.forwardedTo).find(f =>
        isSameDepartment(typeof f === 'string' ? f : f.department, departmentName)
    );

    if ((!myForward || typeof myForward === 'string') && viewMail.targetEmployeeDepartment && isSameDepartment(viewMail.targetEmployeeDepartment, departmentName)) {
        myForward = {
            department: departmentName,
            directive: viewMail.directorMargin || 'محال مباشرة من قبل السيد مدير القسم لموظف في الشعبة',
            status: viewMail.employeeStatus || 'قيد الإنجاز',
            assignments: [{
                assignedToUid: viewMail.targetEmployeeId,
                assignedToName: viewMail.targetEmployeeName,
                directive: viewMail.directorMargin || 'يرجى الاطلاع واتخاذ اللازم',
                status: viewMail.employeeStatus || 'قيد الإنجاز',
            }],
        };
    }

    if (!myForward || typeof myForward === 'string') return null;

    const currentRole = profile?.role || user?.role;
    const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
    const canManageBranchMailWithPerm = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) || hasIncomingPermission;
    const canManageBranchMailStrict = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) || isProgrammerRole(currentRole);
    const uid = profile?.uid || user?.uid;

    let isCompleted = false;
    if (canManageBranchMailWithPerm) {
        isCompleted = myForward.status === 'منجز';
    } else {
        const assignments = safeArray(myForward.assignments);
        const myAssignments = assignments.filter((a: any) => a.assignedToUid === uid);
        if (myAssignments.length > 0) {
            isCompleted = myAssignments.every((a: any) => a.status === 'منجز');
        } else {
            isCompleted = myForward.status === 'منجز';
        }
    }

    const handleCompleteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;

        try {
            const isDeptStaff = profile?.department && isSameDepartment(profile.department, departmentName);
            const canCompleteAsBranch = canManageBranchMailStrict || hasIncomingPermission || isDeptStaff;

            // رفع مرفق كتاب الرد مرة واحدة فقط على قرص VPS دون حفظ أي Base64 في Firestore
            let finalCompletionUrl: string | null = completionAttachment;
            if (completionAttachment && completionAttachment.startsWith('data:')) {
                const uploaded = await uploadMailAttachmentWithMeta(completionAttachment, 'attachments', new Date().getFullYear());
                finalCompletionUrl = uploaded.url;
            }

            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (isSameDepartment(fDept, departmentName)) {
                    if (canCompleteAsBranch) {
                        return {
                            ...f,
                            status: 'منجز',
                            completionNote: completionNote,
                            replyNumber: replyNumber,
                            completionAttachment: finalCompletionUrl || f.completionAttachment || null,
                            completionAttachmentName: completionAttachmentName || f.completionAttachmentName || '',
                            completionDate: new Date().toISOString(),
                        };
                    } else {
                        const updatedAssignments = safeArray(f.assignments).map((a: any) => {
                            if (a.assignedToUid === uid) {
                                return {
                                    ...a,
                                    status: 'منجز',
                                    actionTaken: completionNote + (replyNumber ? ` (كتاب رقم: ${replyNumber})` : ''),
                                    completionAttachment: finalCompletionUrl || a.completionAttachment || null,
                                    completionAttachmentName: completionAttachmentName || a.completionAttachmentName || '',
                                    completionDate: new Date().toISOString(),
                                };
                            }
                            return a;
                        });
                        return {
                            ...f,
                            assignments: updatedAssignments,
                            status: 'منجز',
                            completionNote: completionNote,
                            replyNumber: replyNumber,
                            completionAttachment: finalCompletionUrl || f.completionAttachment || null,
                            completionAttachmentName: completionAttachmentName || f.completionAttachmentName || '',
                        };
                    }
                }
                return f;
            });

            const auditEntry = buildAuditEntry({
                action: 'completed_by_division',
                profile,
                user,
                department: departmentName,
                note: completionNote + (replyNumber ? ` (كتاب رد رقم: ${replyNumber})` : ''),
            });

            const updatePayload: any = {
                forwardedTo: updatedForwards,
                auditTrail: arrayUnion(auditEntry),
            };
            if (finalCompletionUrl) {
                updatePayload.lastCompletionAttachment = finalCompletionUrl;
                updatePayload.lastCompletionAttachmentName = completionAttachmentName;
            }

            await updateDoc(doc(db, 'admin_mail', viewMail.id), updatePayload);

            setViewMail({
                ...viewMail,
                forwardedTo: updatedForwards,
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
                ...(finalCompletionUrl ? {
                    lastCompletionAttachment: finalCompletionUrl,
                    lastCompletionAttachmentName: completionAttachmentName,
                } : {}),
            });
            setShowCompleteForm(false);
            setCompletionNote('');
            setReplyNumber('');
            setCompletionAttachment(null);
            setCompletionAttachmentName('');
            globalShowAlert('تم تأكيد إنجاز الكتاب بنجاح وحفظ كتاب الرد والمرفقات!', 'success');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء تحديث حالة البريد');
        }
    };

    const handleAssignToEmployee = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail || !assignUserUid) return;

        try {
            const isUnitTarget = assignUserUid.startsWith('unit::');
            const targetUnitName = isUnitTarget ? assignUserUid.slice(6) : '';
            const assignedUser = isUnitTarget ? null : branchUsers.find(u => u.id === assignUserUid);
            const employeeName = isUnitTarget
                ? targetUnitName
                : (assignedUser?.name || assignedUser?.email || 'الموظف المعني');
            const employeeId = isUnitTarget ? `unit::${targetUnitName}` : (assignedUser?.id || assignUserUid);
            const employeeRole = isUnitTarget
                ? 'وحدة داخل الشعبة'
                : (assignedUser?.jobTitle || assignedUser?.position || assignedUser?.role || 'موظف');

            const assignedByName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (isSameDepartment(fDept, departmentName)) {
                    const currentAssignments = safeArray(f.assignments);
                    const newEntry = {
                        assignedToUid: employeeId,
                        assignedToName: employeeName,
                        assignedToRole: employeeRole,
                        assignedByName,
                        directive: assignDirective || 'للاطلاع واتخاذ اللازم',
                        status: 'قيد الإنجاز',
                        timestamp: new Date().toISOString(),
                    };
                    const nextAssignments = editingAssignmentIdx !== null && currentAssignments[editingAssignmentIdx]
                        ? currentAssignments.map((a: any, i: number) => i === editingAssignmentIdx ? { ...a, ...newEntry } : a)
                        : [...currentAssignments, newEntry];
                    return {
                        ...(typeof f === 'string' ? { department: f, status: 'قيد الإنجاز' } : f),
                        assignments: nextAssignments,
                    };
                }
                return f;
            });

            const auditEntry = buildAuditEntry({
                action: 'assigned_to_employee',
                profile,
                user,
                department: departmentName,
                stage: 'assigned_to_employee',
                note: `إحالة إلى: ${employeeName} — ${assignDirective || 'للاطلاع واتخاذ اللازم'}`,
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards,
                targetEmployeeId: employeeId,
                targetEmployeeName: employeeName,
                targetEmployeeDepartment: departmentName,
                branchHeadMargin: assignDirective || 'للاطلاع واتخاذ اللازم',
                branchHeadAssignedBy: assignedByName,
                stage: 'assigned_to_employee',
                status: `محال إلى: ${employeeName}`,
                auditTrail: arrayUnion(auditEntry),
            });

            soundEffects.playSuccessChime();
            setViewMail({
                ...viewMail,
                forwardedTo: updatedForwards,
                targetEmployeeId: employeeId,
                targetEmployeeName: employeeName,
                targetEmployeeDepartment: departmentName,
                branchHeadMargin: assignDirective || 'للاطلاع واتخاذ اللازم',
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
            });
            setShowAssignForm(false);
            setEditingAssignmentIdx(null);
            setAssignUserUid('');
            setAssignDirective('');
            globalShowAlert(
                editingAssignmentIdx !== null
                    ? `تم تعديل الإحالة إلى (${employeeName}) بنجاح ✓`
                    : `تم إحالة البريد بنجاح إلى (${employeeName}) ✓`,
                'success'
            );
            try {
                await logActivity(
                    profile || user,
                    'تحويل / إحالة كتاب',
                    `تمت إحالة الكتاب رقم (${viewMail.number || '-'}) بعنوان "${viewMail.subject || '-'}" إلى الموظف (${employeeName})`,
                    {
                        mailId: viewMail.id,
                        mailNumber: viewMail.number,
                        targetEmployee: employeeName,
                        targetUid: assignUserUid,
                        actionType: 'assign_to_employee',
                        department: departmentName,
                    }
                );
            } catch {}
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء إحالة البريد');
        }
    };

    const assignments = safeArray(myForward.assignments);
    const isAssignedToMe = assignments.some(a => a.assignedToUid === uid);

    return (
        <div className="bg-indigo-50 dark:bg-indigo-900/10 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/30">
            <div className="flex justify-between items-start mb-4">
                <h4 className="font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2"><Mail className="w-5 h-5" /> التوجيه والهامش</h4>
                <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1 ${isCompleted ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
                    {isCompleted ? <CheckCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {isCompleted ? 'تم الإنجاز' : 'قيد الإنجاز'}
                </span>
            </div>

            <p className="text-sm font-bold text-slate-700 dark:text-slate-300 bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-xl border border-indigo-100 dark:border-indigo-800/20 mb-4 leading-relaxed">
                {myForward.directive}
            </p>

            {myForward.signature && (
                <div className="flex justify-end">
                    <div className="inline-block p-4 bg-white dark:bg-slate-800 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 shadow-md transform rotate-[-2deg]">
                        <div className="border-b-2 border-dashed border-indigo-100 dark:border-indigo-700 pb-2 mb-2">
                            <p className="text-xs font-black text-indigo-600 dark:text-indigo-400 text-center">ختم التحويل</p>
                        </div>
                        <p className="text-sm font-black text-slate-800 dark:text-white text-center">{myForward.signature.name}</p>
                        <p className="text-[10px] text-slate-400 text-center mt-2 font-mono" dir="ltr">{new Date(myForward.signature.timestamp).toLocaleString('en-GB')}</p>
                    </div>
                </div>
            )}

            {assignments.length > 0 && (
                <div className="mt-6">
                    <h5 className="text-sm font-black text-purple-600 dark:text-purple-400 mb-3 flex items-center gap-2"><Eye className="w-4 h-4" /> إحالات الموظفين</h5>
                    <div className="space-y-3">
                        {assignments.map((assignment: any, idx: number) => (
                            <div key={idx} className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-xl border border-purple-100 dark:border-purple-800/30">
                                <div className="flex justify-between items-center gap-2 mb-2 flex-wrap">
                                    <p className="font-bold text-slate-800 dark:text-white text-sm">
                                        {assignment.assignedToName} <span className="text-xs text-slate-500">({assignment.assignedToRole})</span>
                                    </p>
                                    <div className="flex items-center gap-1.5">
                                        <span className={`px-2 py-1 rounded text-[10px] font-black ${assignment.status === 'منجز' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                            {assignment.status}
                                        </span>
                                        {assignment.status !== 'منجز' && canManageBranchMailStrict && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingAssignmentIdx(idx);
                                                        setAssignUserUid(assignment.assignedToUid || '');
                                                        setAssignDirective(assignment.directive || '');
                                                        setShowAssignForm(true);
                                                    }}
                                                    className="px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-[10px] font-black"
                                                >
                                                    تعديل
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        try {
                                                            const updatedForwards = safeArray(viewMail.forwardedTo).map((f: any) => {
                                                                const fDept = typeof f === 'string' ? f : f.department;
                                                                if (!isSameDepartment(fDept, departmentName)) return f;
                                                                return {
                                                                    ...f,
                                                                    assignments: safeArray(f.assignments).filter((_: any, i: number) => i !== idx),
                                                                };
                                                            });
                                                            await updateDoc(doc(db, 'admin_mail', viewMail.id), { forwardedTo: updatedForwards });
                                                            setViewMail({ ...viewMail, forwardedTo: updatedForwards });
                                                            globalShowAlert('تم حذف الإحالة بنجاح', 'success');
                                                        } catch {
                                                            globalShowAlert('تعذّر حذف الإحالة', 'error');
                                                        }
                                                    }}
                                                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-[10px] font-black"
                                                >
                                                    حذف
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-300 font-bold bg-purple-50 dark:bg-purple-900/10 p-2 rounded-lg mb-2">التوجيه: {assignment.directive}</p>
                                {assignment.status === 'منجز' && (
                                    <div className="bg-emerald-50 dark:bg-emerald-900/10 p-2 rounded-lg border border-emerald-100 dark:border-emerald-800/20">
                                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">الإجراء المتخذ: {assignment.actionTaken}</p>
                                        <p className="text-[10px] text-slate-500 mt-1 font-mono">{new Date(assignment.completionDate).toLocaleString('ar-IQ')}</p>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {isCompleted && (
                <div className="mt-6 pt-4 border-t border-indigo-200/50 dark:border-indigo-800/30">
                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-2">معلومات الإنجاز:</h5>
                    <div className="bg-emerald-50 dark:bg-emerald-900/10 p-4 rounded-xl border border-emerald-100 dark:border-emerald-800/20">
                        {myForward.replyNumber && <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2"><span className="text-emerald-600 dark:text-emerald-500">رقم كتاب الرد:</span> {myForward.replyNumber}</p>}
                        {myForward.completionNote && <p className="text-sm font-bold text-slate-700 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">الملاحظات:</span> {myForward.completionNote}</p>}
                        {myForward.completionDate && <p className="text-xs text-slate-500 mt-2 font-mono">تاريخ الإنجاز: {new Date(myForward.completionDate).toLocaleString('ar-IQ')}</p>}
                    </div>
                </div>
            )}

            {!isCompleted && !showCompleteForm && !showRerouteForm && !showAssignForm && (canManageBranchMailStrict || isAssignedToMe) && (
                <div className="mt-6 flex flex-wrap justify-end gap-3">
                    {canManageBranchMailStrict && (
                        <button type="button" onClick={() => setShowAssignForm(true)} className="px-5 py-3 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl shadow-lg shadow-purple-500/30 transition-all flex items-center gap-2">
                            <Plus className="w-5 h-5" /> إحالة لموظف
                        </button>
                    )}
                    <DirectorIncomingActionButtons
                        viewMail={viewMail}
                        setViewMail={setViewMail}
                        departmentName={departmentName}
                        myForward={myForward}
                        canManageBranchMail={canManageBranchMailStrict}
                        setShowRerouteForm={setShowRerouteForm}
                        onCloseOtherForms={() => { setShowCompleteForm(false); setShowRerouteForm(false); }}
                        user={user}
                        profile={profile}
                    />
                    <button type="button" onClick={() => setShowCompleteForm(true)} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                        <CheckCircle className="w-5 h-5" /> إنجاز الموقف
                    </button>
                </div>
            )}

            {showCompleteForm && (
                <form onSubmit={handleCompleteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-4 flex items-center gap-2">
                        <CheckCircle className="w-4 h-4" />
                        <span>إدخال تفاصيل الإنجاز واتخاذ الإجراءات</span>
                    </h5>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">رقم كتاب الرد (اختياري)</label>
                            <input type="text" value={replyNumber} onChange={e => setReplyNumber(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500" placeholder="مثال: 1234/5" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">الإجراء المتخذ (الملاحظة الرئيسية) *</label>
                            <select required value={completionNote} onChange={e => setCompletionNote(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none">
                                <option value="">اختر الإجراء...</option>
                                <option value="تم إعداد الكتاب">تم إعداد الكتاب</option>
                                <option value="تم الحفظ لا يوجد إجراء">تم الحفظ لا يوجد إجراء</option>
                                <option value="يتم جمع الأوليات">يتم جمع الأوليات</option>
                                <option value="أخرى">أخرى (كتابة تفاصيل)</option>
                            </select>
                        </div>

                        {completionNote === 'أخرى' && (
                            <div>
                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">تفاصيل الملاحظة الإضافية *</label>
                                <textarea required value={replyNumber} onChange={e => setReplyNumber(e.target.value)} rows={3} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none" placeholder="اكتب الإجراء الذي تم اتخاذه..."></textarea>
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">مرفق كتاب الرد / الإجراء المتخذ (سكنر)</label>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={async () => {
                                        globalShowAlert('جاري فحص اتصال السكنر بالحاسوب...', 'info');
                                        try {
                                            const pingCheck = await scannerPing();
                                            if (!pingCheck.ok) throw new Error('Bridge offline');
                                        } catch {
                                            openScannerSetup();
                                            return;
                                        }
                                        try {
                                            globalShowAlert('تم الاتصال بالسكنر! يرجى وضع كتاب الرد وتأكيد السحب من نافذة ويندوز...', 'info');
                                            setCompletionUploading(true);
                                            const response = await scannerFetchScan();
                                            if (!response.ok) {
                                                const errJson = await response.json().catch(() => null);
                                                throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
                                            }
                                            const data = await response.json();
                                            if (data && data.image) {
                                                const compressedImage = await compressDocumentScan(data.image);
                                                setCompletionAttachment(compressedImage);
                                                setCompletionAttachmentName(`كتاب_رد_${Date.now()}.jpg`);
                                                globalShowAlert('تم سحب كتاب الرد وضغطه بنجاح!', 'success');
                                            }
                                        } catch (err: any) {
                                            console.error(err);
                                            globalShowAlert(err?.message || 'فشل سحب كتاب الرد من الماسح الضوئي', 'error');
                                        } finally {
                                            setCompletionUploading(false);
                                        }
                                    }}
                                    disabled={completionUploading}
                                    className="flex-1 h-10 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/50 dark:text-emerald-300 rounded-xl font-black text-xs flex justify-center items-center gap-1.5 border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>سحب الرد من السكنر</span>
                                </button>
                                <input
                                    type="file"
                                    ref={completionFileInputRef}
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        setCompletionUploading(true);
                                        try {
                                            const compressed = await compressDocumentScan(file);
                                            setCompletionAttachment(compressed);
                                            setCompletionAttachmentName(file.name);
                                            globalShowAlert('تم إرفاق كتاب الرد بنجاح', 'success');
                                        } catch (err) {
                                            console.error(err);
                                            const reader = new FileReader();
                                            reader.onloadend = () => {
                                                setCompletionAttachment(reader.result as string);
                                                setCompletionAttachmentName(file.name);
                                            };
                                            reader.readAsDataURL(file);
                                        } finally {
                                            setCompletionUploading(false);
                                        }
                                    }}
                                    accept="image/*,.pdf"
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    onClick={() => completionFileInputRef.current?.click()}
                                    disabled={completionUploading}
                                    className="flex-1 h-10 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-black text-xs flex justify-center items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>إرفاق ملف يدوياً</span>
                                </button>
                            </div>
                            {completionAttachment && (
                                <div className="mt-2 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300 font-bold">
                                    <span className="flex items-center gap-1.5">
                                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                                        <span>تم إرفاق وثيقة كتاب الرد ({completionAttachmentName || 'سكنر'})</span>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => { setCompletionAttachment(null); setCompletionAttachmentName(''); }}
                                        className="text-rose-500 hover:text-rose-600 text-[11px] font-bold"
                                    >
                                        إزالة
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={attachSigReroute}
                                        onChange={(e) => setAttachSigReroute(e.target.checked)}
                                        className="w-4 h-4 rounded accent-indigo-600"
                                    />
                                    <span>إرفاق توقيعي الرسمي مع الهامش</span>
                                </label>
                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                            </div>
                            {attachSigReroute && signatureUrl && (
                                <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-9 max-w-[120px] object-contain" />
                                </div>
                            )}
                        </div>
                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                            <button type="button" onClick={() => setShowCompleteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                            <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                <CheckCircle className="w-4 h-4" /> تأكيد الإنجاز
                            </button>
                        </div>
                    </div>
                </form>
            )}

            {showAssignForm && (
                <form onSubmit={handleAssignToEmployee} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-purple-200 dark:border-purple-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                    <h5 className="text-sm font-black text-purple-600 dark:text-purple-400 mb-4 flex items-center gap-2"><Plus className="w-4 h-4" /> إحالة البريد إلى وحدة أو موظف داخل الشعبة</h5>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-purple-500 dark:text-purple-300 mb-1">الوحدة أو الموظف المعني *</label>
                            <select required value={assignUserUid} onChange={e => setAssignUserUid(e.target.value)} className="w-full h-10 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer">
                                <option value="">اختر الوحدة أو الموظف...</option>
                                {branchUnits.length > 0 && (
                                    <optgroup label="── وحدات الشعبة ──">
                                        {branchUnits.map((unitName) => (
                                            <option key={`unit::${unitName}`} value={`unit::${unitName}`}>
                                                🏢 {unitName}
                                            </option>
                                        ))}
                                    </optgroup>
                                )}
                                <optgroup label={`── موظفو الشعبة (${branchUsers.length}) ──`}>
                                    {branchUsers.map(u => (
                                        <option key={u.id} value={u.id}>
                                            👤 {u.name || u.email} {u.unit ? `(${u.unit})` : (u.jobTitle ? `(${u.jobTitle})` : '')}
                                        </option>
                                    ))}
                                </optgroup>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-purple-500 dark:text-purple-300 mb-1.5">هوامش جاهزة سريعة (اضغط للاختيار):</label>
                            <div className="flex flex-wrap gap-1.5 mb-2.5">
                                {QUICK_ASSIGN_MARGINS.map((preset) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setAssignDirective(preset)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition-all ${
                                            assignDirective === preset
                                                ? 'bg-purple-600 border-purple-600 text-white'
                                                : 'bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40'
                                        }`}
                                    >
                                        {preset}
                                    </button>
                                ))}
                            </div>
                            <label className="block text-xs font-bold text-purple-500 dark:text-purple-300 mb-1">هامش الإحالة (التوجيه) *</label>
                            <input type="text" required value={assignDirective} onChange={e => setAssignDirective(e.target.value)} className="w-full h-10 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500" placeholder="اختر من الهوامش الجاهزة أعلاه أو اكتب توجيهاً..." />
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={attachSigReroute}
                                        onChange={(e) => setAttachSigReroute(e.target.checked)}
                                        className="w-4 h-4 rounded accent-indigo-600"
                                    />
                                    <span>إرفاق توقيعي الرسمي مع الهامش</span>
                                </label>
                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                            </div>
                            {attachSigReroute && signatureUrl && (
                                <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-9 max-w-[120px] object-contain" />
                                </div>
                            )}
                        </div>
                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                            <button type="button" onClick={() => { setShowAssignForm(false); setEditingAssignmentIdx(null); }} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                            <button type="submit" className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl shadow-lg shadow-purple-500/30 transition-all flex items-center gap-2">
                                <CheckCircle className="w-4 h-4" /> {editingAssignmentIdx !== null ? 'حفظ تعديل الإحالة' : 'تأكيد الإحالة'}
                            </button>
                        </div>
                    </div>
                </form>
            )}

            {showRerouteForm && (
                <DirectorRerouteForm
                    viewMail={viewMail}
                    setViewMail={setViewMail}
                    departmentName={departmentName}
                    onClose={() => setShowRerouteForm(false)}
                    user={user}
                    profile={profile}
                    signatureUrl={signatureUrl}
                />
            )}
        </div>
    );
}

/**
 * 2) قسم توقيع ومصادقة مسؤول الشعبة على المسودات الصادرة داخل نافذة تفاصيل الكتاب
 */
export function DivisionOutgoingSignatureSection({
    viewMail,
    setViewMail,
    departmentName,
    user,
    profile,
    signatureUrl,
}: {
    viewMail: any;
    setViewMail: (m: any) => void;
    departmentName: string;
    user: any;
    profile: any;
    signatureUrl?: string | null;
}) {
    const currentRole = profile?.role || user?.role;
    const canSignBranchHead = ['admin', 'branch_manager', 'deputy_branch_manager'].includes(currentRole);
    const [showReturnForm, setShowReturnForm] = useState(false);
    const [returnNoteText, setReturnNoteText] = useState('');
    const [returningDraft, setReturningDraft] = useState(false);

    const handleReturnForAmendment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;
        const cleanNote = returnNoteText.trim();
        if (!cleanNote) {
            globalShowAlert('يرجى كتابة ملاحظة واضحة للموظف توضّح سبب إعادة المسودة للتعديل', 'warning');
            return;
        }
        setReturningDraft(true);
        try {
            const reviewerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            const timestamp = new Date().toISOString();
            const auditEntry = buildAuditEntry({
                action: 'returned_for_amendment',
                profile,
                user,
                department: departmentName,
                stage: 'returned_for_amendment',
                note: cleanNote,
            });

            const updateData: any = {
                stage: 'returned_for_amendment',
                status: 'مُعاد للموظف للتعديل من قبل مسؤول الشعبة',
                employeeStatus: 'مُعاد للتعديل من مسؤول الشعبة',
                returnNote: cleanNote,
                returnedBy: reviewerName,
                returnedAt: timestamp,
                lastActionAt: timestamp,
                auditTrail: arrayUnion(auditEntry),
            };

            await updateDoc(doc(db, 'admin_mail', viewMail.id), updateData);

            soundEffects.playSuccessChime();
            setViewMail({
                ...viewMail,
                ...updateData,
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
            });
            setShowReturnForm(false);
            setReturnNoteText('');
            globalShowAlert('تمت إعادة المسودة للموظف مع ملاحظة التعديل بنجاح!', 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء إعادة المسودة للموظف', 'error');
        } finally {
            setReturningDraft(false);
        }
    };

    const handleSignBranchMemo = async () => {
        if (!viewMail) return;
        try {
            const signerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            const signerPosition = profile?.position || `مسؤول ${departmentName}`;
            const timestamp = new Date().toISOString();
            const signatureData = {
                name: signerName,
                role: signerPosition,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {}),
            };

            const updatedForwards = [
                {
                    department: 'مكتب مدير القسم',
                    directive: `إجراء مدقق ومصادق وموقع من مسؤول الشعبة (${signerName})، مرفوع للسيد مدير القسم للتوقيع والمصادقة تمهيداً للإحالة لوحدة الصادر.`,
                    status: 'بانتظار توقيع ومصادقة مدير القسم',
                    timestamp: timestamp,
                },
                {
                    department: 'الإدارة والحاسبة',
                    directive: 'مرور بالإدارة للعلم والتدقيق الإداري تمهيداً للإصدار والتصدير الرسمي.',
                    status: 'قيد المتابعة الإدارية',
                    timestamp: timestamp,
                },
            ];

            const updatedOfficialDoc = viewMail.officialDocData ? {
                ...viewMail.officialDocData,
                signerName: signerName,
                signerTitle: signerPosition,
            } : null;

            const auditEntry = buildAuditEntry({
                action: 'branch_head_signed',
                profile,
                user,
                department: departmentName,
                stage: 'awaiting_director_signature',
                note: `توقيع ومصادقة مسؤول الشعبة (${signerName}) ورفع المسودة لمدير القسم`,
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                branchHeadSignature: signatureData,
                status: 'بانتظار مصادقة وتوقيع مدير القسم (مروراً بالإدارة)',
                stage: 'awaiting_director_signature',
                isBranchSigned: true,
                signedAt: timestamp,
                returnNote: null,
                forwardedTo: updatedForwards,
                auditTrail: arrayUnion(auditEntry),
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {}),
            });

            if (viewMail.originMailId) {
                try {
                    await updateDoc(doc(db, 'admin_mail', viewMail.originMailId), {
                        status: 'بانتظار مصادقة وتوقيع مدير القسم (مروراً بالإدارة)',
                        stage: 'awaiting_director_signature',
                        lastActionAt: timestamp,
                        auditTrail: arrayUnion(auditEntry),
                    });
                } catch {}
            }

            soundEffects.playSuccessChime();
            setViewMail({
                ...viewMail,
                branchHeadSignature: signatureData,
                status: 'بانتظار مصادقة وتوقيع مدير القسم (مروراً بالإدارة)',
                stage: 'awaiting_director_signature',
                returnNote: null,
                forwardedTo: updatedForwards,
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {}),
            });
            globalShowAlert(`تم تدقيق ومصادقة الإجراء وتوقيعه بنجاح وإحالته لمدير القسم (مروراً بالإدارة)!`, 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء توقيع المذكرة');
        }
    };

    const showDivisionReviewActions =
        !viewMail.branchHeadSignature &&
        canSignBranchHead &&
        (isAwaitingDivisionHeadStage(viewMail) || !viewMail.isExternal);

    return (
        <>
            {showDivisionReviewActions && (
                <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={handleSignBranchMemo}
                            className="px-5 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black rounded-xl shadow-lg shadow-cyan-500/30 transition-all flex items-center gap-2 text-xs sm:text-sm"
                        >
                            <PenTool className="w-4 h-4 sm:w-5 sm:h-5" /> تدقيق ومصادقة مسؤول الشعبة وتوقيعه (رفع لمدير القسم والإدارة)
                        </button>
                        {isAwaitingDivisionHeadStage(viewMail) && (
                            <button
                                type="button"
                                onClick={() => setShowReturnForm((v) => !v)}
                                className="px-4 py-3 bg-rose-600/15 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-500/30 font-black rounded-xl transition-all flex items-center gap-2 text-xs sm:text-sm"
                            >
                                <RotateCcw className="w-4 h-4" /> إعادة المسودة للموظف للتعديل
                            </button>
                        )}
                    </div>

                    {showReturnForm && (
                        <form onSubmit={handleReturnForAmendment} className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                            <div className="text-xs font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>ملاحظة مسؤول الشعبة للموظف (إلزامية قبل الإعادة) *</span>
                            </div>
                            <textarea
                                required
                                rows={3}
                                value={returnNoteText}
                                onChange={(e) => setReturnNoteText(e.target.value)}
                                placeholder="اكتب التعديلات المطلوبة من الموظف بوضوح (مثل: تعديل الصياغة / تصحيح الجهة / إرفاق الأوليات)..."
                                className="w-full rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-rose-500 resize-none"
                            />
                            <div className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => { setShowReturnForm(false); setReturnNoteText(''); }}
                                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={returningDraft || !returnNoteText.trim()}
                                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-rose-600/25 disabled:opacity-50"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    {returningDraft ? 'جاري الإعادة...' : 'تأكيد إعادة المسودة للموظف'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            )}

            {viewMail.preparedBySignature?.signatureImage && (
                <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                        <p className="text-xs font-black text-slate-600 dark:text-slate-300">توقيع مُعد الكتاب الصادر</p>
                        <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">{viewMail.preparedBySignature.name}</p>
                        <p className="text-xs font-bold text-slate-500">{viewMail.preparedBySignature.title}</p>
                    </div>
                    <OfficialSignatureStamp
                        signatureImage={viewMail.preparedBySignature.signatureImage}
                        signerName={viewMail.preparedBySignature.name}
                        signerTitle={viewMail.preparedBySignature.title}
                        timestamp={viewMail.preparedBySignature.timestamp}
                        compact
                    />
                </div>
            )}

            {viewMail.branchHeadSignature && (
                <div className="bg-cyan-500/10 p-5 rounded-2xl border border-cyan-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-500">
                            <CheckCircle className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-xs font-black text-cyan-600 dark:text-cyan-400">توقيع ومصادقة مسؤول الشعبة</p>
                            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">{viewMail.branchHeadSignature.name}</p>
                            <p className="text-xs font-bold text-slate-500">{viewMail.branchHeadSignature.role}</p>
                        </div>
                    </div>
                    {viewMail.branchHeadSignature.signatureImage ? (
                        <OfficialSignatureStamp
                            signatureImage={viewMail.branchHeadSignature.signatureImage}
                            signerName={viewMail.branchHeadSignature.name}
                            signerTitle={viewMail.branchHeadSignature.role}
                            timestamp={viewMail.branchHeadSignature.timestamp}
                            compact
                        />
                    ) : (
                        <div className="inline-block p-3 bg-white dark:bg-slate-800 rounded-xl border border-cyan-500/40 shadow-sm text-center">
                            <div className="text-[10px] font-black text-cyan-600 dark:text-cyan-400">مذكرة شعبة معتمدة</div>
                            <p className="text-[10px] text-slate-400 mt-1 font-mono" dir="ltr">
                                {new Date(viewMail.branchHeadSignature.timestamp).toLocaleString('ar-IQ')}
                            </p>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}

/**
 * 3) زر ومودال إنشاء / رفع مسودة بريد صادر للشعبة أو الإدارة
 */
export function DivisionOutgoingCreator({
    departmentName,
    isCentralOutgoingUnit,
    isLogisticsDept,
    hideArchiveExplorer,
    user,
    profile,
    signatureUrl,
}: {
    departmentName: string;
    isCentralOutgoingUnit: boolean;
    isLogisticsDept: boolean;
    hideArchiveExplorer: boolean;
    user: any;
    profile: any;
    signatureUrl?: string | null;
}) {
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [newMail, setNewMail] = useState<NewOutgoingMailData>({ subject: '', number: '', to: '', committeeChair: '' });
    const [attachment, setAttachment] = useState<string | null>(null);
    const [ocrBusy, setOcrBusy] = useState(false);
    const [ocrStatus, setOcrStatus] = useState('');
    const [previewAttachmentZoom, setPreviewAttachmentZoom] = useState(false);
    const [attachSigOutgoing, setAttachSigOutgoing] = useState(true);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const runAutoReadLetter = async (compressedImage: string) => {
        setOcrBusy(true);
        setOcrStatus('جاري استخراج بيانات الكتاب...');
        const result = await extractLetterFieldsWithQrAndOcr({
            compressedImage,
            direction: 'outgoing',
            departmentName,
            isLogistics: isLogisticsDept,
        });
        if (result.fields) {
            const f = result.fields;
            setNewMail(prev => ({
                ...prev,
                number: f.number || prev.number,
                date: f.date || prev.date,
                subject: f.subject || prev.subject,
                to: f.party || prev.to,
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

    const handleCreateOutgoing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newMail.subject || !newMail.to) return;

        const isExternal = newMail.to === 'خارج القسم';
        const isDirectorOffice = newMail.to === 'مكتب مدير القسم';
        const dateStr = new Date().toLocaleDateString('en-CA');
        const isCentralAdmin = departmentName === 'الإدارة والحاسبة';
        const timestamp = new Date().toISOString();

        const forwards: any[] = [];
        let stageVal = 'registered';
        let statusVal = 'صادر جديد';
        let branchHeadSig: any = null;
        let isBranchSignedVal = false;

        if (isExternal) {
            forwards.push({
                department: 'مكتب مدير القسم',
                directive: `مرفوع من شعبة (${departmentName}) لغرض التوقيع والمصادقة وإحالته لوحدة الصادر بشعبة الإدارة.`,
                status: 'بانتظار توقيع مدير القسم',
                timestamp: timestamp,
            });
            stageVal = 'awaiting_director_signature';
            statusVal = 'بانتظار توقيع ومصادقة مدير القسم';
        } else if (isDirectorOffice) {
            const signerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            branchHeadSig = {
                name: signerName,
                role: profile?.position || `مسؤول ${departmentName}`,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {}),
            };
            isBranchSignedVal = true;
            forwards.push({
                department: 'مكتب مدير القسم',
                directive: `مطالعة رسمية مرفوعة من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع وبيان الرأي / التوجيه`,
                status: 'بانتظار توجيه وهامش مدير القسم',
                timestamp: timestamp,
                signature: branchHeadSig,
            });
            stageVal = 'awaiting_director_signature';
            statusVal = `مطالعة مرفوعة لمدير القسم (بتوقيع مسؤول الشعبة)`;
        } else {
            const signerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            branchHeadSig = {
                name: signerName,
                role: profile?.position || `مسؤول ${departmentName}`,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {}),
            };
            isBranchSignedVal = true;
            forwards.push({
                department: newMail.to,
                directive: `مذكرة داخلية صادرة وموقعة رسمياً من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع واتخاذ اللازم أصولياً`,
                status: 'وارد جديد',
                timestamp: timestamp,
                signature: branchHeadSig,
            });
            stageVal = 'branch_memo_issued';
            statusVal = `مذكرة داخلية صادرة من مسؤول شعبة (${departmentName}) ومحالة إلى (${newMail.to})`;
        }

        try {
            const uploaded = await uploadMailAttachmentWithMeta(attachment, 'outgoing', new Date().getFullYear());
            await addDoc(collection(db, 'admin_mail'), {
                number: isCentralAdmin ? (newMail.number || 'قيد الإصدار') : (newMail.number || (isExternal ? 'قيد التوقيع والإصدار' : `صادر ${departmentName}/${Date.now().toString().slice(-4)}`)),
                date: dateStr,
                party: newMail.to,
                subject: newMail.subject,
                ...(isLogisticsDept && newMail.committeeChair?.trim() ? { committeeChair: newMail.committeeChair.trim() } : {}),
                type: 'صادر',
                attachment: uploaded.url,
                ...(uploaded.sha256 ? { attachmentSha256: uploaded.sha256 } : {}),
                ...(uploaded.sizeBytes ? { attachmentSizeBytes: uploaded.sizeBytes } : {}),
                timestamp: serverTimestamp(),
                forwardedTo: forwards,
                sourceDepartment: departmentName,
                preparedBy: profile?.name || user?.email || 'موظف',
                preparedByUid: profile?.uid || user?.uid,
                ...(attachSigOutgoing && signatureUrl ? {
                    preparedBySignature: {
                        name: profile?.name || user?.displayName || user?.email || 'موظف',
                        title: profile?.position || departmentName,
                        timestamp: timestamp,
                        signatureImage: signatureUrl,
                    },
                } : {}),
                isExternal: isExternal,
                requiresManagerSignature: isExternal,
                branchHeadSignature: branchHeadSig,
                isBranchSigned: isBranchSignedVal,
                stage: stageVal,
                status: statusVal,
                isDraft: isExternal && !isCentralAdmin,
                isIssued: !isExternal,
                auditTrail: [
                    buildAuditEntry({
                        action: 'outgoing_draft_created',
                        profile,
                        user,
                        department: departmentName,
                        stage: stageVal,
                        note: `موضوع: ${newMail.subject} | إلى: ${newMail.to}`,
                    }),
                ],
            });

            try {
                await logActivity(
                    profile || user,
                    isExternal ? 'رفع مسودة كتاب صادر' : 'إصدار مذكرة داخلية بين الشعب',
                    `تم إنشاء صادر بموضوع: (${newMail.subject}) موجه إلى: (${newMail.to})`,
                    { department: departmentName }
                );
            } catch {}

            setShowCreateForm(false);
            setNewMail({ subject: '', number: '', to: '', committeeChair: '' });
            setAttachment(null);
            setOcrStatus('');
            if (isExternal) {
                globalShowAlert('تم رفع مسودة الكتاب الصادر بنجاح وإحالتها لمكتب مدير القسم للتوقيع والمصادقة، وستتحول بعدها لوحدة الصادر بشعبة الإدارة لمنح الرقم والتاريخ الرسمي.', 'success');
            } else if (isDirectorOffice) {
                globalShowAlert('تم رفع المطالعة بتوقيع مسؤول الشعبة وإحالتها لمكتب مدير القسم بنجاح!', 'success');
            } else {
                globalShowAlert(`تم إصدار المذكرة الداخلية بصادر شعبة (${departmentName}) وتحويلها فوراً لوارد (${newMail.to}) بنجاح!`, 'success');
            }
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء إنشاء الكتاب');
        }
    };

    return (
        <>
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => setShowCreateForm(true)}
                    className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-black text-xs sm:text-sm rounded-xl shadow-lg shadow-sky-500/30 transition-all flex items-center gap-2 cursor-pointer"
                >
                    <Plus className="w-4 h-4" /> {isCentralOutgoingUnit ? 'إرفاق / إنشاء صادر رسمي' : 'إرفاق مسودة صادر للتوقيع'}
                </button>
            </div>

            {typeof document !== 'undefined' && createPortal(
                <>
                    <AnimatePresence>
                        {showCreateForm && (
                            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                                <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-xl overflow-hidden border border-slate-300/60 dark:border-slate-700">
                                    <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                        <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                            <Send className="w-5 h-5 text-sky-400" />
                                            {isCentralOutgoingUnit ? 'إنشاء كتاب صادر' : 'رفع مسودة كتاب صادر'}
                                        </h3>
                                        <button type="button" onClick={() => setShowCreateForm(false)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                    </div>

                                    <form onSubmit={handleCreateOutgoing} className="p-6 space-y-5">
                                        {!isCentralOutgoingUnit && (
                                            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 font-bold">
                                                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-500" />
                                                <span>
                                                    ضوابط القسم: سيتم رفع مسودة هذا الكتاب إلى مكتب مدير القسم للمصادقة والتوقيع أولاً، وفور مصادقته يحال تلقائياً لوحدة الصادر (شعبة الإدارة) لمنحه رقم وتاريخ صادر رسمي وتصديره.
                                                </span>
                                            </div>
                                        )}
                                        <div>
                                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">الجهة المستهدفة (إلى) *</label>
                                            <select required value={newMail.to} onChange={e => setNewMail({ ...newMail, to: e.target.value })} className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500 appearance-none">
                                                <option value="">اختر الجهة...</option>
                                                <option value="خارج القسم" className="font-black text-rose-500">خارج القسم (يتطلب توقيع السيد المدير)</option>
                                                <optgroup label="شعب ووحدات القسم">
                                                    {ALL_DEPARTMENTS.filter(d => d !== departmentName).map(d => (
                                                        <option key={d} value={d}>{d}</option>
                                                    ))}
                                                </optgroup>
                                            </select>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="col-span-2">
                                                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">موضوع الكتاب *</label>
                                                <input required type="text" value={newMail.subject} onChange={e => setNewMail({ ...newMail, subject: e.target.value })} className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500" placeholder="مثال: موقف إنجازات الشهر..." />
                                            </div>
                                            <div className="col-span-2">
                                                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">رقم الكتاب (إن وجد)</label>
                                                <input type="text" value={newMail.number} onChange={e => setNewMail({ ...newMail, number: e.target.value })} className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500" placeholder="مثال: 3387" />
                                            </div>
                                            {isLogisticsDept && !hideArchiveExplorer && (
                                                <div className="col-span-2">
                                                    <label className="block text-sm font-bold text-amber-600 dark:text-amber-400 mb-1.5">اسم رئيس اللجنة (إن وجد)</label>
                                                    <input type="text" value={newMail.committeeChair} onChange={e => setNewMail({ ...newMail, committeeChair: e.target.value })} className="w-full h-11 rounded-xl border border-amber-400/50 dark:border-amber-500/40 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500" placeholder="مثال: رئيس لجنة / ..." />
                                                </div>
                                            )}
                                        </div>

                                        <div className="mt-4">
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">المرفقات (السكنر / برنامج الأرشفة المحلي)</label>
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                                    نسخة PDF مضغوطة واحدة مشتركة للمدير والشعبة والأرشفة
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                                <button type="button" onClick={handleScanner} className="h-12 bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:hover:bg-sky-900/50 dark:text-sky-300 rounded-xl font-black text-xs sm:text-sm flex justify-center items-center gap-2 border border-sky-200 dark:border-sky-800 transition-colors">
                                                    <Printer className="w-4 h-4 shrink-0" /> سحب من السكنر
                                                </button>
                                                <input
                                                    type="file"
                                                    id="archive-program-file-input"
                                                    accept=".pdf,image/*"
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const f = e.target.files?.[0];
                                                        if (!f) return;
                                                        const parsed = parseArchiveFileNameMetadata(f.name);
                                                        if (parsed.number || parsed.date || parsed.subject) {
                                                            setNewMail((prev) => ({
                                                                ...prev,
                                                                number: prev.number || parsed.number || '',
                                                                date: prev.date || parsed.date || prev.date,
                                                                subject: prev.subject || parsed.subject || '',
                                                            }));
                                                        }
                                                        handleFileUpload(e);
                                                        globalShowAlert(
                                                            `تم جلب الكتاب من برنامج الأرشفة (${f.name})${parsed.number ? ` وتعبئة الرقم (${parsed.number})` : ''} — جاري إكمال القراءة والضغط...`,
                                                            'success'
                                                        );
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        try {
                                                            const ctrl = new AbortController();
                                                            const t = setTimeout(() => ctrl.abort(), 1800);
                                                            const res = await fetch('http://127.0.0.1:47891/archive-latest', { signal: ctrl.signal });
                                                            clearTimeout(t);
                                                            if (res.ok) {
                                                                const data = await res.json();
                                                                if (data?.dataUrl) {
                                                                    const parsed = parseArchiveFileNameMetadata(data.fileName || '');
                                                                    setAttachment(data.dataUrl);
                                                                    setNewMail((prev) => ({
                                                                        ...prev,
                                                                        number: data.bookNumber || parsed.number || prev.number || '',
                                                                        date: data.bookDate || parsed.date || prev.date,
                                                                        sender: data.sender || prev.sender || '',
                                                                        subject: data.subject || parsed.subject || prev.subject || '',
                                                                    }));
                                                                    globalShowAlert(`تم جلب آخر كتاب مؤرشف تلقائياً من برنامج الأرشفة (${data.fileName || 'ملف'})!`, 'success');
                                                                    void runAutoReadLetter(data.dataUrl);
                                                                    return;
                                                                }
                                                            }
                                                        } catch {}
                                                        document.getElementById('archive-program-file-input')?.click();
                                                    }}
                                                    className="h-12 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 dark:text-amber-300 rounded-xl font-black text-xs sm:text-sm flex justify-center items-center gap-2 border border-amber-200 dark:border-amber-800 transition-colors"
                                                    title="جلب آخر كتاب مؤرشف من برنامج الأرشفة المنصّب على الحاسوب مع قراءة رقمه وتاريخه تلقائياً"
                                                >
                                                    <FileText className="w-4 h-4 shrink-0" /> جلب من برنامج الأرشفة
                                                </button>
                                                <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,.pdf" className="hidden" />
                                                <button type="button" onClick={() => fileInputRef.current?.click()} className="h-12 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-black text-xs sm:text-sm flex justify-center items-center gap-2 border border-slate-200 dark:border-slate-700 transition-colors">
                                                    إرفاق ملف يدوياً
                                                </button>
                                            </div>
                                            {attachment && (
                                                <div className="mt-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-3">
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
                                                            <span className="truncate">{ocrBusy ? 'جاري قراءة الكتاب وتعبئة الحقول...' : (ocrStatus || 'تم ضغط وإرفاق الكتاب بنجاح')}</span>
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
                                                                className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-black disabled:opacity-50"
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

                                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 flex-wrap">
                                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={attachSigOutgoing}
                                                        onChange={(e) => setAttachSigOutgoing(e.target.checked)}
                                                        className="w-4 h-4 rounded accent-sky-600"
                                                    />
                                                    <span>إرفاق توقيعي الرسمي مع البريد الصادر</span>
                                                </label>
                                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                                            </div>
                                            {attachSigOutgoing && signatureUrl && (
                                                <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-10 max-w-[140px] object-contain" />
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-6">
                                            <button type="button" onClick={() => setShowCreateForm(false)} className="px-5 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors">إلغاء</button>
                                            <button type="submit" className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-black rounded-xl shadow-lg shadow-sky-500/30 transition-all flex items-center gap-2">
                                                <Send className="w-4 h-4" /> {isCentralOutgoingUnit ? 'إرسال وتصدير' : 'رفع مسودة الكتاب للمدير'}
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

/**
 * 4) مودال محرر المخاطبات الرسمية المعتمدة بنموذج Word (كود IMS/04/F2)
 */
export function DivisionOfficialDocModal({
    isOpen,
    editingOfficialDoc,
    onClose,
    departmentName,
    user,
    profile,
}: {
    isOpen: boolean;
    editingOfficialDoc: OfficialDocumentData | null;
    onClose: () => void;
    departmentName: string;
    user: any;
    profile: any;
}) {
    const handleSaveOfficialDoc = async (docData: OfficialDocumentData) => {
        const isCentralAdmin = departmentName === 'الإدارة والحاسبة';
        const isDirectorOffice = departmentName === 'مكتب مدير القسم';
        const timestamp = new Date().toISOString();
        const dateStr = docData.outgoingDate || new Date().toISOString().split('T')[0];
        const outNumber = docData.outgoingNumber || (
            docData.docType === 'div_memo' ? `صادر ${departmentName}/${Date.now().toString().slice(-4)}` :
            docData.docType === 'div_study' ? `مطالعة ${departmentName}/${Date.now().toString().slice(-4)}` :
            isCentralAdmin ? `ص/${Date.now().toString().slice(-4)}` : 'قيد التوقيع والإصدار'
        );

        let stageVal = 'registered';
        let statusVal = 'صادر جديد';
        const forwards: any[] = [];
        let branchHeadSignatureObj: any = null;
        let managerSignatureObj: any = null;
        let isBranchSignedVal = false;
        let isManagerApprovedVal = false;

        if (docData.docType === 'div_memo') {
            const cleanTargetDept = docData.targetParty.replace(/^الى\s*\/\s*/, '').trim();
            branchHeadSignatureObj = {
                name: docData.signerName,
                role: docData.signerTitle,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
            };
            isBranchSignedVal = true;
            stageVal = 'branch_memo_issued';
            statusVal = `مذكرة داخلية صادرة من مسؤول شعبة (${departmentName}) ومحالة إلى (${cleanTargetDept})`;

            forwards.push({
                department: cleanTargetDept,
                directive: `مذكرة داخلية صادرة وموقعة رسمياً من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع واتخاذ ما يلزم أصولياً`,
                status: 'وارد جديد',
                timestamp: timestamp,
                signature: branchHeadSignatureObj,
            });
        } else if (docData.docType === 'div_study') {
            branchHeadSignatureObj = {
                name: docData.signerName,
                role: docData.signerTitle,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
            };
            isBranchSignedVal = true;
            stageVal = 'awaiting_manager_signature';
            statusVal = `مطالعة شعبة مرفوعة لمدير القسم (بتوقيع مسؤول شعبة ${departmentName})`;

            forwards.push({
                department: 'مكتب مدير القسم',
                directive: `مطالعة رسمية مرفوعة من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع وبيان الرأي / التوجيه`,
                status: 'بانتظار توجيه وهامش مدير القسم',
                timestamp: timestamp,
                signature: branchHeadSignatureObj,
            });
        } else if (['dept_memo', 'dept_study', 'dept_cable'].includes(docData.docType)) {
            const currentRole = profile?.role || user?.role || '';
            const isDirector = isDirectorOffice || ['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole);

            if (isDirector) {
                managerSignatureObj = {
                    name: docData.signerName,
                    title: docData.signerTitle,
                    timestamp: timestamp,
                    notes: 'تمت المصادقة والتوقيع للتصدير حسب الأصول والضوابط',
                };
                isManagerApprovedVal = true;
                stageVal = 'ready_for_outgoing_issuance';
                statusVal = 'موقع من مدير القسم - محال لوحدة الصادر';

                forwards.push({
                    department: 'الإدارة والحاسبة',
                    unit: 'وحدة الصادر',
                    directive: `موقع ومصادق رسمياً من مدير القسم — يرجى منح رقم وتاريخ الصادر وتصديره رسمياً خارج القسم`,
                    status: 'بانتظار رقم الصادر والتصدير',
                    timestamp: timestamp,
                    signature: managerSignatureObj,
                });
            } else {
                stageVal = 'awaiting_manager_signature';
                statusVal = 'مسودة كتاب صادر - بانتظار توقيع ومصادقة مدير القسم';

                forwards.push({
                    department: 'مكتب مدير القسم',
                    directive: `مرفوع من شعبة (${departmentName}) لغرض التوقيع والمصادقة وإحالته لوحدة الصادر بشعبة الإدارة`,
                    status: 'بانتظار توقيع مدير القسم',
                    timestamp: timestamp,
                });
            }
        } else if (docData.docType === 'company_letter') {
            stageVal = 'company_letter_issued';
            statusVal = 'صادر رسمياً بتوقيع السيد المدير العام';
        }

        const docPayload: any = {
            type: 'صادر',
            docType: docData.docType,
            number: outNumber,
            date: dateStr,
            party: docData.targetParty,
            subject: docData.subject,
            sourceDepartment: departmentName,
            createdByEmployeeName: profile?.name || user?.displayName || docData.preparedBy,
            createdByEmployeeDept: departmentName,
            officialDocData: docData,
            stage: stageVal,
            status: statusVal,
            isBranchSigned: isBranchSignedVal,
            branchHeadSignature: branchHeadSignatureObj,
            isApprovedByManager: isManagerApprovedVal,
            managerSignature: managerSignatureObj,
            isDraft: !isCentralAdmin && docData.docType !== 'div_memo',
            forwardedTo: forwards,
            timestamp: serverTimestamp(),
        };

        await addDoc(collection(db, 'admin_mail'), docPayload);

        try {
            await logActivity(
                profile || user,
                `إنشاء ${docData.titleBadge} رسمية`,
                `تم إنشاء ${docData.titleBadge} بعنوان: "${docData.subject}" موجهة إلى: "${docData.targetParty}"`,
                { department: departmentName, docType: docData.docType }
            );
        } catch {}

        soundEffects.playSuccessChime();
        onClose();
        globalShowAlert(`تم اعتماد وحفظ ${docData.titleBadge} وتوجيهها إلكترونياً بنجاح!`, 'success');
    };

    return (
        <OfficialDocumentModal
            isOpen={isOpen || !!editingOfficialDoc}
            onClose={onClose}
            defaultDepartment={departmentName}
            initialDocType={departmentName === 'مكتب مدير القسم' || departmentName === 'الإدارة والحاسبة' ? 'dept_memo' : 'div_memo'}
            initialData={editingOfficialDoc}
            onSaveToSystem={handleSaveOfficialDoc}
            theme="dark"
        />
    );
}

export default DivisionIncomingPanel;
