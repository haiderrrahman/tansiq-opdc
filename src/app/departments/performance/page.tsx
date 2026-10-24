"use client";

import React, { Suspense, useEffect, useMemo, useState, useRef } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { db, auth } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, getDocs, writeBatch, where } from 'firebase/firestore';
import { Archive, Briefcase,  BarChart3, ClipboardCheck, Download, Home, Plus, Trash2, TrendingUp, Users, UserPlus, FolderOpen, Award, FileBadge, GraduationCap, X, CheckCircle, UploadCloud, Send, Mail, PenTool, ClipboardList, BookOpen, Network, Table2, Upload, FileDown, ShieldCheck, Activity, Clock, Sun } from 'lucide-react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import ArchivesTab from '@/app/departments/logistics/components/ArchivesTab';
import OrgChart from '@/components/OrgChart';
import StaffTable from '@/components/StaffTable';
import DivisionHeadsEvaluationTab from '@/components/DivisionHeadsEvaluationTab';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';
import DepartmentActivityLogsTab from '@/components/DepartmentActivityLogsTab';
import DepartmentStaffCommitteesTab from '@/components/DepartmentStaffCommitteesTab';
import { STAFF_DATA } from '@/lib/staffData';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import { logActivity } from '@/lib/activityLog';
import DivisionMorningStatusSection from '@/components/DivisionMorningStatusSection';
import { 
  isSupervisoryRole, 
  isProgrammerRole,
  isExternalEntityUser,
  isCoordinationDepartment,
  isCoordinationStaff
} from '@/lib/departments';
import { isNameMatch, normalizeArabic, cleanPersonName } from '@/lib/syncEngine';

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const scoreLevel = (score: number) => score >= 90 ? 'ممتاز' : score >= 80 ? 'جيد جداً' : score >= 70 ? 'جيد' : score >= 60 ? 'متوسط' : 'يحتاج متابعة';
const csvEscape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const SPSS_FIELDS: XlsxField[] = [
  { name: 'fileName', label: 'اسم ملف SPSS', aliases: ['الملف', 'اسم الملف'] },
  { name: 'variableName', label: 'اسم المتغير (Code)', aliases: ['المتغير', 'كود المتغير'] },
  { name: 'variableLabel', label: 'وصف المتغير (Label)', aliases: ['الوصف', 'وصف المتغير'] },
  { name: 'department', label: 'الشعبة / الوحدة', aliases: ['الشعبة', 'الوحدة', 'القسم'] },
  { name: 'month', label: 'الشهر', aliases: ['الشهر'] },
  { name: 'sampleSize', label: 'حجم العينة N', type: 'number', total: true, aliases: ['العينة', 'حجم العينة'] },
  { name: 'mean', label: 'المتوسط الحسابي Mean', type: 'number', aliases: ['المتوسط', 'Mean'] },
  { name: 'stdDev', label: 'الانحراف المعياري Std. Dev', type: 'number', aliases: ['الانحراف', 'StdDev'] },
  { name: 'score', label: 'الدرجة المئوية 0-100', type: 'number', aliases: ['الدرجة', 'النسبة'] },
  { name: 'notes', label: 'ملاحظات وتفسير إحصائي', aliases: ['الملاحظات', 'ملاحظات'] },
];

const QUALITY_FIELDS: XlsxField[] = [
  { name: 'indicator', label: 'اسم المؤشر', aliases: ['المؤشر', 'اسم المؤشر'] },
  { name: 'department', label: 'الشعبة المعنية', aliases: ['الشعبة', 'القسم', 'الجهة'] },
  { name: 'month', label: 'الشهر / الربع', aliases: ['الشهر', 'الفترة'] },
  { name: 'target', label: 'المستهدف Target', type: 'number', aliases: ['المستهدف', 'Target'] },
  { name: 'achieved', label: 'المتحقق Achieved', type: 'number', aliases: ['المتحقق', 'المتحقق الفعلي'] },
  { name: 'weight', label: 'وزن المؤشر %', type: 'number', total: true, aliases: ['الوزن', 'وزن المؤشر'] },
  { name: 'score', label: 'درجة التقييم 0-100', type: 'number', aliases: ['الدرجة', 'التقييم'] },
  { name: 'qualityNotes', label: 'ملاحظات الجودة والتحسين', aliases: ['الملاحظات', 'ملاحظات'] },
];

const calculateStaffRosterCount = (dbUsers: any[]) => {
  if (!Array.isArray(dbUsers) || dbUsers.length === 0) return 74;
  const matchedFirestoreDocIds = new Set<string>();
  const seenKeys = new Set<string>();
  let totalCount = 0;

  for (const official of STAFF_DATA) {
    const offKey = normalizeArabic(cleanPersonName(official.name));
    if (offKey && seenKeys.has(offKey)) continue;

    const matched = dbUsers.find((fu: any) => {
      if (!fu || matchedFirestoreDocIds.has(fu.id)) return false;
      if (fu.username === official.id) return true;
      return isNameMatch(fu.name || fu.displayName || '', official.name);
    });
    if (offKey) seenKeys.add(offKey);

    if (matched) {
      matchedFirestoreDocIds.add(matched.id);
      const mKey = normalizeArabic(cleanPersonName(matched.name || matched.displayName || ''));
      if (mKey) seenKeys.add(mKey);
    }
    totalCount++;
  }

  for (const fu of dbUsers) {
    if (!matchedFirestoreDocIds.has(fu.id)) {
      const key = normalizeArabic(cleanPersonName(fu.name || fu.displayName || ''));
      if (key && seenKeys.has(key)) {
        matchedFirestoreDocIds.add(fu.id);
        continue;
      }
      const isExternal = fu.isExternalEntity === true || fu.accountType === 'external' || isExternalEntityUser(fu);
      const isCoord = !isExternal && (
        fu.accountType === 'internal' || 
        isCoordinationDepartment(fu.department || fu.workplace) || 
        isCoordinationStaff(fu)
      );
      if (isCoord) {
        if (key) seenKeys.add(key);
        matchedFirestoreDocIds.add(fu.id);
        totalCount++;
      }
    }
  }
  return totalCount >= 74 ? totalCount : 74;
};

