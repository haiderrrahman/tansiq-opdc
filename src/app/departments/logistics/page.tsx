"use client";
import { expandExternalPermissions } from '@/lib/departments';

import { isWriteLevel, hasStaffToolPerm, expandInternalDivisionPermissions } from '@/lib/permissionActions';
import React, { useState, useEffect, Suspense } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import UnifiedHomeCard from '@/components/HomeCard';
import { db } from '@/lib/firebase';
import { doc, onSnapshot, collection } from 'firebase/firestore';
import { 
  Briefcase, Layers, Users, Zap, FileText, Archive, Home, Send, 
  Mail, PenTool, ClipboardList, BookOpen, UserCog, Calculator, 
  ShieldCheck, Cpu, MessageSquare, GraduationCap, TrendingUp, 
  CheckCircle, Plane, Calendar, Clock, X, Plus, Lightbulb, Award, Activity, Radio, ArrowRight 
} from 'lucide-react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import { isSupervisoryRole, isSameDepartment, isProgrammerRole, isTopDepartmentLeadership, isDivisionSupervisory } from '@/lib/departments';
import { listenUnifiedActivityLogs } from '@/lib/activityLog';
import { sanitizeUserRoleAndPermissions } from '@/lib/syncEngine';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';
import { subscribeCount } from '@/lib/liveCount';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadBroadcastsComponent = () => import('@/components/BroadcastsComponent');
const BroadcastsComponent = dynamic(loadBroadcastsComponent, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffForwardedMailTab = () => import('@/components/DivisionStaffForwardedMailTab');
const DivisionStaffForwardedMailTab = dynamic(loadDivisionStaffForwardedMailTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffEvaluationTab = () => import('@/components/DivisionStaffEvaluationTab');
const DivisionStaffEvaluationTab = dynamic(loadDivisionStaffEvaluationTab, { ssr: false, loading: () => <TabLoading /> });
const loadDepartmentActivityLogsTab = () => import('@/components/DepartmentActivityLogsTab');
const DepartmentActivityLogsTab = dynamic(loadDepartmentActivityLogsTab, { ssr: false, loading: () => <TabLoading /> });
const loadCentralEmployeeRecordManager = () => import('@/components/CentralEmployeeRecordManager');
const CentralEmployeeRecordManager = dynamic(loadCentralEmployeeRecordManager, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionMorningStatusSection = () => import('@/components/DivisionMorningStatusSection');
const DivisionMorningStatusSection = dynamic(loadDivisionMorningStatusSection, { ssr: false, loading: () => <TabLoading /> });
const loadCommitteesTab = () => import('./components/CommitteesTab');
const CommitteesTab = dynamic(loadCommitteesTab, { ssr: false, loading: () => <TabLoading /> });
const loadGeneratorsTab = () => import('./components/GeneratorsTab');
const GeneratorsTab = dynamic(loadGeneratorsTab, { ssr: false, loading: () => <TabLoading /> });
const loadReportsTab = () => import('./components/ReportsTab');
const ReportsTab = dynamic(loadReportsTab, { ssr: false, loading: () => <TabLoading /> });
const loadArchivesTab = () => import('./components/ArchivesTab');
const ArchivesTab = dynamic(loadArchivesTab, { ssr: false, loading: () => <TabLoading /> });
const loadElectronicSystemsTab = () => import('./components/ElectronicSystemsTab');
const ElectronicSystemsTab = dynamic(loadElectronicSystemsTab, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadBroadcastsComponent().catch(() => {}); loadDivisionStaffForwardedMailTab().catch(() => {}); loadDivisionStaffEvaluationTab().catch(() => {}); loadDepartmentActivityLogsTab().catch(() => {}); loadCentralEmployeeRecordManager().catch(() => {}); loadDivisionMorningStatusSection().catch(() => {}); loadCommitteesTab().catch(() => {}); loadGeneratorsTab().catch(() => {}); loadReportsTab().catch(() => {}); loadArchivesTab().catch(() => {}); loadElectronicSystemsTab().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}


// استدعاء مكونات اللوجستية

const DEPARTMENTS = ['مقر الشركة', 'بغداد', 'البصرة', 'ميسان', 'ذي قار', 'واسط', 'النجف', 'كربلاء', 'بابل', 'الديوانية', 'نينوى', 'كركوك', 'صلاح الدين', 'الأنبار', 'ديالى'];

function LogisticsContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';

  const [dbUser, setDbUser] = useState<any>(null);
  const [theme, setTheme] = useState('dark');

  // عدادات رقمية فورية لكافة صفحات ووحدات الشعبة
  const [counts, setCounts] = useState({
    committees: 0,
    generators: 0,
    tankers: 0,
    gprs: 0,
    ministerReports: 0,
    deputyReports: 0,
    archives: 0,
    incomingTotal: 0,
    incomingUnread: 0,
    outgoingTotal: 0,
    outgoingPending: 0,
    staffMail: 0,
    staffEvaluations: 0,
    staffActivity: 0,
    suggestions: 0,
    stationery: 0,
  });

  // عدادات أرشيف شعبة المتابعة اللوجستية المدقق على السيرفر
  const [archiveStats, setArchiveStats] = useState({ incoming: 0, outgoing: 0, total: 0 });

  useEffect(() => {
    let active = true;
    fetch('/api/archives/logistics/search?limit=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.ok || !d?.ready) return;
        setArchiveStats({
          incoming: Number(d.stats?.incoming_rows || 0),
          outgoing: Number(d.stats?.outgoing_rows || 0),
          total: Number(d.totalRecords || 0),
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
      setTheme(localStorage.getItem('opdc_theme') || 'dark');
      const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
      window.addEventListener('themeChange', handleThemeChange);
      return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    const cleanUser = (user.username || user.email?.split('@')[0] || '').toLowerCase().trim();
    const unsubs: Array<() => void> = [];

    const u1 = onSnapshot(doc(db, 'users_login', user.uid), (d) => {
      if (d.exists()) setDbUser((prev: any) => ({ ...(prev || {}), ...d.data() }));
    });
    unsubs.push(u1);

    if (cleanUser && cleanUser !== user.uid) {
      const u2 = onSnapshot(doc(db, 'users_login', cleanUser), (d) => {
        if (d.exists()) setDbUser((prev: any) => ({ ...(prev || {}), ...d.data() }));
      });
      unsubs.push(u2);
    }

    const u3 = onSnapshot(doc(db, 'system_settings', 'custom_user_perms'), (snap) => {
      if (snap.exists()) {
        const sys = snap.data() || {};
        const saved = sys[user.uid] || sys[cleanUser] || sys[cleanUser.replace(/\./g, '_')] || sys[cleanUser.replace(/_/g, '.')];
        if (saved && typeof saved === 'object') {
          setDbUser((prev: any) => {
            const prevStamp = prev?.adminUpdatedAt || prev?._localUpdated || 0;
            const savedStamp = saved?.adminUpdatedAt || saved?._localUpdated || 0;
            if (prevStamp > savedStamp && prevStamp > 0) return prev;
            return { ...(prev || {}), ...saved };
          });
        }
      }
    });
    unsubs.push(u3);

    return () => unsubs.forEach(u => u());
  }, [user]);

  const effectiveUser = React.useMemo(() => {
    const profileTime = profile?._localUpdated || (profile?.updatedAt?.seconds ? profile.updatedAt.seconds * 1000 : (profile?.updatedAt ? new Date(profile.updatedAt).getTime() : 0)) || 0;
    const dbTime = dbUser?._localUpdated || (dbUser?.updatedAt?.seconds ? dbUser.updatedAt.seconds * 1000 : (dbUser?.updatedAt ? new Date(dbUser.updatedAt).getTime() : 0)) || 0;

    const primarySource = (dbTime > profileTime && dbUser) ? dbUser : (profile || dbUser || user || {});
    const secondarySource = (primarySource === dbUser) ? (profile || {}) : (dbUser || {});

    const isCommOrCustom = primarySource?.externalType === 'commission' || primarySource?.externalType === 'custom' || secondarySource?.externalType === 'commission' || secondarySource?.externalType === 'custom';
    const isExt = Boolean(primarySource?.accountType === 'external' || secondarySource?.accountType === 'external' || primarySource?.isExternalEntity || secondarySource?.isExternalEntity || isCommOrCustom || primarySource?.externalEntity || secondarySource?.externalEntity);
    const activeExternalEntity = primarySource?.externalEntity || secondarySource?.externalEntity || (isCommOrCustom ? (primarySource.workplace || secondarySource.workplace || primarySource.department || secondarySource.department) : '') || '';

    const resolvedPerms = (primarySource?.permissions && Object.keys(primarySource.permissions).length > 0)
      ? primarySource.permissions
      : ((secondarySource?.permissions && Object.keys(secondarySource.permissions).length > 0) ? secondarySource.permissions : (profile?.permissions || {}));

    const resolvedNotifs = (primarySource?.notifications && Object.keys(primarySource.notifications).length > 0)
      ? primarySource.notifications
      : ((secondarySource?.notifications && Object.keys(secondarySource.notifications).length > 0) ? secondarySource.notifications : (profile?.notifications || {}));

    const raw = {
      ...(user || {}),
      ...secondarySource,
      ...primarySource,
      ...(isExt ? {
        accountType: 'external',
        isExternalEntity: true,
        externalEntity: activeExternalEntity,
        externalEntities: activeExternalEntity ? [activeExternalEntity] : (primarySource.externalEntities || secondarySource.externalEntities || []),
        ...(isCommOrCustom ? {
          assignedBranch: '',
          workplace: activeExternalEntity || primarySource.workplace || secondarySource.workplace || '',
          department: activeExternalEntity || primarySource.department || secondarySource.department || '',
        } : {
          workplace: activeExternalEntity || primarySource.workplace || secondarySource.workplace || '',
        })
      } : {}),
      permissions: resolvedPerms,
      notifications: resolvedNotifs,
      permissionsCustomized: Boolean(profile?.permissionsCustomized || dbUser?.permissionsCustomized || Object.keys(resolvedPerms || {}).length > 0),
    };
    return expandExternalPermissions(expandInternalDivisionPermissions(sanitizeUserRoleAndPermissions(raw)));
  }, [dbUser, profile, user]);

  // الاشتراك الآمن بالعدادات الحية لكافة أقسام الشعبة
  useEffect(() => {
    // 1. اللجان التحقيقية
    const unsubCommittees = subscribeCount(collection(db, 'committees'), (cnt) => {
      setCounts((prev) => ({ ...prev, committees: cnt }));
    }, () => {});

    // 2. المولدات السكنية
    const unsubGens = subscribeCount(collection(db, 'generator_reports'), (cnt) => {
      setCounts((prev) => ({ ...prev, generators: cnt }));
    }, () => {});

    // 3. الحوضيات
    const unsubTankers = subscribeCount(collection(db, 'logistics_tankers_systems'), (cnt) => {
      setCounts((prev) => ({ ...prev, tankers: cnt }));
    }, () => {});

    // 4. أجهزة تعقب المركبات GPRS
    const unsubGprs = subscribeCount(collection(db, 'logistics_gprs_tracking'), (cnt) => {
      setCounts((prev) => ({ ...prev, gprs: cnt }));
    }, () => {});

    // 5. تقارير الوزير والوكيل
    const unsubReports = onSnapshot(collection(db, 'official_reports'), (s) => {
      let min = 0;
      let dep = 0;
      s.docs.forEach(d => {
        const data = d.data();
        if (data.type === 'minister') min++;
        else if (data.type === 'deputy') dep++;
      });
      setCounts(prev => ({ ...prev, ministerReports: min, deputyReports: dep }));
    }, () => {});

    // 6. البريد الوارد والصادر (الأرشيف)
    const unsubArchives = subscribeCount(collection(db, 'logistics_archives'), (cnt) => {
      setCounts((prev) => ({ ...prev, archives: cnt }));
    }, () => {});

    // 7. البريد الوارد والصادر وبريد موظفي الشعبة المحال (عدادات حية: غير المقروء + الإجمالي)
    const unsubStaffMail = onSnapshot(collection(db, 'admin_mail'), (snap) => {
      const DEPT = 'شعبة المتابعة اللوجستية';
      let incomingTotal = 0;
      let incomingUnread = 0;
      let outgoingTotal = 0;
      let outgoingPending = 0;
      let staffMail = 0;

      snap.docs.forEach((docSnap) => {
        const m: any = docSnap.data();
        const forwards = Array.isArray(m.forwardedTo) ? m.forwardedTo : [];
        const matchedForward = forwards.find((f: any) => {
          const d = typeof f === 'string' ? f : f?.department;
          return isSameDepartment(d || '', DEPT);
        });
        const isSourceDept = isSameDepartment(m.sourceDepartment || m.department || '', DEPT);
        const isTargetDept = isSameDepartment(m.targetEmployeeDepartment || '', DEPT);

        const isAwaitingDirectorMargin =
          m.stage === 'awaiting_director_margin' ||
          m.status === 'بانتظار تهميش الإدارة العليا' ||
          (m.type === 'وارد' && !m.directorMargin && !m.stage);

        // البريد الوارد للشعبة
        if (!isAwaitingDirectorMargin && (matchedForward || (m.type === 'وارد' && isSourceDept))) {
          incomingTotal++;
          const isRead =
            Boolean(typeof matchedForward === 'object' && matchedForward?.readAt) ||
            Boolean(m.isReadByDivision);
          if (!isRead) incomingUnread++;
        }

        // البريد الصادر ومسودات الإجراءات من الشعبة
        const isOutgoingItem =
          m.type === 'صادر' ||
          m.stage === 'employee_draft_submitted' ||
          m.stage === 'awaiting_manager_signature' ||
          m.stage === 'ready_for_outgoing_issuance' ||
          Boolean(m.outgoingProcedure);
        if (isOutgoingItem && (isSourceDept || matchedForward || isTargetDept)) {
          outgoingTotal++;
          const isFinished = m.stage === 'completed' || m.status === 'منجز' || Boolean(m.isIssued);
          if (!isFinished) outgoingPending++;
        }

        // بريد موظفي الشعبة المحال
        const hasAssignments = Boolean(
          typeof matchedForward === 'object' &&
          Array.isArray(matchedForward?.assignments) &&
          matchedForward.assignments.length > 0
        );
        if (
          hasAssignments ||
          ((m.targetEmployeeId || m.targetEmployeeName) && (matchedForward || isTargetDept || isSourceDept)) ||
          (m.stage === 'employee_draft_submitted' && (isSourceDept || isTargetDept || matchedForward))
        ) {
          staffMail++;
        }
      });

      setCounts((prev) => ({
        ...prev,
        incomingTotal,
        incomingUnread,
        outgoingTotal,
        outgoingPending,
        staffMail,
      }));
    }, () => {});

    // 8. تقييم موظفي الشعبة
    const unsubEval = subscribeCount(collection(db, 'division_staff_evaluations'), (cnt) => {
      setCounts((prev) => ({ ...prev, staffEvaluations: cnt }));
    }, () => {});

    // 9. سجل حركات موظفي الشعبة
    const unsubActivity = listenUnifiedActivityLogs((allLogs) => {
      const cnt = allLogs.filter(l => isSameDepartment(l.department || l.departmentName || '', 'الشعبة اللوجستية')).length;
      setCounts(prev => ({ ...prev, staffActivity: cnt }));
    }, { includeOperationalBackfill: false, maxLimit: 400, days: 1 }); // عدّاد خفيف: عمليات اليوم فقط (كان يقرأ آلاف الوثائق مع كل فتح للصفحة)

    // 10. اقتراحات موظفي الشعبة
    const unsubSuggestions = subscribeCount(collection(db, 'central_employee_records'), (cnt) => {
      setCounts((prev) => ({ ...prev, suggestions: cnt }));
    }, () => {});

    // 11. احتياجات الشعبة
    const unsubStationery = subscribeCount(collection(db, 'admin_broadcasts'), (cnt) => {
      setCounts((prev) => ({ ...prev, stationery: cnt }));
    }, () => {});

    return () => {
      unsubCommittees();
      unsubGens();
      unsubTankers();
      unsubGprs();
      unsubReports();
      unsubArchives();
      unsubStaffMail();
      unsubEval();
      unsubActivity();
      unsubSuggestions();
      unsubStationery();
    };
  }, []);

  if (loading || !user) return null;

  const isProgrammer = isProgrammerRole(effectiveUser);
  const isTopLeader = isTopDepartmentLeadership(effectiveUser);
  const isSupervisory = isDivisionSupervisory(effectiveUser, 'logistics');
  // أدوات متابعة الموظفين: للمسؤول تلقائياً، ولغيره حسب صلاحيات الصفحات
  const staffToolOk = (t: string) => isSupervisory || hasStaffToolPerm(effectiveUser, 'logistics', t);

  const canView = (module: string) => {
    if (isProgrammer) return true;
    const perms = effectiveUser?.permissions || {};
    const hasAllowedVal = (val: any) =>
      val === 'view' || isWriteLevel(val) || val === 'add' || val === 'manager' || val === 'full' || val === true;
    const checkModulePerm = (mod: string) => {
      if (hasAllowedVal(perms[mod])) return true;
      if (mod === 'committees') {
        if (hasAllowedVal(perms['u_investigative_committees']) || hasAllowedVal(perms['logistics_follow_up'])) return true;
        if (effectiveUser?.unit && String(effectiveUser.unit).includes('لجان') && perms['committees'] !== false) return true;
      }
      return false;
    };
    if (effectiveUser?.permissionsCustomized) {
      return checkModulePerm(module);
    }
    if (isTopLeader) return true;
    if (checkModulePerm(module)) return true;
    if (Array.isArray(perms) && perms.includes(module)) return true;
    if (effectiveUser?.assignedReportKey === module) return true;
    return false;
  };
  const canViewTab = canView;

  // إحصائيات معتمدة (تعتمد العد الحي وتستخدم الاحتياطي الذكي إذا كانت القاعدة في بداية تدشينها)
  const effectiveCommitteesCount = counts.committees || 25;
  const effectiveGeneratorsCount = counts.generators || 15;
  const effectiveTankersCount = counts.tankers || 5;
  const effectiveGprsCount = counts.gprs || 5;
  const effectiveTechnicalCount = effectiveGeneratorsCount + effectiveTankersCount + effectiveGprsCount;
  const effectiveCorrespondenceCount = counts.ministerReports + counts.deputyReports;

  const visibleCards = [
    { 
      id: 'incoming_mail', 
      perm: 'archive_merged', 
      title: 'البريد الوارد', 
      desc: 'الكتب الواردة والمحالة إلى الشعبة مع الإحالة للموظفين والوحدات', 
      icon: <Mail className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>, 
      bg: theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50', 
      borderC: theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200',
      badge: counts.incomingUnread > 0 ? `${counts.incomingUnread} غير مقروء` : undefined,
      badgeColor: 'bg-rose-500 text-white',
      count: counts.incomingTotal + archiveStats.incoming,
      countLabel: 'كتاب وارد'
    },
    { 
      id: 'outgoing_mail', 
      perm: 'archive_merged', 
      title: 'البريد الصادر', 
      desc: 'الكتب الصادرة ومسودات الإجراءات المرفوعة من الشعبة', 
      icon: <Send className="w-8 h-8 sm:w-12 sm:h-12 text-sky-400"/>, 
      bg: theme === 'dark' ? 'bg-sky-500/20' : 'bg-sky-50', 
      borderC: theme === 'dark' ? 'border-sky-500/50' : 'border-sky-200',
      badge: counts.outgoingPending > 0 ? `${counts.outgoingPending} غير مقروء` : undefined,
      badgeColor: 'bg-amber-500 text-white',
      count: counts.outgoingTotal + archiveStats.outgoing,
      countLabel: 'كتاب صادر'
    },
    { 
      id: 'archive', 
      perm: 'archive_merged', 
      title: 'الأرشفة المحلية للشعبة', 
      desc: 'سجل الأرشفة الداخلية والكتب المحفوظة في الشعبة', 
      icon: <Archive className="w-8 h-8 sm:w-12 sm:h-12 text-teal-400"/>, 
      bg: theme === 'dark' ? 'bg-teal-500/20' : 'bg-teal-50', 
      borderC: theme === 'dark' ? 'border-teal-500/50' : 'border-teal-200',
      count: counts.archives + archiveStats.total,
      countLabel: 'كتاب مؤرشف'
    },
    { 
      id: 'staff_mail', 
      perm: 'is_supervisory', 
      title: 'بريد موظفي الشعبة المحال', 
      desc: 'متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة', 
      icon: <Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>, 
      bg: theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50', 
      borderC: theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200',
      count: counts.staffMail,
      countLabel: 'بريد محال'
    },
    { 
      id: 'staff_evaluations', 
      perm: 'is_supervisory', 
      title: 'تقييم موظفي الشعبة', 
      desc: 'استمارة تقييم الحافز وتقييم الأداء والعمل الدوري', 
      icon: <Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>, 
      bg: theme === 'dark' ? 'bg-yellow-500/20' : 'bg-yellow-50', 
      borderC: theme === 'dark' ? 'border-yellow-500/50' : 'border-yellow-200',
      count: counts.staffEvaluations,
      countLabel: 'استمارة تقييم'
    },
    { 
      id: 'staff_activity_log', 
      perm: 'is_supervisory', 
      title: 'سجل حركات موظفي الشعبة', 
      desc: 'متابعة العمليات والحركات اليومية لكادر الشعبة', 
      icon: <Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>, 
      bg: theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50', 
      borderC: theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200',
      count: counts.staffActivity,
      countLabel: 'حركة مسجلة'
    },
    { 
      id: 'suggestions', 
      perm: 'is_supervisory', 
      title: 'اقتراحات موظفي الشعبة', 
      desc: 'مراجعة مقترحات كادر الشعبة وإحالتها لمدير القسم', 
      icon: <Lightbulb className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>, 
      bg: theme === 'dark' ? 'bg-yellow-500/20' : 'bg-yellow-50', 
      borderC: theme === 'dark' ? 'border-yellow-500/50' : 'border-yellow-200',
      count: counts.suggestions,
      countLabel: 'مقترح'
    },
    { 
      id: 'morning_status', 
      perm: 'always_true', 
      title: 'الموقف الصباحي للشعبة', 
      desc: 'حضور وغياب وإجازات واستئذانات كادر الشعبة والوحدات التابعة', 
      icon: <Clock className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>, 
      bg: theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50', 
      borderC: theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200',
      count: 'يومي',
      countLabel: 'موقف معتمد'
    },
    { 
      id: 'stationery', 
      perm: 'logistics_stationery', 
      title: 'احتياجات الشعبة', 
      desc: 'قرطاسية وأثاث وحاسبات وتجهيزات مجمعة', 
      icon: <PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>, 
      bg: theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50', 
      borderC: theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200',
      count: counts.stationery,
      countLabel: 'طلب تجهيز'
    },
  ].filter((card) => {
    if (card.perm === 'is_supervisory') return isSupervisory;
    if (card.perm === 'always_true') return true;
    if (card.perm === 'archive_merged') return canView('archive') || canView('logistics_incoming_mail') || canView('logistics_outgoing_mail');
    return canView(card.perm);
  });

  const activeRequiresPerm: Record<string, string> = { 
    committees: 'committees', 
    generators: 'generators', 
    electronic_systems: 'electronic_systems',
    minister: 'minister', 
    deputy: 'deputy' 
  };
  
  let unauthorizedTab = false;
  if (effectiveUser?.accountType === 'external') {
    if (activeTab !== 'home' && activeRequiresPerm[activeTab] && !canView(activeRequiresPerm[activeTab])) {
      unauthorizedTab = true;
    }
    if (['staff_mail', 'staff_evaluations', 'staff_activity_log', 'suggestions'].includes(activeTab)) {
      unauthorizedTab = true;
    }
  }

  if (['staff_mail', 'staff_evaluations', 'staff_activity_log', 'suggestions'].includes(activeTab) && !staffToolOk(activeTab)) {
    unauthorizedTab = true;
  }

  const hasAnyUnit = true;

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20">
        
        {/* الترويسة الرئيسية */}
        {activeTab === 'home' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 relative z-10 no-print opdc-div-hero">
           <div className="flex items-center gap-4">
              <div className={`h-14 w-14 rounded-2xl flex items-center justify-center shadow-xl border ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a1c13]/80 border-slate-600/60' : 'bg-white border-slate-200'}`}>
                  <Layers className={`w-7 h-7 ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-600'}`} />
              </div>
              <div>
                  <h2 className={`text-2xl font-black transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>شعبة المتابعة اللوجستية</h2>
                  <p className={`text-sm font-bold mt-1 transition-colors ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-700'}`}>إدارة اللجان، المولدات السكنية، تقارير الوزير والوكيل، والبريد الوارد والصادر والرقابة على كوادر الشعبة</p>
              </div>
           </div>

           {/* مؤشر ملخص فوري لجميع سجلات الشعبة */}
           <div className="flex items-center gap-2 self-start sm:self-auto">
             <div className="px-4 py-2 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 shadow-md flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي سجلات الشعبة:</span>
                <span className="text-sm font-black text-cyan-600 dark:text-cyan-400">
                  {(effectiveCommitteesCount + effectiveTechnicalCount + effectiveCorrespondenceCount + counts.archives + archiveStats.total).toLocaleString('en-US')}
                </span>
             </div>
           </div>
        </div>
        )}

        {/* البطاقات الرئيسية */}
        {activeTab === 'home' && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  {hasAnyUnit && (
                  <div className="w-full">
                      <div className="flex items-center justify-between mb-4 border-b pb-2">
                        <h3 className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>وحدات الشعبة</h3>
                        <span className="text-xs font-bold text-slate-400">3 وحدات تخصصية</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-4 justify-center">
                          {canView('committees') && (
                            <HomeCard 
                              id="committees" 
                              theme={theme} 
                              title="وحدة متابعة اللجان التحقيقية" 
                              desc="إدارة ومتابعة الأوامر الإدارية واللجان الرقابية" 
                              icon={<ShieldCheck className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} 
                              bg={theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50'} 
                              borderC={theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200'} 
                              count={effectiveCommitteesCount}
                              countLabel="لجنة"
                            />
                          )}
                          {(canView('generators') || canView('electronic_systems')) && (
                            <HomeCard 
                              id="technical" 
                              theme={theme} 
                              title="وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات" 
                              desc="المولدات السكنية ومتابعة الحوضيات وتتبع المركبات GPRS" 
                              icon={<Cpu className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} 
                              bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} 
                              borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} 
                              count={effectiveTechnicalCount}
                              countLabel="سجل نشط"
                            />
                          )}
                          {(canView('minister') || canView('deputy')) && (
                            <HomeCard 
                              id="correspondence" 
                              theme={theme} 
                              title="وحدة متابعة اجابات المراسلات" 
                              desc="المواقف والبريد المرفوع لمعالي الوزير والسيد الوكيل" 
                              icon={<MessageSquare className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} 
                              bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} 
                              borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} 
                              count={effectiveCorrespondenceCount}
                              countLabel="تقرير"
                            />
                          )}
                      </div>
                  </div>
                  )}

                  <div className="w-full">
                      <div className="flex items-center justify-between mb-4 border-b pb-2 mt-8">
                        <h3 className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>إدارة وأعمال الشعبة</h3>
                        <span className="text-xs font-bold text-slate-400">الإدارة اليومية والأرشفة</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 justify-center">
                          {visibleCards.length === 0 ? (
                            <div className={`col-span-full rounded-3xl p-8 text-center font-black ${theme === 'dark' ? 'bg-slate-900 text-slate-300 border border-slate-700' : 'bg-slate-50 text-slate-700 border border-slate-200'}`}>لا توجد صلاحيات مفعلة لهذا المستخدم داخل شعبة اللوجستية.</div>
                          ) : visibleCards.map((card) => <HomeCard key={card.id} theme={theme} {...card} />)}
                      </div>
                  </div>
               </div>
           </div>
        )}

        {/* عرض المحتوى */}
        {unauthorizedTab && <div className={`rounded-3xl p-8 text-center font-black border ${theme === 'dark' ? 'bg-rose-500/10 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>ليست لديك صلاحية لفتح هذه الواجهة.</div>}
        
        {/* الموقف الصباحي للشعبة */}
        {!unauthorizedTab && activeTab === 'morning_status' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionMorningStatusSection 
                    departmentId="logistics" 
                    departmentName="شعبة المتابعة اللوجستية" 
                    onBack={() => router.push('?tab=home')} 
                />
            </div>
        )}

        {/* بريد موظفي الشعبة المحال (قاعدة إشراف مسؤول الشعبة) */}
        {!unauthorizedTab && activeTab === 'staff_mail' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة المتابعة اللوجستية" />
            </div>
        )}

        {/* استمارة تقييم موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة المتابعة اللوجستية" permPrefix="logistics" />
            </div>
        )}

        {/* سجل حركات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="شعبة المتابعة اللوجستية" isDirectorView={false} />
            </div>
        )}

        {/* اقتراحات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'suggestions' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab="suggestions" departmentName="شعبة المتابعة اللوجستية" onBack={() => router.push('?tab=home')} />
            </div>
        )}

        {/* وحدة متابعة إجابات المراسلات */}
        {activeTab === 'correspondence' && !unauthorizedTab && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  <div className="w-full">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-3">
                          <Link 
                            href="/departments/logistics?tab=home"
                            className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-all shadow-sm flex items-center justify-center"
                            title="العودة للرئيسية"
                          >
                            <ArrowRight className="w-5 h-5"/>
                          </Link>
                          <div>
                            <h3 className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>وحدة متابعة إجابات المراسلات</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">متابعة المواقف والكتب والتقارير المرفوعة للوزارة</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                            إجمالي التقارير: {effectiveCorrespondenceCount} تقرير
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 gap-3 sm:gap-4 justify-center max-w-4xl mx-auto">
                          {canView('minister') && (
                            <HomeCard 
                              id="minister" 
                              theme={theme} 
                              title="تقارير السيد الوزير" 
                              icon={<FileText className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} 
                              desc="المواقف المرفوعة إلى مكتب السيد الوزير" 
                              bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} 
                              borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} 
                              count={counts.ministerReports}
                              countLabel="تقرير معتمد"
                            />
                          )}
                          {canView('deputy') && (
                            <HomeCard 
                              id="deputy" 
                              theme={theme} 
                              title="تقارير السيد الوكيل" 
                              icon={<FileText className="w-8 h-8 sm:w-12 sm:h-12 text-fuchsia-400"/>} 
                              desc="المواقف المرفوعة إلى مكتب السيد الوكيل" 
                              bg={theme === 'dark' ? 'bg-fuchsia-500/20' : 'bg-fuchsia-50'} 
                              borderC={theme === 'dark' ? 'border-fuchsia-500/50' : 'border-fuchsia-200'} 
                              count={counts.deputyReports}
                              countLabel="تقرير معتمد"
                            />
                          )}
                      </div>
                  </div>
              </div>
           </div>
        )}

        {/* وحدة المتابعة التقنية */}
        {activeTab === 'technical' && !unauthorizedTab && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  <div className="w-full">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-3">
                          <Link 
                            href="/departments/logistics?tab=home"
                            className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-all shadow-sm flex items-center justify-center"
                            title="العودة للرئيسية"
                          >
                            <ArrowRight className="w-5 h-5"/>
                          </Link>
                          <div>
                            <h3 className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">مواقف المولدات السكنية وأنظمة متابعة الحوضيات والتتبع اللاسلكي</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            إجمالي السجلات: {effectiveTechnicalCount} سجل
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 gap-3 sm:gap-4 justify-center max-w-4xl mx-auto">
                          {canView('generators') && (
                            <HomeCard 
                              id="generators" 
                              theme={theme} 
                              title="المولدات السكنية" 
                              icon={<Zap className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} 
                              desc="مواقف وتجهيز المولدات الأهلية وتوزيع الحصص" 
                              bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} 
                              borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} 
                              count={effectiveGeneratorsCount}
                              countLabel="موقف محافظة"
                            />
                          )}
                          {canView('electronic_systems') && (
                            <HomeCard 
                              id="electronic_systems" 
                              theme={theme} 
                              title="متابعة الأنظمة الإلكترونية" 
                              icon={<Radio className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400 animate-pulse"/>} 
                              desc="نظام متابعة الحوضيات ونظام تعقب المركبات (GPRS / GPS)" 
                              bg={theme === 'dark' ? 'bg-gradient-to-br from-cyan-950/40 via-slate-900/60 to-blue-950/40 shadow-lg shadow-cyan-500/10' : 'bg-gradient-to-br from-cyan-50 to-blue-50'} 
                              borderC={theme === 'dark' ? 'border-cyan-500/50 hover:border-cyan-400' : 'border-cyan-300 hover:border-cyan-500'} 
                              count={effectiveTankersCount + effectiveGprsCount}
                              countLabel="مركبة وجهاز"
                            />
                          )}
                      </div>
                  </div>
              </div>
           </div>
        )}

        {!unauthorizedTab && activeTab === 'committees' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><CommitteesTab dbUser={effectiveUser} user={user} DEPARTMENTS={DEPARTMENTS} /></div>}
        {!unauthorizedTab && activeTab === 'generators' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><GeneratorsTab dbUser={effectiveUser} user={user} /></div>}
        {!unauthorizedTab && activeTab === 'electronic_systems' && <div className="rounded-3xl p-3 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><ElectronicSystemsTab dbUser={effectiveUser} user={user} theme={theme} /></div>}
        {!unauthorizedTab && activeTab === 'minister' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><ReportsTab dbUser={effectiveUser} DEPARTMENTS={DEPARTMENTS} type="minister" /></div>}
        {!unauthorizedTab && activeTab === 'deputy' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><ReportsTab dbUser={effectiveUser} DEPARTMENTS={DEPARTMENTS} type="deputy" /></div>}
        {!unauthorizedTab && activeTab === 'incoming_mail' && <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="incoming" theme={theme} allowAddIncoming={true} /></div>}
        {!unauthorizedTab && activeTab === 'outgoing_mail' && <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="outgoing" theme={theme} allowAddIncoming={false} /></div>}
        {!unauthorizedTab && activeTab === 'archive' && <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50"><ArchivesTab dbUser={effectiveUser} theme={theme} /></div>}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('logistics_stationery') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="شعبة المتابعة اللوجستية" activeTab={activeTab} isAdmin={false} />
            </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function HomeCard(props: any) {
  return <UnifiedHomeCard {...props} />;
}

export default function LogisticsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-[#12201a] w-full flex items-center justify-center"><div className="animate-spin rounded-full border-4 border-cyan-500 border-t-transparent w-8 h-8 sm:w-12 sm:h-12"></div></div>}>
      <LogisticsContent />
    </Suspense>
  );
}