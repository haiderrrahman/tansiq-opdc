"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { soundEffects } from '@/lib/soundEffects';
import { exportReportXlsx, XlsxField } from '@/lib/xlsxReports';
import { 
  getTodayDateString, 
  getDefaultStaffForDepartment, 
  saveDivisionMorningStatus, 
  listenDivisionMorningStatus,
  DivisionMorningStatus,
  MorningStaffRecord,
  MorningAttendanceStatus,
  findMorningDivision,
  normalizeArabicText,
  canUserManageMorningStatus,
  readStaffCache,
  getStaffAdministrativeRank,
  getStaffDisplayUnit
} from '@/lib/morningStatus';
import { throttledRosterServerSync, writeStaffCache, listenQualityStaffRoster, getDivisionManagerFromRoster, formatTripleHeadName } from '@/lib/qualityRoster';
import { useOrgChartLive } from '@/lib/orgChartUnits';
import { isNameMatch } from '@/lib/syncEngine';
import { getOfficialDivisionHead, resolveDynamicDivisionHead, getDivisionHeadTitle } from '@/lib/departments';
import { logActivity } from '@/lib/activityLog';
import { clockSkewMinutes, syncServerClock } from '@/lib/serverClock';
import { 
  Clock, Users, CheckCircle2, AlertTriangle, Printer, FileSpreadsheet, 
  Save, RefreshCw, Search, ArrowRight, Sparkles, Building2, UserCheck, 
  Calendar, ShieldCheck, Check, Plane, X, AlertCircle, FileText, Filter, Eye,
  Send, Edit, Lock, Unlock, Edit3, GraduationCap
} from 'lucide-react';
import { globalShowAlert } from '@/components/UIProvider';

interface DivisionMorningStatusSectionProps {
  departmentId?: string;
  divisionId?: string;
  departmentName?: string;
  divisionName?: string;
  onBack?: () => void;
  canEdit?: boolean;
}

