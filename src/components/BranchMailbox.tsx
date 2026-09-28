"use client";

import React, { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { Mail, Eye, X, CheckCircle, Clock, Download, FileText, Send, AlertTriangle, BookOpen } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);

export default function BranchMailbox({ departmentName, theme = 'dark' }: { departmentName: string, theme?: string }) {
    const [mail, setMail] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMail, setViewMail] = useState<any>(null);
    const [showCompleteForm, setShowCompleteForm] = useState(false);
    const [completionNote, setCompletionNote] = useState('');
    const [replyNumber, setReplyNumber] = useState('');
    const [showRerouteForm, setShowRerouteForm] = useState(false);
    const { user, profile } = useAuth() as any;
    
    // States for Forwarding
    const [showForwardForm, setShowForwardForm] = useState(false);
    const [targetDepts, setTargetDepts] = useState<string[]>([]);
    const [forwardDirective, setForwardDirective] = useState('');

    useEffect(() => {
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, (snap) => {
            const allMail = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
            const filteredMail = allMail.filter(m => {
                const forwards = safeArray(m.forwardedTo);
                return forwards.some(f => (typeof f === 'string' ? f : f.department) === departmentName);
            });
            setMail(filteredMail);
            setLoading(false);
        }, (err) => {
            console.error(err);
            setLoading(false);
        });
        return () => unsub();
    }, [departmentName]);

    const handleViewMail = async (m: any) => {
        setViewMail(m);
        const forwards = safeArray(m.forwardedTo);
        const myForwardIndex = forwards.findIndex(f => (typeof f === 'string' ? f : f.department) === departmentName);
        
        if (myForwardIndex !== -1) {
            const myForward = forwards[myForwardIndex];
            if (typeof myForward !== 'string' && !myForward.readAt) {
                try {
                    const updatedForwards = [...forwards];
                    updatedForwards[myForwardIndex] = {
                        ...myForward,
                        readAt: new Date().toISOString(),
                        readBy: profile?.name || user?.email || 'موظف'
                    };
                    
                    await updateDoc(doc(db, 'admin_mail', m.id), {
                        forwardedTo: updatedForwards
                    });
                    
                    setViewMail({ ...m, forwardedTo: updatedForwards });
                } catch (error) {
                    console.error("Failed to mark mail as read", error);
                }
            }
        }
    };

    const handleCompleteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;
        
        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: completionNote,
                        replyNumber: replyNumber,
                        completionDate: new Date().toISOString()
                    };
                }
                return f;
            });

            // If the note is "تم تحويله حسب العائدية" and targetDept is set, add a new forward (Backward Compatibility)
            if (completionNote === 'تم تحويله حسب العائدية' && targetDept) {
                updatedForwards.push({
                    department: targetDept,
                    directive: forwardDirective || 'تم التحويل حسب العائدية للجهة المعنية.',
                    timestamp: new Date().toISOString(),
                    status: 'قيد الإنجاز',
                    reroutedFrom: departmentName,
                    signature: {
                        name: profile?.name || user?.email || 'موظف',
                        title: 'مسؤول شعبة / إعادة توجيه',
                        timestamp: new Date().toISOString()
                    }
                });
            }

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards
            });

            setViewMail({ ...viewMail, forwardedTo: updatedForwards });
            setShowCompleteForm(false);
            setCompletionNote('');
            setReplyNumber('');
            setTargetDept('');
            setForwardDirective('');
        } catch (error) {
            globalShowAlert('حدث خطأ أثناء تحديث حالة البريد');
        }
    };

    const handleRerouteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail || targetDepts.length === 0) return;
        
        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: 'تمت إعادة التوجيه للجهات المختصة',
                        completionDate: new Date().toISOString()
                    };
                }
                return f;
            });

            const newTargets = [...targetDepts];
            if (departmentName === 'مكتب مدير القسم' && !newTargets.includes('الإدارة والحاسبة')) {
                newTargets.push('الإدارة والحاسبة (نسخة للأرشفة)'); // Will route to Admin unit
            }

            for (const dept of newTargets) {
                const actualDept = dept === 'الإدارة والحاسبة (نسخة للأرشفة)' ? 'الإدارة والحاسبة' : dept;
                const actualDirective = dept === 'الإدارة والحاسبة (نسخة للأرشفة)' ? 'يرجى الاطلاع والحفظ في وحدة الأرشفة.' : (forwardDirective || 'تم التوجيه للجهة المعنية.');
                
                updatedForwards.push({
                    department: actualDept,
                    directive: actualDirective,
                    timestamp: new Date().toISOString(),
                    status: 'قيد الإنجاز',
                    reroutedFrom: departmentName,
                    signature: {
                        name: profile?.name || user?.email || 'المدير',
                        title: departmentName === 'مكتب مدير القسم' ? 'مدير القسم / تهميش' : 'مسؤول شعبة / إعادة توجيه',
                        timestamp: new Date().toISOString()
                    }
                });
            }

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards
            });

            setViewMail({ ...viewMail, forwardedTo: updatedForwards });
            setShowRerouteForm(false);
            setTargetDepts([]);
            setForwardDirective('');
            globalShowAlert('تم توجيه البريد بنجاح', 'success');
        } catch (error) {
            globalShowAlert('حدث خطأ أثناء إعادة توجيه البريد');
        }
    };

    const handleForwardAsCircular = async () => {
        if (!viewMail) return;
        
        globalShowConfirm('هل أنت متأكد من تحويل هذا البريد كتعميم مركزي ليعمم على الشعب؟', async () => {
            try {
                // Add to admin_broadcasts
                await addDoc(collection(db, 'admin_broadcasts'), {
                    title: viewMail.subject,
                    details: `تعميم محول من الإدارة:\nرقم الكتاب: ${viewMail.number}\nتاريخ الكتاب: ${viewMail.date}\nالجهة الوارد منها: ${viewMail.party || '-'}`,
                    type: 'instruction',
                    timestamp: serverTimestamp(),
                    createdBy: profile?.name || user?.email || 'مدير القسم',
                    creatorId: profile?.uid || user?.uid,
                    department: 'الإدارة والحاسبة',
                    status: 'pending_admin',
                    attachment: viewMail.attachment || null,
                    mailId: viewMail.id
                });
                
                const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                    const fDept = typeof f === 'string' ? f : f.department;
                    if (fDept === departmentName) {
                        return {
                            ...f,
                            status: 'منجز',
                            completionNote: 'تم تحويله كتعميم مركزي',
                            completionDate: new Date().toISOString()
                        };
                    }
                    return f;
                });

                await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                    forwardedTo: updatedForwards
                });
                
                setViewMail({ ...viewMail, forwardedTo: updatedForwards });
                setShowCompleteForm(false);
                setShowRerouteForm(false);
                globalShowAlert('تم تحويل الكتاب كتعميم بنجاح', 'success');
            } catch (error) {
                console.error(error);
                globalShowAlert('حدث خطأ أثناء تحويل البريد كتعميم');
            }
        });
    };

    if (loading) {
        return <div className="p-10 flex justify-center"><div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>;
    }

    const uncompletedCount = mail.filter(m => {
        const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
        return myForward && myForward.status !== 'منجز';
    }).length;

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3">
                    <Mail className="w-6 h-6 text-indigo-400"/> البريد المحول ({departmentName})
                </h3>
                {uncompletedCount > 0 && (
                    <span className="px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-sm font-black animate-pulse">
                        يوجد {uncompletedCount} بريد قيد الإنجاز
                    </span>
                )}
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400">
                        <tr>
                            <th className="p-4 font-black">رقم الكتاب</th>
                            <th className="p-4 font-black">التاريخ</th>
                            <th className="p-4 font-black">الجهة الوارد منها</th>
                            <th className="p-4 font-black">الموضوع</th>
                            <th className="p-4 font-black">الحالة</th>
                            <th className="p-4 font-black text-center">إدارة</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                        {mail.length === 0 ? (
                            <tr><td colSpan={6} className="p-8 text-center text-slate-500 dark:text-slate-400 font-bold">لا يوجد بريد محول.</td></tr>
                        ) : mail.map(m => {
                            const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
                            const isCompleted = myForward?.status === 'منجز';
                            
                            return (
                                <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                    <td className="p-4 font-mono">{m.number}</td>
                                    <td className="p-4 text-slate-500 dark:text-slate-400">{m.date}</td>
                                    <td className="p-4 max-w-[150px] truncate" title={m.party}>{m.party || '-'}</td>
                                    <td className="p-4 max-w-[200px] truncate" title={m.subject}>{m.subject}</td>
                                    <td className="p-4">
                                        <span className={`px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max ${isCompleted ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border-amber-500/20'}`}>
                                            {isCompleted ? <CheckCircle className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                            {isCompleted ? 'منجز' : 'قيد الإنجاز'}
                                        </span>
                                    </td>
                                    <td className="p-4 text-center">
                                        <button onClick={() => handleViewMail(m)} className="p-2 bg-indigo-500/10 text-indigo-500 rounded-xl hover:bg-indigo-500 hover:text-white transition-colors" title="عرض التفاصيل">
                                            <Eye className="w-4 h-4"/>
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <AnimatePresence>
                {viewMail && (
                    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                        <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-700 flex flex-col max-h-[90vh]">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><FileText className="w-5 h-5 text-indigo-400"/> تفاصيل البريد المحول</h3>
                                <button type="button" onClick={() => { setViewMail(null); setShowCompleteForm(false); setShowRerouteForm(false); }} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                            </div>
                            
                            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">الموضوع</p>
                                        <p className="font-black text-slate-800 dark:text-white">{viewMail.subject}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">الجهة الواردة / الصادرة</p>
                                        <p className="font-black text-slate-800 dark:text-white">{viewMail.party || '-'}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">رقم وتاريخ الكتاب</p>
                                        <p className="font-black text-slate-800 dark:text-white font-mono">{viewMail.number} | {viewMail.date}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">نوع البريد</p>
                                        <span className={`px-3 py-1 rounded-lg text-xs font-black border ${viewMail.type === 'صادر' ? 'bg-sky-500/10 text-sky-500 border-sky-500/20' : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'}`}>{viewMail.type}</span>
                                    </div>
                                </div>

                                {(() => {
                                    const myForward = safeArray(viewMail.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
                                    if (!myForward || typeof myForward === 'string') return null;
                                    
                                    const isCompleted = myForward.status === 'منجز';
                                    
                                    return (
                                        <div className="bg-indigo-50 dark:bg-indigo-900/10 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/30">
                                            <div className="flex justify-between items-start mb-4">
                                                <h4 className="font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2"><Mail className="w-5 h-5"/> التوجيه والهامش</h4>
                                                <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1 ${isCompleted ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
                                                    {isCompleted ? <CheckCircle className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                                    {isCompleted ? 'تم الإنجاز' : 'قيد الإنجاز'}
                                                </span>
                                            </div>
                                            
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-300 bg-white/50 dark:bg-[#0a0f1c]/50 p-4 rounded-xl border border-indigo-100 dark:border-indigo-800/20 mb-4 leading-relaxed">
                                                {myForward.directive}
                                            </p>
                                            
                                            {myForward.signature && (
                                                <div className="flex justify-end">
                                                    <div className="inline-block p-4 bg-white dark:bg-slate-800 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 shadow-md transform rotate-[-2deg]">
                                                        <div className="border-b-2 border-dashed border-indigo-100 dark:border-indigo-700 pb-2 mb-2">
                                                            <p className="text-xs font-black text-indigo-600 dark:text-indigo-400 text-center">ختم المصادقة الإلكترونية</p>
                                                        </div>
                                                        <p className="text-sm font-black text-slate-800 dark:text-white text-center">{myForward.signature.name}</p>
                                                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 text-center mt-1">{myForward.signature.title}</p>
                                                        <p className="text-[10px] text-slate-400 text-center mt-2 font-mono" dir="ltr">{new Date(myForward.signature.timestamp).toLocaleString('en-GB')}</p>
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

                                            {!isCompleted && !showCompleteForm && !showRerouteForm && (
                                                <div className="mt-6 flex flex-wrap justify-end gap-3">
                                                    <button onClick={() => setShowRerouteForm(true)} className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                                                        <Send className="w-5 h-5"/> إعادة توجيه (لشعبة أخرى)
                                                    </button>
                                                    <button onClick={handleForwardAsCircular} className="px-5 py-3 bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black rounded-xl shadow-lg shadow-fuchsia-500/30 transition-all flex items-center gap-2">
                                                        <BookOpen className="w-5 h-5"/> تحويل كتعميم
                                                    </button>
                                                    <button onClick={() => setShowCompleteForm(true)} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                        <CheckCircle className="w-5 h-5"/> إنجاز الموقف
                                                    </button>
                                                </div>
                                            )}

                                            {showCompleteForm && (
                                                <form onSubmit={handleCompleteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-4">إدخال تفاصيل الإنجاز</h5>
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
                                                                <option value="تم إعداد مسودة للمدير">تم إعداد مسودة للمدير</option>
                                                                <option value="تم الحفظ لا يوجد إجراء">تم الحفظ لا يوجد إجراء</option>
                                                                <option value="يتم التحقيق في الموضوع">يتم التحقيق في الموضوع</option>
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
                                                        
                                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowCompleteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                                <CheckCircle className="w-4 h-4"/> تأكيد الإنجاز
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}

                                            {showRerouteForm && (
                                                <form onSubmit={handleRerouteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-indigo-600 dark:text-indigo-400 mb-4 flex items-center gap-2"><Send className="w-4 h-4"/> إعادة توجيه لشعبة أخرى</h5>
                                                    <div className="space-y-4">
                                                        <div>
                                                            <label className="block text-xs font-bold text-indigo-500 dark:text-indigo-300 mb-2">الجهات المراد التحويل إليها *</label>
                                                            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto custom-scrollbar p-2 border border-indigo-200 dark:border-indigo-700 rounded-xl bg-slate-50/50 dark:bg-slate-900/50">
                                                                {[
                                                                    'الإدارة والحاسبة',
                                                                    'الفرع الجنوبي',
                                                                    'فرع الفرات الأوسط',
                                                                    'الفرع المركزي',
                                                                    'الفرع الغربي',
                                                                    'متابعة الحوضيات',
                                                                    'متابعة النقل الأهلي',
                                                                    'وحدة تقييم الأداء'
                                                                ].map(dept => (
                                                                    <label key={dept} className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
                                                                        <input 
                                                                            type="checkbox" 
                                                                            checked={targetDepts.includes(dept)}
                                                                            onChange={(e) => {
                                                                                if (e.target.checked) setTargetDepts([...targetDepts, dept]);
                                                                                else setTargetDepts(targetDepts.filter(d => d !== dept));
                                                                            }}
                                                                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                                                                        />
                                                                        {dept}
                                                                    </label>
                                                                ))}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-bold text-indigo-500 dark:text-indigo-300 mb-1">توجيه / هامش التحويل (اختياري)</label>
                                                            <textarea value={forwardDirective} onChange={e => setForwardDirective(e.target.value)} rows={2} className="w-full rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 resize-none" placeholder="اكتب هامش التحويل للشعبة الأخرى، ليطلع عليه مدير القسم..."></textarea>
                                                        </div>
                                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowRerouteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                                                                <Send className="w-4 h-4"/> إرسال للشعبة
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}
                                        </div>
                                    );
                                })()}

                                {viewMail.attachment && (
                                    <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-800">
                                        <div className="p-3 bg-slate-100 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
                                            <span className="font-bold text-sm text-slate-600 dark:text-slate-300">مرفقات الكتاب</span>
                                            <a href={viewMail.attachment} download={`attachment_${viewMail.number}`} className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 font-black text-xs flex items-center gap-1">
                                                <Download className="w-4 h-4"/> تحميل المرفق
                                            </a>
                                        </div>
                                        <div className="p-4 flex justify-center">
                                            {viewMail.attachment.startsWith('data:application/pdf') ? (
                                                <iframe src={viewMail.attachment} className="w-full h-96 rounded-xl border border-slate-300 dark:border-slate-600 shadow-inner"></iframe>
                                            ) : (
                                                <img src={viewMail.attachment} alt="المرفق" className="max-w-full rounded-xl shadow-lg border border-slate-300 dark:border-slate-600 max-h-96 object-contain" />
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
