"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import BranchMailbox from '@/components/BranchMailbox';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import { db, storage } from '@/lib/firebase';
import { collection, addDoc, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc, serverTimestamp, where, arrayUnion } from 'firebase/firestore';
import { ref, uploadBytes, uploadString, getDownloadURL } from 'firebase/storage';
import { Briefcase,  Cpu, BookOpen, Megaphone, PenTool, Mail, ClipboardList, Plus, X, Search, Clock, FileText, Trash2, Send, Eye, Download, CheckCircle, QrCode, MessageSquare, User, Fingerprint, Archive, Radio, Table2, Users, GraduationCap, TrendingUp, Plane, Calendar  } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import StaffTable from '@/components/StaffTable';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

import { QRCodeSVG } from 'qrcode.react';
import { logActivity } from '@/lib/activityLog';
import EmployeeSelector from '@/components/employee-file/EmployeeSelector';
import EmployeeFileViewer from '@/components/employee-file/EmployeeFileViewer';
import AdminFormsViewer from '@/components/employee-file/AdminFormsViewer';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const formatDateSafe = (date: any) => { if (!date) return '-'; const d = date.toDate ? date.toDate() : new Date(date); return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ'); };

const compressImageAsBase64 = async (file: File, maxWidth = 600, maxHeight = 600, quality = 0.4): Promise<string> => {
    return new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => reject(new Error("انتهى وقت معالجة الصورة")), 8000);

        try {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target?.result as string;
                img.onload = () => {
                    try {
                        const canvas = document.createElement('canvas');
                        let width = img.width;
                        let height = img.height;
                        if (width > height) { if (width > maxWidth) { height *= maxWidth / width; width = maxWidth; } }
                        else { if (height > maxHeight) { width *= maxHeight / height; height = maxHeight; } }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx?.drawImage(img, 0, 0, width, height);
                        const dataUrl = canvas.toDataURL('image/jpeg', quality);
                        clearTimeout(timeoutId);
                        if (dataUrl.length > 900000) {
                            reject(new Error("حجم الصورة كبير جداً. الرجاء اختيار صورة أصغر."));
                        } else {
                            resolve(dataUrl);
                        }
                    } catch (e) {
                        clearTimeout(timeoutId);
                        const result = event.target?.result as string;
                        if (result && result.length > 900000) {
                            reject(new Error("حجم الصورة كبير جداً. الرجاء اختيار صورة أصغر."));
                        } else {
                            resolve(result);
                        }
                    }
                };
                img.onerror = () => {
                    clearTimeout(timeoutId);
                    const result = event.target?.result as string;
                    if (result && result.length > 900000) {
                        reject(new Error("حجم الصورة كبير جداً ولا يمكن قراءتها. الرجاء اختيار صورة أصغر."));
                    } else {
                        resolve(result);
                    }
                };
            };
            reader.onerror = () => {
                clearTimeout(timeoutId);
                reject(new Error("حدث خطأ أثناء قراءة الملف"));
            };
        } catch (e) {
            clearTimeout(timeoutId);
            reject(new Error("تعذر معالجة الملف المرفق"));
        }
    });
};

