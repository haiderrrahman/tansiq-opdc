'use client';

import { useState, useEffect } from 'react';
import { doc, getDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { MessageSquarePlus, Send, Loader2, CheckCircle, CheckCircle2, XCircle, Search } from 'lucide-react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

export default function TrackInquiryPage({ params }: { params: { id: string } }) {
    const [inquiry, setInquiry] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const [actionTakenInput, setActionTakenInput] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [theme, setTheme] = useState('light');

    useEffect(() => {
        const storedTheme = localStorage.getItem('theme') || 'light';
        setTheme(storedTheme);
        if (storedTheme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }

        const fetchInquiry = async () => {
            try {
                const docRef = doc(db, 'admin_inquiries', params.id);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    setInquiry({ id: docSnap.id, ...data });
                    setActionTakenInput(data.actionTaken || 'لا');
                } else {
                    setError('عذراً، لم يتم العثور على المعاملة.');
                }
            } catch (err) {
                console.error(err);
                setError('حدث خطأ أثناء جلب البيانات.');
            }
            setLoading(false);
        };
        fetchInquiry();
    }, [params.id]);

    const handleMarkComplete = async () => {
        setActionTakenInput('نعم');
        setSubmitting(true);
        try {
            const docRef = doc(db, 'admin_inquiries', params.id);
            await updateDoc(docRef, {
                actionTaken: 'نعم',
                actionTakenBy: 'المراجع (عبر QR)',
                actionTakenDate: new Date().toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' }),
                actionTakenTimestamp: Date.now()
            });
            setInquiry((prev: any) => ({
                ...prev,
                actionTaken: 'نعم',
                actionTakenBy: 'المراجع (عبر QR)'
            }));
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء التحديث.');
        }
        setSubmitting(false);
    };

    const handleAddNote = async (e: React.FormEvent) => {
        e.preventDefault();
        const isComplete = inquiry.actionTaken === 'نعم';
        if (!note.trim() && actionTakenInput === inquiry.actionTaken) return;
        setSubmitting(true);
        try {
            const docRef = doc(db, 'admin_inquiries', params.id);
            const updates: any = {};
            
            if (!isComplete && actionTakenInput !== inquiry.actionTaken) {
                updates.actionTaken = actionTakenInput;
                if (actionTakenInput === 'نعم') {
                    updates.actionTakenBy = 'المراجع (عبر QR)';
                } else {
                    updates.actionTakenBy = '';
                }
            }
            
            let newNote: any = null;
            if (note.trim()) {
                newNote = {
                    text: note.trim(),
                    timestamp: new Date().toISOString(),
                    addedBy: 'المراجع (عبر QR)'
                };
                updates.externalNotes = arrayUnion(newNote);
                updates.hasUnreadNotes = true;
            }

            if (Object.keys(updates).length > 0) {
                await updateDoc(docRef, updates);
                setInquiry((prev: any) => ({
                    ...prev,
                    actionTaken: updates.actionTaken || prev.actionTaken,
                    externalNotes: newNote ? [...(prev.externalNotes || []), newNote] : prev.externalNotes
                }));
                setNote('');
            }
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء إرسال التحديث.');
        }
        setSubmitting(false);
    };

    if (loading) {
        return <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0f172a]"><Loader2 className="w-10 h-10 animate-spin text-indigo-500" /></div>;
    }

    if (error || !inquiry) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-[#0f172a]" dir="rtl">
                <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-xl max-w-md w-full text-center border border-rose-200 dark:border-rose-900/50">
                    <XCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
                    <h2 className="text-xl font-black text-slate-800 dark:text-white mb-2">خطأ</h2>
                    <p className="text-slate-600 dark:text-slate-400 font-bold">{error}</p>
                </div>
            </div>
        );
    }

    const isComplete = inquiry.actionTaken === 'نعم';
    const isAutoClosed = isComplete && inquiry.actionTakenTimestamp && (Date.now() - inquiry.actionTakenTimestamp > 24 * 60 * 60 * 1000);
    const isEffectivelyClosed = inquiry.chatClosed || isAutoClosed;

    return (
        <div className={`min-h-screen ${theme === 'dark' ? 'dark bg-[#0f172a]' : 'bg-slate-50'} flex flex-col font-sans`} dir="rtl">
            <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-center sticky top-0 z-50 shadow-sm">
                <h1 className="text-xl md:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-l from-indigo-600 to-purple-600 dark:from-indigo-400 dark:to-purple-400 flex items-center gap-3">
                    <Search className="w-6 h-6 text-indigo-500" />
                    بوابة المراجع الإلكترونية
                </h1>
            </header>

            <main className="flex-1 p-4 md:p-8 max-w-4xl w-full mx-auto grid grid-cols-2 lg:grid-cols-3 gap-6">
                
                {/* Right Column: Info & QR */}
                <div className="space-y-6 lg:col-span-1">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-200 dark:border-slate-800 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 transition-transform group-hover:scale-150"></div>
                        <div className="relative z-10">
                            <h3 className="text-sm font-black text-indigo-500 mb-1">تفاصيل المراجعة</h3>
                            <h2 className="text-xl font-black text-slate-800 dark:text-white mb-4 leading-tight">{inquiry.visitorName}</h2>
                            <div className="space-y-3">
                                {inquiry.bookNumberDate && (
                                    <div className="bg-indigo-500/10 dark:bg-indigo-500/20 p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/50">
                                        <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">رقم وتاريخ الكتاب</p>
                                        <p className="text-sm font-black text-indigo-700 dark:text-indigo-300 font-mono" dir="auto">{inquiry.bookNumberDate}</p>
                                    </div>
                                )}
                                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <p className="text-[10px] font-bold text-slate-400">الجهة المقصودة</p>
                                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{inquiry.destination}{inquiry.detailedDestination ? ` - ${inquiry.detailedDestination}` : ''}</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <p className="text-[10px] font-bold text-slate-400">الهدف من المراجعة</p>
                                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{inquiry.purpose || '-'}</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <p className="text-[10px] font-bold text-slate-400">تاريخ الدخول</p>
                                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300" dir="ltr">{inquiry.date}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Left Column: Chat & Status */}
                <div className="lg:col-span-2 flex flex-col h-[80vh] bg-white dark:bg-slate-900 rounded-3xl shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-200 dark:border-slate-800 overflow-hidden relative">
                    
                    {/* Status Banner */}
                    <div className={`p-4 flex flex-col md:flex-row items-center justify-between gap-4 font-black shadow-sm z-10 ${isComplete ? 'bg-emerald-500 text-white' : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'}`}>
                        <div className="flex items-center gap-2 text-lg">
                            {isComplete ? <CheckCircle2 className="w-6 h-6" /> : null}
                            <span>{isComplete ? 'المعاملة مكتملة - تم الإجراء' : 'المعاملة قيد الإجراء'}</span>
                        </div>
                        
                        {!isComplete && (
                            <div className="flex flex-col sm:flex-row items-center gap-3 bg-white/20 px-5 py-2.5 rounded-2xl w-full md:w-auto">
                                <span className="text-sm sm:text-base font-bold text-white whitespace-nowrap">هل اكتملت المراجعة؟</span>
                                <button 
                                    type="button"
                                    onClick={handleMarkComplete}
                                    disabled={submitting}
                                    className="flex items-center justify-center gap-2 bg-white text-emerald-600 px-6 py-2 rounded-xl shadow-sm hover:bg-emerald-50 transition-colors w-full sm:w-auto"
                                >
                                    {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                                    <span className="text-sm font-black whitespace-nowrap">نعم، تم إنجازها</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Chat Area */}
                    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-900/50 space-y-4 custom-scrollbar">
                        <div className="text-center">
                            <span className="text-[10px] font-bold text-slate-400 bg-slate-200 dark:bg-slate-800 px-3 py-1 rounded-full">بداية المحادثة</span>
                        </div>
                        
                        {inquiry.externalNotes && inquiry.externalNotes.length > 0 ? (
                            inquiry.externalNotes.map((n: any, i: number) => {
                                const isVisitor = n.addedBy === 'المراجع (عبر QR)';
                                return (
                                    <div key={i} className={`flex flex-col w-full ${isVisitor ? 'items-start' : 'items-end'}`}>
                                        <div className={`max-w-[85%] p-4 rounded-2xl shadow-sm ${isVisitor ? 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-tr-sm' : 'bg-indigo-600 text-white rounded-tl-sm'}`}>
                                            <p className={`text-sm font-bold leading-relaxed ${isVisitor ? 'text-slate-700 dark:text-slate-200' : 'text-white'}`}>{n.text}</p>
                                        </div>
                                        <div className="flex items-center gap-2 mt-1 px-1">
                                            <span className="text-[10px] font-black text-slate-400">{isVisitor ? 'أنت' : 'موظف الاستعلامات'}</span>
                                            <span className="text-[10px] font-bold text-slate-300 dark:text-slate-600" dir="ltr">{new Date(n.timestamp).toLocaleString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}</span>
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-4 opacity-50">
                                <MessageSquarePlus className="w-12 h-12" />
                                <p className="font-bold text-sm">يمكنك كتابة استفسارك أو ملاحظتك هنا...</p>
                            </div>
                        )}
                    </div>

                    {/* Input Area */}
                    {!isEffectivelyClosed ? (
                        <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-10">
                            <form onSubmit={handleAddNote} className="space-y-4">
                                

                                <div className="flex gap-2">
                                    <input
                                        value={note}
                                        onChange={(e) => setNote(e.target.value)}
                                        placeholder="اكتب رسالتك أو ملاحظتك هنا..."
                                        className="flex-1 h-14 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-6 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors shadow-inner"
                                    />
                                    <button
                                        type="submit"
                                        disabled={submitting || (!note.trim() && actionTakenInput === inquiry.actionTaken)}
                                        className="w-14 h-14 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl flex justify-center items-center shadow-lg shadow-indigo-500/30 transition-all disabled:opacity-50 disabled:hover:bg-indigo-600"
                                    >
                                        {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 rtl:-scale-x-100" />}
                                    </button>
                                </div>
                            </form>
                        </div>
                    ) : (
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 text-center z-10">
                            <p className="text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
                                <CheckCircle className="w-5 h-5 text-emerald-500" />
                                {isAutoClosed ? 'تم الاجراء ولا يحتاج للمتابعة والمحادثة' : 'تم إغلاق المحادثة بواسطة الموظف.'}
                            </p>
                        </div>
                    )}

                </div>
            </main>
        </div>
    );
}