const calculateActiveStaffCount = (dbUsers: any[]) => {
  if (!Array.isArray(dbUsers) || dbUsers.length === 0) return 71;
  const matchedFirestoreDocIds = new Set<string>();
  const seenKeys = new Set<string>();
  let activeCount = 0;

  for (const official of STAFF_DATA) {
    const offKey = normalizeArabic(cleanPersonName(official.name));
    if (offKey && seenKeys.has(offKey)) continue;

    const matched = dbUsers.find((fu: any) => {
      if (!fu || matchedFirestoreDocIds.has(fu.id)) return false;
      if (fu.username === official.id) return true;
      return isNameMatch(fu.name || fu.displayName || '', official.name);
    });
    if (offKey) seenKeys.add(offKey);

    if (matched) {
      matchedFirestoreDocIds.add(matched.id);
      const mKey = normalizeArabic(cleanPersonName(matched.name || matched.displayName || ''));
      if (mKey) seenKeys.add(mKey);
      const isOutOfCadre = (matched as any).isActive === false || 
        ['متقاعد', 'منقول', 'منفصل', 'مستقيل', 'إنهاء خدمة', 'مفصول'].includes((matched as any).employmentStatus);
      if (!isOutOfCadre) activeCount++;
    } else {
      activeCount++;
    }
  }

  for (const fu of dbUsers) {
    if (!matchedFirestoreDocIds.has(fu.id)) {
      const key = normalizeArabic(cleanPersonName(fu.name || fu.displayName || ''));
      if (key && seenKeys.has(key)) {
        matchedFirestoreDocIds.add(fu.id);
        continue;
      }
      const isExternal = fu.isExternalEntity === true || fu.accountType === 'external' || isExternalEntityUser(fu);
      const isCoord = !isExternal && (
        fu.accountType === 'internal' || 
        isCoordinationDepartment(fu.department || fu.workplace) || 
        isCoordinationStaff(fu)
      );
      const isOutOfCadre = fu.isActive === false || 
        ['متقاعد', 'منقول', 'منفصل', 'مستقيل', 'إنهاء خدمة', 'مفصول'].includes(fu.employmentStatus);
      if (isCoord && !isOutOfCadre) {
        if (key) seenKeys.add(key);
        matchedFirestoreDocIds.add(fu.id);
        activeCount++;
      }
    }
  }
  return activeCount > 0 ? activeCount : 71;
};

