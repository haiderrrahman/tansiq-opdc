"use client";

import React, { useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, doc, updateDoc, addDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { Send, PenTool, BookOpen } from 'lucide-react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import { OfficialSignatureButton, OfficialSignatureStamp } from '@/components/OfficialSignatureManager';
import { ALL_DEPARTMENTS } from './shared/mailTypes';
import { safeArray } from './shared/mailHelpers';
import { buildAuditEntry, isAwaitingDirectorStage } from './shared/mailAudit';

interface DirectorIncomingActionsProps {
    viewMail: any;
    setViewMail: (m: any) => void;
    departmentName: string;
    myForward: any;
    canManageBranchMail: boolean;
    showRerouteForm: boolean;
    setShowRerouteForm: (v: boolean) => void;
    onCloseOtherForms: () => void;
    user: any;
    profile: any;
    signatureUrl?: string | null;
}

export function DirectorIncomingActionButtons({
    viewMail,
    setViewMail,
    departmentName,
    myForward,
    canManageBranchMail,
    setShowRerouteForm,
    onCloseOtherForms,
    user,
    profile,
}: Omit<DirectorIncomingActionsProps, 'showRerouteForm' | 'signatureUrl'>) {
    if (!canManageBranchMail) return null;

    const handleManagerSign = async () => {
        if (!viewMail) return;
        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: 'تم توقيع ومصادقة الكتاب',
                        completionDate: new Date().toISOString(),
                    };
                }
                return f;
            });

            const sig = {
                name: profile?.name || user?.email || 'مدير القسم',
                timestamp: new Date().toISOString(),
            };

            const auditEntry = buildAuditEntry({
                action: 'manager_approved_incoming',
                profile,
                user,
                department: departmentName,
                note: 'تم توقيع ومصادقة الكتاب',
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards,
                managerSignature: sig,
                auditTrail: arrayUnion(auditEntry),
            });

            setViewMail({
                ...viewMail,
                forwardedTo: updatedForwards,
                managerSignature: sig,
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
            });
            globalShowAlert('تمت المصادقة على الكتاب بنجاح!');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء مصادقة الكتاب');
        }
    };

    const handleForwardAsCircular = async () => {
        if (!viewMail) return;
        globalShowConfirm('هل أنت متأكد من تحويل هذا البريد كتعميم مركزي ليعمم على الشعب؟', async () => {
            try {
                await addDoc(collection(db, 'admin_broadcasts'), {
                    title: viewMail.subject,
                    details: `تعميم محول من الإدارة:\nرقم الكتاب: ${viewMail.number}\nتاريخ الكتاب: ${viewMail.date}\nالجهة الوارد منها: ${viewMail.party || '-'}`,
                    type: 'instruction',
                    timestamp: serverTimestamp(),
                    createdBy: profile?.name || user?.email || 'مدير القسم',
                    creatorId: profile?.uid || user?.uid,
                    department: 'الإدارة والحاسبة',
                    status: 'pending_admin',
                    attachment: null, // مرجعي من البريد الأصلي عبر mailId لمنع تكرار وتضخم قاعدة البيانات
                    mailId: viewMail.id,
                });

                const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                    const fDept = typeof f === 'string' ? f : f.department;
                    if (fDept === departmentName) {
                        return {
                            ...f,
                            status: 'منجز',
                            completionNote: 'تم تحويله كتعميم مركزي',
                            completionDate: new Date().toISOString(),
                        };
                    }
                    return f;
                });

                const auditEntry = buildAuditEntry({
                    action: 'forwarded_as_circular',
                    profile,
                    user,
                    department: departmentName,
                    note: 'تم تحويله كتعميم مركزي',
                });

                await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                    forwardedTo: updatedForwards,
                    auditTrail: arrayUnion(auditEntry),
                });

                setViewMail({
                    ...viewMail,
                    forwardedTo: updatedForwards,
                    auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
                });
                onCloseOtherForms();
                globalShowAlert('تم تحويل الكتاب كتعميم بنجاح', 'success');
            } catch (error) {
                console.error(error);
                globalShowAlert('حدث خطأ أثناء تحويل البريد كتعميم');
            }
        });
    };

    return (
        <>
            {String(myForward?.directive || '').includes('توقيع ومصادقة مدير القسم') && (
                <button
                    type="button"
                    onClick={handleManagerSign}
                    className="px-6 py-3 bg-sky-600 hover:bg-sky-500 text-white font-black rounded-xl shadow-lg shadow-sky-500/30 transition-all flex items-center gap-2"
                >
                    <PenTool className="w-5 h-5" /> مصادقة وتوقيع
                </button>
            )}
            <button
                type="button"
                onClick={() => setShowRerouteForm(true)}
                className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2"
            >
                <Send className="w-5 h-5" /> إعادة توجيه (لشعبة أخرى)
            </button>
            <button
                type="button"
                onClick={handleForwardAsCircular}
                className="px-5 py-3 bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black rounded-xl shadow-lg shadow-fuchsia-500/30 transition-all flex items-center gap-2"
            >
                <BookOpen className="w-5 h-5" /> تحويل كتعميم
            </button>
        </>
    );
}

