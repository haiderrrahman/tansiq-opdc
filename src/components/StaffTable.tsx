"use client";

import { scannerPing, scannerFetchScan, openScannerSetup } from '@/lib/scannerBridge';
import { isWriteLevel } from '@/lib/permissionActions';
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp, 
  query, orderBy, addDoc, updateDoc, writeBatch, getDocs 
} from 'firebase/firestore';
import { STAFF_DATA, StaffMember, getOfficialStaffUsername } from '@/lib/staffData';
import { generateUniqueEnglishUsername, isValidEnglishUsername } from '@/lib/usernameGenerator';
import { 
  Search, Upload, GraduationCap, Briefcase, ChevronDown, Plus, Edit, Trash2, 
  UserX, UserCheck, Key, Send, Award, FileSpreadsheet, Sparkles, 
  RefreshCw, RotateCcw, ExternalLink, ShieldCheck, CheckCircle2, X, Download, User,
  Printer, FileText, Paperclip, CheckCircle, ArrowRightLeft, Sliders,
  UserMinus, Building2, Calendar, LogOut, ShieldAlert, Loader2
} from 'lucide-react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import StaffSheetTable, { type SheetCellChange, type RowTone } from '@/components/StaffSheetTable';
import { ensureSheetColumns, saveSensitiveBulk } from '@/lib/staffSheetStore';
import SpssImportModal, { type SpssNewStaff, type SpssApplyResult } from '@/components/SpssImportModal';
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
import { applyPendingSelfFills } from '@/lib/selfFillQueue';
import { 
  syncStaffMemberChange, 
  runFullSystemSync, 
  DIVISION_MAPPINGS,
  isPermissionDenied,
  saveStaffViaServer,
  cleanPersonName,
  normalizeArabic,
  isNameMatch,
  findOfficialStaffMember
} from '@/lib/syncEngine';
import TableControlToolbar from '@/components/TableControlToolbar';
import { 
  STAFF_CACHE_KEY, 
  ACTIVE_STAFF_COUNT_KEY,
  readStaffCache, 
  writeStaffCache, 
  readActiveStaffCount, 
  writeActiveStaffCount,
  buildQualityStaffRoster,
  getActiveQualityStaffCount,
  isStaffInTotalCadre,
  isStaffContract,
  isStaffPermanent,
  isStaffDeputed,
  isStaffDeputedOutside,
  isStaffDeputedInside,
  isStaffLongLeave,
  getStaffCadreStatus,
  isStaffActive,
  readDeletedStaffNames,
  staffNameKey,
  tsMillis,
  docScore,
  listenQualityStaffRoster,
  deleteStaffFromHubAndStorage,
  saveStaffOverrideToHubAndStorage,
  mergeQualityRosterOverrides,
  unmarkStaffDeleted,
  writeStaffOverridesCache,
  saveStaffOverridesBulk,
  lastRosterSaveError
} from '@/lib/qualityRoster';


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
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى": ['western_follow_up', 'western_positions', 'western_admin', 'western_products', 'western_factories', 'western_stations', 'western_incoming_mail', 'western_outgoing_mail', 'western_instructions_circulars', 'western_forms', 'western_stationery', 'u_depots_west', 'u_depots_western', 'u_tech_western'],
  "شعبة متابعة الحوضيات": ['tankers_follow_up', 'tankers_chat', 'tankers_corrections', 'tankers_incoming_mail', 'tankers_outgoing_mail', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_ban', 'u_tankers_restrictions'],
  "شعبة متابعة النقل الأهلي": ['private_transport', 'private_transport_drivers', 'private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_ban_lift', 'private_transport_tanker_reports', 'private_transport_admin_communications', 'private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery', 'u_loading_sites', 'u_admin', 'u_stats'],
};

const OFFICIAL_DEPARTMENT_DIVISIONS = [
  'مكتب مدير القسم',
  'شعبة الإدارة والحاسبة',
  'شعبة متابعة المنطقة الجنوبية وفرع واسط',
  'شعبة متابعة فروع الفرات الأوسط',
  'شعبة متابعة الحوضيات',
  'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
  'شعبة متابعة النقل الأهلي',
  'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
  'شعبة المتابعة اللوجستية',
  'وحدة الجودة وتقييم الأداء المؤسسي'
] as const;