function SmartInput({ name, placeholder, defaultValue, type = 'text', options = [], className, required = false, dir, onSelect }: any) {
    const [value, setValue] = useState(defaultValue || '');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [filteredOptions, setFilteredOptions] = useState<string[]>([]);
    
    useEffect(() => {
        if (defaultValue !== undefined) {
            setValue(defaultValue);
        }
    }, [defaultValue]);
    
    useEffect(() => {
        if (value.trim().length > 0) {
            const filtered = options.filter((o: string) => o && typeof o === 'string' && o.toLowerCase().includes(value.toLowerCase()) && o !== value);
            setFilteredOptions((Array.from(new Set(filtered)) as string[]).slice(0, 5));
            setShowSuggestions(filtered.length > 0);
        } else {
            setShowSuggestions(false);
        }
    }, [value, options]);

    const hasMb4 = className?.includes('mb-4');
    const wrapperClass = `relative ${className?.includes('flex-1') ? 'flex-1' : 'w-full'} ${hasMb4 ? 'mb-4' : ''} z-50`;
    const inputClass = className ? className.replace('mb-4', '').trim() : '';

    return (
        <div className={wrapperClass}>
            <input 
                name={name} 
                type={type} 
                required={required} 
                placeholder={placeholder} 
                className={inputClass}
                dir={dir}
                value={value} 
                onChange={(e) => setValue(e.target.value)} 
                onFocus={() => { if(value.trim().length > 0 && filteredOptions.length > 0) setShowSuggestions(true); }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                autoComplete="off"
            />
            {showSuggestions && filteredOptions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                    {filteredOptions.map((opt, i) => (
                        <div 
                            key={i} 
                            className="px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 cursor-pointer border-b border-slate-100 dark:border-slate-700/50 last:border-0 transition-colors"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                setValue(opt);
                                setShowSuggestions(false);
                                if (onSelect) onSelect(opt);
                            }}
                        >
                            {opt}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function AdminContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';

  const [instructions, setInstructions] = useState<any[]>([]);
  const [circulars, setCirculars] = useState<any[]>([]);
  const [stationery, setStationery] = useState<any[]>([]);
  const [mail, setMail] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const [usersMap, setUsersMap] = useState<Record<string, string>>({});

  const [showInstForm, setShowInstForm] = useState(false);
  const [showCircForm, setShowCircForm] = useState(false);
  const [showStatForm, setShowStatForm] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showCommitteeModal, setShowCommitteeModal] = useState(false);
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [showMissionModal, setShowMissionModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showBonusModal, setShowBonusModal] = useState(false);
  const [showTimeOffModal, setShowTimeOffModal] = useState(false);
  const [showMailForm, setShowMailForm] = useState<{show: boolean, type: 'وارد' | 'صادر'}>({show: false, type: 'وارد'});
  const [showForwardForm, setShowForwardForm] = useState<{show: boolean, mailId: string | null}>({show: false, mailId: null});
  const [mailAttachment, setMailAttachment] = useState<string | null>(null);
  const [viewMailModal, setViewMailModal] = useState<any>(null);

  const [targetInstEmployees, setTargetInstEmployees] = useState<string[]>([]);
  const [targetCircEmployees, setTargetCircEmployees] = useState<string[]>([]);
  const [targetFormEmployees, setTargetFormEmployees] = useState<string[]>([]);
  const [targetCommitteeEmployees, setTargetCommitteeEmployees] = useState<string[]>([]);
  const [targetCourseEmployees, setTargetCourseEmployees] = useState<string[]>([]);
  const [targetMissionEmployees, setTargetMissionEmployees] = useState<string[]>([]);
  const [targetLeaveEmployees, setTargetLeaveEmployees] = useState<string[]>([]);
  const [targetBonusEmployees, setTargetBonusEmployees] = useState<string[]>([]);
  const [targetTimeOffEmployees, setTargetTimeOffEmployees] = useState<string[]>([]);

  const [dbUserData, setDbUserData] = useState<any>(null);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = onSnapshot(doc(db, 'users_login', user.uid), (snap) => {
      if (snap.exists()) setDbUserData(snap.data());
    });
    
    // Fetch all users to map usernames/uids to real names
    const unsubUsers = onSnapshot(collection(db, 'users_login'), (snap) => {
        const map: Record<string, string> = {};
        snap.forEach(d => {
            const data = d.data();
            if (data.name) {
                if (data.username) map[data.username] = data.name;
                map[d.id] = data.name;
                if (data.email) map[data.email] = data.name;
            }
        });
        setUsersMap(map);
    });

    return () => { unsub(); unsubUsers(); };
  }, [user?.uid]);

  const resolveUserName = (savedName: string) => {
      if (!savedName) return '-';
      // If the saved string matches a key in usersMap (like username or uid), return the real name
      return usersMap[savedName] || savedName;
  };

  const currentRole = dbUserData?.role || profile?.role || user?.role;
  const isDeptManager = ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(currentRole);
  const displayFullName = dbUserData?.name || profile?.name || user?.displayName || user?.name || 'مستخدم';
  // ✅ إزالة uid==='master' — الصلاحيات تعتمد فقط على role
  const isAdminRole = currentRole === 'admin';
  const canTrackMail = isDeptManager || isAdminRole;

  const canView = (module: string) => {
     if (isAdminRole || isDeptManager) return true;
     const perms = dbUserData?.permissions || profile?.permissions || {};
     return perms[module] === 'view' || perms[module] === 'edit';
  };

  const canEdit = (module: string) => {
     if (isAdminRole || isDeptManager) return true;
     const perms = dbUserData?.permissions || profile?.permissions || {};
     return perms[module] === 'edit';
  };

  const canForward = isDeptManager || isAdminRole;

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    try {
        const unsub1 = onSnapshot(query(collection(db, 'admin_instructions'), orderBy('timestamp', 'desc')), (s) => setInstructions(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        const unsub2 = onSnapshot(query(collection(db, 'admin_circulars'), orderBy('timestamp', 'desc')), (s) => setCirculars(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        const unsub4 = onSnapshot(query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc')), (s) => setMail(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
    } catch (e) { console.error(e); }
  }, [user]);

  useEffect(() => {
      if (!user) return;
      if (!isAdminRole && !isDeptManager && !dbUserData) return; // wait for dbUserData to load

      const isStatEditor = isAdminRole || isDeptManager || dbUserData?.permissions?.admin_stationery === 'edit';
      const isFormEditor = isAdminRole || isDeptManager || dbUserData?.permissions?.admin_forms === 'edit';

      try {
          const statQuery = isStatEditor 
              ? query(collection(db, 'admin_stationery'), orderBy('timestamp', 'desc'))
              : query(collection(db, 'admin_stationery'), where('userId', '==', user.uid), orderBy('timestamp', 'desc'));

          const formsQuery = isFormEditor 
              ? query(collection(db, 'admin_forms'), orderBy('timestamp', 'desc'))
              : query(collection(db, 'admin_forms'), where('userId', '==', user.uid), orderBy('timestamp', 'desc'));

          const unsubStat = onSnapshot(statQuery, (s) => setStationery(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn(err.message));
          const unsubForms = onSnapshot(formsQuery, (s) => setForms(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn(err.message));

          return () => { unsubStat(); unsubForms(); };
      } catch (e) { console.error(e); }
  }, [user, dbUserData, currentRole, profile]);

  const handleDelete = async (collectionName: string, id: string, itemDescription?: string) => { 
      globalShowConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذا الإجراء.', async () => { 
          try {
              await deleteDoc(doc(db, collectionName, id));
              // ✅ تسجيل عملية الحذف في سجل النشاطات
              await logActivity(profile || user, 'حذف مستند', `حُذف مستند ${itemDescription || id} من مجموعة ${collectionName}`, { collectionName, documentId: id });
          } catch(err) { globalShowAlert("تأكد من الصلاحيات — الحذف مقيّد لمسؤول النظام فقط", "error"); }
      });
  };

  const handleFileUpload = (e: any, setBase64: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onloadend = () => setBase64(reader.result);
      reader.readAsDataURL(file);
  };

  const handleAddInstruction = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         
         await addDoc(collection(db, 'admin_instructions'), { 
             title: titleValue, 
             details: form.elements.namedItem('details').value, 
             timestamp: serverTimestamp(),
             targetEmployeeIds: targetInstEmployees,
             isGlobal: targetInstEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdBy: user?.uid,
             createdAt: serverTimestamp()
         });
         
         // Add notifications
         for (const empId of targetInstEmployees) {
             await addDoc(collection(db, 'user_notifications'), {
                 userId: empId,
                 title: 'تعليمات جديدة',
                 message: `تم توجيه تعليمات إليك: ${titleValue}`,
                 type: 'employee_file',
                 tab: 'instructions_circulars',
                 sourceModule: 'شعبة الإدارة والحاسبة',
                 createdBy: user?.uid,
                 createdAt: serverTimestamp(),
                 isRead: false
             });
         }
         
         setShowInstForm(false);
         setTargetInstEmployees([]);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddCircular = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         
         await addDoc(collection(db, 'admin_circulars'), { 
             title: titleValue, 
             source: form.elements.namedItem('source').value, 
             date: form.elements.namedItem('date').value, 
             timestamp: serverTimestamp(),
             targetEmployeeIds: targetCircEmployees,
             isGlobal: targetCircEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdBy: user?.uid,
             createdAt: serverTimestamp()
         });
         
         // Add notifications
         for (const empId of targetCircEmployees) {
             await addDoc(collection(db, 'user_notifications'), {
                 userId: empId,
                 title: 'تعميم إداري جديد',
                 message: `تم توجيه تعميم إليك: ${titleValue}`,
                 type: 'employee_file',
                 tab: 'instructions_circulars',
                 sourceModule: 'شعبة الإدارة والحاسبة',
                 createdBy: user?.uid,
                 createdAt: serverTimestamp(),
                 isRead: false
             });
         }
         
         setShowCircForm(false);
         setTargetCircEmployees([]);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddStationery = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         await addDoc(collection(db, 'admin_stationery'), { item: form.elements.namedItem('item').value, quantity: form.elements.namedItem('qty').value, requester: user?.displayName || 'موظف', userId: user?.uid, status: 'قيد التجهيز', timestamp: serverTimestamp() });
         setShowStatForm(false);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddForm = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_forms'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             timestamp: serverTimestamp(),
             targetEmployeeIds: targetFormEmployees,
             isGlobal: targetFormEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         // Initialize instances and notifications for targeted employees
         if (targetFormEmployees.length > 0) {
             for (const empId of targetFormEmployees) {
                 await addDoc(collection(db, 'employee_form_instances'), {
                     formId: docRef.id,
                     userId: empId,
                     status: 'جديدة',
                     updatedAt: serverTimestamp()
                 });

                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'استمارة جديدة',
                     message: `تم توجيه استمارة جديدة إليك: ${titleValue}`,
                     type: 'employee_file',
                     tab: 'forms',
                     sourceModule: 'شعبة الإدارة والحاسبة',
                     createdBy: user?.uid,
                     createdAt: serverTimestamp(),
                     isRead: false
                 });
             }
         }

         setShowFormModal(false);
         setTargetFormEmployees([]);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddCommittee = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_committees'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             targetEmployeeIds: targetCommitteeEmployees,
             isGlobal: targetCommitteeEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         if (targetCommitteeEmployees.length > 0) {
             for (const empId of targetCommitteeEmployees) {
                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'تشكيل لجنة جديدة',
                     message: `تم تكليفك ضمن لجنة جديدة: ${titleValue}`,
                     type: 'employee_file',
                     sourceId: docRef.id,
                     read: false,
                     createdAt: serverTimestamp()
                 });
             }
         }

         setShowCommitteeModal(false);
         setTargetCommitteeEmployees([]);
         globalShowAlert("تم تشكيل اللجنة بنجاح", "success");
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddCourse = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_courses'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             targetEmployeeIds: targetCourseEmployees,
             isGlobal: targetCourseEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         if (targetCourseEmployees.length > 0) {
             for (const empId of targetCourseEmployees) {
                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'ترشيح لدورة تدريبية',
                     message: `تم ترشيحك لحضور دورة تدريبية: ${titleValue}`,
                     type: 'employee_file',
                     sourceId: docRef.id,
                     read: false,
                     createdAt: serverTimestamp()
                 });
             }
         }

         setShowCourseModal(false);
         setTargetCourseEmployees([]);
         globalShowAlert("تم إضافة الدورة بنجاح", "success");
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddMission = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_missions'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             targetEmployeeIds: targetMissionEmployees,
             isGlobal: targetMissionEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         if (targetMissionEmployees.length > 0) {
             for (const empId of targetMissionEmployees) {
                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'أمر إيفاد',
                     message: `تم تكليفك بإيفاد جديد: ${titleValue}`,
                     type: 'employee_file',
                     sourceId: docRef.id,
                     read: false,
                     createdAt: serverTimestamp()
                 });
             }
         }

         setShowMissionModal(false);
         setTargetMissionEmployees([]);
         globalShowAlert("تم إضافة الإيفاد بنجاح", "success");
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddLeave = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_leaves'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             targetEmployeeIds: targetLeaveEmployees,
             isGlobal: targetLeaveEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         if (targetLeaveEmployees.length > 0) {
             for (const empId of targetLeaveEmployees) {
                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'تسجيل إجازة',
                     message: `تم تسجيل إجازة لك: ${titleValue}`,
                     type: 'employee_file',
                     sourceId: docRef.id,
                     read: false,
                     createdAt: serverTimestamp()
                 });
             }
         }

         setShowLeaveModal(false);
         setTargetLeaveEmployees([]);
         globalShowAlert("تم إضافة الإجازة بنجاح", "success");
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddBonus = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_bonuses'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             targetEmployeeIds: targetBonusEmployees,
             isGlobal: targetBonusEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         if (targetBonusEmployees.length > 0) {
             for (const empId of targetBonusEmployees) {
                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'تحديث علاوة/عنوان',
                     message: `تحديث جديد يخص العلاوة أو العنوان الوظيفي: ${titleValue}`,
                     type: 'employee_file',
                     sourceId: docRef.id,
                     read: false,
                     createdAt: serverTimestamp()
                 });
             }
         }

         setShowBonusModal(false);
         setTargetBonusEmployees([]);
         globalShowAlert("تم الإضافة بنجاح", "success");
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddTimeOff = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const titleValue = form.elements.namedItem('title').value;
         const detailsValue = form.elements.namedItem('details').value;

         const docRef = await addDoc(collection(db, 'admin_timeoffs'), { 
             title: titleValue, 
             details: detailsValue, 
             requester: user?.displayName || 'الإدارة', 
             userId: user?.uid, 
             targetEmployeeIds: targetTimeOffEmployees,
             isGlobal: targetTimeOffEmployees.length === 0,
             sourceModule: 'شعبة الإدارة والحاسبة',
             createdAt: serverTimestamp()
         });

         if (targetTimeOffEmployees.length > 0) {
             for (const empId of targetTimeOffEmployees) {
                 await addDoc(collection(db, 'user_notifications'), {
                     userId: empId,
                     title: 'تسجيل زمنية',
                     message: `تم توثيق إجازة زمنية: ${titleValue}`,
                     type: 'employee_file',
                     sourceId: docRef.id,
                     read: false,
                     createdAt: serverTimestamp()
                 });
             }
         }

         setShowTimeOffModal(false);
         setTargetTimeOffEmployees([]);
         globalShowAlert("تم الإضافة بنجاح", "success");
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddMail = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         await addDoc(collection(db, 'admin_mail'), { 
             type: showMailForm.type, 
             subject: form.elements.namedItem('subject').value, 
             number: form.elements.namedItem('number').value, 
             date: form.elements.namedItem('date').value, 
             party: form.elements.namedItem('party').value,
             referenceNumber: (form.elements.namedItem('referenceNumber') as HTMLInputElement)?.value || '',
             bookType: (form.elements.namedItem('bookType') as HTMLSelectElement)?.value || 'عادي',
             category: (form.elements.namedItem('category') as HTMLSelectElement)?.value || 'إداري',
             attachmentsCount: (form.elements.namedItem('attachmentsCount') as HTMLInputElement)?.value || '1',
             deliveryMethod: (form.elements.namedItem('deliveryMethod') as HTMLSelectElement)?.value || 'معتمد',
             status: (form.elements.namedItem('status') as HTMLSelectElement)?.value || 'قيد الإجراء',
             notes: (form.elements.namedItem('notes') as HTMLTextAreaElement)?.value || '',
             attachment: mailAttachment,
             timestamp: serverTimestamp(), 
             forwardedTo: [] 
         });
         setShowMailForm({show: false, type: 'وارد'});
         setMailAttachment(null);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleForwardMail = async (e: any) => {
      e.preventDefault(); 
      if (!showForwardForm.mailId) return;
      try {
         const form = e.currentTarget;
         const formData = new FormData(form);
         const targetDepts = formData.getAll('targetDept') as string[];
         if (targetDepts.length === 0) {
             globalShowAlert("الرجاء اختيار شعبة واحدة على الأقل", "warning");
             return;
         }
         const directive = formData.get('directive') as string;
         const includeSig = formData.get('includeSignature') === 'on';
         const mailItem = mail.find(m => m.id === showForwardForm.mailId);
         
         if (mailItem) {
             let signature = null;
             if (includeSig) {
                 const roleLabels: any = { department_manager: 'مدير القسم', deputy_manager_1: 'وكيل مدير القسم الأول', deputy_manager_2: 'وكيل مدير القسم الثاني', director: 'المدير', admin: 'مسؤول النظام' };
                 signature = {
                     name: user.displayName || 'مستخدم',
                     title: roleLabels[currentRole] || 'مدير',
                     timestamp: new Date().toISOString()
                 };
             }
             
             const newForwards = targetDepts.map(dept => ({
                 department: dept,
                 directive: directive,
                 timestamp: new Date().toISOString(),
                 status: 'قيد الإنجاز',
                 signature: signature
             }));
             
             const updatedForwards = [...(mailItem.forwardedTo || []), ...newForwards];
             await updateDoc(doc(db, 'admin_mail', showForwardForm.mailId), { forwardedTo: updatedForwards });
         }
         setShowForwardForm({show: false, mailId: null});
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleManagerSign = async (mailId: string) => {
      globalShowConfirm("هل أنت متأكد من مصادقة هذا الكتاب؟", async () => {
          try {
              const roleLabels: any = { department_manager: 'مدير القسم', deputy_manager_1: 'وكيل مدير القسم الأول', deputy_manager_2: 'وكيل مدير القسم الثاني', director: 'المدير' };
              const signature = {
                  name: displayFullName,
                  title: roleLabels[currentRole] || 'مدير قسم',
                  timestamp: new Date().toISOString()
              };
              await updateDoc(doc(db, 'admin_mail', mailId), { managerSignature: signature });
              globalShowAlert("تمت المصادقة بنجاح", "success");
          } catch(err) { 
              globalShowAlert("حدث خطأ", "error"); 
          }
      });
  };

  if (loading || !user) return null;

  const incomingMail = mail.filter(m => m.type === 'وارد');
  const outgoingMail = mail.filter(m => m.type === 'صادر');

  const MailTable = ({ data, title, type }: { data: any[], title: string, type: 'وارد' | 'صادر' }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const filteredData = data.filter(m => 
       (m.subject || '').includes(searchTerm) || 
       (m.party || '').includes(searchTerm) || 
       (m.number || '').includes(searchTerm) ||
       (m.referenceNumber || '').includes(searchTerm) ||
       (m.category || '').includes(searchTerm)
    );

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
              <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Mail className="w-5 h-5 text-rose-400"/> {title}</h3>
              <div className="flex items-center gap-4 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                      <input 
                         type="text" 
                         placeholder="بحث (الجهة، الرقم، الموضوع، التصنيف)..." 
                         value={searchTerm}
                         onChange={(e) => setSearchTerm(e.target.value)}
                         className="w-full h-10 rounded-xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 pl-4 pr-10 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                      />
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                  </div>
                  <button onClick={() => setShowMailForm({show: true, type})} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-rose-500/30 whitespace-nowrap"><Plus className="w-4 h-4"/> تسجيل بريد</button>
              </div>
          </div>
          <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-2xl">
              <table className="w-full text-right text-sm">
              <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-rose-700 dark:text-rose-400">
                  <tr>
                      <th className="p-4 font-black">النوع</th>
                      <th className="p-4 font-black">الجهة</th>
                      <th className="p-4 font-black">الموضوع</th>
                      <th className="p-4 font-black">رقم وتاريخ الكتاب</th>
                      <th className="p-4 font-black">التصنيف</th>
                      <th className="p-4 font-black">الحالة</th>
                      <th className="p-4 font-black text-center">إدارة</th>
                  </tr>
              </thead>
              <tbody className="text-slate-200 font-bold divide-y divide-slate-700/50">
                  {filteredData.map((m, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:bg-slate-800/50">
                          <td className="p-4"><span className={`px-2 py-1 rounded-md text-[10px] ${m.type === 'صادر' ? 'bg-sky-500/20 text-sky-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{m.type}</span></td>
                          <td className="p-4 text-slate-800 dark:text-white max-w-[120px] truncate" title={m.party}>{m.party || '-'}</td>
                          <td className="p-4 text-slate-800 dark:text-white max-w-[150px] truncate" title={m.subject}>{m.subject}</td>
                          <td className="p-4 text-slate-400">
                              <div>{m.number}</div>
                              <div className="text-xs text-slate-500 mt-1">{m.date}</div>
                          </td>
                          <td className="p-4 text-slate-800 dark:text-white">
                              <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-1 rounded text-xs">{m.category || 'إداري'}</span>
                          </td>
                          <td className="p-4 text-slate-800 dark:text-white">
                              <span className={`px-2 py-1 rounded text-xs ${m.status === 'منجز' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-amber-500/20 text-amber-500'}`}>{m.status || 'قيد الإجراء'}</span>
                          </td>
                          <td className="p-4 text-center flex items-center justify-center gap-2">
                              {m.type === 'صادر' && isDeptManager && !m.managerSignature && (
                                  <button onClick={() => handleManagerSign(m.id)} className="p-2 bg-sky-500/20 text-sky-400 rounded-xl hover:bg-sky-600 hover:text-white" title="مصادقة المدير"><CheckCircle className="w-4 h-4"/></button>
                              )}
                              <button onClick={() => setViewMailModal(m)} className="p-2 bg-slate-500/20 text-slate-400 rounded-xl hover:bg-slate-600 hover:text-white" title="عرض التفاصيل"><Eye className="w-4 h-4"/></button>
                              {canForward && (
                                  <button onClick={() => setShowForwardForm({show: true, mailId: m.id})} className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl hover:bg-indigo-600 hover:text-white" title="تحويل / هامش"><Send className="w-4 h-4"/></button>
                              )}
                              <button onClick={() => handleDelete('admin_mail', m.id)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white" title="حذف"><Trash2 className="w-4 h-4"/></button>
                          </td>
                      </tr>
                  ))}
                  {filteredData.length === 0 && (
                      <tr><td colSpan={7} className="p-8 text-center text-slate-500 font-bold">لا يوجد بريد متطابق مع بحثك</td></tr>
                  )}
              </tbody>
              </table>
          </div>
      </div>
    );
  };

  return (
    <DashboardLayout>
      <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
        
        <div className="flex items-center gap-4 mb-8 relative z-10">
           <div className="h-14 w-14 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-md border border-slate-300/60 dark:border-slate-600/60 flex items-center justify-center shadow-xl"><Cpu className="w-7 h-7 text-slate-600 dark:text-slate-300 drop-shadow-[0_0_10px_rgba(203,213,225,0.5)]" /></div>
           <div><h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white tracking-tight drop-shadow-md">شعبة الإدارة والحاسبة</h2><p className="text-sm font-bold text-slate-400 mt-1">إدارة الموارد، القرطاسية، التعاميم، والبريد الرسمي</p></div>
        </div>

        <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2.5rem] border border-slate-300/60 dark:border-slate-600/60 p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.4)] min-h-[60vh] relative z-10 flex flex-col">
            
            {activeTab === 'home' && (
               <div className="space-y-8 animate-in fade-in duration-300">
                  <div className="mb-8">
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700">وحدات الشعبة</h3>
                      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-3 sm:gap-6 justify-center">
                     <HomeCard id="unit_i720sc" title="وحدة الإبراق" icon={<Radio className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                     {(isDeptManager || canView('admin_incoming_mail')) ? (
                        <HomeCard id="incoming_mail" title="وحدة الوارد" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                     ) : (
                        <HomeCard id="unit_buwc9" title="وحدة الوارد" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                     )}
                     <HomeCard id="unit_m8fkuv" title="وحدة الأرشفة" icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                     {(isDeptManager || canView('admin_outgoing_mail')) ? (
                        <HomeCard id="outgoing_mail" title="وحدة الصادر" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />
                     ) : (
                        <HomeCard id="unit_pb05d" title="وحدة الصادر" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                     )}
                     <HomeCard id="fingerprint" title="وحدة البصمة" icon={<Fingerprint className="w-10 h-10 sm:w-12 sm:h-12 text-violet-400"/>} bg="bg-violet-500/20" borderC="border-violet-500/50" />
                      </div>
                  </div>
                  <div>
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700 mt-8">ملف الموظف</h3>
                      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-3 sm:gap-6 justify-center">

                     

                     {(isDeptManager || canView('admin_incoming_mail')) && ( // using incoming mail permission for forwarded mail as before
                        <HomeCard id="admin_forwarded_mail" title="البريد المحول للإدارة" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-teal-400"/>} bg="bg-teal-500/20" borderC="border-teal-500/50" />
                     )}
                     {(isDeptManager || canView('admin_instructions') || canView('admin_forms')) && (
                        <HomeCard id="services" title="ملف الموظف" icon={<Briefcase className="w-10 h-10 sm:w-12 sm:h-12 text-orange-400"/>} bg="bg-orange-500/20" borderC="border-orange-500/50" />
                     )}
                     {(isDeptManager || canView('admin_stationery')) && (
                        <HomeCard id="stationery" title="احتياجات الشعبة" icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />
                     )}


                  </div>
                  </div>
               </div>
            )}

            
            {activeTab === 'services' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6">
                        <Briefcase className="w-8 h-8 text-orange-600 dark:text-orange-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">ملف الموظف</h2>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-3 sm:gap-6 justify-center">
                        <HomeCard id="instructions_circulars" title="التعليمات والتعاميم المركزية" icon={<BookOpen className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />
                        <HomeCard id="forms" title="ملء المعلومات والاستمارات" icon={<ClipboardList className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                        <HomeCard id="committees" title="اللجان" icon={<Users className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                        <HomeCard id="employee_forwarded_mail" title="البريد المحول للموظف" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-teal-400"/>} bg="bg-teal-500/20" borderC="border-teal-500/50" />
                        <HomeCard id="courses" title="الدورات" icon={<GraduationCap className="w-10 h-10 sm:w-12 sm:h-12 text-indigo-400"/>} bg="bg-indigo-500/20" borderC="border-indigo-500/50" />
                        <HomeCard id="bonuses_title" title="العلاوات وتغير عنوان" icon={<TrendingUp className="w-10 h-10 sm:w-12 sm:h-12 text-pink-400"/>} bg="bg-pink-500/20" borderC="border-pink-500/50" />
                        <HomeCard id="missions" title="الايفادات" icon={<Plane className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />
                        <HomeCard id="leaves" title="الاجازات" icon={<Calendar className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                        <HomeCard id="time_offs" title="الزمنيات" icon={<Clock className="w-10 h-10 sm:w-12 sm:h-12 text-lime-400"/>} bg="bg-lime-500/20" borderC="border-lime-500/50" />
                    </div>
                </div>
            )}

            {activeTab === 'fingerprint' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6">
                        <Table2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                            جدول ملاك ومنتسبي وعقود القسم (وحدة البصمة)
                        </h2>
                    </div>
                    <StaffTable canEdit={isAdminRole || isDeptManager} canDelete={isAdminRole || isDeptManager} />
                </div>
            )}

            {activeTab === 'admin_forwarded_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailbox departmentName="الإدارة والحاسبة" />
                </div>
            )}

            {activeTab === 'incoming_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailSystem departmentName="الإدارة والحاسبة" mode="incoming" />
                </div>
            )}

            {activeTab === 'outgoing_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailSystem departmentName="الإدارة والحاسبة" mode="outgoing" />
                </div>
            )}

            

            {['stationery'].includes(activeTab) && (
                <BroadcastsComponent departmentName="الإدارة والحاسبة" activeTab={activeTab} isAdmin={true} />
            )}

            {activeTab === 'employee_forwarded_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <Mail className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                البريد المحول للموظف
                            </h2>
                        </div>
                    </div>
                    <EmployeeFileViewer type="employee_forwarded_mail" />
                </div>
            )}

            {activeTab === 'forms' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <ClipboardList className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                ملء المعلومات والاستمارات
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowFormModal(true)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-indigo-500/30">
                                <Plus className="w-5 h-5" />
                                إضافة استمارة
                            </button>
                        )}
                    </div>
                    <AdminFormsViewer />
                </div>
            )}

            {activeTab === 'committees' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <Users className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                اللجان
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowCommitteeModal(true)} className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-emerald-500/30">
                                <Plus className="w-5 h-5" />
                                إضافة لجنة
                            </button>
                        )}
                    </div>
                    <EmployeeFileViewer type="committees" />
                </div>
            )}

            {activeTab === 'courses' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <GraduationCap className="w-8 h-8 text-amber-600 dark:text-amber-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                الدورات
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowCourseModal(true)} className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-amber-500/30">
                                <Plus className="w-5 h-5" />
                                إضافة دورة
                            </button>
                        )}
                    </div>
                    <EmployeeFileViewer type="courses" />
                </div>
            )}

            {activeTab === 'missions' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <Plane className="w-8 h-8 text-sky-600 dark:text-sky-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                الإيفادات
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowMissionModal(true)} className="flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-sky-500/30">
                                <Plus className="w-5 h-5" />
                                إضافة إيفاد
                            </button>
                        )}
                    </div>
                    <EmployeeFileViewer type="missions" />
                </div>
            )}

            {activeTab === 'leaves' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <Calendar className="w-8 h-8 text-rose-600 dark:text-rose-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                الإجازات
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowLeaveModal(true)} className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-rose-500/30">
                                <Plus className="w-5 h-5" />
                                إضافة إجازة
                            </button>
                        )}
                    </div>
                    <EmployeeFileViewer type="leaves" />
                </div>
            )}

            {activeTab === 'bonuses_title' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <TrendingUp className="w-8 h-8 text-fuchsia-600 dark:text-fuchsia-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                العلاوات وتغيير العناوين
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowBonusModal(true)} className="flex items-center gap-2 bg-fuchsia-600 hover:bg-fuchsia-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-fuchsia-500/30">
                                <Plus className="w-5 h-5" />
                                تحديث علاوة/عنوان
                            </button>
                        )}
                    </div>
                    <EmployeeFileViewer type="bonuses_title" />
                </div>
            )}

            {activeTab === 'time_offs' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <Clock className="w-8 h-8 text-teal-600 dark:text-teal-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                الزمنيات
                            </h2>
                        </div>
                        {(isAdminRole || isDeptManager) && (
                            <button onClick={() => setShowTimeOffModal(true)} className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-2xl font-bold transition-all shadow-lg hover:shadow-teal-500/30">
                                <Plus className="w-5 h-5" />
                                تسجيل زمنية
                            </button>
                        )}
                    </div>
                    <EmployeeFileViewer type="time_offs" />
                </div>
            )}

            {activeTab === 'instructions_circulars' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <BookOpen className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                            <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                                التعليمات والتعاميم المركزية
                            </h2>
                        </div>
                    </div>
                    <EmployeeFileViewer type="instructions_circulars" />
                </div>
            )}
            


        </div>
      </div>

      <AnimatePresence>
         {showInstForm && (
            <BasicModal title="إضافة تعليمات جديدة" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} onClose={() => setShowInstForm(false)} onSubmit={handleAddInstruction} btnColor="blue">
               <input name="title" required placeholder="عنوان التعليمات" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تفاصيل ونص التعليمات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <EmployeeSelector selectedIds={targetInstEmployees} onChange={setTargetInstEmployees} />
            </BasicModal>
         )}
         {showCircForm && (
            <BasicModal title="إضافة تعميم جديد" icon={<Megaphone className="w-5 h-5 text-amber-400"/>} onClose={() => setShowCircForm(false)} onSubmit={handleAddCircular} btnColor="amber">
               <input name="title" required placeholder="موضوع التعميم" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input name="source" required placeholder="الجهة المصدرة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="date" name="date" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none mb-4" />
               <EmployeeSelector selectedIds={targetCircEmployees} onChange={setTargetCircEmployees} />
            </BasicModal>
         )}
         {showFormModal && (
            <BasicModal title="إضافة استمارة جديدة" icon={<ClipboardList className="w-5 h-5 text-indigo-400"/>} onClose={() => setShowFormModal(false)} onSubmit={handleAddForm} btnColor="indigo">
               <input name="title" required placeholder="عنوان الاستمارة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="وصف وتفاصيل الحقول المطلوبة..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <EmployeeSelector selectedIds={targetFormEmployees} onChange={setTargetFormEmployees} />
            </BasicModal>
         )}
         {showCommitteeModal && (
            <BasicModal title="تشكيل لجنة جديدة" icon={<Users className="w-5 h-5 text-emerald-400"/>} onClose={() => setShowCommitteeModal(false)} onSubmit={handleAddCommittee} btnColor="emerald">
               <input name="title" required placeholder="اسم اللجنة (مثال: لجنة المشتريات)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="وصف مهام اللجنة وصلاحياتها..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">أعضاء اللجنة المشمولين:</label>
               <EmployeeSelector selectedIds={targetCommitteeEmployees} onChange={setTargetCommitteeEmployees} />
            </BasicModal>
         )}
         {showCourseModal && (
            <BasicModal title="إضافة دورة تدريبية" icon={<GraduationCap className="w-5 h-5 text-amber-400"/>} onClose={() => setShowCourseModal(false)} onSubmit={handleAddCourse} btnColor="amber">
               <input name="title" required placeholder="اسم الدورة التدريبية" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تفاصيل الدورة، المدة الزمنية، والموقع..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">الموظفون المرشحون للدورة:</label>
               <EmployeeSelector selectedIds={targetCourseEmployees} onChange={setTargetCourseEmployees} />
            </BasicModal>
         )}
         {showMissionModal && (
            <BasicModal title="إضافة أمر إيفاد" icon={<Plane className="w-5 h-5 text-sky-400"/>} onClose={() => setShowMissionModal(false)} onSubmit={handleAddMission} btnColor="sky">
               <input name="title" required placeholder="موضوع الإيفاد وجهته" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تفاصيل الإيفاد، الغرض منه، وتاريخ البدء والانتهاء..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">الموظفون المشمولون بالإيفاد:</label>
               <EmployeeSelector selectedIds={targetMissionEmployees} onChange={setTargetMissionEmployees} />
            </BasicModal>
         )}
         {showLeaveModal && (
            <BasicModal title="إضافة إجازة" icon={<Calendar className="w-5 h-5 text-rose-400"/>} onClose={() => setShowLeaveModal(false)} onSubmit={handleAddLeave} btnColor="rose">
               <input name="title" required placeholder="نوع الإجازة (زمنية، اعتيادية، مرضية...)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تاريخ البدء والانتهاء، والملاحظات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">الموظف المعني بالإجازة:</label>
               <EmployeeSelector selectedIds={targetLeaveEmployees} onChange={setTargetLeaveEmployees} />
            </BasicModal>
         )}
         {showBonusModal && (
            <BasicModal title="تحديث علاوة/عنوان" icon={<TrendingUp className="w-5 h-5 text-fuchsia-400"/>} onClose={() => setShowBonusModal(false)} onSubmit={handleAddBonus} btnColor="fuchsia">
               <input name="title" required placeholder="نوع التحديث (مثال: علاوة سنوية، ترفيع)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تفاصيل التحديث، الرتبة الجديدة، والقرار وتاريخه..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">الموظفون المشمولون:</label>
               <EmployeeSelector selectedIds={targetBonusEmployees} onChange={setTargetBonusEmployees} />
            </BasicModal>
         )}
         {showTimeOffModal && (
            <BasicModal title="تسجيل زمنية" icon={<Clock className="w-5 h-5 text-teal-400"/>} onClose={() => setShowTimeOffModal(false)} onSubmit={handleAddTimeOff} btnColor="teal">
               <input name="title" required placeholder="سبب الزمنية (مثال: مراجعة دائرة، عذر شخصي)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تاريخ ووقت الخروج والعودة..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">الموظف المعني:</label>
               <EmployeeSelector selectedIds={targetTimeOffEmployees} onChange={setTargetTimeOffEmployees} />
            </BasicModal>
         )}
         {showStatForm && (
            <BasicModal title="طلب قرطاسية" icon={<PenTool className="w-5 h-5 text-purple-400"/>} onClose={() => setShowStatForm(false)} onSubmit={handleAddStationery} btnColor="purple">
               <input name="item" required placeholder="المادة المطلوبة (مثال: ورق A4، أقلام)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="number" name="qty" required placeholder="الكمية المطلوبة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
            </BasicModal>
         )}
         {showMailForm.show && (
            <BasicModal title={`تسجيل كتاب ${showMailForm.type}`} icon={<Mail className="w-5 h-5 text-rose-400"/>} onClose={() => { setShowMailForm({show: false, type: 'وارد'}); setMailAttachment(null); }} onSubmit={handleAddMail} btnColor="rose">
               <div className="grid grid-cols-2 md:grid-cols-2 gap-4 mb-4">
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">الجهة المرسلة / المستلمة *</label>
                       <input name="party" required placeholder="الجهة..." className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">موضوع الكتاب *</label>
                       <input name="subject" required placeholder="الموضوع..." className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">رقم الكتاب *</label>
                       <input name="number" required placeholder="رقم الكتاب" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">تاريخ الكتاب *</label>
                       <input type="date" name="date" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">رقم الحفظ / الأضبارة</label>
                       <input name="referenceNumber" placeholder="رقم الحفظ" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">عدد المرفقات</label>
                       <input type="number" min="0" name="attachmentsCount" defaultValue="1" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">درجة السرية / نوع الكتاب</label>
                       <select name="bookType" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="عادي">عادي</option>
                           <option value="عاجل">عاجل</option>
                           <option value="فوري">فوري</option>
                           <option value="سري">سري</option>
                           <option value="سري وشخصي">سري وشخصي</option>
                       </select>
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">التصنيف</label>
                       <select name="category" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="إداري">إداري</option>
                           <option value="مالي">مالي</option>
                           <option value="قانوني">قانوني</option>
                           <option value="فني">فني</option>
                           <option value="متابعة">متابعة</option>
                           <option value="أخرى">أخرى</option>
                       </select>
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">طريقة الإرسال/الاستلام</label>
                       <select name="deliveryMethod" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="معتمد">معتمد</option>
                           <option value="بريد رسمي">بريد رسمي</option>
                           <option value="مناولة باليد">مناولة باليد</option>
                           <option value="بريد إلكتروني">بريد إلكتروني</option>
                       </select>
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">حالة الكتاب</label>
                       <select name="status" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="قيد الإجراء">قيد الإجراء</option>
                           <option value="منجز">منجز</option>
                           <option value="للعلم والحفظ">للعلم والحفظ</option>
                           <option value="يحتاج إجابة">يحتاج إجابة</option>
                       </select>
                   </div>
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">ملاحظات إضافية</label>
                       <textarea name="notes" rows={2} placeholder="أي ملاحظات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
                   </div>
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">سحب سكنر / المرفق (صورة أو PDF)</label>
                       <input type="file" accept="image/jpeg,image/png,application/pdf" capture="environment" onChange={(e) => handleFileUpload(e, setMailAttachment)} className="w-full text-sm font-bold text-slate-500 dark:text-slate-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-black file:bg-rose-500/20 file:text-rose-400 hover:file:bg-rose-500/30" />
                       {mailAttachment && <p className="text-xs text-emerald-500 mt-2 font-bold flex items-center gap-1"><Clock className="w-3 h-3"/> تم إرفاق الملف بنجاح</p>}
                   </div>
               </div>
            </BasicModal>
         )}

         {showForwardForm.show && (
            <BasicModal title="تحويل البريد / إضافة هامش" icon={<Send className="w-5 h-5 text-indigo-400"/>} onClose={() => setShowForwardForm({show: false, mailId: null})} onSubmit={handleForwardMail} btnColor="indigo">
               <div className="mb-4 bg-white/80 dark:bg-[#0a0f1c]/80 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 p-4 max-h-48 overflow-y-auto custom-scrollbar">
                   <label className="block text-xs font-bold text-slate-500 mb-3">اختر الشعب والوحدات للتحويل (يمكن اختيار أكثر من واحدة):</label>
                   {[
                       "الإدارة والحاسبة",
                       "شعبة المتابعة اللوجستية",
                       "شعبة المتابعة المركزية",
                       "شعبة متابعة الغربية وكركوك",
                       "شعبة متابعة الفرات الاوسط",
                       "شعبة متابعة الجنوبية وواسط",
                       "شعبة متابعة النقل الأهلي",
                       "شعبة متابعة الحوضيات",
                       "وحدة تقييم الأداء"
                   ].map(dept => (
                       <label key={dept} className="flex items-center gap-3 mb-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1.5 rounded-lg transition-colors">
                           <input type="checkbox" name="targetDept" value={dept} className="w-4 h-4 text-indigo-600 rounded border-slate-300" />
                           <span className="text-sm font-bold text-slate-800 dark:text-white">{dept}</span>
                       </label>
                   ))}
               </div>
               <textarea name="directive" required rows={3} placeholder="نص الهامش أو التوجيه (مثال: للاطلاع واتخاذ اللازم)..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="flex items-center gap-3 mb-4 bg-indigo-50/50 dark:bg-indigo-900/20 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/50 cursor-pointer hover:bg-indigo-50 dark:hover:bg-indigo-900/40 transition-colors">
                   <input type="checkbox" name="includeSignature" className="w-4 h-4 text-indigo-600 rounded border-indigo-300" />
                   <span className="text-sm font-black text-indigo-700 dark:text-indigo-400">إرفاق توقيع إلكتروني</span>
               </label>
            </BasicModal>
         )}

         {viewMailModal && (
            <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
               <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-2xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60 flex flex-col max-h-[90vh]">
                  <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40">
                      <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><Eye className="w-5 h-5 text-blue-400"/> تفاصيل الكتاب</h3>
                      <button type="button" onClick={() => setViewMailModal(null)} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-2">
                              <p className="text-xs text-slate-400 font-bold mb-1">الموضوع</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.subject}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">النوع</p>
                              <span className={`px-2 py-1 rounded-md text-xs font-black ${viewMailModal.type === 'صادر' ? 'bg-sky-500/20 text-sky-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{viewMailModal.type}</span>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-3">
                              <p className="text-xs text-slate-400 font-bold mb-1">الجهة</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.party || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">رقم الكتاب</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.number}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">تاريخ الكتاب</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.date}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">رقم الحفظ / الأضبارة</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.referenceNumber || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">درجة السرية</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.bookType || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">التصنيف</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.category || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">طريقة الإرسال/الاستلام</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.deliveryMethod || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">عدد المرفقات</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.attachmentsCount || '1'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-2">
                              <p className="text-xs text-slate-400 font-bold mb-1">الحالة</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.status || '-'}</p>
                          </div>
                          {viewMailModal.notes && (
                              <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-3">
                                  <p className="text-xs text-slate-400 font-bold mb-1">الملاحظات</p>
                                  <p className="font-black text-slate-800 dark:text-white whitespace-pre-wrap">{viewMailModal.notes}</p>
                              </div>
                          )}
                      </div>

                      {safeArray(viewMailModal.forwardedTo).length > 0 && (
                          <div className="bg-indigo-500/10 p-5 rounded-2xl border border-indigo-500/20">
                              <h4 className="font-black text-indigo-400 mb-4 flex items-center gap-2"><Send className="w-4 h-4"/> سجل التحويلات والهوامش</h4>
                              <div className="space-y-4">
                                  {safeArray(viewMailModal.forwardedTo).map((f: any, idx: number) => (
                                      <div key={idx} className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-xl border border-indigo-500/20 shadow-sm relative">
                                          <div className="flex justify-between items-start mb-2">
                                              <span className="text-sm font-black text-indigo-600 dark:text-indigo-400">{typeof f === 'string' ? f : f.department}</span>
                                              <span className="text-xs font-bold text-slate-400">{f.timestamp ? formatDateSafe(f.timestamp) : ''}</span>
                                          </div>
                                          {typeof f !== 'string' && f.directive && (
                                              <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mt-2 p-3 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg border border-indigo-100 dark:border-indigo-800/50">&quot;{f.directive}&quot;</p>
                                          )}
                                          {typeof f !== 'string' && f.signature && (
                                              <div className="mt-3 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg border border-indigo-200 dark:border-indigo-800/50 flex flex-col gap-1">
                                                  <span className="text-xs font-black text-indigo-700 dark:text-indigo-400 border-b border-indigo-200 dark:border-indigo-800/50 pb-1 mb-1">مُصادق إلكترونياً</span>
                                                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">بواسطة: {f.signature.name}</span>
                                                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">الصفة: {f.signature.title}</span>
                                                  <span className="text-[10px] text-slate-500 mt-1">{new Date(f.signature.timestamp).toLocaleString('ar-IQ')}</span>
                                              </div>
                                          )}
                                          {typeof f !== 'string' && f.status && (
                                              <div className="mt-3 flex justify-between items-center text-xs font-bold">
                                                  <span className={`px-2 py-1 rounded-md ${f.status === 'منجز' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-amber-500/20 text-amber-500'}`}>{f.status}</span>
                                                  {f.branchNotes && <span className="text-slate-500 dark:text-slate-400 italic">ملاحظة: {f.branchNotes}</span>}
                                              </div>
                                          )}
                                          {typeof f !== 'string' && safeArray(f.assignments).length > 0 && (
                                              <div className="mt-4 bg-purple-500/10 p-4 rounded-xl border border-purple-500/20 shadow-sm">
                                                  <h5 className="text-xs font-black text-purple-400 mb-3 flex items-center gap-1">
                                                      <Eye className="w-3 h-3"/> إحالات الموظفين الداخلية
                                                  </h5>
                                                  <div className="space-y-3">
                                                      {safeArray(f.assignments).map((assignment: any, aIdx: number) => (
                                                          <div key={aIdx} className="bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-lg border border-purple-500/10">
                                                              <div className="flex justify-between items-center mb-2">
                                                                  <p className="font-bold text-slate-800 dark:text-white text-xs">{assignment.assignedToName} <span className="text-[10px] text-slate-500">({assignment.assignedToRole})</span></p>
                                                                  <span className={`px-2 py-0.5 rounded text-[10px] font-black ${assignment.status === 'منجز' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-amber-500/20 text-amber-500'}`}>
                                                                      {assignment.status}
                                                                  </span>
                                                              </div>
                                                              <p className="text-[11px] text-slate-600 dark:text-slate-400 font-bold bg-purple-50 dark:bg-purple-900/10 p-2 rounded-md mb-1">
                                                                  التوجيه: {assignment.directive}
                                                              </p>
                                                              {assignment.status === 'منجز' && (
                                                                  <div className="bg-emerald-50 dark:bg-emerald-900/10 p-2 rounded-md mt-2">
                                                                      <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">الإجراء: {assignment.actionTaken}</p>
                                                                      <p className="text-[9px] text-slate-500 mt-1 font-mono">{new Date(assignment.completionDate).toLocaleString('ar-IQ')}</p>
                                                                  </div>
                                                              )}
                                                          </div>
                                                      ))}
                                                  </div>
                                              </div>
                                          )}
                                      </div>
                                  ))}
                              </div>
                          </div>
                      )}

                      {viewMailModal.attachment && (
                          <div className="border border-slate-200/50 dark:border-slate-700/50 rounded-2xl overflow-hidden bg-slate-100/50 dark:bg-slate-900/50">
                              <div className="p-3 bg-slate-200/50 dark:bg-slate-800/50 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center">
                                  <span className="font-bold text-sm text-slate-600 dark:text-slate-300">المرفق</span>
                                  <a href={viewMailModal.attachment} download={`attachment_${viewMailModal.number}`} className="text-blue-500 hover:text-blue-600 text-xs font-black flex items-center gap-1"><Download className="w-3 h-3"/> تحميل</a>
                              </div>
                              <div className="p-4 flex justify-center">
                                  {viewMailModal.attachment.startsWith('data:application/pdf') ? (
                                      <iframe src={viewMailModal.attachment} className="w-full h-96 rounded-xl border border-slate-300 dark:border-slate-700"></iframe>
                                  ) : (
                                      <img src={viewMailModal.attachment} alt="المرفق" className="max-w-full rounded-xl shadow-lg border border-slate-300 dark:border-slate-700 max-h-96 object-contain" />
                                  )}
                              </div>
                          </div>
                      )}
                  </div>
               </div>
            </div>
         )}
      </AnimatePresence>

    </DashboardLayout>
  );
}

