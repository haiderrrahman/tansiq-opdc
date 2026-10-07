"use client";

import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc, where } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock, Plus, Trash2, ArrowRight, CheckSquare, ChevronRight, CheckCircle, Briefcase, X, Lightbulb } from 'lucide-react';
import BasicModal from './BasicModal';

const tabsConfig: any = {
    'work_training': { title: 'دليل وتعليم العمل والمهام', icon: <GraduationCap className="w-6 h-6 text-cyan-400"/>, bg: 'cyan' },
    'instructions_circulars': { title: 'التعليمات والتعاميم المركزية', icon: <BookOpen className="w-6 h-6 text-blue-400"/>, bg: 'blue' },
    'forms': { title: 'ملء المعلومات والاستمارات', icon: <ClipboardList className="w-6 h-6 text-emerald-400"/>, bg: 'emerald' },
    'committees': { title: 'اللجان', icon: <Users className="w-6 h-6 text-amber-400"/>, bg: 'amber' },
    'employee_forwarded_mail': { title: 'البريد المحول للموظف', icon: <Send className="w-6 h-6 text-teal-400"/>, bg: 'teal' },
    'courses': { title: 'الدورات', icon: <GraduationCap className="w-6 h-6 text-indigo-400"/>, bg: 'indigo' },
    'bonuses_title': { title: 'العلاوات وتغير عنوان', icon: <TrendingUp className="w-6 h-6 text-pink-400"/>, bg: 'pink' },
    'missions': { title: 'الايفادات', icon: <Plane className="w-6 h-6 text-cyan-400"/>, bg: 'cyan' },
    'leaves': { title: 'الاجازات', icon: <Calendar className="w-6 h-6 text-rose-400"/>, bg: 'rose' },
    'time_offs': { title: 'الزمنيات', icon: <Clock className="w-6 h-6 text-lime-400"/>, bg: 'lime' },
    'attendance': { title: 'حضور الموظفين', icon: <CheckCircle className="w-6 h-6 text-emerald-400"/>, bg: 'emerald' },
    'overtime': { title: 'الساعات الاضافية', icon: <Clock className="w-6 h-6 text-orange-400"/>, bg: 'orange' },
    'work_duties': { title: 'واجبات العمل', icon: <Briefcase className="w-6 h-6 text-blue-400"/>, bg: 'blue' },
    'absences': { title: 'الغيابات', icon: <X className="w-6 h-6 text-red-400"/>, bg: 'red' },
    'sick_leaves': { title: 'المرضيات', icon: <Plus className="w-6 h-6 text-pink-400"/>, bg: 'pink' },
    'suggestions': { title: 'اقتراحات الموظفين', icon: <Lightbulb className="w-6 h-6 text-yellow-400"/>, bg: 'yellow' }
};

