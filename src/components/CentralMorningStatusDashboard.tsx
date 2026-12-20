// STRICT_QUALITY_ROSTER_SYNC
// BASMA_CENTRAL_RECEIVER_ENFORCED
"use client";

import { useOrgDivisionNames } from '@/lib/orgDivisionNames';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Sun, Calendar, CheckCircle2, Clock, Users, UserCheck, 
  Plane, AlertTriangle, Printer, Download, Eye, Edit3, 
  RefreshCw, Building2, Sparkles, Plus, ShieldCheck, ArrowRight,
  Search, Filter, X, User, Briefcase, FileSpreadsheet, Upload,
  CheckCircle, ChevronLeft, Table2, Layers
} from 'lucide-react';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, query, where, updateDoc, doc, setDoc, getDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { 
  MORNING_STATUS_DIVISIONS, 
  MorningDivisionDef,
  DivisionMorningStatus, 
  MorningStaffRecord,
  MorningAttendanceStatus,
  getTodayDateString, 
  listenDailyMorningStatus,
  getDefaultStaffForDepartment,
  saveDivisionMorningStatus,
  normalizeArabicText,
  readStaffCache,
  canUserManageMorningStatus
} from '@/lib/morningStatus';
import { getActiveQualityStaffList, syncQualityRosterFromServer, writeStaffCache, listenQualityStaffRoster } from '@/lib/qualityRoster';
import { isNameMatch } from '@/lib/syncEngine';
import { getOfficialDivisionHead } from '@/lib/departments';
// MorningStatusModal removed: CentralMorningStatusDashboard is strictly view-only for Fingerprint Unit monitoring
import { exportReportXlsx, XlsxField } from '@/lib/xlsxReports';
import { loadExcelJS, loadXLSX } from '@/lib/lazyLibs';
import { globalShowAlert } from '@/components/UIProvider';
import type { LeaveApprovalRow } from '@/components/MorningLeaveApprovalsPanel';
import { approveMorningLeave } from '@/lib/leaveApprovals';
import { useAuth } from '@/modules/auth/AuthContext';
import { soundEffects } from '@/lib/soundEffects';

function formatTimestampTime(ts: any): string {
  if (!ts) return '';
  try {
    let date: Date | null = null;
    if (typeof ts?.toDate === 'function') {
      date = ts.toDate();
    } else if (ts?._seconds || ts?.seconds) {
      date = new Date((ts._seconds || ts.seconds) * 1000);
    } else if (ts instanceof Date) {
      date = ts;
    } else if (typeof ts === 'string' || typeof ts === 'number') {
      date = new Date(ts);
    } else if (typeof ts === 'object') {
      const sec = ts._seconds ?? ts.seconds;
      if (sec) {
        date = new Date(sec > 1e11 ? sec : sec * 1000);
      }
    }
    if (date && !isNaN(date.getTime())) {
      return date.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', hour12: true });
    }
  } catch (e) {}
  return '';
}

export interface UnifiedMorningCadreItem {
  employeeId: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  departmentShortName: string;
  unit: string;
  jobTitle: string;
  position?: string;
  education?: string;
  fingerprintNumber?: string;
  employmentStatus?: string;
  grade?: string;
  stage?: string;
  overtimeHours?: string;
  vacationDays?: string;
  absenceDays?: string;
  statusOrderNumber?: string;
  statusDate?: string;
  statusNotes?: string;
  employmentType: 'ملاك' | 'عقد' | string;
  status: MorningAttendanceStatus | 'بانتظار الإرسال';
  notes: string;
  isDivisionSubmitted: boolean;
  submittedBy?: string;
  dataEntryBy?: string;
  submittedAt?: any;
  directorApproved?: boolean;
  directorApprovedAt?: string;
  directorApprovedBy?: string;
  directorNotes?: string;
  statusLabel?: string;
}