function PerformanceContent() {
  const { user, loading, profile } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [spssRows, setSpssRows] = useState<any[]>([]);
  const [qualityRows, setQualityRows] = useState<any[]>([]);
  const spssFileRef = useRef<HTMLInputElement>(null);
  const qualityFileRef = useRef<HTMLInputElement>(null);
  const [perfArchiveTab, setPerfArchiveTab] = useState<'incoming' | 'outgoing'>('incoming');

  const [counts, setCounts] = useState(() => {
    let initialStaff = 74;
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('opdc_staff_cache');
        localStorage.removeItem('opdc_staff_cache_v2');
        localStorage.removeItem('opdc_staff_cache_v3');
        const cached = localStorage.getItem('opdc_staff_cache_v4');
        if (cached) {
          const parsed = JSON.parse(cached);
          const list = Array.isArray(parsed) ? parsed : parsed?.users;
          if (Array.isArray(list) && list.length >= 74) {
            initialStaff = calculateStaffRosterCount(list);
          }
        }
      } catch (e) {}
    }
    return {
      staff: initialStaff,
      committees: 0,
      courses: 0,
      bonuses: 0,
      headsEvaluations: 0,
      staffEvalCopies: 0,
      archive: 0,
      staffMail: 0,
      staffEvaluations: 0,
      staffActivity: 0,
      stationery: 0,
    };
  });

  useEffect(() => { const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t); const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark'); window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h); }, []);
  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'performance_spss_files'), orderBy('timestamp', 'desc')), s => setSpssRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setSpssRows([]));
    const u2 = onSnapshot(query(collection(db, 'performance_quality_evaluations'), orderBy('timestamp', 'desc')), s => setQualityRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setQualityRows([]));
    
    // 1. الموظفين (الملاك الرسمي المعتمد 74 سجلاً)
    const syncStaffCountFallback = async () => {
      try {
        let dbUsers: any[] = [];
        const cached = localStorage.getItem('opdc_staff_cache_v4');
        if (cached) {
          const parsed = JSON.parse(cached);
          dbUsers = Array.isArray(parsed) ? parsed : parsed?.users;
        } else if (auth.currentUser) {
          const token = await auth.currentUser.getIdToken();
          const res = await fetch('/api/staff/sync', { headers: { Authorization: `Bearer ${token}` } });
          const d = await res.json().catch(() => null);
          if (d?.users && Array.isArray(d.users)) {
            dbUsers = d.users;
            try { 
              if (d.users.length >= 74) {
                localStorage.setItem('opdc_staff_cache_v4', JSON.stringify(d.users)); 
              }
            } catch (e) {}
          }
        }
        if (Array.isArray(dbUsers) && dbUsers.length >= 74) {
          const count = calculateStaffRosterCount(dbUsers);
          setCounts(prev => ({ ...prev, staff: count }));
        }
      } catch (e) {}
    };

    const handleCacheUpdated = () => {
      try {
        const cached = localStorage.getItem('opdc_staff_cache_v4');
        if (cached) {
          const parsed = JSON.parse(cached);
          const list = Array.isArray(parsed) ? parsed : parsed?.users;
          if (Array.isArray(list) && list.length >= 74) {
            setCounts(prev => ({ ...prev, staff: calculateStaffRosterCount(list) }));
          }
        }
      } catch (e) {}
    };
    window.addEventListener('opdc_staff_cache_updated', handleCacheUpdated);

    const uStaff = onSnapshot(collection(db, 'users_login'), (s) => {
      const dbUsers: any[] = s.docs.map(d => ({ id: d.id, ...d.data() }));
      if (s.metadata.fromCache && dbUsers.length < 74) {
        return; // تجاهل كاش المتصفح الناقص
      }
      if (dbUsers.length >= 74) {
        try { localStorage.setItem('opdc_staff_cache_v4', JSON.stringify(dbUsers)); } catch (e) {}
      }
      const rosterCount = calculateStaffRosterCount(dbUsers);
      setCounts(prev => ({ ...prev, staff: rosterCount }));
    }, () => {
      syncStaffCountFallback();
    });

    // 2. لجان موظفي القسم
    const uCommittees = onSnapshot(collection(db, 'department_staff_committees'), (s) => {
      setCounts(prev => ({ ...prev, committees: s.size }));
    }, () => {});

    // 3. الدورات والعلاوات
    const uRecords = onSnapshot(collection(db, 'central_employee_records'), (s) => {
      let cCourses = 0;
      let cBonuses = 0;
      s.docs.forEach(d => {
        const data = d.data();
        if (data.type === 'course' || data.type === 'courses') cCourses++;
        else if (data.type === 'bonus' || data.type === 'title_change' || data.type === 'bonuses_title') cBonuses++;
      });
      setCounts(prev => ({ ...prev, courses: cCourses, bonuses: cBonuses }));
    }, () => {});

    // 4. تقييم مسؤولي الشعب
    const uHeads = onSnapshot(collection(db, 'division_heads_evaluations'), (s) => {
      setCounts(prev => ({ ...prev, headsEvaluations: s.size }));
    }, () => {});

    // 5. نسخ تقييمات موظفي الشعب والتقييمات الخاصة بالوحدة
    const uStaffEvals = onSnapshot(collection(db, 'division_staff_evaluations'), (s) => {
      let unitCount = 0;
      s.docs.forEach(d => {
        const dName = d.data().departmentName || '';
        if (dName.includes('تقييم الأداء') || dName.includes('الجودة')) unitCount++;
      });
      setCounts(prev => ({ ...prev, staffEvalCopies: s.size, staffEvaluations: unitCount }));
    }, () => {});

    // 6. البريد المحال لكادر الوحدة
    const uMail = onSnapshot(collection(db, 'admin_mail'), (s) => {
      let myStaffMail = 0;
      s.docs.forEach(d => {
        const data = d.data();
        const dept = data.targetEmployeeDepartment || data.targetDepartment || '';
        if (dept.includes('تقييم الأداء') || dept.includes('الجودة')) myStaffMail++;
      });
      setCounts(prev => ({ ...prev, staffMail: myStaffMail }));
    }, () => {});

    // 7. الأرشيف (الوارد والصادر)
    const uIncoming = onSnapshot(collection(db, 'performance_incoming_mail'), (sIn) => {
      setCounts(prev => ({ ...prev, archive: sIn.size }));
    }, () => {});

    // 8. سجل الحركات
    const uActivity = onSnapshot(collection(db, 'activity_logs'), (s) => {
      setCounts(prev => ({ ...prev, staffActivity: s.size }));
    }, () => {});

    // 9. الاحتياجات
    const uStationery = onSnapshot(collection(db, 'admin_broadcasts'), (s) => {
      let myStat = 0;
      s.docs.forEach(d => {
        const dName = d.data().department || d.data().departmentName || '';
        if (dName.includes('تقييم الأداء') || dName.includes('الجودة')) myStat++;
      });
      setCounts(prev => ({ ...prev, stationery: myStat }));
    }, () => {});

    return () => { 
      window.removeEventListener('opdc_staff_cache_updated', handleCacheUpdated);
      u1(); u2(); 
      uStaff(); uCommittees(); uRecords(); uHeads(); uStaffEvals(); uMail(); uIncoming(); uActivity(); uStationery();
    };
  }, [user]);

  const effectiveUser = profile || user || {};
  const isInternal = effectiveUser?.accountType !== 'external';
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager'].includes(effectiveUser?.role) || isSupervisoryRole(effectiveUser?.role);
  const isSupervisory = isSupervisoryRole(effectiveUser?.role) || ['branch_manager', 'deputy_branch_manager', 'unit_manager', 'deputy_unit_manager'].includes(effectiveUser?.role);
  const isUnitManager = [
    'unit_manager', 'deputy_unit_manager', 
    'مسؤول وحدة', 'وكيل مسؤول وحدة', 'وكيل وحدة'
  ].includes(effectiveUser?.role);
  const isAdmin = effectiveUser?.role === 'admin';
  const isProgrammer = isProgrammerRole(effectiveUser);
  const isOhood = Boolean(
    effectiveUser?.name?.includes('عهود') ||
    user?.name?.includes('عهود') ||
    effectiveUser?.username?.includes('ohoud') ||
    effectiveUser?.username?.includes('ohood')
  );
  const canEdit = isLeadership || effectiveUser?.permissions?.performance_spss === 'edit';
  const canViewTab = (key: string) => {
    if (isLeadership) return true;
    const p = effectiveUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };
  const canEditTab = (key: string) => {
    if (isLeadership || effectiveUser?.isProgrammer) return true;
    const p = effectiveUser?.permissions?.[key];
    return p === 'edit';
  };
  const isQualityStaff = Boolean(
    effectiveUser?.department?.includes('جودة') ||
    effectiveUser?.department?.includes('تقييم الأداء') ||
    effectiveUser?.department?.includes('تقييم الاداء') ||
    effectiveUser?.department?.includes('تقييم')
  );
  const canEditStaffDirectory = isLeadership || 
    isQualityStaff || 
    isOhood ||
    canEditTab('performance_staff_directory') || 
    canEditTab('staff') || 
    canEditTab('fp_staff_table') || 
    canEditTab('staff_table') ||
    effectiveUser?.permissions?.performance_staff_directory === 'edit' ||
    effectiveUser?.permissions?.fp_staff_table === 'edit' ||
    effectiveUser?.permissions?.staff_table === 'edit' ||
    effectiveUser?.permissions?.staff === 'edit';
  const canEditOrgChart = isLeadership || 
    isSupervisory ||
    isUnitManager ||
    isQualityStaff ||
    isOhood ||
    effectiveUser?.isProgrammer === true ||
    canEditTab('performance_org_chart') || 
    canEditTab('performance_spss') || 
    canEditTab('performance_quality') ||
    canEditTab('performance_staff_directory');

  const tabPermMap: Record<string, string> = {
    org_chart: 'performance_org_chart',
    staff_directory: 'performance_staff_directory',
    division_heads_evaluations: 'performance_division_heads_evaluations',
    staff_evaluation_copies: 'performance_division_heads_evaluations',
    spss: 'performance_spss_file',
    quality: 'performance_quality',
    committees: 'performance_committees',
    courses: 'performance_courses',
    bonuses_title: 'performance_bonuses',
    stationery: 'performance_stationery',
    instructions_circulars: 'performance_instructions_circulars',
    forms: 'performance_forms',
  };

  let unauthorizedTab = false;
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log'].includes(activeTab) && !isSupervisory) {
    unauthorizedTab = true;
  }
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'archive'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }
  if (activeTab === 'archive' && !canViewTab('performance_archive') && !canViewTab('performance_incoming_mail') && !canViewTab('performance_outgoing_mail')) {
    unauthorizedTab = true;
  }

  const hasAnyUnit = isLeadership || canViewTab('performance_org_chart') || canViewTab('performance_staff_directory') || canViewTab('performance_spss_file') || canViewTab('performance_quality') || canViewTab('performance_committees') || canViewTab('performance_courses') || canViewTab('performance_bonuses') || canViewTab('performance_division_heads_evaluations');

  const avgQuality = useMemo(() => qualityRows.length ? Math.round(qualityRows.reduce((a, r) => a + num(r.score), 0) / qualityRows.length) : 0, [qualityRows]);
  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin"></div>
            <p className="text-gray-400 font-medium text-sm">جاري تحميل بيانات الوحدة...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const handleDownloadBlankTemplate = async (type: 'spss' | 'quality') => {
    try {
      if (type === 'spss') {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_SPSS',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / ملف متغيرات SPSS',
          fields: SPSS_FIELDS,
        });
      } else {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_تقييم_الأداء_والجودة',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / مؤشرات تقييم الأداء والجودة',
          fields: QUALITY_FIELDS,
        });
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  const handleImportExcel = async (file: File, type: 'spss' | 'quality') => {
    try {
      const cleanStr = (s: any) => String(s || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');

      if (type === 'spss') {
        const items = await parseExcelFileForFields(file, SPSS_FIELDS);
        if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

        const snap = await getDocs(collection(db, 'performance_spss_files'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        let updatedCount = 0;
        let addedCount = 0;
        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const item of items) {
          const impMonth = item.month || new Date().toISOString().slice(0, 7);
          const impDept = cleanStr(item.department);
          const impVar = cleanStr(item.variableName);

          const matched = existingList.find(e => 
            e.data.month === impMonth && 
            cleanStr(e.data.department) === impDept && 
            cleanStr(e.data.variableName) === impVar
          );

          const payload = {
            fileName: item.fileName || 'SPSS_Import',
            variableName: item.variableName || '',
            variableLabel: item.variableLabel || '',
            department: item.department || '',
            month: impMonth,
            sampleSize: num(item.sampleSize),
            mean: num(item.mean),
            stdDev: num(item.stdDev),
            score: num(item.score),
            notes: item.notes || '',
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            updatedCount++;
            opCount++;
          } else {
            const newRef = doc(collection(db, 'performance_spss_files'));
            batch.set(newRef, {
              ...payload,
              createdBy: user?.uid,
              userName: profile?.name || user?.email || 'مستخدم',
              timestamp: serverTimestamp(),
            });
            addedCount++;
            opCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) batchList.push(batch.commit());
        await Promise.all(batchList);

        await logActivity(
          profile || user,
          'استيراد إكسل SPSS',
          `تم استيراد ومعالجة ملف إكسل SPSS (${file.name}): تم تحديث (${updatedCount}) وإضافة (${addedCount}) متغير`,
          { fileName: file.name, hasAttachment: true, attachmentName: file.name, updatedCount, addedCount, category: 'excel' }
        );

        globalShowAlert(`اكتملت مزامنة بيانات SPSS بنجاح:\n• تم تحديث ${updatedCount} متغير\n• تم إضافة ${addedCount} متغير جديد فقط دون تكرار`, 'success');

      } else {
        const items = await parseExcelFileForFields(file, QUALITY_FIELDS);
        if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

        const snap = await getDocs(collection(db, 'performance_quality_evaluations'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        let updatedCount = 0;
        let addedCount = 0;
        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const item of items) {
          const impMonth = item.month || new Date().toISOString().slice(0, 7);
          const impDept = cleanStr(item.department);
          const impInd = cleanStr(item.indicator);

          const matched = existingList.find(e => 
            e.data.month === impMonth && 
            cleanStr(e.data.department) === impDept && 
            cleanStr(e.data.indicator) === impInd
          );

          const payload = {
            indicator: item.indicator || '',
            department: item.department || '',
            month: impMonth,
            target: num(item.target),
            achieved: num(item.achieved),
            weight: num(item.weight),
            score: num(item.score),
            qualityNotes: item.qualityNotes || '',
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            updatedCount++;
            opCount++;
          } else {
            const newRef = doc(collection(db, 'performance_quality_evaluations'));
            batch.set(newRef, {
              ...payload,
              createdBy: user?.uid,
              userName: profile?.name || user?.email || 'مستخدم',
              timestamp: serverTimestamp(),
            });
            addedCount++;
            opCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) batchList.push(batch.commit());
        await Promise.all(batchList);

        await logActivity(
          profile || user,
          'استيراد إكسل مؤشرات الجودة',
          `تم استيراد ومعالجة ملف إكسل مؤشرات تقييم الأداء والجودة (${file.name}): تم تحديث (${updatedCount}) وإضافة (${addedCount}) مؤشر`,
          { fileName: file.name, hasAttachment: true, attachmentName: file.name, updatedCount, addedCount, category: 'excel' }
        );

        globalShowAlert(`اكتملت مزامنة مؤشرات الجودة بنجاح:\n• تم تحديث ${updatedCount} مؤشر\n• تم إضافة ${addedCount} مؤشر جديد فقط دون تكرار`, 'success');
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر استيراد وتحديث البيانات من ملف Excel', 'error');
    }
  };

  const handleExportExcel = async (type: 'spss' | 'quality') => {
    try {
      if (type === 'spss') {
        await exportReportXlsx({
          fileName: 'بيانات_SPSS',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / ملف متغيرات SPSS',
          fields: SPSS_FIELDS,
          rows: spssRows,
        });
        await logActivity(
          profile || user,
          'تصدير إكسل SPSS',
          `تم تصدير ملف متغيرات SPSS إلى Excel بإجمالي (${spssRows.length}) متغير`,
          { totalRows: spssRows.length, category: 'excel' }
        );
      } else {
        await exportReportXlsx({
          fileName: 'تقييم_الأداء_والجودة',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / مؤشرات تقييم الأداء والجودة',
          fields: QUALITY_FIELDS,
          rows: qualityRows,
        });
        await logActivity(
          profile || user,
          'تصدير إكسل مؤشرات الجودة',
          `تم تصدير مؤشرات تقييم الأداء والجودة إلى Excel بإجمالي (${qualityRows.length}) مؤشر`,
          { totalRows: qualityRows.length, category: 'excel' }
        );
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تصدير البيانات إلى إكسل', 'error');
    }
  };

  const addSpss = async (e: any) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'performance_spss_files'), {
      fileName: f.fileName.value, variableName: f.variableName.value, variableLabel: f.variableLabel.value,
      department: f.department.value, month: f.month.value, sampleSize: num(f.sampleSize.value), mean: num(f.mean.value), stdDev: num(f.stdDev.value), score: num(f.score.value), notes: f.notes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    });
    f.reset();
  };

  const addQuality = async (e: any) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'performance_quality_evaluations'), {
      indicator: f.indicator.value, department: f.department.value, month: f.month.value,
      target: num(f.target.value), achieved: num(f.achieved.value), weight: num(f.weight.value), score: num(f.score.value), qualityNotes: f.qualityNotes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    });
    f.reset();
  };

  const exportSpssCsv = () => {
    const headers = ['fileName','variableName','variableLabel','department','month','sampleSize','mean','stdDev','score','level','notes'];
    const lines = [headers.join(',')].concat(spssRows.map(r => [r.fileName,r.variableName,r.variableLabel,r.department,r.month,r.sampleSize,r.mean,r.stdDev,r.score,scoreLevel(num(r.score)),r.notes].map(csvEscape).join(',')));
    const blob = new Blob([`\ufeff${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'performance-spss-data.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-white`;

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-500">
        {/* الترويسة */}
        {activeTab === 'home' && (
          <div className="flex items-center gap-4 mb-6 relative z-10 no-print">
             <div className={`h-14 w-14 rounded-2xl flex items-center justify-center shadow-xl border ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-600/60' : 'bg-white border-slate-200'}`}>
                 <TrendingUp className={`w-7 h-7 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`} />
             </div>
             <div>
                 <h2 className={`text-2xl font-black transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>وحدة الجودة وتقييم الأداء المؤسسي</h2>
                 <p className={`text-sm font-bold mt-1 transition-colors ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'}`}>متابعة وتقييم أداء الشعب والوحدات، التحليل الإحصائي SPSS، مؤشرات الجودة وملاك القسم</p>
             </div>
          </div>
        )}

        {/* البطاقات الرئيسية */}
        {activeTab === 'home' && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  {hasAnyUnit && (
                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>الأنشطة والمهام المركزية للوحدة</h3>
                      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-6 justify-center">
                          {canViewTab('performance_org_chart') && <HomeCard id="org_chart" theme={theme} title="مخطط هيكلية القسم" count={1} countLabel="مخطط معتمد" icon={<Network className="w-8 h-8 sm:w-12 sm:h-12 text-violet-400"/>} desc="هيكلية قسم التنسيق والمتابعة المركزي والشعب والوحدات" bg={theme === 'dark' ? 'bg-violet-500/20' : 'bg-violet-50'} borderC={theme === 'dark' ? 'border-violet-500/50' : 'border-violet-200'} />}
                          {canViewTab('performance_staff_directory') && <HomeCard id="staff_directory" theme={theme} title="جدول ملاك ومنتسبي القسم" count={counts.staff} countLabel="موظف ومنتسب" icon={<Table2 className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>} desc="أسماء وعناوين ومواقع عمل كافة كوادر ومنتسبي القسم" bg={theme === 'dark' ? 'bg-orange-500/20' : 'bg-orange-50'} borderC={theme === 'dark' ? 'border-orange-500/50' : 'border-orange-200'} />}
                          {canViewTab('performance_spss_file') && <HomeCard id="spss" theme={theme} title="ملف SPSS الإحصائي" count={spssRows.length} countLabel="متغير إحصائي" icon={<BarChart3 className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} desc="المتغيرات والنتائج الإحصائية ونماذج Excel و CSV" bg={theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50'} borderC={theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200'} />}
                          {canViewTab('performance_quality') && <HomeCard id="quality" theme={theme} title="تقييم الأداء والجودة" count={qualityRows.length} countLabel="مؤشر جودة" icon={<ClipboardCheck className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} desc="مؤشرات، أهداف، تحقق، أوزان ودرجات وتقييم نوعي" bg={theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50'} borderC={theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200'} />}
                          {canViewTab('performance_committees') && <HomeCard id="committees" theme={theme} title="لجان موظفي القسم" count={counts.committees} countLabel="لجنة مسجلة" icon={<Users className="w-8 h-8 sm:w-12 sm:h-12 text-teal-400"/>} desc="متابعة وإحصاء اللجان الخاصة بموظفي القسم وتكليفاتهم وملاحظاتها" bg={theme === 'dark' ? 'bg-teal-500/20' : 'bg-teal-50'} borderC={theme === 'dark' ? 'border-teal-500/50' : 'border-teal-200'} />}
                          {canViewTab('performance_courses') && <HomeCard id="courses" theme={theme} title="الدورات التدريبية" count={counts.courses} countLabel="دورة تدريبية" icon={<GraduationCap className="w-8 h-8 sm:w-12 sm:h-12 text-indigo-400"/>} desc="إدارة دورات الموظفين وتطوير الكفاءات والمهارات" bg={theme === 'dark' ? 'bg-indigo-500/20' : 'bg-indigo-50'} borderC={theme === 'dark' ? 'border-indigo-500/50' : 'border-indigo-200'} />}
                          {canViewTab('performance_bonuses') && <HomeCard id="bonuses_title" theme={theme} title="العلاوات وتغيير عنوان" count={counts.bonuses} countLabel="علاوة وتغيير عنوان" icon={<TrendingUp className="w-8 h-8 sm:w-12 sm:h-12 text-pink-400"/>} desc="متابعة وإضافة علاوات وتغيير العناوين الوظيفية" bg={theme === 'dark' ? 'bg-pink-500/20' : 'bg-pink-50'} borderC={theme === 'dark' ? 'border-pink-500/50' : 'border-pink-200'} />}
                          {canViewTab('performance_division_heads_evaluations') && <HomeCard id="division_heads_evaluations" theme={theme} title="تقييم مسؤولي الشعب والوكلاء" count={counts.headsEvaluations} countLabel="استمارة تقييم" icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} desc="نسخ استمارات تقييم الأداء القيادي الصادرة من مدير القسم" bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} />}
                          {canViewTab('performance_division_heads_evaluations') && <HomeCard id="staff_evaluation_copies" theme={theme} title="نسخ تقييمات موظفي الشعب" count={counts.staffEvalCopies} countLabel="نسخة تقييم" icon={<FileBadge className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} desc="نسخة تلقائية من كل تقييم حافز أو أداء يصدر في الشعب والوحدات" bg={theme === 'dark' ? 'bg-yellow-500/20' : 'bg-yellow-50'} borderC={theme === 'dark' ? 'border-yellow-500/50' : 'border-yellow-200'} />}
                          {canViewTab('performance_quality') && (
                            <div className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-300 hover:-translate-y-2 hover:shadow-xl overflow-hidden text-center flex flex-col items-center justify-center ${theme === 'dark' ? 'bg-amber-500/20 border-amber-500/50 text-white' : 'bg-amber-50 border-amber-200 text-slate-900'}`}>
                              <p className="text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400">معدل الجودة العام</p>
                              <p className="text-4xl sm:text-5xl font-black text-amber-500 dark:text-yellow-400 mt-2">{avgQuality}%</p>
                              <span className="mt-2 text-xs font-black px-3 py-1 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                {scoreLevel(avgQuality)}
                              </span>
                            </div>
                          )}
                      </div>
                  </div>
                  )}

                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 mt-8 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>إدارة وأعمال الوحدة</h3>
                      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 justify-center">
                          <HomeCard id="morning_status" theme={theme} title="الموقف الصباحي للوحدة" count="يومي" countLabel="موقف معتمد" desc="حضور وغياب وإجازات واستئذانات كادر وحدة الجودة وتقييم الأداء" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} />
                          {(canViewTab('performance_archive') || canViewTab('performance_incoming_mail') || canViewTab('performance_outgoing_mail')) && <HomeCard id="archive" theme={theme} title="البريد الوارد والصادر" count={counts.archive} countLabel="كتاب مؤرشف" desc="إدارة البريد المحول والأرشفة المحلية" icon={<Archive className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} bg={theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50'} borderC={theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200'} />}
                          {isSupervisory && (
                            <>
                              <HomeCard id="staff_mail" theme={theme} title="بريد موظفي الوحدة المحال" count={counts.staffMail} countLabel="بريد محال" desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الوحدة" icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} />
                              <HomeCard id="staff_evaluations" theme={theme} title="تقييم موظفي الوحدة" count={counts.staffEvaluations} countLabel="استمارة تقييم" desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري لكادر الوحدة" icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} bg={theme === 'dark' ? 'bg-yellow-500/20' : 'bg-yellow-50'} borderC={theme === 'dark' ? 'border-yellow-500/50' : 'border-yellow-200'} />
                              <HomeCard id="staff_activity_log" theme={theme} title="سجل حركات موظفي الوحدة" count={counts.staffActivity} countLabel="حركة مسجلة" desc="متابعة العمليات والحركات اليومية لكادر الوحدة" icon={<Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} bg={theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50'} borderC={theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200'} />
                            </>
                          )}
                          {canViewTab('performance_stationery') && <HomeCard id="stationery" theme={theme} title="احتياجات الوحدة" count={counts.stationery} countLabel="طلب تجهيز" desc="قرطاسية وأثاث وحاسبات وتجهيزات الوحدة" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} bg={theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50'} borderC={theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200'} />}
                      </div>
                  </div>
              </div>
           </div>
        )}

        {unauthorizedTab && (
          <div className={`rounded-3xl p-8 text-center font-black border ${theme === 'dark' ? 'bg-rose-500/10 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
            ليست لديك صلاحية لفتح هذه الواجهة.
          </div>
        )}

        {!unauthorizedTab && activeTab === 'org_chart' && canViewTab('performance_org_chart') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex items-center gap-2">
                <Network className="w-6 h-6 text-violet-500" />
                <h2 className="text-xl font-black text-slate-800 dark:text-white">مخطط هيكلية قسم التنسيق والمتابعة المركزي</h2>
              </div>
            </div>
            <OrgChart canEdit={canEditOrgChart} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_directory' && canViewTab('performance_staff_directory') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex items-center gap-2">
                <Table2 className="w-6 h-6 text-orange-500" />
                <h2 className="text-xl font-black text-slate-800 dark:text-white">جدول ملاك ومنتسبي وعقود القسم</h2>
              </div>
            </div>
            <StaffTable canEdit={canEditStaffDirectory} canDelete={canEditStaffDirectory || isProgrammer} hideTotalRegister={true} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'division_heads_evaluations' && canViewTab('performance_division_heads_evaluations') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionHeadsEvaluationTab />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_evaluation_copies' && canViewTab('performance_division_heads_evaluations') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionStaffEvaluationTab departmentName="وحدة تقييم الأداء" performanceHubMode />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'archive' && (canViewTab('performance_archive') || canViewTab('performance_incoming_mail') || canViewTab('performance_outgoing_mail')) && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-200 dark:border-slate-700/60">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={() => setPerfArchiveTab('incoming')}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all ${
                    perfArchiveTab === 'incoming'
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  البريد الوارد
                </button>
                <button
                  type="button"
                  onClick={() => setPerfArchiveTab('outgoing')}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all ${
                    perfArchiveTab === 'outgoing'
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  البريد الصادر
                </button>
              </div>
            </div>
            <BranchMailSystem departmentName="وحدة تقييم الأداء" mode={perfArchiveTab} allowAddIncoming={true} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'spss' && canViewTab('performance_spss_file') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <input
              type="file"
              ref={spssFileRef}
              accept=".xlsx, .xls, .csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportExcel(file, 'spss');
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('spss')}
                  className="px-4 py-2 bg-slate-700/60 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-slate-600 transition-colors shadow-sm"
                >
                  <FileDown className="w-4 h-4 text-cyan-400" />
                  تنزيل نموذج إكسل فارغ
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => spssFileRef.current?.click()}
                    className="px-4 py-2 bg-emerald-600/90 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-emerald-500/40 transition-colors shadow-sm"
                  >
                    <Upload className="w-4 h-4" />
                    استيراد إكسل مملوء بالمعلومات
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportExcel('spss')}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  تصدير بيانات SPSS (إكسل)
                </button>
                <button onClick={exportSpssCsv} className="px-3 py-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 border border-slate-700"><Download className="w-3.5 h-3.5"/> CSV</button>
              </div>
            </div>
            {canEdit && (
              <form onSubmit={addSpss} className="p-6 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-cyan-500/30 space-y-4">
                <h4 className="font-black text-cyan-500 text-lg">إدخال متغير إحصائي لـ SPSS</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input name="fileName" required placeholder="اسم ملف SPSS" className={input} />
                  <input name="variableName" required placeholder="اسم المتغير (Code)" className={input} />
                  <input name="variableLabel" required placeholder="وصف المتغير (Label)" className={input} />
                  <input name="department" required placeholder="الشعبة / الوحدة" className={input} />
                  <input name="month" required placeholder="الشهر" className={input} />
                  <input name="sampleSize" type="number" required placeholder="حجم العينة N" className={input} />
                  <input name="mean" type="number" step="0.01" required placeholder="المتوسط الحسابي Mean" className={input} />
                  <input name="stdDev" type="number" step="0.01" required placeholder="الانحراف المعياري Std. Dev" className={input} />
                  <input name="score" type="number" required placeholder="الدرجة المئوية 0-100" className={input} />
                </div>
                <input name="notes" placeholder="ملاحظات وتفسير إحصائي" className={input} />
                <div className="flex justify-end"><button type="submit" className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-black rounded-xl">حفظ المتغير</button></div>
              </form>
            )}
            <DataTable rows={spssRows} columns={[['fileName','الملف'],['variableName','المتغير'],['variableLabel','الوصف'],['department','الشعبة'],['sampleSize','العينة'],['mean','المتوسط'],['score','الدرجة']]} collectionName="performance_spss_files" canEdit={canEdit} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'quality' && canViewTab('performance_quality') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <input
              type="file"
              ref={qualityFileRef}
              accept=".xlsx, .xls, .csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportExcel(file, 'quality');
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('quality')}
                  className="px-4 py-2 bg-slate-700/60 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-slate-600 transition-colors shadow-sm"
                >
                  <FileDown className="w-4 h-4 text-emerald-400" />
                  تنزيل نموذج إكسل فارغ
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => qualityFileRef.current?.click()}
                    className="px-4 py-2 bg-emerald-600/90 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-emerald-500/40 transition-colors shadow-sm"
                  >
                    <Upload className="w-4 h-4" />
                    استيراد إكسل مملوء بالمعلومات
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportExcel('quality')}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  تصدير تقييم الأداء (إكسل)
                </button>
              </div>
            </div>
            {canEdit && (
              <form onSubmit={addQuality} className="p-6 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-emerald-500/30 space-y-4">
                <h4 className="font-black text-emerald-500 text-lg">إدخال مؤشر أداء وجودة</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input name="indicator" required placeholder="اسم المؤشر" className={input} />
                  <input name="department" required placeholder="الشعبة المعنية" className={input} />
                  <input name="month" required placeholder="الشهر / الربع" className={input} />
                  <input name="target" type="number" required placeholder="المستهدف Target" className={input} />
                  <input name="achieved" type="number" required placeholder="المتحقق Achieved" className={input} />
                  <input name="weight" type="number" required placeholder="وزن المؤشر %" className={input} />
                  <input name="score" type="number" required placeholder="درجة التقييم 0-100" className={input} />
                </div>
                <input name="qualityNotes" placeholder="ملاحظات الجودة والتحسين" className={input} />
                <div className="flex justify-end"><button type="submit" className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl">حفظ المؤشر</button></div>
              </form>
            )}
            <DataTable rows={qualityRows} columns={[['indicator','المؤشر'],['department','الشعبة'],['month','الشهر'],['target','المستهدف'],['achieved','المتحقق'],['weight','الوزن %'],['score','الدرجة']]} collectionName="performance_quality_evaluations" canEdit={canEdit} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'committees' && canViewTab('performance_committees') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DepartmentStaffCommitteesTab dbUser={profile || user} user={user} />
          </div>
        )}

        {!unauthorizedTab && ['courses', 'bonuses_title'].includes(activeTab) && canViewTab(tabPermMap[activeTab]) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/performance?tab=home')} />
            </div>
        )}

        {!unauthorizedTab && activeTab === 'morning_status' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
            <DivisionMorningStatusSection 
              departmentId="performance" 
              departmentName="وحدة الجودة وتقييم الأداء المؤسسي" 
              onBack={() => router.push('/departments/performance?tab=home')} 
            />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_mail' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionStaffForwardedMailTab departmentName="وحدة تقييم الأداء" />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_evaluations' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionStaffEvaluationTab departmentName="وحدة تقييم الأداء" />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_activity_log' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DepartmentActivityLogsTab departmentName="وحدة تقييم الأداء" isDirectorView={false} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('performance_stationery') && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <BroadcastsComponent departmentName="وحدة تقييم الأداء" activeTab={activeTab} isAdmin={false} />
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function HomeCard({ id, href, title, desc, icon, bg, borderC, theme, count, countLabel }: any) { 
  const linkHref = href || `/departments/performance?tab=${id}`;
  return (
    <Link href={linkHref} className="block h-full">
      <div className={`group relative ${bg} p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border ${borderC} shadow-md transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl overflow-hidden text-center flex flex-col items-center justify-between h-full`}>
         <div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900"></div>

         {/* شارة العداد الذكي العلوي */}
         {count !== undefined && count !== null && (
           <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20">
             <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black shadow-lg backdrop-blur-md border border-white/20 bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white group-hover:scale-105 transition-transform">
               <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
               <span className="text-sm font-black text-cyan-600 dark:text-cyan-400">{count}</span>
               {countLabel && <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{countLabel}</span>}
             </div>
           </div>
         )}

         <div className="relative z-10 flex flex-col items-center space-y-3 w-full my-auto pt-2">
            <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700' : 'bg-white border-slate-100'}`}>
                {icon}
            </div>
            <h3 className={`text-sm sm:text-lg font-black leading-snug transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{title}</h3>
            {desc && <p className={`text-xs font-bold transition-colors line-clamp-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{desc}</p>}
         </div>

         {/* شريط معلومات وعداد سفلي تفاعلي */}
         <div className="mt-4 pt-3 w-full border-t border-slate-200/40 dark:border-slate-700/40 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
           <span className="group-hover:text-cyan-500 group-hover:translate-x-[-2px] transition-all">فتح الواجهة ←</span>
           {count !== undefined && count !== null ? (
             <span className="text-cyan-600 dark:text-cyan-400 font-black">
               {count} {countLabel || 'سجل'}
             </span>
           ) : (
             <span>سجلات نشطة</span>
           )}
         </div>
      </div>
    </Link>
  );
}

function DataTable({ rows, columns, collectionName, canEdit }: any) { return <div className="overflow-x-auto rounded-2xl border border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a0f1c]/50"><table className="w-full text-sm text-right"><thead className="bg-slate-50/80 dark:bg-slate-800/80 text-cyan-700 dark:text-cyan-300"><tr>{columns.map((c:any)=><th key={c[0]} className="p-3 font-black whitespace-nowrap">{c[1]}</th>)}<th className="p-3 font-black">التقييم</th><th className="p-3 font-black">التاريخ</th>{canEdit && <th className="p-3 font-black">حذف</th>}</tr></thead><tbody>{rows.length===0?<tr><td colSpan={columns.length+3} className="p-8 text-center text-slate-500 font-bold">لا توجد بيانات.</td></tr>:rows.map((r:any)=><tr key={r.id} className="border-t border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50/30 dark:bg-slate-800/30">{columns.map((c:any)=><td key={c[0]} className="p-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{r[c[0]] ?? '-'}</td>)}<td className="p-3 font-black text-yellow-500 dark:text-yellow-400">{scoreLevel(num(r.score))}</td><td className="p-3 text-slate-500 dark:text-slate-400 font-bold whitespace-nowrap">{fmt(r.timestamp)}</td>{canEdit && <td className="p-3"><button onClick={()=>{ globalShowConfirm('حذف السجل؟', async () => { deleteDoc(doc(db, collectionName, r.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400"><Trash2 className="w-4 h-4"/></button></td>}</tr>)}</tbody></table></div>; }

export default function PerformancePage() { return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]"/>}><PerformanceContent /></Suspense>; }