export default function CentralEmployeeRecordManager({ activeTab, onBack }: { activeTab: string, onBack?: () => void }) {
    const { user, profile } = useAuth() as any;
    const [records, setRecords] = useState<any[]>([]);
    const [employees, setEmployees] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);
    
    // Form state
    const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
    const [selectAll, setSelectAll] = useState(false);

    const config = tabsConfig[activeTab];

    useEffect(() => {
        // Fetch Employees
        const unsubEmps = onSnapshot(query(collection(db, 'users_login')), (snap) => {
            setEmployees(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        if (activeTab === 'suggestions') {
            const qCentral = query(
                collection(db, 'central_employee_records'),
                where('type', '==', 'suggestions')
            );
            const qEmp = query(
                collection(db, 'employee_records'),
                where('type', '==', 'suggestions')
            );
            let centralDocs: any[] = [];
            let empDocs: any[] = [];

            const updateCombined = () => {
                const combined = [...empDocs, ...centralDocs];
                combined.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
                setRecords(combined);
            };

            const unsubCentral = onSnapshot(qCentral, (snap) => {
                centralDocs = snap.docs.map(d => ({ id: d.id, ...d.data(), isCentral: true }));
                updateCombined();
            });

            const unsubEmp = onSnapshot(qEmp, (snap) => {
                empDocs = snap.docs.map(d => ({ id: d.id, ...d.data(), isEmployeeSubmission: true }));
                updateCombined();
            });

            return () => { unsubEmps(); unsubCentral(); unsubEmp(); };
        } else {
            // Fetch Central Records for this tab
            const q = query(
                collection(db, 'central_employee_records'),
                where('type', '==', activeTab),
                orderBy('timestamp', 'desc')
            );
            const unsub = onSnapshot(q, (snap) => {
                setRecords(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            });

            return () => { unsubEmps(); unsub(); };
        }
    }, [activeTab]);

    const handleAddRecord = async (e: React.FormEvent) => {
        e.preventDefault();
        const form = e.target as HTMLFormElement;
        const title = (form.elements.namedItem('title') as HTMLInputElement).value;
        const details = (form.elements.namedItem('details') as HTMLTextAreaElement).value;

        if (selectedEmployees.length === 0) {
            globalShowAlert('الرجاء تحديد موظف واحد على الأقل', 'error');
            return;
        }

        try {
            await addDoc(collection(db, 'central_employee_records'), {
                type: activeTab,
                title,
                details,
                targetEmployees: selectedEmployees,
                addedBy: profile?.name || user?.email || 'الإدارة',
                timestamp: serverTimestamp()
            });
            globalShowAlert('تم إضافة السجل وتوزيعه بنجاح!', 'success');
            setShowAddModal(false);
            setSelectedEmployees([]);
            setSelectAll(false);
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء الحفظ', 'error');
        }
    };

    const handleDelete = (id: string, isEmployeeSubmission?: boolean) => {
        globalShowConfirm('هل أنت متأكد من حذف هذا السجل؟', async () => {
            try {
                await deleteDoc(doc(db, isEmployeeSubmission ? 'employee_records' : 'central_employee_records', id));
                globalShowAlert('تم الحذف بنجاح', 'success');
            } catch (error) {
                globalShowAlert('حدث خطأ أثناء الحذف', 'error');
            }
        });
    };

    const toggleSelectAll = () => {
        if (selectAll) {
            setSelectedEmployees([]);
            setSelectAll(false);
        } else {
            setSelectedEmployees(employees.map(e => e.id));
            setSelectAll(true);
        }
    };

    if (!config) return null;

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className={`flex justify-between items-center pb-4 border-b border-slate-200/50 dark:border-slate-700/50`}>
                <div className="flex items-center gap-3">
                    {onBack && (
                        <button onClick={onBack} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ml-2">
                            <ChevronRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                    )}
                    {config.icon}
                    <div>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white">
                            {config.title} {activeTab === 'suggestions' ? '(واردة من الموظفين)' : '(مركزياً)'}
                        </h3>
                        {activeTab === 'suggestions' && (
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                ترد هذه المقترحات والأفكار التطويرية مباشرة من الحسابات والملفات الشخصية للموظفين للاطلاع والتوجيه
                            </p>
                        )}
                    </div>
                </div>
                {activeTab !== 'suggestions' && (
                    <button onClick={() => setShowAddModal(true)} className={`px-5 py-2.5 bg-${config.bg}-600 hover:bg-${config.bg}-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-${config.bg}-500/30`}>
                        <Plus className="w-4 h-4"/> إضافة وتوزيع جديد
                    </button>
                )}
            </div>

            {records.length === 0 ? (
                <div className="py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                    {activeTab === 'suggestions' ? 'لا توجد مقترحات واردة من الموظفين حالياً' : 'لا توجد سجلات حالياً في هذا القسم'}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {records.map(record => (
                        <div key={record.id} className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 relative group">
                            <button onClick={() => handleDelete(record.id, record.isEmployeeSubmission)} className="absolute top-4 left-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                                <Trash2 className="w-4 h-4" />
                            </button>
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="font-black text-slate-800 dark:text-white text-lg pr-8">{record.title}</h4>
                                {record.isEmployeeSubmission && (
                                    <span className="bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 text-[10px] font-black px-2 py-0.5 rounded-md">
                                        وارد من الموظف
                                    </span>
                                )}
                            </div>
                            <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{record.details}</p>
                            <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 dark:border-slate-700 pt-3">
                                {record.targetEmployees && (
                                    <div className="text-xs font-bold text-slate-500">
                                        تم التوزيع على: <span className={`text-${config.bg}-500`}>{record.targetEmployees?.length || 0} موظف</span>
                                    </div>
                                )}
                                {record.isEmployeeSubmission && (
                                    <div className="text-xs font-bold text-slate-500">
                                        صاحب المقترح: <span className="text-yellow-600 dark:text-yellow-400">{record.addedBy || record.employeeName || 'موظف'}</span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                                    <span>بواسطة: {record.addedBy}</span>
                                    <span dir="ltr">{record.timestamp ? new Date(record.timestamp.seconds * 1000).toLocaleString('ar-IQ') : ''}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showAddModal && (
                <BasicModal title={`إضافة ${config.title}`} icon={<Plus className={`w-5 h-5 text-${config.bg}-400`}/>} onClose={() => {setShowAddModal(false); setSelectedEmployees([]);}} onSubmit={handleAddRecord} btnColor={config.bg}>
                    <input name="title" required placeholder="العنوان / الموضوع" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
                    <textarea name="details" required rows={4} placeholder="التفاصيل..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
                    
                    <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/50">
                        <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <span className="text-xs font-bold text-slate-500">تحديد الموظفين المستهدفين ({selectedEmployees.length})</span>
                            <button type="button" onClick={toggleSelectAll} className="text-xs font-black text-indigo-500 hover:text-indigo-600">
                                {selectAll ? 'إلغاء التحديد' : 'تحديد الكل'}
                            </button>
                        </div>
                        <div className="max-h-48 overflow-y-auto custom-scrollbar grid grid-cols-2 gap-2">
                            {employees.map(emp => (
                                <label key={emp.id} className="flex items-center gap-2 cursor-pointer p-2 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-lg">
                                    <input 
                                        type="checkbox" 
                                        className="w-4 h-4 rounded text-indigo-600"
                                        checked={selectedEmployees.includes(emp.id)}
                                        onChange={(e) => {
                                            if (e.target.checked) setSelectedEmployees([...selectedEmployees, emp.id]);
                                            else setSelectedEmployees(selectedEmployees.filter(id => id !== emp.id));
                                        }}
                                    />
                                    <span className="text-sm font-bold truncate text-slate-700 dark:text-slate-300">{emp.name || emp.email}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </BasicModal>
            )}
        </div>
    );
}
