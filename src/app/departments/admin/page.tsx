"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import React, { useState, useEffect, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import UnifiedHomeCard from '@/components/HomeCard';
import BranchMailbox from '@/components/BranchMailbox';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import { db, storage } from '@/lib/firebase';
import { collection, addDoc, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc, serverTimestamp, where, arrayUnion } from 'firebase/firestore';
import { ref, uploadBytes, uploadString, getDownloadURL } from 'firebase/storage';
import { Briefcase, Cpu, BookOpen, Megaphone, PenTool, Mail, ClipboardList, Plus, X, Search, Clock, FileText, Trash2, Send, Eye, Download, CheckCircle, QrCode, MessageSquare, User, Fingerprint, Archive, Radio, Table2, Users, GraduationCap, TrendingUp, Plane, Calendar, Lightbulb, Award, Printer, Activity, Sun, Edit2, Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import StaffTable from '@/components/StaffTable';
import EmployeeProfileTabs from '@/components/EmployeeProfileTabs';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import CentralMorningStatusDashboard from '@/components/CentralMorningStatusDashboard';
import DivisionMorningStatusSection from '@/components/DivisionMorningStatusSection';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';
import DepartmentActivityLogsTab from '@/components/DepartmentActivityLogsTab';
import CentralArchiveUnitTab from '@/components/CentralArchiveUnitTab';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import PartyAutocompleteInput from '@/components/PartyAutocompleteInput';
import { registerKnownParty } from '@/lib/knownParties';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

import { QRCodeSVG } from 'qrcode.react';
import { logActivity } from '@/lib/activityLog';
import { compressDocumentScan, compressAvatarFile } from '@/lib/imageCompression';
import { isSupervisoryRole, isProgrammerRole, isDivisionSupervisory, isTopDepartmentLeadership } from '@/lib/departments';
import { sanitizeUserRoleAndPermissions, isNameMatch, syncStaffMemberChange } from '@/lib/syncEngine';
import { getUnitManagerFromRoster, readStaffCache, buildQualityStaffRoster, listenQualityStaffRoster, isStaffContract, isStaffDeputedOutside, isStaffLongLeave, saveStaffOverrideToHubAndStorage } from '@/lib/qualityRoster';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const formatDateSafe = (date: any) => { if (!date) return '-'; const d = date.toDate ? date.toDate() : new Date(date); return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ'); };

const compressImageAsBase64 = async (file: File): Promise<string> => {
    return compressAvatarFile(file);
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
  const [showMailForm, setShowMailForm] = useState<{show: boolean, type: 'وارد' | 'صادر'}>({show: false, type: 'وارد'});
  const [showForwardForm, setShowForwardForm] = useState<{show: boolean, mailId: string | null}>({show: false, mailId: null});
  const [mailAttachment, setMailAttachment] = useState<string | null>(null);
  const [mailPartyInput, setMailPartyInput] = useState('');
  const [viewMailModal, setViewMailModal] = useState<any>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [morningViewMode, setMorningViewMode] = useState<'division' | 'central'>(() => {
    return searchParams.get('mode') === 'division' ? 'division' : 'central';
  });
  const [attendanceViewMode, setAttendanceViewMode] = useState<'morning_status' | 'records'>('morning_status');
  const [cachedStaff, setCachedStaff] = useState<any[]>(() => buildQualityStaffRoster(readStaffCache()));
  const [showFullQualityCadreInFp, setShowFullQualityCadreInFp] = useState(true);
  const [fpCadreSearch, setFpCadreSearch] = useState('');
  const [fpCadreDeptFilter, setFpCadreDeptFilter] = useState('all');
  const [fpCadreStatusFilter, setFpCadreStatusFilter] = useState('all');
  const [fpCadreViewMode, setFpCadreViewMode] = useState<'table' | 'cards'>('table');
  const [editingFpMemberId, setEditingFpMemberId] = useState<string | null>(null);
  const [editingFpValue, setEditingFpValue] = useState<string>('');
  const [savingFpId, setSavingFpId] = useState<string | null>(null);
  const [fingerprintSubView, setFingerprintSubView] = useState<'morning_status' | 'cadre_and_records'>('morning_status');

  useEffect(() => {
    const unsub = listenQualityStaffRoster((canonicalRoster) => {
      if (canonicalRoster && canonicalRoster.length > 0) {
        setCachedStaff(canonicalRoster);
      }
    });
    return () => unsub();
  }, []);

  const fingerprintUnitHead = React.useMemo(() => {
    return getUnitManagerFromRoster('u_fingerprint', 'وحدة البصمة', 'admin', cachedStaff);
  }, [cachedStaff]);

  const fpCadreStats = React.useMemo(() => {
    const total = cachedStaff.length;
    const contracts = cachedStaff.filter(s => isStaffContract(s)).length;
    const permanent = total - contracts;
    const deputed = cachedStaff.filter(s => isStaffDeputedOutside(s)).length;
    const onLeave = cachedStaff.filter(s => isStaffLongLeave(s)).length;
    const withFp = cachedStaff.filter(s => s.fingerprintNumber && String(s.fingerprintNumber).trim() !== '').length;
    const withoutFp = total - withFp;
    return { total, permanent, contracts, deputed, onLeave, withFp, withoutFp };
  }, [cachedStaff]);

  const fpCadreDepartments = React.useMemo(() => {
    return Array.from(new Set(cachedStaff.map(s => s.department).filter(Boolean)));
  }, [cachedStaff]);

  const filteredFpCadre = React.useMemo(() => {
    return cachedStaff.filter(s => {
      if (fpCadreDeptFilter !== 'all' && s.department !== fpCadreDeptFilter) return false;
      if (fpCadreStatusFilter === 'has_fp' && (!s.fingerprintNumber || String(s.fingerprintNumber).trim() === '')) return false;
      if (fpCadreStatusFilter === 'no_fp' && s.fingerprintNumber && String(s.fingerprintNumber).trim() !== '') return false;
      if (fpCadreStatusFilter === 'permanent' && isStaffContract(s)) return false;
      if (fpCadreStatusFilter === 'contracts' && !isStaffContract(s)) return false;
      if (fpCadreSearch.trim()) {
        const q = fpCadreSearch.trim().toLowerCase();
        const match =
          (s.name || '').toLowerCase().includes(q) ||
          (s.jobTitle || '').toLowerCase().includes(q) ||
          (s.position || '').toLowerCase().includes(q) ||
          (s.education || '').toLowerCase().includes(q) ||
          (s.department || '').toLowerCase().includes(q) ||
          (s.unit || '').toLowerCase().includes(q) ||
          String(s.fingerprintNumber || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [cachedStaff, fpCadreDeptFilter, fpCadreStatusFilter, fpCadreSearch]);

  const handleSaveFingerprintNumber = async (staff: any, newFpNum: string) => {
    try {
      const docId = staff.firestoreDocId || staff.id;
      setSavingFpId(docId || staff.name);
      const cleanFp = newFpNum.trim();
      const updatedStaff = {
        ...staff,
        fingerprintNumber: cleanFp,
      };
      if (docId) {
        await saveStaffOverrideToHubAndStorage(docId, updatedStaff);
      }
      await syncStaffMemberChange(updatedStaff, staff, profile || user);

      setCachedStaff(prev => prev.map(s => {
        if ((docId && (s.id === docId || s.firestoreDocId === docId)) || isNameMatch(s.name, staff.name)) {
          return { ...s, fingerprintNumber: cleanFp };
        }
        return s;
      }));

      setEditingFpMemberId(null);
      globalShowAlert(`تم تحديث رقم البصمة للمنتسب (${staff.name}) إلى (${cleanFp || 'بدون'}) وحفظه في السحابة بنجاح`, 'success');
    } catch (err: any) {
      console.error('Error updating fingerprint number:', err);
      globalShowAlert(`حدث خطأ أثناء حفظ رقم البصمة: ${err?.message || 'يرجى المحاولة مجدداً'}`, 'error');
    } finally {
      setSavingFpId(null);
    }
  };

  useEffect(() => {
    const mode = searchParams.get('mode');
    if (mode === 'central') {
      setMorningViewMode('central');
    } else if (mode === 'division') {
      setMorningViewMode('division');
    }
  }, [searchParams]);

  const [dbUserData, setDbUserData] = useState<any>(null);

  useEffect(() => {
    if (!user?.uid) return;
    let unsub = () => {};
    let unsubUsers = () => {};
    try {
      unsub = onSnapshot(doc(db, 'users_login', user.uid), (snap) => {
        if (snap.exists()) setDbUserData(snap.data());
      }, (err) => console.warn('Admin user doc snapshot notice:', err?.message));
      
      // Fetch all users to map usernames/uids to real names
      unsubUsers = onSnapshot(collection(db, 'users_login'), (snap) => {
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
      }, (err) => console.warn('Admin users_login snapshot notice:', err?.message));
    } catch (e) {
      console.warn('Admin user listeners setup error:', e);
    }

    return () => {
      try { unsub(); } catch {}
      try { unsubUsers(); } catch {}
    };
  }, [user?.uid]);

  const resolveUserName = (savedName: string) => {
      if (!savedName) return '-';
      // If the saved string matches a key in usersMap (like username or uid), return the real name
      return usersMap[savedName] || savedName;
  };

  const rawEffectiveUser = dbUserData
    ? {
        ...profile,
        ...dbUserData,
        permissions: profile?.permissionsCustomized ? profile.permissions : (dbUserData.permissions || profile?.permissions || {}),
        permissionsCustomized: Boolean(profile?.permissionsCustomized || dbUserData?.permissionsCustomized),
      }
    : (profile || user || {});
  const effectiveUser = sanitizeUserRoleAndPermissions(rawEffectiveUser);

  const currentRole = effectiveUser?.role || profile?.role || user?.role;
  const isProgrammer = isProgrammerRole(effectiveUser);
  const isTopLeader = isTopDepartmentLeadership(effectiveUser);
  const isSupervisory = isDivisionSupervisory(effectiveUser, 'admin');
  const displayFullName = effectiveUser?.name || profile?.name || user?.displayName || user?.name || 'مستخدم';
  const isAdminRole = isProgrammer;
  const isDeptManager = isTopLeader;
  const isInternal = effectiveUser?.accountType !== 'external';
  const canTrackMail = isTopLeader || isSupervisory;

  const canView = (module: string) => {
     if (isProgrammer) return true;
     const perms = effectiveUser?.permissions || {};
     if (effectiveUser?.permissionsCustomized) {
        return perms[module] === 'view' || isWriteLevel(perms[module]) || perms[module] === true;
     }
     if (isTopLeader) return true;
     return perms[module] === 'view' || isWriteLevel(perms[module]) || perms[module] === true;
  };

  const canEdit = (module: string) => {
     if (isProgrammer) return true;
     const perms = effectiveUser?.permissions || {};
     if (effectiveUser?.permissionsCustomized) {
        return isWriteLevel(perms[module]);
     }
     if (isTopLeader) return true;
     return isWriteLevel(perms[module]);
  };

  const canForward = isTopLeader || isSupervisory;

  const isOhood = Boolean(
    dbUserData?.name?.includes('عهود') ||
    profile?.name?.includes('عهود') ||
    user?.name?.includes('عهود') ||
    dbUserData?.username?.includes('ohoud') ||
    dbUserData?.username?.includes('ohood') ||
    profile?.username?.includes('ohoud') ||
    profile?.username?.includes('ohood')
  );

  const canEditStaffTable = isAdminRole || 
    isDeptManager || 
    isOhood || 
    canEdit('fp_staff_table') || 
    canEdit('staff_table') || 
    canEdit('performance_staff_directory') || 
    canEdit('staff');

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    let unsub1 = () => {};
    let unsub2 = () => {};
    let unsub4 = () => {};
    try {
        unsub1 = onSnapshot(query(collection(db, 'admin_instructions'), orderBy('timestamp', 'desc')), (s) => setInstructions(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        unsub2 = onSnapshot(query(collection(db, 'admin_circulars'), orderBy('timestamp', 'desc')), (s) => setCirculars(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        unsub4 = onSnapshot(query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc')), (s) => setMail(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
    } catch (e) { console.error(e); }
    return () => {
      try { unsub1(); } catch {}
      try { unsub2(); } catch {}
      try { unsub4(); } catch {}
    };
  }, [user]);

  useEffect(() => {
      if (!user) return;
      if (!isAdminRole && !isDeptManager && !dbUserData) return; // wait for dbUserData to load

      const isStatEditor = isAdminRole || isDeptManager || isWriteLevel(dbUserData?.permissions?.admin_stationery);
      const isFormEditor = isAdminRole || isDeptManager || isWriteLevel(dbUserData?.permissions?.admin_forms);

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

  const handleFileUpload = async (e: any, setBase64: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
          const compressed = await compressDocumentScan(file);
          setBase64(compressed);
      } catch (err) {
          console.error(err);
          const reader = new FileReader();
          reader.onloadend = () => setBase64(reader.result);
          reader.readAsDataURL(file);
      }
  };

  const handleDirectScan = async () => {
      globalShowAlert('جاري فحص اتصال السكنر...', 'info');
      try {
          const pingCheck = await fetch('http://127.0.0.1:8000/ping', { signal: AbortSignal.timeout(2000) });
          if (!pingCheck.ok) throw new Error('Bridge offline');
      } catch {
          setShowScannerModal(true);
          return;
      }

      try {
          globalShowAlert('تم الاتصال بخدمة السكنر بنجاح! يرجى وضع المستند وتأكيد السحب من نافذة ويندوز...', 'info');
          const response = await fetch('http://127.0.0.1:8000/scan', { signal: AbortSignal.timeout(120000) });
          if (!response.ok) {
              const errJson = await response.json().catch(() => null);
              throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
          }
          const data = await response.json();
          if (data && data.image) {
              const compressed = await compressDocumentScan(data.image);
              setMailAttachment(compressed);
              globalShowAlert('تم سحب المستند من السكنر وضغطه بنجاح!', 'success');
          } else {
              throw new Error('لم يتم استلام صورة من السكنر');
          }
      } catch (err: any) {
          if (err?.name === 'AbortError') {
              globalShowAlert('انتهت مهلة الانتظار أثناء عملية السحب (تأكد من توصيل السكنر)', 'error');
          } else {
              globalShowAlert(err?.message || 'حدث خطأ أثناء سحب المستند من السكنر', 'error');
          }
      }
  };

  const handleAddInstruction = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const title = form.elements.namedItem('title').value;
         await addDoc(collection(db, 'admin_instructions'), { title, details: form.elements.namedItem('details').value, timestamp: serverTimestamp() });
         await logActivity(profile || user, 'إضافة تعليمات إدارية', `تمت إضافة تعليمات جديدة: ${title}`, { department: 'شعبة الادارة والحاسبة' });
         setShowInstForm(false);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddCircular = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const title = form.elements.namedItem('title').value;
         await addDoc(collection(db, 'admin_circulars'), { title, source: form.elements.namedItem('source').value, date: form.elements.namedItem('date').value, timestamp: serverTimestamp() });
         await logActivity(profile || user, 'إضافة تعميم إداري', `تمت إضافة تعميم جديد: ${title}`, { department: 'شعبة الادارة والحاسبة' });
         setShowCircForm(false);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddStationery = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const item = form.elements.namedItem('item').value;
         const qty = form.elements.namedItem('qty').value;
         await addDoc(collection(db, 'admin_stationery'), { item, quantity: qty, requester: user?.displayName || 'موظف', userId: user?.uid, status: 'قيد التجهيز', timestamp: serverTimestamp() });
         await logActivity(profile || user, 'طلب قرطاسية', `تم تقديم طلب تجهيز قرطاسية: ${item} (الكمية: ${qty})`, { department: 'شعبة الادارة والحاسبة' });
         setShowStatForm(false);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddForm = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const title = form.elements.namedItem('title').value;
         await addDoc(collection(db, 'admin_forms'), { title, details: form.elements.namedItem('details').value, requester: user?.displayName || 'موظف', userId: user?.uid, timestamp: serverTimestamp() });
         await logActivity(profile || user, 'إضافة استمارة إدارية', `تمت إضافة استمارة: ${title}`, { department: 'شعبة الادارة والحاسبة' });
         setShowFormModal(false);
      } catch(err) { globalShowAlert("حدث خطأ، تأكد من صلاحيات الفايربيس", "error"); }
  };

  const handleAddMail = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         const isIncoming = showMailForm.type === 'وارد';
         const defaultStatus = isIncoming ? 'بانتظار تهميش الإدارة العليا' : ((form.elements.namedItem('status') as HTMLSelectElement)?.value || 'قيد الإجراء');
         const stage = isIncoming ? 'awaiting_director_margin' : 'registered';
         const rawParty = mailPartyInput.trim() || ((form.elements.namedItem('party') as HTMLInputElement)?.value || '').trim();
         if (rawParty) registerKnownParty(rawParty);

         const mailSubject = form.elements.namedItem('subject').value;
         const mailNumber = form.elements.namedItem('number').value;

         await addDoc(collection(db, 'admin_mail'), { 
             type: showMailForm.type, 
             subject: mailSubject, 
             number: mailNumber, 
             date: form.elements.namedItem('date').value, 
             party: rawParty,
             inboundRegistryNumber: (form.elements.namedItem('inboundRegistryNumber') as HTMLInputElement)?.value || '',
             timeReceived: (form.elements.namedItem('timeReceived') as HTMLInputElement)?.value || new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
             referenceNumber: (form.elements.namedItem('referenceNumber') as HTMLInputElement)?.value || '',
             bookType: (form.elements.namedItem('bookType') as HTMLSelectElement)?.value || 'عادي',
             category: (form.elements.namedItem('category') as HTMLSelectElement)?.value || 'إداري',
             attachmentsCount: (form.elements.namedItem('attachmentsCount') as HTMLInputElement)?.value || '1',
             deliveryMethod: (form.elements.namedItem('deliveryMethod') as HTMLSelectElement)?.value || 'معتمد',
             status: defaultStatus,
             stage: stage,
             notes: (form.elements.namedItem('notes') as HTMLTextAreaElement)?.value || '',
             attachment: mailAttachment,
             timestamp: serverTimestamp(), 
             forwardedTo: [] 
         });
         await logActivity(profile || user, `إضافة بريد ${showMailForm.type}`, `تم تسجيل كتاب ${showMailForm.type} برقم ${mailNumber}: ${mailSubject} من/إلى ${rawParty}`, { department: 'شعبة الادارة والحاسبة' });
         setShowMailForm({show: false, type: 'وارد'});
         setMailAttachment(null);
         setMailPartyInput('');
         globalShowAlert(`تم تسجيل كتاب ${showMailForm.type} بنجاح وإحالته للمسار الإداري المعتمد`, "success");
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
      <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
              <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Mail className="w-5 h-5 text-rose-400"/> {title}</h3>
              <div className="flex items-center gap-4 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                      <input 
                         type="text" 
                         placeholder="بحث (الجهة، الرقم، الموضوع، التصنيف)..." 
                         value={searchTerm}
                         onChange={(e) => setSearchTerm(e.target.value)}
                         className="w-full h-10 rounded-xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 pl-4 pr-10 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                      />
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                  </div>
                  <button onClick={() => setShowMailForm({show: true, type})} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-rose-500/30 whitespace-nowrap"><Plus className="w-4 h-4"/> تسجيل بريد</button>
              </div>
          </div>
          <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-2xl">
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
                              {isProgrammer && (
                                  <button onClick={() => handleDelete('admin_mail', m.id, `كتاب رقم ${m.number || m.id}`)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white" title="حذف البريد (صلاحية المبرمج للتجارب)"><Trash2 className="w-4 h-4"/></button>
                              )}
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
        
        <div className="flex items-center gap-4 mb-8 relative z-10 no-print print:hidden">
           <div className="h-14 w-14 rounded-2xl bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-md border border-slate-300/60 dark:border-slate-600/60 flex items-center justify-center shadow-xl"><Cpu className="w-7 h-7 text-slate-600 dark:text-slate-300 drop-shadow-[0_0_10px_rgba(203,213,225,0.5)]" /></div>
           <div><h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white tracking-tight drop-shadow-md">شعبة الإدارة والحاسبة</h2><p className="text-sm font-bold text-slate-400 mt-1">إدارة الموارد، القرطاسية، التعاميم، والبريد الرسمي</p></div>
        </div>

        <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2.5rem] border border-slate-300/60 dark:border-slate-600/60 p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.4)] min-h-[60vh] relative z-10 flex flex-col">
            
            {activeTab === 'home' && (
               <div className="space-y-8">
                  {/* وحدات الشعبة */}
                  <div className="mb-8">
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700">وحدات الشعبة</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 justify-center">
                         {/* وحدة البصمة */}
                         {(isDeptManager || canView('u_fingerprint') || ['fp_attendance', 'fp_missions', 'fp_leaves', 'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves', 'fp_staff_table'].some(k => canView(k))) && (
                            <HomeCard id="fingerprint" title="وحدة البصمة" icon={<Fingerprint className="w-10 h-10 sm:w-12 sm:h-12 text-violet-400"/>} bg="bg-violet-500/20" borderC="border-violet-500/50" />
                         )}
                         {/* وحدة الوارد - تستقبل من وحدة الإبراق وتحول لمدير القسم */}
                         {(isDeptManager || canView('admin_incoming_mail') || canView('u_incoming')) ? (
                            <HomeCard id="incoming_mail" title="وحدة الوارد" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                         ) : (
                            <HomeCard id="incoming_mail" title="وحدة الوارد" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                         )}
                         {/* وحدة الصادر - يستقبل من الشعب ويحول لمدير القسم للتوقيع ثم الإبراق */}
                         {(isDeptManager || canView('admin_outgoing_mail') || canView('u_outgoing')) ? (
                            <HomeCard id="outgoing_mail" title="وحدة الصادر" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />
                         ) : (
                            <HomeCard id="outgoing_mail" title="وحدة الصادر" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                         )}
                         {/* وحدة الأرشفة - تحتوي الوارد والصادر بعد الإنجاز */}
                         {(isDeptManager || canView('u_archive')) ? (
                            <HomeCard id="archive_unit" title="وحدة الأرشفة" icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                         ) : (
                            <HomeCard id="archive_unit" title="وحدة الأرشفة" icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                         )}
                         {/* وحدة الإبراق - مصدر البريد الخارجي الوارد وجهة البريد الصادر الخارجي */}
                         {(isDeptManager || canView('u_papers')) ? (
                            <HomeCard id="papers_unit" title="وحدة الإبراق" icon={<Radio className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                         ) : (
                            <HomeCard id="papers_unit" title="وحدة الإبراق" icon={<Radio className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />
                         )}
                      </div>
                  </div>

                  {/* إدارة وأعمال الشعبة والخدمات المركزية */}
                  <div>
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700 mt-8">إدارة وأعمال الشعبة والخدمات المركزية</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-4 justify-center">
                         {/* الموقف الصباحي لكادر شعبة الإدارة والوحدات التابعة لها */}
                         <HomeCard id="morning_status" title="الموقف الصباحي للشعبة" icon={<Sun className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                         {isSupervisory && (
                            <>
                               {/* بريد موظفي الشعبة المحال */}
                               <HomeCard id="staff_mail" title="بريد موظفي الشعبة المحال" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                               {/* تقييم موظفي الشعبة */}
                               <HomeCard id="staff_evaluations" title="تقييم موظفي الشعبة" icon={<Award className="w-10 h-10 sm:w-12 sm:h-12 text-yellow-400"/>} bg="bg-yellow-500/20" borderC="border-yellow-500/50" />
                               {/* سجل حركات موظفي الشعبة */}
                               <HomeCard id="staff_activity_log" title="سجل حركات موظفي الشعبة" icon={<Activity className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />
                            </>
                         )}
                         {/* الأيقونات المتوزعة مركزياً من شعبة الإدارة */}
                         {(isDeptManager || canView('admin_incoming_mail')) && (
                            <HomeCard id="admin_forwarded_mail" title="البريد المحول للإدارة" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-teal-400"/>} bg="bg-teal-500/20" borderC="border-teal-500/50" />
                         )}
                         {(isDeptManager || canView('admin_instructions')) && (
                            <HomeCard id="instructions_circulars" title="التعليمات والتعاميم المركزية" icon={<BookOpen className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />
                         )}
                         {(isDeptManager || canView('admin_forms')) && (
                            <HomeCard id="forms" title="ملء المعلومات والاستمارات" icon={<ClipboardList className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                         )}
                         {/* احتياجات القسم المجمعة */}
                         {(isDeptManager || canView('admin_stationery')) && (
                            <HomeCard id="stationery" title="احتياجات القسم" icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />
                         )}
                         {/* اقتراحات الموظف */}
                         <HomeCard id="suggestions" title="اقتراحات الموظفين (مركزياً)" icon={<Lightbulb className="w-10 h-10 sm:w-12 sm:h-12 text-yellow-400"/>} bg="bg-yellow-500/20" borderC="border-yellow-500/50" />
                      </div>
                  </div>
               </div>
            )}

            

            {activeTab === 'fingerprint' && (
                <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                        <div className="flex items-center gap-3">
                            <Fingerprint className="w-8 h-8 text-violet-600 dark:text-violet-400" />
                            <div>
                                <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة البصمة</h2>
                                <p className="text-xs font-bold text-slate-400 mt-0.5">شعبة الإدارة والحاسبة • منظومة الدوام والموقف الصباحي</p>
                            </div>
                        </div>
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-violet-500/10 border border-violet-500/25 text-violet-800 dark:text-violet-300 text-xs font-bold">
                            <User className="w-4 h-4 text-violet-500" />
                            <span>مسؤول الوحدة (الملاك): {fingerprintUnitHead?.politeName || 'السيد مصطفى علاء عبد الكريم'}</span>
                        </div>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold -mt-4 mb-4 bg-violet-500/10 border border-violet-500/20 rounded-xl px-4 py-3">
                        📋 بيانات البصمة تُدخل مركزياً وتستقبل المواقف الصباحية اللحظية لكافة شعب وتشكيلات القسم وتتوزع تلقائياً على السجلات وملف كل موظف
                    </p>

                    {/* محول العرض بين الموقف الصباحي الوارد لوحدة البصمة وكادر وسجلات المنظومة */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-slate-900/80 border border-violet-500/30 p-2 sm:p-2.5 rounded-2xl backdrop-blur-md">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                            <span className="text-xs font-black text-slate-200">منظومة وحدة البصمة المركزية:</span>
                        </div>
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                            <button
                                type="button"
                                onClick={() => setFingerprintSubView('morning_status')}
                                className={`flex-1 sm:flex-initial justify-center px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                                    fingerprintSubView === 'morning_status'
                                        ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black shadow-lg shadow-amber-500/25 ring-2 ring-amber-400/50'
                                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                                }`}
                            >
                                <Sun className="w-4 h-4 text-amber-300 animate-pulse" />
                                <span>الموقف الصباحي لكافة الشعب (الوارد لوحدة البصمة)</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setFingerprintSubView('cadre_and_records')}
                                className={`flex-1 sm:flex-initial justify-center px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                                    fingerprintSubView === 'cadre_and_records'
                                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-black shadow-lg shadow-violet-500/25 ring-2 ring-violet-400/50'
                                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                                }`}
                            >
                                <Fingerprint className="w-4 h-4 text-violet-300" />
                                <span>كادر ومنظومة وحدة البصمة وسجلات الدوام</span>
                            </button>
                        </div>
                    </div>

                    {fingerprintSubView === 'morning_status' ? (
                        <CentralMorningStatusDashboard onBack={() => router.push('/departments/admin')} />
                    ) : (
                        <>
                    {/* منظومة ملاك وبصمة موظفي قسم التنسيق والمتابعة المركزي (70 منتسباً) - مترابط لحظياً 100% مع جدول الملاك في وحدة الجودة والفايربيس */}
                    <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-violet-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20">
                                    <Fingerprint className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                                        <span>منظومة ملاك وبصمة موظفي القسم المعتمد</span>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
                                            ملاك القسم بوحدة البصمة: {fpCadreStats.total} موظفاً
                                        </span>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                            مربوط لحظياً مع وحدة الجودة (70)
                                        </span>
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                                        إدارة وتوثيق أرقام البصمات وحركات الدوام لكافة منتسبي القسم الـ 70 موزعين على كافة الشعب والتشكيلات • مسؤول الوحدة: {fingerprintUnitHead?.name || 'مصطفى علاء عبد الكريم'}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
                                    <button
                                        type="button"
                                        onClick={() => setFpCadreViewMode('table')}
                                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all ${
                                            fpCadreViewMode === 'table'
                                                ? 'bg-violet-600 text-white shadow-sm'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                    >
                                        جدول البصمة
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFpCadreViewMode('cards')}
                                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all ${
                                            fpCadreViewMode === 'cards'
                                                ? 'bg-violet-600 text-white shadow-sm'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                    >
                                        بطاقات المنتسبين
                                    </button>
                                </div>
                                <Link 
                                    href="/departments/performance?tab=staff"
                                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 dark:hover:bg-violet-950/40 text-slate-700 dark:text-slate-300 hover:text-violet-600 text-xs font-black transition-all border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                                >
                                    <Table2 className="w-3.5 h-3.5" />
                                    <span>جدول الملاك بالجودة</span>
                                </Link>
                            </div>
                        </div>

                        {/* شريط إحصائيات ملاك القسم المعتمد في وحدة البصمة */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-center">
                                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">إجمالي الملاك (الجودة والبصمة)</div>
                                <div className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{fpCadreStats.total}</div>
                            </div>
                            <div className="p-2.5 rounded-2xl bg-teal-500/10 border border-teal-500/25 text-center">
                                <div className="text-[11px] font-bold text-teal-700 dark:text-teal-300">الملاك الدائم</div>
                                <div className="text-base font-black text-teal-600 dark:text-teal-400 mt-0.5">{fpCadreStats.permanent}</div>
                            </div>
                            <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-center">
                                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">العقود الوزارية</div>
                                <div className="text-base font-black text-amber-600 dark:text-amber-400 mt-0.5">{fpCadreStats.contracts}</div>
                            </div>
                            <div className="p-2.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-center">
                                <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">مسجلو البصمة</div>
                                <div className="text-base font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{fpCadreStats.withFp}</div>
                            </div>
                            <div className="p-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-center col-span-2 sm:col-span-1">
                                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">بدون رقم بصمة</div>
                                <div className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">{fpCadreStats.withoutFp}</div>
                            </div>
                        </div>

                        {/* أدوات البحث والتصفية بحسب الشعبة وحالة البصمة */}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                            <div className="relative flex-1">
                                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={fpCadreSearch}
                                    onChange={(e) => setFpCadreSearch(e.target.value)}
                                    placeholder="ابحث في ملاك وبصمة الموظفين (الاسم، العنوان الوظيفي، المنصب، الشعبة، رقم البصمة)..."
                                    className="w-full h-10 pr-10 pl-4 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-violet-500"
                                />
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <select
                                    value={fpCadreDeptFilter}
                                    onChange={(e) => setFpCadreDeptFilter(e.target.value)}
                                    className="h-10 px-3 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-violet-500"
                                >
                                    <option value="all">جميع شعب وتشكيلات القسم ({fpCadreStats.total})</option>
                                    {fpCadreDepartments.map((d: string) => (
                                        <option key={d} value={d}>{d}</option>
                                    ))}
                                </select>
                                <select
                                    value={fpCadreStatusFilter}
                                    onChange={(e) => setFpCadreStatusFilter(e.target.value)}
                                    className="h-10 px-3 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-violet-500"
                                >
                                    <option value="all">جميع الحالات</option>
                                    <option value="has_fp">مسجل برقم بصمة ({fpCadreStats.withFp})</option>
                                    <option value="no_fp">بدون رقم بصمة ({fpCadreStats.withoutFp})</option>
                                    <option value="permanent">ملاك دائم ({fpCadreStats.permanent})</option>
                                    <option value="contracts">عقود وزارية ({fpCadreStats.contracts})</option>
                                </select>
                            </div>
                        </div>

                        {filteredFpCadre.length === 0 ? (
                            <div className="p-8 text-center text-slate-400 text-xs font-bold bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
                                لا توجد نتائج مطابقة لبحثك في جدول ملاك وبصمة القسم حالياً.
                            </div>
                        ) : fpCadreViewMode === 'table' ? (
                            <div className="overflow-x-auto max-h-[520px] custom-scrollbar rounded-2xl border border-slate-200 dark:border-slate-800">
                                <table className="w-full text-right text-xs">
                                    <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-black">
                                        <tr>
                                            <th className="p-3 w-10 text-center">ت</th>
                                            <th className="p-3 min-w-[170px]">اسم الموظف</th>
                                            <th className="p-3 min-w-[130px]">العنوان الوظيفي</th>
                                            <th className="p-3 min-w-[150px]">المنصب / الملاحظات</th>
                                            <th className="p-3 min-w-[110px]">التحصيل الدراسي</th>
                                            <th className="p-3 min-w-[160px]">الشعبة / التشكيل</th>
                                            <th className="p-3 text-center min-w-[90px]">الصفة</th>
                                            <th className="p-3 text-center min-w-[150px]">رقم البصمة</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900/60">
                                        {filteredFpCadre.map((emp: any, i: number) => {
                                            const contract = isStaffContract(emp);
                                            const empKey = emp.firestoreDocId || emp.id || emp.name;
                                            const isEditingThis = editingFpMemberId === empKey;
                                            const isSavingThis = savingFpId === empKey;

                                            return (
                                                <tr key={empKey || i} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                                                    <td className="p-2.5 text-center font-mono text-slate-400">{i + 1}</td>
                                                    <td className="p-2.5 font-black text-slate-900 dark:text-white">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-7 h-7 rounded-lg bg-violet-500/10 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center font-black text-xs shrink-0">
                                                                {(emp.name || 'م').charAt(0)}
                                                            </div>
                                                            <span>{emp.name}</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-2.5 text-slate-700 dark:text-slate-200">{emp.jobTitle || '—'}</td>
                                                    <td className="p-2.5">
                                                        {emp.position ? (
                                                            <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 text-[11px]">
                                                                {emp.position}
                                                            </span>
                                                        ) : '—'}
                                                    </td>
                                                    <td className="p-2.5 text-slate-600 dark:text-slate-400">{emp.education || '—'}</td>
                                                    <td className="p-2.5">
                                                        <div className="text-slate-800 dark:text-slate-200">{emp.department || '—'}</div>
                                                        {emp.unit && <div className="text-[10px] text-violet-600 dark:text-violet-400">{emp.unit}</div>}
                                                    </td>
                                                    <td className="p-2.5 text-center">
                                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-black border ${contract ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'}`}>
                                                            {contract ? 'عقد وزاري' : 'ملاك دائم'}
                                                        </span>
                                                    </td>
                                                    <td className="p-2.5 text-center">
                                                        {isEditingThis ? (
                                                            <div className="flex items-center justify-center gap-1">
                                                                <input
                                                                    type="text"
                                                                    value={editingFpValue}
                                                                    onChange={(e) => setEditingFpValue(e.target.value)}
                                                                    placeholder="رقم البصمة"
                                                                    className="w-24 h-7 px-2 text-xs font-mono font-bold text-center rounded-lg bg-slate-50 dark:bg-slate-950 border border-violet-500 text-slate-900 dark:text-white focus:outline-none"
                                                                    autoFocus
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') handleSaveFingerprintNumber(emp, editingFpValue);
                                                                        if (e.key === 'Escape') setEditingFpMemberId(null);
                                                                    }}
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleSaveFingerprintNumber(emp, editingFpValue)}
                                                                    disabled={isSavingThis}
                                                                    className="p-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors shadow-sm"
                                                                    title="حفظ رقم البصمة ومزامنته مع فايربيس"
                                                                >
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditingFpMemberId(null)}
                                                                    className="p-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 cursor-pointer transition-colors"
                                                                    title="إلغاء"
                                                                >
                                                                    <X className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center justify-center gap-2">
                                                                {emp.fingerprintNumber ? (
                                                                    <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-mono font-black text-xs">
                                                                        #{emp.fingerprintNumber}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-[11px] text-slate-400 font-bold">
                                                                        — غير مسجل
                                                                    </span>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setEditingFpMemberId(empKey);
                                                                        setEditingFpValue(emp.fingerprintNumber || '');
                                                                    }}
                                                                    className="p-1 rounded-lg text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/50 transition-colors cursor-pointer"
                                                                    title="تعديل رقم البصمة"
                                                                >
                                                                    <Edit2 className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {filteredFpCadre.map((staff: any) => {
                                    const contract = isStaffContract(staff);
                                    const staffKey = staff.firestoreDocId || staff.id || staff.name;
                                    const isEditingThis = editingFpMemberId === staffKey;
                                    const isSavingThis = savingFpId === staffKey;

                                    return (
                                        <div 
                                            key={staffKey}
                                            className="p-3.5 rounded-2xl bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 flex flex-col justify-between gap-2.5 hover:border-violet-500/50 transition-all group shadow-sm"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-xl bg-violet-500/10 dark:bg-violet-500/20 border border-violet-500/20 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 flex items-center justify-center font-black text-sm shrink-0">
                                                        {(staff.name || 'م').charAt(0)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-black text-sm text-slate-900 dark:text-white truncate group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                                                            {staff.name}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold truncate">
                                                            {staff.jobTitle || 'موظف'} {staff.position ? `• ${staff.position}` : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 border ${contract ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'}`}>
                                                    {contract ? 'عقد وزاري' : 'ملاك دائم'}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-[10px] font-bold">
                                                {staff.department && (
                                                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 truncate max-w-[170px]">
                                                        🏢 {staff.department}
                                                    </span>
                                                )}
                                                {staff.education && (
                                                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
                                                        🎓 {staff.education}
                                                    </span>
                                                )}
                                                {staff.unit && (
                                                    <span className="px-2 py-0.5 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
                                                        {staff.unit}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2">
                                                {isEditingThis ? (
                                                    <div className="flex items-center gap-1 w-full">
                                                        <input
                                                            type="text"
                                                            value={editingFpValue}
                                                            onChange={(e) => setEditingFpValue(e.target.value)}
                                                            placeholder="رقم البصمة"
                                                            className="flex-1 h-7 px-2 text-xs font-mono font-bold rounded-lg bg-slate-50 dark:bg-slate-950 border border-violet-500 text-slate-900 dark:text-white focus:outline-none"
                                                            autoFocus
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') handleSaveFingerprintNumber(staff, editingFpValue);
                                                                if (e.key === 'Escape') setEditingFpMemberId(null);
                                                            }}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSaveFingerprintNumber(staff, editingFpValue)}
                                                            disabled={isSavingThis}
                                                            className="p-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                                            title="حفظ"
                                                        >
                                                            <Check className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingFpMemberId(null)}
                                                            className="p-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                                            title="إلغاء"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[11px] text-slate-400 font-bold">البصمة:</span>
                                                            {staff.fingerprintNumber ? (
                                                                <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-mono font-black text-xs">
                                                                    #{staff.fingerprintNumber}
                                                                </span>
                                                            ) : (
                                                                <span className="text-[11px] text-slate-400">غير مسجل</span>
                                                            )}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingFpMemberId(staffKey);
                                                                setEditingFpValue(staff.fingerprintNumber || '');
                                                            }}
                                                            className="p-1 rounded-lg text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/50 transition-colors cursor-pointer text-xs flex items-center gap-1 font-bold"
                                                        >
                                                            <Edit2 className="w-3 h-3" />
                                                            <span>تعديل</span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 justify-center">
                        <HomeCard id="morning_status" href="/departments/admin?tab=morning_status&mode=central" title="الموقف الصباحي لكافة الشعب" icon={<Sun className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                        {(isDeptManager || canView('fp_attendance')) && <HomeCard id="attendance" title="حضور الموظفين" icon={<CheckCircle className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />}
                        {(isDeptManager || canView('fp_missions')) && <HomeCard id="missions" title="الايفادات" icon={<Plane className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />}
                        {(isDeptManager || canView('fp_leaves')) && <HomeCard id="leaves" title="الاجازات" icon={<Calendar className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />}
                        {(isDeptManager || canView('fp_time_offs')) && <HomeCard id="time_offs" title="الزمنيات" icon={<Clock className="w-10 h-10 sm:w-12 sm:h-12 text-lime-400"/>} bg="bg-lime-500/20" borderC="border-lime-500/50" />}
                        {(isDeptManager || canView('fp_overtime')) && <HomeCard id="overtime" title="الساعات الاضافية" icon={<Clock className="w-10 h-10 sm:w-12 sm:h-12 text-orange-400"/>} bg="bg-orange-500/20" borderC="border-orange-500/50" />}
                        {(isDeptManager || canView('fp_work_duties')) && <HomeCard id="work_duties" title="واجبات العمل" icon={<Briefcase className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />}
                        {(isDeptManager || canView('fp_absences')) && <HomeCard id="absences" title="الغيابات" icon={<X className="w-10 h-10 sm:w-12 sm:h-12 text-red-400"/>} bg="bg-red-500/20" borderC="border-red-500/50" />}
                        {(isDeptManager || canView('fp_sick_leaves')) && <HomeCard id="sick_leaves" title="المرضيات" icon={<Plus className="w-10 h-10 sm:w-12 sm:h-12 text-pink-400"/>} bg="bg-pink-500/20" borderC="border-pink-500/50" />}
                        {(isDeptManager || canView('fp_staff_table')) && <HomeCard id="staff_table" title="ملاك ومنتسبي القسم" icon={<Table2 className="w-10 h-10 sm:w-12 sm:h-12 text-indigo-400"/>} bg="bg-indigo-500/20" borderC="border-indigo-500/50" />}
                    </div>
                    </>
                    )}
                </div>
            )}

            {activeTab === 'morning_status' && (
                <div className="space-y-6">
                    {/* Header switcher between Division staff status and Central aggregated status */}
                    <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 border border-slate-700/70 p-3 sm:p-4 rounded-2xl backdrop-blur-md">
                        <div className="flex items-center gap-3">
                            <Sun className="w-7 h-7 text-amber-400 animate-pulse" />
                            <div>
                                <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                                    {morningViewMode === 'division' ? 'الموقف الصباحي لكادر شعبة الإدارة والحاسبة' : 'لوحة الموقف الصباحي المركزي لكافة الشعب والوحدات'}
                                </h3>
                                <p className="text-xs font-bold text-slate-400">
                                    {morningViewMode === 'division' ? 'تثبيت حضور وغياب وإجازات منتسبي شعبة الإدارة والحاسبة ووحداتها وإرساله لوحدة البصمة' : 'متابعة وتدقيق مواقف الشعب الـ 8 والوحدتين واعتماد التقرير الموحد للقسم'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto bg-slate-800/90 p-1.5 rounded-xl border border-slate-700">
                            <button
                                type="button"
                                onClick={() => setMorningViewMode('division')}
                                className={`flex-1 sm:flex-initial justify-center px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 ${
                                    morningViewMode === 'division'
                                        ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                                }`}
                            >
                                <span>🏢</span>
                                <span>موقف كادر شعبة الإدارة</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setMorningViewMode('central')}
                                className={`flex-1 sm:flex-initial justify-center px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 ${
                                    morningViewMode === 'central'
                                        ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                                }`}
                            >
                                <span>📊</span>
                                <span>الموقف المركزي لكافة الشعب</span>
                            </button>
                        </div>
                    </div>

                    {morningViewMode === 'division' ? (
                        <DivisionMorningStatusSection
                            divisionId="admin"
                            divisionName="شعبة الإدارة والحاسبة"
                            onBack={() => router.push('/departments/admin')}
                        />
                    ) : (
                        <CentralMorningStatusDashboard onBack={() => router.push('/departments/admin?tab=fingerprint')} />
                    )}
                </div>
            )}


            {activeTab === 'staff_table' && (
                <div className="space-y-6">
                    <div className="flex items-center gap-3 mb-6">
                        <Table2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                            جدول ملاك ومنتسبي وعقود القسم
                        </h2>
                    </div>
                    <StaffTable canEdit={canEditStaffTable} canDelete={canEditStaffTable || isProgrammer} />
                </div>
            )}

            {activeTab === 'admin_forwarded_mail' && (
                <div className="space-y-6">
                    <BranchMailbox departmentName="الإدارة والحاسبة" />
                </div>
            )}

            {activeTab === 'incoming_mail' && (
                <div className="space-y-6">
                    <BranchMailSystem departmentName="الإدارة والحاسبة" mode="incoming" allowAddIncoming={true} />
                </div>
            )}

            {activeTab === 'outgoing_mail' && (
                <div className="space-y-6">
                    <BranchMailSystem departmentName="الإدارة والحاسبة" mode="outgoing" />
                </div>
            )}

            {/* وحدة الأرشفة — الأرشيف الرقمي الموحد لتهميشات الإدارة والصادر النهائي */}
            {activeTab === 'archive_unit' && (
                <CentralArchiveUnitTab departmentName="الإدارة والحاسبة" />
            )}

            {/* وحدة الإبراق — مصدر البريد الخارجي الوارد وجهة الصادر الخارجي */}
            {activeTab === 'papers_unit' && (
                <div className="space-y-6">
                    <div className="flex items-center gap-3 mb-4">
                        <Radio className="w-8 h-8 text-amber-500 dark:text-amber-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة الإبراق</h2>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold -mt-4 mb-4 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3">
                        📡 وحدة الإبراق هي نقطة استقبال البريد الخارجي وتحوله لوحدة الوارد → مكتب مدير القسم. كذلك تستقبل البريد الصادر الخارجي بعد توقيع مدير القسم.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-amber-500/30 p-5">
                            <h4 className="font-black text-amber-400 mb-4 flex items-center gap-2"><Mail className="w-5 h-5"/> استقبال البريد الخارجي الوارد</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400">الكتب الواردة من خارج القسم عبر وحدة الإبراق</p>
                            <button onClick={() => router.push('/departments/admin?tab=incoming_mail')} className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Mail className="w-4 h-4"/> عرض الوارد
                            </button>
                        </div>
                        <div className="bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-amber-500/30 p-5">
                            <h4 className="font-black text-amber-400 mb-4 flex items-center gap-2"><Send className="w-5 h-5"/> إرسال البريد الخارجي الصادر</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400">الكتب الصادرة لخارج القسم بعد توقيع مدير القسم</p>
                            <button onClick={() => router.push('/departments/admin?tab=outgoing_mail')} className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Send className="w-4 h-4"/> عرض الصادر
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {['stationery'].includes(activeTab) && (
                <BroadcastsComponent departmentName="الإدارة والحاسبة" activeTab={activeTab} isAdmin={true} />
            )}

            {activeTab === 'staff_mail' && (
                isSupervisory ? (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 mb-4">
                            <button onClick={() => router.push('/departments/admin?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لشعبة الإدارة والحاسبة</button>
                        </div>
                        <DivisionStaffForwardedMailTab departmentName="الإدارة والحاسبة" />
                    </div>
                ) : (
                    <div className="rounded-3xl p-8 text-center font-black border bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200">
                        ليست لديك صلاحية للوصول إلى هذا التبويب.
                    </div>
                )
            )}

            {activeTab === 'staff_evaluations' && (
                isSupervisory ? (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 mb-4">
                            <button onClick={() => router.push('/departments/admin?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لشعبة الإدارة والحاسبة</button>
                        </div>
                        <DivisionStaffEvaluationTab departmentName="الإدارة والحاسبة" />
                    </div>
                ) : (
                    <div className="rounded-3xl p-8 text-center font-black border bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200">
                        ليست لديك صلاحية للوصول إلى هذا التبويب.
                    </div>
                )
            )}

            {activeTab === 'staff_activity_log' && (
                isSupervisory ? (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 mb-4">
                            <button onClick={() => router.push('/departments/admin?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لشعبة الإدارة والحاسبة</button>
                        </div>
                        <DepartmentActivityLogsTab departmentName="الإدارة والحاسبة" isDirectorView={false} />
                    </div>
                ) : (
                    <div className="rounded-3xl p-8 text-center font-black border bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200">
                        ليست لديك صلاحية للوصول إلى هذا التبويب.
                    </div>
                )
            )}

            {/* التبويبات المركزية - مدخلاتها مركزية من شعبة الإدارة ووحدة تقييم الأداء */}
            {['instructions_circulars', 'forms', 'suggestions'].includes(activeTab) && (
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/admin?tab=home')} />
            )}

            {activeTab === 'attendance' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 border border-slate-700/70 p-3 sm:p-4 rounded-2xl backdrop-blur-md no-print">
                        <div className="flex items-center gap-3">
                            <CheckCircle className="w-7 h-7 text-emerald-400" />
                            <div>
                                <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                                    {attendanceViewMode === 'morning_status' ? 'موقف حضور وغياب كادر القسم العام' : 'أرشيف وسجلات الحضور المركزية'}
                                </h3>
                                <p className="text-xs font-bold text-slate-400">
                                    {attendanceViewMode === 'morning_status' ? 'متابعة تفصيلية لحضور وغياب وإجازات كل موظف في القسم اليوم' : 'سجلات الإدخال والأرشفة لحركات الحضور والغياب'}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 bg-slate-800/90 p-1.5 rounded-xl border border-slate-700">
                            <button
                                type="button"
                                onClick={() => setAttendanceViewMode('morning_status')}
                                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                                    attendanceViewMode === 'morning_status'
                                        ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                                }`}
                            >
                                <span>☀️</span>
                                <span>الموقف الصباحي للكادر</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setAttendanceViewMode('records')}
                                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                                    attendanceViewMode === 'records'
                                        ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                                }`}
                            >
                                <span>📋</span>
                                <span>أرشيف السجلات</span>
                            </button>
                        </div>
                    </div>

                    {attendanceViewMode === 'morning_status' ? (
                        <CentralMorningStatusDashboard onBack={() => router.push('/departments/admin?tab=fingerprint')} />
                    ) : (
                        <CentralEmployeeRecordManager activeTab="attendance" onBack={() => router.push('/departments/admin?tab=fingerprint')} />
                    )}
                </div>
            )}

            {['missions', 'leaves', 'time_offs', 'overtime', 'work_duties', 'absences', 'sick_leaves'].includes(activeTab) && (
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/admin?tab=fingerprint')} />
            )}
            


        </div>
      </div>

      <AnimatePresence>
         {showInstForm && (
            <BasicModal title="إضافة تعليمات جديدة" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} onClose={() => setShowInstForm(false)} onSubmit={handleAddInstruction} btnColor="blue">
               <input name="title" required placeholder="عنوان التعليمات" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تفاصيل ونص التعليمات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
            </BasicModal>
         )}
         {showCircForm && (
            <BasicModal title="إضافة تعميم جديد" icon={<Megaphone className="w-5 h-5 text-amber-400"/>} onClose={() => setShowCircForm(false)} onSubmit={handleAddCircular} btnColor="amber">
               <input name="title" required placeholder="موضوع التعميم" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input name="source" required placeholder="الجهة المصدرة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="date" name="date" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none" />
            </BasicModal>
         )}
         {showStatForm && (
            <BasicModal title="طلب قرطاسية" icon={<PenTool className="w-5 h-5 text-purple-400"/>} onClose={() => setShowStatForm(false)} onSubmit={handleAddStationery} btnColor="purple">
               <input name="item" required placeholder="المادة المطلوبة (مثال: ورق A4، أقلام)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="number" name="qty" required placeholder="الكمية المطلوبة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
            </BasicModal>
         )}
         {showMailForm.show && (
            <BasicModal title={`تسجيل كتاب ${showMailForm.type}`} icon={<Mail className="w-5 h-5 text-rose-400"/>} onClose={() => { setShowMailForm({show: false, type: 'وارد'}); setMailAttachment(null); }} onSubmit={handleAddMail} btnColor="rose">
               <div className="grid grid-cols-2 md:grid-cols-2 gap-4 mb-4">
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">الجهة المرسلة / المستلمة *</label>
                       <PartyAutocompleteInput
                           id="admin-form-party"
                           name="party"
                           required
                           value={mailPartyInput}
                           onChange={setMailPartyInput}
                           placeholder="مثال: وزارة النفط / مكتب الوزير..."
                           className="h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                       />
                   </div>
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">موضوع الكتاب *</label>
                       <input name="subject" required placeholder="الموضوع..." className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">رقم الكتاب *</label>
                       <input name="number" required placeholder="رقم الكتاب" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">تاريخ الكتاب *</label>
                       <input type="date" name="date" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">رقم الحفظ / الأضبارة</label>
                       <input name="referenceNumber" placeholder="رقم الحفظ" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">عدد المرفقات</label>
                       <input type="number" min="0" name="attachmentsCount" defaultValue="1" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">درجة السرية / نوع الكتاب</label>
                       <select name="bookType" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="عادي">عادي</option>
                           <option value="عاجل">عاجل</option>
                           <option value="فوري">فوري</option>
                           <option value="سري">سري</option>
                           <option value="سري وشخصي">سري وشخصي</option>
                       </select>
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">التصنيف</label>
                       <select name="category" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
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
                       <select name="deliveryMethod" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="معتمد">معتمد</option>
                           <option value="بريد رسمي">بريد رسمي</option>
                           <option value="مناولة باليد">مناولة باليد</option>
                           <option value="بريد إلكتروني">بريد إلكتروني</option>
                       </select>
                   </div>
                   <div>
                       <label className="block text-xs font-bold text-slate-500 mb-2">حالة الكتاب</label>
                       <select name="status" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none appearance-none">
                           <option value="قيد الإجراء">قيد الإجراء</option>
                           <option value="منجز">منجز</option>
                           <option value="للعلم والحفظ">للعلم والحفظ</option>
                           <option value="يحتاج إجابة">يحتاج إجابة</option>
                       </select>
                   </div>
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">ملاحظات إضافية</label>
                       <textarea name="notes" rows={2} placeholder="أي ملاحظات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
                   </div>
                   <div className="md:col-span-2">
                       <label className="block text-xs font-bold text-slate-500 mb-2">سحب سكنر / المرفق (صورة أو PDF)</label>
                       <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                           <input type="file" accept="image/jpeg,image/png,application/pdf" capture="environment" onChange={(e) => handleFileUpload(e, setMailAttachment)} className="flex-1 text-sm font-bold text-slate-500 dark:text-slate-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-black file:bg-rose-500/20 file:text-rose-400 hover:file:bg-rose-500/30" />
                           <button
                               type="button"
                               onClick={handleDirectScan}
                               className="px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all whitespace-nowrap cursor-pointer"
                           >
                               <Printer className="w-4 h-4" />
                               <span>سحب مباشر من السكنر</span>
                           </button>
                       </div>
                       {mailAttachment && <p className="text-xs text-emerald-500 mt-2 font-bold flex items-center gap-1"><Clock className="w-3 h-3"/> تم إرفاق وضغط الملف بنجاح</p>}
                   </div>
               </div>
            </BasicModal>
         )}

         {showForwardForm.show && (
            <BasicModal title="تحويل البريد / إضافة هامش" icon={<Send className="w-5 h-5 text-indigo-400"/>} onClose={() => setShowForwardForm({show: false, mailId: null})} onSubmit={handleForwardMail} btnColor="indigo">
               <div className="mb-4 bg-white/80 dark:bg-[#0a1c13]/80 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 p-4 max-h-48 overflow-y-auto custom-scrollbar">
                   <label className="block text-xs font-bold text-slate-500 mb-3">اختر الشعب والوحدات للتحويل (يمكن اختيار أكثر من واحدة):</label>
                   {[
                       "مكتب مدير القسم",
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
               <textarea name="directive" required rows={3} placeholder="نص الهامش أو التوجيه (مثال: للاطلاع واتخاذ اللازم)..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4"></textarea>
               <label className="flex items-center gap-3 mb-4 bg-indigo-50/50 dark:bg-indigo-900/20 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/50 cursor-pointer hover:bg-indigo-50 dark:hover:bg-indigo-900/40 transition-colors">
                   <input type="checkbox" name="includeSignature" className="w-4 h-4 text-indigo-600 rounded border-indigo-300" />
                   <span className="text-sm font-black text-indigo-700 dark:text-indigo-400">إرفاق توقيع إلكتروني</span>
               </label>
            </BasicModal>
         )}

         {viewMailModal && (
            <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
               <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-2xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60 flex flex-col max-h-[90vh]">
                  <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                      <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><Eye className="w-5 h-5 text-blue-400"/> تفاصيل الكتاب</h3>
                      <div className="flex items-center gap-2">
                          {isProgrammer && (
                              <button
                                  type="button"
                                  onClick={() => {
                                      handleDelete('admin_mail', viewMailModal.id, `كتاب رقم ${viewMailModal.number || viewMailModal.id}`);
                                      setViewMailModal(null);
                                  }}
                                  className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border border-rose-500/30 shadow-sm"
                                  title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                              >
                                  <Trash2 className="w-4 h-4" />
                                  <span>حذف البريد (المبرمج)</span>
                              </button>
                          )}
                          <button type="button" onClick={() => setViewMailModal(null)} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                      </div>
                  </div>
                  <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-2">
                              <p className="text-xs text-slate-400 font-bold mb-1">الموضوع</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.subject}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">النوع</p>
                              <span className={`px-2 py-1 rounded-md text-xs font-black ${viewMailModal.type === 'صادر' ? 'bg-sky-500/20 text-sky-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{viewMailModal.type}</span>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-3">
                              <p className="text-xs text-slate-400 font-bold mb-1">الجهة</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.party || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">رقم الكتاب</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.number}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">تاريخ الكتاب</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.date}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">رقم الحفظ / الأضبارة</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.referenceNumber || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">درجة السرية</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.bookType || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">التصنيف</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.category || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">طريقة الإرسال/الاستلام</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.deliveryMethod || '-'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
                              <p className="text-xs text-slate-400 font-bold mb-1">عدد المرفقات</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.attachmentsCount || '1'}</p>
                          </div>
                          <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-2">
                              <p className="text-xs text-slate-400 font-bold mb-1">الحالة</p>
                              <p className="font-black text-slate-800 dark:text-white">{viewMailModal.status || '-'}</p>
                          </div>
                          {viewMailModal.notes && (
                              <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 sm:col-span-3">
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
                                      <div key={idx} className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-xl border border-indigo-500/20 shadow-sm relative">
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
                                                          <div key={aIdx} className="bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-lg border border-purple-500/10">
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
                          <div className="space-y-2">
                              <h4 className="text-sm font-black text-slate-800 dark:text-white">مرفق الكتاب الرسمي:</h4>
                              <DocumentZoomViewer 
                                  src={viewMailModal.attachment}
                                  alt={`مرفق كتاب ${viewMailModal.number || ''}`}
                                  filename={`كتاب_${viewMailModal.number || 'رسمي'}`}
                              />
                          </div>
                      )}
                  </div>
               </div>
            </div>
         )}

         {showScannerModal && (
            <div className="fixed inset-0 z-[500] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                <div className="bg-slate-900/95 backdrop-blur-2xl rounded-[2rem] shadow-[0_20px_60px_rgb(0,0,0,0.6)] w-full max-w-lg overflow-hidden border border-slate-700/60 flex flex-col">
                    {/* Header */}
                    <div className="px-6 py-5 bg-gradient-to-r from-indigo-900/60 via-slate-800/60 to-slate-900/60 border-b border-slate-700/50 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-500/10">
                            <Printer className="w-6 h-6 text-indigo-400 animate-pulse"/>
                        </div>
                        <div className="flex-1">
                            <h3 className="text-lg font-black text-white">ربط السكنر مع حاسوب ويندوز</h3>
                            <p className="text-xs text-indigo-300 font-bold mt-0.5">OPDC Windows Scanner Bridge (WIA & TWAIN)</p>
                        </div>
                        <button
                            onClick={() => setShowScannerModal(false)}
                            className="p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
                        >
                            <X className="w-5 h-5"/>
                        </button>
                    </div>

                    {/* Body */}
                    <div className="px-6 py-5 space-y-4 text-xs sm:text-sm">
                        <p className="text-slate-300 leading-6">
                            لتمكين المتصفح من سحب الكتب مباشرة من جهاز السكنر أو الطابعة المعرفة على حاسوبك (Windows 10/11)، يجب تشغيل أداة الربط المحلية الآمنة.
                        </p>

                        <div className="bg-slate-800/70 rounded-2xl p-4 border border-slate-700/60 space-y-2.5">
                            <p className="text-xs font-black text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                                <span>خطوات التشغيل السريع:</span>
                            </p>
                            <div className="flex items-start gap-2.5 text-slate-300">
                                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">1</span>
                                <span>حمّل ملف التشغيل الفوري أو الحزمة الشاملة أدناه.</span>
                            </div>
                            <div className="flex items-start gap-2.5 text-slate-300">
                                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">2</span>
                                <span>انقر نقراً مزدوجاً على <strong className="text-amber-300">تشغيل_السكنر_فوري.bat</strong> لفتح نافذة السكنر الرسمية فوراً.</span>
                            </div>
                            <div className="flex items-start gap-2.5 text-slate-300">
                                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">3</span>
                                <span>اضغط <strong className="text-emerald-400">&quot;تجربة الاتصال والسحب الآن&quot;</strong> لإتمام السحب بنجاح.</span>
                            </div>
                        </div>

                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-5 mt-3">
                            <strong className="text-amber-400 block mb-0.5 font-black">🛡️ ملاحظة أمان ويندوز (Windows Defender):</strong>
                            الحزمة آمنة ومحدثة بدون أي مشفرات. إذا ظهرت لك شاشة &quot;Windows protected your PC&quot;، اضغط على <u className="font-bold">More info</u> ثم <u className="font-bold">Run anyway</u> لتشغيل السكنر فوراً.
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="px-6 pb-6 flex flex-col gap-2.5">
                        <a
                            href="/OPDC_Scanner_Bridge.zip"
                            download="OPDC_Scanner_Bridge.zip"
                            onClick={() => {
                                globalShowAlert('جاري تحميل حزمة السكنر (ZIP)...', 'success');
                            }}
                            className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 text-sm"
                        >
                            <Download className="w-5 h-5"/> تحميل حزمة ربط السكنر الشاملة (ZIP)
                        </a>

                        <div className="flex gap-2">
                            <a
                                href="/Start_Scanner_Now.bat"
                                download="تشغيل_السكنر_فوري.bat"
                                onClick={() => {
                                    globalShowAlert('جاري تحميل ملف التشغيل الفوري المباشر...', 'success');
                                }}
                                className="flex-1 py-2.5 px-3 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 font-bold rounded-xl border border-indigo-500/30 text-xs flex items-center justify-center gap-1.5 transition-colors"
                            >
                                <FileText className="w-3.5 h-3.5 text-indigo-400"/> تشغيل فوري مباشر (.BAT)
                            </a>
                            <a
                                href="/ScannerBridge.ps1"
                                download="ScannerBridge.ps1"
                                onClick={() => {
                                    globalShowAlert('جاري تحميل كود الباورشيل المباشر (ScannerBridge.ps1)...', 'success');
                                }}
                                className="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl border border-slate-700 text-xs flex items-center justify-center gap-1.5 transition-colors"
                            >
                                <FileText className="w-3.5 h-3.5 text-cyan-400"/> كود باور شيل (.PS1)
                            </a>
                        </div>

                        <button
                            onClick={async () => {
                                try {
                                    const res = await fetch('http://127.0.0.1:8000/ping', { signal: AbortSignal.timeout(2500) });
                                    if (res.ok) {
                                        globalShowAlert('تم الاتصال بخدمة سكنر ويندوز بنجاح! جاري بدء السحب...', 'success');
                                        setShowScannerModal(false);
                                        await new Promise(r => setTimeout(r, 400));
                                        handleDirectScan();
                                    } else {
                                        throw new Error('Not ready');
                                    }
                                } catch {
                                    globalShowAlert('تعذر الاتصال بالخدمة على المنفذ 8000. تأكد من تشغيل ملف (تشغيل_السكنر_فوري.bat) أولاً.', 'error');
                                }
                            }}
                            className="w-full py-3 bg-emerald-700 hover:bg-emerald-600 text-white font-black rounded-xl transition-all flex items-center justify-center gap-2 text-sm shadow-md shadow-emerald-700/20"
                        >
                            <CheckCircle className="w-5 h-5"/> تجربة الاتصال والسحب الآن
                        </button>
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
                imageUrl = await compressDocumentScan(rawFile);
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
            
            if (document.fonts) await document.fonts.ready;
            await new Promise(resolve => setTimeout(resolve, 350));
            
            const canvas = await html2canvas(tableElement, { 
                scale: 2, 
                useCORS: true,
                backgroundColor: '#ffffff',
                onclone: (clonedDoc) => {
                    const container = clonedDoc.getElementById('print-table-container');
                    if (container) {
                        container.style.fontFamily = "'Cairo', 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif";
                        const all = container.querySelectorAll('*');
                        all.forEach((el: any) => {
                            el.style.letterSpacing = 'normal';
                            el.style.wordSpacing = 'normal';
                            el.style.fontFeatureSettings = '"liga" 1, "calt" 1';
                        });
                    }
                }
            });
            
            tableElement.classList.add('hidden');
            tableElement.style.display = 'none';
            
            const imgData = canvas.toDataURL('image/jpeg', 0.95);
            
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
        <div className="space-y-6 w-full">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Search className="w-5 h-5 text-indigo-400"/> متابعة الاستعلامات</h3>
                <div className="flex gap-2 flex-wrap">
                    <button onClick={onAdd} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30"><Plus className="w-4 h-4"/> إضافة سجل</button>
                    <button onClick={exportToPDF} disabled={isExporting} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50"><Download className="w-4 h-4"/> {isExporting ? 'جاري التصدير...' : 'تصدير PDF'}</button>
                </div>
            </div>
            
            <div className="flex flex-col xl:flex-row gap-4 mb-4">
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex-1">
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

                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">حالة الإجراء:</span>
                    <button onClick={() => setStatusFilter('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    <button onClick={() => setStatusFilter('نعم')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'نعم' ? 'bg-emerald-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>إجراء كامل</button>
                    <button onClick={() => setStatusFilter('لا')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'لا' ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>غير كامل</button>
                </div>
                
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">الجهة:</span>
                    <select value={destinationFilter} onChange={(e) => setDestinationFilter(e.target.value)} className="px-4 py-2 rounded-xl text-xs font-black bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 outline-none w-48">
                        <option value="all">الكل</option>
                        {uniqueDestinations.map((dest: any) => <option key={dest} value={dest}>{dest}</option>)}
                    </select>
                </div>
            </div>

            <div id="inquiries-table-container" className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a1c13] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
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
                        <tr key={m.id || i} className="block lg:table-row hover:bg-slate-50/50 dark:hover:bg-slate-800/50 border border-slate-200 dark:border-slate-700 lg:border-none mb-4 lg:mb-0 rounded-2xl lg:rounded-none p-4 lg:p-0 bg-white/40 dark:bg-[#0a1c13]/40 lg:bg-transparent">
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
            <div id="print-table-container" className="hidden fixed top-0 left-0 w-[1200px] z-[-50] bg-white text-black p-8" dir="rtl" style={{ fontFamily: "'Cairo', 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif", letterSpacing: 'normal', wordSpacing: 'normal' }}>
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
                   <SmartInput name="visitorName" required defaultValue={editInquiry.visitorName} placeholder="اسم المراجع" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.visitorName)))} />
                   <div className="flex gap-4 mb-4">
                       <select name="visitorIdType" defaultValue={editInquiry.visitorIdType || 'هوية موحدة'} className="w-1/3 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer">
                          <option value="هوية موحدة">هوية موحدة</option>
                          <option value="هوية موظف">هوية موظف</option>
                       </select>
                       <SmartInput name="visitorId" defaultValue={editInquiry.visitorId || ''} placeholder="رقم الهوية (اختياري)" className="flex-1 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" options={Array.from(new Set(inquiries.map(i => i.visitorId)))} />
                   </div>
                   <SmartInput name="visitorPhone" required type="tel" defaultValue={editInquiry.visitorPhone} placeholder="رقم الهاتف" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" dir="ltr" options={Array.from(new Set(inquiries.map(i => i.visitorPhone)))} />
                   <select name="destination" required defaultValue={editInquiry.destination} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 cursor-pointer">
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
                   <SmartInput name="detailedDestination" defaultValue={editInquiry.detailedDestination} placeholder="الجهة التفصيلية (قسم / شعبة / وحدة)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.detailedDestination)))} />
                   <textarea name="purpose" required defaultValue={editInquiry.purpose} placeholder="الهدف من المراجعة" className="w-full h-20 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 resize-none" />
                   <textarea name="notes" defaultValue={editInquiry.notes} placeholder="ملاحظات (اختياري)" className="w-full h-20 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 resize-none" />
                   
                   <div className="mb-4">
                       <label className="block text-xs font-bold text-slate-500 mb-1">صورة الهوية (اختياري)</label>
                       {editInquiry.visitorIdImage && (
                           <button onClick={(e) => { e.preventDefault(); setViewImage(editInquiry.visitorIdImage); }} className="text-xs text-indigo-500 hover:underline mb-2 flex items-center gap-1"><Eye className="w-3 h-3"/> عرض الصورة الحالية</button>
                       )}
                       <input type="file" name="visitorIdImage" accept="image/*" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100" />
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
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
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
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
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
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a1c13]/50 flex gap-2">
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
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  const formId = `admin-modal-form-${String(title || 'default').replace(/\s+/g, '-')}`;

  const getBtnBg = () => {
    switch (btnColor) {
      case 'teal': return 'bg-teal-600 hover:bg-teal-500 shadow-teal-500/30';
      case 'rose': return 'bg-rose-600 hover:bg-rose-500 shadow-rose-500/30';
      case 'emerald': return 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/30';
      case 'amber': return 'bg-amber-600 hover:bg-amber-500 shadow-amber-500/30';
      case 'purple': return 'bg-purple-600 hover:bg-purple-500 shadow-purple-500/30';
      case 'blue': return 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/30';
      default: return 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/30';
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999999] flex flex-col justify-end sm:justify-center items-center bg-black/80 backdrop-blur-md p-0 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-200"
      dir="rtl"
    >
      <div 
        className="absolute inset-0 z-0 bg-transparent" 
        onClick={onClose} 
        aria-hidden="true" 
      />

      <div className="relative z-10 bg-white dark:bg-[#0d2117] rounded-t-[2rem] sm:rounded-[2rem] shadow-[0_20px_60px_rgba(0,0,0,0.95)] w-full max-w-lg h-[92dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col overflow-hidden border-t-2 sm:border-2 border-indigo-500/50 dark:border-slate-700 ring-1 sm:ring-2 ring-white/10">
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-b-2 border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-100 dark:bg-[#091810] shrink-0 gap-2">
          <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white flex items-center gap-2 truncate">
            {icon} <span>{title}</span>
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              form={formId}
              className={`px-3 py-1.5 sm:px-4 sm:py-1.5 ${getBtnBg()} text-white font-black rounded-xl shadow-md transition-all text-xs flex items-center gap-1.5 cursor-pointer active:scale-95`}
            >
              <span>حفظ</span>
            </button>
            <button 
              type="button" 
              onClick={onClose} 
              className="text-slate-400 hover:text-rose-500 p-1.5 sm:p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form 
          id={formId} 
          onSubmit={onSubmit} 
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-4 sm:p-6 space-y-3 pb-8"
        >
          {children}
        </form>

        <div 
          className="px-4 py-3 sm:px-6 sm:py-3.5 border-t-2 border-slate-200 dark:border-slate-800 bg-slate-100/95 dark:bg-[#091810]/95 backdrop-blur-md shrink-0 flex items-center justify-between gap-3 shadow-[0_-10px_25px_rgba(0,0,0,0.25)]"
          style={{
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          }}
        >
          <button 
            type="submit" 
            form={formId} 
            className={`flex-1 justify-center h-11 px-5 ${getBtnBg()} text-white font-black rounded-xl shadow-lg transition-all text-xs sm:text-sm cursor-pointer active:scale-95`}
          >
            حفظ البيانات
          </button>
          <button 
            type="button" 
            onClick={onClose} 
            className="h-11 px-5 text-slate-700 dark:text-slate-300 font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm cursor-pointer active:scale-95"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}

function HomeCard(props: any) {
  return <UnifiedHomeCard {...props} />;
}

export default function AdminPage() {
  return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#12201a]" />}><AdminContent /></Suspense>;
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
        <div className="space-y-6 w-full">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Clock className="w-6 h-6 text-indigo-400"/> لوحة متابعة إنجاز البريد</h3>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
                <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center"><Send className="w-6 h-6 text-indigo-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي التحويلات</p>
                        <p className="text-2xl font-black text-slate-800 dark:text-white">{totalForwards}</p>
                    </div>
                </div>
                <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center"><CheckCircle className="w-6 h-6 text-emerald-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">التحويلات المنجزة</p>
                        <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{completedForwards}</p>
                    </div>
                </div>
                <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-xl bg-amber-500/10 flex items-center justify-center"><Clock className="w-6 h-6 text-amber-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">التحويلات قيد الإنجاز</p>
                        <p className="text-2xl font-black text-amber-600 dark:text-amber-400">{pendingForwards}</p>
                    </div>
                </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a1c13] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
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