"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp, 
  query, orderBy, addDoc, updateDoc, writeBatch 
} from 'firebase/firestore';
import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { 
  Search, GraduationCap, Briefcase, ChevronDown, Plus, Edit, Trash2, 
  UserX, UserCheck, Key, Send, Award, FileSpreadsheet, Sparkles, 
  RefreshCw, ExternalLink, ShieldCheck, CheckCircle2, X, Download, User,
  Printer, FileText, Paperclip, CheckCircle, ArrowRightLeft, Sliders,
  UserMinus, Building2, Calendar, LogOut, ShieldAlert
} from 'lucide-react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, type XlsxField } from '@/lib/xlsxReports';
import { compressDocumentScan } from '@/lib/imageCompression';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/modules/auth/AuthContext';
import { 
  isProgrammerRole, 
  isCoordinationDepartment, 
  isCoordinationStaff, 
  isExternalEntityUser 
} from '@/lib/departments';
import { logActivity } from '@/lib/activityLog';
import { 
  syncStaffMemberChange, 
  runFullSystemSync, 
  DIVISION_MAPPINGS,
  isPermissionDenied,
  saveStaffViaServer,
  cleanPersonName,
  normalizeArabic,
  isNameMatch
} from '@/lib/syncEngine';
import TableControlToolbar from '@/components/TableControlToolbar';

// مفتاح موحّد للاسم (بدون ألقاب وتشكيل وفروق الهمزات والتاء المربوطة) لمنع تكرار الأسماء
const staffNameKey = (n: string) => normalizeArabic(cleanPersonName(n || ''));
const tsMillis = (t: any): number => {
  if (!t) return 0;
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (typeof t.seconds === 'number') return t.seconds * 1000;
  const d = new Date(t).getTime();
  return isNaN(d) ? 0 : d;
};
// أفضلية السجل عند وجود أكثر من سجل لنفس الشخص: الحساب الفعلي ثم النشط ثم الأحدث
const docScore = (u: any): number =>
  (u?.uid || u?.email ? 4 : 0) + (isStaffActive(u) ? 2 : 0) + (u?.username ? 1 : 0);

// فحص ما إذا كان المنتسب مستمراً ونشطاً ضمن الكادر الفعلي للقسم
export const isStaffActive = (s: any) => {
  if (!s) return false;
  if (s.isActive === false) return false;
  const st = s.employmentStatus;
  if (st === 'متقاعد' || st === 'منقول' || st === 'منسب' || st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') {
    return false;
  }
  return true;
};

// تحديد تصنيف المنتسب الرسمي في الكادر
export const getStaffCadreStatus = (s: any): 'مستمر' | 'متقاعد' | 'منقول' | 'منسب' | 'منفصل' => {
  const st = s?.employmentStatus;
  if (st === 'منسب') return 'منسب';
  if (st === 'متقاعد') return 'متقاعد';
  if (st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة') return 'منفصل';
  if (st === 'منقول' || s?.isActive === false) return 'منقول';
  return 'مستمر';
};

// فحص وتصنيف المنتسب إن كان عقداً أم ملاكاً دائماً
export const isStaffContract = (s: any): boolean => {
  if (!s) return false;
  const t = String(s.employmentType || '').trim().toLowerCase();
  const jt = String(s.jobTitle || '');
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '');
  return (
    t === 'عقد' ||
    t === 'عقود' ||
    t.includes('عقد') ||
    jt.includes('عقد') ||
    pos.includes('عقد') ||
    notes.includes('عقد')
  );
};

export const isStaffPermanent = (s: any): boolean => !isStaffContract(s);

// فحص ما إذا كان المنتسب منسباً (إلى خارج القسم أو من جهة أخرى)
export const isStaffDeputedOutside = (s: any): boolean => {
  if (!s) return false;
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const status = String(s.employmentStatus || '');
  return status === 'منسب' || pos.includes('منسب') || notes.includes('منسب');
};

// فحص ما إذا كان المنتسب مجازاً (إجازات طويلة، خمس سنوات، أمومة، مرضية)
export const isStaffLongLeave = (s: any): boolean => {
  if (!s) return false;
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  const status = String(s.employmentStatus || '');
  return (
    status === 'مجاز' ||
    pos.includes('اجاز') ||
    pos.includes('إجازة') ||
    notes.includes('اجاز') ||
    notes.includes('إجازة') ||
    (Number(s.vacationDays) > 0)
  );
};

// فحص ما إذا كان المنتسب ينتمي للكادر الكلي للقسم
// يشمل: المستمرين، المنسبين من القسم إلى خارجه، والمجازين إجازات طويلة
// ويستبعد: المتقاعدين، المنفصلين، والمنقولين خارج ملاك القسم نهائياً
export const isStaffInTotalCadre = (s: any): boolean => {
  if (!s) return false;
  const status = String(s.employmentStatus || '');
  
  // 1. المستبعدون قطعياً: المحالون للتقاعد، والمنفصلون عن الخدمة
  if (status === 'متقاعد' || status === 'منفصل' || status === 'مستقيل' || status === 'مفصول' || status === 'إنهاء خدمة') {
    return false;
  }

  // 2. المشمولون ضمن الكادر الكلي: المنسبون خارج القسم والمجازون إجازات طويلة
  if (isStaffLongLeave(s) || isStaffDeputedOutside(s)) {
    return true;
  }

  // 3. المنقولون خارج ملاك القسم نهائياً
  const pos = String(s.position || '');
  const notes = String(s.statusNotes || '') + ' ' + String(s.notes || '');
  if (status === 'منقول' || pos.includes('منقول') || notes.includes('منقول') || s.isTransferred === true) {
    return false;
  }

  // 4. الكادر الفعلي المستمر
  return s.isActive !== false;
};