const STAFF_EXPORT_FIELDS: XlsxField[] = [
  { name: 'name', label: 'اسم الموظف' },
  { name: 'jobTitle', label: 'العنوان الوظيفي' },
  { name: 'position', label: 'المنصب والملاحظات الرسمية' },
  { name: 'education', label: 'التحصيل الدراسي' },
  { name: 'grade', label: 'الدرجة الوظيفية' },
  { name: 'hireDate', label: 'تاريخ التعيين' },
  { name: 'employeeNumber', label: 'رقم الموظف' },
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
  // تطبيق إكمالات الموظفين المعلّقة (التي رُفض حفظها المباشر) على جدول الملاك — مرة كل 10 دقائق لمن يملك التعديل
  useEffect(() => {
    if (!canEdit) return;
    let last = 0;
    try { last = Number(sessionStorage.getItem('opdc_selffill_apply_at') || 0) || 0; } catch {}
    if (Date.now() - last < 10 * 60 * 1000) return;
    try { sessionStorage.setItem('opdc_selffill_apply_at', String(Date.now())); } catch {}
    const t = window.setTimeout(() => {
      applyPendingSelfFills().then((r) => {
        if (r.applied > 0) {
          try { window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { selfFillApplied: r.applied } })); } catch {}
          globalShowAlert(`طُبّقت بيانات ${r.applied} موظف أكملوا نواقصهم من ملفاتهم الشخصية على جدول الملاك`, 'success');
        }
      }).catch(() => {});
    }, 4000);
    return () => window.clearTimeout(t);
  }, [canEdit]);

  const [showSpssImport, setShowSpssImport] = useState(false);
  const [hrFileStaff, setHrFileStaff] = useState<any | null>(null);
  // الجدول القديم (الحسابات والإجراءات) مخفي: جدول الملاك بأعمدة الملف هو المعتمد
  const fullView = true;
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
    // أي صلاحية على وحدة الجودة وتقييم الأداء أو جدول الملاك
    const hasQualityPerm = Object.entries(perms).some(([k, v]) => 
      Boolean(v) && (k.includes('performance') || k.includes('quality') || k.includes('staff') || k.includes('جودة') || k.includes('تقييم'))
    );
    if (hasQualityPerm) return true;

    return (
      isWriteLevel(perms.performance_staff_directory) ||
      isWriteLevel(perms.fp_staff_table) ||
      isWriteLevel(perms.staff_table) ||
      isWriteLevel(perms.staff) ||
      isWriteLevel(perms.central_staff) ||
      isWriteLevel(perms.performance_quality) ||
      isWriteLevel(perms.performance) ||
      isWriteLevel(perms.quality) ||
      isWriteLevel(perms.performance_org_chart) ||
      effectiveUser?.role === 'admin' ||
      effectiveUser?.role === 'department_manager' ||
      effectiveUser?.role === 'branch_manager'
    );
  }, [effectiveUser, isProgrammer, isOhood, isQualityStaff]);

  const effectiveCanEdit = canEdit || isProgrammer || isOhood || isQualityStaff || hasStaffEditPermission;
  // المخولون بالحذف أو الإلغاء والإخراج من الكادر: موظفو وحدة الجودة، المبرمج، إدارة القسم، وعهود
  const canDeleteStaff = canDelete || isProgrammer || isOhood || isQualityStaff || hasStaffEditPermission;

  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const [tableZoom, setTableZoom] = useState(1.0);
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>(() => readStaffCache());
  // جدول الملاك يعرض فوراً من الكاش/البيانات الرسمية (0ms) ويتحدث حياً بالخلفية دون شاشة انتظار
  const [loading, setLoading] = useState<boolean>(false);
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
  const [savingStaff, setSavingStaff] = useState(false);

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
      const pingCheck = await scannerPing();
      if (!pingCheck.ok) throw new Error('Bridge offline');
    } catch {
      openScannerSetup();
      return;
    }

    try {
      globalShowAlert('تم الاتصال بالسكنر! يرجى وضع الأمر الإداري وتأكيد السحب...', 'info');
      setDispatchUploading(true);
      const response = await scannerFetchScan();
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
      let token = '';
      if (current && typeof current.getIdToken === 'function') {
        token = await current.getIdToken().catch(() => '');
      }
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/staff/sync', { headers, cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (data && data.success && Array.isArray(data.users) && data.users.length > 0) {
        if (Array.isArray(data.deletedStaff) && data.deletedStaff.length > 0) {
          const delNames = data.deletedStaff
            .map((d: any) => d?.name || d?.displayName || d?.id || '')
            .filter(Boolean);
          setDeletedStaffNames(prev => {
            const next = Array.from(new Set([...prev, ...delNames]));
            try { localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(next)); } catch {}
            return next;
          });
        }
        writeStaffCache(data.users, undefined, data.deletedStaff);
        setFirestoreUsers(data.users);
        setLoading(false);
      }
    } catch (err) {
      console.warn("Failed to fetch staff from server:", err);
    } finally {
      isFetchingRef.current = false;
    }
  }, [user]);

  // Listen to Firestore users_login + Quality Roster Hub + Server API live
  useEffect(() => {
    let isMounted = true;

    // استدعاء فوري للخادم لضمان تحميل كامل الموظفين وتفادي قيود Firestore Rules على المتصفح
    fetchStaffFromServer();

    // مهلة أمان (4 ثوانٍ) لإلغاء شاشة التحميل في حال انقطاع الشبكة كلياً
    const safetyTimer = setTimeout(() => {
      if (isMounted) {
        setTimedOutFallback(true);
        setLoading(false);
      }
    }, 4000);

    const unsubRoster = listenQualityStaffRoster((_canonical, mergedRawUsers) => {
      if (!isMounted) return;
      if (mergedRawUsers && mergedRawUsers.length > 0) {
        setFirestoreUsers(mergedRawUsers);
        setDeletedStaffNames(readDeletedStaffNames());
        if (mergedRawUsers.length >= 70) {
          clearTimeout(safetyTimer);
          setLoading(false);
        }
      }
    });

    const q = query(collection(db, 'users_login'));
    const unsub = onSnapshot(q, (snap) => {
      const data: any[] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (snap.metadata.fromCache && data.length < 70) {
        return;
      }
      clearTimeout(safetyTimer);
      data.sort((a, b) => tsMillis(b.createdAt || b.updatedAt, b) - tsMillis(a.createdAt || a.updatedAt, a));
      if (isMounted && data.length > 0) {
        const merged = mergeQualityRosterOverrides(data);
        writeStaffCache(merged);
        setFirestoreUsers(merged);
        if (merged.length >= 70) {
          setLoading(false);
        }
      }
    }, (err) => {
      console.warn("Firestore users_login client read blocked, loading via server API:", err);
      fetchStaffFromServer();
    });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      unsubRoster();
      unsub();
    };
  }, [fetchStaffFromServer]);

  // المصدر الموحد لكادر وملاك القسم المعتمد (70 منتسباً مستمراً)
  const mergedStaff = useMemo(() => {
    return buildQualityStaffRoster(firestoreUsers);
  }, [firestoreUsers, deletedStaffNames]);

  const departments = OFFICIAL_DEPARTMENT_DIVISIONS;

  const filteredData = useMemo(() => {
    const list = mergedStaff.filter(s => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        (s.name || '').toLowerCase().includes(q) || 
        (s.jobTitle || '').toLowerCase().includes(q) ||
        (s.position || '').toLowerCase().includes(q) ||
        (s.unit || '').toLowerCase().includes(q) ||
        (s.education || '').toLowerCase().includes(q);
      
      let matchesDept = true;
      if (selectedDept !== 'all') {
        const sDept = String(s.department || '').trim();
        if (sDept === selectedDept) {
          matchesDept = true;
        } else {
          const sNorm = sDept.replace(/^(شعبة|وحدة)\s+/, '').replace(/[إأآا]/g, 'ا').trim();
          const selNorm = selectedDept.replace(/^(شعبة|وحدة)\s+/, '').replace(/[إأآا]/g, 'ا').trim();
          matchesDept = sNorm === selNorm || sNorm.includes(selNorm) || selNorm.includes(sNorm);
        }
      }
      
      let matchesActive = true;
      if (filterActive === 'permanent') matchesActive = isStaffPermanent(s);
      else if (filterActive === 'contracts') matchesActive = isStaffContract(s);
      else if (filterActive === 'deputed') matchesActive = isStaffDeputedOutside(s);
      else if (filterActive === 'on_leave') matchesActive = isStaffLongLeave(s);

      return matchesSearch && matchesDept && matchesActive;
    });

    const collator = new Intl.Collator('ar', { sensitivity: 'base' });
    return [...list].sort((a, b) => {
      const isAContract = isStaffContract(a);
      const isBContract = isStaffContract(b);
      if (!isAContract && isBContract) return -1;
      if (isAContract && !isBContract) return 1;
      return collator.compare(staffNameKey(a.name), staffNameKey(b.name));
    });
  }, [mergedStaff, searchQuery, selectedDept, filterActive]);

  const totalCadreCount = mergedStaff.length;
  const activeCount = totalCadreCount;
  const permanentCount = useMemo(() => mergedStaff.filter(s => isStaffPermanent(s)).length, [mergedStaff]);
  const contractsCount = useMemo(() => mergedStaff.filter(s => isStaffContract(s)).length, [mergedStaff]);
  const onLeaveCount = useMemo(() => mergedStaff.filter(isStaffLongLeave).length, [mergedStaff]);
  const deputedCount = useMemo(() => mergedStaff.filter(isStaffDeputedOutside).length, [mergedStaff]);
  const linkedCount = useMemo(() => mergedStaff.filter(s => s.isLinked).length, [mergedStaff]);
  const officialRosterCount = useMemo(() => mergedStaff.filter(s => s.isOfficial).length, [mergedStaff]);

  useEffect(() => {
    if (totalCadreCount > 0) {
      writeActiveStaffCount(totalCadreCount);
    }
  }, [totalCadreCount]);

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

  // تأكيد تصنيف حالة المنتسب:
  // - التنسيب (خارج القسم أو إلى القسم) يُبقي المنتسب ظاهراً في جدول الملاك ولا يحذفه ولا يعطل حسابه
  // - التقاعد والنقل والانفصال فقط تُخرج المنتسب من الكادر الفعلي
  const handleConfirmStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalStaff) return;
    const staffTarget = { ...statusModalStaff };
    const formTarget = { ...statusForm };
    const isDeputationStatus =
      formTarget.employmentStatus === 'منسب خارج القسم' ||
      formTarget.employmentStatus === 'منسب إلى القسم' ||
      formTarget.employmentStatus === 'منسب';

    try {
      const cleanKey = staffNameKey(staffTarget.name);

      if (isDeputationStatus) {
        const depType: 'out' | 'in' = formTarget.employmentStatus === 'منسب إلى القسم' ? 'in' : 'out';
        const canonicalStatus = depType === 'in' ? 'منسب إلى القسم' : 'منسب خارج القسم';
        const depEntity = String(formTarget.statusNotes || '').trim();
        const nowIso = new Date().toISOString();
        const nowMs = Date.now();
        const targetDocId = String(staffTarget.firestoreDocId || staffTarget.id || staffTarget.officialId || cleanKey || `staff_${nowMs}`).trim();

        // فك أي علامة حذف سابقة حتى لا يختفي المنسب من جدول الملاك أبداً
        unmarkStaffDeleted(staffTarget.name);
        if (cleanKey) {
          setDeletedStaffNames((prev) => {
            const next = prev.filter((k) => staffNameKey(k) !== cleanKey);
            try { localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(next)); } catch {}
            return next;
          });
        }

        const updatedRecord = {
          ...staffTarget,
          id: targetDocId,
          firestoreDocId: targetDocId,
          isActive: true,
          isDeleted: false,
          isTransferred: false,
          isQualityRosterOverride: true,
          isCadreMember: true,
          employmentStatus: canonicalStatus,
          deputationType: depType,
          deputationEntity: depEntity,
          statusOrderNumber: formTarget.statusOrderNumber || '',
          statusDate: formTarget.statusDate || '',
          statusNotes: depEntity,
          position: depEntity
            ? (depType === 'in' ? `منسب إلى القسم من: ${depEntity}` : `منسب خارج القسم إلى: ${depEntity}`)
            : (staffTarget.position || canonicalStatus),
          updatedAt: nowIso,
          updatedAtMs: nowMs,
        };

        setFirestoreUsers((prev) => {
          let found = false;
          const next = prev.map((u) => {
            const matches =
              (staffTarget.firestoreDocId && (u.id === staffTarget.firestoreDocId || u.firestoreDocId === staffTarget.firestoreDocId)) ||
              (staffTarget.id && u.id === staffTarget.id) ||
              (staffTarget.name && isNameMatch(u.name || u.displayName || '', staffTarget.name));
            if (matches) {
              found = true;
              return { ...u, ...updatedRecord };
            }
            return u;
          });
          if (!found) next.push(updatedRecord);
          writeStaffCache(next);
          return next;
        });

        setStatusModalStaff(null);
        setSavingStatus(false);
        globalShowAlert(
          `تم تحديث حالة "${staffTarget.name}" إلى (${canonicalStatus}${depEntity ? ` — ${depType === 'in' ? 'من: ' : 'إلى: '}${depEntity}` : ''}) مع بقائه ظاهراً في جدول الملاك والموقف الصباحي.`,
          'success'
        );

        (async () => {
          try {
            if (cleanKey) {
              await deleteDoc(doc(db, 'deleted_staff_records', cleanKey)).catch(() => {});
            }
            await saveStaffOverrideToHubAndStorage(targetDocId, updatedRecord);
            await syncStaffMemberChange(updatedRecord, staffTarget, profile || user);
            await logActivity(
              profile || user,
              `تحديث حالة تنسيب منتسب (${canonicalStatus})`,
              `تم تثبيت حالة (${staffTarget.name}) كـ (${canonicalStatus})${depEntity ? ` — ${depType === 'in' ? 'الجهة المنسب منها: ' : 'الجهة المنسب إليها: '}${depEntity}` : ''} مع بقائه في جدول الملاك`,
              { employeeName: staffTarget.name, status: canonicalStatus, deputationEntity: depEntity, orderNumber: formTarget.statusOrderNumber }
            ).catch(() => {});
          } catch (bgErr) {
            console.warn('Background deputation update warning:', bgErr);
          }
        })();
        return;
      }

      // حالات الخروج الفعلي فقط (تقاعد / نقل / انفصال)
      if (cleanKey) {
        setDeletedStaffNames(prev => {
          const arr = Array.from(new Set([...prev, cleanKey]));
          try { localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(arr)); } catch {}
          return arr;
        });
      }

      // 2. تحديث الكاش والقائمة فورياً (Optimistic UI - بدون أي تأخير)
      setFirestoreUsers(prev => {
        const updated = prev.filter(u => {
          if (staffTarget.firestoreDocId && (u.id === staffTarget.firestoreDocId || u.firestoreDocId === staffTarget.firestoreDocId)) return false;
          if (staffTarget.name && isNameMatch(u.name || u.displayName || '', staffTarget.name)) return false;
          return true;
        });
        writeStaffCache(updated, Math.max(0, totalCadreCount - 1));
        return updated;
      });

      // إغلاق النافذة فوراً وعرض رسالة النجاح
      setStatusModalStaff(null);
      setSavingStatus(false);
      globalShowAlert(`تم مسح المنتسب "${staffTarget.name}" من الكادر وإيقاف حسابه فورياً (${formTarget.employmentStatus})`, 'success');

      // 3. المزامنة في الخلفية دون تعطيل واجهة المستخدم
      (async () => {
        try {
          await syncStaffMemberChange(
            {
              ...staffTarget,
              isActive: false,
              employmentStatus: formTarget.employmentStatus,
              statusOrderNumber: formTarget.statusOrderNumber,
              statusDate: formTarget.statusDate,
              statusNotes: formTarget.statusNotes,
              role: 'disabled',
              accountStatus: 'حساب معطل',
              permissions: {},
              firestoreDocId: staffTarget.firestoreDocId || null,
              id: staffTarget.id || null,
            },
            staffTarget,
            profile || user
          );

          await setDoc(doc(db, 'deleted_staff_records', cleanKey || `del_${Date.now()}`), {
            id: staffTarget.id || staffTarget.firestoreDocId || '',
            name: staffTarget.name,
            reason: formTarget.employmentStatus,
            statusOrderNumber: formTarget.statusOrderNumber || '',
            statusDate: formTarget.statusDate || '',
            deletedAt: serverTimestamp(),
            deletedBy: profile?.name || user?.displayName || 'موظف وحدة الجودة',
            department: profile?.department || 'وحدة الجودة وتقييم الأداء المؤسسي'
          }, { merge: true }).catch(() => {});

          await logActivity(
            profile || user,
            `نقل وتعطيل حساب منتسب (${formTarget.employmentStatus})`,
            `تم نقل المنتسب (${staffTarget.name})، مسحه من الكادر، وتعطيل حسابه وصلاحياته بالكامل`,
            { employeeName: staffTarget.name, status: formTarget.employmentStatus, orderNumber: formTarget.statusOrderNumber }
          ).catch(() => {});
        } catch (bgErr) {
          console.warn('Background deactivate error:', bgErr);
        }
      })();
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل تحديث حالة المنتسب: ' + (err?.message || ''), 'error');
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
        () => {
          // 1. إزالة اسمه من المحذوفين
          const cleanKey = staffNameKey(staffMember.name);
          if (cleanKey) {
            setDeletedStaffNames(prev => {
              const arr = prev.filter(k => k !== cleanKey);
              try { localStorage.setItem('opdc_deleted_staff_names', JSON.stringify(arr)); } catch {}
              return arr;
            });
          }

          // 2. تحديث الكاش والقائمة فورياً (Optimistic)
          setFirestoreUsers(prev => {
            const updated = prev.map(u => {
              if ((staffMember.firestoreDocId && (u.id === staffMember.firestoreDocId || u.firestoreDocId === staffMember.firestoreDocId)) ||
                  (staffMember.name && isNameMatch(u.name || u.displayName || '', staffMember.name))) {
                return { ...u, isActive: true, employmentStatus: 'مستمر' };
              }
              return u;
            });
            writeStaffCache(updated);
            return updated;
          });

          globalShowAlert(`تمت إعادة تفعيل المنتسب "${staffMember.name}" وإعادته للكادر الفعلي فوراً`, 'success');

          // 3. المزامنة في الخلفية
          (async () => {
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
              ).catch(() => {});
            } catch (err: any) {
              console.warn('Background reactivate error:', err);
            }
          })();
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
        statusNotes: staffMember.statusNotes || '',
        extraFormFields: staffMember.extraFormFields || {},
      } as any);
    } else {
      setEditingStaff(null);
      setFormData({
        name: '', jobTitle: '', position: '', education: '', department: 'الإدارة والحاسبة', unit: '', role: 'employee', employmentType: 'ملاك', isActive: true, fingerprintNumber: '', overtimeHours: '', vacationDays: '', absenceDays: '', employmentStatus: 'مستمر', statusOrderNumber: '', statusDate: '', statusNotes: '', extraFormFields: {},
      } as any);
    }
    setShowModal(true);
  };

  // تحديث جدول الملاك والعقود مباشرة من ملف SPSS: تعديل الموجودين + إضافة غير الموجودين (لا حذف)
  const [undoingImport, setUndoingImport] = useState(false);

  const applySpssToRoster = async (
    changes: { staff: any; patch: Record<string, any> }[],
    additions: SpssNewStaff[],
    headers: string[] = [],
    removals: any[] = []
  ): Promise<SpssApplyResult> => {
    if (!effectiveCanEdit) throw new Error('عذراً، ليست لديك صلاحية تعديل جدول الملاك');
    const nowIso = new Date().toISOString();
    // حفظ نسخة احتياطية فورية قبل الاستيراد لتمكين التراجع بنقرة واحدة
    try {
      if (typeof window !== 'undefined' && firestoreUsers.length > 0) {
        localStorage.setItem('opdc_staff_pre_import_snapshot_v1', JSON.stringify({
          importAt: nowIso,
          savedAt: Date.now(),
          rows: firestoreUsers,
        }));
      }
    } catch {}
    const sensitiveEntries: Record<string, { name: string; values: Record<string, any> }> = {};
    // أعمدة الملف تُضاف لجدول الملاك (بترتيبها) قبل حفظ القيم
    if (headers.length) await ensureSheetColumns(headers, nowIso).catch((e) => console.warn('schema update note:', e));
    const records: Record<string, any> = {};
    const remoteRecords: Record<string, any> = {};
    const loginPatches: { id: string; patch: Record<string, any> }[] = [];

    changes.forEach(({ staff, patch: rawPatch }) => {
      const key = String(staff.id || staff.firestoreDocId || '').trim();
      if (!key) return;
      const { sensitiveValues, ...patch } = rawPatch as any;
      patch.sheetImportAt = nowIso;
      patch.isDeleted = false;
      patch.removedBySpssImport = '';
      if (sensitiveValues && Object.keys(sensitiveValues).length) sensitiveEntries[key] = { name: patch.name || staff.name, values: sensitiveValues };
      records[key] = { ...staff, ...patch, isDeleted: false, removedBySpssImport: '', isCadreMember: true, isQualityRosterOverride: true, updatedAt: nowIso, updatedAtMs: Date.now() };
      // للسحابة: الحقول المتغيرة + هوية السجل فقط (دمج مع المستند الموجود) مع مسح أي علامة حذف قديمة صراحةً
      remoteRecords[key] = {
        ...patch,
        isDeleted: false,
        removedBySpssImport: '',
        name: patch.name || staff.name,
        officialId: staff.officialId || staff.id || key,
        // الشعبة من الملف (إذا تغيّرت) وإلا شعبته الحالية — كانت تُرجَّع دائماً للقديمة فلا تُحفظ تغييرات الشعبة
        department: patch.department || staff.department || '',
        isCadreMember: true,
      };
      if (patch.name && staff.name && patch.name !== staff.name) {
        const newKey = staffNameKey(patch.name);
        if (newKey) unmarkStaffDeleted(newKey);
      }
      // حساب الموظف يأخذ الحقول الوظيفية الأساسية فقط (بيانات الملف الكاملة تبقى في جدول الملاك)
      const basic: Record<string, any> = {};
      ['name', 'jobTitle', 'education', 'grade', 'employmentType', 'hireDate', 'employeeNumber'].forEach((k) => { if (patch[k]) basic[k] = patch[k]; });
      if (Object.keys(basic).length) {
        const candidateLoginIds = Array.from(new Set([
          staff.uid,
          staff.firestoreDocId,
          staff.id,
          staff.username,
          staff.officialId,
        ].map((x) => String(x || '').trim()).filter(Boolean)));
        candidateLoginIds.forEach((cid) => loginPatches.push({ id: cid, patch: basic }));
      }
    });

    additions.forEach((a, i) => {
      const cleanName = cleanPersonName(a.record.name || a.name);
      if (!cleanName) return;
      const key = `staff_${Date.now()}_${i}_${cleanName.replace(/\s+/g, '_')}`;
      const { sensitiveValues: addSens, ...addRecord } = a.record as any;
      if (addSens && Object.keys(addSens).length) sensitiveEntries[key] = { name: a.record.name || a.name, values: addSens };
      const nameKey = staffNameKey(cleanName);
      if (nameKey) unmarkStaffDeleted(nameKey);
      records[key] = {
        ...addRecord,
        sheetImportAt: nowIso,
        name: a.record.name || a.name,
        officialId: key,
        accountType: 'internal',
        isExternalEntity: false,
        isCadreMember: true,
        addedViaRoster: true,
        addedViaSpss: true,
        isDeleted: false,
        removedBySpssImport: '',
        isTransferred: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedAtMs: Date.now(),
      };
    });

    // لا يتم حذف أو رفع أي موظف عند التحديث من الإكسل (تحديث النواقص فقط)
    const removedIds = new Set<string>();
    void removals;

    const keys = Object.keys(records);
    if (keys.length === 0) return { saved: 0, failed: 0 };

    // عرض فوري في الجدول
    setFirestoreUsers((prev) => {
      const copy = prev.filter((u) => !removedIds.has(String(u.id)) && !removedIds.has(String(u.firestoreDocId)));
      keys.forEach((k) => {
        if (removedIds.has(k)) return;
        const rec = { ...records[k], id: k, firestoreDocId: k };
        const idx = copy.findIndex((u) => u.id === k || u.firestoreDocId === k);
        if (idx >= 0) copy[idx] = { ...copy[idx], ...rec };
        else copy.unshift(rec);
      });
      writeStaffCache(copy);
      return copy;
    });

    Object.keys(records).forEach((k) => { if (!remoteRecords[k]) remoteRecords[k] = records[k]; });
    const res = await saveStaffOverridesBulk(records, { remoteRecords });
    // البيانات الحساسة في المجموعة المحمية فقط
    if (Object.keys(sensitiveEntries).length) {
      try { await saveSensitiveBulk(sensitiveEntries); }
      catch (e: any) { console.warn('sensitive save:', e); res.failed += 0; globalShowAlert('تم حفظ الجدول، لكن تعذر حفظ الحقول الحساسة (تأكد من نشر قواعد Firestore الجديدة وصلاحيتك).', 'warning'); }
    }

    // مزامنة حسابات الموظفين (إن وُجدت) في الخلفية دون انتظار، حتى لا يعيد تعديلٌ لاحق على الحساب القيمَ القديمة
    void Promise.allSettled(loginPatches.map(({ id, patch }) =>
      updateDoc(doc(db, 'users_login', id), { ...patch, updatedAt: nowIso })
    ));

    logActivity(
      profile || user,
      'تحديث الملاك من ملف الملاك',
      `تم تحديث جدول الملاك والعقود من ملف الملاك: تحديث ${changes.length} موظف وإضافة ${additions.length} موظف`,
      { category: 'data_edit', updatedCount: changes.length, addedCount: additions.length }
    ).catch(() => {});

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { bulk: true } }));
    }
    return res.failed ? { ...res, reason: lastRosterSaveError } : res;
  };

  // تراجع فوري عن آخر استيراد إكسل (خاص بالمبرمج فقط — استرجاع الأسماء المحذوفة والمعدّلة وإزالة المضافة بالخطأ)
  const undoLastSpssImport = () => {
    if (!isProgrammer || undoingImport) return;
    globalShowConfirm(
      'هل تريد التراجع عن آخر تحديث إكسل واسترجاع الأسماء كما كانت قبله؟ سيتم إرجاع الأسماء التي رُفعت، وإعادة الأسماء المعدّلة إلى اسمها السابق، وحذف الأسماء المضافة في آخر استيراد فقط.',
      async () => {
        setUndoingImport(true);
        try {
      // 1. تجميع كافة السجلات (من الحالة الحالية + Firestore إن أمكن) للعثور على السجلات المرفوعة أيضاً
      const allById = new Map<string, any>();
      firestoreUsers.forEach((u) => {
        const k = String(u?.id || u?.firestoreDocId || '').trim();
        if (k) allById.set(k, u);
      });
      try {
        const hubSnap = await getDocs(collection(db, 'quality_roster_hub'));
        hubSnap.docs.forEach((d) => {
          const prev = allById.get(d.id) || {};
          allById.set(d.id, { ...prev, ...d.data(), id: d.id, firestoreDocId: d.id });
        });
      } catch (e) {
        console.warn('undoLastSpssImport hub read fallback:', e);
      }

      const allDocs = Array.from(allById.values());
      // إيجاد أحدث طابع زمني لاستيراد إكسل (sheetImportAt أو removedBySpssImport)
      let latestMs = 0;
      let latestIso = '';
      allDocs.forEach((d) => {
        for (const raw of [d.sheetImportAt, d.removedBySpssImport]) {
          if (!raw) continue;
          const ms = Date.parse(String(raw));
          if (Number.isFinite(ms) && ms > latestMs) {
            latestMs = ms;
            latestIso = String(raw);
          }
        }
      });

      if (!latestMs) {
        globalShowAlert('لم يتم العثور على سجل استيراد إكسل سابق للتراجع عنه.', 'warning');
        return;
      }

      const isSameBatch = (raw: any) => {
        if (!raw) return false;
        if (String(raw) === latestIso) return true;
        const ms = Date.parse(String(raw));
        return Number.isFinite(ms) && Math.abs(latestMs - ms) <= 60_000;
      };

      const nowIso = new Date().toISOString();
      const records: Record<string, any> = {};
      const remoteRecords: Record<string, any> = {};
      const loginReverts: { id: string; name: string }[] = [];
      let restoredRemoved = 0;
      let revertedRenamed = 0;
      let removedAdded = 0;

      allDocs.forEach((d) => {
        const key = String(d.id || d.firestoreDocId || '').trim();
        if (!key) return;

        // أ) أسماء رُفعت في آخر استيراد -> إرجاعها للجدول
        if (d.isDeleted === true && isSameBatch(d.removedBySpssImport)) {
          restoredRemoved += 1;
          const nk = staffNameKey(d.name);
          if (nk) unmarkStaffDeleted(nk);
          records[key] = { ...d, isDeleted: false, removedBySpssImport: '', isQualityRosterOverride: true, updatedAt: nowIso, updatedAtMs: Date.now() };
          remoteRecords[key] = { name: d.name, officialId: d.officialId || key, isDeleted: false, removedBySpssImport: '', updatedAt: nowIso };
          return;
        }

        // ب) أسماء أُضيفت جديدة في آخر استيراد -> إزالتها
        if (d.addedViaSpss === true && isSameBatch(d.sheetImportAt) && d.isDeleted !== true) {
          removedAdded += 1;
          records[key] = { ...d, isDeleted: true, removedBySpssImport: '', isQualityRosterOverride: true, updatedAt: nowIso, updatedAtMs: Date.now() };
          remoteRecords[key] = { name: d.name, officialId: d.officialId || key, isDeleted: true, removedBySpssImport: '', updatedAt: nowIso };
          return;
        }

        // ج) أسماء تغيّر اسمها في آخر استيراد -> إرجاع previousName
        if (isSameBatch(d.sheetImportAt) && d.previousName && String(d.previousName).trim() && String(d.previousName).trim() !== String(d.name || '').trim()) {
          revertedRenamed += 1;
          const oldName = String(d.previousName).trim();
          const nk = staffNameKey(oldName);
          if (nk) unmarkStaffDeleted(nk);
          records[key] = { ...d, name: oldName, previousName: '', sheetImportAt: '', isQualityRosterOverride: true, updatedAt: nowIso, updatedAtMs: Date.now() };
          remoteRecords[key] = { name: oldName, previousName: '', officialId: d.officialId || key, sheetImportAt: '', updatedAt: nowIso };
          const cids = Array.from(new Set([d.uid, d.firestoreDocId, d.id, d.username, d.officialId].map((x) => String(x || '').trim()).filter(Boolean)));
          cids.forEach((cid) => loginReverts.push({ id: cid, name: oldName }));
        }
      });

      const changedKeys = Object.keys(records);
      if (changedKeys.length === 0) {
        globalShowAlert('لا توجد تغييرات في آخر استيراد إكسل للتراجع عنها.', 'warning');
        return;
      }

      // تحديث فوري على الشاشة والكاش المحلي
      setFirestoreUsers((prev) => {
        const map = new Map<string, any>();
        prev.forEach((u) => {
          const k = String(u.id || u.firestoreDocId || '').trim();
          if (k) map.set(k, u);
        });
        changedKeys.forEach((k) => {
          const rec = records[k];
          if (rec.isDeleted) {
            map.delete(k);
          } else {
            map.set(k, { ...(map.get(k) || {}), ...rec, id: k, firestoreDocId: k });
          }
        });
        const nextList = Array.from(map.values());
        writeStaffCache(nextList);
        return nextList;
      });

      const res = await saveStaffOverridesBulk(records, { remoteRecords });
      void Promise.allSettled(loginReverts.map(({ id, name }) => updateDoc(doc(db, 'users_login', id), { name, updatedAt: nowIso })));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { bulk: true } }));
      }

      if (res.failed > 0) {
        globalShowAlert(
          `تم استرجاع الأسماء على الشاشة (إرجاع ${restoredRemoved} مرفوع، إعادة ${revertedRenamed} اسم سابق، إزالة ${removedAdded} مضاف)، لكن تعذر حفظ ${res.failed} سجل في السحابة بسبب تجاوز حصة Firestore اليومية — أعد الضغط بعد تجدد الحصة.`,
          'warning'
        );
      } else {
        globalShowAlert(
          `تم التراجع عن آخر استيراد إكسل بنجاح: إرجاع ${restoredRemoved} اسم مرفوع، استعادة ${revertedRenamed} اسم سابق، وحذف ${removedAdded} اسم مضاف بالخطأ.`,
          'success'
        );
      }
      } catch (e: any) {
        globalShowAlert('حدث خطأ أثناء التراجع عن الاستيراد: ' + (e?.message || ''), 'error');
      } finally {
        setUndoingImport(false);
      }
      }
    );
  };

  // لون صف جدول الملاك: منسب / مجاز / عقد (نفس منطق بطاقات العدادات)
  const sheetToneOf = React.useCallback((s: any): RowTone => (
    isStaffDeputed(s) ? 'deputed' : isStaffLongLeave(s) ? 'leave' : isStaffContract(s) ? 'contract' : ''
  ), []);

  // حفظ تعديل خلايا جدول الملاك (أو إضافة اسم جديد): المربوطة لحقول النظام، العادية في sheet، الحساسة في المجموعة المحمية
  const saveSheetRow = async (member: any | null, changes: SheetCellChange[]) => {
    if (!effectiveCanEdit) throw new Error('عذراً، ليست لديك صلاحية تعديل جدول الملاك');
    const nowIso = new Date().toISOString();
    const isNew = !member;
    const nameChange = changes.find((c) => c.col.bind === 'name');
    const newName = (nameChange?.value || member?.name || '').trim();
    if (!newName) throw new Error('الاسم مطلوب');
    const existingUsernames = [
      ...STAFF_DATA.map((s) => getOfficialStaffUsername(s)),
      ...STAFF_DATA.map((s) => s.id),
      ...firestoreUsers.map((u) => u.username || u.id || ''),
    ].filter(Boolean);
    const autoUsername = isNew ? generateUniqueEnglishUsername(newName, existingUsernames) : '';
    const id = isNew
      ? autoUsername
      : String(member.id || member.firestoreDocId);
    const bindPatch: Record<string, any> = {};
    const sheetPatch: Record<string, any> = {};
    const sensPatch: Record<string, any> = {};
    changes.forEach(({ col, value }) => {
      if (col.bind) bindPatch[col.bind] = value;
      else if (col.sensitive) sensPatch[col.key] = value;
      else sheetPatch[col.key] = value;
    });
    const maxOrder = firestoreUsers.reduce((m, u) => Math.max(m, Number(u.sheetOrder) || 0), 0);
    const base = isNew
      ? {
          id, officialId: id, username: autoUsername, email: `${autoUsername}@opdc.local`, authEmail: `${autoUsername}@opdc.local`,
          department: 'شعبة الإدارة والحاسبة', employmentType: 'ملاك', employmentStatus: 'مستمر', isActive: true,
          role: 'employee', accountType: 'internal', isExternalEntity: false, isCadreMember: true, addedViaRoster: true,
          sheetOrder: maxOrder + 1, createdAt: nowIso,
        }
      : member;
    const full = {
      ...base, ...bindPatch, name: newName,
      sheet: { ...(base.sheet || {}), ...sheetPatch },
      isQualityRosterOverride: true, isCadreMember: true, updatedAt: nowIso, updatedAtMs: Date.now(),
    };
    const remote = isNew ? full : {
      ...bindPatch, name: newName, officialId: member.officialId || id, department: full.department || '',
      ...(Object.keys(sheetPatch).length ? { sheet: sheetPatch } : {}),
      isCadreMember: true, isQualityRosterOverride: true, isDeleted: false, updatedAt: nowIso, updatedAtMs: Date.now(),
    };
    if (bindPatch.name && member?.name && bindPatch.name !== member.name) remote.previousName = member.name;
    const nk = staffNameKey(newName);
    if (nk) unmarkStaffDeleted(nk);

    setFirestoreUsers((prev) => {
      const copy = [...prev];
      const idx = copy.findIndex((u) => u.id === id || u.firestoreDocId === id);
      const rec = { ...full, id, firestoreDocId: id };
      if (idx >= 0) copy[idx] = { ...copy[idx], ...rec }; else copy.push(rec);
      writeStaffCache(copy);
      return copy;
    });

    const res = await saveStaffOverridesBulk({ [id]: full }, { remoteRecords: { [id]: remote } });
    if (res.failed) throw new Error(lastRosterSaveError || 'تعذر الحفظ في قاعدة البيانات — تحقق من الاتصال والصلاحية');
    if (Object.keys(sensPatch).length) await saveSensitiveBulk({ [id]: { name: newName, values: sensPatch } });

    // إنشاء حساب دخول تلقائي باسم مستخدم إنجليزي نظيف ومعلومات جدول الملاك الكاملة للموظف الجديد
    if (isNew && autoUsername) {
      const sheetObj = full.sheet || {};
      const loginPayload: Record<string, any> = {
        id: autoUsername,
        uid: autoUsername,
        username: autoUsername,
        officialId: autoUsername,
        name: newName,
        displayName: newName,
        email: `${autoUsername}@opdc.local`,
        authEmail: `${autoUsername}@opdc.local`,
        phone: String(full.phone || full.phoneNumber || sheetObj.phone || sheetObj.mobile || sheetObj['رقم الهاتف'] || '').trim(),
        jobTitle: String(full.jobTitle || sheetObj.jobTitle || sheetObj['العنوان الوظيفي'] || '').trim(),
        position: String(full.position || sheetObj.position || '').trim(),
        education: String(full.education || sheetObj.education || sheetObj['التحصيل الدراسي'] || '').trim(),
        department: full.department || 'الإدارة والحاسبة',
        workplace: full.department || 'الإدارة والحاسبة',
        unit: String(full.unit || '').trim(),
        employmentType: full.employmentType || 'ملاك',
        employmentStatus: full.employmentStatus || 'مستمر',
        employeeNumber: String(full.employeeNumber || sheetObj.employeeNumber || sheetObj['رقم الموظف'] || '').trim(),
        unifiedJobNumber: String(full.unifiedJobNumber || sheetObj.unifiedJobNumber || sheetObj['الرقم الوظيفي الموحد'] || '').trim(),
        fingerprintNumber: String(full.fingerprintNumber || sheetObj.fingerprintNumber || sheetObj['رقم البصمة'] || '').trim(),
        grade: String(full.grade || sheetObj.grade || '').trim(),
        stage: String(full.stage || sheetObj.stage || '').trim(),
        gender: String(full.gender || sheetObj.gender || '').trim(),
        role: 'employee',
        accountType: 'internal',
        isExternalEntity: false,
        isActive: true,
        createdFromRoster: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      void setDoc(doc(db, 'users_login', autoUsername), loginPayload, { merge: true }).catch(() => {});
    } else if (!isNew && Object.keys(bindPatch).length && (member.username || member.uid || member.authEmail)) {
      const loginId = String(member.firestoreDocId || member.id || '');
      if (loginId) void updateDoc(doc(db, 'users_login', loginId), { ...bindPatch, updatedAt: nowIso }).catch(() => {});
    }
    logActivity(
      profile || user,
      isNew ? 'إضافة موظف للملاك' : 'تعديل بيانات موظف',
      `${isNew ? 'إضافة' : 'تعديل'} (${newName}) في جدول الملاك: ${changes.map((c) => c.col.label).join('، ')}`,
      { employeeName: newName, targetEmployeeName: newName, employeeId: id, targetEmployeeId: id, category: 'data_edit' }
    ).catch(() => {});
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCanEdit) {
      globalShowAlert('عذراً، ليست لديك صلاحية لإضافة أو تعديل سجلات الموظفين', 'error');
      return;
    }

    if (!formData.name.trim()) {
      globalShowAlert('يرجى إدخال اسم المنتسب', 'warning');
      return;
    }

    setSavingStaff(true);

    const isOut = formData.employmentStatus !== 'مستمر' || formData.isActive === false;
    const cleanName = cleanPersonName(formData.name || '');
    const cleanKey = staffNameKey(formData.name || '');
    const existingUsernames = [
      ...STAFF_DATA.map((s) => getOfficialStaffUsername(s)),
      ...STAFF_DATA.map((s) => s.id),
      ...firestoreUsers.map((u) => u.username || u.id || ''),
    ].filter(Boolean);
    const matchingOfficial = findOfficialStaffMember({ name: formData.name });
    const generatedId = generateUniqueEnglishUsername(cleanName || formData.name || 'user', existingUsernames);
    const targetDocId = editingStaff?.firestoreDocId || (editingStaff?.id && !editingStaff.id.startsWith('staff-') && !editingStaff.id.startsWith('user_') ? editingStaff.id : (matchingOfficial?.id || generatedId));
    const targetId = editingStaff?.id || matchingOfficial?.id || targetDocId || generatedId;
    const resolvedUsername =
      (editingStaff?.username && isValidEnglishUsername(editingStaff.username) ? editingStaff.username : '') ||
      (matchingOfficial ? getOfficialStaffUsername(matchingOfficial) : '') ||
      (isValidEnglishUsername(targetId) ? targetId : generatedId);

    const updatedMember = {
      ...(matchingOfficial || {}),
      ...(editingStaff || {}),
      ...formData,
      name: formData.name.trim(),
      officialId: editingStaff?.officialId || matchingOfficial?.id || editingStaff?.id || targetId,
      isActive: !isOut,
      isTransferred: isOut ? true : false,
      position: formData.position || '',
      statusNotes: formData.statusNotes || '',
      employmentStatus: formData.employmentStatus || (isOut ? 'منقول' : 'مستمر'),
      accountType: 'internal',
      isExternalEntity: false,
      isQualityRosterOverride: true,
      isCadreMember: true,
      addedViaRoster: true,
      firestoreDocId: targetDocId,
      id: targetId,
      username: resolvedUsername,
      email: `${resolvedUsername}@opdc.local`,
      authEmail: `${resolvedUsername}@opdc.local`,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };

    const isEditMode = Boolean(editingStaff);
    const prevStaffData = editingStaff ? { ...editingStaff } : null;

    try {
      // 0. فك أي علامة حذف سابقة لهذا الاسم لضمان بقائه وظهوره في الكادر فوراً
      if (cleanKey) {
        unmarkStaffDeleted(cleanKey);
        setDeletedStaffNames(prev => prev.filter(k => k !== cleanKey));
        try {
          deleteDoc(doc(db, 'deleted_staff_records', cleanKey)).catch(() => {});
        } catch (_) {}
      }

      // 1. تسجيل التعديل فوراً في كاش التعديلات المركزية لوحدة الجودة
      const overridesToSave: Record<string, any> = { [targetId]: updatedMember };
      if (matchingOfficial?.id) {
        overridesToSave[matchingOfficial.id] = { ...updatedMember, id: matchingOfficial.id };
      }
      if (targetDocId && targetDocId !== targetId) {
        overridesToSave[targetDocId] = updatedMember;
      }
      writeStaffOverridesCache(overridesToSave);

      // 2. التحديث الفوري للواجهة وحفظ الكاش المحلي
      setFirestoreUsers(prev => {
        const copy = [...prev];
        const matchIdx = copy.findIndex(u => 
          (targetDocId && (u.id === targetDocId || u.firestoreDocId === targetDocId)) ||
          (targetId && (u.id === targetId || u.username === targetId)) ||
          (matchingOfficial?.id && (u.id === matchingOfficial.id || u.officialId === matchingOfficial.id)) ||
          (formData.name && isNameMatch(u.name || u.displayName || '', formData.name)) ||
          (editingStaff?.name && isNameMatch(u.name || u.displayName || '', editingStaff.name))
        );
        if (matchIdx >= 0) {
          copy[matchIdx] = { ...copy[matchIdx], ...updatedMember };
        } else {
          copy.unshift(updatedMember);
        }
        writeStaffCache(copy);
        return copy;
      });

      // 3. إشعار الواجهة وإغلاق النافذة فوراً دون أي تأخير
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: updatedMember }));
      }

      setShowModal(false);
      setSavingStaff(false);
      setEditingStaff(null);
      globalShowAlert(
        isEditMode
          ? 'تم حفظ وتعديل بيانات المنتسب بنجاح وتحديث الكادر!'
          : `تمت إضافة المنتسب بنجاح وتثبيته في الكادر وإنشاء حسابه التلقائي — اسم المستخدم: ${resolvedUsername}`,
        'success'
      );

      // 4. الحفظ في فايربيس ومراكز المزامنة في الخلفية دون تجميد واجهة المستخدم
      (async () => {
        try {
          await Promise.allSettled([
            saveStaffOverrideToHubAndStorage(targetId, updatedMember),
            matchingOfficial?.id && matchingOfficial.id !== targetId ? saveStaffOverrideToHubAndStorage(matchingOfficial.id, updatedMember) : Promise.resolve(),
            syncStaffMemberChange(updatedMember, prevStaffData, profile || user)
          ]);

          await logActivity(
            profile || user,
            isEditMode ? 'تعديل بيانات موظف' : 'إضافة موظف للملاك',
            `تم ${isEditMode ? 'تعديل بيانات' : 'إضافة'} الموظف (${formData.name}) - الشعبة: (${formData.department})، العنوان: (${formData.jobTitle || '-'}), المنصب: (${formData.position || '-'}), الحالة: (${formData.employmentStatus || 'مستمر'})`,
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
          ).catch(() => {});
        } catch (bgErr) {
          console.warn('Background staff save sync warning:', bgErr);
        }
      })();
    } catch (err: any) {
      console.error('Error saving staff member:', err);
      globalShowAlert(`حدث خطأ أثناء حفظ التعديلات: ${err?.message || 'يرجى المحاولة مجدداً'}`, 'error');
      setSavingStaff(false);
    }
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

          // 2. الحذف الفوري من مركز ملاك وحدة الجودة + Storage + فايربيس
          await deleteStaffFromHubAndStorage(
            docId || member.id || cleanKey,
            memberName,
            profile?.name || user?.displayName || 'وحدة الجودة'
          ).catch(() => {});

          if (member.firestoreDocId) {
            try {
              await deleteDoc(doc(db, 'users_login', member.firestoreDocId));
            } catch (delErr) {
              await saveStaffViaServer({ action: 'delete', docId: member.firestoreDocId, lookupId: member.id, lookupName: memberName, actor: profile || user }, profile || user).catch(() => {});
            }
          } else {
            await saveStaffViaServer({ action: 'delete', lookupId: member.id, lookupName: memberName, actor: profile || user }, profile || user).catch(() => {});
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

  // لا نحظر واجهة المستخدم أبداً إذا كانت السجلات متوفرة في كاش الملاك
  if (mergedStaff.length === 0 && loading && !timedOutFallback) {
    return (
      <div className="w-full min-h-[380px] flex flex-col items-center justify-center p-12 bg-white/40 dark:bg-slate-900/40 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 backdrop-blur-md">
        <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 animate-spin mb-4">
          <RefreshCw className="w-5 h-5" />
        </div>
        <h3 className="text-base font-black text-slate-800 dark:text-white mb-1.5">جاري تحميل وتحديث جدول ملاك القسم...</h3>
        <p className="text-xs font-semibold text-slate-400">يتم جلب وتأكيد سجلات كادر ملاك القسم المعتمد</p>
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8" dir="rtl">
      
      {/* ── البطاقات الإحصائية العلوية المعتمدة لكادر القسم ── */}
      <div className="flex flex-row items-stretch gap-2 sm:gap-2.5 mb-6 overflow-x-auto pb-1.5 custom-scrollbar w-full">
        {/* 1. الكادر الكلي */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'total_cadre' || filterActive === 'all' ? 'total_cadre' : 'total_cadre')}
          className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 sm:p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:scale-102 active:scale-95 ${
            filterActive === 'total_cadre' || filterActive === 'all' || filterActive === 'active'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400'
              : 'bg-white dark:bg-slate-800/80 border-emerald-200/60 dark:border-emerald-800/60 text-slate-800 dark:text-white hover:border-emerald-400 shadow-sm'
          }`}
          title="تصفية: الكادر الكلي للقسم (يشمل المستمرين والمنسبين خارج القسم والمجازين إجازات طويلة)"
        >
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            filterActive === 'total_cadre' || filterActive === 'all' || filterActive === 'active' ? 'bg-white/20 text-white' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
          }`}>
            <UserCheck className="w-4 h-4" />
          </div>
          <div className={`text-base sm:text-lg font-black leading-none ${filterActive === 'total_cadre' || filterActive === 'all' || filterActive === 'active' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {totalCadreCount}
          </div>
          <div className={`text-[10px] sm:text-[11px] font-bold leading-tight ${filterActive === 'total_cadre' || filterActive === 'all' || filterActive === 'active' ? 'text-emerald-100' : 'text-emerald-600 dark:text-emerald-400'}`}>
            الكادر الكلي
          </div>
        </button>

        {/* 2. الملاك الدائم */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'permanent' ? 'total_cadre' : 'permanent')}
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
          onClick={() => setFilterActive(filterActive === 'contracts' ? 'total_cadre' : 'contracts')}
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

        {/* 4. المنسبون */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'deputed' ? 'total_cadre' : 'deputed')}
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

        {/* 5. المجازون */}
        <button
          type="button"
          onClick={() => setFilterActive(filterActive === 'on_leave' ? 'total_cadre' : 'on_leave')}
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
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* أزرار الإجراءات الجماعية */}
        <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap">
          {/* التصدير والإضافة صارت من جدول الملاك نفسه (بأعمدته) */}

          {hrFileStaff && typeof document !== 'undefined' && createPortal(
            <div dir="rtl" className="fixed inset-0 z-[10050] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3" onClick={() => setHrFileStaff(null)}>
              <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-3xl bg-white dark:bg-[#0b1a12] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
                  <div>
                    <div className="font-black text-slate-900 dark:text-white">الملف الوظيفي — {hrFileStaff.name}</div>
                    <div className="text-xs font-bold text-slate-500">من ملف: {hrFileStaff.hrFileSource || 'ملف الملاك'}{hrFileStaff.hrFileUpdatedAt ? ` · ${String(hrFileStaff.hrFileUpdatedAt).slice(0, 10)}` : ''}</div>
                  </div>
                  <button onClick={() => setHrFileStaff(null)} className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center" aria-label="إغلاق"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-5 overflow-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(hrFileStaff.hrFile || {}).map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-slate-200 dark:border-white/10 p-3">
                        <div className="text-[11px] font-black text-slate-500">{k}</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white break-words">{String(v)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

          {showSpssImport && (
            <SpssImportModal onClose={() => setShowSpssImport(false)} userName={String(profile?.name || user?.name || user?.displayName || '')} roster={mergedStaff} onApply={effectiveCanEdit ? applySpssToRoster : undefined} />
          )}


        </div>
      </div>

      {/* ── شريط أدوات التحكم بسلايد الجدول والتكبير والتصغير والملاءمة ── */}
      <TableControlToolbar
        containerRef={tableContainerRef}
        zoom={tableZoom}
        onZoomChange={setTableZoom}
        targetContentWidth={6000}
        tableName="جدول ملاك ومنتسبي وعقود القسم"
        className="mb-4"
      />

      {/* جدول الملاك المعتمد الرسمي (بأعمدة ملف SPSS) — الجدول الوحيد ومصدر بيانات النظام */}
      <StaffSheetTable staff={filteredData} canEdit={effectiveCanEdit} onSaveRow={saveSheetRow} onDeleteRow={handleDelete} containerRef={tableContainerRef} zoom={tableZoom} toneOf={sheetToneOf} onAdvancedEdit={handleOpenModal} onStatusChange={handleOpenDeactivateModal} />

      {/* الجدول القديم أُزيل من العرض (جدول الملاك أعلاه هو المعتمد) — لا يُرسم إطلاقاً لتسريع التصفح */}
      {!fullView && (
      <div className={`overflow-hidden rounded-2xl ${fullView ? 'hidden' : ''} border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm`}>
        <div 
          className="overflow-x-auto transition-transform duration-150 origin-top-right"
          style={{ zoom: 1 }}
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
                  const isContract = isStaffContract(staffMember);
                  const isFirstPermanent = !isContract && idx === 0;
                  const isFirstContract = isContract && (idx === 0 || !isStaffContract(filteredData[idx - 1])) && filterActive !== 'permanent';
                  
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

                      <tr 
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors ${
                          isContract
                            ? 'bg-amber-50/20 dark:bg-amber-950/10 border-r-4 border-r-amber-400'
                            : 'border-r-4 border-r-emerald-500'
                        }`}
                      >
                        <td className="p-4 text-center text-slate-400 font-bold">
                          {idx + 1}
                        </td>
                        
                        {/* اسم الموظف */}
                        <td className="p-4">
                          <div className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2 flex-wrap">
                            {isContract ? (
                              <span title="عقد وزاري / تشغيلي"><FileSpreadsheet className="w-4 h-4 text-amber-500 shrink-0" /></span>
                            ) : (
                              <span title="كادر مستمر نشط على الملاك الدائم"><ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" /></span>
                            )}
                            <span>{staffMember.name}</span>
                            {staffMember.hrFile && Object.keys(staffMember.hrFile).length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHrFileStaff(staffMember)}
                                title="بيانات الملف الوظيفي (من ملف الملاك)"
                                className="no-print text-[10px] px-2 py-0.5 rounded-full font-black bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 hover:bg-indigo-200"
                                data-html2canvas-ignore="true"
                              >
                                ملف
                              </button>
                            )}
                            {isContract ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                عقد وزاري
                              </span>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                ملاك دائم
                              </span>
                            )}
                            {staffMember.statusOrderNumber && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono" title={`أمر رقم ${staffMember.statusOrderNumber}${staffMember.statusDate ? ` في ${staffMember.statusDate}` : ''}`}>
                                أمر {staffMember.statusOrderNumber}
                              </span>
                            )}
                            {staffMember.isOfficial && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                                ملاك رسمي
                              </span>
                            )}
                          </div>
                          {(staffMember.grade || staffMember.hireDate) && (
                            <div className="mt-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {staffMember.grade || ''}{staffMember.grade && staffMember.hireDate ? ' · ' : ''}{staffMember.hireDate ? `تعيين ${staffMember.hireDate}` : ''}
                            </div>
                          )}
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

                        {/* إجراءات التعديل والحذف */}
                        {effectiveCanEdit && (
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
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
      )}
      
      {/* ── ملخص العدادات السفلية ── */}
      <div className="mt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm font-bold text-slate-500 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex gap-6 flex-wrap">
          <div className="text-emerald-600 dark:text-emerald-400">الكادر الكلي: <span className="text-base font-black">{totalCadreCount} موظف</span></div>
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
                    {OFFICIAL_DEPARTMENT_DIVISIONS.map(deptName => (
                      <option key={deptName} value={deptName}>
                        {deptName}
                      </option>
                    ))}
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

                {/* الحقول الإضافية القادمة من الاستمارات أو الملف الشخصي — قابلة للتعديل والمزامنة ثنائية الاتجاه */}
                {editingStaff && (formData as any)?.extraFormFields && Object.keys((formData as any).extraFormFields).length > 0 && (
                  <div className="mt-4 p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 space-y-2.5">
                    <h4 className="text-xs font-black text-purple-700 dark:text-purple-300">
                      حقول إضافية متزامنة من الاستمارات والملف الشخصي ({Object.keys((formData as any).extraFormFields).length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {Object.entries((formData as any).extraFormFields).map(([ek, obj]: [string, any]) => (
                        <div key={ek}>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            {obj?.label || ek}
                          </label>
                          <input
                            type="text"
                            value={obj?.value || ''}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setFormData((prev: any) => ({
                                ...prev,
                                extraFormFields: {
                                  ...(prev.extraFormFields || {}),
                                  [ek]: { ...(obj || {}), label: obj?.label || ek, value: nextVal, updatedAt: new Date().toISOString() },
                                },
                              }));
                            }}
                            className="w-full bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700/70 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button 
                  type="button" 
                  disabled={savingStaff}
                  onClick={() => setShowModal(false)} 
                  className="px-6 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  type="submit" 
                  disabled={savingStaff}
                  className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-indigo-500/20 flex items-center gap-2"
                >
                  {savingStaff ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري الحفظ والمزامنة...</span>
                    </>
                  ) : (
                    <span>{editingStaff ? 'حفظ التعديلات' : 'إضافة الموظف'}</span>
                  )}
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
                    تحديد حالة المنتسب (تنسيب / تقاعد / نقل / انفصال)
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
                  اختر الحالة الوظيفية:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'منسب خارج القسم', label: 'منسب خارج القسم', icon: Send, color: 'border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-300' },
                    { id: 'منسب إلى القسم', label: 'منسب إلى القسم', icon: Building2, color: 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300' },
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
                    {(statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب إلى القسم' || statusForm.employmentStatus === 'منسب')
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
                    {(statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب إلى القسم' || statusForm.employmentStatus === 'منسب')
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
                  {(statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب') ? (
                    <span className="text-blue-600 dark:text-blue-400 font-black">الجهة المنسب إليها (المكان الذي ذهب إليه) *</span>
                  ) : statusForm.employmentStatus === 'منسب إلى القسم' ? (
                    <span className="text-teal-600 dark:text-teal-400 font-black">الجهة المنسب منها (المكان الذي جاء منه من خارج القسم/الشركة) *</span>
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
                    (statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب')
                      ? 'مثال: قسم التصاريح الأمنية، هيأة توزيع بغداد، شركة الخطوط...'
                      : statusForm.employmentStatus === 'منسب إلى القسم'
                      ? 'مثال: فرع بغداد، هيأة العمليات، شركة خطوط الأنابيب...'
                      : 'مثال: نُقل إلى هيأة العمليات / بلوغ السن القانوني للتقاعد...'
                  }
                  className={`w-full bg-slate-50 dark:bg-slate-800 border rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none ${
                    statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب'
                      ? 'border-blue-400 focus:border-blue-600'
                      : statusForm.employmentStatus === 'منسب إلى القسم'
                      ? 'border-teal-400 focus:border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 focus:border-indigo-500'
                  }`}
                />
              </div>

              {(statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب إلى القسم' || statusForm.employmentStatus === 'منسب') ? (
                <div className="p-3 bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/40 rounded-xl text-xs text-sky-900 dark:text-sky-200 font-bold space-y-1">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>تأثير التنسيب:</span>
                  </div>
                  <p className="text-[11px] text-sky-800 dark:text-sky-300 font-medium leading-relaxed">
                    • يبقى المنتسب ظاهراً في جدول الملاك ولا يختفي أو يُحذف أبداً.<br/>
                    • يُذكر مكان التنسيب بوضوح ({statusForm.employmentStatus === 'منسب إلى القسم' ? 'الجهة التي جاء منها' : 'الجهة التي ذهب إليها'}).<br/>
                    • في الموقف الصباحي يظهر المنسب خارج القسم تلقائياً بحالة «منسب خارج القسم».
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-xl text-xs text-amber-900 dark:text-amber-300 font-bold space-y-1">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>تأثير الإجراء:</span>
                  </div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-400 font-medium leading-relaxed">
                    • سيتم استبعاد المنتسب من إجمالي الكادر الفعلي المستمر للقسم فوراً.<br/>
                    • سيتم إيقاف صلاحيات الحساب تلقائياً كإجراء أمني معتمد.
                  </p>
                </div>
              )}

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
                  <span>
                    {savingStatus
                      ? 'جاري الحفظ...'
                      : (statusForm.employmentStatus === 'منسب خارج القسم' || statusForm.employmentStatus === 'منسب إلى القسم' || statusForm.employmentStatus === 'منسب')
                      ? 'تأكيد وحفظ حالة التنسيب'
                      : 'تأكيد وإخراج من الكادر الفعلي'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
