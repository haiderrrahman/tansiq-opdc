'use client';

import { useState, useEffect } from 'react';
import { doc, getDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { MessageSquarePlus, Send, Loader2, CheckCircle2, XCircle, Search } from 'lucide-react';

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

    const handleAddNote = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!note.trim() && actionTakenInput === inquiry.actionTaken) return;
        setSubmitting(true);
        try {
            const docRef = doc(db, 'admin_inquiries', params.id);
            const updates: any = {};
            
            if (actionTakenInput !== inquiry.actionTaken) {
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
            }

            if (Object.keys(updates).length > 0) {
                await updateDoc(docRef, updates);
                setInquiry((prev: any) => ({
                    ...prev,
                    actionTaken: updates.actionTaken || prev.actionTaken,
                    externalNotes: newNote ? [...(prev.externalNotes || []), newNote] : prev.externalNotes
                }));
                setNote('');
                alert('تم حفظ التحديثات بنجاح.');
            }
        } catch (err) {
            console.error(err);
            alert('حدث خطأ أثناء إرسال التحديث.');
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

    return (
        <div className={`min-h-screen ${theme === 'dark' ? 'dark bg-[#0f172a]' : 'bg-slate-50'} flex flex-col`} dir="rtl">
            <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-center sticky top-0 z-50 shadow-sm">
                <h1 className="text-lg md:text-xl font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                    <Search className="w-5 h-5 md:w-6 md:h-6" />
                    تتبع الاستعلامات
                </h1>
            </header>

            <main className="flex-1 p-4 md:p-8 max-w-3xl w-full mx-auto space-y-6">
                <div className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 md:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-200 dark:border-slate-800 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                    
                    <div className="relative z-10 flex flex-col md:flex-row gap-6 items-start md:items-center justify-between">
                        <div>
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white mb-2">{inquiry.visitorName}</h2>
                            <p className="text-slate-500 dark:text-slate-400 font-bold text-sm flex flex-wrap items-center gap-2">
                                <span>الجهة: {inquiry.destination}{inquiry.detailedDestination ? ` - ${inquiry.detailedDestination}` : ''}</span>
                                <span>•</span>
                                <span dir="ltr">{inquiry.date}</span>
                            </p>
                        </div>
                        <div className={`flex items-center gap-2 px-6 py-3 rounded-2xl border font-black text-lg shadow-sm ${isComplete ? 'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20' : 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'}`}>
                            {isComplete ? <CheckCircle2 className="w-6 h-6" /> : <Loader2 className="w-6 h-6" />}
                            {isComplete ? 'تم الإجراء' : 'قيد الإجراء'}
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 md:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-200 dark:border-slate-800 space-y-6">
                    <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2 mb-4">
                        <MessageSquarePlus className="w-5 h-5 text-indigo-500" />
                        الملاحظات الخارجية
                    </h3>

                    {inquiry.externalNotes && inquiry.externalNotes.length > 0 ? (
                        <div className="space-y-4 mb-6 max-h-64 overflow-y-auto custom-scrollbar pr-2">
                            {inquiry.externalNotes.map((n: any, i: number) => (
                                <div key={i} className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
                                    <p className="text-slate-700 dark:text-slate-300 font-bold text-sm leading-relaxed">{n.text}</p>
                                    <p className="text-[10px] text-slate-400 mt-2 font-bold" dir="ltr">{new Date(n.timestamp).toLocaleString('ar-IQ')}</p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center p-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 mb-6">
                            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">لا توجد ملاحظات سابقة.</p>
                        </div>
                    )}

                    <form onSubmit={handleAddNote} className="space-y-6">
                        <div className="bg-slate-50 dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700">
                            <label className="block text-sm font-black text-slate-800 dark:text-white mb-4">هل تم الإجراء للمعاملة؟</label>
                            <div className="flex gap-6">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="radio" name="actionTakenInput" value="نعم" checked={actionTakenInput === 'نعم'} onChange={(e) => setActionTakenInput(e.target.value)} className="w-5 h-5 text-indigo-600 focus:ring-indigo-500 border-gray-300" />
                                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300">نعم، تم الإجراء</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="radio" name="actionTakenInput" value="لا" checked={actionTakenInput === 'لا'} onChange={(e) => setActionTakenInput(e.target.value)} className="w-5 h-5 text-indigo-600 focus:ring-indigo-500 border-gray-300" />
                                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300">لا، قيد الإجراء</span>
                                </label>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-black text-slate-800 dark:text-white mb-2">إضافة ملاحظات (اختياري)</label>
                            <textarea
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="أضف ملاحظتك هنا حول مراجعتك أو الجهة التي تراجعها..."
                                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold text-slate-800 dark:text-white resize-none h-32 focus:outline-none focus:border-indigo-500 transition-colors shadow-inner"
                            ></textarea>
                        </div>
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all disabled:opacity-50"
                            >
                                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                حفظ والتحديث
                            </button>
                        </div>
                    </form>
                </div>
            </main>
        </div>
    );
}