const DEPT_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  "مكتب مدير القسم": ['director_follow_up', 'director_incoming_mail', 'director_outgoing_mail', 'director_instructions', 'director_forms', 'director_stationery'],
  "الإدارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers'],
  "شعبة الادارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers'],
  "وحدة الجودة وتقييم الأداء المؤسسي": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "وحدة تقييم الأداء": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "شعبة المتابعة اللوجستية": ['archive', 'committees', 'generators', 'minister', 'deputy', 'logistics_incoming_mail', 'logistics_outgoing_mail', 'logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery'],
  "شعبة متابعة المنطقة الجنوبية وفرع واسط": ['southern_follow_up', 'southern_positions', 'southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'southern_incoming_mail', 'southern_outgoing_mail', 'southern_instructions_circulars', 'southern_forms', 'southern_stationery', 'u_depots_south', 'u_tech_south'],
  "شعبة متابعة فروع الفرات الأوسط": ['middle_euphrates_follow_up', 'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations', 'middle_euphrates_incoming_mail', 'middle_euphrates_outgoing_mail', 'middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery', 'u_depots_middle', 'u_tech_middle'],
  "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد": ['central_follow_up', 'central_positions', 'admin_inquiries', 'central_admin', 'central_products', 'central_factories', 'central_stations', 'central_incoming_mail', 'central_outgoing_mail', 'central_instructions_circulars', 'central_forms', 'central_stationery', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'],
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى": ['western_follow_up', 'western_positions', 'western_admin', 'western_products', 'western_factories', 'western_stations', 'western_incoming_mail', 'western_outgoing_mail', 'western_instructions_circulars', 'western_forms', 'western_stationery', 'u_returns_private', 'u_tech_western'],
  "شعبة متابعة الحوضيات": ['tankers_follow_up', 'tankers_chat', 'tankers_corrections', 'tankers_incoming_mail', 'tankers_outgoing_mail', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_ban', 'u_tankers_restrictions'],
  "شعبة متابعة النقل الأهلي": ['private_transport', 'private_transport_drivers', 'private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_ban_lift', 'private_transport_tanker_reports', 'private_transport_admin_communications', 'private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery', 'u_loading_sites', 'u_admin', 'u_stats'],
};

const STAFF_EXPORT_FIELDS: XlsxField[] = [
  { name: 'name', label: 'اسم الموظف' },
  { name: 'jobTitle', label: 'العنوان الوظيفي' },
  { name: 'position', label: 'المنصب والملاحظات الرسمية' },
  { name: 'education', label: 'التحصيل الدراسي' },
  { name: 'department', label: 'الشعبة' },
  { name: 'unit', label: 'الوحدة' },
  { name: 'fingerprintNumber', label: 'رقم البصمة' },
  { name: 'overtimeHours', label: 'الاضافي الفعلي' },
  { name: 'vacationDays', label: 'ايام الاجازات', type: 'number' },
  { name: 'absenceDays', label: 'ايام الغياب', type: 'number' },
  { name: 'employmentType', label: 'نوع التعيين' },
  { name: 'statusLabel', label: 'حالة المنتسب في الكادر' },
  { name: 'statusOrderNumber', label: 'رقم وتاريخ الأمر الإداري' },
  { name: 'statusNotes', label: 'ملاحظات وتفاصيل الخروج' },
  { name: 'accountStatus', label: 'حالة الحساب والصلاحيات' },
];

export default function StaffTable({ canEdit = true, canDelete = false, hideTotalRegister = false }: { canEdit?: boolean, canDelete?: boolean, hideTotalRegister?: boolean }) {
  const router = useRouter();
  const { user, profile } = useAuth() as any;
  const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);

  const effectiveUser = useMemo(() => profile || user || {}, [profile, user]);
  const isOhood = useMemo(() => {
    const n = effectiveUser?.name || user?.name || '';
    const u = effectiveUser?.username || user?.username || '';
    return n.includes('عهود') || u.includes('ohoud') || u.includes('ohood');
  }, [effectiveUser, user]);

  const isQualityStaff = useMemo(() => {
    const dept = String(effectiveUser?.department || effectiveUser?.workplace || '');
    const unit = String(effectiveUser?.unit || '');
    return dept.includes('جودة') || dept.includes('تقييم') || unit.includes('جودة') || unit.includes('تقييم');
  }, [effectiveUser]);

  const hasStaffEditPermission = useMemo(() => {
    if (isProgrammer) return true;
    if (isOhood) return true;
    if (isQualityStaff) return true;
    const perms = effectiveUser?.permissions || {};
    return (
      perms.performance_staff_directory === 'edit' ||
      perms.fp_staff_table === 'edit' ||
      perms.staff_table === 'edit' ||
      perms.staff === 'edit' ||
      perms.central_staff === 'edit' ||
      perms.performance_quality === 'edit' ||
      effectiveUser?.role === 'admin' ||
      effectiveUser?.role === 'department_manager'
    );
  }, [effectiveUser, isProgrammer, isOhood, isQualityStaff]);

  const effectiveCanEdit = canEdit || isProgrammer || isOhood || isQualityStaff || hasStaffEditPermission;
  // المخولون بالحذف أو الإلغاء والإخراج من الكادر: موظفو وحدة الجودة، المبرمج، إدارة القسم، وعهود
  const canDeleteStaff = canDelete || isProgrammer || isOhood || isQualityStaff || hasStaffEditPermission;

  const STAFF_CACHE_KEY = 'opdc_staff_cache_v5';

  const readStaffCache = () => {
    if (typeof window === 'undefined') return [];
    try {
      // تنظيف المفاتيح القديمة المسببة لقفزات الأرقام أو التكرار
      localStorage.removeItem('opdc_staff_cache');
      localStorage.removeItem('opdc_staff_cache_v2');
      localStorage.removeItem('opdc_staff_cache_v3');
      localStorage.removeItem('opdc_staff_cache_v4');
      
      const cached = localStorage.getItem(STAFF_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        const list = Array.isArray(parsed) ? parsed : parsed?.users;
        if (Array.isArray(list) && list.length >= 60) {
          // تنقية قطعية من أي أسماء مكررة سابقة
          return list.filter((u: any) => u && u.name !== 'ميس هاشم كمر');
        }
      }
    } catch (e) {}
    return [];
  };

  const writeStaffCache = (users: any[]) => {
    if (typeof window === 'undefined' || !Array.isArray(users) || users.length < 60) return;
    try {
      localStorage.setItem(STAFF_CACHE_KEY, JSON.stringify(users));
      window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { count: users.length } }));
    } catch (e) {}
  };

  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const [tableZoom, setTableZoom] = useState(1.0);
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>(() => readStaffCache());
  const [loading, setLoading] = useState<boolean>(() => {
    const cachedList = readStaffCache();
    return cachedList.length < 60;
  });
  const [syncingAll, setSyncingAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [filterActive, setFilterActive] = useState<string>('total_cadre'); // الافتراضي: الكادر الكلي للقسم (71) باستبعاد المتقاعدين والمنقولين
  
  // حالة الموظفين المحذوفين لضمان عدم عودتهم نهائياً
  const [deletedStaffNames, setDeletedStaffNames] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem('opdc_deleted_staff_names');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'deleted_staff_records'), (snap) => {
      const names = snap.docs.map(d => staffNameKey(d.data()?.name || d.id)).filter(Boolean);
      if (names.length > 0) {
        setDeletedStaffNames(prev => {
          const arr = Array.from(new Set([...prev, ...names]));
          try { localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(arr)); } catch {}
          return arr;
        });
      }
    }, () => {});
    return () => unsub();
  }, []);
  
  // Modals
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<any>(null);

  // نافذة تصنيف الخروج من الكادر (تقاعد / نقل / انفصال)
  const [statusModalStaff, setStatusModalStaff] = useState<any | null>(null);
  const [statusForm, setStatusForm] = useState({
    employmentStatus: 'متقاعد',
    statusOrderNumber: '',
    statusDate: '',
    statusNotes: ''
  });
  const [savingStatus, setSavingStatus] = useState(false);
  const canHardDelete = isProgrammer || effectiveUser?.role === 'admin';

  // Quick Dispatch Modal (إرسال دورة، علاوة وتغيير عنوان، تكليف بلجنة)
  const [dispatchStaff, setDispatchStaff] = useState<any | null>(null);
  const [dispatchType, setDispatchType] = useState<'courses' | 'bonuses_title' | 'committees'>('courses');
  const [dispatchTitle, setDispatchTitle] = useState('');
  const [dispatchDetails, setDispatchDetails] = useState('');
  const [dispatchOrderNumber, setDispatchOrderNumber] = useState('');
  const [dispatchRoleInCommittee, setDispatchRoleInCommittee] = useState('عضو');
  const [dispatchCommitteeType, setDispatchCommitteeType] = useState('دائمة');
  const [dispatchNewJobTitle, setDispatchNewJobTitle] = useState('');
  const [dispatchNewGrade, setDispatchNewGrade] = useState('');
  const [dispatchNewStage, setDispatchNewStage] = useState('');
  const [sendingDispatch, setSendingDispatch] = useState(false);
  const [dispatchAttachment, setDispatchAttachment] = useState<string | null>(null);
  const [dispatchAttachmentName, setDispatchAttachmentName] = useState<string>('');
  const [dispatchAttachmentType, setDispatchAttachmentType] = useState<'image' | 'pdf'>('image');
  const [dispatchUploading, setDispatchUploading] = useState(false);
  const dispatchFileInputRef = React.useRef<HTMLInputElement>(null);

  const handleDispatchScanner = async () => {
    globalShowAlert('جاري فحص اتصال السكنر بالحاسوب...', 'info');
    try {
      const pingCheck = await fetch('http://127.0.0.1:8000/ping', { signal: AbortSignal.timeout(2000) });
      if (!pingCheck.ok) throw new Error('Bridge offline');
    } catch {
      globalShowAlert('تعذر الاتصال بخدمة السكنر على الحاسوب (127.0.0.1:8000). يرجى التأكد من تشغيل السكنر على جهازك.', 'warning');
      return;
    }

    try {
      globalShowAlert('تم الاتصال بالسكنر! يرجى وضع الأمر الإداري وتأكيد السحب...', 'info');
      setDispatchUploading(true);
      const response = await fetch('http://127.0.0.1:8000/scan', { signal: AbortSignal.timeout(120000) });
      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
      }
      const data = await response.json();
      if (data && data.image) {
        const compressed = await compressDocumentScan(data.image);
        setDispatchAttachment(compressed);
        setDispatchAttachmentType('image');
        setDispatchAttachmentName(`أمر_إداري_${Date.now()}.jpg`);
        globalShowAlert('تم سحب الأمر الإداري من السكنر بنجاح!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      globalShowAlert(err?.message || 'فشل سحب الأمر من السكنر', 'error');
    } finally {
      setDispatchUploading(false);
    }
  };

  const handleDispatchFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDispatchUploading(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      setDispatchAttachmentType(isPdf ? 'pdf' : 'image');
      setDispatchAttachmentName(file.name);
      const compressed = await compressDocumentScan(file);
      setDispatchAttachment(compressed);
      globalShowAlert('تم إرفاق الأمر الإداري بنجاح', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل إرفاق الملف: ' + (err?.message || ''), 'error');
    } finally {
      setDispatchUploading(false);
    }
  };

  // Form State for Add / Edit Staff
  const [formData, setFormData] = useState({
    name: '',
    jobTitle: '',
    position: '',
    education: '',
    department: '',
    unit: '',
    role: 'employee',
    employmentType: 'ملاك',
    isActive: true,
    fingerprintNumber: '',
    overtimeHours: '',
    vacationDays: '',
    absenceDays: '',
    employmentStatus: 'مستمر',
    statusOrderNumber: '',
    statusDate: '',
    statusNotes: ''
  });

  const [timedOutFallback, setTimedOutFallback] = useState(false);
  const isFetchingRef = React.useRef(false);

  const fetchStaffFromServer = React.useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      let current = user || auth.currentUser;
      if (!current) {
        // الانتظار السريع حتى استقرار حالة تسجيل الدخول في فيربيس لضمان الحصول على التوكن
        await new Promise<void>((resolve) => {
          const unsubAuth = onAuthStateChanged(auth, (u) => {
            if (u) {
              current = u;
              unsubAuth();
              resolve();
            }
          });
          setTimeout(() => {
            unsubAuth();
            resolve();
          }, 2000);
        });
      }
      current = current || auth.currentUser;
      if (!current) return;
      const token = await current.getIdToken();
      const res = await fetch('/api/staff/sync', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => null);
      if (data && data.success && Array.isArray(data.users) && data.users.length > 0) {
        writeStaffCache(data.users);
        setFirestoreUsers(data.users);
        setLoading(false);
      }
    } catch (err) {
      console.warn("Failed to fetch staff from server:", err);
    } finally {
      isFetchingRef.current = false;
    }
  }, [user]);

  // Listen to Firestore users_login collection live + Fallback to Server API
  useEffect(() => {
    let isMounted = true;

    // استدعاء فوري للخادم لضمان تحميل كامل الموظفين وتفادي قيود Firestore Rules على المتصفح
    fetchStaffFromServer();

    // مهلة أمان (6 ثوانٍ) لإلغاء شاشة التحميل في حال انقطاع الشبكة كلياً
    const safetyTimer = setTimeout(() => {
      if (isMounted) {
        setTimedOutFallback(true);
        setLoading(false);
      }
    }, 6000);

    const q = query(collection(db, 'users_login'));
    const unsub = onSnapshot(q, (snap) => {
      const data: any[] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // إذا كان رد فيربيس من كاش المتصفح الداخلي IndexedDB ناقصاً (أقل من 74)، نتجاهله بانتظار رد الخادم المكتمل
      if (snap.metadata.fromCache && data.length < 74) {
        return;
      }
      clearTimeout(safetyTimer);
      data.sort((a, b) => tsMillis(b.createdAt || b.updatedAt) - tsMillis(a.createdAt || a.updatedAt));
      if (isMounted && data.length > 0) {
        writeStaffCache(data);
        setFirestoreUsers(data);
        if (data.length >= 74) {
          setLoading(false);
        }
      }
    }, (err) => {
      console.warn("Firestore users_login client read blocked, loading via server API:", err);
      // لا نلغي التحميل هنا قبل انتهاء الجلب عبر الخادم لضمان عدم ظهور الرقم 73 المؤقت
      fetchStaffFromServer();
    });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      unsub();
    };
  }, [fetchStaffFromServer]);

  // Merge the 73 official roster members from STAFF_DATA with live firestoreUsers
  const mergedStaff = useMemo(() => {
    const list: any[] = [];
    const matchedFirestoreDocIds = new Set<string>();
    const seenKeys = new Set<string>();

    // تجميع سجلات Firestore حسب الاسم الموحّد واختيار السجل الأفضل لكل شخص
    const groups = new Map<string, any[]>();
    for (const fu of firestoreUsers) {
      if (!fu) continue;
      const key = staffNameKey(fu.name || fu.displayName) || `__id_${fu.id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(fu);
    }
    const primaryOf = (key: string): any | null => {
      const g = groups.get(key);
      if (!g || g.length === 0) return null;
      return [...g].sort((a, b) =>
        (docScore(b) - docScore(a)) ||
        (tsMillis(b.updatedAt || b.createdAt) - tsMillis(a.updatedAt || a.createdAt))
      )[0];
    };
    const consumeGroupOf = (fu: any) => {
      const key = staffNameKey(fu.name || fu.displayName) || `__id_${fu.id}`;
      (groups.get(key) || [fu]).forEach(d => matchedFirestoreDocIds.add(d.id));
    };

    for (const official of STAFF_DATA) {
      const officialKey = staffNameKey(official.name);
      // منع ظهور الاسم المكرر القديم أو أي موظف تم حذفه نهائياً
      if (official.name === 'ميس هاشم كمر') continue;
      if (officialKey && deletedStaffNames.includes(officialKey)) continue;

      // البحث بالترتيب: المعرف في فايربيس (id أو username أو officialId) ← الاسم المطابق تماماً ← الاسم الثلاثي المتطابق
      let matched: any = firestoreUsers.find((fu: any) => 
        fu && !matchedFirestoreDocIds.has(fu.id) && (
          fu.id === official.id || 
          fu.username === official.id || 
          fu.officialId === official.id
        )
      );
      if (!matched && officialKey && groups.has(officialKey)) {
        const p = primaryOf(officialKey);
        if (p && !matchedFirestoreDocIds.has(p.id)) matched = p;
      }
      if (!matched) {
        matched = firestoreUsers.find((fu: any) =>
          fu && !matchedFirestoreDocIds.has(fu.id) && isNameMatch(fu.name || fu.displayName || '', official.name)
        );
      }
      if (officialKey) seenKeys.add(officialKey);

      if (matched) {
        if (matched.isDeleted === true) continue;
        matchedFirestoreDocIds.add(matched.id);
        consumeGroupOf(matched);
        const matchedKey = staffNameKey(matched.name || matched.displayName);
        if (matchedKey) seenKeys.add(matchedKey);
        const effStatus = (matched.employmentStatus && matched.employmentStatus !== 'مستمر')
          ? getStaffCadreStatus(matched)
          : (official.employmentStatus || getStaffCadreStatus(matched));

        const effActive = (official.isActive === false || official.employmentStatus === 'منقول')
          ? (matched.employmentStatus === 'مستمر' && matched.isActive === true)
          : (isStaffActive(matched) && isStaffActive(official));

        list.push({
          ...official,
          ...matched,
          name: matched.name || official.name,
          firestoreDocId: matched.id,
          isOfficial: true,
          isLinked: true,
          // Preserve official metadata if firestore was blank
          jobTitle: matched.jobTitle || official.jobTitle,
          position: matched.position || official.position,
          education: matched.education || official.education,
          department: matched.department || official.department,
          unit: matched.unit || official.unit,
          isActive: effActive,
          employmentStatus: effStatus,
          employmentType: matched.employmentType || 'ملاك'
        });
      } else {
        list.push({
          ...official,
          id: official.id,
          firestoreDocId: null,
          isOfficial: true,
          isLinked: false,
          isActive: official.isActive !== false && isStaffActive(official),
          employmentStatus: getStaffCadreStatus(official),
          employmentType: official.employmentType || 'ملاك',
          fingerprintNumber: '',
          overtimeHours: '',
          vacationDays: '',
          absenceDays: ''
        });
      }
    }

    // Include any additional users in firestoreUsers who belong strictly to Coordination Department (قسم التنسيق والمتابعة المركزي)
    for (const fu of firestoreUsers) {
      if (fu?.isDeleted === true) continue;
      if (!matchedFirestoreDocIds.has(fu.id)) {
        if (fu?.name === 'ميس هاشم كمر' || fu?.displayName === 'ميس هاشم كمر') continue;
        const key = staffNameKey(fu.name || fu.displayName);
        if (key && deletedStaffNames.includes(key)) continue;
        // اعتماد سجل واحد فقط لكل اسم (الأفضل)، وتجاهل الأسماء الموجودة مسبقاً بالجدول
        if (key) {
          const primary = primaryOf(key);
          if (primary && primary.id !== fu.id) continue;
          if (seenKeys.has(key)) { matchedFirestoreDocIds.add(fu.id); continue; }
          const fuName = fu.name || fu.displayName || '';
          const dupOfExisting = key.split(' ').length >= 3 && list.some(s =>
            staffNameKey(s.name || '').split(' ').length >= 3 && isNameMatch(s.name || '', fuName)
          );
          if (dupOfExisting) { matchedFirestoreDocIds.add(fu.id); continue; }
        }
        // Exclude external entities, external account types, and non-coordination users
        const isExternal = fu.isExternalEntity === true || 
                           fu.accountType === 'external' || 
                           isExternalEntityUser(fu);
        const isCoord = !isExternal && (
          fu.accountType === 'internal' || 
          isCoordinationDepartment(fu.department || fu.workplace) || 
          isCoordinationStaff(fu)
        );

        if (isCoord) {
          if (key) seenKeys.add(key);
          matchedFirestoreDocIds.add(fu.id);
          list.push({
            ...fu,
            firestoreDocId: fu.id,
            isOfficial: false,
            isLinked: true,
            isActive: isStaffActive(fu),
            employmentStatus: getStaffCadreStatus(fu)
          });
        }
      }
    }

    // ضمان نهائي صارم بعدم تكرار أي منتسب تحت أي ظرف بمفتاح الاسم المعياري
    const finalUniqueList: any[] = [];
    const finalSeen = new Set<string>();
    for (const item of list) {
      const key = staffNameKey(item.name || item.displayName || '');
      if (key && (finalSeen.has(key) || deletedStaffNames.includes(key))) continue;
      if (key) finalSeen.add(key);
      finalUniqueList.push(item);
    }

    return finalUniqueList;
  }, [firestoreUsers, deletedStaffNames]);

  const departments = useMemo(() => {
    return Array.from(new Set(mergedStaff.map(s => s.department).filter(Boolean)));
  }, [mergedStaff]);

  const filteredData = useMemo(() => {
    const list = mergedStaff.filter(s => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        (s.name || '').toLowerCase().includes(q) || 
        (s.jobTitle || '').toLowerCase().includes(q) ||
        (s.position || '').toLowerCase().includes(q) ||
        (s.unit || '').toLowerCase().includes(q) ||
        (s.education || '').toLowerCase().includes(q);
      
      const matchesDept = selectedDept === 'all' || s.department === selectedDept;
      
      let matchesActive = true;
      if (filterActive === 'total_cadre' || filterActive === 'active') matchesActive = isStaffInTotalCadre(s);
      if (filterActive === 'permanent') matchesActive = isStaffInTotalCadre(s) && isStaffPermanent(s);
      if (filterActive === 'contracts') matchesActive = isStaffInTotalCadre(s) && isStaffContract(s);
      if (filterActive === 'inactive') matchesActive = !isStaffInTotalCadre(s);
      if (filterActive === 'retired') matchesActive = s.employmentStatus === 'متقاعد';
      if (filterActive === 'transferred') matchesActive = !isStaffInTotalCadre(s) && (s.employmentStatus === 'منقول' || s.isTransferred === true);
      if (filterActive === 'separated') {
        const status = String(s.employmentStatus || '');
        matchesActive = status === 'منفصل' || status === 'مستقيل' || status === 'مفصول' || status === 'إنهاء خدمة';
      }
      if (filterActive === 'deputed') matchesActive = isStaffDeputedOutside(s);
      if (filterActive === 'on_leave') matchesActive = isStaffLongLeave(s);

      return matchesSearch && matchesDept && matchesActive;
    });

    // فرز الكادر: الملاك الدائم أولاً، ثم العقود، ثم الخارجون من الكادر أسفل الجدول (منقول ← متقاعد ← منفصل)
    // وداخل كل فئة تُرتّب الأسماء أبجدياً
    const rank: Record<string, number> = { 'مستمر': 0, 'منسب': 1, 'مجاز': 1, 'منقول': 2, 'متقاعد': 3, 'منفصل': 4 };
    const collator = new Intl.Collator('ar', { sensitivity: 'base' });
    return [...list].sort((a, b) => {
      const isAInCadre = isStaffInTotalCadre(a);
      const isBInCadre = isStaffInTotalCadre(b);
      if (isAInCadre && isBInCadre) {
        const isAContract = isStaffContract(a);
        const isBContract = isStaffContract(b);
        if (!isAContract && isBContract) return -1;
        if (isAContract && !isBContract) return 1;
        return collator.compare(staffNameKey(a.name), staffNameKey(b.name));
      }
      if (isAInCadre && !isBInCadre) return -1;
      if (!isAInCadre && isBInCadre) return 1;
      const ra = rank[a.employmentStatus] ?? 1;
      const rb = rank[b.employmentStatus] ?? 1;
      if (ra !== rb) return ra - rb;
      return collator.compare(staffNameKey(a.name), staffNameKey(b.name));
    });
  }, [mergedStaff, searchQuery, selectedDept, filterActive]);

  const totalCadreCount = useMemo(() => mergedStaff.filter(s => isStaffInTotalCadre(s)).length, [mergedStaff]);
  const activeCount = totalCadreCount;
  const permanentCount = useMemo(() => mergedStaff.filter(s => isStaffInTotalCadre(s) && isStaffPermanent(s)).length, [mergedStaff]);
  const contractsCount = useMemo(() => mergedStaff.filter(s => isStaffInTotalCadre(s) && isStaffContract(s)).length, [mergedStaff]);
  const onLeaveCount = useMemo(() => mergedStaff.filter(isStaffLongLeave).length, [mergedStaff]);
  const deputedCount = useMemo(() => mergedStaff.filter(isStaffDeputedOutside).length, [mergedStaff]);
  const transferredCount = useMemo(() => mergedStaff.filter(s => !isStaffInTotalCadre(s)).length, [mergedStaff]);
  const retiredCount = useMemo(() => mergedStaff.filter(s => s.employmentStatus === 'متقاعد').length, [mergedStaff]);
  const movedCount = useMemo(() => mergedStaff.filter(s => {
    if (isStaffInTotalCadre(s)) return false;
    return s.employmentStatus === 'منقول' || (s.isActive === false && s.employmentStatus !== 'متقاعد' && s.employmentStatus !== 'منفصل');
  }).length, [mergedStaff]);
  const separatedCount = useMemo(() => mergedStaff.filter(s => {
    const st = String(s.employmentStatus || '');
    return st === 'منفصل' || st === 'مستقيل' || st === 'مفصول' || st === 'إنهاء خدمة';
  }).length, [mergedStaff]);
  const linkedCount = useMemo(() => mergedStaff.filter(s => s.isLinked && isStaffInTotalCadre(s)).length, [mergedStaff]);
  const officialRosterCount = useMemo(() => mergedStaff.filter(s => s.isOfficial).length, [mergedStaff]);

  // فتح نافذة تصنيف الخروج من الكادر (تقاعد / نقل / انفصال)
  const handleOpenDeactivateModal = (staffMember: any) => {
    setStatusModalStaff(staffMember);
    setStatusForm({
      employmentStatus: staffMember.employmentStatus && staffMember.employmentStatus !== 'مستمر' ? staffMember.employmentStatus : 'متقاعد',
      statusOrderNumber: staffMember.statusOrderNumber || '',
      statusDate: staffMember.statusDate || new Date().toISOString().split('T')[0],
      statusNotes: staffMember.statusNotes || ''
    });
  };

  // تأكيد تصنيف وإخراج المنتسب من الكادر الفعلي
  const handleConfirmStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalStaff) return;
    setSavingStatus(true);
    try {
      await syncStaffMemberChange(
        {
          ...statusModalStaff,
          isActive: false,
          employmentStatus: statusForm.employmentStatus,
          statusOrderNumber: statusForm.statusOrderNumber,
          statusDate: statusForm.statusDate,
          statusNotes: statusForm.statusNotes,
          firestoreDocId: statusModalStaff.firestoreDocId || null,
          id: statusModalStaff.id || null,
        },
        statusModalStaff,
        profile || user
      );
      await logActivity(
        profile || user,
        `تصنيف خروج منتسب (${statusForm.employmentStatus})`,
        `تم تصنيف المنتسب (${statusModalStaff.name}) كـ (${statusForm.employmentStatus}) ونقله لأسفل الجدول وتعطيل حسابه`,
        { employeeName: statusModalStaff.name, status: statusForm.employmentStatus, orderNumber: statusForm.statusOrderNumber }
      );
      await fetchStaffFromServer();
      globalShowAlert(`تم تصنيف وإخراج المنتسب "${statusModalStaff.name}" بنجاح (${statusForm.employmentStatus}) ونقله لأسفل الجدول`, 'success');
      setStatusModalStaff(null);
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل تحديث حالة المنتسب: ' + (err?.message || ''), 'error');
    } finally {
      setSavingStatus(false);
    }
  };

  // إطفاء أو إعادة تفعيل المنتسب وتحديث الهيكلية والصلاحيات أوتوماتيكياً
  const handleToggleStaffActive = (staffMember: any) => {
    const isCurrentlyActive = staffMember.isActive !== false;

    if (isCurrentlyActive) {
      handleOpenDeactivateModal(staffMember);
    } else {
      globalShowConfirm(
        `هل ترغب في إعادة تفعيل المنتسب "${staffMember.name}" وإعادته للكادر الفعلي المستمر بالقسم؟\n\n• سيعود للظهور في أعلى الجدول ضمن الكادر الفعلي.\n• سيتم احتسابه مجدداً ضمن العدد الفعلي لكادر القسم.\n• سيتم إعادة تنشيط حسابه وصلاحياته السابقة في النظام.`,
        async () => {
          try {
            await syncStaffMemberChange(
              {
                ...staffMember,
                isActive: true,
                employmentStatus: 'مستمر',
                firestoreDocId: staffMember.firestoreDocId || null,
                id: staffMember.id || null,
              },
              staffMember,
              profile || user
            );
            await logActivity(
              profile || user,
              'إعادة تفعيل منتسب',
              `تمت إعادة تفعيل المنتسب (${staffMember.name}) وتنشيط حسابه وإعادته للكادر الفعلي المستمر`,
              { employeeName: staffMember.name, status: 'active' }
            );
            globalShowAlert(`تمت إعادة تفعيل المنتسب "${staffMember.name}" وإعادته للكادر الفعلي بنجاح`, 'success');
          } catch (err: any) {
            console.error(err);
            globalShowAlert('فشل تحديث حالة المنتسب: ' + (err?.message || ''), 'error');
          }
        }
      );
    }
  };

  // Sync / Seed all official staff members to Firestore users_login, Org Chart, and Homepage Cards
  const handleSyncAllOfficialStaff = async () => {
    setSyncingAll(true);
    try {
      const res = await runFullSystemSync(profile || user);
      globalShowAlert(
        `تمت المزامنة الشاملة بنجاح! تم إنشاء ${res.createdAccounts} حساب جديد، وتحديث ${res.updatedRoster} سجل رسمي، ومزامنة ${res.syncedBranches} تشكيلاً وبطاقة بالواجهة والهيكلية التنظيمية.`, 
        'success'
      );
    } catch (err: any) {
      console.error(err);
      globalShowAlert('حدث خطأ أثناء المزامنة: ' + (err?.message || ''), 'error');
    } finally {
      setSyncingAll(false);
    }
  };

  // Quick link single staff member
  const handleLinkSingleStaff = async (staffMember: any) => {
    try {
      await syncStaffMemberChange(staffMember, null, profile || user);
      globalShowAlert(`تم إنشاء وربط حساب المنتسب "${staffMember.name}" بصلاحيات شعبته والهيكلية بنجاح!`, 'success');
    } catch (e: any) {
      globalShowAlert('فشل ربط الحساب: ' + (e?.message || ''), 'error');
    }
  };

  // Open Edit / Add Modal
  const handleOpenModal = (staffMember: any = null) => {
    if (!effectiveCanEdit) {
      globalShowAlert('عذراً، ليست لديك صلاحية لإضافة أو تعديل سجلات الموظفين', 'error');
      return;
    }
    if (staffMember) {
      setEditingStaff(staffMember);
      setFormData({
        name: staffMember.name || '',
        jobTitle: staffMember.jobTitle || '',
        position: staffMember.position || '',
        education: staffMember.education || '',
        department: staffMember.department || '',
        unit: staffMember.unit || '',
        role: staffMember.role || 'employee',
        employmentType: staffMember.employmentType || 'ملاك',
        isActive: staffMember.isActive !== false,
        fingerprintNumber: staffMember.fingerprintNumber || '',
        overtimeHours: staffMember.overtimeHours || '',
        vacationDays: staffMember.vacationDays || '',
        absenceDays: staffMember.absenceDays || '',
        employmentStatus: staffMember.employmentStatus || (staffMember.isActive === false ? 'منقول' : 'مستمر'),
        statusOrderNumber: staffMember.statusOrderNumber || '',
        statusDate: staffMember.statusDate || '',
        statusNotes: staffMember.statusNotes || ''
      });
    } else {
      setEditingStaff(null);
      setFormData({
        name: '', jobTitle: '', position: '', education: '', department: 'الإدارة والحاسبة', unit: '', role: 'employee', employmentType: 'ملاك', isActive: true, fingerprintNumber: '', overtimeHours: '', vacationDays: '', absenceDays: '', employmentStatus: 'مستمر', statusOrderNumber: '', statusDate: '', statusNotes: ''
      });
    }
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCanEdit) {
      globalShowAlert('عذراً، ليست لديك صلاحية لإضافة أو تعديل سجلات الموظفين', 'error');
      return;
    }

    const isOut = formData.employmentStatus !== 'مستمر' || formData.isActive === false;
    const targetDocId = editingStaff?.firestoreDocId || editingStaff?.id || null;
    const targetId = editingStaff?.id || targetDocId;

    const updatedMember = {
      ...(editingStaff || {}),
      ...formData,
      isActive: !isOut,
      employmentStatus: formData.employmentStatus || (isOut ? 'منقول' : 'مستمر'),
      firestoreDocId: targetDocId,
      id: targetId,
    };

    // 1. التحديث الفوري فائق السرعة للواجهة (Optimistic UI Update) بدون أي تأخير على الإطلاق
    setFirestoreUsers(prev => {
      const copy = [...prev];
      const matchIdx = copy.findIndex(u => 
        (targetDocId && u.id === targetDocId) ||
        (targetId && (u.id === targetId || u.username === targetId)) ||
        (editingStaff?.name && (u.name === editingStaff.name || u.displayName === editingStaff.name))
      );
      if (matchIdx >= 0) {
        copy[matchIdx] = { ...copy[matchIdx], ...updatedMember };
      } else {
        copy.push({ ...updatedMember, id: targetDocId || targetId || `user_${Date.now()}` });
      }
      return copy;
    });

    // إغلاق النافذة فوراً وإشعار المستخدم بالحفظ الفوري
    setShowModal(false);
    globalShowAlert('تم حفظ بيانات المنتسب وتحديث السجل فوراً!', 'success');

    // 2. المزامنة في الخلفية عبر سيرفر فايربيس بدون تجميد أو تأخير الواجهة
    (async () => {
      try {
        await syncStaffMemberChange(
          updatedMember,
          editingStaff,
          profile || user
        );

        await logActivity(
          profile || user,
          editingStaff ? 'تعديل بيانات موظف' : 'إضافة موظف للملاك',
          `تم ${editingStaff ? 'تعديل بيانات' : 'إضافة'} الموظف (${formData.name}) - الشعبة: (${formData.department})، العنوان: (${formData.jobTitle || '-'}), المنصب: (${formData.position || '-'}), الحالة: (${formData.employmentStatus || 'مستمر'})`,
          {
            employeeName: formData.name,
            targetEmployeeName: formData.name,
            employeeId: targetDocId || targetId || '',
            targetEmployeeId: targetDocId || targetId || '',
            department: formData.department,
            jobTitle: formData.jobTitle,
            status: formData.employmentStatus,
            category: 'data_edit'
          }
        );

        // تحديث هادئ في الخلفية
        fetchStaffFromServer().catch(() => {});
      } catch (err: any) {
        console.error('Background staff sync error:', err);
      }
    })();
  };

  const handleDelete = (member: any) => {
    if (!canDeleteStaff) {
      globalShowAlert('عذراً، صلاحية حذف وتعديل سجلات الموظفين محصورة بموظفي وحدة الجودة وإدارة القسم والمبرمج', 'error');
      return;
    }

    const memberName = member.name || member.displayName || '';
    globalShowConfirm(
      `هل أنت متأكد من حذف سجل المنتسب "${memberName}" نهائياً من قاعدة البيانات والنظام؟\n\n• سيتم حذف السجل نهائياً وحفظ التغيير فوراً.\n• لن يتم احتساب المنتسب ضمن الكادر أو أي إحصائية.\n• تم منح صلاحية الحذف لموظفي وحدة الجودة وإدارة القسم.`,
      async () => {
        try {
          const docId = member.firestoreDocId || member.id;
          const cleanKey = staffNameKey(memberName);

          // 1. تحديث فوري وسريع للواجهة
          setDeletedStaffNames(prev => {
            const arr = Array.from(new Set([...prev, cleanKey]));
            try { localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(arr)); } catch {}
            return arr;
          });

          setFirestoreUsers(prev => {
            const updated = prev.filter(u => {
              if (docId && (u.id === docId || u.firestoreDocId === docId)) return false;
              if (memberName && isNameMatch(u.name || u.displayName || '', memberName)) return false;
              return true;
            });
            writeStaffCache(updated);
            return updated;
          });

          // 2. الحذف من فايربيس وقاعدة البيانات
          if (member.firestoreDocId) {
            try {
              await deleteDoc(doc(db, 'users_login', member.firestoreDocId));
            } catch (delErr) {
              await saveStaffViaServer({ action: 'delete', docId: member.firestoreDocId, lookupId: member.id, lookupName: memberName });
            }
          } else {
            await saveStaffViaServer({ action: 'delete', lookupId: member.id, lookupName: memberName });
          }

          // 3. كتابة شاهد الحذف في Firestore لضمان عدم عودته نهائياً
          try {
            await setDoc(doc(db, 'deleted_staff_records', cleanKey || `del_${Date.now()}`), {
              id: member.id || docId || '',
              name: memberName,
              deletedAt: serverTimestamp(),
              deletedBy: profile?.name || user?.displayName || 'موظف وحدة الجودة',
              department: profile?.department || 'وحدة الجودة وتقييم الأداء المؤسسي'
            }, { merge: true });
          } catch {}

          // 4. تسجيل النشاط
          await logActivity(
            profile || user,
            'حذف منتسب من الملاك',
            `قام (${profile?.name || user?.displayName || 'موظف وحدة الجودة'}) بحذف سجل المنتسب (${memberName}) نهائياً من سجل الملاك والنظام`,
            { employeeId: docId || member.id, employeeName: memberName }
          );

          window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { count: mergedStaff.length - 1 } }));
          globalShowAlert(`تم حذف سجل المنتسب "${memberName}" نهائياً وحفظ التغييرات بنجاح!`, 'success');
        } catch (err: any) {
          console.error(err);
          globalShowAlert('حدث خطأ أثناء الحذف: ' + (err?.message || ''), 'error');
        }
      }
    );
  };

  // Quick Dispatch (Send Course / Bonus & Title Change / Committee)
  const handleOpenDispatch = (member: any, defaultAction: 'courses' | 'bonuses_title' | 'committees' = 'courses') => {
    const isContract = isStaffContract(member);
    setDispatchStaff(member);
    setDispatchType(isContract ? 'committees' : defaultAction);
    setDispatchTitle('');
    setDispatchDetails('');
    setDispatchOrderNumber('');
    setDispatchRoleInCommittee('عضو');
    setDispatchCommitteeType('دائمة');
    setDispatchNewJobTitle(member?.jobTitle || '');
    setDispatchNewGrade(member?.grade || '');
    setDispatchNewStage(member?.stage || '');
    setDispatchAttachment(null);
    setDispatchAttachmentName('');
  };

  const handleSubmitDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchStaff) return;
    if (!dispatchTitle.trim()) {
      globalShowAlert('يرجى كتابة عنوان الأمر / الدورة / العلاوة', 'warning');
      return;
    }

    setSendingDispatch(true);
    try {
      if (dispatchType === 'committees') {
        // Add to department_staff_committees
        await addDoc(collection(db, 'department_staff_committees'), {
          employeeName: dispatchStaff.name,
          employeeId: dispatchStaff.firestoreDocId || dispatchStaff.id,
          employeeUsername: dispatchStaff.id || dispatchStaff.username || '',
          department: dispatchStaff.department,
          jobTitle: dispatchStaff.jobTitle || '',
          committeeName: dispatchTitle.trim(),
          roleInCommittee: dispatchRoleInCommittee,
          orderNumber: dispatchOrderNumber.trim(),
          orderDate: new Date().toISOString().split('T')[0],
          committeeType: dispatchCommitteeType,
          status: 'مستمرة',
          notes: dispatchDetails.trim(),
          nominatedBy: 'وحدة تقييم الأداء',
          nominationStatus: 'مكلف ومسجل رسمياً',
          attachment: dispatchAttachment || null,
          attachmentName: dispatchAttachmentName || '',
          attachmentType: dispatchAttachmentType,
          createdAt: serverTimestamp()
        });
        await logActivity(
          profile || user,
          'تكليف بلجنة بالملف الشخصي',
          `تم تكليف المنتسب (${dispatchStaff.name}) باللجنة (${dispatchTitle.trim()}) برقم أمر ${dispatchOrderNumber.trim() || '-'} وإرسالها لملفه الشخصي`,
          { employeeName: dispatchStaff.name, committeeName: dispatchTitle.trim() }
        );
        globalShowAlert(`تم تكليف المنتسب "${dispatchStaff.name}" باللجنة وإرسالها لملفه الشخصي بنجاح!`, 'success');
      } else {
        // إذا كان الإجراء تغيير عنوان أو علاوة وترفيع، نزامن مباشرة مع جدول الملاك
        if (dispatchType === 'bonuses_title' && (dispatchNewJobTitle.trim() || dispatchNewGrade.trim() || dispatchNewStage.trim())) {
          await syncStaffMemberChange({
            ...dispatchStaff,
            jobTitle: dispatchNewJobTitle.trim() || dispatchStaff.jobTitle,
            grade: dispatchNewGrade.trim() || dispatchStaff.grade,
            stage: dispatchNewStage.trim() || dispatchStaff.stage,
          }, dispatchStaff, profile || user);
          await fetchStaffFromServer();
        }

        // Add to central_employee_records (courses or bonuses_title)
        const allTargets = Array.from(new Set([
          dispatchStaff.firestoreDocId,
          dispatchStaff.id,
          dispatchStaff.username,
          dispatchStaff.name
        ].filter(Boolean) as string[]));

        const recordPayload: any = {
          type: dispatchType,
          title: dispatchTitle.trim(),
          details: dispatchDetails.trim(),
          orderNumber: dispatchOrderNumber.trim(),
          targetEmployees: allTargets,
          targetEmployeeNames: [dispatchStaff.name],
          addedBy: 'وحدة الجودة وتقييم الأداء المؤسسي',
          attachment: dispatchAttachment || null,
          attachmentName: dispatchAttachmentName || '',
          attachmentType: dispatchAttachmentType,
          timestamp: serverTimestamp()
        };

        if (dispatchType === 'bonuses_title') {
          if (dispatchNewJobTitle.trim()) recordPayload.newJobTitle = dispatchNewJobTitle.trim();
          if (dispatchNewGrade.trim()) recordPayload.newGrade = dispatchNewGrade.trim();
          if (dispatchNewStage.trim()) recordPayload.newStage = dispatchNewStage.trim();
        }

        await addDoc(collection(db, 'central_employee_records'), recordPayload);

        const typeLabel = dispatchType === 'courses' ? 'الدورة التدريبية' : 'العلاوة وتغيير العنوان';
        await logActivity(
          profile || user,
          dispatchType === 'courses' ? 'إرسال دورة للملف الشخصي' : 'إرسال علاوة وترقية للملف الشخصي',
          `تم إرسال ${typeLabel} (${dispatchTitle.trim()}) للمنتسب (${dispatchStaff.name}) لملفه الشخصي${dispatchType === 'bonuses_title' && dispatchNewJobTitle.trim() ? ` [تم تحديث العنوان في جدول الملاك إلى: ${dispatchNewJobTitle.trim()}]` : ''}`,
          { employeeName: dispatchStaff.name, title: dispatchTitle.trim(), type: dispatchType }
        );
        globalShowAlert(`تم إرسال ${typeLabel} للمنتسب "${dispatchStaff.name}" وتحديث بياناته في جدول الملاك بنجاح!`, 'success');
      }

      setDispatchStaff(null);
      setDispatchAttachment(null);
      setDispatchAttachmentName('');
      setDispatchNewJobTitle('');
      setDispatchNewGrade('');
      setDispatchNewStage('');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل الإرسال: ' + (err?.message || ''), 'error');
    } finally {
      setSendingDispatch(false);
    }
  };

  // Export Table to Excel
  const handleExportExcel = async () => {
    if (filteredData.length === 0) {
      globalShowAlert('لا توجد بيانات لتصديرها', 'warning');
      return;
    }
    const exportRows = filteredData.map(s => {
      const active = isStaffActive(s);
      let statusLabel = 'مفعل ومستمر في الكادر';
      if (s.employmentStatus === 'متقاعد') statusLabel = 'محال إلى التقاعد';
      else if (s.employmentStatus === 'منقول' || !active) statusLabel = 'منقول خارج ملاك القسم';
      else if (s.employmentStatus === 'منفصل' || s.employmentStatus === 'مستقيل' || s.employmentStatus === 'مفصول') statusLabel = 'منفصل عن الخدمة';

      return {
        ...s,
        statusLabel,
        statusOrderNumber: s.statusOrderNumber || '—',
        statusNotes: s.statusNotes || '—',
        accountStatus: s.isLinked ? (active ? `مرتبط بالحساب (${s.role || 'موظف'})` : 'حساب معطل (خارج الكادر)') : 'غير مرتبط بحساب'
      };
    });

    await exportReportXlsx({
      fileName: `جدول_ملاك_ومنتسبي_قسم_التنسيق_والمتابعة_${new Date().toISOString().split('T')[0]}`,
      title: 'قسم التنسيق والمتابعة المركزي - جدول ملاك ومنتسبي القسم الرسمي',
      meta: `تاريخ التصدير: ${new Date().toLocaleDateString('ar-IQ')} | إجمالي الكادر: ${filteredData.length} موظف`,
      fields: STAFF_EXPORT_FIELDS,
      rows: exportRows
    });

    await logActivity(
      profile || user,
      'تصدير جدول الملاك إكسل',
      `تم تصدير جدول ملاك ومنتسبي القسم إلى ملف Excel (${filteredData.length}) موظف`,
      { totalRows: filteredData.length, category: 'excel' }
    );
  };

  // حظر عرض الأرقام القديمة أو غير المكتملة (72) نهائياً: الانتظار حتى اكتمال 74 سجلاً أو مهلة الأمان
  if ((firestoreUsers.length < 74 || loading) && !timedOutFallback) {
    return (
      <div className="w-full min-h-[380px] flex flex-col items-center justify-center p-12 bg-white/40 dark:bg-slate-900/40 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 backdrop-blur-md">
        <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 animate-spin mb-4">
          <RefreshCw className="w-5 h-5" />
        </div>
        <h3 className="text-base font-black text-slate-800 dark:text-white mb-1.5">جاري مزامنة وتحديث جدول ملاك القسم...</h3>
        <p className="text-xs font-semibold text-slate-400">يتم جلب سجلات الكادر الفعلي والمتقاعدين وحسابات الصلاحيات المحدثة</p>
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8" dir="rtl">
      
      {/* ── البطاقات الإحصائية العلوية: سرة واحد كامل يضم كافة الفئات بما فيها المنسبين والمجازين ── */}
      <div className="flex flex-row items-stretch gap-2 sm:gap-2.5 mb-6 overflow-x-auto pb-1.5 custom-scrollbar w-full">
        {/* 1. الكادر الكلي (يكون الأول دائماً) */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'total_cadre' || filterActive === 'active' ? 'all' : 'total_cadre')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'total_cadre' || filterActive === 'active'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400'
              : 'bg-white dark:bg-slate-800/80 border-emerald-200/60 dark:border-emerald-800/60 text-slate-800 dark:text-white hover:border-emerald-400 shadow-sm'
          }`}
          title="تصفية: الكادر الكلي للقسم (يشمل المستمرين والمنسبين خارج القسم والمجازين إجازات طويلة)"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'total_cadre' || filterActive === 'active' ? 'bg-white/20 text-white' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
          }`}>
            <UserCheck className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'total_cadre' || filterActive === 'active' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {totalCadreCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'total_cadre' || filterActive === 'active' ? 'text-emerald-100' : 'text-emerald-600 dark:text-emerald-400'}`}>
            الكادر الكلي
          </div>
        </button>

        {/* 2. الملاك الدائم */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'permanent' ? 'all' : 'permanent')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'permanent'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400'
              : 'bg-white dark:bg-slate-800/80 border-emerald-200/60 dark:border-emerald-800/60 text-slate-800 dark:text-white hover:border-emerald-400 shadow-sm'
          }`}
          title="تصفية: الموظفون المثبتون على الملاك الدائم"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'permanent' ? 'bg-white/20 text-white' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
          }`}>
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'permanent' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {permanentCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'permanent' ? 'text-emerald-100' : 'text-emerald-600 dark:text-emerald-400'}`}>
            الملاك (الدائم)
          </div>
        </button>

        {/* 3. العقود الوزارية والتشغيلية */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'contracts' ? 'all' : 'contracts')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'contracts'
              ? 'bg-amber-600 text-white border-amber-500 shadow-md shadow-amber-500/25 ring-2 ring-amber-400'
              : 'bg-white dark:bg-slate-800/80 border-amber-200/60 dark:border-amber-800/60 text-slate-800 dark:text-white hover:border-amber-400 shadow-sm'
          }`}
          title="تصفية: موظفو العقود الوزارية وقرار 315"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'contracts' ? 'bg-white/20 text-white' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
          }`}>
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'contracts' ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`}>
            {contractsCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'contracts' ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`}>
            العقود (الوزارية)
          </div>
        </button>

        {/* 4. إجمالي السجل - يخفى تلقائياً في وحدة الجودة */}
        {!hideTotalRegister && (
          <button
            type="button"
            onClick={() => { setFilterActive('all'); setSelectedDept('all'); }}
            className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
              filterActive === 'all'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/25 ring-2 ring-indigo-400'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/70 text-slate-800 dark:text-white hover:border-indigo-400 shadow-sm'
            }`}
            title="عرض جميع منتسبي القسم"
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              filterActive === 'all' ? 'bg-white/20 text-white' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
            }`}>
              <Briefcase className="w-4 h-4" />
            </div>
            <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'all' ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
              {mergedStaff.length}
            </div>
            <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'all' ? 'text-indigo-100' : 'text-slate-400'}`}>
              إجمالي السجل
            </div>
          </button>
        )}

        {/* 3. المنسبين */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'deputed' ? 'all' : 'deputed')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'deputed'
              ? 'bg-teal-600 text-white border-teal-500 shadow-md shadow-teal-500/25 ring-2 ring-teal-400'
              : 'bg-white dark:bg-slate-800/80 border-teal-200/60 dark:border-teal-800/60 text-slate-800 dark:text-white hover:border-teal-400 shadow-sm'
          }`}
          title="تصفية: الموظفون المنسبون من وإلى تشكيلات وأقسام أخرى"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'deputed' ? 'bg-white/20 text-white' : 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20'
          }`}>
            <Building2 className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'deputed' ? 'text-white' : 'text-teal-600 dark:text-teal-400'}`}>
            {deputedCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'deputed' ? 'text-teal-100' : 'text-teal-600 dark:text-teal-400'}`}>
            المنسبون
          </div>
        </button>

        {/* 4. المجازين */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'on_leave' ? 'all' : 'on_leave')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'on_leave'
              ? 'bg-amber-500 text-white border-amber-400 shadow-md shadow-amber-500/25 ring-2 ring-amber-300'
              : 'bg-white dark:bg-slate-800/80 border-amber-200/60 dark:border-amber-800/60 text-slate-800 dark:text-white hover:border-amber-400 shadow-sm'
          }`}
          title="تصفية: الموظفون المجازون (إجازات أمومة، مرضية، خمس سنوات، أو اعتيادية)"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'on_leave' ? 'bg-white/20 text-white' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
          }`}>
            <Calendar className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'on_leave' ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`}>
            {onLeaveCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'on_leave' ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`}>
            المجازون
          </div>
        </button>

        {/* 5. المتقاعدون */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'retired' ? 'all' : 'retired')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'retired'
              ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-500/25 ring-2 ring-purple-400'
              : 'bg-white dark:bg-slate-800/80 border-purple-200/60 dark:border-purple-800/60 text-slate-800 dark:text-white hover:border-purple-400 shadow-sm'
          }`}
          title="تصفية: المتقاعدون"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'retired' ? 'bg-white/20 text-white' : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
          }`}>
            <Award className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'retired' ? 'text-white' : 'text-purple-600 dark:text-purple-400'}`}>
            {retiredCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'retired' ? 'text-purple-100' : 'text-purple-600 dark:text-purple-400'}`}>
            المتقاعدون
          </div>
        </button>

        {/* 6. المنقولون خارج القسم */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'transferred' ? 'all' : 'transferred')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'transferred'
              ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-500/25 ring-2 ring-blue-400'
              : 'bg-white dark:bg-slate-800/80 border-blue-200/60 dark:border-blue-800/60 text-slate-800 dark:text-white hover:border-blue-400 shadow-sm'
          }`}
          title="تصفية: المنقولون خارج القسم"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'transferred' ? 'bg-white/20 text-white' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
          }`}>
            <ArrowRightLeft className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'transferred' ? 'text-white' : 'text-blue-600 dark:text-blue-400'}`}>
            {movedCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'transferred' ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'}`}>
            المنقولون
          </div>
        </button>

        {/* 7. المنفصلون والمستقيلون */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'separated' ? 'all' : 'separated')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'separated'
              ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-500/25 ring-2 ring-rose-400'
              : 'bg-white dark:bg-slate-800/80 border-rose-200/60 dark:border-rose-800/60 text-slate-800 dark:text-white hover:border-rose-400 shadow-sm'
          }`}
          title="تصفية: المنفصلون والمستقيلون"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'separated' ? 'bg-white/20 text-white' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
          }`}>
            <UserMinus className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'separated' ? 'text-white' : 'text-rose-600 dark:text-rose-400'}`}>
            {separatedCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'separated' ? 'text-rose-100' : 'text-rose-600 dark:text-rose-400'}`}>
            المنفصلون
          </div>
        </button>
      </div>

      {/* ── شريط الأدوات والبحث وأزرار الإجراءات ── */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 mb-6">
        <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث بالاسم، العنوان الوظيفي، المنصب، أو الشعبة..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm"
            />
          </div>

          <div className="relative">
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
            >
              <option value="all">🏢 جميع تشكيلات وشعب القسم ({totalCadreCount})</option>
              {departments.map((dept: any) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
            >
              <option value="total_cadre">الكادر الكلي للقسم ({totalCadreCount})</option>
              <option value="permanent">الملاك الدائم فقط ({permanentCount})</option>
              <option value="contracts">العقود الوزارية فقط ({contractsCount})</option>
              <option value="deputed">المنسبون ({deputedCount})</option>
              <option value="on_leave">المجازون ({onLeaveCount})</option>
              <option value="all">سجل القسم الشامل مع المتقاعدين والمنقولين ({mergedStaff.length})</option>
              <option value="inactive">جميع الخارجين من الكادر ({transferredCount})</option>
              <option value="retired">المتقاعدون فقط ({retiredCount})</option>
              <option value="transferred">المنقولون خارج القسم فقط ({movedCount})</option>
              <option value="separated">المنفصلون والمستقيلون فقط ({separatedCount})</option>
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* أزرار الإجراءات الجماعية */}
        <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex-1 lg:flex-initial px-4 py-3 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs sm:text-sm rounded-2xl shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition-all"
            title="تصدير جدول الملاك بالكامل إلى ملف إكسل منسق"
          >
            <Download className="w-4 h-4" />
            <span>تصدير إكسل</span>
          </button>

          {effectiveCanEdit && (
            <button 
              onClick={() => handleOpenModal()} 
              className="flex-1 lg:flex-initial px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs sm:text-sm rounded-2xl shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all"
            >
              <Plus className="w-4 h-4" /> إضافة منتسب جديد
            </button>
          )}
        </div>
      </div>

      {/* ── شريط أدوات التحكم بسلايد الجدول والتكبير والتصغير والملاءمة ── */}
      <TableControlToolbar
        containerRef={tableContainerRef}
        zoom={tableZoom}
        onZoomChange={setTableZoom}
        targetContentWidth={1650}
        tableName="جدول ملاك ومنتسبي وعقود القسم"
        className="mb-4"
      />

      {/* ── جدول عرض أسماء وملاك ومنتسبي القسم ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm">
        <div 
          ref={tableContainerRef} 
          className="overflow-x-auto transition-transform duration-150 origin-top-right"
          style={{ zoom: tableZoom }}
        >
          <table className="w-full text-sm text-right min-w-[1450px]">
            <thead className="bg-slate-100 dark:bg-slate-900/80 text-indigo-900 dark:text-indigo-300">
              <tr>
                <th className="p-4 font-black w-12 text-center">ت</th>
                <th className="p-4 font-black">اسم الموظف</th>
                <th className="p-4 font-black">العنوان الوظيفي</th>
                <th className="p-4 font-black">المنصب / الملاحظات الرسمية</th>
                <th className="p-4 font-black">التحصيل الدراسي</th>
                <th className="p-4 font-black">مكان العمل (الشعبة / الوحدة)</th>
                <th className="p-4 font-black text-center">حساب النظام والصلاحيات</th>
                <th className="p-4 font-black text-center">رقم البصمة</th>
                <th className="p-4 font-black text-center">إجراءات المتابعة والتكليف</th>
                {effectiveCanEdit && <th className="p-4 font-black text-center w-28">إجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/50 text-slate-700 dark:text-slate-300 font-bold">
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={effectiveCanEdit ? 10 : 9} className="p-10 text-center text-slate-500">
                    لا توجد نتائج مطابقة لبحثك.
                  </td>
                </tr>
              ) : (
                filteredData.map((staffMember, idx) => {
                  const cadreStatus = getStaffCadreStatus(staffMember);
                  const isOutOfCadre = !isStaffInTotalCadre(staffMember);
                  const isContract = isStaffContract(staffMember);
                  const isFirstPermanent = !isOutOfCadre && !isContract && idx === 0 && (filterActive === 'all' || filterActive === 'total_cadre');
                  const isFirstContract = !isOutOfCadre && isContract && (idx === 0 || !isStaffContract(filteredData[idx - 1])) && filterActive !== 'permanent';
                  const isFirstTransferred = isOutOfCadre && (idx === 0 || isStaffInTotalCadre(filteredData[idx - 1])) && filterActive !== 'inactive';
                  
                  return (
                    <React.Fragment key={staffMember.firestoreDocId || staffMember.id || idx}>
                      {/* خط فاصل مميز للملاك الدائم */}
                      {isFirstPermanent && (
                        <tr key="permanent-cadre-divider" className="bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/15 border-y-2 border-emerald-400 dark:border-emerald-700">
                          <td colSpan={effectiveCanEdit ? 10 : 9} className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2.5 text-emerald-900 dark:text-emerald-200 font-black text-xs sm:text-sm flex-wrap">
                              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                              <span>سجلات الملاك الدائم الرسمي ({permanentCount} موظف مثبت):</span>
                              <span className="text-emerald-700 dark:text-emerald-300 font-bold text-xs bg-emerald-100/80 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-700">كادر الملاك الدائم للقسم</span>
                            </div>
                          </td>
                        </tr>
                      )}

                      {/* خط فاصل مميز للعقود الوزارية */}
                      {isFirstContract && (
                        <tr key="contracts-cadre-divider" className="bg-gradient-to-r from-amber-500/20 via-orange-500/10 to-amber-500/20 border-y-2 border-amber-400 dark:border-amber-700">
                          <td colSpan={effectiveCanEdit ? 10 : 9} className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2.5 text-amber-900 dark:text-amber-200 font-black text-xs sm:text-sm flex-wrap">
                              <FileSpreadsheet className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                              <span>سجلات العقود الوزارية والتشغيلية ({contractsCount} موظف):</span>
                              <span className="text-amber-800 dark:text-amber-300 font-bold text-xs bg-amber-100/80 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-300 dark:border-amber-700">كادر العقود الوزارية وقرار 315</span>
                            </div>
                          </td>
                        </tr>
                      )}

                      {/* خط فاصل مميز للكادر المتقاعد والمنقول والمنفصل */}
                      {isFirstTransferred && (
                        <tr key="transferred-cadre-divider" className="bg-gradient-to-r from-purple-500/20 via-amber-500/10 to-rose-500/20 border-y-2 border-amber-300 dark:border-amber-700">
                          <td colSpan={effectiveCanEdit ? 10 : 9} className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-2 text-slate-800 dark:text-slate-200 font-black text-sm flex-wrap">
                              <UserMinus className="w-5 h-5 text-amber-500 animate-pulse" />
                              <span>سجلات الخارجين من كادر القسم ({transferredCount} موظف):</span>
                              <span className="text-purple-600 dark:text-purple-400">تقاعد ({retiredCount})</span>
                              <span>•</span>
                              <span className="text-amber-600 dark:text-amber-400">نقل خارج القسم ({movedCount})</span>
                              <span>•</span>
                              <span className="text-rose-600 dark:text-rose-400">انفصال واستقالة ({separatedCount})</span>
                            </div>
                          </td>
                        </tr>
                      )}

                      <tr 
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors ${
                          isOutOfCadre 
                            ? 'opacity-85 bg-slate-50/60 dark:bg-slate-900/40 border-r-4 border-r-amber-500' 
                            : isContract
                            ? 'bg-amber-50/20 dark:bg-amber-950/10 border-r-4 border-r-amber-400'
                            : 'border-r-4 border-r-emerald-500'
                        }`}
                      >
                        <td className="p-4 text-center text-slate-400 font-bold">
                          {isOutOfCadre ? (
                            <span className={`text-[11px] px-2 py-0.5 rounded-md font-black border ${
                              cadreStatus === 'منسب'
                                ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                : cadreStatus === 'متقاعد'
                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                : cadreStatus === 'منفصل'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}>
                              {cadreStatus === 'منسب' ? 'منسب' : cadreStatus === 'متقاعد' ? 'متقاعد' : cadreStatus === 'منفصل' ? 'منفصل' : 'منقول'}
                            </span>
                          ) : (
                            idx + 1
                          )}
                        </td>
                        
                        {/* اسم الموظف */}
                        <td className="p-4">
                          <div className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2 flex-wrap">
                            {isOutOfCadre ? (
                              <span title={`خارج الكادر الفعلي (${cadreStatus})`}><UserX className="w-4 h-4 text-amber-500 shrink-0" /></span>
                            ) : isContract ? (
                              <span title="عقد وزاري / تشغيلي"><FileSpreadsheet className="w-4 h-4 text-amber-500 shrink-0" /></span>
                            ) : (
                              <span title="كادر مستمر نشط على الملاك الدائم"><ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" /></span>
                            )}
                            <span className={isOutOfCadre ? 'text-slate-600 dark:text-slate-400 font-bold' : ''}>
                              {staffMember.name}
                            </span>
                            {!isOutOfCadre && (
                              isContract ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                  عقد وزاري
                                </span>
                              ) : (
                                <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                  ملاك دائم
                                </span>
                              )
                            )}
                            {staffMember.statusOrderNumber && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono" title={`أمر رقم ${staffMember.statusOrderNumber}${staffMember.statusDate ? ` في ${staffMember.statusDate}` : ''}`}>
                                أمر {staffMember.statusOrderNumber}
                              </span>
                            )}
                            {isOutOfCadre && staffMember.statusNotes && (
                              <span 
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                                  cadreStatus === 'منسب'
                                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                                title={cadreStatus === 'منسب' ? `الجهة المنسب إليها: ${staffMember.statusNotes}` : staffMember.statusNotes}
                              >
                                {cadreStatus === 'منسب' ? `منسب إلى: ${staffMember.statusNotes}` : staffMember.statusNotes}
                              </span>
                            )}
                            {staffMember.isOfficial && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                                ملاك رسمي
                              </span>
                            )}
                          </div>
                        </td>

                        {/* العنوان الوظيفي */}
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                            <span className="font-bold text-slate-800 dark:text-slate-200">{staffMember.jobTitle || '—'}</span>
                          </div>
                        </td>

                        {/* المنصب الحالي / الملاحظات الرسمية */}
                        <td className="p-4">
                          {staffMember.position ? (
                            <span className={`inline-block px-3 py-1 rounded-lg text-xs font-black border leading-relaxed ${
                              staffMember.isActive === false
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                                : staffMember.position.includes('مسؤول') || staffMember.position.includes('مدير')
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30'
                                : staffMember.position.includes('منسب') || staffMember.position.includes('اجازة') || staffMember.position.includes('إجازة')
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200 border-slate-200 dark:border-slate-600'
                            }`}>
                              {staffMember.position}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* التحصيل الدراسي */}
                        <td className="p-4">
                          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                            <GraduationCap className="w-4 h-4 shrink-0" />
                            <span>{staffMember.education || '—'}</span>
                          </div>
                        </td>

                        {/* مكان العمل */}
                        <td className="p-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-slate-900 dark:text-slate-100 font-black">{staffMember.department}</span>
                            {staffMember.unit && <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">{staffMember.unit}</span>}
                          </div>
                        </td>

                        {/* حساب النظام والصلاحيات والربط */}
                        <td className="p-4 text-center">
                          {staffMember.isActive === false ? (
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                                <UserX className="w-3.5 h-3.5 text-rose-500" />
                                <span>كادر منقول (حساب معطل)</span>
                              </span>
                              <span className="text-[10px] text-slate-400 font-bold">خارج الصلاحيات</span>
                            </div>
                          ) : staffMember.isLinked ? (
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                                <Key className="w-3.5 h-3.5 text-emerald-500" />
                                <span>حساب مفعل</span>
                              </span>
                              <Link
                                href={`/users?search=${encodeURIComponent(staffMember.name)}`}
                                target="_blank"
                                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
                              >
                                <span>الصلاحيات</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </div>
                          ) : (
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                غير مرتبط
                              </span>
                              {effectiveCanEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleLinkSingleStaff(staffMember)}
                                  className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>ربط بحساب</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* رقم البصمة */}
                        <td className="p-4 text-center">
                          <span className="font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                            {staffMember.fingerprintNumber || '—'}
                          </span>
                        </td>

                        {/* إرسال التكليفات والدورات والعلاوات */}
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            {/* إرسال دورة - للملاك الدائم فقط (العقود ليس لديهم دورات) */}
                            {!isContract && (
                              <button
                                type="button"
                                onClick={() => handleOpenDispatch(staffMember, 'courses')}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-xs font-black transition-all flex items-center gap-1"
                                title="إرسال دورة تدريبية للمنتسب"
                              >
                                <GraduationCap className="w-3.5 h-3.5" />
                                <span>دورة</span>
                              </button>
                            )}

                            {/* إرسال علاوة وتغيير عنوان - للملاك الدائم فقط (العقود ليس لديهم علاوات) */}
                            {!isContract && (
                              <button
                                type="button"
                                onClick={() => handleOpenDispatch(staffMember, 'bonuses_title')}
                                className="px-2.5 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 text-pink-700 dark:bg-pink-500/10 dark:hover:bg-pink-500/20 dark:text-pink-300 border border-pink-200 dark:border-pink-500/30 text-xs font-black transition-all flex items-center gap-1"
                                title="إرسال علاوة أو تغيير عنوان وظيفي"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>علاوة</span>
                              </button>
                            )}

                            {/* تكليف بلجنة */}
                            <button
                              type="button"
                              onClick={() => handleOpenDispatch(staffMember, 'committees')}
                              className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 dark:bg-teal-500/10 dark:hover:bg-teal-500/20 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 text-xs font-black transition-all flex items-center gap-1"
                              title="تكليف بلجنة خاصة بالقسم"
                            >
                              <Briefcase className="w-3.5 h-3.5" />
                              <span>لجنة</span>
                            </button>

                            {/* الملف الشخصي للموظف */}
                            <Link
                              href={`/employee-profile?id=${staffMember.firestoreDocId || staffMember.id}`}
                              target="_blank"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                              title="عرض الملف الشخصي للموظف"
                            >
                              <User className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </td>

                        {/* إجراءات التعديل والحذف والإطفاء/النقل */}
                        {effectiveCanEdit && (
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* زر إطفاء وتصنيف أو إعادة تفعيل */}
                              {isOutOfCadre ? (
                                <>
                                  <button 
                                    type="button"
                                    onClick={() => handleToggleStaffActive(staffMember)} 
                                    className="p-2 rounded-lg transition-colors border bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 border-emerald-200 dark:border-emerald-800"
                                    title="إعادة تفعيل المنتسب وإعادته للكادر الفعلي المستمر بالقسم"
                                  >
                                    <UserCheck className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDeactivateModal(staffMember)}
                                    className="p-2 rounded-lg transition-colors border bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 hover:bg-purple-100 border-purple-200 dark:border-purple-800"
                                    title="تعديل تصنيف الخروج (متقاعد / منقول / منفصل)"
                                  >
                                    <Sliders className="w-4 h-4" />
                                  </button>
                                </>
                              ) : (
                                <button 
                                  type="button"
                                  onClick={() => handleToggleStaffActive(staffMember)} 
                                  className="p-2 rounded-lg transition-colors border bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 border-rose-200 dark:border-rose-800"
                                  title="تصنيف خروج المنتسب (تقاعد / نقل / فصل - نقله لأسفل الجدول)"
                                >
                                  <UserX className="w-4 h-4" />
                                </button>
                              )}

                              <button 
                                onClick={() => handleOpenModal(staffMember)} 
                                className="p-2 bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"
                                title="تعديل بيانات المنتسب"
                              >
                                <Edit className="w-4 h-4" />
                              </button>

                              {canDeleteStaff && (
                                <button 
                                  type="button"
                                  onClick={() => handleDelete(staffMember)} 
                                  className="p-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-lg transition-colors border border-rose-200 dark:border-rose-800/80 shadow-sm"
                                  title="حذف المنتسب نهائياً من الملاك والنظام (صلاحية وحدة الجودة)"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      {/* ── ملخص العدادات السفلية ── */}
      <div className="mt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm font-bold text-slate-500 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex gap-6 flex-wrap">
          <div>إجمالي السجل: <span className="text-slate-800 dark:text-white text-base font-black">{mergedStaff.length} موظف</span></div>
          <div className="text-emerald-600 dark:text-emerald-400">الكادر الكلي: <span className="text-base font-black">{totalCadreCount} موظف</span></div>
          <div className="text-rose-600 dark:text-rose-400">الخارجون من الكادر: <span className="text-base font-black">{transferredCount} موظف</span></div>
          <div className="text-sky-600 dark:text-sky-400">الحسابات النشطة: <span className="text-base font-black">{linkedCount}</span></div>
        </div>
        <div className="text-xs text-slate-400">
          معتمد وفق سجلات الملاك الرسمية لقسم التنسيق والمتابعة المركزي - الكادر الكلي يشمل الملاك المستمر والمنسبين خارج القسم والمجازين إجازات طويلة
        </div>
      </div>

      {/* ── MODAL 1: ADD / EDIT STAFF MEMBER ── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-2xl border border-slate-200 dark:border-slate-800 shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-6 border-b border-slate-200 dark:border-slate-800 pb-4">
              {editingStaff ? 'تعديل بيانات المنتسب' : 'إضافة منتسب جديد للملاك'}
            </h3>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الاسم الكامل *</label>
                  <input 
                    required 
                    type="text" 
                    value={formData.name} 
                    onChange={e => setFormData({...formData, name: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">العنوان الوظيفي</label>
                  <input 
                    type="text" 
                    value={formData.jobTitle} 
                    onChange={e => setFormData({...formData, jobTitle: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">المنصب / الملاحظات الرسمية</label>
                  <input 
                    type="text" 
                    value={formData.position} 
                    onChange={e => setFormData({...formData, position: e.target.value})} 
                    placeholder="مثال: مسؤول شعبة، منسب إلى كركوك، إجازة أمومة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">التحصيل الدراسي</label>
                  <input 
                    type="text" 
                    value={formData.education} 
                    onChange={e => setFormData({...formData, education: e.target.value})} 
                    placeholder="مثال: بكالوريوس، ماجستير، دبلوم..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الشعبة الرسمية (نقل / تثبيت) *</label>
                  <select 
                    required
                    value={formData.department} 
                    onChange={e => setFormData({...formData, department: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                  >
                    {DIVISION_MAPPINGS.map(m => (
                      <option key={m.key} value={m.officialDeptName}>
                        {m.officialDeptName}
                      </option>
                    ))}
                    <option value="مكتب مدير القسم">مكتب مدير القسم</option>
                    <option value="أخرى / جهة منسب إليها">أخرى / جهة منسب إليها</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الصفة والمسؤولية (الربط بالهيكلية)</label>
                  <select 
                    value={formData.role} 
                    onChange={e => {
                      const newRole = e.target.value;
                      let updatedPos = formData.position;
                      if (newRole === 'branch_manager' && !formData.position.includes('مسؤول شعبة')) {
                        updatedPos = `مسؤول ${formData.department}`;
                      } else if (newRole === 'unit_manager' && formData.unit && !formData.position.includes('مسؤول وحدة')) {
                        updatedPos = `مسؤول ${formData.unit}`;
                      }
                      setFormData({...formData, role: newRole, position: updatedPos});
                    }} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500 text-indigo-600 dark:text-indigo-400"
                  >
                    <option value="employee">موظف اعتيادي</option>
                    <option value="branch_manager">⭐ مسؤول شعبة (يُزامن مع الهيكلية والواجهة)</option>
                    <option value="deputy_branch_manager">وكيل مسؤول شعبة</option>
                    <option value="unit_manager">مسؤول وحدة (يُزامن مع رئيس الوحدة بالهيكلية)</option>
                    <option value="deputy_manager_1">وكيل مدير قسم أول</option>
                    <option value="deputy_manager_2">وكيل مدير قسم ثانٍ</option>
                    <option value="department_manager">مدير القسم</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الوحدة (اختياري)</label>
                  <input 
                    type="text" 
                    value={formData.unit} 
                    onChange={e => setFormData({...formData, unit: e.target.value})} 
                    placeholder="مثال: وحدة البصمة، وحدة المستودعات..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">نوع التعيين</label>
                  <select 
                    value={formData.employmentType} 
                    onChange={e => setFormData({...formData, employmentType: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ملاك">ملاك دائم</option>
                    <option value="عقد">عقد وزاري</option>
                    <option value="منسب">منسب للقسم</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">رقم البصمة</label>
                  <input 
                    type="text" 
                    value={formData.fingerprintNumber} 
                    onChange={e => setFormData({...formData, fingerprintNumber: e.target.value})} 
                    placeholder="رقم البصمة الإلكتروني"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
              </div>

              {/* Sync Alert Banner */}
              <div className="p-3 bg-gradient-to-r from-indigo-500/10 via-cyan-500/10 to-emerald-500/10 border border-indigo-500/20 rounded-2xl flex items-center gap-2.5 text-xs text-indigo-900 dark:text-indigo-200 font-bold">
                <Sparkles className="w-5 h-5 text-indigo-500 shrink-0 animate-pulse" />
                <span>
                  ⚡ <strong>التزامن التلقائي الفوري نشط:</strong> عند حفظ التعديل، سينعكس تلقائياً على مخطط الهيكلية التنظيمية، وبطاقات واجهة النظام، وحساب الصلاحيات، وسجلات موظفي البصمة والإدارة بالتزامن.
                </span>
              </div>

              {/* تصنيف الكادر وحالة الاستمرار */}
              <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-indigo-500" />
                      <span>حالة المنتسب في كادر القسم:</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      حدد إذا كان الموظف مستمراً بالخدمة، أو منسباً لجهة أخرى، أو محالاً للتقاعد أو منقولاً
                    </p>
                  </div>
                  <select
                    value={formData.employmentStatus || 'مستمر'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({
                        ...formData,
                        employmentStatus: val,
                        isActive: val === 'مستمر'
                      });
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-2 text-sm font-black text-indigo-600 dark:text-indigo-400 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="مستمر">🟢 مستمر بالخدمة (ضمن الكادر الفعلي)</option>
                    <option value="منسب">🔵 منسب إلى (خارج الكادر - اذكر الجهة)</option>
                    <option value="متقاعد">🟣 محال إلى التقاعد (خارج الكادر)</option>
                    <option value="منقول">🟠 منقول خارج ملاك القسم (خارج الكادر)</option>
                    <option value="منفصل">🔴 منفصل أو مستقيل (خارج الكادر)</option>
                  </select>
                </div>

                {formData.employmentStatus && formData.employmentStatus !== 'مستمر' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-xs text-slate-500 font-bold mb-1">
                        {formData.employmentStatus === 'منسب'
                          ? 'رقم أمر التنسيب'
                          : formData.employmentStatus === 'متقاعد'
                          ? 'رقم أمر الإحالة'
                          : 'رقم أمر الانفكاك / القرار'}
                      </label>
                      <input
                        type="text"
                        value={formData.statusOrderNumber || ''}
                        onChange={(e) => setFormData({ ...formData, statusOrderNumber: e.target.value })}
                        placeholder="مثال: 5432"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 font-bold mb-1">
                        {formData.employmentStatus === 'منسب'
                          ? 'تاريخ أمر التنسيب'
                          : formData.employmentStatus === 'متقاعد'
                          ? 'تاريخ الإحالة'
                          : 'تاريخ الانفكاك / القرار'}
                      </label>
                      <input
                        type="date"
                        value={formData.statusDate || ''}
                        onChange={(e) => setFormData({ ...formData, statusDate: e.target.value })}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 font-bold mb-1">
                        {formData.employmentStatus === 'منسب' ? (
                          <span className="text-blue-600 dark:text-blue-400 font-black">الجهة المنسب إليها (المعنية) *</span>
                        ) : formData.employmentStatus === 'منقول' ? (
                          <span className="font-bold">جهة النقل *</span>
                        ) : (
                          <span>أسباب وملاحظات</span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={formData.statusNotes || ''}
                        onChange={(e) => setFormData({ ...formData, statusNotes: e.target.value })}
                        placeholder={
                          formData.employmentStatus === 'منسب'
                            ? 'مثال: شركة نفط ميسان، هيأة توزيع بغداد، مكتب السيد الوزير...'
                            : 'جهة النقل أو سبب الانفصال...'
                        }
                        className={`w-full bg-white dark:bg-slate-900 border rounded-xl px-3 py-2 text-xs font-bold ${
                          formData.employmentStatus === 'منسب'
                            ? 'border-blue-400 focus:border-blue-600 text-blue-900 dark:text-blue-200'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowModal(false)} className="px-6 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                  إلغاء
                </button>
                <button type="submit" className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20">
                  حفظ البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: QUICK DISPATCH TO EMPLOYEE PROFILE (دورة / علاوة وتغيير عنوان / تكليف بلجنة) ── */}
      {dispatchStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-indigo-500" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  إرسال تكليف / إيداع بملف المنتسب: {dispatchStaff.name}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setDispatchStaff(null)} 
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDispatch} className="space-y-4 mt-4 text-sm">
              {/* Type Switcher */}
              <div>
                <label className="block text-xs font-black text-slate-500 mb-2">نوع الإجراء المرسل للمنتسب:</label>
                {isStaffContract(dispatchStaff) ? (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-black">
                      <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>تكليف بلجنة خاصة بالقسم (العقود متاح لهم اللجان فقط بدون دورات أو علاوات)</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                      عقد وزاري
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setDispatchType('courses')}
                      className={`py-2 px-3 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                        dispatchType === 'courses' 
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20' 
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>دورة تدريبية</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDispatchType('bonuses_title')}
                      className={`py-2 px-3 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                        dispatchType === 'bonuses_title' 
                          ? 'bg-pink-600 text-white border-pink-600 shadow-md shadow-pink-600/20' 
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Award className="w-4 h-4" />
                      <span>علاوة / تغيير عنوان</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDispatchType('committees')}
                      className={`py-2 px-3 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                        dispatchType === 'committees' 
                          ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-600/20' 
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Briefcase className="w-4 h-4" />
                      <span>تكليف بلجنة</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Title */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  {dispatchType === 'courses' ? 'اسم الدورة التدريبية *' : dispatchType === 'bonuses_title' ? 'عنوان العلاوة / الترفيع / تغيير العنوان *' : 'اسم اللجنة المكلف بها *'}
                </label>
                <input
                  required
                  type="text"
                  value={dispatchTitle}
                  onChange={e => setDispatchTitle(e.target.value)}
                  placeholder={dispatchType === 'courses' ? 'مثال: دورة التحليل الإحصائي SPSS المتقدم' : dispatchType === 'bonuses_title' ? 'مثال: علاوة سنوية وترفيع إلى الدرجة الرابعة' : 'مثال: لجنة تدقيق مواقف المنتجات النفطية'}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Committee specific fields */}
              {dispatchType === 'committees' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">صفة الموظف باللجنة</label>
                    <select
                      value={dispatchRoleInCommittee}
                      onChange={e => setDispatchRoleInCommittee(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold focus:outline-none focus:border-indigo-500"
                    >
                      <option value="رئيس لجنة">رئيس لجنة</option>
                      <option value="عضو">عضو لجنة</option>
                      <option value="مقرر">مقرر لجنة</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">نوع اللجنة</label>
                    <select
                      value={dispatchCommitteeType}
                      onChange={e => setDispatchCommitteeType(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold focus:outline-none focus:border-indigo-500"
                    >
                      <option value="دائمة">لجنة دائمة</option>
                      <option value="مؤقتة">لجنة مؤقتة</option>
                      <option value="تحقيقية">لجنة تحقيقية</option>
                      <option value="فنية">لجنة فنية</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Bonus / Title Change specific fields */}
              {dispatchType === 'bonuses_title' && (
                <div className="p-3 rounded-xl bg-pink-50/70 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/60 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-pink-700 dark:text-pink-300">
                    <Award className="w-3.5 h-3.5" />
                    <span>تحديث العنوان الوظيفي والدرجة والمرحلة في جدول الملاك مباشرة</span>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      العنوان الوظيفي الجديد (لتحديثه فورياً في جدول الملاك)
                    </label>
                    <input
                      type="text"
                      value={dispatchNewJobTitle}
                      onChange={e => setDispatchNewJobTitle(e.target.value)}
                      placeholder="مثال: رئيس ملاحظين / معاون مدير"
                      className="w-full bg-white dark:bg-slate-900 border border-pink-200 dark:border-pink-800 rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-pink-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">الدرجة الوظيفية الجديدة</label>
                      <input
                        type="text"
                        value={dispatchNewGrade}
                        onChange={e => setDispatchNewGrade(e.target.value)}
                        placeholder="مثال: الدرجة الرابعة"
                        className="w-full bg-white dark:bg-slate-900 border border-pink-200 dark:border-pink-800 rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-pink-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">المرحلة الجديدة</label>
                      <input
                        type="text"
                        value={dispatchNewStage}
                        onChange={e => setDispatchNewStage(e.target.value)}
                        placeholder="مثال: المرحلة 1"
                        className="w-full bg-white dark:bg-slate-900 border border-pink-200 dark:border-pink-800 rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-pink-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Order Number */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">رقم الأمر الإداري / المرجع (اختياري)</label>
                <input
                  type="text"
                  value={dispatchOrderNumber}
                  onChange={e => setDispatchOrderNumber(e.target.value)}
                  placeholder="مثال: أ.د/142 في 2026/03/15"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Details */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">تفاصيل وملاحظات التكليف</label>
                <textarea
                  rows={3}
                  value={dispatchDetails}
                  onChange={e => setDispatchDetails(e.target.value)}
                  placeholder="اكتب التوجيهات أو الملاحظات التي ستظهر للمنتسب في ملفه الشخصي..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              {/* Attachment & Scanner */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  الأمر الإداري / الوثيقة الرسمية المرفقة (سكنر)
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDispatchScanner}
                    disabled={dispatchUploading}
                    className="flex-1 py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 dark:text-indigo-300 rounded-xl font-bold text-xs flex justify-center items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-indigo-500" />
                    <span>سحب الأمر من السكنر</span>
                  </button>
                  <input 
                    type="file" 
                    ref={dispatchFileInputRef} 
                    onChange={handleDispatchFileUpload} 
                    accept="image/*,.pdf" 
                    className="hidden" 
                  />
                  <button
                    type="button"
                    onClick={() => dispatchFileInputRef.current?.click()}
                    disabled={dispatchUploading}
                    className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex justify-center items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span>إرفاق ملف يدوياً</span>
                  </button>
                </div>
                {dispatchAttachment && (
                  <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                      <span>تم إرفاق الأمر الإداري ({dispatchAttachmentName || 'وثيقة رسمية'})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setDispatchAttachment(null); setDispatchAttachmentName(''); }}
                      className="text-rose-500 hover:text-rose-600 text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-300 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-indigo-500" />
                <span>
                  سيتم حفظ السجل وإرساله فوراً للملف الشخصي للمنتسب ({dispatchStaff.name}) ليتمكن من الاطلاع عليه والعمل بموجبه.
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDispatchStaff(null)}
                  className="px-5 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={sendingDispatch}
                  className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20 disabled:opacity-50 flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingDispatch ? 'جاري الإرسال...' : 'إرسال لملف الموظف الشخصي'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: تصنيف خروج المنتسب من الكادر (تقاعد / نقل / انفصال) ── */}
      {statusModalStaff && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-lg border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500">
                  <UserMinus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    تصنيف خروج المنتسب من الكادر الفعلي
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                    المنتسب: <span className="text-indigo-600 dark:text-indigo-400">{statusModalStaff.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStatusModalStaff(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmStatusChange} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                  نوع وحالة الخروج من الكادر:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'منسب', label: 'تنسيب خارج القسم', icon: Send, color: 'border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-300' },
                    { id: 'متقاعد', label: 'إحالة للتقاعد', icon: Building2, color: 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300' },
                    { id: 'منقول', label: 'نقل خارج القسم', icon: ArrowRightLeft, color: 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
                    { id: 'منفصل', label: 'انفصال / استقالة', icon: LogOut, color: 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusForm({ ...statusForm, employmentStatus: st.id })}
                      className={`p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center gap-1.5 ${
                        statusForm.employmentStatus === st.id
                          ? `${st.color} font-black shadow-sm ring-2 ring-indigo-500/30`
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <st.icon className="w-4 h-4" />
                      <span className="text-xs font-bold">{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    {statusForm.employmentStatus === 'منسب'
                      ? 'رقم أمر التنسيب'
                      : statusForm.employmentStatus === 'متقاعد'
                      ? 'رقم أمر التقاعد'
                      : 'رقم أمر الانفكاك / القرار'}
                  </label>
                  <input
                    type="text"
                    value={statusForm.statusOrderNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, statusOrderNumber: e.target.value })}
                    placeholder="مثال: 12543"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    {statusForm.employmentStatus === 'منسب'
                      ? 'تاريخ أمر التنسيب'
                      : statusForm.employmentStatus === 'متقاعد'
                      ? 'تاريخ الإحالة'
                      : 'تاريخ الأمر / الانفكاك'}
                  </label>
                  <input
                    type="date"
                    value={statusForm.statusDate}
                    onChange={(e) => setStatusForm({ ...statusForm, statusDate: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                  {statusForm.employmentStatus === 'منسب' ? (
                    <span className="text-blue-600 dark:text-blue-400 font-black">الجهة المنسب إليها (المعنية) *</span>
                  ) : statusForm.employmentStatus === 'منقول' ? (
                    <span>الجهة المنقول إليها *</span>
                  ) : (
                    <span>أسباب وملاحظات</span>
                  )}
                </label>
                <input
                  type="text"
                  value={statusForm.statusNotes}
                  onChange={(e) => setStatusForm({ ...statusForm, statusNotes: e.target.value })}
                  placeholder={
                    statusForm.employmentStatus === 'منسب'
                      ? 'مثال: شركة نفط ميسان، هيأة توزيع بغداد، الأمانة العامة...'
                      : 'مثال: نُقل إلى هيأة العمليات / بلوغ السن القانوني للتقاعد...'
                  }
                  className={`w-full bg-slate-50 dark:bg-slate-800 border rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none ${
                    statusForm.employmentStatus === 'منسب'
                      ? 'border-blue-400 focus:border-blue-600'
                      : 'border-slate-200 dark:border-slate-700 focus:border-indigo-500'
                  }`}
                />
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-xl text-xs text-amber-900 dark:text-amber-300 font-bold space-y-1">
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>تأثير الإجراء:</span>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-400 font-medium leading-relaxed">
                  • سيتم استبعاد المنتسب من إجمالي الكادر الفعلي المستمر للقسم فوراً.<br/>
                  • سيتم نقل السجل إلى أسفل الجدول مع حفظ بيانات الأمر والملاحظات.<br/>
                  • سيتم إيقاف صلاحيات الحساب تلقائياً كإجراء أمني معتمد.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStatusModalStaff(null)}
                  className="px-5 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingStatus}
                  className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20 disabled:opacity-50 text-xs flex items-center gap-1.5"
                >
                  <UserMinus className="w-4 h-4" />
                  <span>{savingStatus ? 'جاري الحفظ...' : 'تأكيد وإخراج من الكادر الفعلي'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