function InquiriesTracker({ inquiries, onAdd, onDelete, displayFullName, resolveUserName }: { inquiries: any[], onAdd: () => void, onDelete: (id: string) => void, displayFullName: string, resolveUserName: (s: string) => string }) {
    const [filterType, setFilterType] = useState<'all' | 'daily' | 'weekly' | 'monthly' | 'custom'>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | 'نعم' | 'لا'>('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [isExporting, setIsExporting] = useState(false);
    const [viewQR, setViewQR] = useState<any>(null);
    const [viewNotes, setViewNotes] = useState<any>(null);
    const [replyText, setReplyText] = useState('');
    const [editInquiry, setEditInquiry] = useState<any>(null);
    const [viewImage, setViewImage] = useState<string | null>(null);
    const [isUploadingEdit, setIsUploadingEdit] = useState(false);
    const [destinationFilter, setDestinationFilter] = useState('all');
    const uniqueDestinations = Array.from(new Set(inquiries.map(item => item.destination))).filter(Boolean);

    const openNotes = async (m: any) => {
        setViewNotes(m);
        if (m.hasUnreadNotes) {
            try {
                await updateDoc(doc(db, 'admin_inquiries', m.id), { hasUnreadNotes: false });
            } catch(e) {}
        }
    };

    const handleReply = async () => {
        if (!replyText.trim()) return;
        try {
            const newNote = {
                text: replyText.trim(),
                timestamp: new Date().toISOString(),
                addedBy: 'موظف الاستعلامات'
            };
            const docRef = doc(db, 'admin_inquiries', viewNotes.id);
            await updateDoc(docRef, {
                externalNotes: arrayUnion(newNote)
            });
            setViewNotes((prev: any) => ({
                ...prev,
                externalNotes: [...(prev.externalNotes || []), newNote]
            }));
            setReplyText('');
        } catch (err) {
            globalShowAlert("حدث خطأ أثناء إرسال الرد.", "error");
        }
    };

    const closeChat = async () => {
        globalShowConfirm("هل أنت متأكد من إغلاق المحادثة؟ لا يمكن للمراجع إضافة المزيد من الملاحظات.", async () => {
            try {
                await updateDoc(doc(db, 'admin_inquiries', viewNotes.id), { chatClosed: true });
                setViewNotes((prev: any) => ({ ...prev, chatClosed: true }));
            } catch (err) {
                globalShowAlert("حدث خطأ.", "error");
            }
        });
    };

    const handleEditSubmit = async (e: any) => {
        e.preventDefault();
        setIsUploadingEdit(true);
        try {
            const form = e.currentTarget;
            const newStatus = form.elements.namedItem('actionTakenInput').value;
            
            let imageUrl = editInquiry.visitorIdImage || '';
            const rawFile = (form.elements.namedItem('visitorIdImage') as HTMLInputElement)?.files?.[0];
            if (rawFile) {
                imageUrl = await compressImageAsBase64(rawFile);
            }

            const updates: any = {
                visitorName: form.elements.namedItem('visitorName').value,
                visitorIdType: (form.elements.namedItem('visitorIdType') as HTMLSelectElement)?.value || 'هوية موحدة',
                visitorId: form.elements.namedItem('visitorId').value || '',
                visitorIdImage: imageUrl,
                visitorPhone: form.elements.namedItem('visitorPhone').value,
                destination: form.elements.namedItem('destination').value,
                detailedDestination: form.elements.namedItem('detailedDestination')?.value || '',
                purpose: form.elements.namedItem('purpose').value,
                notes: form.elements.namedItem('notes').value,
            };
            if (newStatus !== editInquiry.actionTaken) {
                updates.actionTaken = newStatus;
                if (newStatus === 'نعم') {
                    updates.actionTakenBy = displayFullName;
                    updates.actionTakenDate = new Date().toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' });
                    updates.actionTakenTimestamp = Date.now();
                } else {
                    updates.actionTakenBy = '';
                    updates.actionTakenDate = '';
                }
            }
            await updateDoc(doc(db, 'admin_inquiries', editInquiry.id), updates);
            setEditInquiry(null);
            globalShowAlert("تم التعديل بنجاح", "success");
        } catch(err: any) { 
            console.error(err);
            globalShowAlert("خطأ في التعديل: " + (err?.message || String(err)), "error"); 
        }
        setIsUploadingEdit(false);
    };

    const filteredInquiries = inquiries.filter(item => {
        if (statusFilter !== 'all' && item.actionTaken !== statusFilter) return false;
        if (destinationFilter !== 'all' && item.destination !== destinationFilter) return false;

        if (!item.date) return true;
        const itemDate = new Date(item.date);
        const today = new Date();
        today.setHours(0,0,0,0);
        
        if (filterType === 'daily') {
            const d = new Date(itemDate); d.setHours(0,0,0,0);
            return d.getTime() === today.getTime();
        } else if (filterType === 'weekly') {
            const lastWeek = new Date(today); lastWeek.setDate(today.getDate() - 7);
            return itemDate >= lastWeek && itemDate <= new Date();
        } else if (filterType === 'monthly') {
            const lastMonth = new Date(today); lastMonth.setMonth(today.getMonth() - 1);
            return itemDate >= lastMonth && itemDate <= new Date();
        } else if (filterType === 'custom') {
            if (startDate && endDate) {
                const s = new Date(startDate); const e = new Date(endDate); e.setHours(23,59,59,999);
                return itemDate >= s && itemDate <= e;
            }
            return true;
        }
        return true;
    });

    const exportToPDF = async () => {
        setIsExporting(true);
        try {
            const tableElement = document.getElementById('print-table-container');
            if (!tableElement) return;
            
            tableElement.classList.remove('hidden');
            tableElement.style.display = 'block';
            
            const canvas = await html2canvas(tableElement, { scale: 2, useCORS: true });
            
            tableElement.classList.add('hidden');
            tableElement.style.display = 'none';
            
            const imgData = canvas.toDataURL('image/png');
            
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
            
            pdf.addImage(imgData, 'PNG', 0, 10, pdfWidth, pdfHeight);
            pdf.save(`استعلامات_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.pdf`);
        } catch (error) {
            console.error("PDF Export Error", error);
            globalShowAlert("حدث خطأ أثناء تصدير الملف.", "error");
        }
        setIsExporting(false);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300 w-full">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Search className="w-5 h-5 text-indigo-400"/> متابعة الاستعلامات</h3>
                <div className="flex gap-2 flex-wrap">
                    <button onClick={onAdd} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30"><Plus className="w-4 h-4"/> إضافة سجل</button>
                    <button onClick={exportToPDF} disabled={isExporting} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50"><Download className="w-4 h-4"/> {isExporting ? 'جاري التصدير...' : 'تصدير PDF'}</button>
                </div>
            </div>
            
            <div className="flex flex-col xl:flex-row gap-4 mb-4">
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex-1">
                    <button onClick={() => setFilterType('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    <button onClick={() => setFilterType('daily')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'daily' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>اليومي</button>
                    <button onClick={() => setFilterType('weekly')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'weekly' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الأسبوعي</button>
                    <button onClick={() => setFilterType('monthly')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'monthly' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الشهري</button>
                    <button onClick={() => setFilterType('custom')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'custom' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>مخصص</button>
                    
                    {filterType === 'custom' && (
                        <div className="flex items-center gap-2 ml-4 mt-2 sm:mt-0">
                            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-white outline-none" />
                            <span className="text-slate-500 font-bold text-xs">إلى</span>
                            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-white outline-none" />
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">حالة الإجراء:</span>
                    <button onClick={() => setStatusFilter('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    <button onClick={() => setStatusFilter('نعم')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'نعم' ? 'bg-emerald-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>إجراء كامل</button>
                    <button onClick={() => setStatusFilter('لا')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'لا' ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>غير كامل</button>
                </div>
                
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">الجهة:</span>
                    <select value={destinationFilter} onChange={(e) => setDestinationFilter(e.target.value)} className="px-4 py-2 rounded-xl text-xs font-black bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 outline-none w-48">
                        <option value="all">الكل</option>
                        {uniqueDestinations.map((dest: any) => <option key={dest} value={dest}>{dest}</option>)}
                    </select>
                </div>
            </div>

            <div id="inquiries-table-container" className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a0f1c] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
                <div className="text-center mb-4 hidden print:block" style={{ display: isExporting ? 'block' : 'none' }}>
                    <h2 className="text-xl font-black text-slate-800 dark:text-white">جدول الاستعلامات والمراجعين</h2>
                    <p className="text-sm font-bold text-slate-500 mb-2">وزارة النفط - شركة توزيع المنتجات النفطية</p>
                    <p className="text-sm font-bold text-indigo-500">
                        {filterType === 'all' ? 'جميع السجلات' : filterType === 'daily' ? 'سجلات اليوم' : filterType === 'weekly' ? 'سجلات الأسبوع' : filterType === 'monthly' ? 'سجلات الشهر' : `من ${startDate} إلى ${endDate}`}
                        {statusFilter === 'نعم' ? ' (تم الإجراء)' : statusFilter === 'لا' ? ' (لم يتم الإجراء)' : ''}
                    </p>
                </div>
                <table className="w-full text-right text-sm block lg:table">
                <thead className="hidden lg:table-header-group bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400"><tr><th className="p-4 font-black">الاسم</th><th className="p-4 font-black">رقم الهوية</th><th className="p-4 font-black" data-html2canvas-ignore="true">صورة الهوية</th><th className="p-4 font-black">رقم الهاتف</th><th className="p-4 font-black">الجهة</th><th className="p-4 font-black">الهدف من المراجعة</th><th className="p-4 font-black">تاريخ المراجعة</th><th className="p-4 font-black">المدخل</th><th className="p-4 font-black">الإجراء</th><th className="p-4 font-black lg:max-w-[150px]">ملاحظات</th>{!isExporting && <th className="p-4 font-black text-center" data-html2canvas-ignore="true">إدارة</th>}</tr></thead>
                <tbody className="block lg:table-row-group text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                    {filteredInquiries.length === 0 ? (
                        <tr className="block lg:table-row"><td colSpan={10} className="block lg:table-cell p-8 text-center text-slate-400">لا توجد سجلات مطابقة.</td></tr>
                    ) : filteredInquiries.map((m, i) => (
                        <tr key={m.id || i} className="block lg:table-row hover:bg-slate-50/50 dark:hover:bg-slate-800/50 border border-slate-200 dark:border-slate-700 lg:border-none mb-4 lg:mb-0 rounded-2xl lg:rounded-none p-4 lg:p-0 bg-white/40 dark:bg-[#0a0f1c]/40 lg:bg-transparent">
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الاسم:</span>
                                <div className="font-bold">{m.visitorName}</div>
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">رقم الهوية:</span>
                                {m.visitorId ? <div className="text-xs text-slate-600 dark:text-slate-300 font-mono" dir="ltr">{m.visitorId}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none" data-html2canvas-ignore="true">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">صورة الهوية:</span>
                                {m.visitorIdImage ? <button onClick={(e) => { e.preventDefault(); setViewImage(m.visitorIdImage); }} className="text-xs text-indigo-500 hover:underline flex items-center lg:justify-start justify-end gap-1"><Eye className="w-3 h-3"/> عرض</button> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">رقم الهاتف:</span>
                                {m.visitorPhone ? <div className="text-sm text-slate-600 dark:text-slate-300 font-mono" dir="ltr">{m.visitorPhone}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الجهة:</span>
                                {m.destination}{m.detailedDestination ? ` - ${m.detailedDestination}` : ''}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الهدف من المراجعة:</span>
                                {m.purpose || '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none text-indigo-500" dir="ltr">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1 text-right">تاريخ المراجعة:</span>
                                {m.date}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">المدخل:</span>
                                {m.createdBy ? <div className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center lg:justify-start justify-end gap-1"><User className="w-3 h-3"/> {resolveUserName(m.createdBy)}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-2">الإجراء:</span>
                                <span className={`px-2 py-1 rounded-md text-[10px] ${m.actionTaken === 'نعم' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-rose-500/20 text-rose-500'}`}>{m.actionTaken}</span>
                                {m.actionTaken === 'نعم' && m.actionTakenBy && (
                                    <div className="text-[10px] text-slate-500 mt-2 lg:mt-1 font-bold">بواسطة: {resolveUserName(m.actionTakenBy)}</div>
                                )}
                                {m.actionTaken === 'نعم' && m.actionTakenDate && (
                                    <div className="text-[10px] text-indigo-500 mt-1 font-bold" dir="ltr">{m.actionTakenDate}</div>
                                )}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none lg:max-w-[200px] lg:truncate" title={m.notes}>
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">ملاحظات:</span>
                                {m.notes || '-'}
                            </td>
                            {!isExporting && <td className="block lg:table-cell p-3 lg:p-4" data-html2canvas-ignore="true">
                                <span className="lg:hidden font-black text-indigo-500 block mb-2">إدارة السجل:</span>
                                <div className="flex items-center lg:justify-center justify-start gap-2">
                                    <button onClick={() => setViewQR(m)} className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl hover:bg-indigo-600 hover:text-white" title="توليد QR Code"><QrCode className="w-4 h-4"/></button>
                                    <button onClick={() => openNotes(m)} className="p-2 bg-amber-500/20 text-amber-500 rounded-xl hover:bg-amber-600 hover:text-white relative" title="الملاحظات الخارجية">
                                        <MessageSquare className="w-4 h-4"/>
                                        {m.hasUnreadNotes && <span className="absolute -top-1 -right-1 flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span></span>}
                                    </button>
                                    {m.actionTaken === 'لا' && <button onClick={() => setEditInquiry(m)} className="p-2 bg-teal-500/20 text-teal-500 rounded-xl hover:bg-teal-600 hover:text-white" title="تعديل"><PenTool className="w-4 h-4"/></button>}
                                    <button onClick={() => onDelete(m.id)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white" title="حذف"><Trash2 className="w-4 h-4"/></button>
                                </div>
                            </td>}
                        </tr>
                    ))}
                </tbody>
                </table>
            </div>

            {/* Hidden Print Container */}
            <div id="print-table-container" className="hidden fixed top-0 left-0 w-[1200px] z-[-50] bg-white text-black p-8" dir="rtl" style={{ fontFamily: "Arial, sans-serif" }}>
                <div className="text-center mb-6 border-b-2 border-black pb-4">
                    <h2 className="text-xl font-bold mb-1">وزارة النفط / شركة توزيع المنتجات النفطية</h2>
                    <h3 className="text-lg font-bold mb-1">قسم التنسيق والمتابعة المركزي</h3>
                    <h3 className="text-lg font-bold mb-1">سجل بالمراجعين في الاستعلامات</h3>
                    <p className="text-md font-bold mt-2">
                        تاريخ ({new Date().toLocaleDateString('ar-IQ')})
                    </p>
                    <p className="text-md font-bold mt-1">
                        للفترة: {filterType === 'all' ? 'جميع السجلات' : filterType === 'daily' ? 'سجلات اليوم' : filterType === 'weekly' ? 'سجلات الأسبوع' : filterType === 'monthly' ? 'سجلات الشهر' : `من ${startDate} إلى ${endDate}`}
                        {statusFilter === 'نعم' ? ' (تم الإجراء)' : statusFilter === 'لا' ? ' (لم يتم الإجراء)' : ''}
                    </p>
                </div>
                <table className="w-full text-right text-sm border-collapse border border-black">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-3 border border-black font-bold">الاسم</th>
                            <th className="p-3 border border-black font-bold">رقم الهوية</th>
                            <th className="p-3 border border-black font-bold">رقم الهاتف</th>
                            <th className="p-3 border border-black font-bold">الجهة</th>
                            <th className="p-3 border border-black font-bold">الهدف من المراجعة</th>
                            <th className="p-3 border border-black font-bold">تاريخ المراجعة</th>
                            <th className="p-3 border border-black font-bold">المدخل</th>
                            <th className="p-3 border border-black font-bold">الإجراء</th>
                            <th className="p-3 border border-black font-bold">ملاحظات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredInquiries.length === 0 ? (
                            <tr><td colSpan={8} className="p-4 text-center border border-black font-bold">لا توجد سجلات مطابقة.</td></tr>
                        ) : filteredInquiries.map((m, i) => (
                            <tr key={m.id || i}>
                                <td className="p-3 border border-black font-bold">{m.visitorName}</td>
                                <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorId || '-'}</td>
                                <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorPhone || '-'}</td>
                                <td className="p-3 border border-black">{m.destination}{m.detailedDestination ? ` - ${m.detailedDestination}` : ''}</td>
                                <td className="p-3 border border-black">{m.purpose || '-'}</td>
                                <td className="p-3 border border-black" dir="ltr">{m.date}</td>
                                <td className="p-3 border border-black">{resolveUserName(m.createdBy)}</td>
                                <td className="p-3 border border-black">
                                    {m.actionTaken}
                                    {m.actionTaken === 'نعم' && m.actionTakenBy && ` (بواسطة: ${resolveUserName(m.actionTakenBy)})`}
                                </td>
                                <td className="p-3 border border-black">{m.notes || '-'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {editInquiry && (
                <BasicModal title="تعديل السجل" icon={<PenTool className="w-5 h-5 text-teal-400"/>} onClose={() => setEditInquiry(null)} onSubmit={handleEditSubmit} btnColor="teal">
                   <SmartInput name="visitorName" required defaultValue={editInquiry.visitorName} placeholder="اسم المراجع" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.visitorName)))} />
                   <div className="flex gap-4 mb-4">
                       <select name="visitorIdType" defaultValue={editInquiry.visitorIdType || 'هوية موحدة'} className="w-1/3 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer">
                          <option value="هوية موحدة">هوية موحدة</option>
                          <option value="هوية موظف">هوية موظف</option>
                       </select>
                       <SmartInput name="visitorId" defaultValue={editInquiry.visitorId || ''} placeholder="رقم الهوية (اختياري)" className="flex-1 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" options={Array.from(new Set(inquiries.map(i => i.visitorId)))} />
                   </div>
                   <SmartInput name="visitorPhone" required type="tel" defaultValue={editInquiry.visitorPhone} placeholder="رقم الهاتف" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" dir="ltr" options={Array.from(new Set(inquiries.map(i => i.visitorPhone)))} />
                   <select name="destination" required defaultValue={editInquiry.destination} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 cursor-pointer">
                      <option value="هيأة الشؤون القانونية">هيأة الشؤون القانونية</option>
                      <option value="هيأة الشؤون المالية">هيأة الشؤون المالية</option>
                      <option value="هيأة التجهيز">هيأة التجهيز</option>
                      <option value="هيأة الدراسات">هيأة الدراسات</option>
                      <option value="هيأة ادارة وتنمية البشرية">هيأة ادارة وتنمية البشرية</option>
                      <option value="هيأة المواد">هيأة المواد</option>
                      <option value="قسم البحوث المركزي">قسم البحوث المركزي</option>
                      <option value="قسم البيئة المركزي">قسم البيئة المركزي</option>
                      <option value="قسم الخدمات">قسم الخدمات</option>
                      <option value="قسم التنسيق والمتابعة المركزي">قسم التنسيق والمتابعة المركزي</option>
                      <option value="قسم المطابقة المركزي">قسم المطابقة المركزي</option>
                      <option value="مكتب المدير العام">مكتب المدير العام</option>
                      <option value="مكتب المعاون الاول">مكتب المعاون الاول</option>
                      <option value="مكتب المعاون الثاني">مكتب المعاون الثاني</option>
                   </select>
                   <SmartInput name="detailedDestination" defaultValue={editInquiry.detailedDestination} placeholder="الجهة التفصيلية (قسم / شعبة / وحدة)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.detailedDestination)))} />
                   <textarea name="purpose" required defaultValue={editInquiry.purpose} placeholder="الهدف من المراجعة" className="w-full h-20 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 resize-none" />
                   <textarea name="notes" defaultValue={editInquiry.notes} placeholder="ملاحظات (اختياري)" className="w-full h-20 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 resize-none" />
                   
                   <div className="mb-4">
                       <label className="block text-xs font-bold text-slate-500 mb-1">صورة الهوية (اختياري)</label>
                       {editInquiry.visitorIdImage && (
                           <button onClick={(e) => { e.preventDefault(); setViewImage(editInquiry.visitorIdImage); }} className="text-xs text-indigo-500 hover:underline mb-2 flex items-center gap-1"><Eye className="w-3 h-3"/> عرض الصورة الحالية</button>
                       )}
                       <input type="file" name="visitorIdImage" accept="image/*" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100" />
                   </div>
                   
                   {editInquiry.actionTaken !== 'نعم' && (
                       <>
                           <label className="block text-sm font-black text-slate-800 dark:text-white mb-2">تحديث حالة الإجراء:</label>
                           <div className="flex gap-6 mb-4 bg-slate-50 dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                               <label className="flex items-center gap-2 cursor-pointer">
                                   <input type="radio" name="actionTakenInput" value="نعم" defaultChecked={editInquiry.actionTaken === 'نعم'} className="w-5 h-5 text-indigo-600 focus:ring-indigo-500 border-gray-300" />
                                   <span className="text-sm font-bold text-slate-700 dark:text-slate-300">تم الإجراء</span>
                               </label>
                               <label className="flex items-center gap-2 cursor-pointer">
                                   <input type="radio" name="actionTakenInput" value="لا" defaultChecked={editInquiry.actionTaken === 'لا'} className="w-5 h-5 text-indigo-600 focus:ring-indigo-500 border-gray-300" />
                                   <span className="text-sm font-bold text-slate-700 dark:text-slate-300">قيد الإجراء</span>
                               </label>
                           </div>
                       </>
                   )}
                   {editInquiry.actionTaken === 'نعم' && (
                       <input type="hidden" name="actionTakenInput" value="نعم" />
                   )}
                   {isUploadingEdit && <p className="text-sm font-bold text-teal-500 mt-2">جاري التعديل ورفع البيانات...</p>}
                </BasicModal>
            )}

            <AnimatePresence>
                {viewQR && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                        <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-sm overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><QrCode className="w-5 h-5 text-indigo-500"/> QR Code للمراجع</h3>
                                <button onClick={() => setViewQR(null)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="p-6 flex flex-col items-center justify-center space-y-4">
                                <p className="text-sm font-bold text-slate-600 dark:text-slate-300 text-center">قم بمسح الرمز التالي بواسطة الهاتف لتتبع المعاملة وإضافة ملاحظات خارجية.</p>
                                <div className="bg-white p-4 rounded-2xl shadow-lg border border-slate-200" id={`qr-container-${viewQR.id}`}>
                                    <QRCodeSVG value={`${window.location.origin}/track/${viewQR.id}`} size={200} level="H" />
                                </div>
                                <p className="text-xs font-black text-slate-500 dark:text-slate-400 text-center w-full break-all" dir="ltr">{`${window.location.origin}/track/${viewQR.id}`}</p>
                                
                                <button onClick={() => {
                                    const svgEl = document.querySelector(`#qr-container-${viewQR.id} svg`);
                                    if (svgEl) {
                                        const svgData = new XMLSerializer().serializeToString(svgEl);
                                        const canvasEl = document.createElement("canvas");
                                        const ctx = canvasEl.getContext("2d");
                                        const img = new Image();
                                        img.onload = async () => {
                                            canvasEl.width = img.width + 40;
                                            canvasEl.height = img.height + 40;
                                            if (ctx) {
                                                ctx.fillStyle = "white";
                                                ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
                                                ctx.drawImage(img, 20, 20);
                                            }
                                            const pngFile = canvasEl.toDataURL("image/png");
                                            
                                            try {
                                                const res = await fetch(pngFile);
                                                const blob = await res.blob();
                                                const file = new File([blob], `QR_${viewQR.visitorName}.png`, { type: 'image/png' });
                                                
                                                if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                                                    await navigator.share({
                                                        files: [file],
                                                        title: 'مشاركة QR Code',
                                                    });
                                                    return;
                                                }
                                            } catch (err) {
                                                console.error("Web Share API failed", err);
                                            }
                                            
                                            const downloadLink = document.createElement("a");
                                            downloadLink.download = `QR_${viewQR.visitorName}.png`;
                                            downloadLink.href = pngFile;
                                            downloadLink.click();
                                        };
                                        img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
                                    }
                                }} className="w-full h-12 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex justify-center items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all mt-4"><Download className="w-4 h-4"/> مشاركة / حفظ الصورة</button>
                                <p className="text-[10px] text-slate-400 text-center">في حال استخدام الآيفون، سيتم فتح نافذة المشاركة لحفظ الصورة أو إرسالها.</p>
                            </div>
                        </div>
                    </div>
                )}

                {viewNotes && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                        <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-lg overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><MessageSquare className="w-5 h-5 text-amber-500"/> الملاحظات الخارجية</h3>
                                <div className="flex gap-2">
                                    {!viewNotes.chatClosed && <button onClick={closeChat} className="px-3 py-1 bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white rounded-lg text-xs font-bold transition-all">إغلاق المحادثة</button>}
                                    <button onClick={() => setViewNotes(null)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                </div>
                            </div>
                            <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                                {!viewNotes.externalNotes || viewNotes.externalNotes.length === 0 ? (
                                    <div className="text-center p-6 bg-slate-100/50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                        <p className="text-sm font-bold text-slate-500 dark:text-slate-400">لا توجد ملاحظات خارجية حتى الآن لهذه المعاملة.</p>
                                    </div>
                                ) : (
                                    viewNotes.externalNotes.map((note: any, index: number) => (
                                        <div key={index} className={`p-4 rounded-2xl border shadow-sm relative ${note.addedBy === 'المراجع (عبر QR)' ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 ml-8' : 'bg-indigo-50/50 dark:bg-indigo-900/20 border-indigo-100 dark:border-indigo-800/50 mr-8'}`}>
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200 leading-relaxed pr-2">{note.text}</p>
                                            <div className="mt-2 text-left flex justify-between items-center">
                                                <span className={`text-[10px] font-bold ${note.addedBy === 'المراجع (عبر QR)' ? 'text-slate-500' : 'text-indigo-500'}`}>{note.addedBy || 'غير معروف'}</span>
                                                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg" dir="ltr">{new Date(note.timestamp).toLocaleString('ar-IQ')}</span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                            {!(viewNotes.chatClosed || (viewNotes.actionTaken === 'نعم' && viewNotes.actionTakenTimestamp && (Date.now() - viewNotes.actionTakenTimestamp > 24 * 60 * 60 * 1000))) ? (
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a0f1c]/50 flex gap-2">
                                    <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="اكتب ردك هنا..." className="flex-1 h-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 text-sm font-bold focus:outline-none" onKeyDown={(e) => e.key === 'Enter' && handleReply()} />
                                    <button onClick={handleReply} className="px-6 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex justify-center items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all"><Send className="w-4 h-4"/></button>
                                </div>
                            ) : (
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-800 text-center">
                                    <p className="text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
                                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                                        {(viewNotes.actionTaken === 'نعم' && viewNotes.actionTakenTimestamp && (Date.now() - viewNotes.actionTakenTimestamp > 24 * 60 * 60 * 1000)) ? 'تم الاجراء ولا يحتاج للمتابعة والمحادثة' : 'تم إغلاق المحادثة'}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </AnimatePresence>

            {/* Image Viewer Modal */}
            <AnimatePresence>
                {viewImage && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
                        onClick={() => setViewImage(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.95 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0.95 }}
                            className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center justify-center"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setViewImage(null)}
                                className="absolute -top-12 right-0 bg-white/10 hover:bg-white/20 text-white rounded-full p-2 backdrop-blur-sm transition-all"
                            >
                                <X className="w-6 h-6" />
                            </button>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={viewImage} alt="صورة الهوية" className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl" />
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function BasicModal({ title, icon, onClose, onSubmit, btnColor, children }: any) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
         <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-md overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40"><h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">{icon} {title}</h3><button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
            <form onSubmit={onSubmit} className="p-6">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
                  <button type="button" onClick={onClose} className="px-5 py-2.5 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button>
                  <button type="submit" className={`px-5 py-2.5 bg-${btnColor}-600 text-slate-800 dark:text-white font-black rounded-xl shadow-lg shadow-${btnColor}-500/30 hover:bg-${btnColor}-500 transition-all`}>حفظ البيانات</button>
               </div>
            </form>
         </div>
      </div>
   )
}

function HomeCard({ id, title, icon, bg, borderC }: any) {
  return (
    <Link href={`/departments/admin?tab=${id}`}>
      <div className={`group relative ${bg} backdrop-blur-xl p-5 sm:p-6 rounded-[2rem] border ${borderC} shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_15px_40px_rgba(6,182,212,0.15)] overflow-hidden text-center flex flex-col items-center h-full`}>
         <div className={`absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900`}></div>
         <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className="p-4 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 border border-slate-200 dark:border-slate-700 shadow-xl group-hover:scale-110 transition-transform duration-300">{icon}</div>
            <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white leading-snug drop-shadow-md">{title}</h3>
         </div>
      </div>
    </Link>
  );
}

export default function AdminPage() {
  return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]" />}><AdminContent /></Suspense>;
}

function MailTrackingDashboard({ mail }: { mail: any[] }) {
    const forwardedMails = mail.filter(m => m.forwardedTo && Array.isArray(m.forwardedTo) && m.forwardedTo.length > 0);
    
    let totalForwards = 0;
    let completedForwards = 0;
    
    forwardedMails.forEach(m => {
        m.forwardedTo.forEach((f: any) => {
            totalForwards++;
            if (f.status === 'منجز') completedForwards++;
        });
    });
    
    const pendingForwards = totalForwards - completedForwards;

    return (
        <div className="space-y-6 animate-in fade-in duration-300 w-full">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Clock className="w-6 h-6 text-indigo-400"/> لوحة متابعة إنجاز البريد</h3>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
                <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center"><Send className="w-6 h-6 text-indigo-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي التحويلات</p>
                        <p className="text-2xl font-black text-slate-800 dark:text-white">{totalForwards}</p>
                    </div>
                </div>
                <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center"><CheckCircle className="w-6 h-6 text-emerald-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">التحويلات المنجزة</p>
                        <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{completedForwards}</p>
                    </div>
                </div>
                <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl bg-amber-500/10 flex items-center justify-center"><Clock className="w-6 h-6 text-amber-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">التحويلات قيد الإنجاز</p>
                        <p className="text-2xl font-black text-amber-600 dark:text-amber-400">{pendingForwards}</p>
                    </div>
                </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a0f1c] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
                <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400">
                        <tr>
                            <th className="p-4 font-black">رقم وتاريخ الكتاب</th>
                            <th className="p-4 font-black">الجهة / الموضوع</th>
                            <th className="p-4 font-black">تفاصيل الإنجاز لدى الشعب</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                        {forwardedMails.length === 0 ? (
                            <tr><td colSpan={3} className="p-8 text-center text-slate-400">لا يوجد بريد محول حالياً.</td></tr>
                        ) : forwardedMails.map((m, i) => (
                            <tr key={m.id || i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 align-top">
                                <td className="p-4">
                                    <div className="font-mono text-indigo-600 dark:text-indigo-400 mb-1">{m.number}</div>
                                    <div className="text-xs text-slate-500">{m.date}</div>
                                </td>
                                <td className="p-4">
                                    <div className="font-black text-slate-800 dark:text-white mb-1">{m.party || '-'}</div>
                                    <div className="text-xs text-slate-500 max-w-[200px] truncate" title={m.subject}>{m.subject}</div>
                                </td>
                                <td className="p-4">
                                    <div className="flex flex-col gap-2">
                                        {m.forwardedTo.map((f: any, idx: number) => {
                                            const deptName = typeof f === 'string' ? f : f.department;
                                            const isCompleted = f.status === 'منجز';
                                            return (
                                                <div key={idx} className={`p-3 rounded-xl border ${isCompleted ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-900/10 dark:border-emerald-800/30' : 'bg-amber-50/50 border-amber-200 dark:bg-amber-900/10 dark:border-amber-800/30'}`}>
                                                    <div className="flex justify-between items-start mb-2">
                                                        <span className="font-black text-sm text-slate-800 dark:text-white">{deptName}</span>
                                                        <span className={`px-2 py-1 rounded-md text-[10px] flex items-center gap-1 ${isCompleted ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'}`}>
                                                            {isCompleted ? <CheckCircle className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                                            {isCompleted ? 'منجز' : 'قيد الإنجاز'}
                                                        </span>
                                                    </div>
                                                    {isCompleted && (
                                                        <div className="text-xs space-y-1 mt-2 pt-2 border-t border-emerald-200/50 dark:border-emerald-800/50">
                                                            {f.replyNumber && <p className="text-slate-600 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">كتاب الرد:</span> {f.replyNumber}</p>}
                                                            {f.completionNote && <p className="text-slate-600 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">الملاحظات:</span> {f.completionNote}</p>}
                                                            {f.completionDate && <p className="text-[10px] text-slate-400 font-mono mt-1">{new Date(f.completionDate).toLocaleString('ar-IQ')}</p>}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}