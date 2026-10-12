"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, where, deleteDoc, doc, updateDoc, setDoc, limit } from 'firebase/firestore';
import { updatePassword, updateProfile } from 'firebase/auth';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock, Plus, Trash2, ArrowRight, CheckCircle, Briefcase, X, Lightbulb, Key, UserCircle, UploadCloud, Lock, Check, Award, CheckCircle2, ShieldCheck, Building2, HelpCircle, Paperclip, FileText, Eye, Download, AlertCircle, Activity, Filter, FileSpreadsheet, PenTool, LogIn, LogOut, Camera } from 'lucide-react';
import BasicModal from './BasicModal';
import HomeCard from './HomeCard';
import EmployeeForwardedMailTab from './EmployeeForwardedMailTab';
import { compressAvatarFile, compressDocumentScan } from '@/lib/imageCompression';
import { normalizeDepartmentName } from '@/lib/departments';
import { openSystemHelp } from '@/lib/systemGuides';
import { logActivity } from '@/lib/activityLog';

const compressImage = async (file: File): Promise<string> => {
    return compressAvatarFile(file);
};

export default function EmployeeProfileTabs({ employeeId, isAdmin, onBack }: { employeeId: string, isAdmin: boolean, onBack?: () => void }) {
    const { user, profile } = useAuth() as any;
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlTab = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(urlTab || 'home');
    const [records, setRecords] = useState<any[]>([]);
    const [staffCommittees, setStaffCommittees] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);

    // Suggestion attachment states
    const [suggestionAttachment, setSuggestionAttachment] = useState<string | null>(null);
    const [suggestionAttachmentName, setSuggestionAttachmentName] = useState<string>('');
    const [suggestionAttachmentType, setSuggestionAttachmentType] = useState<'image' | 'pdf'>('image');
    const [suggestionFileUploading, setSuggestionFileUploading] = useState(false);
    const [viewingAttachment, setViewingAttachment] = useState<{ url: string; title: string; name?: string; type?: string } | null>(null);
    const suggestionFileInputRef = useRef<HTMLInputElement>(null);

    // Password change states
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordLoading, setPasswordLoading] = useState(false);

    // Profile photo change states
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [photoLoading, setPhotoLoading] = useState(false);

    const [employeeUserData, setEmployeeUserData] = useState<any>(null);

    useEffect(() => {
        if (!employeeId) return;
        const unsub = onSnapshot(doc(db, 'users_login', employeeId), (snap) => {
            if (snap.exists()) {
                setEmployeeUserData(snap.data());
            }
        });
        return () => unsub();
    }, [employeeId]);

    // حالات استمارات المعلومات وإرفاق صور الهوية الواردة من الإدارة
    const [formSubmissions, setFormSubmissions] = useState<Record<string, any>>({});
    const [fillingFormRecord, setFillingFormRecord] = useState<any | null>(null);
    const [submittingForm, setSubmittingForm] = useState(false);
    const [uploadingField, setUploadingField] = useState<string | null>(null);

    const [formInputs, setFormInputs] = useState({
        fullName: '',
        nationalId: '',
        civilIdIssuePlace: '',
        phone: '',
        emergencyContact: '',
        residenceAddress: '',
        residenceCardNumber: '',
        bloodType: 'غير محدد',
        notes: '',
        idFrontPhoto: '',
        idBackPhoto: '',
        residenceCardPhoto: ''
    });

    useEffect(() => {
        if (activeTab !== 'forms' || !employeeId) return;
        const qSubs = query(
            collection(db, 'employee_form_submissions'),
            where('employeeId', '==', employeeId)
        );
        const unsub = onSnapshot(qSubs, (snap) => {
            const subs: Record<string, any> = {};
            snap.docs.forEach(d => {
                const data = d.data();
                subs[data.recordId || d.id] = { id: d.id, ...data };
            });
            setFormSubmissions(subs);
        }, (err) => console.warn('Form submissions snapshot warning:', err));
        return () => unsub();
    }, [activeTab, employeeId]);

    const handleOpenFillForm = (record: any) => {
        const existing = formSubmissions[record.id] || {};
        const empName = profile?.name || user?.displayName || employeeUserData?.name || '';
        setFormInputs({
            fullName: existing.fullName || empName,
            nationalId: existing.nationalId || '',
            civilIdIssuePlace: existing.civilIdIssuePlace || '',
            phone: existing.phone || profile?.phone || '',
            emergencyContact: existing.emergencyContact || '',
            residenceAddress: existing.residenceAddress || '',
            residenceCardNumber: existing.residenceCardNumber || '',
            bloodType: existing.bloodType || 'غير محدد',
            notes: existing.notes || '',
            idFrontPhoto: existing.idFrontPhoto || '',
            idBackPhoto: existing.idBackPhoto || '',
            residenceCardPhoto: existing.residenceCardPhoto || ''
        });
        setFillingFormRecord(record);
    };

    const handleFileUploadForForm = async (field: 'idFrontPhoto' | 'idBackPhoto' | 'residenceCardPhoto', file: File) => {
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            globalShowAlert('حجم الملف كبير جداً، يرجى اختيار ملف أقل من 10 ميغابايت', 'warning');
            return;
        }
        setUploadingField(field);
        try {
            const compressed = await compressDocumentScan(file);
            setFormInputs(prev => ({ ...prev, [field]: compressed }));
        } catch (err: any) {
            console.error(err);
            globalShowAlert('فشل ضغط ومعالجة الصورة: ' + (err?.message || ''));
        } finally {
            setUploadingField(null);
        }
    };

    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!fillingFormRecord) return;
        if (!formInputs.fullName.trim() || !formInputs.nationalId.trim() || !formInputs.phone.trim()) {
            globalShowAlert('يرجى ملء الحقول الإلزامية: الاسم، رقم الهوية/البطاقة، ورقم الهاتف', 'warning');
            return;
        }
        if (!formInputs.idFrontPhoto) {
            globalShowAlert('يرجى إرفاق صورة وجه الهوية / البطاقة الوطنية (إلزامي)', 'warning');
            return;
        }

        setSubmittingForm(true);
        try {
            const subDocId = `${fillingFormRecord.id}_${employeeId}`;
            await setDoc(doc(db, 'employee_form_submissions', subDocId), {
                recordId: fillingFormRecord.id,
                recordTitle: fillingFormRecord.title,
                employeeId,
                employeeName: profile?.name || user?.displayName || employeeUserData?.name || 'الموظف',
                employeeDepartment: profile?.department || user?.department || employeeUserData?.department || '',
                fullName: formInputs.fullName.trim(),
                nationalId: formInputs.nationalId.trim(),
                civilIdIssuePlace: formInputs.civilIdIssuePlace.trim(),
                phone: formInputs.phone.trim(),
                emergencyContact: formInputs.emergencyContact.trim(),
                residenceAddress: formInputs.residenceAddress.trim(),
                residenceCardNumber: formInputs.residenceCardNumber.trim(),
                bloodType: formInputs.bloodType,
                notes: formInputs.notes.trim(),
                idFrontPhoto: formInputs.idFrontPhoto,
                idBackPhoto: formInputs.idBackPhoto,
                residenceCardPhoto: formInputs.residenceCardPhoto,
                status: 'submitted',
                submittedAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            }, { merge: true });

            await logActivity(
                profile || user,
                'تعبئة وإرسال استمارة',
                `تعبئة استمارة: ${fillingFormRecord.title} مع إرفاق صور المستمسكات`,
                {
                    uid: employeeId,
                    userId: employeeId,
                    employeeId,
                    recordId: fillingFormRecord.id,
                    category: 'المستمسكات والاستمارات'
                }
            );

            globalShowAlert('تم إرسال استمارة المعلومات وصور المستمسكات بنجاح إلى الإدارة!', 'success');
            setFillingFormRecord(null);
        } catch (err: any) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء حفظ الاستمارة: ' + (err?.message || ''));
        } finally {
            setSubmittingForm(false);
        }
    };

    const [employeeLogs, setEmployeeLogs] = useState<any[]>([]);
    const [logsLoading, setLogsLoading] = useState(false);
    const [logCategoryFilter, setLogCategoryFilter] = useState('all');

    const filteredEmployeeLogs = useMemo(() => {
        if (logCategoryFilter === 'all') return employeeLogs;
        return employeeLogs.filter(log => {
            const act = (log.action || log.activity || '').toLowerCase();
            if (logCategoryFilter === 'login') return act.includes('دخول') && !act.includes('خروج');
            if (logCategoryFilter === 'logout') return act.includes('خروج');
            if (logCategoryFilter === 'password') return act.includes('مرور') || act.includes('password');
            if (logCategoryFilter === 'mail_read') return act.includes('قراءة') || act.includes('معاينة') || act.includes('اطلاع');
            if (logCategoryFilter === 'mail_forward') return act.includes('تحويل') || act.includes('إحالة') || act.includes('احالة') || act.includes('توجيه');
            if (logCategoryFilter === 'signatures') return act.includes('توقيع') || act.includes('مصادقة') || act.includes('هامش') || act.includes('تهميش');
            if (logCategoryFilter === 'issuance') return act.includes('صادر') || act.includes('تصدير') || act.includes('رقم الصادر');
            if (logCategoryFilter === 'excel') return act.includes('إكسل') || act.includes('اكسل');
            if (logCategoryFilter === 'suggestions') return act.includes('مقترح') || act.includes('اقتراح');
            if (logCategoryFilter === 'profile') return (act.includes('شخصي') || act.includes('صورة') || act.includes('ملف')) && !act.includes('دخول') && !act.includes('خروج');
            if (logCategoryFilter === 'data_add') return act.includes('إضافة') || act.includes('اضافة') || act.includes('معاملة جديدة') || act.includes('إدخال');
            if (logCategoryFilter === 'data_edit') return act.includes('تعديل') || act.includes('تحديث');
            if (logCategoryFilter === 'data_delete') return act.includes('حذف');
            return true;
        });
    }, [employeeLogs, logCategoryFilter]);

    useEffect(() => {
        if (activeTab !== 'activity_log') return;
        setLogsLoading(true);
        const q = query(
            collection(db, 'activity_logs'),
            orderBy('timestamp', 'desc'),
            limit(200)
        );
        const unsub = onSnapshot(q, (snap) => {
            const empName = profile?.name || user?.displayName || user?.name || employeeUserData?.name || '';
            const empEmail = user?.email || employeeUserData?.email || '';
            const all = snap.docs.map(d => ({ id: d.id, ...d.data() as any }))
                .filter(l => 
                    l.uid === employeeId || 
                    l.userId === employeeId || 
                    (empEmail && l.email === empEmail) ||
                    (empName && l.userName === empName) ||
                    (empName && l.name === empName)
                );
            setEmployeeLogs(all);
            setLogsLoading(false);
        }, (err) => {
            console.error('Error fetching employee activity logs:', err);
            setLogsLoading(false);
        });
        return () => unsub();
    }, [activeTab, employeeId, profile, user, employeeUserData]);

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
        { id: 'activity_log', title: 'سجل نشاطاتي وعملياتي', icon: <Activity className="w-8 h-8 text-sky-400"/>, bg: 'bg-sky-500/20' },
        { id: 'password_change', title: 'تبديل كلمة المرور', icon: <Key className="w-8 h-8 text-amber-400"/>, bg: 'bg-amber-500/20' },
        { id: 'profile_photo', title: 'تبديل صورة الملف الشخصي', icon: <UserCircle className="w-8 h-8 text-cyan-400"/>, bg: 'bg-cyan-500/20' }
    ];

    useEffect(() => {
        if (activeTab === 'home' || activeTab === 'password_change' || activeTab === 'profile_photo' || activeTab === 'activity_log') return;
        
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

    useEffect(() => {
        if (activeTab !== 'committees') return;
        
        const qComm = query(collection(db, 'department_staff_committees'), orderBy('createdAt', 'desc'));
        const unsubComm = onSnapshot(qComm, (snap) => {
            const currentName = (profile?.name || user?.displayName || user?.name || '').trim();
            const allComms = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const myComms = allComms.filter((c: any) => {
                const cName = (c.employeeName || '').trim();
                const matchesId = c.employeeId && (c.employeeId === employeeId || c.employeeId === user?.uid);
                const matchesName = currentName && (
                    cName.toLowerCase() === currentName.toLowerCase() ||
                    cName.includes(currentName) ||
                    currentName.includes(cName)
                );
                return matchesId || matchesName;
            });
            setStaffCommittees(myComms);
        }, (err) => {
            console.warn("Error fetching staff committees:", err);
        });

        return () => unsubComm();
    }, [activeTab, employeeId, profile?.name, user?.displayName, user?.name, user?.uid]);

    const handleSuggestionFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            globalShowAlert('حجم الملف كبير جداً، يرجى اختيار ملف أقل من 5 ميغابايت', 'warning');
            return;
        }

        setSuggestionFileUploading(true);
        try {
            const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
            setSuggestionAttachmentType(isPdf ? 'pdf' : 'image');
            setSuggestionAttachmentName(file.name);
            const compressed = await compressDocumentScan(file);
            setSuggestionAttachment(compressed);
            globalShowAlert('تم إرفاق وثيقة المقترح بنجاح', 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('فشل إرفاق الملف، يرجى إعادة المحاولة', 'error');
        } finally {
            setSuggestionFileUploading(false);
        }
    };

    const handleAddRecord = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const title = (form.elements.namedItem('title') as HTMLInputElement).value;
        const details = (form.elements.namedItem('details') as HTMLTextAreaElement).value;

        if (activeTab === 'suggestions') {
            if (!suggestionAttachment) {
                globalShowAlert('يرجى إرفاق صورة أو ملف يحوي المقترح (المرفق إلزامي لإكمال الإرسال)', 'warning');
                return;
            }
        }
        
        try {
            const userDept = normalizeDepartmentName(profile?.department || user?.department || employeeUserData?.department || '');
            const userUnit = profile?.unit || user?.unit || employeeUserData?.unit || '';

            await addDoc(collection(db, 'employee_records'), {
                employeeId,
                employeeName: profile?.name || user?.displayName || user?.name || employeeUserData?.name || 'موظف',
                userEmail: user?.email || '',
                type: activeTab,
                title,
                details,
                timestamp: serverTimestamp(),
                addedBy: profile?.name || user?.displayName || user?.name || (isAdmin ? 'مدير' : 'الموظف'),
                isSuggestion: activeTab === 'suggestions',
                department: userDept,
                unit: userUnit,
                attachment: suggestionAttachment || null,
                attachmentName: suggestionAttachmentName || '',
                attachmentType: suggestionAttachmentType,
                stage: activeTab === 'suggestions' ? 'branch_review' : null,
                status: activeTab === 'suggestions' ? 'pending_branch' : 'active',
                statusLabel: activeTab === 'suggestions' ? 'بانتظار مراجعة وتوجيه مسؤول الشعبة' : '',
                visibleToAdmin: activeTab === 'suggestions' ? true : false,
                forwardedToDirector: false,
                branchHeadNotes: '',
                directorNotes: ''
            });
            setShowAddModal(false);
            setSuggestionAttachment(null);
            setSuggestionAttachmentName('');
            globalShowAlert(
                activeTab === 'suggestions' 
                    ? 'تم إرسال المقترح بنجاح إلى مسؤول الشعبة مع إشعار شعبة الإدارة بالموضوع' 
                    : 'تمت الإضافة بنجاح', 
                'success'
            );
            try {
                const actionLabel = activeTab === 'suggestions' ? 'تقديم مقترح' : `إضافة سجل (${tabs.find(t => t.id === activeTab)?.title || activeTab})`;
                await logActivity(
                    profile || user,
                    actionLabel,
                    `${actionLabel}: ${title}${details ? ` - ${details.slice(0, 80)}` : ''}`,
                    {
                        uid: employeeId,
                        userId: employeeId,
                        employeeId,
                        type: activeTab,
                        title,
                    }
                );
            } catch (logErr) {
                console.warn('Logging employee record failed:', logErr);
            }
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء الإضافة', 'error');
        }
    };

    const handleDelete = async (id: string, isCentral: boolean) => {
        globalShowConfirm(isCentral ? 'هذا سجل مركزي. لا يمكن حذفه من ملف الموظف مباشرة، يرجى حذفه من لوحة الإدارة المركزية.' : 'هل أنت متأكد من الحذف؟', async () => {
            if (isCentral) return;
            await deleteDoc(doc(db, 'employee_records', id));
            globalShowAlert('تم الحذف', 'success');
            try {
                await logActivity(
                    profile || user,
                    'حذف سجل من الملف الشخصي',
                    `قام المستخدم بحذف سجل من ملف (${profile?.name || user?.name || employeeId})`,
                    { uid: employeeId, userId: employeeId, employeeId, recordId: id }
                );
            } catch {}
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
            const currentFirebaseUser = auth.currentUser;
            let token = '';
            if (currentFirebaseUser) {
                token = await currentFirebaseUser.getIdToken(true);
            } else if (typeof user?.getIdToken === 'function') {
                token = await user.getIdToken();
            }

            if (!token) {
                throw new Error('تعذر الحصول على رمز المصادقة، يرجى تسجيل الدخول مجدداً');
            }

            const targetUid = user?.uid || currentFirebaseUser?.uid;
            const res = await fetch('/api/admin/reset-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ uid: targetUid, newPassword })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'فشلت عملية تحديث كلمة المرور');

            // Log activity
            try {
                await logActivity(
                    profile || user,
                    'تغيير كلمة المرور',
                    `قام الموظف (${profile?.name || user?.name || user?.email || targetUid}) بتغيير كلمة المرور لحسابه الشخصي`,
                    { uid: targetUid, userId: targetUid, employeeId: targetUid }
                );
            } catch (logErr) {
                console.warn('Log activity error:', logErr);
            }

            setNewPassword('');
            setConfirmPassword('');
            globalShowAlert('تم تحديث كلمة المرور بنجاح!', 'success');
        } catch (error: any) {
            console.error('Password change error:', error);
            globalShowAlert(error.message || 'حدث خطأ أثناء تحديث كلمة المرور', 'error');
        } finally {
            setPasswordLoading(false);
        }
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
                    const fbUser = auth.currentUser;
                    if (fbUser) {
                        await updateProfile(fbUser, { photoURL: photoPreview });
                    }
                } catch (authErr) {
                    console.warn('Firebase Auth photoURL update skipped:', authErr);
                }
            }

            setSavedPhoto(photoPreview);
            setPhotoPreview(null);
            globalShowAlert('تم تحديث الصورة الشخصية بنجاح!', 'success');
            try {
                await logActivity(
                    profile || user,
                    'تحديث الصورة الشخصية',
                    `قام الموظف (${profile?.name || user?.name || user?.email || user.uid}) بتحديث الصورة الشخصية لملفه`,
                    { uid: user.uid, userId: user.uid, employeeId: user.uid }
                );
            } catch (logErr) {}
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
            ) : activeTab === 'activity_log' ? (
                <div className="max-w-4xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-3">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div className="h-10 w-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
                                <Activity className="w-5 h-5 text-sky-500" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white">سجل نشاطاتي وعملياتي</h3>
                                <p className="text-xs font-bold text-slate-400">توثيق جميع الحركات والعمليات المنفذة في النظام</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                            <div className="relative">
                                <select
                                    value={logCategoryFilter}
                                    onChange={e => setLogCategoryFilter(e.target.value)}
                                    className="h-10 px-3 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-black text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer shadow-sm"
                                >
                                    <option value="all">كافة العمليات والحركات ({employeeLogs.length})</option>
                                    <optgroup label="─── تسجيل الدخول والحساب ───">
                                        <option value="login">🟢 تسجيلات الدخول للنظام</option>
                                        <option value="logout">⚪ تسجيلات الخروج من النظام</option>
                                        <option value="password">🔑 تغيير وإعادة تعيين كلمة المرور</option>
                                        <option value="profile">👤 حركات وتحديثات الملف الشخصي والصورة</option>
                                    </optgroup>
                                    <optgroup label="─── البريد والمراسلات ───">
                                        <option value="mail_read">👁️ قراءة ومعاينة الكتب والبريد</option>
                                        <option value="mail_forward">↗️ تحويل وإحالة الكتب والتوجيهات</option>
                                        <option value="signatures">✍️ التواقيع والمصادقات والتهميش</option>
                                        <option value="issuance">⚡ إصدار وتصدير الكتب (رقم الصادر)</option>
                                    </optgroup>
                                    <optgroup label="─── التقارير والمقترحات والبيانات ───">
                                        <option value="excel">📊 تنزيل وتصدير ملفات الإكسل</option>
                                        <option value="suggestions">💡 تقديم المقترحات والأفكار</option>
                                        <option value="data_add">➕ إضافة بيانات وسجلات ومعاملات</option>
                                        <option value="data_edit">✏️ تعديل وتحديث البيانات</option>
                                        <option value="data_delete">🗑️ حذف البيانات والبريد والمستندات</option>
                                    </optgroup>
                                </select>
                            </div>
                            <span className="px-3 py-1 bg-sky-500/10 text-sky-500 border border-sky-500/20 rounded-xl text-xs font-black">
                                {filteredEmployeeLogs.length} حركة
                            </span>
                        </div>
                    </div>

                    {logsLoading ? (
                        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                            <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin mb-3" />
                            <p className="text-sm font-bold">جاري تحميل سجل النشاطات...</p>
                        </div>
                    ) : filteredEmployeeLogs.length === 0 ? (
                        <div className="text-center py-16 text-slate-400">
                            <Activity className="w-12 h-12 mx-auto mb-3 opacity-30 text-sky-400" />
                            <p className="text-base font-bold text-slate-600 dark:text-slate-300">
                                {employeeLogs.length === 0 ? 'لا توجد حركات مسجلة حتى الآن' : 'لا توجد حركات تطابق هذا الإجراء المختار'}
                            </p>
                            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                                {employeeLogs.length === 0 
                                    ? 'يتم هنا توثيق عمليات تسجيل الدخول والخروج، قراءة وتوجيه الكتب، إضافة السجلات والمقترحات، وتغيير كلمة المرور' 
                                    : 'يمكنك اختيار "كافة العمليات والحركات" لعرض كامل النشاطات المسجلة'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredEmployeeLogs.map((log: any) => {
                                const actionDate = log.timestamp?.seconds 
                                    ? new Date(log.timestamp.seconds * 1000).toLocaleString('ar-IQ', { dateStyle: 'short', timeStyle: 'short' })
                                    : log.createdAt ? new Date(log.createdAt).toLocaleString('ar-IQ', { dateStyle: 'short', timeStyle: 'short' }) : 'الآن';
                                
                                const act = (log.action || log.activity || '').toLowerCase();
                                const isLogout = act.includes('خروج');
                                const isLogin = !isLogout && act.includes('دخول');
                                const isPass = act.includes('مرور') || act.includes('password');
                                const isSuggest = act.includes('مقترح') || act.includes('اقتراح');
                                const isExcel = act.includes('إكسل') || act.includes('اكسل');
                                const isRead = act.includes('قراءة') || act.includes('معاينة') || act.includes('اطلاع');
                                const isForward = act.includes('تحويل') || act.includes('إحالة') || act.includes('احالة') || act.includes('توجيه');
                                const isSign = act.includes('توقيع') || act.includes('مصادقة') || act.includes('هامش') || act.includes('تهميش');
                                const isIssue = act.includes('صادر') || act.includes('تصدير');
                                const isDelete = act.includes('حذف');
                                const isEdit = act.includes('تعديل') || act.includes('تحديث');
                                const isAdd = act.includes('إضافة') || act.includes('اضافة');
                                const isProfile = !isLogin && !isLogout && (act.includes('شخصي') || act.includes('صورة') || act.includes('ملف'));
                                const isMail = act.includes('كتاب') || act.includes('بريد');

                                const badgeColor = isLogout ? 'bg-slate-500/10 text-slate-500 border-slate-500/30'
                                    : isLogin ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : isPass ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                    : isSuggest ? 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/30'
                                    : isExcel ? 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30'
                                    : isRead ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                    : isForward ? 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30'
                                    : isSign ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                    : isIssue ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30'
                                    : isProfile ? 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/30'
                                    : isDelete ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                                    : isEdit ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                    : isAdd ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : isMail ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                                    : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30';

                                const itemIcon = isLogout ? <LogOut className="w-4 h-4 text-slate-500" />
                                    : isLogin ? <LogIn className="w-4 h-4 text-emerald-500" />
                                    : isPass ? <Key className="w-4 h-4 text-amber-500" />
                                    : isSuggest ? <Lightbulb className="w-4 h-4 text-yellow-500" />
                                    : isExcel ? <FileSpreadsheet className="w-4 h-4 text-teal-500" />
                                    : isRead ? <Eye className="w-4 h-4 text-blue-500" />
                                    : isForward ? <Send className="w-4 h-4 text-violet-500" />
                                    : isSign ? <PenTool className="w-4 h-4 text-amber-500" />
                                    : isIssue ? <Send className="w-4 h-4 text-sky-500" />
                                    : isProfile ? <UserCircle className="w-4 h-4 text-pink-500" />
                                    : isDelete ? <Trash2 className="w-4 h-4 text-rose-500" />
                                    : <Activity className="w-4 h-4 text-sky-500" />;

                                return (
                                    <div key={log.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-900/40 hover:border-sky-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className="mt-1 p-2 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700">
                                                {itemIcon}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black border ${badgeColor}`}>
                                                        {log.action || log.activity || 'عملية'}
                                                    </span>
                                                    <span className="text-xs text-slate-400 font-mono" dir="ltr">
                                                        {actionDate}
                                                    </span>
                                                </div>
                                                <p className="text-sm font-bold text-slate-700 dark:text-slate-200 mt-1.5">
                                                    {log.details || log.description || log.action}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : activeTab === 'forms' ? (
                <div className="animate-in fade-in duration-300 space-y-6">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-3">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shadow-inner">
                                <ClipboardList className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <span>ملء المعلومات والاستمارات الرسمية</span>
                                </h3>
                                <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                    استمارات وطلبات تزويد المعلومات والمستمسكات الثبوتية الصادرة من الإدارة إلى الموظف
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                            <button
                                type="button"
                                onClick={() => openSystemHelp('profile')}
                                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
                            >
                                <HelpCircle className="w-4 h-4 text-emerald-500" />
                                <span>دليل الاستمارات والمستمسكات</span>
                            </button>

                            {isAdmin && (
                                <button
                                    onClick={() => setShowAddModal(true)}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg shadow-emerald-600/20 text-xs sm:text-sm"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>إرسال طلب استمارة / معلومات</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* بطاقة توجيهية عن الاستمارات الصادرة من الإدارة */}
                    <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 p-5 sm:p-6 rounded-3xl border border-emerald-500/20 shadow-sm text-slate-800 dark:text-slate-200">
                        <div className="flex items-start sm:items-center gap-3.5">
                            <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                    توجيهات الإدارة المركزية بشأن الاستمارات والمستمسكات
                                </h4>
                                <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed">
                                    تصدر هذه الاستمارات حصراً بتوجيه من شعبة الإدارة وقسم التنسيق والمتابعة المركزي لتحديث بيانات المنتسبين وإضباراتهم. يتوجب على الموظف ملء الحقول المطلوبة بدقة وإرفاق صور هوية الأحوال / البطاقة الوطنية الموحدة (الوجه الأمامي والخلفي) وبطاقة السكن لغرض الأرشفة والتدقيق الرسمي.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* قائمة الاستمارات المطلوبة من الإدارة */}
                    <div className="space-y-4">
                        {records.length === 0 ? (
                            <div className="py-12 text-center bg-white dark:bg-slate-850 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8">
                                <ClipboardList className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                                <h4 className="text-base font-black text-slate-700 dark:text-slate-300 mb-1">
                                    لا توجد استمارات أو طلبات معلومات واردة من الإدارة حالياً
                                </h4>
                                <p className="text-xs text-slate-400 font-bold max-w-md mx-auto">
                                    عندما تطلب الإدارة ملء استمارة أو تحديث المستمسكات الثبوتية، ستظهر هنا مباشرة مع إمكانية تعبئتها وإرفاق صور الهوية فورياً.
                                </p>
                            </div>
                        ) : (
                            records.map((record) => {
                                const submission = formSubmissions[record.id];
                                const isSubmitted = Boolean(submission);

                                return (
                                    <div
                                        key={record.id}
                                        className={`p-6 rounded-3xl border transition-all ${
                                            isSubmitted
                                                ? 'bg-white dark:bg-slate-900/90 border-emerald-500/30 shadow-md'
                                                : 'bg-white dark:bg-slate-900/90 border-amber-400/40 shadow-md ring-1 ring-amber-400/20'
                                        }`}
                                    >
                                        {/* رأس كرت الاستمارة */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                                            <div className="flex items-center gap-3">
                                                <div className={`p-2 rounded-xl ${isSubmitted ? 'bg-emerald-500/20 text-emerald-600' : 'bg-amber-500/20 text-amber-600'}`}>
                                                    <ClipboardList className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <h4 className="text-base font-black text-slate-900 dark:text-white">
                                                            {record.title}
                                                        </h4>
                                                        {record.targetEmployees !== undefined && (
                                                            <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-400 px-2 py-0.5 rounded text-[10px] font-black">
                                                                مركزي
                                                            </span>
                                                        )}
                                                        <span
                                                            className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                                                                isSubmitted
                                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 animate-pulse'
                                                            }`}
                                                        >
                                                            {isSubmitted ? (
                                                                <>
                                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                                    <span>تم إرسال المعلومات والمستمسكات بنجاح</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Clock className="w-3.5 h-3.5" />
                                                                    <span>بانتظار تعبئة الاستمارة وإرفاق الصور</span>
                                                                </>
                                                            )}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-400 font-bold mt-1">
                                                        طلب صادر من: {record.addedBy || 'الإدارة'}
                                                    </p>
                                                </div>
                                            </div>

                                            {isAdmin && (
                                                <button
                                                    onClick={() => handleDelete(record.id, record.targetEmployees !== undefined)}
                                                    className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors self-end sm:self-auto"
                                                    title="حذف طلب الاستمارة"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>

                                        {/* نص التعليمات والمطلوب من الإدارة */}
                                        <div className="py-4">
                                            <p className="text-xs text-slate-400 font-bold mb-1">التعليمات والمطلوب من الإدارة:</p>
                                            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                                                <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                                                    {record.details || 'يرجى ملء المعلومات المطلوبة وإرفاق المستمسكات الثبوتية.'}
                                                </p>
                                            </div>
                                        </div>

                                        {/* إذا كان الموظف قد عبأ الاستمارة مسبقاً */}
                                        {isSubmitted ? (
                                            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                <div className="flex items-center justify-between">
                                                    <h5 className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                        <CheckCircle className="w-4 h-4" />
                                                        <span>البيانات والمستمسكات المرفوعة في إضبارتك:</span>
                                                    </h5>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenFillForm(record)}
                                                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-all"
                                                    >
                                                        تعديل / تحديث البيانات والصور
                                                    </button>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">الاسم الكامل:</span>
                                                        <strong className="text-slate-800 dark:text-white font-black">{submission.fullName}</strong>
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">رقم البطاقة / الهوية:</span>
                                                        <strong className="text-slate-800 dark:text-white font-mono font-black" dir="ltr">{submission.nationalId}</strong>
                                                        {submission.civilIdIssuePlace && (
                                                            <span className="text-[10px] text-slate-400 block mt-0.5">({submission.civilIdIssuePlace})</span>
                                                        )}
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">رقم الهاتف المعتمد:</span>
                                                        <strong className="text-slate-800 dark:text-white font-mono font-black" dir="ltr">{submission.phone}</strong>
                                                        {submission.emergencyContact && (
                                                            <span className="text-[10px] text-slate-400 block mt-0.5">طوارئ: {submission.emergencyContact}</span>
                                                        )}
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 sm:col-span-2">
                                                        <span className="text-slate-400 font-bold block mb-0.5">عنوان السكن:</span>
                                                        <strong className="text-slate-800 dark:text-white font-black">{submission.residenceAddress || 'غير محدد'}</strong>
                                                        {submission.residenceCardNumber && (
                                                            <span className="text-[10px] text-slate-400 block mt-0.5">بطاقة سكن: {submission.residenceCardNumber}</span>
                                                        )}
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">فصيلة الدم:</span>
                                                        <strong className="text-slate-800 dark:text-white font-black">{submission.bloodType || 'غير محدد'}</strong>
                                                    </div>
                                                </div>

                                                {/* معرض المستمسكات وصور الهوية المرفقة */}
                                                <div>
                                                    <span className="text-xs font-black text-slate-700 dark:text-slate-300 block mb-2">
                                                        المستمسكات وصور الهوية المرفقة:
                                                    </span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                        {/* الوجه الأمامي للهوية */}
                                                        {submission.idFrontPhoto ? (
                                                            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-emerald-500/30 flex flex-col justify-between gap-2">
                                                                <div className="flex items-center justify-between text-xs font-black text-emerald-700 dark:text-emerald-300">
                                                                    <span>وجه الهوية / البطاقة</span>
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </div>
                                                                <div 
                                                                    onClick={() => setViewingAttachment({ url: submission.idFrontPhoto, title: 'وجه الهوية / البطاقة الوطنية', name: 'front_id' })}
                                                                    className="h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group relative"
                                                                >
                                                                    <img src={submission.idFrontPhoto} alt="وجه الهوية" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-black transition-opacity gap-1">
                                                                        <Eye className="w-4 h-4" /> تكبير
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 font-bold">
                                                                لم يتم إرفاق وجه الهوية
                                                            </div>
                                                        )}

                                                        {/* الوجه الخلفي للهوية */}
                                                        {submission.idBackPhoto ? (
                                                            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-emerald-500/30 flex flex-col justify-between gap-2">
                                                                <div className="flex items-center justify-between text-xs font-black text-emerald-700 dark:text-emerald-300">
                                                                    <span>ظهر الهوية / البطاقة</span>
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </div>
                                                                <div 
                                                                    onClick={() => setViewingAttachment({ url: submission.idBackPhoto, title: 'ظهر الهوية / البطاقة الوطنية', name: 'back_id' })}
                                                                    className="h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group relative"
                                                                >
                                                                    <img src={submission.idBackPhoto} alt="ظهر الهوية" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-black transition-opacity gap-1">
                                                                        <Eye className="w-4 h-4" /> تكبير
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 font-bold">
                                                                لم يتم إرفاق ظهر الهوية
                                                            </div>
                                                        )}

                                                        {/* بطاقة السكن */}
                                                        {submission.residenceCardPhoto ? (
                                                            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-teal-500/30 flex flex-col justify-between gap-2">
                                                                <div className="flex items-center justify-between text-xs font-black text-teal-700 dark:text-teal-300">
                                                                    <span>بطاقة السكن / مستمسك</span>
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </div>
                                                                <div 
                                                                    onClick={() => setViewingAttachment({ url: submission.residenceCardPhoto, title: 'بطاقة السكن / مستمسك إضافي', name: 'residence_card' })}
                                                                    className="h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group relative"
                                                                >
                                                                    <img src={submission.residenceCardPhoto} alt="بطاقة السكن" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-black transition-opacity gap-1">
                                                                        <Eye className="w-4 h-4" /> تكبير
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 font-bold">
                                                                لم يتم إرفاق بطاقة سكن
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            /* زر تعبئة الاستمارة عندما تكون بانتظار الملء */
                                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                                <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                                                    <AlertCircle className="w-4 h-4" />
                                                    <span>يرجى تعبئة الحقول المطلوبة وتصوير وجه وظهر الهوية وبطاقة السكن.</span>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenFillForm(record)}
                                                    className="w-full sm:w-auto px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all"
                                                >
                                                    <Camera className="w-4 h-4" />
                                                    <span>تعبئة الاستمارة وإرفاق صور الهوية الآن</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* نافذة تعبئة الاستمارة وإرفاق صور الهوية */}
                    {fillingFormRecord && (
                        <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                            <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
                                {/* رأس النافذة */}
                                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                            <ClipboardList className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-black text-base text-slate-900 dark:text-white">
                                                تعبئة استمارة المعلومات والمستمسكات
                                            </h3>
                                            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                                {fillingFormRecord.title}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setFillingFormRecord(null)}
                                        className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                {/* جسم النموذج */}
                                <form onSubmit={handleSubmitForm} className="overflow-y-auto p-6 space-y-5 custom-scrollbar">
                                    {/* تفاصيل طلب الإدارة */}
                                    <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-slate-700 dark:text-slate-300 space-y-1">
                                        <span className="font-black text-emerald-700 dark:text-emerald-300 block">المطلوب من الإدارة:</span>
                                        <p className="leading-relaxed">{fillingFormRecord.details}</p>
                                    </div>

                                    {/* الحقول الأساسية */}
                                    <div className="space-y-3">
                                        <h5 className="text-xs font-black text-slate-800 dark:text-white">البيانات والمعلومات الشخصية:</h5>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    الاسم الرباعي واللقب <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formInputs.fullName}
                                                    onChange={(e) => setFormInputs({ ...formInputs, fullName: e.target.value })}
                                                    placeholder="الاسم الكامل كما في الهوية"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    رقم البطاقة الوطنية / هوية الأحوال <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formInputs.nationalId}
                                                    onChange={(e) => setFormInputs({ ...formInputs, nationalId: e.target.value })}
                                                    placeholder="مثال: 199012345678"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                                                    dir="ltr"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    جهة وتاريخ إصدار الهوية / الرقم المكتبي
                                                </label>
                                                <input
                                                    type="text"
                                                    value={formInputs.civilIdIssuePlace}
                                                    onChange={(e) => setFormInputs({ ...formInputs, civilIdIssuePlace: e.target.value })}
                                                    placeholder="مثال: دائرة أحوال الرصافة - 2021"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    رقم الهاتف الشخصي المعتمد <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="tel"
                                                    required
                                                    value={formInputs.phone}
                                                    onChange={(e) => setFormInputs({ ...formInputs, phone: e.target.value })}
                                                    placeholder="07701234567"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                                                    dir="ltr"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    عنوان ومحل السكن الحالي <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formInputs.residenceAddress}
                                                    onChange={(e) => setFormInputs({ ...formInputs, residenceAddress: e.target.value })}
                                                    placeholder="المحافظة، المنطقة، المحلة، الزقاق، الدار"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    رقم بطاقة السكن ومكتب المعلومات
                                                </label>
                                                <input
                                                    type="text"
                                                    value={formInputs.residenceCardNumber}
                                                    onChange={(e) => setFormInputs({ ...formInputs, residenceCardNumber: e.target.value })}
                                                    placeholder="رقم بطاقة السكن"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    فصيلة الدم
                                                </label>
                                                <select
                                                    value={formInputs.bloodType}
                                                    onChange={(e) => setFormInputs({ ...formInputs, bloodType: e.target.value })}
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                >
                                                    {['غير محدد', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(b => (
                                                        <option key={b} value={b}>{b}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    هاتف طوارئ أو صلة قرابة
                                                </label>
                                                <input
                                                    type="text"
                                                    value={formInputs.emergencyContact}
                                                    onChange={(e) => setFormInputs({ ...formInputs, emergencyContact: e.target.value })}
                                                    placeholder="رقم هاتف بديل واسم القريب"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div className="sm:col-span-2">
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    ملاحظات أو معلومات إضافية مطلوبة
                                                </label>
                                                <textarea
                                                    rows={2}
                                                    value={formInputs.notes}
                                                    onChange={(e) => setFormInputs({ ...formInputs, notes: e.target.value })}
                                                    placeholder="أي تفاصيل أو معلومات إضافية تخص الاستمارة..."
                                                    className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* قسم إرفاق صور الهوية والمستمسكات */}
                                    <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                                        <div className="flex items-center justify-between">
                                            <h5 className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                                                <Camera className="w-4 h-4 text-emerald-500" />
                                                <span>إرفاق صور الهوية والمستمسكات الثبوتية:</span>
                                            </h5>
                                            <span className="text-[10px] font-bold text-slate-400">
                                                يدعم التقاط الكاميرا أو رفع الصور وملفات PDF مع ضغط ذكي
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            {/* المرفق 1: وجه الهوية */}
                                            <div className="p-3 rounded-2xl border border-dashed border-emerald-500/50 bg-emerald-500/5 flex flex-col justify-between gap-2.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-slate-800 dark:text-white">
                                                        وجه الهوية / البطاقة <span className="text-rose-500">*</span>
                                                    </span>
                                                    {formInputs.idFrontPhoto && <Check className="w-4 h-4 text-emerald-500" />}
                                                </div>

                                                {formInputs.idFrontPhoto ? (
                                                    <div className="relative rounded-xl overflow-hidden h-28 bg-slate-200 dark:bg-slate-800">
                                                        <img src={formInputs.idFrontPhoto} alt="وجه الهوية" className="w-full h-full object-cover" />
                                                        <button
                                                            type="button"
                                                            onClick={() => setFormInputs({ ...formInputs, idFrontPhoto: '' })}
                                                            className="absolute top-1 left-1 p-1 rounded-lg bg-rose-600 text-white text-xs hover:bg-rose-500"
                                                            title="حذف الصورة"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <label className="h-28 rounded-xl border border-dashed border-emerald-400/60 hover:border-emerald-500 bg-white/70 dark:bg-slate-800/70 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all hover:scale-[1.02]">
                                                        {uploadingField === 'idFrontPhoto' ? (
                                                            <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                                                        ) : (
                                                            <>
                                                                <Camera className="w-6 h-6 text-emerald-500" />
                                                                <span className="text-[10px] font-black text-slate-700 dark:text-slate-300">التقاط / رفع الوجه</span>
                                                            </>
                                                        )}
                                                        <input
                                                            type="file"
                                                            accept="image/*,application/pdf"
                                                            className="hidden"
                                                            onChange={(e) => {
                                                                const file = e.target.files?.[0];
                                                                if (file) handleFileUploadForForm('idFrontPhoto', file);
                                                            }}
                                                        />
                                                    </label>
                                                )}
                                            </div>

                                            {/* المرفق 2: ظهر الهوية */}
                                            <div className="p-3 rounded-2xl border border-dashed border-emerald-500/50 bg-emerald-500/5 flex flex-col justify-between gap-2.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-slate-800 dark:text-white">
                                                        ظهر الهوية / البطاقة <span className="text-rose-500">*</span>
                                                    </span>
                                                    {formInputs.idBackPhoto && <Check className="w-4 h-4 text-emerald-500" />}
                                                </div>

                                                {formInputs.idBackPhoto ? (
                                                    <div className="relative rounded-xl overflow-hidden h-28 bg-slate-200 dark:bg-slate-800">
                                                        <img src={formInputs.idBackPhoto} alt="ظهر الهوية" className="w-full h-full object-cover" />
                                                        <button
                                                            type="button"
                                                            onClick={() => setFormInputs({ ...formInputs, idBackPhoto: '' })}
                                                            className="absolute top-1 left-1 p-1 rounded-lg bg-rose-600 text-white text-xs hover:bg-rose-500"
                                                            title="حذف الصورة"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <label className="h-28 rounded-xl border border-dashed border-emerald-400/60 hover:border-emerald-500 bg-white/70 dark:bg-slate-800/70 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all hover:scale-[1.02]">
                                                        {uploadingField === 'idBackPhoto' ? (
                                                            <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                                                        ) : (
                                                            <>
                                                                <Camera className="w-6 h-6 text-emerald-500" />
                                                                <span className="text-[10px] font-black text-slate-700 dark:text-slate-300">التقاط / رفع الظهر</span>
                                                            </>
                                                        )}
                                                        <input
                                                            type="file"
                                                            accept="image/*,application/pdf"
                                                            className="hidden"
                                                            onChange={(e) => {
                                                                const file = e.target.files?.[0];
                                                                if (file) handleFileUploadForForm('idBackPhoto', file);
                                                            }}
                                                        />
                                                    </label>
                                                )}
                                            </div>

                                            {/* المرفق 3: بطاقة السكن */}
                                            <div className="p-3 rounded-2xl border border-dashed border-teal-500/50 bg-teal-500/5 flex flex-col justify-between gap-2.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-slate-800 dark:text-white">
                                                        بطاقة السكن / مستمسك
                                                    </span>
                                                    {formInputs.residenceCardPhoto && <Check className="w-4 h-4 text-teal-500" />}
                                                </div>

                                                {formInputs.residenceCardPhoto ? (
                                                    <div className="relative rounded-xl overflow-hidden h-28 bg-slate-200 dark:bg-slate-800">
                                                        <img src={formInputs.residenceCardPhoto} alt="بطاقة السكن" className="w-full h-full object-cover" />
                                                        <button
                                                            type="button"
                                                            onClick={() => setFormInputs({ ...formInputs, residenceCardPhoto: '' })}
                                                            className="absolute top-1 left-1 p-1 rounded-lg bg-rose-600 text-white text-xs hover:bg-rose-500"
                                                            title="حذف الصورة"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <label className="h-28 rounded-xl border border-dashed border-teal-400/60 hover:border-teal-500 bg-white/70 dark:bg-slate-800/70 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all hover:scale-[1.02]">
                                                        {uploadingField === 'residenceCardPhoto' ? (
                                                            <div className="w-5 h-5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
                                                        ) : (
                                                            <>
                                                                <UploadCloud className="w-6 h-6 text-teal-500" />
                                                                <span className="text-[10px] font-black text-slate-700 dark:text-slate-300">رفع بطاقة السكن</span>
                                                            </>
                                                        )}
                                                        <input
                                                            type="file"
                                                            accept="image/*,application/pdf"
                                                            className="hidden"
                                                            onChange={(e) => {
                                                                const file = e.target.files?.[0];
                                                                if (file) handleFileUploadForForm('residenceCardPhoto', file);
                                                            }}
                                                        />
                                                    </label>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* أزرار الحفظ والإرسال */}
                                    <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setFillingFormRecord(null)}
                                            className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                                        >
                                            إلغاء
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submittingForm}
                                            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/30 disabled:opacity-50 flex items-center gap-2"
                                        >
                                            {submittingForm ? (
                                                <>
                                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                                    <span>جاري الحفظ والرفع...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    <span>حفظ وإرسال الاستمارة وصور الهوية إلى الإدارة</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}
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
            ) : activeTab === 'committees' ? (
                /* ── SPECIAL COMMITTEES VIEW FOR EMPLOYEE ── */
                <div className="animate-in fade-in duration-300 space-y-6">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-3">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <Award className="w-6 h-6 text-amber-500" />
                                    <span>اللجان المكلف بها والمرشح لها</span>
                                </h3>
                                <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                                    تكليفات اللجان الصادرة بتوجيه وترشيح مدير القسم وقسم التنسيق والمتابعة المركزي
                                </p>
                            </div>
                        </div>

                        {/* Top Badges / Summary */}
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-black shadow-sm">
                                إجمالي اللجان: {staffCommittees.length}
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-700 dark:text-purple-300 text-xs font-black shadow-sm flex items-center gap-1">
                                <Award className="w-3.5 h-3.5" />
                                <span>ترشيح مدير القسم</span>
                            </div>
                        </div>
                    </div>

                    {/* Stats Overview */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي اللجان</p>
                            <h4 className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{staffCommittees.length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">رئيس لجنة</p>
                            <h4 className="text-2xl font-black text-amber-500 mt-1">{staffCommittees.filter(c => c.roleInCommittee === 'رئيس لجنة').length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">عضو لجنة</p>
                            <h4 className="text-2xl font-black text-teal-500 mt-1">{staffCommittees.filter(c => c.roleInCommittee === 'عضو').length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">مقرر لجنة</p>
                            <h4 className="text-2xl font-black text-indigo-500 mt-1">{staffCommittees.filter(c => c.roleInCommittee === 'مقرر').length}</h4>
                        </div>
                    </div>

                    {/* Committees Cards */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-teal-500" />
                            <span>تفاصيل اللجان المسجلة رسمياً:</span>
                        </h4>

                        {staffCommittees.length === 0 ? (
                            <div className="p-10 text-center text-slate-500 font-bold bg-white dark:bg-slate-800/60 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700">
                                <Users className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                                <p className="text-sm">لا توجد تكليفات لجان مسجلة باسمك حالياً من قِبل مدير القسم أو وحدة تقييم الأداء.</p>
                                <p className="text-xs text-slate-400 mt-1">يتم إدراج تكليفات اللجان مركزياً عبر وحدة تقييم الأداء بتوجيه وترشيح مدير القسم.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {staffCommittees.map((com: any, idx: number) => (
                                    <div 
                                        key={com.id || idx}
                                        className="p-5 bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:border-amber-500/40 transition-all space-y-3"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center font-black text-amber-600 dark:text-amber-400">
                                                    <Award className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h5 className="font-black text-base text-slate-800 dark:text-white leading-tight">
                                                        {com.committeeName}
                                                    </h5>
                                                    <p className="text-[11px] font-bold text-slate-400 mt-0.5">
                                                        {com.department || 'قسم التنسيق والمتابعة المركزي'}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className={`px-2.5 py-1 rounded-xl text-xs font-black ${
                                                com.roleInCommittee === 'رئيس لجنة'
                                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                                    : com.roleInCommittee === 'مقرر'
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                                            }`}>
                                                {com.roleInCommittee}
                                            </span>
                                        </div>

                                        {/* Badges */}
                                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold pt-2 border-t border-slate-100 dark:border-slate-700/60">
                                            <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 flex items-center gap-1 text-[11px] font-black">
                                                <Award className="w-3.5 h-3.5" />
                                                ترشيح: {com.nominatedBy || 'مدير القسم'}
                                            </span>

                                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 text-[11px]">
                                                {com.committeeType || 'دائمة'}
                                            </span>

                                            <span className={`px-2 py-0.5 rounded-md text-[11px] ${
                                                com.status === 'مستمرة' 
                                                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                                    : 'bg-slate-100 text-slate-500'
                                            }`}>
                                                {com.status || 'مستمرة'}
                                            </span>
                                        </div>

                                        {/* Order info */}
                                        {com.orderNumber && (
                                            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs font-bold text-slate-600 dark:text-slate-300 flex justify-between items-center">
                                                <span>أمر إداري رقم: {com.orderNumber}</span>
                                                <span dir="ltr">{com.orderDate || ''}</span>
                                            </div>
                                        )}

                                        {/* Notes */}
                                        {com.notes && (
                                            <p className="text-xs text-slate-600 dark:text-slate-400 bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/20">
                                                <span className="font-bold text-amber-700 dark:text-amber-300 block mb-0.5">ملاحظات وتوجيهات:</span>
                                                {com.notes}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Additional Personal Records if any */}
                    {records.length > 0 && (
                        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-700 space-y-3">
                            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">سجلات وملاحظات إضافية:</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {records.map(record => (
                                    <div key={record.id} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                                        <h5 className="font-black text-slate-800 dark:text-white">{record.title}</h5>
                                        <p className="text-slate-600 dark:text-slate-400 mt-1">{record.details}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-4">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    {tabs.find(t => t.id === activeTab)?.title}
                                </h3>
                                <p className="text-xs text-slate-400 font-bold mt-0.5">
                                    السجلات والبيانات الرسمية المعتمدة
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <button
                                type="button"
                                onClick={() => {
                                    if (activeTab === 'bonuses_title') openSystemHelp('bonuses');
                                    else if (['attendance', 'leaves', 'time_offs', 'missions', 'overtime', 'absences', 'sick_leaves'].includes(activeTab)) openSystemHelp('fingerprint');
                                    else openSystemHelp('profile');
                                }}
                                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
                            >
                                <HelpCircle className="w-4 h-4 text-cyan-500" />
                                <span>دليل التعليمات والمساعدة</span>
                            </button>
                            {(isAdmin || activeTab === 'suggestions') && (
                                <button onClick={() => setShowAddModal(true)} className={`px-4 py-2 ${activeTab === 'suggestions' ? 'bg-yellow-600 hover:bg-yellow-500 shadow-yellow-500/30' : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/30'} text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg`}>
                                    <Plus className="w-4 h-4" /> {activeTab === 'suggestions' ? 'تقديم مقترح جديد' : 'إضافة جديد'}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* بطاقة توضيحية استرشادية خاصة بتبويب العلاوات والترفيعات */}
                    {activeTab === 'bonuses_title' && (
                        <div className="mb-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-indigo-500/10 border border-pink-500/20 text-slate-800 dark:text-slate-200 shadow-sm">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-2">
                                        <TrendingUp className="w-5 h-5 text-pink-500" />
                                        <h4 className="text-base font-black text-slate-900 dark:text-white">
                                            ضوابط استحقاق العلاوات السنوية والترفيع وتغيير العنوان الوظيفي
                                        </h4>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed">
                                        وفق أحكام قانون رواتب موظفي الدولة رقم 22 لسنة 2008 وقانون الخدمة المدنية رقم 24 لسنة 1960. يشترط للعلاوة السنوية انقضاء سنة ودرجة تقييم مناسبة وخلو السجل من العقوبات. يُمنح الترفيع بعد قضاء المدة القانونية (4 إلى 5 سنوات حسب الدرجة) مع توافر العنوان الشاغر في الملاك وموافقة لجنة الترفيعات.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => openSystemHelp('bonuses')}
                                    className="px-4 py-2.5 bg-pink-600 hover:bg-pink-500 text-white rounded-xl text-xs font-black shrink-0 transition-all shadow-md shadow-pink-600/25 flex items-center gap-1.5"
                                >
                                    <BookOpen className="w-4 h-4" />
                                    <span>شرح الشروط والمدد القانونية</span>
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {records.length === 0 ? (
                            <div className="col-span-full py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                {activeTab === 'suggestions' ? 'لم تقم بتقديم أي مقترح بعد. اضغط على زر "تقديم مقترح جديد" لإرسال مقترحك إلى الإدارة.' : 'لا توجد سجلات حالياً'}
                            </div>
                        ) : (
                            records.map(record => (
                                <div key={record.id} className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 relative group flex flex-col justify-between">
                                    <div>
                                        {(isAdmin || activeTab === 'suggestions') && (
                                            <button onClick={() => handleDelete(record.id, record.targetEmployees !== undefined)} className="absolute top-4 left-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                        <div className="flex flex-wrap items-center gap-2 mb-2 pr-8">
                                            <h4 className="font-black text-slate-800 dark:text-white text-lg">{record.title}</h4>
                                            {record.targetEmployees !== undefined && (
                                                <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-400 px-2 py-0.5 rounded text-[10px] font-black">مركزي</span>
                                            )}
                                            {(record.isSuggestion || activeTab === 'suggestions') && (
                                                <>
                                                    {(!record.stage || record.stage === 'branch_review' || record.status === 'pending_branch') && (
                                                        <span className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400 border border-amber-300 dark:border-amber-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-black">
                                                            بانتظار مراجعة مسؤول الشعبة
                                                        </span>
                                                    )}
                                                    {(record.stage === 'director_review' || record.status === 'forwarded_to_director') && (
                                                        <span className="bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-400 border border-blue-300 dark:border-blue-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-black">
                                                            محال لمدير القسم بتوصية
                                                        </span>
                                                    )}
                                                    {(record.stage === 'completed' || record.status === 'approved') && (
                                                        <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-black">
                                                            معتمد وموجه من مدير القسم
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                        <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{record.details}</p>

                                        {/* زر عرض المرفق الإلزامي للمقترح */}
                                        {record.attachment && (
                                            <div className="mt-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewingAttachment({ url: record.attachment, title: record.title, name: record.attachmentName, type: record.attachmentType })}
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-xs font-black transition-all shadow-sm"
                                                >
                                                    <Paperclip className="w-3.5 h-3.5 text-indigo-500" />
                                                    <span>عرض مرفق المقترح</span>
                                                    {record.attachmentName && <span className="opacity-75 font-mono text-[10px]">({record.attachmentName})</span>}
                                                </button>
                                            </div>
                                        )}

                                        {/* توصية مسؤول الشعبة */}
                                        {record.branchHeadNotes && (
                                            <div className="mt-3 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs space-y-1">
                                                <div className="font-black text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                    <span>توصية مسؤول الشعبة ({record.branchHeadName || 'مسؤول الشعبة'}):</span>
                                                </div>
                                                <p className="text-slate-700 dark:text-slate-300 font-bold leading-relaxed">{record.branchHeadNotes}</p>
                                            </div>
                                        )}

                                        {/* توجيه مدير القسم */}
                                        {record.directorNotes && (
                                            <div className="mt-2 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                                                <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                                    <Award className="w-3.5 h-3.5" />
                                                    <span>توجيه وقرار مدير القسم:</span>
                                                </div>
                                                <p className="text-slate-700 dark:text-slate-300 font-bold leading-relaxed">{record.directorNotes}</p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="mt-4 flex items-center justify-between text-xs font-bold text-slate-400 border-t border-slate-100 dark:border-slate-700 pt-3">
                                        <span>بواسطة: {record.addedBy}</span>
                                        <span dir="ltr">{record.timestamp ? new Date(record.timestamp.seconds * 1000).toLocaleString('ar-IQ') : ''}</span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* نافذة تقديم المقترح الجديد أو السجل */}
                    {showAddModal && (
                        <BasicModal 
                            title={activeTab === 'suggestions' ? 'تقديم مقترح جديد (إلى مسؤول الشعبة مع إشعار الإدارة)' : 'إضافة سجل جديد'} 
                            icon={activeTab === 'suggestions' ? <Lightbulb className="w-5 h-5 text-yellow-400"/> : <Plus className="w-5 h-5 text-indigo-400"/>} 
                            onClose={() => { setShowAddModal(false); setSuggestionAttachment(null); setSuggestionAttachmentName(''); }} 
                            onSubmit={handleAddRecord} 
                            btnColor={activeTab === 'suggestions' ? 'yellow' : 'indigo'}
                        >
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                        {activeTab === 'suggestions' ? 'عنوان وفكرة المقترح *' : 'العنوان / الموضوع *'}
                                    </label>
                                    <input name="title" required placeholder={activeTab === 'suggestions' ? 'مثال: مقترح تطوير آلية فحص الحوضيات إلكترونياً' : 'العنوان / الموضوع'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                                </div>

                                <div>
                                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                        {activeTab === 'suggestions' ? 'شرح وتفاصيل المقترح وأهدافه *' : 'التفاصيل *'}
                                    </label>
                                    <textarea name="details" required rows={4} placeholder={activeTab === 'suggestions' ? 'اكتب تفاصيل مقترحك والنتائج المتوقعة منه...' : 'التفاصيل...'} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
                                </div>

                                {/* قسم إرفاق الملف الإلزامي للمقترح */}
                                {activeTab === 'suggestions' && (
                                    <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                                        <div className="flex items-center justify-between">
                                            <label className="block text-xs font-black text-slate-800 dark:text-white">
                                                مرفق المقترح (صورة أو ملف PDF) <span className="text-rose-500">* إلزامي</span>
                                            </label>
                                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                                يُشترط إرفاق ملف لعرضه على مسؤول الشعبة والمدير
                                            </span>
                                        </div>

                                        <input 
                                            type="file" 
                                            ref={suggestionFileInputRef} 
                                            onChange={handleSuggestionFileChange} 
                                            accept="image/*,application/pdf" 
                                            className="hidden" 
                                        />

                                        {!suggestionAttachment ? (
                                            <button
                                                type="button"
                                                onClick={() => suggestionFileInputRef.current?.click()}
                                                disabled={suggestionFileUploading}
                                                className="w-full border-2 border-dashed border-amber-400/60 hover:border-amber-500 rounded-2xl p-5 bg-amber-500/5 hover:bg-amber-500/10 flex flex-col items-center justify-center gap-2 transition-all group cursor-pointer"
                                            >
                                                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                                    {suggestionFileUploading ? (
                                                        <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                                                    ) : (
                                                        <Paperclip className="w-6 h-6" />
                                                    )}
                                                </div>
                                                <span className="text-xs font-black text-slate-800 dark:text-white">
                                                    {suggestionFileUploading ? 'جاري ضغط وتجهيز المرفق...' : 'اضغط هنا لرفع صورة المقترح أو ملف PDF'}
                                                </span>
                                                <span className="text-[10px] font-bold text-slate-400">
                                                    يدعم الصور والوثائق الممسوحة ضوئياً وملفات PDF
                                                </span>
                                            </button>
                                        ) : (
                                            <div className="p-3.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                                                        {suggestionAttachmentType === 'pdf' ? <FileText className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                                    </div>
                                                    <div className="min-w-0 text-right">
                                                        <div className="text-xs font-black text-slate-800 dark:text-white truncate">
                                                            {suggestionAttachmentName || 'وثيقة المقترح'}
                                                        </div>
                                                        <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                            <Check className="w-3 h-3" /> تم تجهيز الملف بنجاح
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 flex-shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingAttachment({ url: suggestionAttachment, title: 'معاينة مرفق المقترح', name: suggestionAttachmentName, type: suggestionAttachmentType })}
                                                        className="px-2.5 py-1 text-xs font-black rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                                                    >
                                                        معاينة
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setSuggestionAttachment(null); setSuggestionAttachmentName(''); }}
                                                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/20 rounded-lg transition-colors"
                                                        title="حذف المرفق"
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </BasicModal>
                    )}

                    {/* نافذة معاينة المرفق */}
                    {viewingAttachment && (
                        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                            <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[90vh]">
                                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Paperclip className="w-5 h-5 text-indigo-500" />
                                        <h3 className="font-black text-sm text-slate-800 dark:text-white truncate">
                                            {viewingAttachment.title} {viewingAttachment.name ? `- ${viewingAttachment.name}` : ''}
                                        </h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <a
                                            href={viewingAttachment.url}
                                            download={viewingAttachment.name || 'proposal_attachment'}
                                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5"
                                        >
                                            <Download className="w-3.5 h-3.5" /> تحميل
                                        </a>
                                        <button
                                            onClick={() => setViewingAttachment(null)}
                                            className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                                        >
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-950/50">
                                    {viewingAttachment.url.startsWith('data:application/pdf') || viewingAttachment.name?.toLowerCase().endsWith('.pdf') ? (
                                        <iframe src={viewingAttachment.url} className="w-full h-[65vh] rounded-2xl border-0" title="PDF Preview" />
                                    ) : (
                                        <img src={viewingAttachment.url} alt="مرفق المقترح" className="max-w-full max-h-[70vh] rounded-2xl object-contain shadow-md" />
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
