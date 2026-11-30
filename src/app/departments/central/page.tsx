"use client";
import { expandExternalPermissions } from '@/lib/departments';
import { isWriteLevel, hasStaffToolPerm, expandInternalDivisionPermissions } from '@/lib/permissionActions';
import { 
  Briefcase, Search, Send, Mail, PenTool, ClipboardList, BookOpen, 
  ShieldCheck, Droplet, Factory, Zap, MapPin, FileDown, FileSpreadsheet, 
  Building, Wrench, Warehouse, Truck, GraduationCap, TrendingUp, 
  CheckCircle, Plane, Calendar, Clock, X, Plus, Lightbulb, Users, Award, Archive, FolderArchive, Activity 
} from 'lucide-react';

import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';

import Link from 'next/link';

const DEPARTMENTS = ['بغداد'];
const PERMISSION_KEY = 'central_follow_up';
const COLLECTION_PREFIX = 'central';

import { exportAllEmptyReportsXlsx } from '@/lib/xlsxReports';
import { BRANCH_REPORTS } from '@/lib/branchReports';

import BranchMailSystem from '@/components/BranchMailSystem';
import UnifiedHomeCard from '@/components/HomeCard';
import { globalShowAlert } from '@/components/UIProvider';
import { isSupervisoryRole, isExternalInquiryUser, isInquiriesDivisionStaff, isProgrammerRole, isTopDepartmentLeadership, isDivisionSupervisory, isCommitteeInDivision, isSameDepartment } from '@/lib/departments';
import { listenUnifiedActivityLogs } from '@/lib/activityLog';
import { sanitizeUserRoleAndPermissions } from '@/lib/syncEngine';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useOrgChartLive, getLiveDivisionTitle, getLiveUnitTitle, getLiveUnitDesc } from '@/lib/orgChartUnits';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';
import { subscribeCount } from '@/lib/liveCount';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadAdminSecurity = () => import('../southern/components/AdminSecurity');
const AdminSecurity = dynamic(loadAdminSecurity, { ssr: false, loading: () => <TabLoading /> });
const loadProductsMovement = () => import('../southern/components/ProductsMovement');
const ProductsMovement = dynamic(loadProductsMovement, { ssr: false, loading: () => <TabLoading /> });
const loadFactoriesDepts = () => import('../southern/components/FactoriesDepts');
const FactoriesDepts = dynamic(loadFactoriesDepts, { ssr: false, loading: () => <TabLoading /> });
const loadBranchCategoryReportsDirectory = () => import('../southern/components/BranchCategoryReportsDirectory');
const BranchCategoryReportsDirectory = dynamic(loadBranchCategoryReportsDirectory, { ssr: false, loading: () => <TabLoading /> });
const loadBranchAdminArchiveHub = () => import('@/components/BranchAdminArchiveHub');
const BranchAdminArchiveHub = dynamic(loadBranchAdminArchiveHub, { ssr: false, loading: () => <TabLoading /> });
const loadBroadcastsComponent = () => import('@/components/BroadcastsComponent');
const BroadcastsComponent = dynamic(loadBroadcastsComponent, { ssr: false, loading: () => <TabLoading /> });
const loadInquiriesModule = () => import('@/components/InquiriesModule');
const InquiriesModule = dynamic(loadInquiriesModule, { ssr: false, loading: () => <TabLoading /> });
const loadBranchPositionsTab = () => import('@/components/BranchPositionsTab');
const BranchPositionsTab = dynamic(loadBranchPositionsTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffForwardedMailTab = () => import('@/components/DivisionStaffForwardedMailTab');
const DivisionStaffForwardedMailTab = dynamic(loadDivisionStaffForwardedMailTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffEvaluationTab = () => import('@/components/DivisionStaffEvaluationTab');
const DivisionStaffEvaluationTab = dynamic(loadDivisionStaffEvaluationTab, { ssr: false, loading: () => <TabLoading /> });
const loadDepartmentActivityLogsTab = () => import('@/components/DepartmentActivityLogsTab');
const DepartmentActivityLogsTab = dynamic(loadDepartmentActivityLogsTab, { ssr: false, loading: () => <TabLoading /> });
const loadCommitteesTab = () => import('../logistics/components/CommitteesTab');
const CommitteesTab = dynamic(loadCommitteesTab, { ssr: false, loading: () => <TabLoading /> });
const loadCentralEmployeeRecordManager = () => import('@/components/CentralEmployeeRecordManager');
const CentralEmployeeRecordManager = dynamic(loadCentralEmployeeRecordManager, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionMorningStatusSection = () => import('@/components/DivisionMorningStatusSection');
const DivisionMorningStatusSection = dynamic(loadDivisionMorningStatusSection, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadAdminSecurity().catch(() => {}); loadProductsMovement().catch(() => {}); loadFactoriesDepts().catch(() => {}); loadBranchCategoryReportsDirectory().catch(() => {}); loadBranchAdminArchiveHub().catch(() => {}); loadBroadcastsComponent().catch(() => {}); loadInquiriesModule().catch(() => {}); loadBranchPositionsTab().catch(() => {}); loadDivisionStaffForwardedMailTab().catch(() => {}); loadDivisionStaffEvaluationTab().catch(() => {}); loadDepartmentActivityLogsTab().catch(() => {}); loadCommitteesTab().catch(() => {}); loadCentralEmployeeRecordManager().catch(() => {}); loadDivisionMorningStatusSection().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

function CentralContent() {
  const { user, profile, loading } = useAuth() as any;
  const dbUser = profile || user || {};
  const orgChartData = useOrgChartLive();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');

  const [counts, setCounts] = useState({
    staffMail: 0,
    staffEvaluations: 0,
    staffActivity: 0,
    archive: 0,
    stationery: 0,
    inquiries: 0,
    committees: 0,
  });

  useEffect(() => {
    const qStaffMail = query(
      collection(db, 'admin_mail'),
      where('recipientDept', 'in', ['المتابعة المركزية', 'شعبة المتابعة المركزية', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد'])
    );
    const unsubStaffMail = subscribeCount(qStaffMail, (cnt) => {
      setCounts((prev) => ({ ...prev, staffMail: cnt }));
    }, (err) => console.log('Central staffMail listener error:', err));

    const qStaffEval = query(
      collection(db, 'division_staff_evaluations'),
      where('department', 'in', ['المتابعة المركزية', 'شعبة المتابعة المركزية', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد'])
    );
    const unsubStaffEval = subscribeCount(qStaffEval, (cnt) => {
      setCounts((prev) => ({ ...prev, staffEvaluations: cnt }));
    }, (err) => console.log('Central staffEval listener error:', err));

    const unsubActivity = listenUnifiedActivityLogs((allLogs) => {
      const cnt = allLogs.filter(l => isSameDepartment(l.department || l.departmentName || '', 'شعبة المتابعة المركزية')).length;
      setCounts((prev) => ({ ...prev, staffActivity: cnt }));
    }, { includeOperationalBackfill: false, maxLimit: 400, days: 1 }); // عدّاد خفيف: عمليات اليوم فقط (كان يقرأ آلاف الوثائق مع كل فتح للصفحة)

    const qArchive = collection(db, 'central_incoming_mail');
    const unsubArchive = subscribeCount(qArchive, (cnt) => {
      setCounts((prev) => ({ ...prev, archive: cnt }));
    }, (err) => console.log('Central archive listener error:', err));

    const qStationery = query(
      collection(db, 'admin_broadcasts'),
      where('department', 'in', ['المتابعة المركزية', 'شعبة المتابعة المركزية', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد'])
    );
    const unsubStationery = subscribeCount(qStationery, (cnt) => {
      setCounts((prev) => ({ ...prev, stationery: cnt }));
    }, (err) => console.log('Central stationery listener error:', err));

    const qInquiries = collection(db, 'admin_inquiries');
    const unsubInquiries = subscribeCount(qInquiries, (cnt) => {
      setCounts((prev) => ({ ...prev, inquiries: cnt }));
    }, (err) => console.log('Central inquiries listener error:', err));

    const qCommittees = collection(db, 'committees');
    const unsubCommittees = onSnapshot(qCommittees, (snap) => {
      let cCnt = 0;
      snap.forEach((d) => {
        if (isCommitteeInDivision(d.data(), 'central')) cCnt++;
      });
      setCounts((prev) => ({ ...prev, committees: cCnt }));
    }, (err) => console.log('Central committees listener error:', err));

    return () => {
      unsubStaffMail();
      unsubStaffEval();
      unsubActivity();
      unsubArchive();
      unsubStationery();
      unsubInquiries();
      unsubCommittees();
    };
  }, []);

  const displayFullName = dbUser?.name || user?.displayName || user?.name || 'مستخدم';
  const resolveUserName = (s: string) => s;

  useEffect(() => {
    const currentTheme = localStorage.getItem('opdc_theme') || 'dark';
    setTheme(currentTheme);
    const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', handleThemeChange);
    return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => { if (!loading && !user) router.replace('/auth/login'); }, [user, loading, router]);

  const rawEffectiveUser = dbUser
    ? {
        ...profile,
        ...dbUser,
        permissions: profile?.permissionsCustomized ? profile.permissions : (dbUser.permissions || profile?.permissions || {}),
        permissionsCustomized: Boolean(profile?.permissionsCustomized || dbUser?.permissionsCustomized),
      }
    : (profile || user || {});
  const effectiveUser = expandExternalPermissions(expandInternalDivisionPermissions(sanitizeUserRoleAndPermissions(rawEffectiveUser)));

  const isProgrammer = isProgrammerRole(effectiveUser);
  const isTopLeader = isTopDepartmentLeadership(effectiveUser);
  // كادر الشعبة لا يُعامل كجهة خارجية حتى لو بقيت في حسابه حقول جهة قديمة
  const isExternal = isExternalInquiryUser(effectiveUser) && !isInquiriesDivisionStaff(effectiveUser);
  const isLeadership = isDivisionSupervisory(effectiveUser, 'central');
  const isSupervisory = isLeadership;
  // أدوات متابعة الموظفين: للمسؤول تلقائياً، ولغيره حسب صلاحيات الصفحات
  const staffToolOk = (t: string) => isSupervisory || hasStaffToolPerm(effectiveUser, 'central', t);

  const canViewTab = (key: string) => {
    if (isProgrammer) return true;
    const perms = effectiveUser?.permissions || {};
    if (effectiveUser?.permissionsCustomized) {
      return perms[key] === 'view' || isWriteLevel(perms[key]) || perms[key] === true;
    }
    if (isTopLeader || isLeadership) return true;
    const p = perms[key];
    return p === 'view' || isWriteLevel(p) || p === true;
  };

  useEffect(() => {
    if (isExternal) {
      const hasPositions = canViewTab('central_positions') || canViewTab('central_admin') || canViewTab('central_products') || canViewTab('central_factories') || canViewTab('central_stations');
      const hasInquiries = canViewTab('central_inquiries') || canViewTab('admin_inquiries');

      if (activeTab === 'inquiries' && !hasInquiries && hasPositions) {
        router.replace('/departments/central?tab=positions');
      } else if (activeTab !== 'inquiries' && activeTab !== 'positions' && !['admin', 'products', 'factories', 'stations'].includes(activeTab) && !(['u_elec_stations', 'u_depots_private_trans'].includes(activeTab) && canViewTab(activeTab))) {
        if (hasInquiries) {
          router.replace('/departments/central?tab=inquiries');
        } else if (hasPositions) {
          router.replace('/departments/central?tab=positions');
        } else {
          router.replace('/');
        }
      }
    }
  }, [isExternal, activeTab, router, dbUser]);

  const canView =
    isProgrammer ||
    isTopLeader ||
    isLeadership ||
    isExternal ||
    effectiveUser?.permissions?.[PERMISSION_KEY] === 'view' ||
    isWriteLevel(effectiveUser?.permissions?.[PERMISSION_KEY]) ||
    ['u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans', 'central_positions', 'central_admin', 'central_products', 'central_factories', 'central_stations', 'central_incoming_mail', 'central_outgoing_mail', 'central_archive', 'central_stationery', 'central_inquiries'].some((k) => canViewTab(k));

  const tabPermMap: Record<string, string> = {
    positions: 'central_positions',
    admin: 'central_admin',
    products: 'central_products',
    factories: 'central_factories',
    stations: 'central_stations',
    u_tech_hq: 'u_tech_hq',
    u_tech_baghdad: 'u_tech_baghdad',
    u_elec_stations: 'u_elec_stations',
    u_depots_private_trans: 'u_depots_private_trans',
    u_heavy_trans: 'u_heavy_trans',
    incoming_mail: 'central_incoming_mail',
    outgoing_mail: 'central_outgoing_mail',
    archive: 'central_archive',
    stationery: 'central_stationery',
    instructions_circulars: 'central_instructions_circulars',
    forms: 'central_forms',
    committees: 'committees',
  };

  let unauthorizedTab = false;
  if (isExternal) {
    if (activeTab === 'inquiries') {
      const hasInquiries = canViewTab('central_inquiries') || canViewTab('admin_inquiries');
      const hasPositions = canViewTab('central_positions') || canViewTab('central_admin') || canViewTab('central_products');
      if (!hasInquiries && hasPositions) {
        unauthorizedTab = true;
      }
    } else if (['u_elec_stations', 'u_depots_private_trans'].includes(activeTab)) {
      if (!canViewTab(activeTab)) unauthorizedTab = true;
    } else if (['positions', 'admin', 'products', 'factories', 'stations', 'committees'].includes(activeTab)) {
      const hasPositions = canViewTab('central_positions') || canViewTab('central_admin') || canViewTab('central_products') || canViewTab('central_factories') || canViewTab('central_stations') || canViewTab('committees');
      if (!hasPositions && activeTab !== 'committees') {
        unauthorizedTab = true;
      }
    } else {
      unauthorizedTab = true;
    }
  } else {
    if (['staff_mail', 'staff_evaluations', 'staff_activity_log'].includes(activeTab) && !staffToolOk(activeTab)) {
      unauthorizedTab = true;
    }
    if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'inquiries', 'archive', 'admin_archive', 'committees'].includes(activeTab)) {
      if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
        unauthorizedTab = true;
      }
    }
    if (activeTab === 'inquiries' && !canViewTab('central_inquiries') && !canViewTab('admin_inquiries')) {
      unauthorizedTab = true;
    }
    if (activeTab === 'archive' && !canViewTab('central_archive') && !canViewTab('u_central_archive')) {
      unauthorizedTab = true;
    }
  }

  const hasAnyUnit = canViewTab('u_tech_hq') || canViewTab('u_tech_baghdad') || canViewTab('u_elec_stations') || canViewTab('u_depots_private_trans') || canViewTab('u_heavy_trans');

  const handleDownloadAllEmpty = () => {
    exportAllEmptyReportsXlsx('الشعبة المركزية', BRANCH_REPORTS, DEPARTMENTS).catch(e => {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل المواقف الفارغة.');
    });
  };

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20">
        {unauthorizedTab && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-500/10 border-rose-500/30 text-rose-200">
            ليست لديك صلاحية لفتح هذه الواجهة.
          </div>
        )}

        {activeTab === 'home' && !isExternal && <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print opdc-div-hero">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-cyan-500/20 border-cyan-500/50"><MapPin className="w-7 h-7 text-cyan-400" /></div>
            <div>
              <h2 className={`text-2xl font-black tracking-tight text-slate-900 dark:text-white`}>
                {getLiveDivisionTitle(orgChartData, 'branch_central', 'شعبة المتابعة المركزية')}
              </h2>
              <p className={`text-sm font-bold mt-1 text-cyan-700 dark:text-cyan-400`}>مقر الشركة وهيأة توزيع بغداد (الرصافة والكرخ)</p>
            </div>
          </div>
        </div>}

        {activeTab === 'home' && !isExternal && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
          {canView ? <div className="space-y-8 w-full">
            {hasAnyUnit && (
            <div className="w-full">
                <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">وحدات الشعبة</h3>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                    5 وحدات تخصصية وميدانية
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-6 justify-center items-stretch">
                    {canViewTab('u_tech_hq') && (
                      <HomeCard 
                        href="/departments/central?tab=u_tech_hq" 
                        theme={theme} 
                        badge="مقر الشركة" 
                        count={12} 
                        countLabel="أقسام وهيآت" 
                        title={getLiveUnitTitle(orgChartData, 'u_general_hq', getLiveUnitTitle(orgChartData, 'u_tech_hq', 'وحدة المتابعة العامة في مقر الشركة'))} 
                        icon={<Building className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_general_hq', getLiveUnitDesc(orgChartData, 'u_tech_hq', 'متابعة أقسام وهيآت مقر الشركة'))} 
                      />
                    )}
                    {canViewTab('u_tech_baghdad') && (
                      <HomeCard 
                        href="/departments/central?tab=u_tech_baghdad" 
                        theme={theme} 
                        badge="توزيع بغداد" 
                        count={2} 
                        countLabel="فرعي الرصافة والكرخ" 
                        title={getLiveUnitTitle(orgChartData, 'u_tech_baghdad', 'وحدة المتابعة الفنية لهيأة توزيع بغداد')} 
                        icon={<Wrench className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_tech_baghdad', 'الرصافة والكرخ والفروع التابعة')} 
                      />
                    )}
                    {canViewTab('u_elec_stations') && (
                      <HomeCard 
                        href="/departments/central?tab=u_elec_stations" 
                        theme={theme} 
                        badge="محطات الكهرباء" 
                        count={8} 
                        countLabel="محطات توليد طاقة" 
                        title={getLiveUnitTitle(orgChartData, 'u_elec_stations', 'وحدة متابعة محطات الكهرباء')} 
                        icon={<Zap className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_elec_stations', 'مواقف وتجهيز محطات توليد الطاقة')} 
                      />
                    )}
                    {canViewTab('u_depots_private_trans') && (
                      <HomeCard 
                        href="/departments/central?tab=u_depots_private_trans" 
                        theme={theme} 
                        badge="المستودعات والناقلة" 
                        count={14} 
                        countLabel="مستودعات وشركات" 
                        title={getLiveUnitTitle(orgChartData, 'u_depots_private_trans', 'وحدة متابعة المستودعات والشركات الناقلة الأهلية')} 
                        icon={<Warehouse className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_depots_private_trans', 'مستودعات بغداد والشركات المتعاقدة')} 
                      />
                    )}
                    {canViewTab('u_heavy_trans') && (
                      <HomeCard 
                        href="/departments/central?tab=u_heavy_trans" 
                        theme={theme} 
                        badge="النقل والتكييل" 
                        count={6} 
                        countLabel="نشاطات ومحاور" 
                        title={getLiveUnitTitle(orgChartData, 'u_transport_cabling', getLiveUnitTitle(orgChartData, 'u_heavy_trans', 'وحدة متابعة نشاط النقل والتكييل'))} 
                        icon={<Truck className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_transport_cabling', getLiveUnitDesc(orgChartData, 'u_heavy_trans', 'عمليات التكييل وحركة النقل الثقيل'))} 
                      />
                    )}
                </div>
            </div>
            )}
            <div className="w-full">
                <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700 mt-8">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">إدارة وأعمال الشعبة</h3>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                    7 أقسام عمل ومتابعة
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch">
                  {/* الموقف الصباحي للشعبة - متاح لكافة كادر الشعبة */}
                  <HomeCard 
                    href="/departments/central?tab=morning_status" 
                    theme={theme} 
                    badge="موقف يومي" 
                    count="يومي" 
                    countLabel="موقف معتمد" 
                    title="الموقف الصباحي للشعبة" 
                    desc="حضور وغياب وإجازات واستئذانات كادر الشعبة والوحدات التابعة" 
                    icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} 
                  />
                  {isSupervisory && (
                    <>
                      <HomeCard href="/departments/central?tab=staff_mail" theme={theme} badge="المراسلات" count={counts.staffMail} countLabel="كتاب محال" title="بريد موظفي الشعبة المحال" desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة" icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} />
                      <HomeCard href="/departments/central?tab=staff_evaluations" theme={theme} badge="تقييم الأداء" count={counts.staffEvaluations} countLabel="تقييم أداء" title="تقييم موظفي الشعبة" desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري" icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} />
                      <HomeCard href="/departments/central?tab=staff_activity_log" theme={theme} badge="سجل النشاط" count={counts.staffActivity} countLabel="حركة يومية" title="سجل حركات موظفي الشعبة" desc="متابعة العمليات والحركات اليومية لكادر الشعبة" icon={<Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} />
                    </>
                  )}
                  {(canViewTab('central_positions') || canViewTab('central_admin') || canViewTab('central_products') || canViewTab('central_factories') || canViewTab('central_stations')) && (
                      <HomeCard href="/departments/central?tab=positions" theme={theme} badge="21 موقف رسمي" badgeColor="bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/40" count={21} countLabel="موقف رسمي" title="المواقف" desc="الإدارة والأمن، حركة المنتجات، المعامل والدوائر" icon={<FileSpreadsheet className="w-8 h-8 sm:w-12 sm:h-12 text-teal-400"/>} />
                  )}
                  {(canViewTab('central_incoming_mail') || canViewTab('central_outgoing_mail') || canViewTab('central_archive') || canViewTab('u_central_archive') || canViewTab('central_admin')) && (
                      <HomeCard href="/departments/central?tab=admin_archive" theme={theme} badge="الأرشيف المركزي" count={counts.archive} countLabel="كتاب وأرشيف" title="الإدارة والأرشفة" desc="البريد الوارد، البريد الصادر، الأرشفة والمراسلات" icon={<FolderArchive className="w-8 h-8 sm:w-12 sm:h-12 text-indigo-400"/>} />
                  )}
                  {canViewTab('central_stationery') && <HomeCard href="/departments/central?tab=stationery" theme={theme} badge="الطلبات" count={counts.stationery} countLabel="طلب واحتياج" title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات وتجهيزات" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} />}
                  {(canViewTab('central_inquiries') || canViewTab('admin_inquiries')) && <HomeCard href="/departments/central?tab=inquiries" theme={theme} badge="المراجعين" count={counts.inquiries} countLabel="طلب واستفسار" title="متابعة الاستعلامات" desc="طلبات مراجعي الشعبة" icon={<Search className="w-8 h-8 sm:w-12 sm:h-12 text-indigo-400"/>} />}
                </div>
            </div>
          </div> : <div className="text-center text-slate-400 font-black p-10">لا توجد صلاحية لعرض هذه الشعبة</div>}
        </div>}
        
        {!unauthorizedTab && activeTab === 'morning_status' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
            <DivisionMorningStatusSection 
              departmentId="central" 
              departmentName="شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد" 
              onBack={() => router.push('/departments/central?tab=home')} 
            />
          </div>
        )}

        {/* موقف اللجان التحقيقية والدائمية للشعبة بتصميم وحدة اللجان الموحد */}
        {!unauthorizedTab && activeTab === 'committees' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
            <CommitteesTab 
              dbUser={effectiveUser} 
              user={user} 
              DEPARTMENTS={DEPARTMENTS} 
              divisionScope="central" 
              divisionName="شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد" 
            />
          </div>
        )}

        {/* بريد موظفي الشعبة المحال */}
        {!unauthorizedTab && activeTab === 'staff_mail' && staffToolOk('staff_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="المتابعة المركزية" />
            </div>
        )}

        {/* تقييم موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && staffToolOk('staff_evaluations') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="المتابعة المركزية" permPrefix="central" />
            </div>
        )}

        {/* سجل حركات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && staffToolOk('staff_activity_log') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="المتابعة المركزية" isDirectorView={false} />
            </div>
        )}

        {/* اقتراحات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'suggestions' && staffToolOk('suggestions') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab="suggestions" departmentName="شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد" onBack={() => router.push('/departments/central?tab=home')} />
            </div>
        )}
        
        {activeTab === 'positions' && (canViewTab('central_positions') || canViewTab('central_admin') || canViewTab('central_products') || canViewTab('central_factories')) && (
          <BranchPositionsTab
            departmentName="شعبة المتابعة المركزية"
            theme={theme}
            canView={canView}
            canViewTab={canViewTab}
            baseHref="/departments/central"
            tabPrefix="central"
            dbUser={dbUser}
            onDownloadAllEmpty={handleDownloadAllEmpty}
          />
        )}

        {activeTab === 'admin' && canViewTab('central_admin') && <Panel theme={theme}><AdminSecurity dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_admin" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'products' && canViewTab('central_products') && <Panel theme={theme}><ProductsMovement dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_products" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'factories' && canViewTab('central_factories') && <Panel theme={theme}><FactoriesDepts dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_factories" collectionPrefix={COLLECTION_PREFIX} /></Panel>}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('central_stationery') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="المتابعة المركزية" activeTab={activeTab} isAdmin={false} />
            </div>
        )}

        {!unauthorizedTab && ['admin_archive', 'incoming_mail', 'outgoing_mail', 'archive'].includes(activeTab) && (
            <BranchAdminArchiveHub 
              departmentName="المتابعة المركزية" 
              theme={theme} 
              title="الإدارة والأرشفة"
              initialSubTab={activeTab === 'outgoing_mail' ? 'outgoing' : activeTab === 'archive' ? 'archive' : 'incoming'}
            />
        )}

        {!unauthorizedTab && activeTab === 'inquiries' && (canViewTab('central_inquiries') || canViewTab('admin_inquiries')) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <InquiriesModule displayFullName={displayFullName} resolveUserName={resolveUserName} />
            </div>
        )}

        {/* وحدة متابعة المستودعات والشركات الناقلة الأهلية: موقفان أسبوعيان (الأول التفصيلي والثاني هيأة توزيع بغداد) */}
        {!unauthorizedTab && activeTab === 'u_depots_private_trans' && canViewTab('u_depots_private_trans') && (
          <Panel theme={theme}>
            <BranchCategoryReportsDirectory
              category="depots"
              categoryTitle="وحدة متابعة المستودعات والشركات الناقلة الأهلية"
              categoryIcon={<Warehouse className="w-6 h-6 text-emerald-400" />}
              accentColor="emerald"
              dbUser={dbUser}
              DEPARTMENTS={DEPARTMENTS}
              theme={theme}
              permissionKey="u_depots_private_trans"
              collectionPrefix="central"
            />
          </Panel>
        )}

        {/* وحدة متابعة محطات الكهرباء: موقفان يوميان (محطات الكهرباء العاملة وموقف الدائرة الفنية) */}
        {!unauthorizedTab && activeTab === 'u_elec_stations' && canViewTab('u_elec_stations') && (
          <Panel theme={theme}>
            <BranchCategoryReportsDirectory
              category="electricity"
              categoryTitle="وحدة متابعة محطات الكهرباء"
              categoryIcon={<Zap className="w-6 h-6 text-amber-400" />}
              accentColor="amber"
              dbUser={dbUser}
              DEPARTMENTS={DEPARTMENTS}
              theme={theme}
              permissionKey="u_elec_stations"
              collectionPrefix="central"
            />
          </Panel>
        )}

        {!unauthorizedTab && ['u_tech_hq', 'u_tech_baghdad', 'u_heavy_trans'].includes(activeTab) && canViewTab(activeTab) && (
            <div className="rounded-3xl p-6 sm:p-8 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50 space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/50 flex items-center justify-center">
                            {activeTab === 'u_tech_hq' && <Building className="w-6 h-6 text-cyan-400" />}
                            {activeTab === 'u_tech_baghdad' && <Wrench className="w-6 h-6 text-cyan-400" />}
                            {activeTab === 'u_heavy_trans' && <Truck className="w-6 h-6 text-cyan-400" />}
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">
                                {activeTab === 'u_tech_hq' && 'وحدة المتابعة العامة في مقر الشركة'}
                                {activeTab === 'u_tech_baghdad' && 'وحدة المتابعة الفنية لهيأة توزيع بغداد'}
                                {activeTab === 'u_heavy_trans' && 'وحدة متابعة نشاط النقل والتكييل'}
                            </h3>
                            <p className="text-xs text-slate-400 font-bold mt-0.5">
                                {activeTab === 'u_tech_hq' && 'متابعة تقارير ومواقف ومراسلات أقسام وهيآت مقر الشركة'}
                                {activeTab === 'u_tech_baghdad' && 'متابعة الأعمال والمواقف الفنية لهيأة توزيع بغداد (فرعي الرصافة والكرخ)'}
                                {activeTab === 'u_heavy_trans' && 'متابعة حركة الشاحنات والتكييل والعدادات وعمليات النقل الثقيل'}
                            </p>
                        </div>
                    </div>
                    <Link href="/departments/central?tab=home" className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-xs border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white">
                        الرئيسية للشعبة
                    </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="font-black text-cyan-600 dark:text-cyan-400 text-sm">مواقف الوحدة وسجلاتها</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                            يمكنك استعراض وتدقيق المواقف المرفوعة الخاصة بهذه الوحدة أو رفع تقارير الجولات والزيارات الميدانية.
                        </p>
                        <Link href="/departments/central?tab=positions" className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs rounded-xl shadow-md transition">
                            <FileSpreadsheet className="w-4 h-4" /> استعراض المواقف
                        </Link>
                    </div>

                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="font-black text-amber-500 text-sm">البريد والمخاطبات الخاصة بالوحدة</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                            متابعة الكتب الرسمية والإحالات والمخاطبات الصادرة والواردة المتعلقة بمهام هذه الوحدة.
                        </p>
                        <div className="flex gap-2">
                            <Link href="/departments/central?tab=incoming_mail" className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs rounded-xl shadow transition">
                                <Mail className="w-3.5 h-3.5" /> البريد الوارد
                            </Link>
                            <Link href="/departments/central?tab=outgoing_mail" className="inline-flex items-center gap-2 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl shadow transition">
                                <Send className="w-3.5 h-3.5" /> البريد الصادر
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function Panel({ children }: any) { return <div className="rounded-3xl p-5 sm:p-6 shadow-md border bg-white/95 border-slate-200/90 dark:bg-slate-900/80 dark:border-slate-800/80 transition-colors duration-150">{children}</div>; }
function HomeCard(props: any) {
  return <UnifiedHomeCard {...props} />;
}

export default function CentralPage() {
  return <Suspense fallback={null}><CentralContent /></Suspense>;
}
