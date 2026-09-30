"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, where, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { updatePassword, updateProfile } from 'firebase/auth';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock, Plus, Trash2, ArrowRight, CheckCircle, Briefcase, X, Lightbulb, Key, UserCircle, UploadCloud, Lock, Check } from 'lucide-react';
import BasicModal from './BasicModal';
import HomeCard from './HomeCard';
import EmployeeForwardedMailTab from './EmployeeForwardedMailTab';

const compressImage = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const maxDim = 400;
                if (width > height) {
                    if (width > maxDim) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    }
                } else {
                    if (height > maxDim) {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', 0.8));
            };
            img.onerror = () => reject(new Error('فشل قراءة الصورة'));
        };
        reader.onerror = () => reject(new Error('فشل رفع الملف'));
    });
};

export default function EmployeeProfileTabs({ employeeId, isAdmin, onBack }: { employeeId: string, isAdmin: boolean, onBack?: () => void }) {
    const { user, profile } = useAuth() as any;
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlTab = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(urlTab || 'home');
    const [records, setRecords] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);

    // Password change states
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordLoading, setPasswordLoading] = useState(false);

    // Profile photo change states
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [photoLoading, setPhotoLoading] = useState(false);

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
        { id: 'suggestions', title: 'اقتراحي', icon: <Lightbulb className="w-8 h-8 text-yellow-400"/>, bg: 'bg-yellow-500/20' },
        { id: 'password_change', title: 'تبديل كلمة المرور', icon: <Key className="w-8 h-8 text-amber-400"/>, bg: 'bg-amber-500/20' },
        { id: 'profile_photo', title: 'تبديل صورة الملف الشخصي', icon: <UserCircle className="w-8 h-8 text-cyan-400"/>, bg: 'bg-cyan-500/20' }
    ];

    useEffect(() => {
        if (activeTab === 'home' || activeTab === 'password_change' || activeTab === 'profile_photo') return;
        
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
            setRecords(prev => {
                const otherRecords = prev.filter((r: any) => r.targetEmployees !== undefined);
                const combined = [...data1, ...otherRecords];
                combined.sort((a: any, b: any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
                return combined;
            });
        });

        const unsub2 = onSnapshot(q2, (snap2) => {
            const data2 = snap2.docs.map(d => ({ id: d.id, ...d.data() }));
            setRecords(prev => {
                const otherRecords = prev.filter((r: any) => r.targetEmployees === undefined);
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
                employeeName: profile?.name || user?.displayName || user?.name || 'موظف',
                userEmail: user?.email || '',
                type: activeTab,
                title,
                details,
                timestamp: serverTimestamp(),
                addedBy: profile?.name || user?.displayName || user?.name || (isAdmin ? 'مدير' : 'الموظف'),
                isSuggestion: activeTab === 'suggestions'
            });
            setShowAddModal(false);
            globalShowAlert(activeTab === 'suggestions' ? 'تم إرسال المقترح بنجاح إلى شعبة الإدارة' : 'تمت الإضافة بنجاح', 'success');
        } catch (error) {
            globalShowAlert('حدث خطأ أثناء الإضافة', 'error');
        }
    };

    const handleDelete = async (id: string, isCentral: boolean) => {
        globalShowConfirm(isCentral ? 'هذا سجل مركزي. لا يمكن حذفه من ملف الموظف مباشرة، يرجى حذفه من لوحة الإدارة المركزية.' : 'هل أنت متأكد من الحذف؟', async () => {
            if (isCentral) return;
            await deleteDoc(doc(db, 'employee_records', id));
            globalShowAlert('تم الحذف', 'success');
        });
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword.length < 6) {
            globalShowAlert('يجب أن لا تقل كلمة المرور عن 6 أحرف أو أرقام', 'warning');
            return;
        }
        if (newPassword !== confirmPassword) {
            globalShowAlert('كلمتا المرور غير متطابقتين', 'error');
            return;
        }

        setPasswordLoading(true);
        try {
            if (user) {
                await updatePassword(user, newPassword);
                setNewPassword('');
                setConfirmPassword('');
                globalShowAlert('تم تحديث كلمة المرور بنجاح!', 'success');
            }
        } catch (error: any) {
            console.error(error);
            globalShowAlert('تغيير كلمة المرور يتطلب تسجيل خروج ودخول حديث لأسباب أمنية.', 'error');
        }
        setPasswordLoading(false);
    };

    const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const compressed = await compressImage(file);
            setPhotoPreview(compressed);
        } catch (error) {
            globalShowAlert('فشل في معالجة الصورة المختارة', 'error');
        }
    };

    const [savedPhoto, setSavedPhoto] = useState<string | null>(null);

    const handlePhotoSave = async () => {
        if (!photoPreview || !user?.uid) return;
        setPhotoLoading(true);
        try {
            // 1. Update Firestore user profile
            await updateDoc(doc(db, 'users_login', user.uid), { photoURL: photoPreview });

            // 2. Cache in localStorage so UI components immediately reflect the change
            if (typeof window !== 'undefined') {
                localStorage.setItem('opdc_cached_photo', photoPreview);
                const profileCacheKey = `opdc_profile_${user.uid}`;
                const cachedRaw = localStorage.getItem(profileCacheKey);
                if (cachedRaw) {
                    try {
                        const parsed = JSON.parse(cachedRaw);
                        parsed.photoURL = photoPreview;
                        localStorage.setItem(profileCacheKey, JSON.stringify(parsed));
                    } catch {}
                }
            }

            // 3. Try Firebase Auth updateProfile only if it's a valid http/https URL
            if (photoPreview.startsWith('http://') || photoPreview.startsWith('https://')) {
                try {
                    await updateProfile(user, { photoURL: photoPreview });
                } catch (authErr) {
                    console.warn('Firebase Auth photoURL update skipped:', authErr);
                }
            }

            setSavedPhoto(photoPreview);
            setPhotoPreview(null);
            globalShowAlert('تم تحديث الصورة الشخصية بنجاح!', 'success');
        } catch (error: any) {
            console.error('Error saving photo:', error);
            globalShowAlert(error?.message ? `حدث خطأ: ${error.message}` : 'حدث خطأ أثناء حفظ الصورة', 'error');
        } finally {
            setPhotoLoading(false);
        }
    };

    const currentDisplayPhoto = photoPreview || savedPhoto || profile?.photoURL || user?.photoURL || null;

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
            ) : activeTab === 'password_change' ? (
                <div className="max-w-xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                            <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                        <div className="h-10 w-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                            <Key className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">تبديل كلمة المرور</h3>
                            <p className="text-xs font-bold text-slate-400">تحديث كلمة المرور لحسابك الشخصي</p>
                        </div>
                    </div>

                    <form onSubmit={handlePasswordChange} className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">كلمة المرور الجديدة</label>
                            <input 
                                type="password" 
                                required 
                                minLength={6}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="••••••••" 
                                className="w-full h-12 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-900/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500" 
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">تأكيد كلمة المرور الجديدة</label>
                            <input 
                                type="password" 
                                required 
                                minLength={6}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="••••••••" 
                                className="w-full h-12 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-900/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500" 
                            />
                        </div>

                        <button 
                            type="submit" 
                            disabled={passwordLoading}
                            className="w-full h-12 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 transition-all disabled:opacity-50 mt-6"
                        >
                            {passwordLoading ? 'جاري التحديث...' : 'تحديث كلمة المرور'}
                        </button>
                    </form>
                </div>
            ) : activeTab === 'profile_photo' ? (
                <div className="max-w-xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                            <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                        <div className="h-10 w-10 rounded-xl bg-cyan-500/20 flex items-center justify-center">
                            <UserCircle className="w-5 h-5 text-cyan-500" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">تبديل صورة الملف الشخصي</h3>
                            <p className="text-xs font-bold text-slate-400">تغيير الصورة الشخصية لحسابك</p>
                        </div>
                    </div>

                    <div className="flex flex-col items-center gap-6">
                        <div className="relative group">
                            <div className="h-32 w-32 rounded-full border-4 border-cyan-500/30 shadow-2xl overflow-hidden flex items-center justify-center bg-slate-100 dark:bg-slate-900">
                                {currentDisplayPhoto ? (
                                    <img src={currentDisplayPhoto} alt="Profile" className="w-full h-full object-cover" />
                                ) : (
                                    <UserCircle className="w-full h-full text-slate-400" />
                                )}
                            </div>
                        </div>

                        <input 
                            type="file" 
                            ref={fileInputRef} 
                            accept="image/*" 
                            className="hidden" 
                            onChange={handlePhotoSelect} 
                        />

                        <button 
                            type="button" 
                            onClick={() => fileInputRef.current?.click()} 
                            className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-sm flex items-center gap-2 transition-colors"
                        >
                            <UploadCloud className="w-4 h-4" /> اختيار صورة من الجهاز
                        </button>

                        {photoPreview && photoPreview !== (profile?.photoURL || user?.photoURL) && (
                            <button 
                                type="button" 
                                onClick={handlePhotoSave}
                                disabled={photoLoading}
                                className="w-full h-12 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/30 transition-all disabled:opacity-50"
                            >
                                {photoLoading ? 'جاري حفظ الصورة...' : 'حفظ الصورة الجديدة'}
                            </button>
                        )}
                    </div>
                </div>
            ) : activeTab === 'employee_forwarded_mail' ? (
                <div className="animate-in fade-in duration-300">
                    <div className="flex items-center gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white">
                            البريد والكتب الرسمية المحالة إلى عهدتك
                        </h3>
                    </div>
                    <EmployeeForwardedMailTab />
                </div>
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
                        {(isAdmin || activeTab === 'suggestions') && (
                            <button onClick={() => setShowAddModal(true)} className={`px-4 py-2 ${activeTab === 'suggestions' ? 'bg-yellow-600 hover:bg-yellow-500 shadow-yellow-500/30' : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/30'} text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg`}>
                                <Plus className="w-4 h-4" /> {activeTab === 'suggestions' ? 'تقديم مقترح جديد' : 'إضافة جديد'}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {records.length === 0 ? (
                            <div className="col-span-full py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                {activeTab === 'suggestions' ? 'لم تقم بتقديم أي مقترح بعد. اضغط على زر "تقديم مقترح جديد" لإرسال مقترحك إلى الإدارة.' : 'لا توجد سجلات حالياً'}
                            </div>
                        ) : (
                            records.map(record => (
                                <div key={record.id} className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 relative group">
                                    {(isAdmin || activeTab === 'suggestions') && (
                                        <button onClick={() => handleDelete(record.id, record.targetEmployees !== undefined)} className="absolute top-4 left-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                    <h4 className="font-black text-slate-800 dark:text-white mb-2 text-lg pr-8 flex items-center gap-2">
                                        {record.title}
                                        {record.targetEmployees !== undefined && (
                                            <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-400 px-2 py-0.5 rounded text-[10px]">مركزي</span>
                                        )}
                                        {record.isSuggestion && (
                                            <span className="bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-400 px-2 py-0.5 rounded text-[10px]">مقترح مُرسل</span>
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
                        <BasicModal 
                            title={activeTab === 'suggestions' ? 'تقديم مقترح جديد للإدارة' : 'إضافة سجل جديد'} 
                            icon={activeTab === 'suggestions' ? <Lightbulb className="w-5 h-5 text-yellow-400"/> : <Plus className="w-5 h-5 text-indigo-400"/>} 
                            onClose={() => setShowAddModal(false)} 
                            onSubmit={handleAddRecord} 
                            btnColor={activeTab === 'suggestions' ? 'yellow' : 'indigo'}
                        >
                            <input name="title" required placeholder={activeTab === 'suggestions' ? 'عنوان المقترح' : 'العنوان / الموضوع'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
                            <textarea name="details" required rows={4} placeholder={activeTab === 'suggestions' ? 'اكتب تفاصيل مقترحك هنا...' : 'التفاصيل...'} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
                        </BasicModal>
                    )}
                </div>
            )}
        </div>
    );
}
