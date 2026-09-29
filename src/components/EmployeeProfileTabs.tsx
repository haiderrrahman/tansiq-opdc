"use client";

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, where, deleteDoc, doc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock, Plus, Trash2, ArrowRight, CheckCircle, Briefcase, X, Lightbulb } from 'lucide-react';
import BasicModal from './BasicModal';
import HomeCard from './HomeCard';

export default function EmployeeProfileTabs({ employeeId, isAdmin, onBack }: { employeeId: string, isAdmin: boolean, onBack?: () => void }) {
    const { user, profile } = useAuth() as any;
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlTab = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(urlTab || 'home');
    const [records, setRecords] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);

    useEffect(() => {
        if (urlTab) {
            setActiveTab(urlTab);
        } else {
            setActiveTab('home');
        }
    }, [urlTab]);

    const handleTabClick = (tabId: string) => {
        setActiveTab(tabId);
        if (typeof window !== 'undefined' && window.location.pathname === '/employee-profile') {
            router.push(`/employee-profile?tab=${tabId}`);
        }
    };

    const handleBackClick = () => {
        setActiveTab('home');
        if (typeof window !== 'undefined' && window.location.pathname === '/employee-profile') {
            router.push('/employee-profile?tab=home');
        }
    };

    const tabs = [
        { id: 'instructions_circulars', title: 'التعليمات والتعاميم المركزية', icon: <BookOpen className="w-8 h-8 text-blue-400"/>, bg: 'bg-blue-500/20' },
        { id: 'forms', title: 'ملء المعلومات والاستمارات', icon: <ClipboardList className="w-8 h-8 text-emerald-400"/>, bg: 'bg-emerald-500/20' },
        { id: 'committees', title: 'اللجان', icon: <Users className="w-8 h-8 text-amber-400"/>, bg: 'bg-amber-500/20' },
        { id: 'employee_forwarded_mail', title: 'البريد المحول للموظف', icon: <Send className="w-8 h-8 text-teal-400"/>, bg: 'bg-teal-500/20' },
        { id: 'courses', title: 'الدورات', icon: <GraduationCap className="w-8 h-8 text-indigo-400"/>, bg: 'bg-indigo-500/20' },
        { id: 'bonuses_title', title: 'العلاوات وتغير عنوان', icon: <TrendingUp className="w-8 h-8 text-pink-400"/>, bg: 'bg-pink-500/20' },
        { id: 'missions', title: 'الايفادات', icon: <Plane className="w-8 h-8 text-cyan-400"/>, bg: 'bg-cyan-500/20' },
        { id: 'leaves', title: 'الاجازات', icon: <Calendar className="w-8 h-8 text-rose-400"/>, bg: 'bg-rose-500/20' },
        { id: 'time_offs', title: 'الزمنيات', icon: <Clock className="w-8 h-8 text-lime-400"/>, bg: 'bg-lime-500/20' },
        { id: 'attendance', title: 'حضور الموظفين', icon: <CheckCircle className="w-8 h-8 text-emerald-400"/>, bg: 'bg-emerald-500/20' },
        { id: 'overtime', title: 'الساعات الاضافية', icon: <Clock className="w-8 h-8 text-orange-400"/>, bg: 'bg-orange-500/20' },
        { id: 'work_duties', title: 'واجبات العمل', icon: <Briefcase className="w-8 h-8 text-blue-400"/>, bg: 'bg-blue-500/20' },
        { id: 'absences', title: 'الغيابات', icon: <X className="w-8 h-8 text-red-400"/>, bg: 'bg-red-500/20' },
        { id: 'sick_leaves', title: 'المرضيات', icon: <Plus className="w-8 h-8 text-pink-400"/>, bg: 'bg-pink-500/20' },
        { id: 'suggestions', title: 'اقتراحات الموظفين (مركزياً)', icon: <Lightbulb className="w-8 h-8 text-yellow-400"/>, bg: 'bg-yellow-500/20' }
    ];

    useEffect(() => {
        if (activeTab === 'home') return;
        
        const q1 = query(
            collection(db, 'employee_records'),
            where('employeeId', '==', employeeId),
            where('type', '==', activeTab)
        );

        const q2 = query(
            collection(db, 'central_employee_records'),
            where('targetEmployees', 'array-contains', employeeId),
            where('type', '==', activeTab)
        );
        
        const unsub1 = onSnapshot(q1, (snap1) => {
            const data1 = snap1.docs.map(d => ({ id: d.id, ...d.data() }));
            
            // We use a nested onSnapshot or just store data1 in state and let a second onSnapshot handle data2
            // Actually, we can just listen to both and update state independently but it's easier to keep them separate in state or combine in a setState callback.
            setRecords(prev => {
                const otherRecords = prev.filter((r: any) => r.targetEmployees !== undefined); // Keep centralized records
                const combined = [...data1, ...otherRecords];
                combined.sort((a: any, b: any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
                return combined;
            });
        });

        const unsub2 = onSnapshot(q2, (snap2) => {
            const data2 = snap2.docs.map(d => ({ id: d.id, ...d.data() }));
            setRecords(prev => {
                const otherRecords = prev.filter((r: any) => r.targetEmployees === undefined); // Keep individual records
                const combined = [...otherRecords, ...data2];
                combined.sort((a: any, b: any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
                return combined;
            });
        });
        
        return () => { unsub1(); unsub2(); };
    }, [activeTab, employeeId]);

    const handleAddRecord = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const title = (form.elements.namedItem('title') as HTMLInputElement).value;
        const details = (form.elements.namedItem('details') as HTMLTextAreaElement).value;
        
        try {
            await addDoc(collection(db, 'employee_records'), {
                employeeId,
                type: activeTab,
                title,
                details,
                timestamp: serverTimestamp(),
                addedBy: profile?.name || user?.email || 'مدير'
            });
            setShowAddModal(false);
            globalShowAlert('تمت الإضافة بنجاح', 'success');
        } catch (error) {
            globalShowAlert('حدث خطأ أثناء الإضافة', 'error');
        }
    };

    const handleDelete = async (id: string, isCentral: boolean) => {
        globalShowConfirm(isCentral ? 'هذا سجل مركزي. لا يمكن حذفه من ملف الموظف مباشرة، يرجى حذفه من لوحة الإدارة المركزية.' : 'هل أنت متأكد من الحذف؟', async () => {
            if (isCentral) return; // Prevent deletion of central records from individual file
            await deleteDoc(doc(db, 'employee_records', id));
            globalShowAlert('تم الحذف', 'success');
        });
    };

    return (
        <div className="space-y-6">
            {activeTab === 'home' ? (
                <>
                    {onBack && (
                        <button onClick={onBack} className="mb-4 flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            <ArrowRight className="w-4 h-4" /> العودة لقائمة الموظفين
                        </button>
                    )}
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 justify-center">
                        {tabs.map(tab => (
                            <div key={tab.id} onClick={() => handleTabClick(tab.id)}>
                                <HomeCard id={tab.id} title={tab.title} icon={tab.icon} bg={tab.bg} borderC={tab.bg.replace('/20', '/50')} />
                            </div>
                        ))}
                    </div>
                </>
            ) : (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="flex items-center justify-between mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-4">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">
                                {tabs.find(t => t.id === activeTab)?.title}
                            </h3>
                        </div>
                        {isAdmin && (
                            <button onClick={() => setShowAddModal(true)} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg shadow-indigo-500/30">
                                <Plus className="w-4 h-4" /> إضافة جديد
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {records.length === 0 ? (
                            <div className="col-span-full py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                لا توجد سجلات حالياً
                            </div>
                        ) : (
                            records.map(record => (
                                <div key={record.id} className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 relative group">
                                    {isAdmin && (
                                        <button onClick={() => handleDelete(record.id, record.targetEmployees !== undefined)} className="absolute top-4 left-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                    <h4 className="font-black text-slate-800 dark:text-white mb-2 text-lg pr-8 flex items-center gap-2">
                                        {record.title}
                                        {record.targetEmployees !== undefined && (
                                            <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-400 px-2 py-0.5 rounded text-[10px]">مركزي</span>
                                        )}
                                    </h4>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{record.details}</p>
                                    <div className="mt-4 flex items-center justify-between text-xs font-bold text-slate-400 border-t border-slate-100 dark:border-slate-700 pt-3">
                                        <span>بواسطة: {record.addedBy}</span>
                                        <span dir="ltr">{record.timestamp ? new Date(record.timestamp.seconds * 1000).toLocaleString('ar-IQ') : ''}</span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {showAddModal && (
                        <BasicModal title="إضافة سجل جديد" icon={<Plus className="w-5 h-5 text-indigo-400"/>} onClose={() => setShowAddModal(false)} onSubmit={handleAddRecord} btnColor="indigo">
                            <input name="title" required placeholder="العنوان / الموضوع" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
                            <textarea name="details" required rows={4} placeholder="التفاصيل..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
                        </BasicModal>
                    )}
                </div>
            )}
        </div>
    );
}