export default function DivisionMorningStatusSection({
  departmentId: propDepartmentId,
  divisionId,
  departmentName: propDepartmentName,
  divisionName,
  onBack,
  canEdit: propCanEdit
}: DivisionMorningStatusSectionProps) {
  const departmentId = divisionId || propDepartmentId || 'admin';
  const departmentName = divisionName || propDepartmentName || 'الشعبة';

  const { user, profile } = useAuth() as any;
  // مفتاح فريد لكل موظف (المعرف، وإن غاب فالاسم بعد التوحيد) — لا يتأثر موظفان ببعض
  const keyOf = (r: { employeeId?: string; employeeName?: string }) =>
    (r.employeeId && String(r.employeeId).trim()) || normalizeArabicText(r.employeeName || '');
  // تعديلات محلية لم تُحفظ بعد: أي تحديث يصل من الخادم لا يمسحها
  const editSeqRef = useRef(0);
  const savedSeqRef = useRef(0);
  const hasUnsavedEdits = () => editSeqRef.current > savedSeqRef.current;
  const effectiveUser = useMemo(() => profile || user || {}, [profile, user]);

  // فحص مستوى الصلاحية (عرض فقط أو عرض وإضافة) تلقائياً
  const userAccess = useMemo(() => {
    return canUserManageMorningStatus(effectiveUser, departmentId);
  }, [effectiveUser, departmentId]);

  const canEdit = propCanEdit !== undefined ? propCanEdit : userAccess.canEdit;
  const canView = userAccess.canView;

  const [theme, setTheme] = useState('dark');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>(() => readStaffCache());
  const [savedStatus, setSavedStatus] = useState<DivisionMorningStatus | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const isEditingRef = useRef(isEditing);
  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);
  const [records, setRecords] = useState<MorningStaffRecord[]>(() => {
    return getDefaultStaffForDepartment(departmentId, readStaffCache());
  });

  const liveOrgChart = useOrgChartLive();

  // مسؤول الشعبة أو الوحدة المعتمد رسمياً متزامناً لحظياً مع جدول الملاك والهيكلية ومستبعداً أي محذوف أو منقول
  const { headName: officialDivisionHead, headTitle: officialDivisionHeadTitle } = useMemo(() => {
    const resolved = resolveDynamicDivisionHead(departmentId || departmentName, firestoreUsers);
    const rosterMgr = getDivisionManagerFromRoster(departmentId || departmentName, firestoreUsers);
    // 1. أولوية للمسؤول الفعلي الموجود حالياً في جدول الملاك الرسمي
    if (rosterMgr && !rosterMgr.isDefault && rosterMgr.name && rosterMgr.name !== 'بدون مسؤول') {
      return { headName: rosterMgr.name, headTitle: resolved.headTitle };
    }
    // 2. إذا وجد resolveDynamicDivisionHead اسماً فعلياً (غير العنوان العام)
    if (resolved.headName && resolved.headName !== resolved.headTitle && resolved.headName !== 'مسؤول الشعبة' && resolved.headName !== 'مسؤول الوحدة') {
      return resolved;
    }
    // 3. الاعتماد على الهيكلية التنظيمية الحية إن عُدّل المسؤول فيها يدوياً
    const branches = Array.isArray(liveOrgChart?.branches) ? liveOrgChart.branches : [];
    const normDept = normalizeArabicText(departmentName || departmentId || '');
    const matchedBranch = branches.find((b: any) => {
      const bId = String(b?.id || '').replace(/^branch[_-]/, '');
      const bName = normalizeArabicText(b?.name || '');
      return (departmentId && bId === departmentId) || (normDept && bName && (bName.includes(normDept) || normDept.includes(bName)));
    });
    if (matchedBranch?.head) {
      const cleanHead = formatTripleHeadName(String(matchedBranch.head).replace(/^(السيد\/ة|السيد|السيدة)\s+/, '').trim());
      if (cleanHead && cleanHead !== 'بدون مسؤول' && cleanHead !== 'مسؤول الشعبة') {
        return { headName: cleanHead, headTitle: resolved.headTitle };
      }
    }
    return resolved;
  }, [departmentId, departmentName, firestoreUsers, liveOrgChart]);

  // حالة قفل الموقف (متاح دوماً لمن يملك صلاحية التعديل canEdit، ومقفل كقراءة فقط لغير المخولين)
  const isActionLocked = !canEdit;
  const [generalNotes, setGeneralNotes] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [cadreFilter, setCadreFilter] = useState<'all' | 'ملاك' | 'عقد'>('all');
  const [selectedUnit, setSelectedUnit] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  // نتيجة آخر إرسال: هل تأكد وصوله لقاعدة البيانات (كما تقرؤه وحدة البصمة)؟
  const [delivery, setDelivery] = useState<{ confirmed: boolean; detail?: string; date: string } | null>(null);
  const [skewMin, setSkewMin] = useState<number>(() => clockSkewMinutes());
  const dateTouchedRef = useRef(false);
  // تصحيح التاريخ حسب وقت الخادم: جهاز ساعته غير مضبوطة كان يرسل الموقف بتاريخ خاطئ فلا يظهر عند وحدة البصمة
  useEffect(() => {
    const apply = () => {
      setSkewMin(clockSkewMinutes());
      if (!dateTouchedRef.current) {
        const t = getTodayDateString();
        setSelectedDate((cur) => (cur !== t ? t : cur));
      }
    };
    syncServerClock().then(apply).catch(() => {});
    window.addEventListener('opdc_clock_synced', apply);
    return () => window.removeEventListener('opdc_clock_synced', apply);
  }, []);
  const [dataEntryName, setDataEntryName] = useState<string>(() => {
    return effectiveUser?.name || effectiveUser?.displayName || '';
  });

  // مزامنة اسم مدخل البيانات تلقائياً بمجرد اكتمال تحميل المستخدم
  useEffect(() => {
    if (!dataEntryName && (effectiveUser?.name || effectiveUser?.displayName)) {
      setDataEntryName(effectiveUser?.name || effectiveUser?.displayName || '');
    }
  }, [effectiveUser?.name, effectiveUser?.displayName, dataEntryName]);

  const printRef = useRef<HTMLDivElement>(null);

  // حساب إزاحة القائمة الجانبية على الشاشات الكبيرة لضمان عدم اختفاء أو قص شريط الإرسال العائم خلف القائمة
  const [sidebarOffset, setSidebarOffset] = useState<number>(0);

  useEffect(() => {
    const updateOffset = () => {
      if (typeof window === 'undefined') return;
      if (window.innerWidth >= 1024) {
        const aside = document.querySelector('aside');
        if (aside) {
          const rect = aside.getBoundingClientRect();
          if (rect.width > 50) {
            setSidebarOffset(rect.width);
            return;
          }
        }
        setSidebarOffset(288); // 18rem عرض القائمة الجانبية الافتراضي على الديسكتوب
      } else {
        setSidebarOffset(0);
      }
    };

    updateOffset();
    window.addEventListener('resize', updateOffset);

    let observer: MutationObserver | null = null;
    const aside = document.querySelector('aside');
    if (aside && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(updateOffset);
      observer.observe(aside, { attributes: true, attributeFilter: ['class', 'style'] });
    }

    return () => {
      window.removeEventListener('resize', updateOffset);
      if (observer) observer.disconnect();
    };
  }, []);

  useEffect(() => {
    setTheme(localStorage.getItem('opdc_theme') || 'dark');
    const handleTheme = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', handleTheme);
    return () => window.removeEventListener('themeChange', handleTheme);
  }, []);

  // جلب موظفي النظام من users_login وكاش الملاك للمطابقة اللحظية مع جدول الملاك في وحدة الجودة
  useEffect(() => {
    let isMounted = true;

    // 1. مزامنة فورية مع حدث تحديث كاش جدول الملاك في وحدة الجودة
    const handleCacheUpdated = () => {
      const cached = readStaffCache();
      if (isMounted && cached && cached.length > 0) {
        setFirestoreUsers(cached);
      }
    };
    window.addEventListener('opdc_staff_cache_updated', handleCacheUpdated);

    // 2. جلب مباشر من مسار الخادم الموحد (/api/staff/sync) لضمان التطابق 100% مع جدول الملاك في وحدة الجودة
    const loadFromServer = async () => {
      try {
        const serverUsers = await throttledRosterServerSync();
        if (isMounted && serverUsers && serverUsers.length > 0) {
          setFirestoreUsers(serverUsers);
        }
      } catch {}
    };
    loadFromServer();

    // 3. الاستماع الحي لجدول الملاك الموحد في وحدة الجودة عبر كافة القنوات
    const unsub = listenQualityStaffRoster((canonicalRoster, mergedUsers) => {
      if (isMounted && (canonicalRoster.length > 0 || mergedUsers.length > 0)) {
        setFirestoreUsers(canonicalRoster.length > 0 ? canonicalRoster : mergedUsers);
      }
    });

    return () => {
      isMounted = false;
      window.removeEventListener('opdc_staff_cache_updated', handleCacheUpdated);
      unsub();
    };
  }, []);

  // استماع للإجازات المصادق عليها لهذا التاريخ لدمجها تلقائياً بالموقف الصباحي
  const [approvedLeaves, setApprovedLeaves] = useState<any[]>([]);

  const firestoreUsersRef = useRef(firestoreUsers);
  useEffect(() => {
    firestoreUsersRef.current = firestoreUsers;
  }, [firestoreUsers]);

  const approvedLeavesRef = useRef(approvedLeaves);
  useEffect(() => {
    approvedLeavesRef.current = approvedLeaves;
  }, [approvedLeaves]);

  const effectiveUserRef = useRef(effectiveUser);
  useEffect(() => {
    effectiveUserRef.current = effectiveUser;
  }, [effectiveUser]);

  useEffect(() => {
    let unsub1: (() => void) | null = null;
    let unsub2: (() => void) | null = null;
    let unsub3: (() => void) | null = null;
    try {
      const leavesMap = new Map<string, any>();
      const updateApproved = () => {
        setApprovedLeaves(Array.from(leavesMap.values()));
      };

      const checkAndAdd = (snap: any) => {
        snap.forEach((d: any) => {
          const data = d.data();
          if (data.type === 'leaves' || data.type === 'sick_leaves' || data.leaveType) {
            // تُرفق الإجازة تلقائياً بالموقف الصباحي فور موافقة مسؤول الشعبة (أو موافقة مدير القسم)
            const isApproved =
              data.branchApproved === true ||
              data.status === 'forwarded_to_director' ||
              data.stage === 'director_review' ||
              data.status === 'approved' ||
              data.status === 'approved_by_director' ||
              data.stage === 'completed' ||
              Boolean(data.directorApproved);
            if (isApproved && (data.startDate || data.date || data.morningStatusDate)) {
              const start = data.startDate || data.date || data.morningStatusDate;
              const end = data.endDate || start;
              if (selectedDate >= start && selectedDate <= end) {
                leavesMap.set(d.id, { id: d.id, ...data });
              }
            }
          }
        });
        updateApproved();
      };

      unsub1 = onSnapshot(collection(db, 'employee_records'), checkAndAdd, (err) => console.warn('Employee leaves sync notice:', err));
      unsub2 = onSnapshot(collection(db, 'central_employee_records'), checkAndAdd, (err) => console.warn('Central leaves sync notice:', err));
      unsub3 = onSnapshot(collection(db, 'developer_chats', 'morning_status_records', 'messages'), checkAndAdd, () => {});
    } catch (err) {
      console.warn('Leaves listener setup error:', err);
    }
    return () => {
      try {
        if (unsub1) unsub1();
        if (unsub2) unsub2();
        if (unsub3) unsub3();
      } catch {}
    };
  }, [selectedDate]);

  // 1. مزامنة فورية تلقائية لكادر الموقف الصباحي مع أي تعديل يطرأ على جدول الملاك (نقل، تعديل اسم، منصب، وحدة، صفة، إجازة أمومة/5 سنوات/عجز طبي)
  useEffect(() => {
    const defaultStaff = getDefaultStaffForDepartment(departmentId, firestoreUsers);
    if (defaultStaff.length === 0) return;

    setRecords(prev => {
      if (prev.length === 0) return defaultStaff;

      const map = new Map<string, MorningStaffRecord>();
      // تثبيت كادر الشعبة المعتمد من جدول الملاك كمرجعية حصرية
      defaultStaff.forEach(s => map.set(normalizeArabicText(s.employeeName), { ...s }));
      // فهرس بمعرّف الموظف: إذا تغيّر الاسم في جدول الملاك تبقى حالة الموظف وملاحظاته ويظهر الاسم الجديد
      const idToKey = new Map<string, string>();
      defaultStaff.forEach(s => { if (s.employeeId) idToKey.set(String(s.employeeId), normalizeArabicText(s.employeeName)); });

      // مطابقة حالات الدوام والملاحظات السابقة للموظفين المستمرين فقط
      prev.forEach(r => {
        if (r.employeeId === 'salima_khidhir' ||
            r.employeeId === 'abduladhim_raheem' ||
            r.employeeId === 'anwar_subhi' ||
            r.employeeId === 'murtadha_niema' ||
            r.employeeId === 'mohammed_khalid') return;
        const byIdKey = r.employeeId ? idToKey.get(String(r.employeeId)) : undefined;
        const norm = byIdKey || normalizeArabicText(r.employeeName);
        const def = map.get(norm);
        if (def) {
          // إذا كان جدول الملاك يشير إلى حالة طويلة ثابتة (أمومة/5 سنوات/عجز طبي/منسب خارج القسم) نعتمدها فوق "حضور" أو أي حالة طويلة قديمة مخالفة
          const fixedSet = new Set(['أمومة', 'إجازة 5 سنوات', 'عجز طبي', 'منسب خارج القسم']);
          const rosterOverridesStale =
            !isEditingRef.current &&
            fixedSet.has(def.status) &&
            (r.status === 'حضور' || (fixedSet.has(r.status) && r.status !== def.status));
          const effectiveStatus = (!savedStatus?.isSubmitted && !isEditingRef.current && r.status === 'حضور' && def.status !== 'حضور') || rosterOverridesStale
            ? def.status
            : r.status;
          const effectiveNotes = rosterOverridesStale ? (def.notes || '') : ((r.notes && r.notes.trim()) ? r.notes : (def.notes || ''));
          map.set(norm, {
            ...def,
            status: effectiveStatus,
            notes: effectiveNotes
          });
        }
      });

      return Array.from(map.values()).sort((a, b) => {
        const rankA = getStaffAdministrativeRank(a);
        const rankB = getStaffAdministrativeRank(b);
        if (rankA !== rankB) return rankA - rankB;
        return String(a?.employeeName ?? '').localeCompare(String(b?.employeeName ?? ''), 'ar');
      });
    });
  }, [firestoreUsers, departmentId, savedStatus?.isSubmitted]);

  // دمج الإجازات المصادق عليها تلقائياً إذا لم يكن الموقف قد أُرسل بعد
  useEffect(() => {
    if (savedStatus?.isSubmitted || approvedLeaves.length === 0) return;
    setRecords(prev => prev.map(s => {
      if (s.status !== 'حضور') return s;
      const normName = normalizeArabicText(s.employeeName);
      const matchedLeave = approvedLeaves.find(l => {
        const lName = normalizeArabicText(l.employeeName || '');
        return (l.employeeId && s.employeeId && String(l.employeeId).trim() === String(s.employeeId).trim()) ||
               (lName && lName === normName);
      });
      if (matchedLeave) {
        const isSick = matchedLeave.type === 'sick_leaves';
        return {
          ...s,
          status: (isSick ? 'مرضية' : 'إجازة') as MorningAttendanceStatus,
          notes: s.notes || (isSick ? `إجازة مرضية مصادق عليها (${matchedLeave.hospitalClinic || 'تقرير طبي'})` : `إجازة مصادق عليها (${matchedLeave.leaveType || 'رسمية'})`)
        };
      }
      return s;
    }));
  }, [approvedLeaves, savedStatus?.isSubmitted]);

  // الاستماع اللحظي لحالة الموقف الصباحي للشعبة في التاريخ المحدد (مستقر دون إعادة اشتراك متكررة)
  useEffect(() => {
    setIsEditing(false);
    isEditingRef.current = false;
    // تاريخ/شعبة جديدة: التعديلات غير المحفوظة تخص الموقف السابق فقط
    savedSeqRef.current = editSeqRef.current;

    const currentUsers = firestoreUsersRef.current;
    const initialStaff = getDefaultStaffForDepartment(departmentId, currentUsers);
    if (initialStaff.length > 0) {
      setRecords(prev => prev.length === 0 ? initialStaff : prev);
    }

    const unsub = listenDivisionMorningStatus(selectedDate, departmentId, (status) => {
      setSavedStatus(status);

      // إذا كان المستخدم قد فعّل وضع التعديل اليدوي أو لديه تعديلات لم تُحفظ، نحافظ على تعديلاته الحالية
      if (isEditingRef.current || hasUnsavedEdits()) {
        return;
      }

      const defaultStaff = getDefaultStaffForDepartment(departmentId, firestoreUsersRef.current);
      const currUser = effectiveUserRef.current;

      if (status && status.records && status.records.length > 0) {
        setIsEditing(false); // مقفل تلقائياً بعد الإرسال لحين الضغط على تعديل الموقف
        setGeneralNotes(status.generalNotes || '');
        setDataEntryName(status.dataEntryBy || currUser?.name || currUser?.displayName || '');
        
        // دمج الكادر المحفوظ مع الكادر الافتراضي المعتمد للشعبة من جدول الملاك
        const map = new Map<string, MorningStaffRecord>();
        
        // تثبيت كادر الشعبة الفعلي من جدول الملاك أولاً (المصدر الحصري للأسماء والتفاصيل والعدد)
        defaultStaff.forEach(s => map.set(normalizeArabicText(s.employeeName), { ...s }));
        
        // استعادة حالات الدوام والملاحظات اليومية المحفوظة مع مطابقة مرنة
        status.records.forEach(r => {
          if (r.employeeId === 'salima_khidhir' ||
              r.employeeId === 'abduladhim_raheem' ||
              r.employeeId === 'anwar_subhi' ||
              r.employeeId === 'murtadha_niema' ||
              r.employeeId === 'mohammed_khalid') return;
          const norm = normalizeArabicText(r.employeeName);
          let def = map.get(norm);
          if (!def) {
            const allStaff = Array.from(map.values());
            def = allStaff.find(v => 
              (v.employeeId && r.employeeId && String(v.employeeId).trim() === String(r.employeeId).trim()) ||
              isNameMatch(v.employeeName, r.employeeName)
            );
          }
          if (def) {
            const fixedSet = new Set(['أمومة', 'إجازة 5 سنوات', 'عجز طبي', 'منسب خارج القسم']);
            const savedSt = (r.status as MorningAttendanceStatus) || def.status || 'حضور';
            const rosterOverridesStale =
              fixedSet.has(def.status) &&
              (savedSt === 'حضور' || (fixedSet.has(savedSt) && savedSt !== def.status));
            map.set(normalizeArabicText(def.employeeName), {
              ...def,
              status: rosterOverridesStale ? def.status : savedSt,
              notes: rosterOverridesStale
                ? (def.notes || '')
                : ((r.notes !== undefined && r.notes !== null && String(r.notes).trim() !== '') ? r.notes : (def.notes || '')),
              // الإبقاء على موافقة مدير القسم حتى لا تضيع عند إعادة حفظ الموقف
              ...((r as any).directorApproved ? { directorApproved: true, directorApprovedAt: (r as any).directorApprovedAt || '', directorApprovedBy: (r as any).directorApprovedBy || '' } : {}),
            } as any);
          }
        });

        // ترتيب هرمي إداري رسمي: مسؤول الشعبة أولاً، ثم الوكيل، ثم مسؤولو الوحدات، ثم الموظفون، ثم العقود
        const sorted = Array.from(map.values()).sort((a, b) => {
          const rankA = getStaffAdministrativeRank(a);
          const rankB = getStaffAdministrativeRank(b);
          if (rankA !== rankB) return rankA - rankB;
          return String(a?.employeeName ?? '').localeCompare(String(b?.employeeName ?? ''), 'ar');
        });

        setRecords(sorted.length > 0 ? sorted : defaultStaff);
      } else {
        // لا يوجد سجل سابق لهذا اليوم (isActionLocked يكون false تلقائياً لأن savedStatus فارغ)
        setIsEditing(false);
        const currentStaff = defaultStaff.length > 0 ? defaultStaff : getDefaultStaffForDepartment(departmentId);
        const currLeaves = approvedLeavesRef.current;
        const staffWithApprovedLeaves = currentStaff.map(s => {
          const normName = normalizeArabicText(s.employeeName);
          const matchedLeave = currLeaves.find(l => {
            const lName = normalizeArabicText(l.employeeName || '');
            return (l.employeeId && s.employeeId && String(l.employeeId).trim() === String(s.employeeId).trim()) ||
                   (lName && lName === normName);
          });
          if (matchedLeave) {
            const isSick = matchedLeave.type === 'sick_leaves';
            return {
              ...s,
              status: (isSick ? 'مرضية' : 'إجازة') as MorningAttendanceStatus,
              notes: s.notes || (isSick ? `إجازة مرضية مصادق عليها (${matchedLeave.hospitalClinic || 'تقرير طبي'})` : `إجازة مصادق عليها (${matchedLeave.leaveType || 'رسمية'})`)
            };
          }
          return s;
        });

        setRecords(staffWithApprovedLeaves);
        setGeneralNotes('');
        setDataEntryName(currUser?.name || currUser?.displayName || '');
      }
    });

    return () => unsub();
  }, [selectedDate, departmentId]);

  // قائمة الوحدات التابعة المستخلصة من كادر الشعبة
  const availableUnits = useMemo(() => {
    const set = new Set<string>();
    records.forEach(r => {
      if (r.unit) set.add(r.unit);
    });
    return Array.from(set);
  }, [records]);

  // إحصائيات الموقف اللحظية
  const stats = useMemo(() => {
    const total = records.length;
    const present = records.filter(r => r.status === 'حضور').length;
    const leaves = records.filter(r => r.status === 'إجازة').length;
    const sick = records.filter(r => r.status === 'مرضية').length;
    const timeOff = records.filter(r => r.status === 'زمنية').length;
    const rest = records.filter(r => r.status === 'استراحة').length;
    const maternity = records.filter(r => r.status === 'أمومة').length;
    const fiveYearLeave = records.filter(r => r.status === 'إجازة 5 سنوات').length;
    const medicalDisability = records.filter(r => r.status === 'عجز طبي').length;
    const absence = records.filter(r => r.status === 'غياب').length;
    const missions = records.filter(r => r.status === 'إيفاد').length;
    const attendancePct = total > 0 ? Math.round((present / total) * 100) : 0;

    return { total, present, leaves, sick, timeOff, rest, maternity, fiveYearLeave, medicalDisability, absence, missions, attendancePct };
  }, [records]);

  // تطبيق الفلاتر والبحث
  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      if (searchQuery.trim() && 
          !r.employeeName.includes(searchQuery.trim()) && 
          !(r.jobTitle || '').includes(searchQuery.trim()) &&
          !(r.position || '').includes(searchQuery.trim()) &&
          !(r.education || '').includes(searchQuery.trim()) &&
          !(r.unit || '').includes(searchQuery.trim())) {
        return false;
      }
      if (statusFilter !== 'all' && r.status !== statusFilter) {
        return false;
      }
      if (cadreFilter !== 'all' && (r.employmentType || 'ملاك') !== cadreFilter) {
        return false;
      }
      if (selectedUnit !== 'all' && r.unit !== selectedUnit) {
        return false;
      }
      return true;
    });
  }, [records, searchQuery, statusFilter, cadreFilter, selectedUnit]);

  const silentSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

  // دالة مزامنة صامتة مجدولة لرفع أي تعديل أولاً بأول إلى وحدة البصمة المركزية دون إغراق الخادم
  const syncRecordsToFingerprintSilently = (nextRecords: MorningStaffRecord[], nextGeneralNotes?: string, delayMs = 1200) => {
    if (!canEdit || nextRecords.length === 0) return;
    if (silentSyncTimerRef.current) {
      clearTimeout(silentSyncTimerRef.current);
    }
    silentSyncTimerRef.current = setTimeout(async () => {
      const seqAtSave = editSeqRef.current;
      try {
        const total = nextRecords.length;
        const present = nextRecords.filter(r => r.status === 'حضور').length;
        const leaves = nextRecords.filter(r => r.status === 'إجازة').length;
        const sick = nextRecords.filter(r => r.status === 'مرضية').length;
        const timeOff = nextRecords.filter(r => r.status === 'زمنية').length;
        const rest = nextRecords.filter(r => r.status === 'استراحة').length;
        const maternity = nextRecords.filter(r => r.status === 'أمومة').length;
        const fiveYearLeave = nextRecords.filter(r => r.status === 'إجازة 5 سنوات').length;
        const medicalDisability = nextRecords.filter(r => r.status === 'عجز طبي').length;
        const absence = nextRecords.filter(r => r.status === 'غياب').length;
        const missions = nextRecords.filter(r => r.status === 'إيفاد').length;

        await saveDivisionMorningStatus({
          date: selectedDate,
          departmentId,
          departmentName,
          totalStaff: total,
          presentCount: present,
          leaveCount: leaves,
          sickLeaveCount: sick,
          timeOffCount: timeOff,
          restCount: rest,
          maternityCount: maternity,
          fiveYearLeaveCount: fiveYearLeave,
          medicalDisabilityCount: medicalDisability,
          absenceCount: absence,
          missionsCount: missions,
          records: nextRecords,
          generalNotes: nextGeneralNotes !== undefined ? nextGeneralNotes : (generalNotes || ''),
          submittedBy: officialDivisionHead,
          submittedByUid: '',
          dataEntryBy: dataEntryName.trim() || effectiveUser?.name || effectiveUser?.displayName || 'مدخل البيانات',
          dataEntryByUid: effectiveUser?.uid || '',
        }, effectiveUser);
        savedSeqRef.current = Math.max(savedSeqRef.current, seqAtSave);
      } catch (e) {
        console.warn('Auto silent sync notice:', e);
        globalShowAlert('لم يُحفظ آخر تعديل على الموقف الصباحي بعد. تحقق من الإنترنت ثم اضغط «حفظ».', 'warning');
      }
    }, delayMs);
  };

  // تحديث حالة موظف فردي (مع رفع لحظي تلقائي لوحدة البصمة إذا كان الموقف معتمداً)
  const handleStatusChange = (indexInFiltered: number, newStatus: MorningAttendanceStatus) => {
    const targetItem = filteredRecords[indexInFiltered];
    if (!targetItem) return;

    editSeqRef.current += 1;
    const targetKey = keyOf(targetItem);
    setRecords(prev => {
      const updated = prev.map(item => {
        if (keyOf(item) === targetKey) {
          if (item.status === newStatus) return item;
          // تغيير الحالة يُسقط موافقة المدير السابقة (تحتاج موافقة جديدة إن بقيت إجازة)
          const { directorApproved, directorApprovedAt, directorApprovedBy, ...rest } = item as any;
          return { ...rest, status: newStatus } as MorningStaffRecord;
        }
        return item;
      });
      if (savedStatus) {
        syncRecordsToFingerprintSilently(updated);
      }
      return updated;
    });
  };

  // تحديث ملاحظات موظف
  const handleNotesChange = (indexInFiltered: number, notes: string) => {
    const targetItem = filteredRecords[indexInFiltered];
    if (!targetItem) return;

    editSeqRef.current += 1;
    const targetKey = keyOf(targetItem);
    setRecords(prev => {
      const updated = prev.map(item => (keyOf(item) === targetKey ? { ...item, notes } : item));
      // بعد إرسال الموقف تُحفظ الملاحظة تلقائياً بعد توقف الكتابة
      if (savedStatus) syncRecordsToFingerprintSilently(updated, undefined, 2500);
      return updated;
    });
  };

  // تعيين الكل حضور بنقرة واحدة (مع رفع فوري تلقائي لوحدة البصمة)
  const handleMarkAllPresent = () => {
    editSeqRef.current += 1;
    setRecords(prev => {
      const updated = prev.map(item => ({ ...item, status: 'حضور' as MorningAttendanceStatus }));
      if (savedStatus) {
        syncRecordsToFingerprintSilently(updated);
      }
      return updated;
    });
    try {
      soundEffects.playSuccessChime();
    } catch (e) {}
    globalShowAlert('تم تحديد جميع منتسبي الشعبة كـ "حضور" بنجاح', 'success');
  };

  // حفظ واعتماد الموقف الصباحي أو تعديله
  const handleSaveAndSubmit = async () => {
    if (silentSyncTimerRef.current) {
      clearTimeout(silentSyncTimerRef.current);
      silentSyncTimerRef.current = null;
    }
    if (records.length === 0) {
      globalShowAlert('لا يوجد موظفون لحفظ الموقف الصباحي', 'warning');
      return;
    }

    setSaving(true);
    const seqAtSave = editSeqRef.current;
    try {
      const isAlreadySubmitted = Boolean(savedStatus);
      const res = await saveDivisionMorningStatus({
        date: selectedDate,
        departmentId,
        departmentName,
        totalStaff: stats.total,
        presentCount: stats.present,
        leaveCount: stats.leaves,
        sickLeaveCount: stats.sick,
        timeOffCount: stats.timeOff,
        restCount: stats.rest,
        maternityCount: stats.maternity,
        fiveYearLeaveCount: stats.fiveYearLeave,
        medicalDisabilityCount: stats.medicalDisability,
        absenceCount: stats.absence,
        missionsCount: stats.missions,
        records,
        generalNotes: generalNotes || '',
        submittedBy: officialDivisionHead,
        submittedByUid: '',
        dataEntryBy: dataEntryName.trim() || effectiveUser?.name || effectiveUser?.displayName || 'مدخل البيانات',
        dataEntryByUid: effectiveUser?.uid || '',
      }, effectiveUser);

      const nowIso = new Date().toISOString();
      const updatedStatus: DivisionMorningStatus = {
        id: `${selectedDate}_${departmentId}`,
        date: selectedDate,
        departmentId,
        departmentName,
        totalStaff: stats.total,
        presentCount: stats.present,
        leaveCount: stats.leaves,
        sickLeaveCount: stats.sick,
        timeOffCount: stats.timeOff,
        restCount: stats.rest,
        maternityCount: stats.maternity,
        fiveYearLeaveCount: stats.fiveYearLeave,
        medicalDisabilityCount: stats.medicalDisability,
        absenceCount: stats.absence,
        missionsCount: stats.missions,
        records,
        generalNotes: generalNotes || '',
        submittedBy: officialDivisionHead,
        submittedByUid: '',
        dataEntryBy: dataEntryName.trim() || effectiveUser?.name || effectiveUser?.displayName || 'مدخل البيانات',
        dataEntryByUid: effectiveUser?.uid || '',
        isSubmitted: true,
        submittedAt: savedStatus?.submittedAt || nowIso,
        lastModifiedAt: nowIso,
        lastModifiedBy: effectiveUser?.name || effectiveUser?.displayName || 'موظف الشعبة',
        isModified: isAlreadySubmitted || !res.isNewSubmission,
      };
      savedSeqRef.current = Math.max(savedSeqRef.current, seqAtSave);
      setSavedStatus(updatedStatus);
      setDelivery({ confirmed: res.confirmed, detail: res.detail, date: selectedDate });
      setSaveSuccess(true);
      isEditingRef.current = false;
      setIsEditing(false);
      try {
        soundEffects.playTheatricalChime();
      } catch (e) {}

      if (!res.confirmed) {
        globalShowAlert(`حُفظ الموقف على هذا الجهاز لكن لم يتأكد وصوله إلى وحدة البصمة بعد — سيعيد النظام الإرسال تلقائياً، وأبقِ الصفحة مفتوحة. (${res.detail || 'تحقق من الاتصال'})`, 'warning', 'بانتظار تأكيد قاعدة البيانات');
      } else if (isAlreadySubmitted || !res.isNewSubmission) {
        globalShowAlert(
          `تم إرسال وتحديث الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية لدى وحدة البصمة (حضور: ${stats.present} | إجازات: ${stats.leaves} | غياب: ${stats.absence}).`,
          'success',
          'تم إرسال وتحديث الموقف الصباحي وتم الاعتماد عليه رسمياً'
        );
        await logActivity(
          effectiveUser,
          'تعديل الموقف الصباحي للشعبة',
          `تم تعديل الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}). الحضور: ${stats.present}، الإجازات: ${stats.leaves}، الغياب: ${stats.absence}`,
          { departmentId, departmentName, morningDate: selectedDate, category: 'موقف صباحي ودوام' }
        ).catch(() => null);
      } else {
        globalShowAlert(
          `تم إرسال الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية لدى وحدة البصمة (الكادر: ${stats.total} | حضور: ${stats.present}).`,
          'success',
          'تم إرسال الموقف الصباحي وتم الاعتماد عليه رسمياً'
        );
        await logActivity(
          effectiveUser,
          'إرسال الموقف الصباحي للشعبة',
          `تم اعتماد وإرسال الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}). الكادر: ${stats.total}، الحضور: ${stats.present}، الإجازات: ${stats.leaves}، الغياب: ${stats.absence}`,
          { departmentId, departmentName, morningDate: selectedDate, category: 'موقف صباحي ودوام' }
        ).catch(() => null);
      }
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      console.error('Error saving morning status:', err);
      globalShowAlert(`حدث خطأ أثناء الحفظ: ${err?.message || 'تأكد من الاتصال بالإنترنت والصلاحيات'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  // تصدير إكسل رسمي
  const handleExportExcel = async () => {
    const fields: XlsxField[] = [
      { name: 'index', label: 'ت' },
      { name: 'name', label: 'اسم الموظف' },
      { name: 'jobTitle', label: 'العنوان الوظيفي' },
      { name: 'unit', label: 'الوحدة التابعة' },
      { name: 'cadre', label: 'نوع التعيين' },
      { name: 'status', label: 'حالة الدوام' },
      { name: 'notes', label: 'الملاحظات' },
    ];

    const rows = records.map((r, i) => ({
      index: i + 1,
      name: r.employeeName,
      jobTitle: r.jobTitle || '-',
      unit: r.unit || '-',
      cadre: r.employmentType === 'عقد' ? 'عقد وزاري' : 'ملاك دائم',
      status: r.status,
      notes: r.notes || '-',
    }));

    exportReportXlsx({
      title: `الموقف الصباحي الرسمي - ${departmentName}`,
      meta: `التاريخ: ${selectedDate} | الشعبة: ${departmentName} | إجمالي الكادر: ${stats.total} | الحضور: ${stats.present} (${stats.attendancePct}%) | الإجازات: ${stats.leaves} | المرضيات: ${stats.sick} | الزمنيات: ${stats.timeOff} | الاستراحة: ${stats.rest} | أمومة: ${stats.maternity} | إجازة 5 سنوات: ${stats.fiveYearLeave} | عجز طبي: ${stats.medicalDisability} | الإيفادات: ${stats.missions} | الغياب: ${stats.absence} | مُعد الموقف: ${effectiveUser?.name || 'مسؤول الشعبة'}`,
      fields,
      rows,
      fileName: `الموقف_الصباحي_${departmentName}_${selectedDate}.xlsx`
    });
    await logActivity(
      effectiveUser,
      'تصدير إكسل للموقف الصباحي',
      `تم تصدير كشف الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}) بصيغة Excel`,
      { departmentId, departmentName, morningDate: selectedDate, category: 'موقف صباحي ودوام' }
    ).catch(() => null);
  };

  // طباعة ورقة الموقف الرسمية بدقة متناهية وبدون أي سواد أو تظليل نهائياً
  const handlePrint = () => {
    logActivity(
      effectiveUser,
      'طباعة الموقف الصباحي',
      `تمت طباعة الموقف الصباحي الرسمي لشعبة (${departmentName}) لتاريخ (${selectedDate})`,
      { departmentId, departmentName, morningDate: selectedDate, category: 'موقف صباحي ودوام' }
    ).catch(() => null);
    const printableElement = document.getElementById('division-morning-status-printable');
    if (!printableElement) {
      window.print();
      return;
    }

    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <title>الموقف الصباحي الرسمي - ${departmentName} - ${selectedDate}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 8mm 10mm;
              background: #ffffff !important;
            }
            *, *::before, *::after {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0;
              padding: 0;
              background-color: #ffffff !important;
              background: #ffffff !important;
              color: #000000 !important;
              font-family: var(--font-ibm-plex-arabic), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Cairo", "Tahoma", sans-serif;
              direction: rtl;
              width: 100%;
              height: auto;
            }
            table {
              border-collapse: collapse;
              width: 100%;
              background-color: #ffffff !important;
              page-break-inside: auto;
            }
            tr {
              page-break-inside: avoid;
            }
            th, td {
              border: 1px solid #94a3b8 !important;
              padding: 5px 6px;
              background-color: #ffffff !important;
              color: #000000 !important;
            }
            th {
              background-color: #f1f5f9 !important;
              font-weight: 900;
              color: #12201a !important;
            }
            .stat-badge {
              border: 1px solid #cbd5e1;
              padding: 3px 4px;
              background: #ffffff !important;
            }
          </style>
        </head>
        <body style="background:#ffffff !important; margin:0; padding:4px;">
          <div style="background:#ffffff !important;">
            ${printableElement.innerHTML}
          </div>
        </body>
      </html>
    `;

    // 1. الخيار الأول: فتح نافذة مخصصة معزولة تماماً تمنع تسرب خلفية النمط الداكن نهائياً
    try {
      const printWindow = window.open('', '_blank', 'width=900,height=1100');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(printContent);
        printWindow.document.close();
        setTimeout(() => {
          printWindow.focus();
          // الإغلاق بعد انتهاء الطباعة فعلياً (كان يُغلق بعد 600ms على سفاري وفايرفوكس قبل اختيار الطابعة)
          printWindow.onafterprint = () => { try { printWindow.close(); } catch { /* */ } };
          printWindow.print();
        }, 350);
        return;
      }
    } catch (e) {
      console.warn('Window.open print popup notice:', e);
    }

    // 2. الخيار الثاني: إطار معزول كامل الشاشة بخلفية بيضاء نقية
    try {
      let iframe = document.getElementById('morning-status-isolated-frame') as HTMLIFrameElement;
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'morning-status-isolated-frame';
        iframe.style.position = 'fixed';
        iframe.style.top = '0';
        iframe.style.left = '0';
        iframe.style.width = '100vw';
        iframe.style.height = '100vh';
        iframe.style.zIndex = '999999';
        iframe.style.background = '#ffffff';
        iframe.style.border = 'none';
        iframe.style.display = 'none';
        document.body.appendChild(iframe);
      }
      iframe.style.display = 'block';
      const doc = iframe.contentWindow?.document || iframe.contentDocument;
      if (doc) {
        doc.open();
        doc.write(printContent);
        doc.close();
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            iframe.style.display = 'none';
          }, 1000);
        }, 350);
        return;
      }
    } catch (e) {
      console.warn('IFrame print notice:', e);
    }

    window.print();
  };

  const isDark = theme === 'dark';

  if (!canView) {
    return (
      <div className={`p-8 rounded-3xl border text-center space-y-4 ${isDark ? 'bg-rose-500/10 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-700'}`} dir="rtl">
        <AlertTriangle className="w-12 h-12 text-rose-400 mx-auto animate-bounce" />
        <h3 className="text-lg font-black">عذراً، ليست لديك صلاحية لعرض الموقف الصباحي لهذه الشعبة</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          يرجى مراجعة إدارة النظام لتفعيل صلاحية (عرض) أو (عرض وإضافة) للموقف الصباحي لحسابك.
        </p>
        {onBack && (
          <button onClick={onBack} className="px-5 py-2.5 bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-700 transition">
            العودة للرئيسية
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28" dir="rtl">
      
      {/* الواجهة التفاعلية للشاشة - مخفية تماماً أثناء الطباعة لضمان طباعة صفحة واحدة رسمية فقط */}
      <div className="space-y-6 no-print print:hidden">

        {/* حالة الوصول لوحدة البصمة + تنبيه ساعة الجهاز */}
        {delivery && delivery.date === selectedDate && (
          delivery.confirmed ? (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-sm font-black text-emerald-800 dark:text-emerald-300">
              ✓ تأكد وصول موقف يوم {selectedDate} إلى قاعدة البيانات ووحدة البصمة.
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-500/50 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-900 dark:text-amber-200">
              <div className="font-black">⚠ الموقف محفوظ على هذا الجهاز لكنه لم يصل إلى وحدة البصمة بعد.</div>
              <div className="mt-1">النظام يعيد الإرسال تلقائياً كل دقيقة. اضغط «حفظ» مرة أخرى للمحاولة الآن. {delivery.detail ? `السبب: ${delivery.detail}` : ''}</div>
            </div>
          )
        )}
        {selectedDate !== getTodayDateString() && (
          <div className="rounded-2xl border border-sky-500/40 bg-sky-50 dark:bg-sky-500/10 px-4 py-3 text-sm font-bold text-sky-900 dark:text-sky-200">
            أنت تعمل على موقف يوم {selectedDate} وليس اليوم ({getTodayDateString()}). وحدة البصمة تعرض موقف اليوم افتراضياً.
          </div>
        )}
        {Math.abs(skewMin) >= 5 && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-900 dark:text-rose-200">
            ساعة هذا الجهاز غير مضبوطة (الفرق عن وقت النظام {Math.abs(skewMin) >= 120 ? `${Math.round(Math.abs(skewMin) / 60)} ساعة` : `${Math.abs(skewMin)} دقيقة`}). النظام يعتمد وقت الخادم بتوقيت بغداد، ويُفضّل ضبط ساعة الجهاز.
          </div>
        )}

        {/* الترويسة الرئيسية وخيارات التاريخ */}
        <div className={`p-6 sm:p-7 rounded-[2rem] border transition-all ${
          isDark 
            ? 'bg-gradient-to-br from-[#0d2318] via-[#0a1912] to-[#07110c] border-cyan-500/20 shadow-2xl shadow-cyan-950/20' 
            : 'bg-white border-slate-200 shadow-md shadow-slate-200/50'
        }`}>
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              {onBack && (
                <button
                  onClick={onBack}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                    isDark 
                      ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white' 
                      : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200 hover:text-slate-950'
                  }`}
                  title="العودة"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}

              <div className="relative">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-cyan-500/20 via-slate-800/40 to-amber-500/20 border border-cyan-500/30 flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/10">
                  <Clock className="w-8 h-8 text-cyan-400" />
                </div>
                <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-slate-900 animate-pulse" />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-0.5 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-500 dark:text-cyan-300 border border-cyan-500/30">
                    منظومة الموقف الصباحي اليومي
                  </span>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    isDark ? 'bg-slate-800/80 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                    {departmentName}
                  </span>
                  {canEdit ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>صلاحية: تثبيت وتعديل معتمد</span>
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30 flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      <span>صلاحية: مطالعة وتدقيق فقط</span>
                    </span>
                  )}
                </div>
                <h2 className={`text-xl sm:text-2xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  موقف حضور وغياب منتسبي {departmentName}
                </h2>
              </div>
            </div>

            {/* محدد التاريخ ومؤشر حالة الاعتماد */}
            <div className="flex items-center gap-3 w-full lg:w-auto justify-start lg:justify-end flex-wrap">
              <div className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border transition-colors ${
                isDark ? 'bg-slate-800/80 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}>
                <Calendar className="w-4 h-4 text-cyan-400 shrink-0" />
                <label className="text-xs font-bold text-slate-400">تاريخ الموقف:</label>
                <input 
                  type="date"
                  value={selectedDate}
                  onChange={(e) => { dateTouchedRef.current = true; setSelectedDate(e.target.value); }}
                  className="text-xs font-black bg-transparent outline-none cursor-pointer"
                />
              </div>

              {savedStatus ? (
                <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-xs font-black flex items-center gap-2 shadow-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                  <span>
                    معتمد ومُرسل ({officialDivisionHeadTitle}: {officialDivisionHead}
                    {savedStatus.lastModifiedBy ? ` • آخر تعديل: ${savedStatus.lastModifiedBy}` : (savedStatus.dataEntryBy ? ` | إدخال: ${savedStatus.dataEntryBy}` : '')})
                  </span>
                </div>
              ) : (
                <div className="px-4 py-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs font-black flex items-center gap-2 animate-pulse">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>بانتظار الإدخال والاعتماد الصباحي الأول</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* شريط الإحصائيات الفورية الكبرى المستقبلي */}
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12 landscape:grid-cols-6 xl:landscape:grid-cols-12 gap-2.5 sm:gap-3">
          {/* 1. إجمالي الكادر */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700' 
              : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-slate-400 block">إجمالي الكادر</span>
            <span className={`text-2xl font-black mt-1 block font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{stats.total}</span>
            <span className="text-[10px] text-slate-500 font-bold">منتسب فعلي</span>
          </div>

          {/* 2. الحضور الفعلي */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-emerald-950/20 border-emerald-500/30 hover:border-emerald-500/50' 
              : 'bg-emerald-50/80 border-emerald-200 hover:border-emerald-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block">الحضور الفعلي</span>
            <span className="text-2xl font-black mt-1 block font-mono text-emerald-600 dark:text-emerald-300">{stats.present}</span>
            <span className="text-[10px] text-emerald-600/90 dark:text-emerald-400/80 font-bold">{stats.attendancePct}% نسبة الحضور</span>
          </div>

          {/* 3. الإجازات الاعتيادية */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-blue-950/20 border-blue-500/30 hover:border-blue-500/50' 
              : 'bg-blue-50/80 border-blue-200 hover:border-blue-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 block">إجازة اعتيادية</span>
            <span className="text-2xl font-black mt-1 block font-mono text-blue-600 dark:text-blue-300">{stats.leaves}</span>
            <span className="text-[10px] text-blue-600/90 dark:text-blue-400/80 font-bold">إجازة رسمية</span>
          </div>

          {/* 4. الزمنيات والاستئذان */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-amber-950/20 border-amber-500/30 hover:border-amber-500/50' 
              : 'bg-amber-50/80 border-amber-200 hover:border-amber-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 block">الاستئذان والزمنيات</span>
            <span className="text-2xl font-black mt-1 block font-mono text-amber-600 dark:text-amber-300">{stats.timeOff}</span>
            <span className="text-[10px] text-amber-600/90 dark:text-amber-400/80 font-bold">زمنية معتمدة</span>
          </div>

          {/* 5. الاستراحة */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-teal-950/20 border-teal-500/30 hover:border-teal-500/50' 
              : 'bg-teal-50/80 border-teal-200 hover:border-teal-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-teal-600 dark:text-teal-400 block">الاستراحة</span>
            <span className="text-2xl font-black mt-1 block font-mono text-teal-600 dark:text-teal-300">{stats.rest}</span>
            <span className="text-[10px] text-teal-600/90 dark:text-teal-400/80 font-bold">استراحة / بدل</span>
          </div>

          {/* 6. إجازة الأمومة */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-pink-950/20 border-pink-500/30 hover:border-pink-500/50' 
              : 'bg-pink-50/80 border-pink-200 hover:border-pink-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-pink-600 dark:text-pink-400 block">أمومة</span>
            <span className="text-2xl font-black mt-1 block font-mono text-pink-600 dark:text-pink-300">{stats.maternity}</span>
            <span className="text-[10px] text-pink-600/90 dark:text-pink-400/80 font-bold">إجازة أمومة</span>
          </div>

          {/* 7. إجازة 5 سنوات */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-violet-950/20 border-violet-500/30 hover:border-violet-500/50' 
              : 'bg-violet-50/80 border-violet-200 hover:border-violet-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-violet-600 dark:text-violet-400 block">إجازة 5 سنوات</span>
            <span className="text-2xl font-black mt-1 block font-mono text-violet-600 dark:text-violet-300">{stats.fiveYearLeave}</span>
            <span className="text-[10px] text-violet-600/90 dark:text-violet-400/80 font-bold">إجازة طويلة</span>
          </div>

          {/* 8. عجز طبي */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-orange-950/20 border-orange-500/30 hover:border-orange-500/50' 
              : 'bg-orange-50/80 border-orange-200 hover:border-orange-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400 block">عجز طبي</span>
            <span className="text-2xl font-black mt-1 block font-mono text-orange-600 dark:text-orange-300">{stats.medicalDisability}</span>
            <span className="text-[10px] text-orange-600/90 dark:text-orange-400/80 font-bold">لجنة طبية</span>
          </div>

          {/* 9. الإجازات المرضية */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-purple-950/20 border-purple-500/30 hover:border-purple-500/50' 
              : 'bg-purple-50/80 border-purple-200 hover:border-purple-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 block">إجازة مرضية</span>
            <span className="text-2xl font-black mt-1 block font-mono text-purple-600 dark:text-purple-300">{stats.sick}</span>
            <span className="text-[10px] text-purple-600/90 dark:text-purple-400/80 font-bold">تقرير طبي</span>
          </div>

          {/* 10. الإيفادات */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-cyan-950/20 border-cyan-500/30 hover:border-cyan-500/50' 
              : 'bg-cyan-50/80 border-cyan-200 hover:border-cyan-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 block">الإيفادات الرسمية</span>
            <span className="text-2xl font-black mt-1 block font-mono text-cyan-600 dark:text-cyan-300">{stats.missions}</span>
            <span className="text-[10px] text-cyan-600/90 dark:text-cyan-400/80 font-bold">مهمة خارجية</span>
          </div>

          {/* 11. الغيابات */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-rose-950/20 border-rose-500/30 hover:border-rose-500/50' 
              : 'bg-rose-50/80 border-rose-200 hover:border-rose-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 block">الغيابات</span>
            <span className="text-2xl font-black mt-1 block font-mono text-rose-600 dark:text-rose-300">{stats.absence}</span>
            <span className="text-[10px] text-rose-600/90 dark:text-rose-400/80 font-bold">انقطاع بدون إشعار</span>
          </div>

          {/* 12. معدل الانضباط */}
          <div className={`p-3.5 rounded-2xl border text-center transition-all ${
            isDark 
              ? 'bg-indigo-950/20 border-indigo-500/30 hover:border-indigo-500/50' 
              : 'bg-indigo-50/80 border-indigo-200 hover:border-indigo-300 shadow-sm'
          }`}>
            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 block">معدل الانضباط</span>
            <span className="text-2xl font-black mt-1 block font-mono text-indigo-600 dark:text-indigo-300">{stats.attendancePct}%</span>
            <span className="text-[10px] text-indigo-600/90 dark:text-indigo-400/80 font-bold">المؤشر العام</span>
          </div>
        </div>

        {/* شريط الإجراءات والتحكم السريع */}
        <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col md:flex-row items-center justify-between gap-4 transition-all ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}>
          <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
            <button
              onClick={handleMarkAllPresent}
              disabled={!canEdit || saving}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-emerald-950/20 transition-all disabled:opacity-40 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تحديد الكل حضور بنقرة واحدة</span>
            </button>

            <button
              onClick={handleExportExcel}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDark 
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-emerald-400' 
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-emerald-700'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>تصدير إكسل</span>
            </button>

            <button
              onClick={handlePrint}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDark 
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200' 
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
              }`}
            >
              <Printer className="w-4 h-4 text-cyan-500" />
              <span>طباعة A4 رسمية</span>
            </button>
          </div>

          {canEdit ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
              <button
                onClick={handleSaveAndSubmit}
                disabled={saving}
                className={`px-6 py-2.5 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xl transition-all disabled:opacity-50 cursor-pointer ${
                  savedStatus
                    ? 'bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-amber-500/20'
                    : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-600/25'
                }`}
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : saveSuccess ? (
                  <Check className="w-4 h-4" />
                ) : savedStatus ? (
                  <Save className="w-4 h-4" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>
                  {saving
                    ? (savedStatus ? 'جاري حفظ التعديل وإرساله...' : 'جاري الاعتماد والإرسال...')
                    : saveSuccess
                    ? (savedStatus ? 'تم حفظ التعديل وإرساله بنجاح' : 'تم الإرسال والاعتماد بنجاح')
                    : (savedStatus ? 'حفظ التعديل وإرسال الموقف لوحدة البصمة' : 'حفظ واعتماد الموقف وإرساله لوحدة البصمة')}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-500 dark:text-blue-300 text-xs font-bold shadow-sm">
              <Eye className="w-4 h-4 text-blue-500 shrink-0" />
              <span>صلاحية مطالعة فقط • (إرسال وتعديل الموقف محصور حصراً بكادر ومنتسبي الشعبة)</span>
            </div>
          )}
        </div>

        {/* تنبيه حالة الاعتماد وإمكانية التحديث المباشر */}
        {savedStatus && (
          <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 transition-all ${
            isDark ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200' : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}>
            <div className="flex items-center gap-3.5 w-full sm:w-auto">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0 shadow-inner">
                <Check className="w-5 h-5" />
              </div>
              <div className="text-xs">
                <span className="font-black block text-sm sm:text-base leading-snug">
                  {canEdit 
                    ? 'تم اعتماد وإرسال الموقف الصباحي بنجاح إلى وحدة البصمة. يمكنك تعديل أي حالة حضور أو ملاحظات والضغط على «حفظ التعديل وإرسال الموقف» في أي وقت.'
                    : 'تم اعتماد وإرسال الموقف الصباحي بنجاح إلى وحدة البصمة (صلاحية مطالعة فقط).'
                  }
                </span>
                <span className="text-[11px] opacity-80 mt-1 block">
                  {`${officialDivisionHeadTitle}: ${officialDivisionHead}`}
                  {savedStatus.dataEntryBy ? ` | مدخل البيانات: ${savedStatus.dataEntryBy}` : ''}
                  {savedStatus.lastModifiedBy ? ` • آخر تعديل بواسطة: ${savedStatus.lastModifiedBy}` : ''}
                </span>
              </div>
            </div>

            {canEdit && (
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleSaveAndSubmit}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>تحديث وإرسال التعديل الآن</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* حقول تحديد اسم مدخل البيانات ومسؤول الشعبة الرسمي الثابت */}
        {canEdit && (
          <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200 shadow-sm'
          }`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={`block text-xs font-black mb-1.5 flex items-center justify-between gap-1.5 ${
                  isDark ? 'text-slate-300' : 'text-slate-700'
                }`}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-amber-500">✍️</span>
                    <span>اسم مدخل البيانات:</span>
                    <span className="text-[10px] text-slate-400 font-normal">(الموظف القائم بإدخال الموقف)</span>
                  </div>
                  {effectiveUser?.name && (
                    <button
                      type="button"
                      onClick={() => setDataEntryName(effectiveUser.name)}
                      className="text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline font-bold cursor-pointer"
                      title="تعيين اسمي الحالي كمدخل للبيانات"
                    >
                      تعيين اسمي ({effectiveUser.name})
                    </button>
                  )}
                </label>
                <input
                  type="text"
                  value={dataEntryName}
                  disabled={isActionLocked}
                  onChange={e => setDataEntryName(e.target.value)}
                  list="division-staff-names"
                  placeholder="أدخل اسم الموظف مدخل البيانات..."
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold outline-none border transition-colors ${
                    isDark 
                      ? 'bg-slate-800 border-slate-700 text-white focus:border-cyan-500' 
                      : 'bg-white border-slate-300 text-slate-900 focus:border-cyan-600'
                  } ${isActionLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                />
              </div>

              <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200 shadow-sm'
              }`}>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-slate-400">{officialDivisionHeadTitle} (المعتمد رسمياً في جدول الملاك):</span>
                    <span className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{officialDivisionHead}</span>
                  </div>
                </div>
                <span className="text-[10px] px-2.5 py-1 rounded-full font-black bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30">
                  متزامن مع الملاك
                </span>
              </div>

              <datalist id="division-staff-names">
                {effectiveUser?.name && (
                  <option value={effectiveUser.name} label="اسمي الحالي" />
                )}
                {records.map((r, i) => (
                  <option key={i} value={r.employeeName} />
                ))}
              </datalist>
            </div>
          </div>
        )}

        {/* شريط الفلاتر والبحث في الكادر */}
        <div className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 transition-all ${
          isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200 shadow-sm'
        }`}>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            {/* البحث بالاسم */}
            <div className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border flex-1 w-full transition-colors ${
              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
            }`}>
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input 
                type="text"
                placeholder="ابحث عن اسم الموظف أو العنوان الوظيفي..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs font-bold outline-none"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* فلتر نوع التعيين (ملاك / عقود) */}
            <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto">
              <button
                onClick={() => setCadreFilter('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  cadreFilter === 'all'
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black shadow-sm'
                    : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                الكل ({records.length})
              </button>
              <button
                onClick={() => setCadreFilter('ملاك')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  cadreFilter === 'ملاك'
                    ? 'bg-emerald-600 text-white font-black shadow-sm'
                    : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                الملاك ({records.filter(r => r.employmentType !== 'عقد').length})
              </button>
              <button
                onClick={() => setCadreFilter('عقد')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  cadreFilter === 'عقد'
                    ? 'bg-purple-600 text-white font-black shadow-sm'
                    : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                العقود ({records.filter(r => r.employmentType === 'عقد').length})
              </button>
            </div>

            {/* فلتر الوحدة التابعة للشعبة إن وجدت */}
            {availableUnits.length > 1 && (
              <select
                value={selectedUnit}
                onChange={(e) => setSelectedUnit(e.target.value)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border outline-none cursor-pointer ${
                  isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-800'
                }`}
              >
                <option value="all">كافة الوحدات التابعة للشعبة</option>
                {availableUnits.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            )}
          </div>

          {/* فلاتر الحالة السريعة */}
          <div className="flex items-center gap-1.5 flex-wrap pt-1 text-xs">
            <span className="text-slate-400 text-[11px] font-bold">تصفية سريعة:</span>
            {[
              { key: 'all', label: 'الكل' },
              { key: 'حضور', label: `حضور (${stats.present})` },
              { key: 'إجازة', label: `إجازات (${stats.leaves})` },
              { key: 'زمنية', label: `زمنيات (${stats.timeOff})` },
              { key: 'استراحة', label: `استراحة (${stats.rest})` },
              { key: 'أمومة', label: `أمومة (${stats.maternity})` },
              { key: 'إجازة 5 سنوات', label: `إجازة 5 سنوات (${stats.fiveYearLeave})` },
              { key: 'عجز طبي', label: `عجز طبي (${stats.medicalDisability})` },
              { key: 'مرضية', label: `مرضيات (${stats.sick})` },
              { key: 'إيفاد', label: `إيفادات (${stats.missions})` },
              { key: 'غياب', label: `غياب (${stats.absence})` },
            ].map(f => (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  statusFilter === f.key
                    ? isDark ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-cyan-600 text-white shadow-sm'
                    : isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* شريط الإجراءات السريعة وحالة الدوام مع زر الإرسال المباشر */}
        <div className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-md transition-all ${
          isDark 
            ? 'bg-gradient-to-r from-slate-900/90 via-slate-800/90 to-slate-900/90 border-slate-700/80' 
            : 'bg-gradient-to-r from-cyan-50/80 via-white to-slate-50 border-cyan-200/80'
        }`}>
          {/* الجانب الأيمن: حالة الدوام وتحديد الكل حضور */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-xs font-black">
              <Users className="w-3.5 h-3.5" />
              <span>حالة الدوام ({stats.total} منتسب):</span>
            </div>

            {canEdit && !isActionLocked && (
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shadow-xs transition-all cursor-pointer active:scale-95"
                title="تحديد جميع موظفي الشعبة كـ 'حضور' بضغطة واحدة"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>تحديد الكل حضور (تسجيل سريع)</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-bold">
              <span className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                حضور: <strong>{stats.present}</strong>
              </span>
              {stats.leaves > 0 && (
                <span className="px-2 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  إجازة: <strong>{stats.leaves}</strong>
                </span>
              )}
              {stats.sick > 0 && (
                <span className="px-2 py-1 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                  مرضية: <strong>{stats.sick}</strong>
                </span>
              )}
              {stats.timeOff > 0 && (
                <span className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  زمنية: <strong>{stats.timeOff}</strong>
                </span>
              )}
              {stats.rest > 0 && (
                <span className="px-2 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                  استراحة: <strong>{stats.rest}</strong>
                </span>
              )}
              {stats.maternity > 0 && (
                <span className="px-2 py-1 rounded-lg bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20">
                  أمومة: <strong>{stats.maternity}</strong>
                </span>
              )}
              {stats.fiveYearLeave > 0 && (
                <span className="px-2 py-1 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20">
                  إجازة 5 سنوات: <strong>{stats.fiveYearLeave}</strong>
                </span>
              )}
              {stats.medicalDisability > 0 && (
                <span className="px-2 py-1 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                  عجز طبي: <strong>{stats.medicalDisability}</strong>
                </span>
              )}
              {stats.absence > 0 && (
                <span className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  غياب: <strong>{stats.absence}</strong>
                </span>
              )}
            </div>
          </div>

          {/* الجانب الأيسر: زر الإرسال المباشر ملاصق لعمود حالة الدوام */}
          {canEdit && (
            <div className="flex items-center gap-2 shrink-0">
              {isActionLocked ? (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="px-4 py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تعديل الموقف</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveAndSubmit}
                  disabled={saving}
                  className={`px-5 py-2 rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-50 cursor-pointer active:scale-95 ${
                    savedStatus
                      ? 'bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-amber-500/20'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-600/30'
                  }`}
                  title="إرسال الموقف الصباحي للشعبة مباشرة لوحدة البصمة"
                >
                  {saving ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : saveSuccess ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : savedStatus ? (
                    <Save className="w-3.5 h-3.5" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {saving
                      ? (savedStatus ? 'جاري حفظ التعديل...' : 'جاري الاعتماد والإرسال...')
                      : saveSuccess
                      ? 'تم الحفظ والإرسال بنجاح'
                      : (savedStatus ? 'حفظ التعديل وإرسال الموقف' : 'حفظ واعتماد وإرسال الموقف')}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* جدول كادر الشعبة وتثبيت الحالات - فائق الأناقة والسرعة */}
        <div className={`rounded-3xl border shadow-xl overflow-hidden transition-all ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          {/* عرض البطاقات المتراصة للموبايل العمودي (Stacked Cards on Mobile Portrait) لتجنب التمرير الأفقي */}
          <div className="block md:hidden landscape:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filteredRecords.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400 font-bold text-xs">
                لا يوجد موظفون مطابقون لشروط البحث والفلترة.
              </div>
            ) : (
              filteredRecords.map((r, idx) => {
                const isContract = r.employmentType === 'عقد';
                const isManager = r.position?.includes('مسؤول شعبة') || r.position?.includes('مدير');
                const isDeputy = r.position?.includes('وكيل');
                const isUnitHead = r.position?.includes('مسؤول وحدة');
                const displayUnit = getStaffDisplayUnit(r.unit, departmentName, r.position);

                return (
                  <div
                    key={`mobile-card-${r.employeeId || r.employeeName}`}
                    className={`p-3.5 space-y-2.5 transition-colors ${
                      isDark
                        ? (r.status === 'غياب' ? 'bg-rose-950/20' : r.status !== 'حضور' ? 'bg-amber-950/15' : '')
                        : (r.status === 'غياب' ? 'bg-rose-50/70' : r.status !== 'حضور' ? 'bg-amber-50/50' : '')
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-cyan-400 font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`font-black text-sm block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {r.employeeName}
                            </span>
                            {r.position && (
                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black ${
                                isManager
                                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                                  : isDeputy
                                    ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30'
                                    : isUnitHead
                                      ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30'
                                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/20'
                              }`}>
                                {r.position}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-semibold flex-wrap mt-0.5">
                            <span>{r.jobTitle || '-'}</span>
                            {r.education && (
                              <span className="inline-flex items-center gap-0.5 text-cyan-500 dark:text-cyan-400">
                                <GraduationCap className="w-3 h-3 shrink-0" />
                                <span>{r.education}</span>
                              </span>
                            )}
                            <span className="text-slate-500">•</span>
                            <span className="text-slate-300 dark:text-slate-300 font-bold">{displayUnit}</span>
                          </div>
                          {(r.status === 'إجازة' || r.status === 'مرضية') && (() => {
                            const normName = normalizeArabicText(r.employeeName || '');
                            const isLeaveApproved = Boolean(r.directorApproved) || approvedLeaves.some(l => {
                              const lName = normalizeArabicText(l.employeeName || '');
                              return (l.employeeId && r.employeeId && String(l.employeeId).trim() === String(r.employeeId).trim()) || (lName && lName === normName);
                            });
                            return (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-black mt-0.5 ${
                                isLeaveApproved ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                              }`}>
                                {isLeaveApproved ? (
                                  <>
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                                    <span>مصادق عليها من مدير القسم ✓</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-2.5 h-2.5 text-amber-500" />
                                    <span>محالة لمدير القسم</span>
                                  </>
                                )}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                        isContract
                          ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                      }`}>
                        {isContract ? 'عقد وزاري' : 'ملاك دائم'}
                      </span>
                    </div>

                    {/* أزرار الحالة السريعة للموبايل العمودي */}
                    <div className={`grid grid-cols-5 xs:grid-cols-5 gap-1 p-1 rounded-2xl border ${
                      isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-100 border-slate-200'
                    }`}>
                      {[
                        { key: 'حضور', label: 'حضور', activeColor: 'bg-emerald-600 text-white font-black shadow-sm' },
                        { key: 'إجازة', label: 'إجازة', activeColor: 'bg-blue-600 text-white font-black shadow-sm' },
                        { key: 'زمنية', label: 'زمنية', activeColor: 'bg-amber-600 text-white font-black shadow-sm' },
                        { key: 'استراحة', label: 'استراحة', activeColor: 'bg-teal-600 text-white font-black shadow-sm' },
                        { key: 'أمومة', label: 'أمومة', activeColor: 'bg-pink-600 text-white font-black shadow-sm' },
                        { key: 'إجازة 5 سنوات', label: 'إجازة 5 س', activeColor: 'bg-violet-600 text-white font-black shadow-sm' },
                        { key: 'عجز طبي', label: 'عجز طبي', activeColor: 'bg-orange-600 text-white font-black shadow-sm' },
                        { key: 'مرضية', label: 'مرضية', activeColor: 'bg-purple-600 text-white font-black shadow-sm' },
                        { key: 'إيفاد', label: 'إيفاد', activeColor: 'bg-cyan-600 text-white font-black shadow-sm' },
                        { key: 'منسب خارج القسم', label: 'منسب خارج القسم', activeColor: 'bg-sky-600 text-white font-black shadow-sm' },
                        { key: 'غياب', label: 'غياب', activeColor: 'bg-rose-600 text-white font-black shadow-sm' },
                      ].map(s => {
                        const isSelected = r.status === s.key;
                        return (
                          <button
                            key={s.key}
                            type="button"
                            disabled={!canEdit || isActionLocked}
                            onClick={() => handleStatusChange(idx, s.key as MorningAttendanceStatus)}
                            className={`py-1.5 px-1 rounded-xl text-[10px] font-bold transition-all text-center cursor-pointer ${
                              isSelected
                                ? s.activeColor
                                : isDark
                                  ? 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                            } ${isActionLocked ? 'cursor-not-allowed opacity-80' : ''}`}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      placeholder={
                        r.status === 'إجازة' ? 'رقم الإجازة أو مدتها...' :
                        r.status === 'مرضية' ? 'التقرير الطبي / الإحالة...' :
                        r.status === 'زمنية' ? 'توقيت وسبب الاستئذان...' :
                        r.status === 'استراحة' ? 'بدل استراحة / مناوبة...' :
                        r.status === 'أمومة' ? 'رقم وتاريخ أمر إجازة الأمومة...' :
                        r.status === 'إجازة 5 سنوات' ? 'تفاصيل إجازة الخمس سنوات...' :
                        r.status === 'عجز طبي' ? 'قرار اللجنة الطبية / العجز الطبي...' :
                        r.status === 'منسب خارج القسم' ? 'الجهة المنسب إليها (المكان الذي ذهب إليه)...' :
                        r.status === 'إيفاد' ? 'وجهة الإيفاد ورقم الأمر...' :
                        r.status === 'غياب' ? 'سبب الغياب / بدون إشعار...' :
                        'ملاحظات اختيارية...'
                      }
                      value={r.notes || ''}
                      disabled={!canEdit || isActionLocked}
                      onChange={(e) => handleNotesChange(idx, e.target.value)}
                      className={`w-full px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border transition-all ${
                        isDark
                          ? 'bg-slate-800/70 border-slate-700/80 text-white focus:border-cyan-500'
                          : 'bg-white border-slate-300 text-slate-900 focus:border-cyan-600'
                      } ${isActionLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* عرض الجدول الكامل للتابلت والحاسوب والدوران الأفقي */}
          <div
            className="hidden md:block landscape:block overflow-x-auto custom-scrollbar"
            tabIndex={0}
            role="region"
            aria-label="جدول الموقف الصباحي لكادر الشعبة"
          >
            <table className="w-full text-right text-xs">
              <thead className={`sticky top-0 z-10 border-b text-[11px] font-black uppercase ${
                isDark ? 'bg-slate-800/95 text-slate-300 border-slate-700' : 'bg-slate-100/95 text-slate-700 border-slate-200'
              }`}>
                <tr>
                  <th className="py-3.5 px-4 w-12 text-center">ت</th>
                  <th className="py-3.5 px-4 min-w-[220px]">الموظف والمنصب الرسمي</th>
                  <th className="py-3.5 px-4 min-w-[160px]">العنوان الوظيفي والتحصيل</th>
                  <th className="py-3.5 px-4 min-w-[160px]">مكان العمل / الوحدة</th>
                  <th className="py-3.5 px-4 text-center min-w-[100px]">الصفة</th>
                  <th className="py-3.5 px-4 text-center min-w-[440px]">
                    <div className="flex items-center justify-center gap-2">
                      <span>حالة الدوام لليوم (تثبيت فوري)</span>
                      {canEdit && !isActionLocked && (
                        <button
                          type="button"
                          onClick={handleMarkAllPresent}
                          className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/30 transition-all cursor-pointer"
                          title="تحديد الكل حضور سريع"
                        >
                          تحديد الكل حضور
                        </button>
                      )}
                    </div>
                  </th>
                  <th className="py-3.5 px-4 min-w-[200px]">الملاحظات والتفاصيل</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-bold">
                      لا يوجد موظفون مطابقون لشروط البحث والفلترة.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r, idx) => {
                    const isContract = r.employmentType === 'عقد';
                    const isManager = r.position?.includes('مسؤول شعبة') || r.position?.includes('مدير');
                    const isDeputy = r.position?.includes('وكيل');
                    const isUnitHead = r.position?.includes('مسؤول وحدة');
                    const displayUnit = getStaffDisplayUnit(r.unit, departmentName, r.position);

                    return (
                      <tr 
                        key={r.employeeId || r.employeeName}
                        className={`transition-colors ${
                          isDark 
                            ? (r.status === 'غياب' ? 'bg-rose-950/20' : r.status !== 'حضور' ? 'bg-amber-950/15' : 'hover:bg-slate-800/40')
                            : (r.status === 'غياب' ? 'bg-rose-50/70' : r.status !== 'حضور' ? 'bg-amber-50/50' : 'hover:bg-slate-50')
                        }`}
                      >
                        <td className="py-3 px-4 text-center text-slate-400 font-mono font-bold">
                          {idx + 1}
                        </td>

                        {/* الموظف والمنصب الرسمي */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                              isManager
                                ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40 ring-2 ring-amber-500/20'
                                : isDeputy
                                  ? 'bg-cyan-500/20 text-cyan-500 border border-cyan-500/40 ring-1 ring-cyan-500/30'
                                  : isDark ? 'bg-slate-800 text-cyan-400 border border-slate-700' : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}>
                              {r.employeeName.slice(0, 1)}
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`font-black text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                  {r.employeeName}
                                </span>
                                {r.position && (
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black ${
                                    isManager
                                      ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                                      : isDeputy
                                        ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 border border-cyan-500/30'
                                        : isUnitHead
                                          ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30'
                                          : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/20'
                                  }`}>
                                    {r.position}
                                  </span>
                                )}
                              </div>
                              {(r.status === 'إجازة' || r.status === 'مرضية') && (() => {
                                const normName = normalizeArabicText(r.employeeName || '');
                                const isLeaveApproved = Boolean(r.directorApproved) || approvedLeaves.some(l => {
                                  const lName = normalizeArabicText(l.employeeName || '');
                                  return (l.employeeId && r.employeeId && String(l.employeeId).trim() === String(r.employeeId).trim()) || (lName && lName === normName);
                                });
                                return (
                                  <span className={`inline-flex items-center gap-1 text-[10px] font-black mt-0.5 ${
                                    isLeaveApproved ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                                  }`}>
                                    {isLeaveApproved ? (
                                      <>
                                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                                        <span>مصادق عليها من مدير القسم ✓</span>
                                      </>
                                    ) : (
                                      <>
                                        <Clock className="w-2.5 h-2.5 text-amber-500" />
                                        <span>محالة لمدير القسم</span>
                                      </>
                                    )}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </td>

                        {/* العنوان الوظيفي والتحصيل الدراسي */}
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span className={`font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              {r.jobTitle || '-'}
                            </span>
                            {r.education && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                <GraduationCap className="w-3 h-3 text-cyan-500 shrink-0" />
                                <span>{r.education}</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* مكان العمل / الوحدة */}
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1 items-start">
                            <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                              isDark ? 'bg-slate-800/80 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}>
                              {displayUnit}
                            </span>
                            {r.fingerprintNumber && (
                              <span className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500">
                                بصمة: #{r.fingerprintNumber}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* الصفة */}
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            isContract 
                              ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {isContract ? 'عقد وزاري' : 'ملاك دائم'}
                          </span>
                        </td>

                        {/* أزرار تحديد الحالة التفاعلية المتطورة */}
                        <td className="py-3 px-4 text-center">
                          <div className={`inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-2xl border ${
                            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-100 border-slate-200'
                          }`}>
                            {[
                              { key: 'حضور', label: 'حضور', activeColor: 'bg-emerald-600 text-white font-black shadow-md shadow-emerald-600/30' },
                              { key: 'إجازة', label: 'إجازة', activeColor: 'bg-blue-600 text-white font-black shadow-md shadow-blue-600/30' },
                              { key: 'زمنية', label: 'زمنية', activeColor: 'bg-amber-600 text-white font-black shadow-md shadow-amber-600/30' },
                              { key: 'استراحة', label: 'استراحة', activeColor: 'bg-teal-600 text-white font-black shadow-md shadow-teal-600/30' },
                              { key: 'أمومة', label: 'أمومة', activeColor: 'bg-pink-600 text-white font-black shadow-md shadow-pink-600/30' },
                              { key: 'إجازة 5 سنوات', label: 'إجازة 5 سنوات', activeColor: 'bg-violet-600 text-white font-black shadow-md shadow-violet-600/30' },
                              { key: 'عجز طبي', label: 'عجز طبي', activeColor: 'bg-orange-600 text-white font-black shadow-md shadow-orange-600/30' },
                              { key: 'مرضية', label: 'مرضية', activeColor: 'bg-purple-600 text-white font-black shadow-md shadow-purple-600/30' },
                              { key: 'إيفاد', label: 'إيفاد', activeColor: 'bg-cyan-600 text-white font-black shadow-md shadow-cyan-600/30' },
                              { key: 'واجب عمل', label: 'واجب عمل', activeColor: 'bg-sky-600 text-white font-black shadow-md shadow-sky-600/30' },
                              { key: 'منسب خارج القسم', label: 'منسب خارج القسم', activeColor: 'bg-indigo-700 text-white font-black shadow-md shadow-indigo-700/30' },
                              { key: 'غياب', label: 'غياب', activeColor: 'bg-rose-600 text-white font-black shadow-md shadow-rose-600/30' },
                            ].map(s => {
                              const isSelected = r.status === s.key;
                              return (
                                <button
                                  key={s.key}
                                  type="button"
                                  disabled={!canEdit || isActionLocked}
                                  onClick={() => handleStatusChange(idx, s.key as MorningAttendanceStatus)}
                                  className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                                    isSelected 
                                      ? s.activeColor 
                                      : isDark 
                                        ? 'text-slate-400 hover:text-white hover:bg-slate-800/80' 
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                                  } ${isActionLocked ? 'cursor-not-allowed opacity-80' : ''}`}
                                >
                                  {s.label}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        {/* حقل الملاحظات */}
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            placeholder={
                              r.status === 'إجازة' ? 'رقم الإجازة أو مدتها...' :
                              r.status === 'مرضية' ? 'التقرير الطبي / الإحالة...' :
                              r.status === 'زمنية' ? 'توقيت وسبب الاستئذان...' :
                              r.status === 'استراحة' ? 'بدل استراحة / مناوبة...' :
                              r.status === 'أمومة' ? 'رقم وتاريخ أمر إجازة الأمومة...' :
                              r.status === 'إجازة 5 سنوات' ? 'تفاصيل إجازة الخمس سنوات...' :
                              r.status === 'عجز طبي' ? 'قرار اللجنة الطبية / العجز الطبي...' :
                        r.status === 'منسب خارج القسم' ? 'الجهة المنسب إليها (المكان الذي ذهب إليه)...' :
                              r.status === 'إيفاد' ? 'وجهة الإيفاد ورقم الأمر...' :
                              r.status === 'غياب' ? 'سبب الغياب / بدون إشعار...' :
                              'ملاحظات اختيارية...'
                            }
                            value={r.notes || ''}
                            disabled={!canEdit || isActionLocked}
                            onChange={(e) => handleNotesChange(idx, e.target.value)}
                            className={`w-full px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border transition-all ${
                              isDark 
                                ? 'bg-slate-800/70 border-slate-700/80 text-white focus:border-cyan-500' 
                                : 'bg-white border-slate-300 text-slate-900 focus:border-cyan-600'
                            } ${isActionLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* الملاحظات العامة للشعبة */}
        <div className={`p-5 sm:p-6 rounded-[2rem] border transition-all ${
          isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}>
          <label className={`block text-xs font-black mb-2 flex items-center gap-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>ملاحظات عامة حول موقف الشعبة (تُرسل مباشرة لوحدة البصمة والإدارة العليا):</span>
          </label>
          <textarea
            rows={2}
            placeholder="أدخل أي ملاحظات إدارية، أو تعليق حول المهام الخارجية أو صيانة أو ظروف خاصة بالشعبة لليوم..."
            value={generalNotes}
            disabled={!canEdit || isActionLocked}
            onChange={(e) => setGeneralNotes(e.target.value)}
            className={`w-full p-3.5 rounded-2xl text-xs font-bold outline-none resize-none transition-all ${
              isDark 
                ? 'bg-slate-800/80 border border-slate-700 text-white focus:border-cyan-500' 
                : 'bg-slate-50 border border-slate-300 text-slate-900 focus:border-cyan-600'
            } ${isActionLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
          />
        </div>

        {/* لوحة الإرسال والاعتماد السفلية الكبرى - بالأسفل ليتم الإرسال فوراً وبسرعة */}
        <div className={`p-5 sm:p-6 rounded-[2rem] border shadow-2xl transition-all ${
          isDark 
            ? 'bg-gradient-to-b from-slate-900/95 to-slate-950/95 border-slate-700/80 shadow-slate-950/80' 
            : 'bg-gradient-to-b from-slate-50 to-white border-slate-200/90 shadow-slate-300/40'
        }`}>
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5">
            {/* ملخص السجل وهوية المدخل والمسؤول */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner ${
                savedStatus && !isEditing
                  ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30'
                  : 'bg-cyan-500/20 text-cyan-500 border border-cyan-500/30'
              }`}>
                {savedStatus && !isEditing ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <Send className="w-6 h-6" />
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {savedStatus && !isEditing
                      ? 'الموقف الصباحي معتمد ومُرسل لوحدة البصمة بنجاح'
                      : (isEditing ? 'تعديل وتحديث الموقف الصباحي للشعبة' : 'إرسال واعتماد الموقف الصباحي للشعبة')}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                    savedStatus && !isEditing
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                  }`}>
                    {savedStatus && !isEditing ? 'معتمد رسمياً' : (isEditing ? 'وضع التعديل' : 'جاهز للإرسال السريع')}
                  </span>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  مدخل البيانات: <strong className="text-slate-800 dark:text-slate-200">{dataEntryName || effectiveUser?.name || 'موظف الشعبة'}</strong> •{' '}
                  {officialDivisionHeadTitle}: <strong className="text-slate-800 dark:text-slate-200">{officialDivisionHead}</strong> •{' '}
                  نسبة الحضور: <strong className="text-emerald-600 dark:text-emerald-400">{stats.attendancePct}% ({stats.present} من أصل {stats.total})</strong>
                </p>
              </div>
            </div>

            {/* أزرار الإجراءات بالأسفل */}
            <div className="flex flex-wrap items-center gap-3 justify-end">
              <button
                type="button"
                onClick={handlePrint}
                className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  isDark 
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200' 
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                }`}
              >
                <Printer className="w-4 h-4 text-cyan-500" />
                <span>طباعة A4 رسمية</span>
              </button>

              {canEdit ? (
                <button
                  type="button"
                  onClick={handleSaveAndSubmit}
                  disabled={saving}
                  className={`px-8 py-3.5 rounded-2xl font-black text-sm flex items-center gap-2.5 shadow-2xl transition-all disabled:opacity-50 cursor-pointer active:scale-95 ${
                    savedStatus
                      ? 'bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-amber-500/30 ring-2 ring-amber-400/40'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-600/35 ring-2 ring-emerald-500/30'
                  }`}
                >
                  {saving ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : saveSuccess ? (
                    <Check className="w-5 h-5" />
                  ) : savedStatus ? (
                    <Save className="w-5 h-5" />
                  ) : (
                    <Send className="w-5 h-5" />
                  )}
                  <span>
                    {saving
                      ? (savedStatus ? 'جاري حفظ التعديل وإرساله...' : 'جاري الاعتماد والإرسال...')
                      : saveSuccess
                      ? 'تم حفظ وإرسال الموقف بنجاح ✓'
                      : (savedStatus ? 'حفظ التعديل وإرسال الموقف لوحدة البصمة' : 'حفظ واعتماد وإرسال الموقف لوحدة البصمة')}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-blue-500 dark:text-blue-300 text-xs font-bold shadow-xs">
                  <Eye className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>مطالعة فقط (الإرسال محصور بكادر الشعبة أو الوحدة المركزية)</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* شريط الإرسال الذكي العائم المثبت أسفل الشاشة (Sticky Bottom Floating Bar) */}
        {canEdit && (
          <div 
            style={{
              right: sidebarOffset > 0 ? `${sidebarOffset + 24}px` : undefined
            }}
            className="fixed bottom-4 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 lg:right-[19.5rem] sm:w-auto z-40 print:hidden pointer-events-auto transition-[right] duration-200"
          >
            <div className={`p-2 sm:p-2.5 rounded-2xl border shadow-2xl backdrop-blur-xl flex items-center justify-between sm:justify-start gap-3 transition-all ${
              isDark 
                ? 'bg-slate-950/90 border-cyan-500/40 shadow-cyan-950/50' 
                : 'bg-white/95 border-cyan-500/30 shadow-slate-400/50'
            }`}>
              {/* إحصائية الحضور السريعة */}
              <div className="flex items-center gap-2 px-2.5 py-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className={`text-xs font-black hidden sm:inline ${isDark ? 'text-white' : 'text-slate-800'}`}>
                  الموقف:
                </span>
                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                  {stats.present}/{stats.total} حضور
                </span>
              </div>

              <div className="h-5 w-px bg-slate-700/50 hidden sm:block" />

              {/* الزر العائم للإرسال أو التعديل */}
              <button
                type="button"
                onClick={handleSaveAndSubmit}
                disabled={saving}
                className={`px-4 sm:px-5 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-lg transition-all disabled:opacity-50 cursor-pointer active:scale-95 ${
                  savedStatus
                    ? 'bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-amber-500/30'
                    : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-600/30'
                }`}
                title="إرسال الموقف الصباحي الآن"
              >
                {saving ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : saveSuccess ? (
                  <Check className="w-3.5 h-3.5" />
                ) : savedStatus ? (
                  <Save className="w-3.5 h-3.5" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {saving
                    ? 'جاري الإرسال...'
                    : saveSuccess
                    ? 'تم الإرسال بنجاح ✓'
                    : (savedStatus ? 'تحديث الموقف لوحدة البصمة' : 'إرسال الموقف الصباحي')}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
      {/* نهاية الواجهة التفاعلية للشاشة */}

      {/* شاشة الطباعة الرسمية A4 — تظهر حصراً عند الطباعة وتطبع صفحة واحدة معتمدة بدقة */}
      <div 
        id="division-morning-status-printable"
        className="hidden print:block print:w-full bg-white text-black font-sans print:m-0 print:p-2" 
        dir="rtl" 
        ref={printRef}
      >
        <div className="text-center border-b border-slate-300 pb-3 mb-3">
          <p className="text-xs font-bold text-slate-800">جمهورية العراق • وزارة النفط • شركة توزيع المنتجات النفطية</p>
          <p className="text-xs font-bold text-slate-800">قسم التنسيق والمتابعة المركزي</p>
          <h1 className="text-base font-black mt-1 text-slate-900">الموقف الصباحي اليومي — {departmentName}</h1>
          <p className="text-[11px] font-bold mt-0.5 text-slate-600">تاريخ الموقف: {selectedDate}</p>
        </div>

        {/* ملخص الإحصائيات في الطباعة */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1 text-center text-[10px] border border-slate-300 p-1.5 mb-2 bg-white">
          <div>إجمالي الكادر: <strong>{stats.total}</strong></div>
          <div>الحضور: <strong>{stats.present} ({stats.attendancePct}%)</strong></div>
          <div>الإجازات: <strong>{stats.leaves}</strong></div>
          <div>الزمنيات: <strong>{stats.timeOff}</strong></div>
          <div>الاستراحة: <strong>{stats.rest}</strong></div>
          <div>أمومة: <strong>{stats.maternity}</strong></div>
          <div>إجازة 5 س: <strong>{stats.fiveYearLeave}</strong></div>
          <div>عجز طبي: <strong>{stats.medicalDisability}</strong></div>
          <div>المرضيات: <strong>{stats.sick}</strong></div>
          <div>الإيفادات والغياب: <strong>{stats.missions + stats.absence}</strong></div>
        </div>

        {/* جدول الطباعة */}
        <table className="w-full text-[10px] border border-slate-300 border-collapse text-right bg-white">
          <thead>
            <tr className="bg-white border-b-2 border-slate-400 text-slate-900">
              <th className="border border-slate-300 p-1 text-center w-7 font-black">ت</th>
              <th className="border border-slate-300 p-1 font-black">اسم الموظف</th>
              <th className="border border-slate-300 p-1 font-black">العنوان الوظيفي</th>
              <th className="border border-slate-300 p-1 font-black">الوحدة التابعة</th>
              <th className="border border-slate-300 p-1 text-center w-12 font-black">الصفة</th>
              <th className="border border-slate-300 p-1 text-center w-12 font-black">الحالة</th>
              <th className="border border-slate-300 p-1 font-black">الملاحظات</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r, i) => (
              <tr key={i} className="border-b border-slate-200">
                <td className="border border-slate-300 p-1 text-center">{i + 1}</td>
                <td className="border border-slate-300 p-1 font-bold text-slate-900">{r.employeeName}</td>
                <td className="border border-slate-300 p-1 text-slate-800">{r.jobTitle || '-'}</td>
                <td className="border border-slate-300 p-1 text-slate-800">{r.unit || '-'}</td>
                <td className="border border-slate-300 p-1 text-center text-slate-800">{r.employmentType === 'عقد' ? 'عقد' : 'ملاك'}</td>
                <td className="border border-slate-300 p-1 text-center font-bold text-slate-900">{r.status}</td>
                <td className="border border-slate-300 p-1 text-slate-700">{r.notes || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {generalNotes && (
          <div className="mt-2 p-1.5 border border-slate-300 text-[10px] bg-white">
            <strong>ملاحظات عامة:</strong> {generalNotes}
          </div>
        )}

        {/* التوقيعات الرسمية المعتمدة (بدون مصادقة مدير القسم) */}
        <div className="flex justify-between items-center mt-6 text-[11px] font-bold pt-3 border-t border-slate-300">
          <div>مدخل البيانات: <strong>{savedStatus?.dataEntryBy || dataEntryName || effectiveUser?.name || '_________________'}</strong></div>
          <div>{officialDivisionHeadTitle}: <strong>{officialDivisionHead}</strong></div>
          <div>تدقيق ومطابقة وحدة البصمة: _________________</div>
        </div>
      </div>

    </div>
  );
}
