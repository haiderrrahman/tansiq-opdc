"use client";

import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { Mail, CheckCircle2, Clock, Eye, Download, Send, AlertCircle, FileText, UserCheck, Check, X, Building, ArrowLeft } from 'lucide-react';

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

    // حفظ إجراء الموظف وإنجاز المعاملة
    const handleCompleteAction = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedMail) return;
        setCompleting(true);

        try {
            const currentAssignments = Array.isArray(selectedMail.employeeActions) ? [...selectedMail.employeeActions] : [];
            currentAssignments.push({
                employeeId: currentUid,
                employeeName: currentName,
                actionNote: actionNote,
                replyLetterNumber: replyLetterNumber || null,
                completedAt: new Date().toISOString(),
                status: 'منجز'
            });

            await updateDoc(doc(db, 'admin_mail', selectedMail.id), {
                employeeActions: currentAssignments,
                employeeStatus: 'منجز',
                lastActionAt: new Date().toISOString()
            });

            soundEffects.playSuccessChime();
            globalShowAlert('تم توثيق إجراء الإنجاز بنجاح وإشعار مسؤول الشعبة والإدارة العليا', 'success');
            setShowCompleteModal(false);
            setActionNote('');
            setReplyLetterNumber('');
        } catch (error) {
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
                    <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">
                        تتبع الكتب، قراءة التهميشات، ومعالجة البريد وإرسال الإجابة الرسمية
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {mailList.map((item) => {
                    const myReceipt = Array.isArray(item.readReceipts) && item.readReceipts.find((r: any) => r.userId === currentUid);
                    const isRead = !!myReceipt;
                    const myActions = Array.isArray(item.employeeActions) ? item.employeeActions.filter((a: any) => a.employeeId === currentUid) : [];
                    const isCompleted = myActions.length > 0 || item.employeeStatus === 'منجز';

                    return (
                        <div 
                            key={item.id}
                            className={`p-5 sm:p-6 rounded-3xl border-2 transition-all backdrop-blur-xl relative overflow-hidden ${
                                isCompleted 
                                    ? 'bg-emerald-500/5 border-emerald-500/30' 
                                    : isRead 
                                        ? 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 shadow-lg' 
                                        : 'bg-gradient-to-r from-cyan-500/10 to-blue-500/10 border-cyan-500/50 shadow-xl shadow-cyan-500/10'
                            }`}
                        >
                            {!isRead && (
                                <div className="absolute top-0 right-0 bg-gradient-to-l from-cyan-500 to-blue-600 text-white text-[10px] font-black px-4 py-1 rounded-bl-2xl shadow-md">
                                    كتاب جديد لم يُقرأ بعد
                                </div>
                            )}

                            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                                <div className="space-y-2 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-black px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600 font-mono">
                                            كتاب رقم: {item.number || item.incomingNumber || 'بلا رقم'}
                                        </span>
                                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                            بتاريخ: {item.date || item.incomingDate || '-'}
                                        </span>
                                        <span className="text-xs font-black px-3 py-1 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                            الجهة: {item.party || item.externalParty || 'جهة خارجية'}
                                        </span>
                                    </div>

                                    <h4 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
                                        {item.subject}
                                    </h4>

                                    {/* تهميش مدير القسم / الوكيل */}
                                    {item.directorMargin && (
                                        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs sm:text-sm">
                                            <span className="font-black text-amber-600 dark:text-amber-400 block mb-0.5">
                                                ✍️ تهميش الإدارة العليا ({item.directorMargin.marginedBy || 'مدير القسم'}):
                                            </span>
                                            <p className="font-bold text-slate-800 dark:text-white whitespace-pre-wrap">
                                                {`"${item.directorMargin.marginText || item.directorMargin}"`}
                                            </p>
                                        </div>
                                    )}

                                    {/* حالة القراءة والإنجاز */}
                                    <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-bold">
                                        {isRead ? (
                                            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                                                <CheckCircle2 className="w-4 h-4" />
                                                <span>تم الاطلاع والقراءة ({new Date(myReceipt.readAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })})</span>
                                            </span>
                                        ) : (
                                            <span className="flex items-center gap-1.5 text-cyan-600 dark:text-cyan-400 animate-pulse">
                                                <Clock className="w-4 h-4" />
                                                <span>بانتظار قراءتك للكتاب</span>
                                            </span>
                                        )}

                                        {isCompleted && (
                                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                                                ✅ تم اتخاذ الإجراء والإنجاز
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* أزرار الإجراءات */}
                                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto mt-2 lg:mt-0">
                                    <button
                                        onClick={() => handleOpenMail(item)}
                                        className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-cyan-600/20 transition-all"
                                    >
                                        <Eye className="w-4 h-4" />
                                        <span>عرض الكتاب والمرفق</span>
                                    </button>

                                    {!isCompleted && (
                                        <button
                                            onClick={() => {
                                                setSelectedMail(item);
                                                setShowCompleteModal(true);
                                            }}
                                            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
                                        >
                                            <Check className="w-4 h-4" />
                                            <span>توثيق الإنجاز</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* سجل إجراءات الموظف السابقة إن وجدت */}
                            {myActions.length > 0 && (
                                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700/60 text-xs space-y-1">
                                    <span className="font-bold text-slate-500">سجل إجابتك وإجراءاتك:</span>
                                    {myActions.map((act: any, idx: number) => (
                                        <div key={idx} className="bg-slate-100 dark:bg-slate-700/50 p-2.5 rounded-xl font-bold text-slate-700 dark:text-slate-300">
                                            <p>{act.actionNote}</p>
                                            {act.replyLetterNumber && (
                                                <p className="text-cyan-600 dark:text-cyan-400 mt-1 font-mono">رقم كتاب الإجابة: {act.replyLetterNumber}</p>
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
                                    <div className="border rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-950 flex items-center justify-center min-h-[300px]">
                                        <img 
                                            src={selectedMail.attachment} 
                                            alt="مرفق الكتاب" 
                                            className="max-w-full max-h-[60vh] object-contain"
                                        />
                                    </div>
                                    <a
                                        href={selectedMail.attachment}
                                        download={`كتاب_${selectedMail.number || 'رسمي'}.jpg`}
                                        className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors"
                                    >
                                        <Download className="w-4 h-4" /> تحميل المرفق إلى جهازك
                                    </a>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-slate-400 border border-dashed rounded-2xl">
                                    لا يوجد مرفق صوري مرفوع مع هذا الكتاب.
                                </div>
                            )}
                        </div>

                        <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
                            <button
                                onClick={() => setShowCompleteModal(true)}
                                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center gap-2"
                            >
                                <Check className="w-4 h-4" /> توثيق الإنجاز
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

            {/* نافذة توثيق الإنجاز */}
            {showCompleteModal && selectedMail && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
                    <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl p-6 sm:p-8">
                        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-slate-700">
                            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                                <span>توثيق إنجاز الكتاب والإجابة</span>
                            </h3>
                            <button onClick={() => setShowCompleteModal(false)} className="p-2 text-slate-400 hover:text-slate-600">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCompleteAction} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                                    الإجراء المتخذ / تفاصيل المعالجة <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    required
                                    rows={4}
                                    value={actionNote}
                                    onChange={(e) => setActionNote(e.target.value)}
                                    placeholder="اكتب ما تم اتخاذه بخصوص هذا الكتاب (مثال: تم إعداد الموقف المطلوب وإرساله، تمت مراجعة البيانات...)"
                                    className="w-full p-3.5 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                                    رقم كتاب الإجابة الصادر (اختياري)
                                </label>
                                <input
                                    type="text"
                                    value={replyLetterNumber}
                                    onChange={(e) => setReplyLetterNumber(e.target.value)}
                                    placeholder="مثال: 4521 / ص"
                                    className="w-full h-12 px-4 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>

                            <div className="flex items-center gap-3 pt-4">
                                <button
                                    type="submit"
                                    disabled={completing}
                                    className="flex-1 h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 disabled:opacity-50 transition-all"
                                >
                                    {completing ? 'جاري الحفظ...' : 'حفظ وإنهاء المعاملة'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowCompleteModal(false)}
                                    className="h-12 px-6 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-sm"
                                >
                                    إلغاء
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