export function DirectorRerouteForm({
    viewMail,
    setViewMail,
    departmentName,
    onClose,
    user,
    profile,
    signatureUrl,
}: {
    viewMail: any;
    setViewMail: (m: any) => void;
    departmentName: string;
    onClose: () => void;
    user: any;
    profile: any;
    signatureUrl?: string | null;
}) {
    const [targetDept, setTargetDept] = useState('');
    const [forwardDirective, setForwardDirective] = useState('');
    const [attachSigReroute, setAttachSigReroute] = useState(true);

    const handleRerouteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail || !targetDept) return;

        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: 'تمت إعادة التوجيه لشعبة أخرى',
                        completionDate: new Date().toISOString(),
                    };
                }
                return f;
            });

            updatedForwards.push({
                department: targetDept,
                directive: forwardDirective || 'تم إعادة التوجيه للجهة المعنية.',
                timestamp: new Date().toISOString(),
                status: 'قيد الإنجاز',
                reroutedFrom: departmentName,
                signature: {
                    name: profile?.name || user?.email || 'موظف',
                    title: profile?.position || 'مسؤول شعبة / إعادة توجيه',
                    timestamp: new Date().toISOString(),
                    ...(attachSigReroute && signatureUrl ? { signatureImage: signatureUrl } : {}),
                },
            });

            const auditEntry = buildAuditEntry({
                action: 'rerouted_department',
                profile,
                user,
                department: departmentName,
                note: `إعادة توجيه إلى: ${targetDept}${forwardDirective ? ` — ${forwardDirective}` : ''}`,
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards,
                auditTrail: arrayUnion(auditEntry),
            });

            setViewMail({
                ...viewMail,
                forwardedTo: updatedForwards,
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
            });
            onClose();
            setTargetDept('');
            setForwardDirective('');
            globalShowAlert('تمت إعادة توجيه البريد بنجاح', 'success');
            try {
                await logActivity(
                    profile || user,
                    'تحويل / إحالة كتاب',
                    `تمت إعادة توجيه/تحويل الكتاب رقم (${viewMail.number || '-'}) بعنوان "${viewMail.subject || '-'}" إلى شعبة (${targetDept})`,
                    {
                        mailId: viewMail.id,
                        mailNumber: viewMail.number,
                        targetDepartment: targetDept,
                        actionType: 'reroute_department',
                        department: departmentName,
                    }
                );
            } catch {}
        } catch {
            globalShowAlert('حدث خطأ أثناء إعادة توجيه البريد');
        }
    };

    return (
        <form onSubmit={handleRerouteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
            <h5 className="text-sm font-black text-indigo-600 dark:text-indigo-400 mb-4 flex items-center gap-2"><Send className="w-4 h-4" /> إعادة توجيه لشعبة أخرى</h5>
            <div className="space-y-4">
                <div>
                    <label className="block text-xs font-bold text-indigo-500 dark:text-indigo-300 mb-1">الجهة المراد التحويل إليها *</label>
                    <select required value={targetDept} onChange={e => setTargetDept(e.target.value)} className="w-full h-10 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer">
                        <option value="">اختر الشعبة...</option>
                        {ALL_DEPARTMENTS.map(d => (
                            <option key={d} value={d}>{d}</option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-bold text-indigo-500 dark:text-indigo-300 mb-1">توجيه / هامش التحويل (اختياري)</label>
                    <textarea value={forwardDirective} onChange={e => setForwardDirective(e.target.value)} rows={2} className="w-full rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 resize-none" placeholder="اكتب هامش التحويل للشعبة الأخرى، ليطلع عليه مدير القسم..."></textarea>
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
                    <button type="button" onClick={onClose} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                    <button type="submit" className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                        <Send className="w-4 h-4" /> إرسال للشعبة
                    </button>
                </div>
            </div>
        </form>
    );
}

export function DirectorOutgoingSignatureSection({
    viewMail,
    setViewMail,
    user,
    profile,
    signatureUrl,
}: {
    viewMail: any;
    setViewMail: (m: any) => void;
    user: any;
    profile: any;
    signatureUrl?: string | null;
}) {
    const currentRole = profile?.role || user?.role;
    const canSignDirector = ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole);

    const handleSignOutgoingDirector = async () => {
        if (!viewMail) return;
        try {
            const signerName = profile?.name || user?.displayName || 'علي صباح حسن';
            const signerPosition = profile?.position || 'مدير قسم التنسيق والمتابعة المركزي';
            const timestamp = new Date().toISOString();
            const signatureData = {
                name: signerName,
                role: signerPosition,
                timestamp: timestamp,
                signatureType: 'director_official',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {}),
            };

            const updatedForwards = [
                {
                    department: 'الإدارة والحاسبة',
                    directive: `تمت المصادقة والتوقيع من قبل السيد مدير القسم (${signerName}). يرجى توليد رقم صادر قسم رسمي وتاريخ صادر وتصدير وأرشفة الكتاب فوراً.`,
                    status: 'بانتظار الإصدار والتصدير',
                    timestamp: timestamp,
                },
            ];

            const updatedOfficialDoc = viewMail.officialDocData ? {
                ...viewMail.officialDocData,
                signerName: signerName,
                signerTitle: signerPosition,
                signerRoleType: 'director',
            } : null;

            const auditEntry = buildAuditEntry({
                action: 'director_signed_outgoing',
                profile,
                user,
                department: 'مكتب مدير القسم',
                stage: 'ready_for_outgoing_issuance',
                note: `تمت المصادقة والتوقيع من (${signerName}) والإحالة لوحدة الصادر`,
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                managerSignature: signatureData,
                isApprovedByManager: true,
                status: 'موقع ومصادق من مدير القسم - بانتظار إصدار الإدارة',
                stage: 'ready_for_outgoing_issuance',
                isSigned: true,
                signedAt: timestamp,
                forwardedTo: updatedForwards,
                auditTrail: arrayUnion(auditEntry),
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {}),
            });

            if (viewMail.originMailId) {
                try {
                    await updateDoc(doc(db, 'admin_mail', viewMail.originMailId), {
                        status: 'موقع ومصادق من مدير القسم - بانتظار إصدار الإدارة',
                        stage: 'ready_for_outgoing_issuance',
                        lastActionAt: timestamp,
                        auditTrail: arrayUnion(auditEntry),
                    });
                } catch {}
            }

            soundEffects.playSuccessChime();
            setViewMail({
                ...viewMail,
                managerSignature: signatureData,
                isApprovedByManager: true,
                status: 'موقع ومصادق من مدير القسم - بانتظار إصدار الإدارة',
                stage: 'ready_for_outgoing_issuance',
                forwardedTo: updatedForwards,
                auditTrail: [...safeArray(viewMail.auditTrail), auditEntry],
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {}),
            });
            globalShowAlert(`تم توقيع ومصادقة الكتاب رسمياً بختم (${signerName}) وتحويله لوحدة الصادر بشعبة الإدارة للإصدار الفوري`, 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء توقيع الكتاب');
        }
    };

    return (
        <>
            {!viewMail.managerSignature && canSignDirector && (isAwaitingDirectorStage(viewMail) || (viewMail.isExternal && !viewMail.requiresBranchHeadSignature)) && (
                <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                    <button
                        type="button"
                        onClick={handleSignOutgoingDirector}
                        className="px-6 py-3 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/30 transition-all flex items-center gap-2"
                    >
                        <PenTool className="w-5 h-5" /> مصادقة وتوقيع مدير القسم / الوكيل (إحالة لوحدة الصادر بالإدارة)
                    </button>
                </div>
            )}

            {viewMail.managerSignature && (
                <div className="bg-amber-500/10 p-5 rounded-2xl border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500">
                            <PenTool className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-xs font-black text-amber-600 dark:text-amber-400">مصادقة وتوقيع الإدارة العليا (معتمد رسمياً)</p>
                            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">{viewMail.managerSignature.name}</p>
                            <p className="text-xs font-bold text-slate-500">{viewMail.managerSignature.role || 'مدير قسم التنسيق والمتابعة المركزي'}</p>
                        </div>
                    </div>
                    {viewMail.managerSignature.signatureImage ? (
                        <OfficialSignatureStamp
                            signatureImage={viewMail.managerSignature.signatureImage}
                            signerName={viewMail.managerSignature.name}
                            signerTitle={viewMail.managerSignature.role || 'مدير قسم التنسيق والمتابعة المركزي'}
                            timestamp={viewMail.managerSignature.timestamp}
                            compact
                        />
                    ) : (
                        <div className="inline-block p-3 bg-white dark:bg-slate-800 rounded-xl border border-amber-500/40 shadow-sm text-center">
                            <div className="text-[10px] font-black text-amber-600 dark:text-amber-400">الختم الرقمي المصدق</div>
                            <p className="text-[10px] text-slate-400 mt-1 font-mono" dir="ltr">
                                {new Date(viewMail.managerSignature.timestamp).toLocaleString('ar-IQ')}
                            </p>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}

export default DirectorOutgoingSignatureSection;