export default function CentralMorningStatusDashboard({
  onBack
}: {
  onBack?: () => void;
}) {
  const { user, profile } = useAuth() as any;
  const effectiveUser = useMemo(() => profile || user || {}, [profile, user]);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showDivCards, setShowDivCards] = useState(false);

  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setRefreshKey(k => k + 1);
    try {
      soundEffects.playBlipSound();
    } catch (_) {}
    setTimeout(() => {
      setIsRefreshing(false);
      globalShowAlert('تم تحديث ومزامنة المواقف الصباحية لوحدة البصمة بنجاح', 'success');
    }, 800);
  }, []);

  const [statusesMap, setStatusesMap] = useState<Record<string, DivisionMorningStatus>>({});
  // أسماء الشعب والوحدات من الهيكلية (وحدة الجودة) — مصدر واحد للأسماء بدل المختصرات الثابتة
  const { nameOf: orgName, map: orgNames } = useOrgDivisionNames();
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>(() => readStaffCache());
  const [loading, setLoading] = useState<boolean>(true);

  // تبويب العرض النشط: جدول كادر المنتسبين التفصيلي أم ملخص الشعب الـ 10
  const [activeViewTab, setActiveViewTab] = useState<'cadre' | 'divisions'>('cadre');

  // فلاتر جدول الكادر التفصيلي
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [divisionFilter, setDivisionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // حالة السطر الموسع لعرض التفاصيل بصف الموظف مباشرة
  const [expandedCadreKey, setExpandedCadreKey] = useState<string | null>(null);

  // حالة الشعبة الموسعة لعرض كادرها بصف سطر الشعبة مباشرة
  const [expandedDivisionId, setExpandedDivisionId] = useState<string | null>(null);

  // حالة نافذة التبويب الجانبية للمطالعة بصف المكان (Side Tab Drawer)
  const [activeSidePanelDept, setActiveSidePanelDept] = useState<{
    id: string;
    name: string;
    highlightStaffName?: string;
  } | null>(null);
  const [sidePanelSearch, setSidePanelSearch] = useState<string>('');

  const isDeptManager = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(effectiveUser?.role);
  const [morningLeavesApprovals, setMorningLeavesApprovals] = useState<Record<string, any>>({});
  const [approvingLeaveId, setApprovingLeaveId] = useState<string | null>(null);

  // الاستماع المباشر لسجل الإجازات في central_employee_records و employee_records و __morning_status_records__ ومتابعة مصادقة مدير القسم
  useEffect(() => {
    let unsub1: (() => void) | null = null;
    let unsub2: (() => void) | null = null;
    let unsub3: (() => void) | null = null;
    const map: Record<string, any> = {};

    const processSnap = (snap: any) => {
      snap.forEach((d: any) => {
        const data = d.data();
        const isLeaveType = data.type === 'leaves' || data.type === 'sick_leaves' || data.leaveType || data.source === 'morning_status';
        if (!isLeaveType) return;
        const dateMatch = data.morningStatusDate === selectedDate || data.startDate === selectedDate || data.date === selectedDate || (!data.morningStatusDate && !data.startDate && !data.date);
        if (!dateMatch) return;
        if (data.employeeName) {
          const rawName = data.employeeName.trim();
          map[rawName] = { ...(map[rawName] || {}), ...data };
          const normName = normalizeArabicText(rawName);
          if (normName) map[normName] = { ...(map[normName] || {}), ...data };
        }
        if (data.employeeId) {
          map[data.employeeId.trim()] = { ...(map[data.employeeId.trim()] || {}), ...data };
        }
        map[d.id] = { ...(map[d.id] || {}), ...data };
      });
      setMorningLeavesApprovals({ ...map });
    };

    unsub1 = onSnapshot(collection(db, 'central_employee_records'), processSnap, (err) => console.warn('central morning leaves listener notice:', err));
    unsub2 = onSnapshot(collection(db, 'employee_records'), processSnap, (err) => console.warn('employee morning leaves listener notice:', err));
    unsub3 = onSnapshot(collection(db, 'developer_chats', 'morning_status_records', 'messages'), processSnap, () => {});

    const handleLeaveApprovedEvent = (e: any) => {
      const { employeeName, employeeId, leaveDocId, approvalPayload } = e.detail || {};
      if (employeeName || employeeId || leaveDocId) {
        setMorningLeavesApprovals(prev => ({
          ...prev,
          ...(employeeName ? { [employeeName.trim()]: { ...(prev[employeeName.trim()] || {}), ...approvalPayload } } : {}),
          ...(employeeName && normalizeArabicText(employeeName) ? { [normalizeArabicText(employeeName)]: { ...(prev[normalizeArabicText(employeeName)] || {}), ...approvalPayload } } : {}),
          ...(employeeId ? { [employeeId.trim()]: { ...(prev[employeeId.trim()] || {}), ...approvalPayload } } : {}),
          ...(leaveDocId ? { [leaveDocId]: { ...(prev[leaveDocId] || {}), ...approvalPayload } } : {})
        }));
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('opdc_morning_leave_approved', handleLeaveApprovedEvent);
    }

    return () => {
      if (unsub1) unsub1();
      if (unsub2) unsub2();
      if (unsub3) unsub3();
      if (typeof window !== 'undefined') {
        window.removeEventListener('opdc_morning_leave_approved', handleLeaveApprovedEvent);
      }
    };
  }, [selectedDate]);

  const handleDirectorApproveLeave = async (leaveDocId: string, employeeName: string) => {
    if (!leaveDocId) return;
    setApprovingLeaveId(leaveDocId);
    try {
      const cadre = unifiedCadre.find(u => u.employeeName === employeeName || normalizeArabicText(u.employeeName) === normalizeArabicText(employeeName));
      const approvalData = await approveMorningLeave({
        leaveDocId,
        employeeName,
        employeeId: cadre?.employeeId,
        date: selectedDate,
        departmentId: cadre?.departmentId,
        departmentName: cadre?.departmentName,
        approverName: String((effectiveUser as any)?.name || (effectiveUser as any)?.displayName || ''),
      });
      setMorningLeavesApprovals(prev => ({
        ...prev,
        [leaveDocId]: { ...(prev[leaveDocId] || {}), ...approvalData },
        [employeeName]: { ...(prev[employeeName] || {}), ...approvalData },
        ...(normalizeArabicText(employeeName) ? { [normalizeArabicText(employeeName)]: { ...(prev[normalizeArabicText(employeeName)] || {}), ...approvalData } } : {})
      }));
      globalShowAlert?.(`تمت الموافقة على إجازة (${employeeName}) وإبلاغ وحدة البصمة والشعبة ✓`, 'success');
    } catch (err: any) {
      console.warn('Error approving leave:', err);
      globalShowAlert?.('تعذّر تسجيل الموافقة على الإجازة. تحقق من الاتصال ثم أعد المحاولة.', 'error');
    } finally {
      setApprovingLeaveId(null);
    }
  };

  // قاعدة واحدة لمعرفة هل صادق مدير القسم على إجازة موظف في اليوم المحدد
  // (سجلات بلا تاريخ لا تُحتسب، حتى لا تُعتبر إجازة جديدة مصادقاً عليها بسبب موافقة قديمة)
  const leaveDocIdFor = useCallback((item: { employeeId?: string; employeeName: string }) => {
    const cleanEmpKey = (item.employeeId || item.employeeName || '').replace(/[\s/\\.]+/g, '_');
    return `morning_leave_${selectedDate}_${cleanEmpKey}`;
  }, [selectedDate]);

  const getLeaveApproval = useCallback((item: UnifiedMorningCadreItem) => {
    const leaveDocId = leaveDocIdFor(item);
    const isApprovedRec = (a: any) => !!a && (a.directorApproved || a.status === 'approved_by_director' || a.status === 'approved' || a.stage === 'completed');
    const sameDay = (a: any) => !!a && (a.morningStatusDate === selectedDate || a.date === selectedDate || a.startDate === selectedDate);
    const byId = morningLeavesApprovals[leaveDocId];
    const normName = normalizeArabicText(item.employeeName);
    const byKey = [morningLeavesApprovals[item.employeeName], normName ? morningLeavesApprovals[normName] : null, item.employeeId ? morningLeavesApprovals[item.employeeId] : null]
      .find((a) => sameDay(a));
    const approval = byId || byKey || null;
    const approved = Boolean(item.directorApproved) || isApprovedRec(byId) || (isApprovedRec(byKey) && sameDay(byKey));
    return { leaveDocId: approval?.id && String(approval.id).includes(selectedDate) ? String(approval.id) : leaveDocId, approval, approved };
  }, [morningLeavesApprovals, selectedDate, leaveDocIdFor]);

  // 1. الاستماع المباشر لمستخدمي النظام وجدول الملاك في وحدة الجودة لحظياً 100%
  useEffect(() => {
    let isMounted = true;
    const unsub = listenQualityStaffRoster((canonical, mergedRawUsers) => {
      if (isMounted) {
        const roster = (canonical && canonical.length > 0) ? canonical : mergedRawUsers;
        if (roster && roster.length > 0) {
          setFirestoreUsers(roster);
        }
      }
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  // 2. الاستماع المباشر لكافة المواقف الصباحية للتاريخ المحدد
  useEffect(() => {
    setLoading(true);
    const unsubscribe = listenDailyMorningStatus(selectedDate, (map) => {
      setStatusesMap(map);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [selectedDate, refreshKey]);

  // دالة ذكية ومرنة 100% لمطابقة موقف الشعبة بغض النظر عن اختلاف المعرف أو الاسم
  const getDivisionStatus = useCallback((div: MorningDivisionDef | { id: string; name?: string; shortName?: string }): DivisionMorningStatus | undefined => {
    if (!div) return undefined;
    if (statusesMap[div.id]) return statusesMap[div.id];
    if (div.name && statusesMap[div.name]) return statusesMap[div.name];
    if (div.shortName && statusesMap[div.shortName]) return statusesMap[div.shortName];
    const fullDef = MORNING_STATUS_DIVISIONS.find(d => d.id === div.id) || div;
    if ('aliases' in fullDef && Array.isArray((fullDef as any).aliases)) {
      for (const alias of (fullDef as any).aliases) {
        if (statusesMap[alias]) return statusesMap[alias];
      }
    }
    const all = Object.values(statusesMap);
    const divIdLower = (div.id || '').toLowerCase().trim();
    const divNameNorm = normalizeArabicText(div.name || '');
    const divShortNorm = normalizeArabicText(div.shortName || '');
    return all.find(s => {
      if (!s) return false;
      const sId = (s.departmentId || '').toLowerCase().trim();
      if (sId === divIdLower) return true;
      const sNorm = normalizeArabicText(s.departmentName || '');
      if (sNorm && (sNorm === divNameNorm || sNorm === divShortNorm)) return true;
      if ('aliases' in fullDef && Array.isArray((fullDef as any).aliases)) {
        if ((fullDef as any).aliases.some((a: string) => sId === a.toLowerCase() || normalizeArabicText(a) === sNorm)) return true;
      }
      return false;
    });
  }, [statusesMap]);

  // 3. بناء قائمة الكادر الشاملة لكافة تشكيلات القسم مع حالة دوام اليوم لكل موظف (معتمدة 100% على جدول الملاك في وحدة الجودة وتأخذ كافة تفاصيلها منه)
  const unifiedCadre = useMemo<UnifiedMorningCadreItem[]>(() => {
    const list: UnifiedMorningCadreItem[] = [];

    // خارطة شاملة لكافة سجلات الحضور المرسلة اليوم من كافة الشعب (لمطابقة المنتسب حتى لو تم نقله بين شعبتين في جدول الملاك بوحدة الجودة)
    const globalRecordById = new Map<string, MorningStaffRecord>();
    const globalRecordByName = new Map<string, MorningStaffRecord>();
    Object.values(statusesMap).forEach((s) => {
      if (s && Array.isArray(s.records)) {
        s.records.forEach((r) => {
          if (r.employeeId) globalRecordById.set(r.employeeId, r);
          const n = normalizeArabicText(r.employeeName || '');
          if (n) globalRecordByName.set(n, r);
        });
      }
    });

    for (const div of MORNING_STATUS_DIVISIONS) {
      const st = getDivisionStatus(div);
      // المصدر الوحيد والحصري للكادر وتفاصيله ومسؤول الشعبة/الوحدة هو جدول الملاك في وحدة الجودة
      const defaultStaff = getDefaultStaffForDepartment(div.id, firestoreUsers);
      const rosterHead = getOfficialDivisionHead(div.id, firestoreUsers);

      if (st && Array.isArray(st.records) && st.records.length > 0) {
        const recordMap = new Map<string, MorningStaffRecord>();
        const recordNameMap = new Map<string, MorningStaffRecord>();

        st.records.forEach((r) => {
          if (r.employeeId) recordMap.set(r.employeeId, r);
          const norm = normalizeArabicText(r.employeeName || '');
          if (norm) recordNameMap.set(norm, r);
        });

        defaultStaff.forEach((def) => {
          const norm = normalizeArabicText(def.employeeName);
          const rec =
            (def.employeeId && recordMap.get(def.employeeId)) ||
            recordNameMap.get(norm) ||
            st.records.find((r) => isNameMatch(r.employeeName || '', def.employeeName)) ||
            (def.employeeId && globalRecordById.get(def.employeeId)) ||
            globalRecordByName.get(norm) ||
            Array.from(globalRecordByName.values()).find((r) => isNameMatch(r.employeeName || '', def.employeeName));

          // إذا كان جدول الملاك في وحدة الجودة يشير إلى حالة طويلة ثابتة (أمومة/إجازة 5 سنوات/عجز طبي/منسب خارج القسم) نعتمدها فوق "حضور" أو أي حالة طويلة قديمة مخالفة
          const fixedSet = new Set(['أمومة', 'إجازة 5 سنوات', 'عجز طبي', 'منسب خارج القسم']);
          const rosterOverridesStale =
            fixedSet.has(def.status) &&
            (!rec?.status || rec.status === 'حضور' || (fixedSet.has(rec.status) && rec.status !== def.status));
          const effectiveStatus = rosterOverridesStale
            ? def.status
            : ((rec?.status && (rec.status !== 'حضور' || def.status === 'حضور')) ? rec.status : (def.status || 'حضور'));

          list.push({
            employeeId: def.employeeId,
            employeeName: def.employeeName,
            departmentId: div.id,
            departmentName: div.name,
            departmentShortName: orgName(div.id, div.name),
            unit: def.unit || div.shortName,
            jobTitle: def.jobTitle || '',
            position: def.position || '',
            education: def.education || '',
            fingerprintNumber: def.fingerprintNumber || '',
            employmentStatus: def.employmentStatus || 'مستمر',
            grade: def.grade || '',
            stage: def.stage || '',
            overtimeHours: def.overtimeHours || '',
            vacationDays: def.vacationDays || '',
            absenceDays: def.absenceDays || '',
            statusOrderNumber: def.statusOrderNumber || '',
            statusDate: def.statusDate || '',
            statusNotes: def.statusNotes || '',
            employmentType: def.employmentType || 'ملاك',
            status: effectiveStatus,
            notes: rosterOverridesStale ? (def.notes || '') : ((rec?.notes && rec.notes.trim()) ? rec.notes : (def.notes || '')),
            isDivisionSubmitted: true,
            submittedBy: rosterHead || st.submittedBy || '',
            dataEntryBy: st.dataEntryBy || st.submittedBy || '',
            submittedAt: st.submittedAt,
            directorApproved: rec?.directorApproved || false,
            directorApprovedAt: rec?.directorApprovedAt || '',
            directorApprovedBy: rec?.directorApprovedBy || '',
            directorNotes: rec?.directorNotes || '',
            statusLabel: rec?.statusLabel || ''
          });
        });
      } else {
        // الشعبة لم ترسل الموقف بعد: ندرج كادرها المعتمد من جدول الملاك في وحدة الجودة بكامل تفاصيله
        defaultStaff.forEach((def) => {
          const hasFixedRosterLeave = def.status === 'أمومة' || def.status === 'إجازة 5 سنوات' || def.status === 'عجز طبي' || def.status === 'منسب خارج القسم';
          list.push({
            employeeId: def.employeeId,
            employeeName: def.employeeName,
            departmentId: div.id,
            departmentName: div.name,
            departmentShortName: orgName(div.id, div.name),
            unit: def.unit || div.shortName,
            jobTitle: def.jobTitle || '',
            position: def.position || '',
            education: def.education || '',
            fingerprintNumber: def.fingerprintNumber || '',
            employmentStatus: def.employmentStatus || 'مستمر',
            grade: def.grade || '',
            stage: def.stage || '',
            overtimeHours: def.overtimeHours || '',
            vacationDays: def.vacationDays || '',
            absenceDays: def.absenceDays || '',
            statusOrderNumber: def.statusOrderNumber || '',
            statusDate: def.statusDate || '',
            statusNotes: def.statusNotes || '',
            employmentType: def.employmentType || 'ملاك',
            status: hasFixedRosterLeave ? def.status : 'بانتظار الإرسال',
            notes: hasFixedRosterLeave ? (def.notes || def.status) : 'بانتظار إرسال الموقف من قبل الشعبة',
            isDivisionSubmitted: false,
            submittedBy: '',
            dataEntryBy: ''
          });
        });
      }
    }

    // الترتيب: حسب تسلسل الشعب، ثم الملاك أولاً ثم العقود، ثم أبجدياً
    return list.sort((a, b) => {
      if (a.departmentId !== b.departmentId) {
        const idxA = MORNING_STATUS_DIVISIONS.findIndex(d => d.id === a.departmentId);
        const idxB = MORNING_STATUS_DIVISIONS.findIndex(d => d.id === b.departmentId);
        return idxA - idxB;
      }
      if (a.employmentType === 'ملاك' && b.employmentType !== 'ملاك') return -1;
      if (a.employmentType !== 'ملاك' && b.employmentType === 'ملاك') return 1;
      return String(a?.employeeName ?? '').localeCompare(String(b?.employeeName ?? ''), 'ar');
    });
  }, [statusesMap, firestoreUsers, getDivisionStatus, orgNames]);

  // 4. حساب الإحصائيات الإجمالية المحدثة للقسم
  const totalStats = useMemo(() => {
    const totalStaff = unifiedCadre.length;
    let present = 0;
    let leave = 0;
    let sick = 0;
    let timeOff = 0;
    let rest = 0;
    let maternity = 0;
    let fiveYearLeave = 0;
    let medicalDisability = 0;
    let absence = 0;
    let missions = 0;
    let pending = 0;

    unifiedCadre.forEach((item) => {
      switch (item.status) {
        case 'حضور':
          present++;
          break;
        case 'إجازة':
          leave++;
          break;
        case 'مرضية':
          sick++;
          break;
        case 'زمنية':
          timeOff++;
          break;
        case 'استراحة':
          rest++;
          break;
        case 'أمومة':
          maternity++;
          break;
        case 'إجازة 5 سنوات':
          fiveYearLeave++;
          break;
        case 'عجز طبي':
          medicalDisability++;
          break;
        case 'غياب':
          absence++;
          break;
        case 'إيفاد':
        case 'منسب خارج القسم':
        case 'واجب عمل':
          missions++;
          break;
        case 'بانتظار الإرسال':
        default:
          pending++;
          break;
      }
    });

    const submittedCount = MORNING_STATUS_DIVISIONS.filter(div => !!getDivisionStatus(div)).length;

    return { 
      totalStaff, 
      present, 
      leave, 
      sick, 
      timeOff, 
      rest,
      maternity,
      fiveYearLeave,
      medicalDisability,
      absence, 
      missions, 
      pending,
      submittedCount 
    };
  }, [unifiedCadre, statusesMap, getDivisionStatus]);

  // 5. تصفية جدول الكادر بحسب خيارات البحث والشعبة والحالة
  const leaveApprovalRows = useMemo<LeaveApprovalRow[]>(() => unifiedCadre
    .filter((it) => it.status === 'إجازة' || it.status === 'مرضية')
    .map((it) => {
      const { leaveDocId, approval, approved } = getLeaveApproval(it);
      return {
        leaveDocId,
        date: selectedDate,
        employeeId: it.employeeId,
        employeeName: it.employeeName,
        departmentId: it.departmentId,
        departmentName: it.departmentName,
        departmentShortName: it.departmentShortName,
        unit: it.unit,
        jobTitle: it.jobTitle,
        kind: it.status as 'إجازة' | 'مرضية',
        notes: it.notes,
        submittedBy: it.submittedBy,
        approved,
        approvedAt: approval?.approvedAt || approval?.decidedAt || it.directorApprovedAt,
        approvedBy: approval?.approvedBy || it.directorApprovedBy,
      };
    }), [unifiedCadre, getLeaveApproval, selectedDate]);

  const filteredCadre = useMemo(() => {
    return unifiedCadre.filter((item) => {
      // فلتر الشعبة
      if (divisionFilter !== 'all' && item.departmentId !== divisionFilter) {
        return false;
      }

      // فلتر الحالة
      if (statusFilter !== 'all') {
        if (statusFilter === 'leaves_all') {
          if (item.status !== 'إجازة' && item.status !== 'مرضية' && item.status !== 'أمومة' && item.status !== 'إجازة 5 سنوات' && item.status !== 'عجز طبي') return false;
        } else if (item.status !== statusFilter) {
          return false;
        }
      }

      // نص البحث
      if (searchQuery.trim()) {
        const q = normalizeArabicText(searchQuery);
        const nameMatch = normalizeArabicText(item.employeeName).includes(q);
        const titleMatch = normalizeArabicText(item.jobTitle).includes(q);
        const posMatch = normalizeArabicText(item.position || '').includes(q);
        const eduMatch = normalizeArabicText(item.education || '').includes(q);
        const fpMatch = (item.fingerprintNumber || '').toLowerCase().includes(searchQuery.trim().toLowerCase());
        const unitMatch = normalizeArabicText(item.unit).includes(q);
        const deptMatch = normalizeArabicText(item.departmentName).includes(q);
        const notesMatch = normalizeArabicText(item.notes).includes(q);
        if (!nameMatch && !titleMatch && !posMatch && !eduMatch && !fpMatch && !unitMatch && !deptMatch && !notesMatch) {
          return false;
        }
      }

      return true;
    });
  }, [unifiedCadre, divisionFilter, statusFilter, searchQuery]);

  // 6. بيانات الشعبة المعروضة في نافذة التبويب الجانبية بصف المكان (مرتبطة 100% بجدول الملاك في وحدة الجودة)
  const currentSideDept = useMemo(() => {
    if (!activeSidePanelDept) return null;
    const div = MORNING_STATUS_DIVISIONS.find(d => d.id === activeSidePanelDept.id);
    const st = getDivisionStatus(activeSidePanelDept);
    const defaultStaff = getDefaultStaffForDepartment(activeSidePanelDept.id, firestoreUsers);

    // ربط سجلات الموقف الصباحي حصراً بكادر الشعبة الفعلي من جدول الملاك في وحدة الجودة
    const staffRecords: MorningStaffRecord[] = defaultStaff.map(def => {
      const norm = normalizeArabicText(def.employeeName);
      const rec = (st && Array.isArray(st.records))
        ? st.records.find(r => {
            const rNorm = normalizeArabicText(r.employeeName);
            return (rNorm && rNorm === norm) || (r.employeeId && r.employeeId === def.employeeId);
          })
        : null;
      const effectiveStatus = (rec?.status && (rec.status !== 'حضور' || def.status === 'حضور'))
        ? rec.status
        : (def.status || 'حضور');
      return {
        ...def,
        status: effectiveStatus,
        notes: (rec?.notes && rec.notes.trim()) ? rec.notes : (def.notes || '')
      };
    });

    const activePresent = staffRecords.filter(r => r.status === 'حضور').length;

    return {
      div,
      status: st,
      isSubmitted: !!st,
      staffRecords,
      totalStaff: staffRecords.length,
      presentCount: activePresent,
      leaveCount: staffRecords.filter(r => r.status === 'إجازة').length,
      sickLeaveCount: staffRecords.filter(r => r.status === 'مرضية').length,
      timeOffCount: staffRecords.filter(r => r.status === 'زمنية').length,
      restCount: staffRecords.filter(r => r.status === 'استراحة').length,
      maternityCount: staffRecords.filter(r => r.status === 'أمومة').length,
      fiveYearLeaveCount: staffRecords.filter(r => r.status === 'إجازة 5 سنوات').length,
      medicalDisabilityCount: staffRecords.filter(r => r.status === 'عجز طبي').length,
      absenceCount: staffRecords.filter(r => r.status === 'غياب').length,
      missionsCount: staffRecords.filter(r => r.status === 'إيفاد').length,
      submittedBy: getOfficialDivisionHead(div?.id || activeSidePanelDept.id, firestoreUsers) || st?.submittedBy,
      dataEntryBy: st?.dataEntryBy,
      submittedAt: st?.submittedAt,
      generalNotes: st?.generalNotes
    };
  }, [activeSidePanelDept, statusesMap, firestoreUsers, getDivisionStatus]);

  const filteredSideStaff = useMemo(() => {
    if (!currentSideDept) return [];
    if (!sidePanelSearch.trim()) return currentSideDept.staffRecords;
    const q = sidePanelSearch.toLowerCase();
    return currentSideDept.staffRecords.filter(r => 
      (r.employeeName && r.employeeName.toLowerCase().includes(q)) ||
      (r.jobTitle && r.jobTitle.toLowerCase().includes(q)) ||
      (r.unit && r.unit.toLowerCase().includes(q)) ||
      (r.status && r.status.includes(q)) ||
      (r.notes && r.notes.toLowerCase().includes(q))
    );
  }, [currentSideDept, sidePanelSearch]);

  // تفريغ الفلاتر
  const handleResetFilters = () => {
    setSearchQuery('');
    setDivisionFilter('all');
    setStatusFilter('all');
  };

  // سحب إكسل شامل محدث لوحدة البصمة (ملف واحد يحتوي على شيت ملخص الشعب + شيت الكادر التفصيلي الكامل بآخر تحديث)
  const excelImportInputRef = React.useRef<HTMLInputElement | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  const handleExportFullMorningWorkbook = async () => {
    try {
      const ExcelJS = await loadExcelJS();
      const wb = new ExcelJS.Workbook();

      // الشيت 1: كادر القسم التفصيلي الكلي المحدث
      const wsCadre = wb.addWorksheet('كادر القسم التفصيلي', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 3 }] });
      const cadreCols = [
        { header: 'ت', width: 7 },
        { header: 'اسم الموظف', width: 32 },
        { header: 'الشعبة / التشكيل', width: 30 },
        { header: 'الوحدة', width: 24 },
        { header: 'العنوان الوظيفي', width: 22 },
        { header: 'الصفة', width: 12 },
        { header: 'حالة الدوام', width: 18 },
        { header: 'الملاحظات', width: 34 },
        { header: 'حالة الإرسال', width: 18 },
      ];
      cadreCols.forEach((c, i) => { wsCadre.getColumn(i + 1).width = c.width; });
      wsCadre.mergeCells('A1:I1');
      wsCadre.getCell('A1').value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي — وحدة البصمة';
      wsCadre.getCell('A1').font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      wsCadre.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      wsCadre.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
      wsCadre.getRow(1).height = 28;

      wsCadre.mergeCells('A2:I2');
      wsCadre.getCell('A2').value = `الموقف الصباحي الكلي المحدث ليوم ${selectedDate} | الإجمالي: ${totalStats.totalStaff} | حضور: ${totalStats.present}`;
      wsCadre.getCell('A2').font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF0369A1' } };
      wsCadre.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F9FF' } };
      wsCadre.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
      wsCadre.getRow(2).height = 24;

      const hRow = wsCadre.getRow(3);
      hRow.height = 28;
      cadreCols.forEach((c, i) => {
        const cell = hRow.getCell(i + 1);
        cell.value = c.header;
        cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });
      wsCadre.autoFilter = 'A3:I3';

      unifiedCadre.forEach((item, idx) => {
        const r = wsCadre.getRow(idx + 4);
        r.values = [
          idx + 1,
          item.employeeName,
          item.departmentName,
          item.unit || '—',
          item.jobTitle || '—',
          item.employmentType || 'ملاك',
          item.status,
          item.notes || '',
          item.isDivisionSubmitted ? 'تم الإرسال' : 'بانتظار الإرسال',
        ];
        r.eachCell((cell, col) => {
          cell.font = { name: 'Arial', size: 10, bold: col === 1 || col === 7 };
          cell.alignment = { vertical: 'middle', horizontal: [1, 6, 7, 9].includes(col) ? 'center' : 'right', wrapText: true };
          cell.border = { top: { style: 'thin', color: { argb: 'FFE2E8F0' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
        });
      });

      // الشيت 2: ملخص الشعب
      const wsSum = wb.addWorksheet('ملخص الشعب', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }] });
      const sumCols = ['ت', 'الشعبة / الوحدة', 'الكلي', 'حضور', 'إجازة', 'مرضية', 'أمومة', 'إجازة 5 سنوات', 'عجز طبي', 'زمنية', 'استراحة', 'غياب', 'إيفاد', 'واجب عمل', 'منسب خارج'];
      sumCols.forEach((_, i) => { wsSum.getColumn(i + 1).width = i === 1 ? 34 : 13; });
      wsSum.mergeCells('A1:O1');
      wsSum.getCell('A1').value = `ملخص الموقف الصباحي الكلي حسب الشعب — ${selectedDate}`;
      wsSum.getCell('A1').font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
      wsSum.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      wsSum.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
      wsSum.getRow(1).height = 28;
      const shRow = wsSum.getRow(2);
      shRow.values = sumCols;
      shRow.height = 26;
      shRow.eachCell((cell) => {
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });
      MORNING_STATUS_DIVISIONS.forEach((div, idx) => {
        const di = unifiedCadre.filter((c) => c.departmentId === div.id);
        const cnt = (s: string) => di.filter((c) => c.status === s).length;
        const r = wsSum.getRow(idx + 3);
        r.values = [idx + 1, div.name, di.length, cnt('حضور'), cnt('إجازة'), cnt('مرضية'), cnt('أمومة'), cnt('إجازة 5 سنوات'), cnt('عجز طبي'), cnt('زمنية'), cnt('استراحة'), cnt('غياب'), cnt('إيفاد'), cnt('واجب عمل'), cnt('منسب خارج القسم')];
        r.eachCell((cell, col) => {
          cell.font = { name: 'Arial', size: 10, bold: col <= 3 };
          cell.alignment = { horizontal: col === 2 ? 'right' : 'center', vertical: 'middle' };
        });
      });

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `الموقف_الصباحي_الكلي_المحدث_${selectedDate}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      globalShowAlert?.('تعذر تصدير ملف الإكسل الكلي', 'error');
    }
  };

  // رفع / استيراد ملف إكسل محدث من وحدة البصمة وتطبيق التعديلات على الموقف الصباحي ليوم selectedDate
  const handleImportMorningExcel = async (file: File) => {
    setImportingExcel(true);
    try {
      const XLSX = await loadXLSX();
      const ab = await file.arrayBuffer();
      const wb = XLSX.read(ab, { type: 'array' });
      const targetSheetName = wb.SheetNames.find((n: string) => n.includes('كادر') || n.includes('تفصيل')) || wb.SheetNames[0];
      const ws = wb.Sheets[targetSheetName];
      const matrix: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
      const headerIdx = matrix.findIndex((row) => row.some((c) => String(c || '').includes('اسم الموظف')));
      if (headerIdx === -1) {
        globalShowAlert?.('لم يُعثر على عمود «اسم الموظف» في ملف الإكسل المرفوع', 'error');
        return;
      }
      const headers = matrix[headerIdx].map((c) => String(c || '').trim());
      const nameCol = headers.findIndex((h) => h.includes('اسم الموظف'));
      const statusCol = headers.findIndex((h) => h.includes('حالة الدوام'));
      const notesCol = headers.findIndex((h) => h.includes('الملاحظات') || h.includes('ملاحظات'));
      if (nameCol === -1 || statusCol === -1) {
        globalShowAlert?.('يجب أن يحتوي الملف على عمودي «اسم الموظف» و«حالة الدوام»', 'error');
        return;
      }

      const VALID_STATUSES: MorningAttendanceStatus[] = ['حضور', 'إجازة', 'مرضية', 'زمنية', 'استراحة', 'أمومة', 'إجازة 5 سنوات', 'عجز طبي', 'غياب', 'إيفاد', 'واجب عمل', 'منسب خارج القسم'];
      const mapStatus = (raw: string): MorningAttendanceStatus | null => {
        const s = normalizeArabicText(raw);
        if (!s) return null;
        if (s.includes('اموم')) return 'أمومة';
        if (s.includes('5 سنوات') || s.includes('خمس سنوات')) return 'إجازة 5 سنوات';
        if (s.includes('عجز')) return 'عجز طبي';
        if (s.includes('مرضي')) return 'مرضية';
        if (s.includes('زمني')) return 'زمنية';
        if (s.includes('استراح')) return 'استراحة';
        if (s.includes('غياب') || s.includes('غائب')) return 'غياب';
        if (s.includes('ايفاد') || s.includes('موفد')) return 'إيفاد';
        if (s.includes('واجب')) return 'واجب عمل';
        if (s.includes('منسب')) return 'منسب خارج القسم';
        if (s.includes('اجاز') || s.includes('مجاز')) return 'إجازة';
        if (s.includes('حضور') || s.includes('حاضر')) return 'حضور';
        const exact = VALID_STATUSES.find((v) => normalizeArabicText(v) === s);
        return exact || null;
      };

      const updatesByName = new Map<string, { status: MorningAttendanceStatus; notes?: string }>();
      for (let r = headerIdx + 1; r < matrix.length; r++) {
        const row = matrix[r];
        const nm = String(row[nameCol] || '').trim();
        const st = mapStatus(String(row[statusCol] || ''));
        if (!nm || !st) continue;
        const nt = notesCol >= 0 ? String(row[notesCol] || '').trim() : undefined;
        updatesByName.set(normalizeArabicText(nm), { status: st, notes: nt === '—' ? '' : nt });
      }

      if (updatesByName.size === 0) {
        globalShowAlert?.('لم تُقرأ أي حالات دوام صالحة من ملف الإكسل', 'error');
        return;
      }

      let updatedCount = 0;
      let savedDivs = 0;
      const actorName = (profile as any)?.name || user?.displayName || 'وحدة البصمة';

      for (const div of MORNING_STATUS_DIVISIONS) {
        const divItems = unifiedCadre.filter((c) => c.departmentId === div.id);
        let changed = false;
        const nextRecords: MorningStaffRecord[] = divItems.map((item) => {
          const norm = normalizeArabicText(item.employeeName);
          const upd = updatesByName.get(norm);
          if (upd && (upd.status !== item.status || (upd.notes !== undefined && upd.notes !== (item.notes || '')))) {
            changed = true;
            updatedCount++;
            return {
              employeeId: item.employeeId,
              employeeName: item.employeeName,
              jobTitle: item.jobTitle,
              position: item.position,
              education: item.education,
              unit: item.unit,
              employmentType: item.employmentType,
              employmentStatus: item.employmentStatus,
              status: upd.status,
              notes: upd.notes !== undefined ? upd.notes : (item.notes || ''),
            };
          }
          return {
            employeeId: item.employeeId,
            employeeName: item.employeeName,
            jobTitle: item.jobTitle,
            position: item.position,
            education: item.education,
            unit: item.unit,
            employmentType: item.employmentType,
            employmentStatus: item.employmentStatus,
            status: (item.status === 'بانتظار الإرسال' ? 'حضور' : item.status) as MorningAttendanceStatus,
            notes: item.notes || '',
          };
        });

        if (changed) {
          await saveDivisionMorningStatus({
            date: selectedDate,
            departmentId: div.id,
            departmentName: div.name,
            records: nextRecords,
            isSubmitted: true,
            submittedBy: actorName,
            dataEntryBy: actorName,
            submittedAt: new Date().toISOString(),
          } as any, profile || user);
          savedDivs++;
        }
      }

      globalShowAlert?.(
        updatedCount > 0
          ? `تم تحديث ${updatedCount} موظفاً في ${savedDivs} شعبة من ملف الإكسل المرفوع ليوم ${selectedDate} ✓`
          : 'ملف الإكسل مطابق تماماً للموقف الحالي — لا توجد تغييرات جديدة.',
        'success'
      );
    } catch (e) {
      console.error(e);
      globalShowAlert?.('تعذر قراءة أو رفع ملف الإكسل', 'error');
    } finally {
      setImportingExcel(false);
      if (excelImportInputRef.current) excelImportInputRef.current.value = '';
    }
  };

  // تصدير إكسل
  const handleExportExcel = async () => {
    try {
      if (activeViewTab === 'cadre') {
        // تصدير جدول الكادر التفصيلي
        const rows = filteredCadre.map((item, idx) => ({
          seq: idx + 1,
          employeeName: item.employeeName,
          departmentName: item.departmentName,
          unit: item.unit || '—',
          jobTitle: item.jobTitle || '—',
          employmentType: item.employmentType,
          status: item.status,
          notes: item.notes || '—',
          submissionStatus: item.isDivisionSubmitted ? 'تم اعتماد الموقف' : 'بانتظار إرسال الشعبة',
          submittedBy: item.submittedBy || '—',
          dataEntryBy: item.dataEntryBy || item.submittedBy || '—'
        }));

        const fields: XlsxField[] = [
          { name: 'seq', label: 'ت' },
          { name: 'employeeName', label: 'اسم الموظف' },
          { name: 'departmentName', label: 'الشعبة / التشكيل' },
          { name: 'unit', label: 'الوحدة التابعة' },
          { name: 'jobTitle', label: 'العنوان الوظيفي' },
          { name: 'employmentType', label: 'الصفة (ملاك/عقد)' },
          { name: 'status', label: 'حالة الدوام ليوم ' + selectedDate },
          { name: 'notes', label: 'الملاحظات والتفاصيل' },
          { name: 'submissionStatus', label: 'حالة إرسال الموقف' },
          { name: 'submittedBy', label: 'مرسل الموقف / المسؤول المعتمد' },
          { name: 'dataEntryBy', label: 'مدخل البيانات' }
        ];

        await exportReportXlsx({
          title: `موقف كادر منتسبي قسم التنسيق والمتابعة المركزي التفصيلي (${totalStats.totalStaff} منتسباً)`,
          meta: `تاريخ الموقف: ${selectedDate} | إجمالي الكادر: ${totalStats.totalStaff} | الحضور الفعلي: ${totalStats.present}`,
          fields,
          rows,
          fileName: `موقف_كادر_القسم_التفصيلي_${selectedDate}.xlsx`,
        });
      } else {
        // تصدير ملخص مواقف الشعب (متزامن 100% مع جدول الملاك في وحدة الجودة)
        const rows = MORNING_STATUS_DIVISIONS.map((div, idx) => {
          const st = getDivisionStatus(div);
          const divItems = unifiedCadre.filter(c => c.departmentId === div.id);
          const absentNames = divItems
            .filter(r => r.status === 'غياب')
            .map(r => r.employeeName + (r.notes ? ` (${r.notes})` : ''))
            .join(' ، ');
          const leaveNames = divItems
            .filter(r => r.status === 'إجازة' || r.status === 'مرضية' || r.status === 'أمومة' || r.status === 'إجازة 5 سنوات' || r.status === 'عجز طبي')
            .map(r => `${r.employeeName} (${r.status}${r.notes ? `: ${r.notes}` : ''})`)
            .join(' ، ');
          const missionNames = divItems
            .filter(r => r.status === 'إيفاد')
            .map(r => r.employeeName + (r.notes ? ` (${r.notes})` : ''))
            .join(' ، ');

          return {
            seq: idx + 1,
            departmentName: div.name,
            statusSubmitted: st ? 'تم الإرسال' : 'بانتظار الإرسال',
            totalStaff: divItems.length,
            presentCount: st ? divItems.filter(r => r.status === 'حضور').length : 0,
            leaveCount: divItems.filter(r => r.status === 'إجازة' || r.status === 'مرضية' || r.status === 'أمومة' || r.status === 'إجازة 5 سنوات' || r.status === 'عجز طبي').length,
            timeOffCount: divItems.filter(r => r.status === 'زمنية').length,
            restCount: divItems.filter(r => r.status === 'استراحة').length,
            maternityCount: divItems.filter(r => r.status === 'أمومة').length,
            fiveYearLeaveCount: divItems.filter(r => r.status === 'إجازة 5 سنوات').length,
            medicalDisabilityCount: divItems.filter(r => r.status === 'عجز طبي').length,
            absenceCount: divItems.filter(r => r.status === 'غياب').length,
            missionsCount: divItems.filter(r => r.status === 'إيفاد').length,
            leaveNames: leaveNames || '—',
            absentNames: absentNames || '—',
            missionNames: missionNames || '—',
            submittedBy: st?.submittedBy || '—',
            dataEntryBy: st?.dataEntryBy || st?.submittedBy || '—',
            submissionTime: formatTimestampTime(st?.submittedAt) || '—',
            generalNotes: st?.generalNotes || '—'
          };
        });

        const fields: XlsxField[] = [
          { name: 'seq', label: 'ت' },
          { name: 'departmentName', label: 'الشعبة / التشكيل' },
          { name: 'statusSubmitted', label: 'حالة إرسال الموقف' },
          { name: 'totalStaff', label: 'إجمالي الكادر', type: 'number' },
          { name: 'presentCount', label: 'الحضور الفعلي', type: 'number' },
          { name: 'leaveCount', label: 'مجموع الإجازات', type: 'number' },
          { name: 'timeOffCount', label: 'الزمنيات', type: 'number' },
          { name: 'restCount', label: 'الاستراحة', type: 'number' },
          { name: 'maternityCount', label: 'أمومة', type: 'number' },
          { name: 'fiveYearLeaveCount', label: 'إجازة 5 سنوات', type: 'number' },
          { name: 'medicalDisabilityCount', label: 'عجز طبي', type: 'number' },
          { name: 'absenceCount', label: 'الغيابات', type: 'number' },
          { name: 'missionsCount', label: 'الإيفادات', type: 'number' },
          { name: 'leaveNames', label: 'أسماء وتفاصيل المجازين' },
          { name: 'absentNames', label: 'أسماء وتفاصيل الغائبين' },
          { name: 'missionNames', label: 'أسماء وتفاصيل الموفدين' },
          { name: 'submittedBy', label: 'مرسل الموقف / المسؤول المعتمد' },
          { name: 'dataEntryBy', label: 'مدخل البيانات' },
          { name: 'submissionTime', label: 'وقت الإرسال' },
          { name: 'generalNotes', label: 'ملاحظات عامة' },
        ];

        await exportReportXlsx({
          title: `الموقف الصباحي العام لتشكيلات قسم التنسيق والمتابعة المركزي`,
          meta: `تاريخ الموقف: ${selectedDate}`,
          fields,
          rows,
          fileName: `ملخص_الموقف_الصباحي_للشعب_${selectedDate}.xlsx`,
        });
      }
      globalShowAlert('تم تصدير ملف الإكسل بنجاح', 'success');
    } catch (err) {
      console.error(err);
      globalShowAlert('فشل تصدير الإكسل', 'error');
    }
  };

  // طباعة الموقف الرسمي A4
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300" dir="rtl">
      
      {/* الترويسة الرئيسية وشريط التحكم */}
      <div className="bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border border-amber-500/30 rounded-3xl p-5 sm:p-6 shadow-sm no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {onBack && (
              <button
                onClick={onBack}
                type="button"
                className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shadow-sm"
                title="العودة"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-sm shrink-0">
              <Sun className="w-6 h-6 animate-spin" style={{ animationDuration: '24s' }} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2 flex-wrap">
                <span>الموقف الصباحي العام لكافة شعب القسم</span>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  وحدة البصمة المركزية
                </span>
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 mt-1">
                متابعة وإدارة كادر ومنتسبي القسم الـ 10، الحضور الفعلي، الإجازات، المرضيات، الزمنيات، الاستراحة، الأمومة، إجازة 5 سنوات، العجز الطبي، الغيابات، والإيفادات
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div
              className="px-3.5 py-2 bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-black text-xs rounded-2xl shadow-sm flex items-center gap-2 select-none"
              title="تتم تغذية ومزامنة المواقف الصباحية من كافة الشعب والوحدات لحظياً وتلقائياً أولاً بأول"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span>مزامنة لحظية فورية</span>
            </div>

            <div className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-3.5 py-2 shadow-sm">
              <Calendar className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تاريخ العرض:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-800 dark:text-white focus:outline-none"
              />
            </div>

            <button
              onClick={handlePrint}
              type="button"
              className="px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-bold text-xs rounded-2xl shadow-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              <span>طباعة A4</span>
            </button>

            <button
              onClick={handleExportFullMorningWorkbook}
              type="button"
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-2xl shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-colors cursor-pointer"
              title="سحب ملف إكسل شامل محدث (كادر القسم التفصيلي + ملخص الشعب)"
            >
              <Download className="w-4 h-4" />
              <span>سحب إكسل الموقف الكلي</span>
            </button>

            <input
              ref={excelImportInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportMorningExcel(f);
              }}
            />
            <button
              onClick={() => excelImportInputRef.current?.click()}
              disabled={importingExcel}
              type="button"
              className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs rounded-2xl shadow-lg shadow-sky-500/25 flex items-center gap-2 transition-colors cursor-pointer"
              title="رفع ملف إكسل محدث لتطبيق التعديلات على الموقف الصباحي ليوم محدد"
            >
              <Upload className="w-4 h-4" />
              <span>{importingExcel ? 'جاري الرفع...' : 'رفع إكسل محدث'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* موافقات الإجازات صارت في صفحة مدير القسم (الموافقة من المدير أو وكيله) — هنا حالة الإجازات فقط */}
      {leaveApprovalRows.length > 0 && (() => {
        const pendingCount = leaveApprovalRows.filter((r) => !r.approved).length;
        const approvedCount = leaveApprovalRows.length - pendingCount;
        return (
          <div className="no-print rounded-2xl border border-amber-500/30 bg-amber-50 dark:bg-amber-500/5 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-800 dark:text-white">
                  إجازات يوم {selectedDate}: {pendingCount} بانتظار موافقة مدير القسم • {approvedCount} تمت المصادقة عليها
                </div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">الموافقة تتم من صفحة مدير القسم (المدير أو وكيله) وتصل النتيجة لوحدة البصمة تلقائياً</div>
              </div>
            </div>
            {isDeptManager && (
              <a href="/departments/department-followup?tab=leaves"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-black shrink-0">
                فتح موافقات الإجازات في صفحة مدير القسم
              </a>
            )}
          </div>
        );
      })()}

      {/* سرة البطاقات الإحصائية الإجمالية للقسم كاملاً (قابلة للنقر للتصفية المباشرة) */}
      <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12 landscape:grid-cols-6 xl:landscape:grid-cols-12 gap-2.5 sm:gap-3 no-print">
        
        {/* الشعب المنجزة للموقف */}
        <div 
          onClick={() => setActiveViewTab('divisions')}
          className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm text-center cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500 transition-all hover:scale-[1.02]"
          title="عرض ملخص الشعب"
        >
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">اكتمال المواقف</div>
          <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-1">
            {totalStats.submittedCount} / {MORNING_STATUS_DIVISIONS.length}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">شعب أرسلت اليوم</div>
        </div>

        {/* إجمالي كادر القسم المتزامن مع وحدة الجودة */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('all'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'all' && activeViewTab === 'cadre'
              ? 'bg-slate-800 text-white border-amber-500 ring-2 ring-amber-500/30'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
          }`}
          title="عرض كافة كادر القسم (متزامن مع جدول الملاك في وحدة الجودة)"
        >
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الكادر</div>
          <div className={`text-lg font-black mt-1 ${statusFilter === 'all' && activeViewTab === 'cadre' ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
            {totalStats.totalStaff}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">ملاك وحدة الجودة</div>
        </div>

        {/* الحضور الفعلي */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('حضور'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'حضور' && activeViewTab === 'cadre'
              ? 'bg-emerald-500/25 border-emerald-500 ring-2 ring-emerald-500/40'
              : 'bg-emerald-500/10 border-emerald-500/25'
          }`}
          title="تصفية الحاضرين بالقسم"
        >
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">الحضور الفعلي</div>
          <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {totalStats.present}
          </div>
          <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">حاضرون بالقسم</div>
        </div>

        {/* الإجازات الاعتيادية */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('إجازة'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'إجازة' && activeViewTab === 'cadre'
              ? 'bg-amber-500/25 border-amber-500 ring-2 ring-amber-500/40'
              : 'bg-amber-500/10 border-amber-500/25'
          }`}
          title="تصفية الإجازات الاعتيادية"
        >
          <div className="text-xs font-bold text-amber-700 dark:text-amber-300">الإجازات</div>
          <div className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1">
            {totalStats.leave}
          </div>
          <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80 mt-0.5">إجازات رسمية</div>
        </div>

        {/* الإجازات المرضية */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('مرضية'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'مرضية' && activeViewTab === 'cadre'
              ? 'bg-purple-500/25 border-purple-500 ring-2 ring-purple-500/40'
              : 'bg-purple-500/10 border-purple-500/25'
          }`}
          title="تصفية الإجازات المرضية"
        >
          <div className="text-xs font-bold text-purple-700 dark:text-purple-300">المرضيات</div>
          <div className="text-lg font-black text-purple-600 dark:text-purple-400 mt-1">
            {totalStats.sick}
          </div>
          <div className="text-[10px] text-purple-600/80 dark:text-purple-400/80 mt-0.5">إجازة مرضية</div>
        </div>

        {/* الزمنيات */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('زمنية'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'زمنية' && activeViewTab === 'cadre'
              ? 'bg-lime-500/25 border-lime-500 ring-2 ring-lime-500/40'
              : 'bg-lime-500/10 border-lime-500/25'
          }`}
          title="تصفية أذونات الخروج والزمنيات"
        >
          <div className="text-xs font-bold text-lime-700 dark:text-lime-300">الزمنيات</div>
          <div className="text-lg font-black text-lime-600 dark:text-lime-400 mt-1">
            {totalStats.timeOff}
          </div>
          <div className="text-[10px] text-lime-600/80 dark:text-lime-400/80 mt-0.5">زمنية جزئية</div>
        </div>

        {/* الاستراحة */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('استراحة'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'استراحة' && activeViewTab === 'cadre'
              ? 'bg-teal-500/25 border-teal-500 ring-2 ring-teal-500/40'
              : 'bg-teal-500/10 border-teal-500/25'
          }`}
          title="تصفية الاستراحة وبدل المناوبة"
        >
          <div className="text-xs font-bold text-teal-700 dark:text-teal-300">الاستراحة</div>
          <div className="text-lg font-black text-teal-600 dark:text-teal-400 mt-1">
            {totalStats.rest}
          </div>
          <div className="text-[10px] text-teal-600/80 dark:text-teal-400/80 mt-0.5">استراحة / بدل</div>
        </div>

        {/* أمومة */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('أمومة'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'أمومة' && activeViewTab === 'cadre'
              ? 'bg-pink-500/25 border-pink-500 ring-2 ring-pink-500/40'
              : 'bg-pink-500/10 border-pink-500/25'
          }`}
          title="تصفية إجازة الأمومة"
        >
          <div className="text-xs font-bold text-pink-700 dark:text-pink-300">أمومة</div>
          <div className="text-lg font-black text-pink-600 dark:text-pink-400 mt-1">
            {totalStats.maternity}
          </div>
          <div className="text-[10px] text-pink-600/80 dark:text-pink-400/80 mt-0.5">إجازة أمومة</div>
        </div>

        {/* إجازة 5 سنوات */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('إجازة 5 سنوات'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'إجازة 5 سنوات' && activeViewTab === 'cadre'
              ? 'bg-violet-500/25 border-violet-500 ring-2 ring-violet-500/40'
              : 'bg-violet-500/10 border-violet-500/25'
          }`}
          title="تصفية إجازة الخمس سنوات"
        >
          <div className="text-xs font-bold text-violet-700 dark:text-violet-300">إجازة 5 سنوات</div>
          <div className="text-lg font-black text-violet-600 dark:text-violet-400 mt-1">
            {totalStats.fiveYearLeave}
          </div>
          <div className="text-[10px] text-violet-600/80 dark:text-violet-400/80 mt-0.5">إجازة طويلة</div>
        </div>

        {/* عجز طبي */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('عجز طبي'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'عجز طبي' && activeViewTab === 'cadre'
              ? 'bg-orange-500/25 border-orange-500 ring-2 ring-orange-500/40'
              : 'bg-orange-500/10 border-orange-500/25'
          }`}
          title="تصفية العجز الطبي"
        >
          <div className="text-xs font-bold text-orange-700 dark:text-orange-300">عجز طبي</div>
          <div className="text-lg font-black text-orange-600 dark:text-orange-400 mt-1">
            {totalStats.medicalDisability}
          </div>
          <div className="text-[10px] text-orange-600/80 dark:text-orange-400/80 mt-0.5">لجنة طبية</div>
        </div>

        {/* الغيابات */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('غياب'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'غياب' && activeViewTab === 'cadre'
              ? 'bg-red-500/25 border-red-500 ring-2 ring-red-500/40'
              : 'bg-red-500/10 border-red-500/25'
          }`}
          title="تصفية الغيابات غير المعتذرة"
        >
          <div className="text-xs font-bold text-red-700 dark:text-red-300">الغيابات</div>
          <div className="text-lg font-black text-red-600 dark:text-red-400 mt-1">
            {totalStats.absence}
          </div>
          <div className="text-[10px] text-red-600/80 dark:text-red-400/80 mt-0.5">غياب غير معتذر</div>
        </div>

        {/* الإيفادات */}
        <div 
          onClick={() => { setActiveViewTab('cadre'); setStatusFilter('إيفاد'); }}
          className={`p-3 rounded-2xl border shadow-sm text-center cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'إيفاد' && activeViewTab === 'cadre'
              ? 'bg-cyan-500/25 border-cyan-500 ring-2 ring-cyan-500/40'
              : 'bg-cyan-500/10 border-cyan-500/25'
          }`}
          title="تصفية الإيفادات والمهام"
        >
          <div className="text-xs font-bold text-cyan-700 dark:text-cyan-300">الإيفادات</div>
          <div className="text-lg font-black text-cyan-600 dark:text-cyan-400 mt-1">
            {totalStats.missions}
          </div>
          <div className="text-[10px] text-cyan-600/80 dark:text-cyan-400/80 mt-0.5">مهام وإيفادات</div>
        </div>

      </div>

      {/* شريط متابعة إرسال الشعب الـ 10 — مضغوط افتراضياً لظهور الجدول مباشرةً مع إمكانية التوسيع بنقرة */}
      <div className="no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs sm:text-sm font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-amber-500" />
              <span>الشعب الـ 10 ({totalStats.submittedCount} / {MORNING_STATUS_DIVISIONS.length} وصل للبصمة):</span>
            </h3>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition-all cursor-pointer active:scale-95"
              title="تحديث فوري لبيانات الموقف الواردة لوحدة البصمة"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-500' : ''}`} />
              <span>{isRefreshing ? 'جاري المزامنة...' : 'تحديث'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowDivCards((v) => !v)}
            className="px-3 py-1 rounded-xl text-xs font-black bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
          >
            {showDivCards ? 'إخفاء البطاقات التفصيلية ▲' : 'عرض البطاقات التفصيلية للشعب ▼'}
          </button>
        </div>

        {/* شريط سريع ومباشر للشعب الـ 10 (انقر على أي شعبة لتصفية جدولها فوراً) */}
        {!showDivCards && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => { setActiveViewTab('cadre'); setDivisionFilter('all'); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                divisionFilter === 'all' && activeViewTab === 'cadre'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
              }`}
            >
              كل الشعب ({unifiedCadre.length})
            </button>
            {MORNING_STATUS_DIVISIONS.map((div) => {
              const st = getDivisionStatus(div);
              const isSubmitted = !!st;
              const isActive = divisionFilter === div.id && activeViewTab === 'cadre';
              return (
                <button
                  key={div.id}
                  type="button"
                  onClick={() => {
                    setActiveViewTab('cadre');
                    setDivisionFilter(div.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                      : isSubmitted
                      ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 border-emerald-500/35 hover:border-emerald-400'
                      : 'bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                  title={`${orgName(div.id, div.name)} — انقر لعرض كادرها`}
                >
                  <span>{isSubmitted ? '✓' : '⏳'}</span>
                  <span>{div.shortName}</span>
                </button>
              );
            })}
          </div>
        )}

        {showDivCards && (
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 landscape:grid-cols-3 lg:landscape:grid-cols-5 gap-2.5 sm:gap-3">
          {MORNING_STATUS_DIVISIONS.map((div) => {
            const st = getDivisionStatus(div);
            const isSubmitted = !!st;
            const liveDivisionHead = getOfficialDivisionHead(div.id, firestoreUsers);
            const divItems = unifiedCadre.filter(c => c.departmentId === div.id);
            const staffCount = divItems.length;
            const divPresent = divItems.filter(c => c.status === 'حضور').length;
            const divLeavesAll = divItems.filter(c =>
              c.status === 'إجازة' ||
              c.status === 'مرضية' ||
              c.status === 'زمنية' ||
              c.status === 'استراحة' ||
              c.status === 'أمومة' ||
              c.status === 'إجازة 5 سنوات' ||
              c.status === 'عجز طبي' ||
              c.status === 'إيفاد'
            ).length;
            const divAbsence = divItems.filter(c => c.status === 'غياب').length;
            const isSelectedSide = activeSidePanelDept?.id === div.id;

            return (
              <div 
                key={div.id}
                className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                  isSelectedSide
                    ? 'bg-amber-500/10 dark:bg-amber-950/40 border-amber-500 ring-2 ring-amber-500 shadow-md shadow-amber-500/20'
                    : isSubmitted 
                    ? 'bg-white dark:bg-slate-800/90 border-emerald-500/30 shadow-sm hover:border-emerald-500/60'
                    : 'bg-slate-50 dark:bg-slate-900/60 border-amber-500/25 opacity-90 hover:opacity-100'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span 
                      onClick={() => {
                        setActiveViewTab('cadre');
                        setDivisionFilter(div.id);
                      }}
                      className="text-xs font-black text-slate-800 dark:text-white leading-snug cursor-pointer hover:text-amber-500 transition-colors" 
                      title={`${orgName(div.id, div.name)} (انقر للتصفية في جدول الكادر)`}
                    >
                      {orgName(div.id, div.name)}
                    </span>
                    {isSubmitted ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> وارد للبصمة
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" /> بانتظار
                      </span>
                    )}
                  </div>

                  {isSubmitted ? (
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
                      <div className="p-1 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300" title="الحضور الفعلي">
                        ح: {divPresent}
                      </div>
                      <div className="p-1 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300" title="الإجازات / الأمومة / 5 سنوات / عجز طبي / مرضية / زمنية / استراحة / إيفاد">
                        ج: {divLeavesAll}
                      </div>
                      <div className="p-1 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300" title="الغيابات">
                        غ: {divAbsence}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 font-semibold py-1 flex items-center justify-between">
                      <span>كادر الشعبة: {staffCount}</span>
                      <span className="text-amber-600 dark:text-amber-400 font-bold">قيد الانتظار</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  {isSubmitted ? (
                    <div className="space-y-0.5 text-[10px] bg-slate-50/70 dark:bg-slate-900/60 p-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-400">المسؤول:</span>
                        <span className="font-black text-slate-700 dark:text-slate-200 truncate max-w-[110px]" title={liveDivisionHead || st?.submittedBy}>
                          {liveDivisionHead || st?.submittedBy || 'مسؤول الشعبة'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-400">المرسل / المدخل:</span>
                        <span className="font-bold text-slate-600 dark:text-slate-300 truncate max-w-[110px]" title={st?.dataEntryBy || st?.submittedBy}>
                          {st?.dataEntryBy || st?.submittedBy || '—'}
                        </span>
                      </div>
                      {formatTimestampTime(st?.submittedAt) && (
                        <div className="flex items-center justify-between text-[9px] text-slate-400 pt-0.5 border-t border-slate-200/50 dark:border-slate-700/50">
                          <span>التوقيت:</span>
                          <span className="font-mono">{formatTimestampTime(st?.submittedAt)}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[10px] text-amber-600 dark:text-amber-400 font-bold py-0.5 flex items-center justify-between">
                      <span>بانتظار الإرسال</span>
                      <span className="text-[9px] text-slate-400 font-normal">{staffCount} موظف</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1.5 pt-0.5">
                    <span className="text-[10px] text-slate-400 font-bold">
                      {isSubmitted ? `كادر: ${staffCount} (معتمد للبصمة ✓)` : 'غير معتمد'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveSidePanelDept({ id: div.id, name: div.name })}
                        className={`text-xs font-bold px-2.5 py-1 rounded-xl transition-all flex items-center gap-1 shrink-0 cursor-pointer ${
                          isSelectedSide
                            ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                            : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                        }`}
                        title="عرض الموقف في نافذة التبويب الجانبية بصف المكان"
                      >
                        <Eye className="w-3 h-3" />
                        <span>عرض</span>
                      </button>

                      </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* محوّل طريقة العرض: جدول الكادر التفصيلي VS ملخص الشعب */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 dark:border-slate-800 pb-3 no-print">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveViewTab('cadre')}
            className={`flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer ${
              activeViewTab === 'cadre'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>كادر منتسبي القسم التفصيلي</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900/15 dark:bg-black/25">
              {unifiedCadre.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveViewTab('divisions')}
            className={`flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer ${
              activeViewTab === 'divisions'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>ملخص الشعب والوحدات الـ 10</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900/15 dark:bg-black/25">
              {totalStats.submittedCount} / 10
            </span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-slate-400">
          <span>التاريخ المحدد:</span>
          <span className="font-mono text-slate-800 dark:text-white font-black">{selectedDate}</span>
        </div>
      </div>

      {/* ============================================================== */}
      {/* العرض الأول: جدول كادر منتسبي القسم التفصيلي (حسب طلب المستخدم) */}
      {/* ============================================================== */}
      {activeViewTab === 'cadre' && (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-sm space-y-4">
          
          {/* ترويسة الطباعة الرسمية لكادر المنتسبين */}
          <div className="hidden print:block text-center border-b-2 border-slate-900 pb-4 mb-6">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <div>
                <p>جمهورية العراق</p>
                <p>وزارة النفط</p>
                <p>شركة توزيع المنتجات النفطية</p>
              </div>
              <div className="text-center">
                <h2 className="text-base font-black">قسم التنسيق والمتابعة المركزي</h2>
                <p className="text-xs">شعبة الإدارة والحاسبة — وحدة البصمة المركزية</p>
              </div>
              <div className="text-left font-mono">
                <p>التاريخ: {selectedDate}</p>
                <p>إجمالي الكادر: {totalStats.totalStaff}</p>
              </div>
            </div>
            <h1 className="text-lg font-black text-slate-900 mt-2">
              موقف حضور وغياب وإجازات كادر منتسبي قسم التنسيق والمتابعة المركزي ليوم ({selectedDate})
            </h1>
          </div>

          {/* شريط الفلاتر والبحث للكادر (شاشة فقط) */}
          <div className="space-y-3 no-print">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 max-w-2xl">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث باسم الموظف، العنوان الوظيفي، الوحدة، الملاحظات..."
                    className="w-full h-10 pr-10 pl-9 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* قائمة اختيار الشعبة */}
                <select
                  value={divisionFilter}
                  onChange={(e) => setDivisionFilter(e.target.value)}
                  className="h-10 px-3 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500 cursor-pointer w-full sm:w-auto"
                >
                  <option value="all">كافة تشكيلات وشعب القسم ({unifiedCadre.length})</option>
                  {MORNING_STATUS_DIVISIONS.map(d => {
                    const count = unifiedCadre.filter(c => c.departmentId === d.id).length;
                    return (
                      <option key={d.id} value={d.id}>
                        {orgName(d.id, d.name)} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              {(searchQuery || divisionFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 self-end md:self-auto cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>إعادة ضبط الفلاتر</span>
                </button>
              )}
            </div>

            {/* أزرار الفلترة السريعة بالحالة */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-xs font-bold text-slate-400 ml-1">تصفية بحالة الدوام:</span>

              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                الكل ({unifiedCadre.length})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('حضور')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'حضور'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>حاضرون ({totalStats.present})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('إجازة')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'إجازة'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
                }`}
              >
                <Sun className="w-3 h-3" />
                <span>إجازات ({totalStats.leave})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('مرضية')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'مرضية'
                    ? 'bg-purple-600 text-white'
                    : 'bg-purple-500/15 text-purple-700 dark:text-purple-300 hover:bg-purple-500/25'
                }`}
              >
                <Plus className="w-3 h-3" />
                <span>مرضيات ({totalStats.sick})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('زمنية')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'زمنية'
                    ? 'bg-lime-600 text-white'
                    : 'bg-lime-500/15 text-lime-700 dark:text-lime-300 hover:bg-lime-500/25'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>زمنيات ({totalStats.timeOff})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('استراحة')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'استراحة'
                    ? 'bg-teal-600 text-white'
                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 hover:bg-teal-500/25'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>استراحة ({totalStats.rest})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('غياب')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'غياب'
                    ? 'bg-red-600 text-white'
                    : 'bg-red-500/15 text-red-700 dark:text-red-300 hover:bg-red-500/25'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>غيابات ({totalStats.absence})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('إيفاد')}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                  statusFilter === 'إيفاد'
                    ? 'bg-cyan-600 text-white'
                    : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25'
                }`}
              >
                <Plane className="w-3 h-3" />
                <span>إيفادات ({totalStats.missions})</span>
              </button>

              {totalStats.pending > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('بانتظار الإرسال')}
                  className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                    statusFilter === 'بانتظار الإرسال'
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>بانتظار الموقف ({totalStats.pending})</span>
                </button>
              )}
            </div>
          </div>

          {/* جدول كادر المنتسبين الموحد */}
          <div
            className="overflow-x-auto custom-scrollbar rounded-2xl border border-slate-200 dark:border-slate-700"
            tabIndex={0}
            role="region"
            aria-label="جدول كادر المنتسبين الموحد"
          >
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-200 font-black">
                <tr>
                  <th className="p-3 w-10 text-center">ت</th>
                  <th className="p-3 min-w-[180px]">اسم الموظف</th>
                  <th className="p-3 min-w-[150px]">الشعبة / التشكيل</th>
                  <th className="p-3 min-w-[120px]">الوحدة التابعة</th>
                  <th className="p-3 min-w-[130px]">العنوان الوظيفي</th>
                  <th className="p-3 text-center min-w-[70px]">الصفة</th>
                  <th className="p-3 text-center min-w-[140px]">حالة الدوام اليوم</th>
                  <th className="p-3 min-w-[200px]">الملاحظات والتفاصيل</th>
                  <th className="p-3 text-center min-w-[110px] no-print">حالة الموقف</th>
                  <th className="p-3 text-center w-16 no-print">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-bold text-slate-700 dark:text-slate-300">
                {filteredCadre.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-400">
                      لا يوجد موظفون مطابقون لخيارات البحث أو التصفية المحددة
                    </td>
                  </tr>
                ) : (
                  filteredCadre.map((item, idx) => {
                    const isAbsence = item.status === 'غياب';
                    const isLeave = item.status === 'إجازة';
                    const isSick = item.status === 'مرضية';
                    const isTimeOff = item.status === 'زمنية';
                    const isRest = item.status === 'استراحة';
                    const isMission = item.status === 'إيفاد';
                    const isPresent = item.status === 'حضور';
                    const isPending = item.status === 'بانتظار الإرسال';
                    const rowKey = `${item.departmentId}_${item.employeeId}_${idx}`;
                    const isExpanded = expandedCadreKey === rowKey;

                    return (
                      <React.Fragment key={rowKey}>
                        <tr 
                          className={`transition-colors ${
                            isExpanded
                              ? 'bg-amber-100/80 dark:bg-amber-950/50 ring-2 ring-amber-400 font-bold'
                              : isAbsence 
                              ? 'bg-red-50/40 dark:bg-red-950/20 hover:bg-red-50/60' 
                              : isSick 
                              ? 'bg-purple-50/30 dark:bg-purple-950/15 hover:bg-purple-50/50' 
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                          <td className="p-3 font-black text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0 font-bold text-xs">
                                {item.employeeName.charAt(0)}
                              </div>
                              <span>{item.employeeName}</span>
                            </div>
                          </td>
                          <td className="p-3 font-bold text-slate-800 dark:text-slate-200">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600 text-[11px]">
                              {item.departmentShortName}
                            </span>
                          </td>
                          <td className="p-3 text-[11px] text-slate-500 dark:text-slate-400">
                            {item.unit || '—'}
                          </td>
                          <td className="p-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            <div className="flex flex-col gap-0.5">
                              <span>{item.jobTitle || '—'}</span>
                              {item.position && item.position !== 'موظف' && item.position !== item.jobTitle && (
                                <span className="text-[9px] text-amber-600 dark:text-amber-400 font-bold">{item.position}</span>
                              )}
                              {item.fingerprintNumber && (
                                <span className="text-[9px] font-mono text-indigo-600 dark:text-indigo-400">بصمة: #{item.fingerprintNumber}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                              item.employmentType === 'عقد'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300'
                            }`}>
                              {item.employmentType}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            {isPresent && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>حاضر بالقسم</span>
                              </span>
                            )}
                            {(isLeave || isSick) && (
                              <div className="flex flex-col items-center gap-1">
                                {isLeave && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                    <Sun className="w-3.5 h-3.5" />
                                    <span>إجازة رسمية</span>
                                  </span>
                                )}
                                {isSick && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300 dark:border-purple-700">
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>إجازة مرضية</span>
                                  </span>
                                )}
                                {(() => {
                                  const { approval, approved: isApproved } = getLeaveApproval(item);
                                  if (isApproved) {
                                    return (
                                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        <span>مصادق عليها من مدير القسم ✓</span>
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                      <Clock className="w-2.5 h-2.5" />
                                      <span>محالة لمدير القسم</span>
                                    </span>
                                  );
                                })()}
                              </div>
                            )}
                            {isTimeOff && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-lime-100 text-lime-800 dark:bg-lime-950/70 dark:text-lime-300 border border-lime-300 dark:border-lime-700">
                                <Clock className="w-3.5 h-3.5" />
                                <span>زمنية جزئية</span>
                              </span>
                            )}
                            {isRest && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border border-teal-300 dark:border-teal-700">
                                <Clock className="w-3.5 h-3.5" />
                                <span>استراحة</span>
                              </span>
                            )}
                            {isAbsence && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border border-red-300 dark:border-red-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>غياب غير معتذر</span>
                              </span>
                            )}
                            {isMission && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700">
                                <Plane className="w-3.5 h-3.5" />
                                <span>مهمة / إيفاد</span>
                              </span>
                            )}
                            {isPending && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700 border-dashed">
                                <Clock className="w-3 h-3" />
                                <span>بانتظار الإرسال</span>
                              </span>
                            )}
                            {/* شارة لباقي الحالات (أمومة، إجازة 5 سنوات، عجز طبي، منسب خارج القسم، واجب عمل) حتى لا تظهر الخلية فارغة */}
                            {item.status && !['حضور', 'إجازة', 'مرضية', 'زمنية', 'استراحة', 'غياب', 'إيفاد', 'بانتظار الإرسال'].includes(item.status) && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700">
                                <span>{item.status}</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-[11px] leading-relaxed">
                            {item.notes ? (
                              <span className="font-bold text-slate-800 dark:text-slate-200 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                {item.notes}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">—</span>
                            )}
                          </td>
                          <td className="p-3 text-center no-print">
                            {item.isDivisionSubmitted ? (
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800">
                                  معتمد ✓
                                </span>
                                <span className="text-[9px] text-slate-500 dark:text-slate-400 font-bold truncate max-w-[110px]" title={`المسؤول: ${item.submittedBy || 'مسؤول الشعبة'}${item.dataEntryBy ? ` | المرسل / المدخل: ${item.dataEntryBy}` : ''}`}>
                                  {item.submittedBy || 'معتمد'}
                                </span>
                                {item.dataEntryBy && item.dataEntryBy !== item.submittedBy && (
                                  <span className="text-[8px] text-slate-400 truncate max-w-[100px]" title={`المرسل / المدخل: ${item.dataEntryBy}`}>
                                    إرسال: {item.dataEntryBy}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800">
                                قيد الانتظار
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center no-print">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setExpandedCadreKey(prev => prev === rowKey ? null : rowKey)}
                                className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                  isExpanded
                                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-md shadow-amber-500/25 ring-2 ring-amber-300 dark:ring-amber-600'
                                    : 'bg-amber-500/10 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                }`}
                                title={isExpanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل بصف السطر مباشرة'}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* بطاقة التفاصيل المنسدلة بصف السطر مباشرة دون الانتقال لأي مكان آخر */}
                        {isExpanded && (
                          <tr className="bg-gradient-to-r from-amber-500/10 via-amber-50/40 to-amber-500/10 dark:from-amber-950/30 dark:via-slate-900 dark:to-amber-950/30 border-y-2 border-amber-500/40 no-print">
                            <td colSpan={10} className="p-3 sm:p-4">
                              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-500/30 p-4 shadow-xl space-y-3 animate-in fade-in-50 duration-150">
                                {/* الترويسة العلوية لبطاقة الموظف */}
                                <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 font-black text-base shrink-0 shadow-xs">
                                      {item.employeeName.charAt(0)}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                                          {item.employeeName}
                                        </span>
                                        <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${
                                          item.employmentType === 'عقد'
                                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200'
                                            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200'
                                        }`}>
                                          {item.employmentType === 'عقد' ? 'عقد وزاري' : 'ملاك دائم'}
                                        </span>
                                        <span className="text-[10px] px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700">
                                          {item.departmentName}
                                        </span>
                                        {item.unit && (
                                          <span className="text-[10px] px-2.5 py-0.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/20">
                                            {item.unit}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                                        <span>العنوان الوظيفي:</span>
                                        <span className="font-bold text-slate-700 dark:text-slate-200">{item.jobTitle || 'موظف'}</span>
                                        {item.position && (
                                          <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <span>المنصب: <strong className="text-slate-700 dark:text-slate-200">{item.position}</strong></span>
                                          </>
                                        )}
                                        {item.education && (
                                          <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <span>التحصيل: <strong className="text-slate-700 dark:text-slate-200">{item.education}</strong></span>
                                          </>
                                        )}
                                        {item.fingerprintNumber && (
                                          <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <span className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">رقم البصمة: #{item.fingerprintNumber}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="text-xs font-black">
                                      {isPresent && <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> حاضر بالقسم</span>}
                                      {isLeave && <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 flex items-center gap-1.5"><Sun className="w-3.5 h-3.5" /> إجازة رسمية</span>}
                                      {isSick && <span className="px-3 py-1 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> إجازة مرضية</span>}
                                      {isTimeOff && <span className="px-3 py-1 rounded-full bg-lime-100 text-lime-800 dark:bg-lime-950/70 dark:text-lime-300 border border-lime-300 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> زمنية جزئية</span>}
                                      {isRest && <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border border-teal-300 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> استراحة</span>}
                                      {isAbsence && <span className="px-3 py-1 rounded-full bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border border-red-300 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> غياب غير معتذر</span>}
                                      {isMission && <span className="px-3 py-1 rounded-full bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300 border border-cyan-300 flex items-center gap-1.5"><Plane className="w-3.5 h-3.5" /> مهمة / إيفاد</span>}
                                      {isPending && <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 border-dashed flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> بانتظار إرسال الموقف من الشعبة</span>}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setExpandedCadreKey(null)}
                                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 text-slate-400 transition-colors cursor-pointer"
                                      title="إغلاق التفاصيل"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                {/* شبكة البطاقات الثلاث التفصيلية بصف الموظف */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                  {/* تفاصيل دوام وملاحظات الموظف */}
                                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                                    <div className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                      <User className="w-3.5 h-3.5 text-amber-500" />
                                      <span>ملاحظات الموظف المسجلة:</span>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 min-h-[48px] font-semibold flex items-center">
                                      {item.notes ? (
                                        <span className="text-amber-700 dark:text-amber-300 font-bold">{item.notes}</span>
                                      ) : (
                                        <span className="text-slate-400 font-normal">لا توجد ملاحظات مسجلة على دوام هذا الموظف اليوم</span>
                                      )}
                                    </div>
                                  </div>

                                  {/* بيانات المصادقة والإرسال لوحدة البصمة */}
                                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                                    <div className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                                      <span>بيانات إرسال الموقف لوحدة البصمة:</span>
                                    </div>
                                    <div className="space-y-1 text-[11px] p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                                      <div className="flex justify-between items-center">
                                        <span className="text-slate-400">حالة الاعتماد:</span>
                                        <span className={`font-black ${item.isDivisionSubmitted ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}`}>
                                          {item.isDivisionSubmitted ? 'معتمد رسمي ومُرسل ✓' : 'قيد الانتظار'}
                                        </span>
                                      </div>
                                      <div className="flex justify-between items-center">
                                        <span className="text-slate-400">المسؤول:</span>
                                        <span className="font-bold text-slate-800 dark:text-white">
                                          {item.submittedBy || 'مسؤول الشعبة'}
                                        </span>
                                      </div>
                                      <div className="flex justify-between items-center">
                                        <span className="text-slate-400">المرسل / المدخل:</span>
                                        <span className="font-bold text-slate-800 dark:text-white">
                                          {item.dataEntryBy || item.submittedBy || '—'}
                                        </span>
                                      </div>
                                      {item.isDivisionSubmitted && (
                                        <div className="flex justify-between items-center">
                                          <span className="text-slate-400">وقت الإرسال:</span>
                                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                            {formatTimestampTime(item.submittedAt) || '—'}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* إحصائيات شعبة الموظف الإجمالية لليوم */}
                                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                                    <div className="font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between">
                                      <span className="flex items-center gap-1.5">
                                        <Building2 className="w-3.5 h-3.5 text-blue-500" />
                                        <span>موقف شعبة {item.departmentShortName}:</span>
                                      </span>
                                      <span className="text-[10px] text-slate-400 font-mono">
                                        {selectedDate}
                                      </span>
                                    </div>
                                    {(() => {
                                      const divDef = MORNING_STATUS_DIVISIONS.find(d => d.id === item.departmentId);
                                      const divStatus = divDef ? getDivisionStatus(divDef) : (statusesMap[item.departmentId] || getDivisionStatus({ id: item.departmentId }));
                                      const defaultStaff = getDefaultStaffForDepartment(item.departmentId, firestoreUsers);
                                      const total = divStatus?.totalStaff || defaultStaff.length;
                                      const present = divStatus?.presentCount || 0;
                                      const leaves = (divStatus?.leaveCount || 0) + (divStatus?.sickLeaveCount || 0) + (divStatus?.timeOffCount || 0);
                                      const absence = divStatus?.absenceCount || 0;
                                      const missions = divStatus?.missionsCount || 0;

                                      return (
                                        <div className="space-y-1.5">
                                          <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                                            <div className="p-1 rounded bg-slate-200/80 dark:bg-slate-700/80 font-bold">
                                              <div className="text-slate-400 text-[8px]">الكادر</div>
                                              <div className="text-slate-800 dark:text-white font-black">{total}</div>
                                            </div>
                                            <div className="p-1 rounded bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300">
                                              <div className="text-[8px]">حضور</div>
                                              <div className="font-black">{present}</div>
                                            </div>
                                            <div className="p-1 rounded bg-amber-500/10 font-bold text-amber-700 dark:text-amber-300">
                                              <div className="text-[8px]">إجازات</div>
                                              <div className="font-black">{leaves}</div>
                                            </div>
                                            <div className="p-1 rounded bg-red-500/10 font-bold text-red-700 dark:text-red-300">
                                              <div className="text-[8px]">غياب</div>
                                              <div className="font-black">{absence}</div>
                                            </div>
                                          </div>
                                          {divStatus?.generalNotes && (
                                            <div className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-500/10 p-1.5 rounded border border-amber-500/20 truncate" title={divStatus.generalNotes}>
                                              ملاحظات عامة: {divStatus.generalNotes}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>

                                {/* بطاقة مصادقة وموافقة مدير القسم على الإجازة */}
                                {(isLeave || isSick) && (() => {
                                  const { leaveDocId, approval, approved: isApproved } = getLeaveApproval(item);

                                  return (
                                    <div className={`p-3.5 rounded-xl border space-y-2 mt-2 ${isApproved ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800' : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'}`}>
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <ShieldCheck className={`w-5 h-5 ${isApproved ? 'text-emerald-600' : 'text-amber-600'}`} />
                                          <div>
                                            <div className="text-xs font-black text-slate-800 dark:text-white">
                                              موافقة مدير القسم على إجازة ({item.employeeName})
                                            </div>
                                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                              مرسلة تلقائياً من الموقف الصباحي لمدير القسم وترجع الموافقة رسمياً لوحدة البصمة
                                            </div>
                                          </div>
                                        </div>
                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${isApproved ? 'bg-emerald-500 text-white' : 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'}`}>
                                          {isApproved ? 'معتمدة بموافقة مدير القسم ✓' : 'محالة لمدير القسم وبانتظار المصادقة ⏳'}
                                        </span>
                                      </div>

                                      {approval?.directorNotes && (
                                        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                                          توجيه مدير القسم: {approval.directorNotes}
                                        </div>
                                      )}

                                      {isDeptManager && !isApproved && (
                                        <div className="pt-1 flex justify-end">
                                          <a href="/departments/department-followup?tab=leaves"
                                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-black">
                                            الموافقة من صفحة مدير القسم
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
              <tfoot className="bg-slate-100 dark:bg-slate-900/90 font-black text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
                <tr>
                  <td colSpan={2} className="p-3 text-center">
                    إجمالي المنتسبين المعروضين
                  </td>
                  <td colSpan={4} className="p-3 text-xs text-slate-600 dark:text-slate-300">
                    {filteredCadre.length} موظف من أصل {unifiedCadre.length} موظف مسجل بالقسم
                  </td>
                  <td className="p-3 text-center text-xs">
                    حضور: {filteredCadre.filter(c => c.status === 'حضور').length}
                  </td>
                  <td colSpan={3} className="p-3 text-xs text-slate-500 dark:text-slate-400">
                    إجازات ومرضيات: {filteredCadre.filter(c => c.status === 'إجازة' || c.status === 'مرضية').length} | غيابات: {filteredCadre.filter(c => c.status === 'غياب').length}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* توقيعات الطباعة الرسمية */}
          <div className="hidden print:grid grid-cols-3 gap-6 text-center text-xs font-black pt-12 mt-8 border-t border-slate-400">
            <div>
              <p>منظم الموقف</p>
              <p className="mt-8 font-normal">مسؤول وحدة البصمة المركزية</p>
            </div>
            <div>
              <p>تدقيق</p>
              <p className="mt-8 font-normal">مسؤول شعبة الإدارة والحاسبة</p>
            </div>
            <div>
              <p>يعتمد</p>
              <p className="mt-8 font-normal">مدير قسم التنسيق والمتابعة المركزي</p>
            </div>
          </div>

        </div>
      )}

      {/* ============================================================== */}
      {/* العرض الثاني: جدول ملخص شعب وتشكيلات القسم الـ 10 */}
      {/* ============================================================== */}
      {activeViewTab === 'divisions' && (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-sm">
          
          {/* ترويسة الطباعة الرسمية للشعب */}
          <div className="hidden print:block text-center border-b-2 border-slate-900 pb-4 mb-6">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <div>
                <p>جمهورية العراق</p>
                <p>وزارة النفط</p>
                <p>شركة توزيع المنتجات النفطية</p>
              </div>
              <div className="text-center">
                <h2 className="text-base font-black">قسم التنسيق والمتابعة المركزي</h2>
                <p className="text-xs">شعبة الإدارة والحاسبة — وحدة البصمة المركزية</p>
              </div>
              <div className="text-left font-mono">
                <p>التاريخ: {selectedDate}</p>
                <p>الوقت: صباحاً</p>
              </div>
            </div>
            <h1 className="text-lg font-black text-slate-900 mt-2">
              الموقف الصباحي العام لتشكيلات وشعب قسم التنسيق والمتابعة المركزي ليوم ({selectedDate})
            </h1>
          </div>

          <div className="flex items-center justify-between mb-4 no-print">
            <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-500" />
              <span>جدول ملخص الشعب والوحدات الـ 10 ({selectedDate})</span>
            </h3>
            <span className="text-xs font-semibold text-slate-400">
              محدث لحظياً ومربوط بقاعدة بيانات البصمة
            </span>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 font-black">
                <tr>
                  <th className="p-3 w-10 text-center">ت</th>
                  <th className="p-3">الشعبة / التشكيل</th>
                  <th className="p-3 text-center">إجمالي الكادر</th>
                  <th className="p-3 text-center bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">الحضور</th>
                  <th className="p-3 text-center bg-amber-500/10 text-amber-700 dark:text-amber-300">الإجازات</th>
                  <th className="p-3 text-center bg-purple-500/10 text-purple-700 dark:text-purple-300">المرضيات</th>
                  <th className="p-3 text-center bg-lime-500/10 text-lime-700 dark:text-lime-300">الزمنيات</th>
                  <th className="p-3 text-center bg-teal-500/10 text-teal-700 dark:text-teal-300">الاستراحة</th>
                  <th className="p-3 text-center bg-red-500/10 text-red-700 dark:text-red-300">الغيابات</th>
                  <th className="p-3 text-center bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">الإيفادات</th>
                  <th className="p-3">أسماء وتفاصيل الخارجين عن الحضور</th>
                  <th className="p-3 text-center no-print">حالة الموقف</th>
                  <th className="p-3 text-center w-20 no-print">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-bold text-slate-700 dark:text-slate-300">
                {MORNING_STATUS_DIVISIONS.map((div, idx) => {
                  const st = getDivisionStatus(div);
                  const divDefaultStaff = getDefaultStaffForDepartment(div.id, firestoreUsers);
                  const divStaffCount = st?.records && st.records.length > 0 
                    ? Math.max(divDefaultStaff.length, st.records.length) 
                    : divDefaultStaff.length;
                  const notPresent = (st?.records || []).filter(r => r.status !== 'حضور');
                  const isSelectedRow = activeSidePanelDept?.id === div.id;

                  return (
                    <tr 
                      key={div.id} 
                      className={`transition-colors ${
                        isSelectedRow 
                          ? 'bg-amber-100/70 dark:bg-amber-950/40 ring-1 ring-amber-400' 
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="p-3 font-black text-slate-900 dark:text-white">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSidePanelDept({ id: div.id, name: div.name });
                          }}
                          className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors text-right cursor-pointer"
                          title="عرض كادر وموقف هذه الشعبة بالتبويب الجانبي"
                        >
                          {orgName(div.id, div.name)}
                        </button>
                      </td>
                      <td className="p-3 text-center font-black">
                        {divStaffCount}
                      </td>
                      <td className="p-3 text-center font-black text-emerald-600 dark:text-emerald-400">
                        {st ? (() => {
                          const activeRecs = divDefaultStaff.map(def => {
                            const norm = normalizeArabicText(def.employeeName);
                            const rec = st?.records?.find(r => normalizeArabicText(r.employeeName) === norm || r.employeeId === def.employeeId);
                            return rec || { ...def, status: 'حضور' as MorningAttendanceStatus };
                          });
                          return activeRecs.filter(r => r.status === 'حضور').length;
                        })() : '—'}
                      </td>
                      <td className="p-3 text-center font-black text-amber-600 dark:text-amber-400">
                        {st?.leaveCount ?? '—'}
                      </td>
                      <td className="p-3 text-center font-black text-purple-600 dark:text-purple-400">
                        {st?.sickLeaveCount ?? '—'}
                      </td>
                      <td className="p-3 text-center font-black text-lime-600 dark:text-lime-400">
                        {st?.timeOffCount ?? '—'}
                      </td>
                      <td className="p-3 text-center font-black text-teal-600 dark:text-teal-400">
                        {st ? (st.restCount ?? (st.records || []).filter(r => r.status === 'استراحة').length) : '—'}
                      </td>
                      <td className="p-3 text-center font-black text-red-600 dark:text-red-400">
                        {st?.absenceCount ?? '—'}
                      </td>
                      <td className="p-3 text-center font-black text-cyan-600 dark:text-cyan-400">
                        {st?.missionsCount ?? '—'}
                      </td>
                      <td className="p-3 text-[11px] leading-relaxed">
                        {notPresent.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {notPresent.map((np, nIdx) => (
                              <span 
                                key={nIdx} 
                                className={`px-1.5 py-0.5 rounded border text-[10px] ${
                                  np.status === 'غياب'
                                    ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800'
                                    : np.status === 'مرضية'
                                    ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                    : np.status === 'إيفاد'
                                    ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800'
                                    : np.status === 'زمنية'
                                    ? 'bg-lime-50 text-lime-700 dark:bg-lime-950/60 dark:text-lime-300 border-lime-200 dark:border-lime-800'
                                    : np.status === 'استراحة'
                                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                }`}
                              >
                                {np.employeeName} ({np.status}{np.notes ? `: ${np.notes}` : ''})
                              </span>
                            ))}
                          </div>
                        ) : st ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">كافة الكادر حاضرون ✓</span>
                        ) : (
                          <span className="text-slate-400 italic">بانتظار إرسال الشعبة</span>
                        )}
                      </td>
                      <td className="p-3 text-center no-print">
                        {st ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-black">
                              معتمد ✓
                            </span>
                            <span className="text-[9px] font-bold text-slate-700 dark:text-slate-200 truncate max-w-[110px]" title={getOfficialDivisionHead(div.id, firestoreUsers) || st.submittedBy}>
                              المسؤول: {getOfficialDivisionHead(div.id, firestoreUsers) || st.submittedBy || 'مسؤول الشعبة'}
                            </span>
                            {st.dataEntryBy && st.dataEntryBy !== (getOfficialDivisionHead(div.id, firestoreUsers) || st.submittedBy) && (
                              <span className="text-[8px] text-slate-400 truncate max-w-[100px]" title={st.dataEntryBy}>
                                إرسال: {st.dataEntryBy}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-black">
                            قيد الانتظار
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center no-print">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveSidePanelDept({ id: div.id, name: div.name })}
                            className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                            title={`عرض موقف ${div.name} بالتبويب الجانبي بصف الجدول`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-100 dark:bg-slate-900/90 font-black text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
                <tr>
                  <td colSpan={2} className="p-3 text-center">المجموع الكلي لقسم التنسيق والمتابعة المركزي</td>
                  <td className="p-3 text-center">{totalStats.totalStaff}</td>
                  <td className="p-3 text-center text-emerald-600 dark:text-emerald-400">{totalStats.present}</td>
                  <td className="p-3 text-center text-amber-600 dark:text-amber-400">{totalStats.leave}</td>
                  <td className="p-3 text-center text-purple-600 dark:text-purple-400">{totalStats.sick}</td>
                  <td className="p-3 text-center text-lime-600 dark:text-lime-400">{totalStats.timeOff}</td>
                  <td className="p-3 text-center text-teal-600 dark:text-teal-400">{totalStats.rest}</td>
                  <td className="p-3 text-center text-red-600 dark:text-red-400">{totalStats.absence}</td>
                  <td className="p-3 text-center text-cyan-600 dark:text-cyan-400">{totalStats.missions}</td>
                  <td colSpan={3} className="p-3 text-xs text-slate-500 dark:text-slate-400">
                    نسبة الإنجاز: {Math.round((totalStats.submittedCount / MORNING_STATUS_DIVISIONS.length) * 100)}% من تشكيلات القسم
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* توقيعات الطباعة الرسمية */}
          <div className="hidden print:grid grid-cols-3 gap-6 text-center text-xs font-black pt-12 mt-8 border-t border-slate-400">
            <div>
              <p>منظم الموقف</p>
              <p className="mt-8 font-normal">مسؤول وحدة البصمة المركزية</p>
            </div>
            <div>
              <p>تدقيق</p>
              <p className="mt-8 font-normal">مسؤول شعبة الإدارة والحاسبة</p>
            </div>
            <div>
              <p>يعتمد</p>
              <p className="mt-8 font-normal">مدير قسم التنسيق والمتابعة المركزي</p>
            </div>
          </div>

        </div>
      )}

      {/* ============================================================== */}
      {/* نافذة تبويب جانبية متصلة تفاعلية بصف المكان (Side Tab Drawer) */}
      {/* تفتح مباشرة بجانب المكان الذي تم النقر عليه دون القفز للأسفل */}
      {/* ============================================================== */}
      {activeSidePanelDept && currentSideDept && (
        <>
          {/* خلفية شبه شفافة تفاعلية للإغلاق السريع */}
          <div 
            onClick={() => setActiveSidePanelDept(null)}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-[290] transition-opacity duration-200 no-print"
          />

          {/* التبويب الجانبي المتصل (في RTL: مثبت على اليسار ليبقى المحتوى والبطاقات ظاهرة بجانبه على اليمين) */}
          <aside 
            className="fixed inset-y-0 left-0 w-full sm:max-w-xl md:max-w-2xl h-[100dvh] max-h-[100dvh] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl z-[300] flex flex-col animate-in slide-in-from-left duration-200 no-print"
            dir="rtl"
          >
            {/* ترويسة التبويب الجانبي */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border-b border-amber-500/25 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-sm shrink-0">
                    <Sun className="w-5 h-5 animate-spin" style={{ animationDuration: '20s' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        نافذة تبويب بصف المكان 👁️
                      </span>
                      {currentSideDept.isSubmitted ? (
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1 shadow-xs">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          معتمد ومُرسل لوحدة البصمة
                        </span>
                      ) : (
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full font-black bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1 shadow-xs">
                          <Clock className="w-3 h-3 text-amber-600" />
                          بانتظار الإرسال اليومي
                        </span>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white mt-1">
                      {activeSidePanelDept.name}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const printWindow = window.open('', '_blank');
                      if (printWindow) {
                        printWindow.document.write(`
                          <!DOCTYPE html>
                          <html dir="rtl" lang="ar">
                          <head>
                            <title>موقف ${activeSidePanelDept.name} - ${selectedDate}</title>
                            <style>
                              body { font-family: sans-serif; padding: 24px; direction: rtl; text-align: right; }
                              table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
                              th, td { border: 1px solid #999; padding: 6px 10px; text-align: right; }
                              th { background: #f0f0f0; }
                              .header { text-align: center; margin-bottom: 20px; }
                              .stats { display: flex; justify-content: space-around; margin: 15px 0; font-weight: bold; }
                            </style>
                          </head>
                          <body>
                            <div class="header">
                              <h2>جمهورية العراق - وزارة النفط</h2>
                              <h3>شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي</h3>
                              <h4>الموقف الصباحي لشعبة (${activeSidePanelDept.name}) - ليوم (${selectedDate})</h4>
                              <p>المسؤول: ${currentSideDept.submittedBy || 'مسؤول الشعبة'} | المرسل / المدخل: ${currentSideDept.dataEntryBy || '—'}</p>
                            </div>
                            <div class="stats">
                              <span>الكادر الكلي: ${currentSideDept.totalStaff}</span>
                              <span>الحضور: ${currentSideDept.presentCount}</span>
                              <span>الإجازات: ${currentSideDept.leaveCount}</span>
                              <span>المرضيات: ${currentSideDept.sickLeaveCount}</span>
                              <span>الزمنيات: ${currentSideDept.timeOffCount}</span>
                              <span>الاستراحة: ${currentSideDept.restCount}</span>
                              <span>الغيابات: ${currentSideDept.absenceCount}</span>
                              <span>الإيفادات: ${currentSideDept.missionsCount}</span>
                            </div>
                            <table>
                              <thead>
                                <tr>
                                  <th style="width: 30px; text-align: center;">ت</th>
                                  <th>اسم الموظف</th>
                                  <th>الوحدة / العنوان</th>
                                  <th>التعيين</th>
                                  <th style="text-align: center;">الحالة</th>
                                  <th>الملاحظات</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${currentSideDept.staffRecords.map((r, i) => `
                                  <tr>
                                    <td style="text-align: center;">${i + 1}</td>
                                    <td><strong>${r.employeeName}</strong></td>
                                    <td>${r.unit || r.jobTitle || '—'}</td>
                                    <td>${r.employmentType || 'ملاك'}</td>
                                    <td style="text-align: center;">${r.status}</td>
                                    <td>${r.notes || '—'}</td>
                                  </tr>
                                `).join('')}
                              </tbody>
                            </table>
                            ${currentSideDept.generalNotes ? `<div style="margin-top: 15px;"><p><strong>ملاحظات عامة:</strong> ${currentSideDept.generalNotes}</p></div>` : ''}
                            <script>
                              window.onload = function() { window.print(); }
                            </script>
                          </body>
                          </html>
                        `);
                        printWindow.document.close();
                      }
                    }}
                    className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shadow-xs cursor-pointer"
                    title="طباعة موقف هذه الشعبة A4"
                  >
                    <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  </button>

                  {(() => {
                    const matchedDiv = MORNING_STATUS_DIVISIONS.find(d => d.id === activeSidePanelDept.id);
                    if (!matchedDiv?.path) return null;
                    return (
                      <a
                        href={`${matchedDiv.path}?tab=morning_status`}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-cyan-600/20 transition-all cursor-pointer"
                        title="الانتقال إلى صفحة الشعبة لإدخال أو تعديل الموقف الصباحي"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>إدخال / تعديل الموقف</span>
                      </a>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => setActiveSidePanelDept(null)}
                    className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 text-slate-500 transition-colors shadow-xs cursor-pointer"
                    title="إغلاق التبويب الجانبي"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* بيانات الإرسال والتدقيق الدقيقة */}
              {currentSideDept.isSubmitted && (
                <div className="mt-3 p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-[11px] grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-slate-400 font-normal">المسؤول:</span>{' '}
                    <span className="font-black text-slate-800 dark:text-white">
                      {currentSideDept.submittedBy || 'مسؤول الشعبة'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-normal">المرسل / المدخل:</span>{' '}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {currentSideDept.dataEntryBy || currentSideDept.submittedBy || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-normal">توقيت الإرسال:</span>{' '}
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      {formatTimestampTime(currentSideDept.submittedAt) || 'اليوم'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* شريط الإحصائيات الفورية للشعبة */}
            <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
                <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">الكادر</div>
                  <div className="text-sm font-black text-slate-800 dark:text-white">{currentSideDept.totalStaff}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">حضور</div>
                  <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">{currentSideDept.presentCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25">
                  <div className="text-[10px] text-amber-700 dark:text-amber-300 font-bold">إجازة</div>
                  <div className="text-sm font-black text-amber-600 dark:text-amber-400">{currentSideDept.leaveCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-pink-500/10 border border-pink-500/25">
                  <div className="text-[10px] text-pink-700 dark:text-pink-300 font-bold">أمومة</div>
                  <div className="text-sm font-black text-pink-600 dark:text-pink-400">{currentSideDept.maternityCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25">
                  <div className="text-[10px] text-indigo-700 dark:text-indigo-300 font-bold">5 سنوات</div>
                  <div className="text-sm font-black text-indigo-600 dark:text-indigo-400">{currentSideDept.fiveYearLeaveCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-orange-500/10 border border-orange-500/25">
                  <div className="text-[10px] text-orange-700 dark:text-orange-300 font-bold">عجز طبي</div>
                  <div className="text-sm font-black text-orange-600 dark:text-orange-400">{currentSideDept.medicalDisabilityCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-purple-500/10 border border-purple-500/25">
                  <div className="text-[10px] text-purple-700 dark:text-purple-300 font-bold">مرضية</div>
                  <div className="text-sm font-black text-purple-600 dark:text-purple-400">{currentSideDept.sickLeaveCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-lime-500/10 border border-lime-500/25">
                  <div className="text-[10px] text-lime-700 dark:text-lime-300 font-bold">زمنية</div>
                  <div className="text-sm font-black text-lime-600 dark:text-lime-400">{currentSideDept.timeOffCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-teal-500/10 border border-teal-500/25">
                  <div className="text-[10px] text-teal-700 dark:text-teal-300 font-bold">استراحة</div>
                  <div className="text-sm font-black text-teal-600 dark:text-teal-400">{currentSideDept.restCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/25">
                  <div className="text-[10px] text-red-700 dark:text-red-300 font-bold">غياب</div>
                  <div className="text-sm font-black text-red-600 dark:text-red-400">{currentSideDept.absenceCount}</div>
                </div>
                <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25">
                  <div className="text-[10px] text-cyan-700 dark:text-cyan-300 font-bold">إيفاد</div>
                  <div className="text-sm font-black text-cyan-600 dark:text-cyan-400">{currentSideDept.missionsCount}</div>
                </div>
              </div>
            </div>

            {/* شريط البحث السريع في كادر الشعبة */}
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={sidePanelSearch}
                  onChange={e => setSidePanelSearch(e.target.value)}
                  placeholder="بحث باسم الموظف، العنوان، الوحدة، أو الحالة..."
                  className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-1.5 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                />
                {sidePanelSearch && (
                  <button
                    onClick={() => setSidePanelSearch('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* قائمة كادر الشعبة ومواقفهم التفصيلية */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
              {filteredSideStaff.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs font-bold">
                  لا توجد نتائج مطابقة لبحثك في كادر هذه الشعبة
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredSideStaff.map((rec, idx) => {
                    const isHighlighted = activeSidePanelDept.highlightStaffName && 
                      (rec.employeeName.includes(activeSidePanelDept.highlightStaffName) || 
                       activeSidePanelDept.highlightStaffName.includes(rec.employeeName));

                    return (
                      <div
                        key={rec.employeeId || idx}
                        className={`py-2.5 px-3 rounded-xl transition-all flex items-start justify-between gap-3 ${
                          isHighlighted
                            ? 'bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 ring-2 ring-amber-400'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="text-[11px] font-mono text-slate-400 shrink-0 mt-0.5">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black text-slate-900 dark:text-white">
                                {rec.employeeName}
                              </span>
                              {isHighlighted && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 font-black">
                                  تم النقر عليه
                                </span>
                              )}
                              {rec.employmentType && (
                                <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold border ${
                                  rec.employmentType === 'عقد'
                                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200'
                                }`}>
                                  {rec.employmentType}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5 truncate">
                              <span>{rec.jobTitle || 'موظف'}</span>
                              {rec.unit && (
                                <>
                                  <span>•</span>
                                  <span className="text-amber-600 dark:text-amber-400 font-semibold">{rec.unit}</span>
                                </>
                              )}
                            </div>
                            {rec.notes && (
                              <div className="text-[10px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded-md mt-1 inline-block border border-slate-200 dark:border-slate-700">
                                📝 {rec.notes}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* شارة الحالة الملونة */}
                        <div className="shrink-0">
                          <span className={`text-[11px] font-black px-2.5 py-1 rounded-xl border flex items-center gap-1 shadow-2xs ${
                            rec.status === 'حضور'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                              : rec.status === 'إجازة'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                              : rec.status === 'أمومة'
                              ? 'bg-pink-50 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300 border-pink-300 dark:border-pink-700'
                              : rec.status === 'إجازة 5 سنوات'
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                              : rec.status === 'عجز طبي'
                              ? 'bg-orange-50 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300 border-orange-300 dark:border-orange-700'
                              : rec.status === 'مرضية'
                              ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300 dark:border-purple-700'
                               : rec.status === 'زمنية'
                              ? 'bg-lime-50 text-lime-700 dark:bg-lime-950/70 dark:text-lime-300 border-lime-300 dark:border-lime-700'
                              : rec.status === 'استراحة'
                              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300 border-teal-300 dark:border-teal-700'
                              : rec.status === 'غياب'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-300 border-red-300 dark:border-red-700'
                              : 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700'
                          }`}>
                            <span>{rec.status === 'حضور' ? '🟢' : rec.status === 'إجازة' ? '🟡' : rec.status === 'أمومة' ? '🌸' : rec.status === 'إجازة 5 سنوات' ? '📅' : rec.status === 'عجز طبي' ? '🩺' : rec.status === 'مرضية' ? '🟣' : rec.status === 'زمنية' ? '🔵' : rec.status === 'استراحة' ? '🌿' : rec.status === 'غياب' ? '🔴' : '🩵'}</span>
                            <span>{rec.status}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ملاحظات عامة إن وجدت */}
              {currentSideDept.generalNotes && (
                <div className="mt-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                  <span className="font-bold text-slate-500 dark:text-slate-400 block mb-1">
                    📌 ملاحظات الشعبة العامة المرفقة مع الموقف:
                  </span>
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed font-semibold">
                    {currentSideDept.generalNotes}
                  </p>
                </div>
              )}
            </div>

            {/* شريط الإجراءات السفلي للتبويب الجانبي */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-slate-400 font-bold">
                {currentSideDept.staffRecords.length} موظف مسجل
              </span>

              <div className="flex items-center gap-2">

                <button
                  type="button"
                  onClick={() => setActiveSidePanelDept(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer"
                >
                  إغلاق التبويب
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

    </div>
  );
}
