"use client";

import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, deleteDoc, getDocs, getDoc, where } from 'firebase/firestore';
import { Plus, Trash2, Clock, PenTool, ClipboardList, BookOpen, ChevronLeft, Save, Send, ShieldCheck, ChevronDown, ChevronUp, Users, Download, FileText, Eye, CheckCircle, X } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

const safeArray = (arr: any) => Array.isArray(arr) ? arr : [];
const ALL_DEPARTMENTS = [
    'الإدارة والحاسبة', 'بغداد المركز', 'المنطقة الجنوبية', 'الفرات الأوسط',
    'المنطقة الغربية', 'التقارير الوقودية', 'النقل الأهلي', 'الحوضيات', 'تقييم الأداء'
];

export default function BroadcastsComponent({ departmentName, activeTab, isAdmin }: { departmentName: string, activeTab: string, isAdmin: boolean }) {
    const { user, profile } = useAuth() as any;
    const [broadcasts, setBroadcasts] = useState<any[]>([]);
    const [responses, setResponses] = useState<any[]>([]);
    const [selectedBroadcast, setSelectedBroadcast] = useState<any>(null);
    const [resolvedAttachment, setResolvedAttachment] = useState<string | null>(null);

    useEffect(() => {
        if (!selectedBroadcast) {
            setResolvedAttachment(null);
            return;
        }
        if (selectedBroadcast.attachment) {
            setResolvedAttachment(selectedBroadcast.attachment);
        } else if (selectedBroadcast.mailId) {
            // جلب المرفق مرجعياً من البريد الأصلي لمنع تكرار تخزين الملفات وتضخم قاعدة البيانات
            getDoc(doc(db, 'admin_mail', selectedBroadcast.mailId))
                .then(snap => {
                    if (snap.exists()) {
                        setResolvedAttachment(snap.data()?.attachment || null);
                    }
                })
                .catch(err => console.error("Error resolving mail attachment:", err));
        } else {
            setResolvedAttachment(null);
        }
    }, [selectedBroadcast]);
    
    // Forms
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newDetails, setNewDetails] = useState('');
    
    // Circular forms
    const [showPublishModal, setShowPublishModal] = useState(false);
    const [publishBroadcastId, setPublishBroadcastId] = useState<string | null>(null);
    const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
    const [showReceiptsModal, setShowReceiptsModal] = useState(false);
    
    const [myResponseText, setMyResponseText] = useState('');
    const [expandedDept, setExpandedDept] = useState<string | null>(null);

    const typeMapping: any = {
        'stationery': 'stationery',
        'forms': 'form',
        'instructions_circulars': 'instruction'
    };

    const currentType = typeMapping[activeTab];

    useEffect(() => {
        if (!currentType) return;
        let q;
        if (currentType === 'stationery') {
            if (isAdmin) {
                q = query(collection(db, 'admin_broadcasts'), where('type', '==', currentType));
            } else {
                q = query(collection(db, 'admin_broadcasts'), where('type', '==', currentType), where('department', '==', departmentName));
            }
        } else {
            q = query(collection(db, 'admin_broadcasts'), where('type', '==', currentType));
        }
        const unsub = onSnapshot(q, (snap) => {
            let data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            if (currentType === 'instruction' && !isAdmin) {
                data = data.filter((d: any) => d.status === 'published' && safeArray(d.targetedBranches).includes(departmentName));
            }
            data.sort((a: any, b: any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
            setBroadcasts(data);
        });
        return () => unsub();
    }, [currentType, isAdmin, departmentName]);

    useEffect(() => {
        if (!selectedBroadcast) return;
        const q = query(collection(db, 'admin_broadcast_responses'), where('broadcastId', '==', selectedBroadcast.id));
        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setResponses(data);
            
            // Auto-populate my response if exists
            const myRes = data.find((r: any) => r.department === departmentName);
            if (myRes) {
                setMyResponseText((myRes as any).content || '');
            } else {
                setMyResponseText('');
            }
        });
        return () => unsub();
    }, [selectedBroadcast, departmentName]);

    const handleCreateBroadcast = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        try {
            await addDoc(collection(db, 'admin_broadcasts'), {
                title: newTitle,
                details: newDetails,
                type: currentType,
                timestamp: serverTimestamp(),
                createdBy: user?.displayName || user?.name || 'مدير النظام',
                creatorId: user?.uid,
                department: departmentName
            });
            setShowCreateModal(false);
            setNewTitle('');
            setNewDetails('');
        } catch (error) {
            console.error("Error creating broadcast", error);
        }
    };

    const handleDeleteBroadcast = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        globalShowConfirm('هل أنت متأكد من الحذف؟ سيتم حذف جميع استجابات الأقسام أيضاً.', async () => {
            try {
                await deleteDoc(doc(db, 'admin_broadcasts', id));
                const resQ = query(collection(db, 'admin_broadcast_responses'), where('broadcastId', '==', id));
                const snap = await getDocs(resQ);
                snap.forEach(async (d) => {
                    await deleteDoc(doc(db, 'admin_broadcast_responses', d.id));
                });
                if (selectedBroadcast?.id === id) setSelectedBroadcast(null);
            } catch (error) {
                console.error("Error deleting broadcast:", error);
            }
        });
    };

    const handleSubmitResponse = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!myResponseText.trim() || !selectedBroadcast) return;
        
        try {
            const myRes = responses.find((r: any) => r.department === departmentName);
            if (myRes) {
                // Update
                await updateDoc(doc(db, 'admin_broadcast_responses', myRes.id), {
                    content: myResponseText,
                    updatedAt: serverTimestamp(),
                    updatedBy: user?.displayName || user?.name || 'موظف'
                });
            } else {
                // Create
                await addDoc(collection(db, 'admin_broadcast_responses'), {
                    broadcastId: selectedBroadcast.id,
                    department: departmentName,
                    content: myResponseText,
                    timestamp: serverTimestamp(),
                    submittedBy: user?.displayName || user?.name || 'موظف'
                });
            }
            globalShowAlert('تم حفظ البيانات بنجاح!');
        } catch (error) {
            console.error("Error saving response", error);
            globalShowAlert('حدث خطأ أثناء الحفظ.');
        }
    };

    if (!currentType) return null;

    const icons: any = {
        'stationery': <PenTool className="w-6 h-6 text-purple-400"/>,
        'form': <ClipboardList className="w-6 h-6 text-emerald-400"/>,
        'instruction': <BookOpen className="w-6 h-6 text-blue-400"/>
    };
    
    const getStationeryTitle = () => {
        if (isAdmin || departmentName === 'الإدارة والحاسبة') return 'احتياجات القسم المجمعة (قرطاسية، أثاث، وحاسبات وتجهيزات)';
        if (departmentName.includes('وحدة')) return 'احتياجات الوحدة (قرطاسية، أثاث، وحاسبات وتجهيزات)';
        return 'احتياجات الشعبة (قرطاسية، أثاث، وحاسبات وتجهيزات)';
    };

    const titles: any = {
        'stationery': getStationeryTitle(),
        'form': 'ملء المعلومات والاستمارات',
        'instruction': 'التعليمات والتعاميم المركزية'
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <div className="flex items-center gap-3">
                    {icons[currentType]}
                    <h3 className="text-xl font-black text-slate-800 dark:text-white">{titles[currentType]}</h3>
                </div>
                {(isAdmin || currentType === 'stationery') && (
                    <button onClick={() => setShowCreateModal(true)} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-blue-500/30">
                        <Plus className="w-4 h-4"/> إضافة جديد
                    </button>
                )}
            </div>

            {/* Main Content */}
            {!selectedBroadcast ? (
                // List View
                <div className="space-y-4">
                    {broadcasts.length === 0 ? (
                        <div className="py-10 text-center text-slate-500 font-bold bg-white/40 dark:bg-[#0a0f1c]/40 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">لا توجد سجلات حالياً.</div>
                    ) : broadcasts.map((b, i) => (
                        <div key={b.id} onClick={() => setSelectedBroadcast(b)} className="bg-white/60 dark:bg-[#0a0f1c]/60 p-5 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-lg relative group cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-all flex justify-between items-center">
                            {(isAdmin || b.department === departmentName) && (
                                <button onClick={(e) => handleDeleteBroadcast(e, b.id)} className="absolute top-3 left-3 p-1.5 bg-rose-500/20 text-rose-400 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity z-10"><Trash2 className="w-4 h-4"/></button>
                            )}
                            <div className="flex-1">
                                <h4 className="font-black text-slate-800 dark:text-white mb-2 text-lg flex items-center gap-2">
                                    {b.title}
                                    {isAdmin && currentType === 'stationery' && b.department && <span className="text-[10px] bg-emerald-500/20 text-emerald-500 px-2 py-0.5 rounded-full font-bold">{b.department}</span>}
                                    {b.timestamp && <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full font-bold">{new Date(b.timestamp.seconds * 1000).toLocaleDateString('en-GB')}</span>}
                                    {isAdmin && currentType === 'instruction' && (
                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${b.status === 'published' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-amber-500/20 text-amber-500'}`}>
                                            {b.status === 'published' ? 'تم التعميم' : 'قيد الانتظار'}
                                        </span>
                                    )}
                                </h4>
                                <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-1">{b.details}</p>
                            </div>
                            <div className="flex-shrink-0 flex items-center gap-2 mr-4">
                                {isAdmin && currentType === 'instruction' && b.status === 'pending_admin' && (
                                    <button onClick={(e) => { e.stopPropagation(); setPublishBroadcastId(b.id); setSelectedTargets([]); setShowPublishModal(true); }} className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-lg transition-colors" title="نشر التعميم للشعب">
                                        <Send className="w-4 h-4"/>
                                    </button>
                                )}
                                {isAdmin && currentType === 'instruction' && b.status === 'published' && (
                                    <button onClick={(e) => { e.stopPropagation(); setSelectedBroadcast(b); setShowReceiptsModal(true); }} className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-lg transition-colors" title="إيصالات القراءة">
                                        <Eye className="w-4 h-4"/>
                                    </button>
                                )}
                                <ChevronLeft className="w-5 h-5 text-slate-400" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                // Detail View
                <div className="space-y-6">
                    <button onClick={() => setSelectedBroadcast(null)} className="flex items-center gap-2 text-slate-500 hover:text-blue-500 transition-colors font-bold text-sm">
                        <ChevronLeft className="w-4 h-4 rotate-180" /> العودة للقائمة
                    </button>
                    
                    <div className="bg-white/80 dark:bg-[#0a0f1c]/80 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                        <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-4">{selectedBroadcast.title}</h2>
                        <div className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed text-sm p-4 bg-slate-50 dark:bg-slate-900 rounded-xl mb-4 border border-slate-100 dark:border-slate-800">
                            {selectedBroadcast.details || 'لا توجد تفاصيل.'}
                        </div>
                        {resolvedAttachment && (
                            <div className="mb-6">
                                <h5 className="text-sm font-black text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-blue-500"/> المرفق (مهم للاطلاع)
                                </h5>
                                <a href={resolvedAttachment} target="_blank" rel="noopener noreferrer" 
                                    onClick={async () => {
                                        if (!isAdmin && currentType === 'instruction' && selectedBroadcast.status === 'published') {
                                            if (!selectedBroadcast.readReceipts || !selectedBroadcast.readReceipts[departmentName]) {
                                                await updateDoc(doc(db, 'admin_broadcasts', selectedBroadcast.id), {
                                                    [`readReceipts.${departmentName}`]: new Date().toISOString()
                                                });
                                            }
                                        }
                                    }}
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-sm transition-colors border border-slate-200 dark:border-slate-700">
                                    <Eye className="w-4 h-4"/> عرض المرفق وتسجيل القراءة
                                </a>
                            </div>
                        )}
                        <div className="text-xs text-slate-400 font-bold flex items-center gap-1">
                            <Clock className="w-3 h-3"/> بواسطة {selectedBroadcast.createdBy}
                        </div>
                    </div>

                    {/* Section: My Department's Response */}
                    {currentType !== 'instruction' && currentType !== 'stationery' && !isAdmin && (
                        <div className="bg-white/80 dark:bg-[#0a0f1c]/80 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                            <h3 className="text-lg font-black text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                                <ShieldCheck className="w-5 h-5 text-emerald-500"/> بيانات ورد شعبتك ({departmentName})
                            </h3>
                            <form onSubmit={handleSubmitResponse} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">أدخل البيانات المطلوبة أو الاحتياجات هنا:</label>
                                    <textarea 
                                        value={myResponseText}
                                        onChange={(e) => setMyResponseText(e.target.value)}
                                        required
                                        placeholder={currentType === 'stationery' ? "مثال: أقلام جاف أزرق (50)، أوراق A4 (100 رزمة)، حاسبة مكتبية (1)..." : "قم بملء البيانات المطلوبة هنا..."}
                                        className="w-full h-32 p-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-bold resize-none"
                                    />
                                </div>
                                <div className="flex justify-end">
                                    <button type="submit" className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30">
                                        <Save className="w-4 h-4"/> حفظ وإرسال البيانات
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Section: Admin View Responses */}
                    {isAdmin && currentType !== 'instruction' && currentType !== 'stationery' && (
                        <div className="bg-white/80 dark:bg-[#0a0f1c]/80 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl mt-8">
                            <h3 className="text-lg font-black text-slate-800 dark:text-white mb-6 flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-4">
                                <Users className="w-5 h-5 text-indigo-500"/> استجابات جميع الشعب والوحدات ({responses.length})
                            </h3>
                            
                            <div className="space-y-4">
                                {responses.length === 0 ? (
                                    <div className="text-center text-slate-500 font-bold p-8">لم تقم أي شعبة بالرد حتى الآن.</div>
                                ) : responses.map((r, i) => (
                                    <div key={r.id} className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                                        <button 
                                            onClick={() => setExpandedDept(expandedDept === r.department ? null : r.department)}
                                            className="w-full bg-slate-50 dark:bg-slate-800/80 p-4 flex justify-between items-center hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                                        >
                                            <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                                                <span className="font-black text-slate-800 dark:text-white">{r.department}</span>
                                            </div>
                                            <div className="flex items-center gap-4 text-sm text-slate-500">
                                                <span>بواسطة: {r.submittedBy}</span>
                                                {expandedDept === r.department ? <ChevronUp className="w-4 h-4"/> : <ChevronDown className="w-4 h-4"/>}
                                            </div>
                                        </button>
                                        
                                        {expandedDept === r.department && (
                                            <div className="p-4 bg-white dark:bg-[#0a0f1c] text-slate-700 dark:text-slate-300 whitespace-pre-wrap text-sm leading-relaxed border-t border-slate-200 dark:border-slate-700">
                                                {r.content}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Create Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                    <form onSubmit={handleCreateBroadcast} className="w-full max-w-lg bg-white dark:bg-[#0a0f1c] p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-2xl font-black text-slate-800 dark:text-white">{currentType === 'stationery' ? 'إضافة طلب احتياجات جديد' : `إضافة ${titles[currentType].replace('طلبات واحتياجات', 'طلب')} جديد`}</h3>
                            <button type="button" onClick={() => setShowCreateModal(false)} className="p-2 bg-rose-50 dark:bg-rose-500/10 text-rose-500 rounded-full hover:bg-rose-100 dark:hover:bg-rose-500/20"><Trash2 className="w-5 h-5"/></button>
                        </div>
                        <input 
                            required 
                            placeholder={currentType === 'stationery' ? "العنوان (مثال: طلب احتياجات لشهر أكتوبر)" : "العنوان..."}
                            value={newTitle} onChange={(e) => setNewTitle(e.target.value)} 
                            className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 mb-4" 
                        />
                        <textarea 
                            required 
                            placeholder={currentType === 'stationery' ? "اكتب الاحتياجات هنا (مثال: أقلام جاف أزرق 50، أوراق A4 100 رزمة، حاسبة مكتبية 1)..." : "التفاصيل والتعليمات الإضافية..."} 
                            value={newDetails} onChange={(e) => setNewDetails(e.target.value)} 
                            className="w-full h-32 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 mb-6 resize-none" 
                        />
                        <button type="submit" className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-base flex justify-center items-center gap-2 shadow-xl shadow-blue-500/30 transition-all hover:-translate-y-1">
                            <Send className="w-5 h-5"/> {currentType === 'stationery' ? 'إرسال الطلب' : 'تعميم ونشر'}
                        </button>
                    </form>
                </div>
            )}

            {/* Publish Modal for Circulars */}
            {showPublishModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                    <div className="w-full max-w-lg bg-white dark:bg-[#0a0f1c] p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-2xl font-black text-slate-800 dark:text-white">تعميم ونشر للشعب</h3>
                            <button type="button" onClick={() => setShowPublishModal(false)} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"><X className="w-5 h-5"/></button>
                        </div>
                        <div className="mb-6 space-y-2 max-h-64 overflow-y-auto pr-2">
                            {ALL_DEPARTMENTS.filter(d => d !== 'الإدارة والحاسبة').map(dept => (
                                <label key={dept} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                    <input 
                                        type="checkbox" 
                                        className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                        checked={selectedTargets.includes(dept)}
                                        onChange={(e) => {
                                            if (e.target.checked) setSelectedTargets([...selectedTargets, dept]);
                                            else setSelectedTargets(selectedTargets.filter(t => t !== dept));
                                        }}
                                    />
                                    <span className="font-bold text-slate-700 dark:text-slate-300">{dept}</span>
                                </label>
                            ))}
                        </div>
                        <div className="flex justify-between items-center mb-6">
                            <button onClick={() => setSelectedTargets(ALL_DEPARTMENTS.filter(d => d !== 'الإدارة والحاسبة'))} className="text-xs font-bold text-indigo-600 hover:text-indigo-500">تحديد الكل</button>
                            <button onClick={() => setSelectedTargets([])} className="text-xs font-bold text-slate-500 hover:text-slate-400">إلغاء التحديد</button>
                        </div>
                        <button 
                            onClick={async () => {
                                if (!publishBroadcastId || selectedTargets.length === 0) return;
                                try {
                                    await updateDoc(doc(db, 'admin_broadcasts', publishBroadcastId), {
                                        status: 'published',
                                        targetedBranches: selectedTargets,
                                        readReceipts: {}
                                    });
                                    setShowPublishModal(false);
                                    globalShowAlert('تم تعميم الكتاب بنجاح', 'success');
                                } catch (error) {
                                    globalShowAlert('حدث خطأ أثناء التعميم');
                                }
                            }}
                            disabled={selectedTargets.length === 0}
                            className="w-full h-12 bg-indigo-600 disabled:bg-slate-300 hover:bg-indigo-500 text-white rounded-xl font-black text-base flex justify-center items-center gap-2 shadow-xl shadow-indigo-500/30 transition-all hover:-translate-y-1">
                            <Send className="w-5 h-5"/> تعميم للجهات المحددة ({selectedTargets.length})
                        </button>
                    </div>
                </div>
            )}

            {/* Read Receipts Modal */}
            {showReceiptsModal && selectedBroadcast && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                    <div className="w-full max-w-lg bg-white dark:bg-[#0a0f1c] p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                <Eye className="w-6 h-6 text-emerald-500"/> إيصالات القراءة
                            </h3>
                            <button type="button" onClick={() => { setShowReceiptsModal(false); setSelectedBroadcast(null); }} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"><X className="w-5 h-5"/></button>
                        </div>
                        <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                            {safeArray(selectedBroadcast.targetedBranches).map((dept: string) => {
                                const isRead = selectedBroadcast.readReceipts && selectedBroadcast.readReceipts[dept];
                                return (
                                    <div key={dept} className="flex justify-between items-center p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                                        <span className="font-bold text-slate-700 dark:text-slate-300">{dept}</span>
                                        {isRead ? (
                                            <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-bold bg-emerald-100 dark:bg-emerald-900/30 px-3 py-1.5 rounded-lg">
                                                <CheckCircle className="w-3.5 h-3.5"/>
                                                تمت القراءة ({new Date(selectedBroadcast.readReceipts[dept]).toLocaleString('en-GB')})
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 text-xs font-bold bg-amber-100 dark:bg-amber-900/30 px-3 py-1.5 rounded-lg">
                                                <Clock className="w-3.5 h-3.5"/>
                                                قيد الانتظار
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
