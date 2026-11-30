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

const DEPARTMENTS = ['البصرة', 'ميسان', 'ذي قار', 'واسط'];
const PERMISSION_KEY = 'southern_follow_up';
const COLLECTION_PREFIX = 'south';

import { exportAllEmptyReportsXlsx } from '@/lib/xlsxReports';
import { BRANCH_REPORTS } from '@/lib/branchReports';

import BranchMailSystem from '@/components/BranchMailSystem';
import UnifiedHomeCard from '@/components/HomeCard';
import { globalShowAlert } from '@/components/UIProvider';
import { sanitizeUserRoleAndPermissions } from '@/lib/syncEngine';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useOrgChartLive, getLiveDivisionTitle, getLiveUnitTitle, getLiveUnitDesc } from '@/lib/orgChartUnits';
import { isSupervisoryRole, isProgrammerRole, isTopDepartmentLeadership, isDivisionSupervisory, isCommitteeInDivision, isSameDepartment } from '@/lib/departments';
import { listenUnifiedActivityLogs } from '@/lib/activityLog';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';
import { subscribeCount } from '@/lib/liveCount';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadAdminSecurity = () => import('./components/AdminSecurity');
const AdminSecurity = dynamic(loadAdminSecurity, { ssr: false, loading: () => <TabLoading /> });
const loadProductsMovement = () => import('./components/ProductsMovement');
const ProductsMovement = dynamic(loadProductsMovement, { ssr: false, loading: () => <TabLoading /> });
const loadFactoriesDepts = () => import('./components/FactoriesDepts');
const FactoriesDepts = dynamic(loadFactoriesDepts, { ssr: false, loading: () => <TabLoading /> });
const loadStationsGenerators = () => import('./components/StationsGenerators');
const StationsGenerators = dynamic(loadStationsGenerators, { ssr: false, loading: () => <TabLoading /> });
const loadBranchAdminArchiveHub = () => import('@/components/BranchAdminArchiveHub');
const BranchAdminArchiveHub = dynamic(loadBranchAdminArchiveHub, { ssr: false, loading: () => <TabLoading /> });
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
const loadBranchPositionsTab = () => import('@/components/BranchPositionsTab');
const BranchPositionsTab = dynamic(loadBranchPositionsTab, { ssr: false, loading: () => <TabLoading /> });
const loadCommitteesTab = () => import('../logistics/components/CommitteesTab');
const CommitteesTab = dynamic(loadCommitteesTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionMorningStatusSection = () => import('@/components/DivisionMorningStatusSection');
const DivisionMorningStatusSection = dynamic(loadDivisionMorningStatusSection, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadAdminSecurity().catch(() => {}); loadProductsMovement().catch(() => {}); loadFactoriesDepts().catch(() => {}); loadStationsGenerators().catch(() => {}); loadBranchAdminArchiveHub().catch(() => {}); loadBroadcastsComponent().catch(() => {}); loadDivisionStaffForwardedMailTab().catch(() => {}); loadDivisionStaffEvaluationTab().catch(() => {}); loadDepartmentActivityLogsTab().catch(() => {}); loadCentralEmployeeRecordManager().catch(() => {}); loadBranchPositionsTab().catch(() => {}); loadCommitteesTab().catch(() => {}); loadDivisionMorningStatusSection().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

function SouthernContent() {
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
    committees: 0,
  });

  useEffect(() => {
    const qStaffMail = query(
      collection(db, 'admin_mail'),
      where('recipientDept', 'in', ['شعبة متابعة الجنوبية وواسط', 'شعبة متابعة المنطقة الجنوبية وفرع واسط'])
    );
    const unsubStaffMail = subscribeCount(qStaffMail, (cnt) => {
      setCounts((prev) => ({ ...prev, staffMail: cnt }));
    }, (err) => console.log('Southern staffMail listener error:', err));

    const qStaffEval = query(
      collection(db, 'division_staff_evaluations'),
      where('department', 'in', ['شعبة متابعة الجنوبية وواسط', 'شعبة متابعة المنطقة الجنوبية وفرع واسط'])
    );
    const unsubStaffEval = subscribeCount(qStaffEval, (cnt) => {
      setCounts((prev) => ({ ...prev, staffEvaluations: cnt }));
    }, (err) => console.log('Southern staffEval listener error:', err));

    const unsubActivity = listenUnifiedActivityLogs((allLogs) => {
      const cnt = allLogs.filter(l => isSameDepartment(l.department || l.departmentName || '', 'شعبة المنطقة الجنوبية')).length;
      setCounts((prev) => ({ ...prev, staffActivity: cnt }));
    }, { includeOperationalBackfill: false, maxLimit: 400, days: 1 }); // عدّاد خفيف: عمليات اليوم فقط (كان يقرأ آلاف الوثائق مع كل فتح للصفحة)

    const qArchive = collection(db, 'south_incoming_mail');
    const unsubArchive = subscribeCount(qArchive, (cnt) => {
      setCounts((prev) => ({ ...prev, archive: cnt }));
    }, (err) => console.log('Southern archive listener error:', err));

    const qStationery = query(
      collection(db, 'admin_broadcasts'),
      where('department', 'in', ['شعبة متابعة الجنوبية وواسط', 'شعبة متابعة المنطقة الجنوبية وفرع واسط'])
    );
    const unsubStationery = subscribeCount(qStationery, (cnt) => {
      setCounts((prev) => ({ ...prev, stationery: cnt }));
    }, (err) => console.log('Southern stationery listener error:', err));

    const qCommittees = collection(db, 'committees');
    const unsubCommittees = onSnapshot(qCommittees, (snap) => {
      let cCnt = 0;
      snap.forEach((d) => {
        if (isCommitteeInDivision(d.data(), 'south')) cCnt++;
      });
      setCounts((prev) => ({ ...prev, committees: cCnt }));
    }, (err) => console.log('Southern committees listener error:', err));

    return () => {
      unsubStaffMail();
      unsubStaffEval();
      unsubActivity();
      unsubArchive();
      unsubStationery();
      unsubCommittees();
    };
  }, []);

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
  const isLeadership = isDivisionSupervisory(effectiveUser, 'southern');
  const isSupervisory = isLeadership;
  // أدوات متابعة الموظفين: للمسؤول تلقائياً، ولغيره حسب صلاحيات الصفحات
  const staffToolOk = (t: string) => isSupervisory || hasStaffToolPerm(effectiveUser, 'southern', t);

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

  const canView =
    isProgrammer ||
    isTopLeader ||
    isLeadership ||
    effectiveUser?.permissions?.[PERMISSION_KEY] === 'view' ||
    isWriteLevel(effectiveUser?.permissions?.[PERMISSION_KEY]) ||
    effectiveUser?.permissions?.[PERMISSION_KEY] === true ||
    ['u_depots_south', 'u_tech_south', 'southern_positions', 'southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'southern_incoming_mail', 'southern_outgoing_mail', 'southern_archive', 'southern_stationery'].some((k) => canViewTab(k));

  const tabPermMap: Record<string, string> = {
    positions: 'southern_positions',
    admin: 'southern_admin',
    products: 'southern_products',
    factories: 'southern_factories',
    stations: 'southern_stations',
    u_depots_south: 'u_depots_south',
    u_tech_south: 'u_tech_south',
    incoming_mail: 'southern_incoming_mail',
    outgoing_mail: 'southern_outgoing_mail',
    archive: 'southern_archive',
    stationery: 'southern_stationery',
    instructions_circulars: 'southern_instructions_circulars',
    forms: 'southern_forms',
    committees: 'committees',
  };

  let unauthorizedTab = false;
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log'].includes(activeTab) && !staffToolOk(activeTab)) {
    unauthorizedTab = true;
  }
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'admin_archive', 'committees'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }

  const hasAnyUnit = canViewTab('u_depots_south') || canViewTab('u_tech_south');

  const handleDownloadAllEmpty = () => {
    exportAllEmptyReportsXlsx('شعبة متابعة الجنوبية وواسط', BRANCH_REPORTS, DEPARTMENTS).catch(e => {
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

        {activeTab === 'home' && <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print opdc-div-hero">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-emerald-500/20 border-emerald-500/50"><MapPin className="w-7 h-7 text-emerald-400" /></div>
            <div>
              <h2 className={`text-2xl font-black tracking-tight text-slate-900 dark:text-white`}>
                {getLiveDivisionTitle(orgChartData, 'branch_southern', 'شعبة متابعة المنطقة الجنوبية وفرع واسط')}
              </h2>
              <p className={`text-sm font-bold mt-1 text-emerald-700 dark:text-emerald-400`}>البصرة، ميسان، ذي قار، واسط</p>
            </div>
          </div>
        </div>}

        {activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
          {canView ? <div className="space-y-8 w-full">
            {hasAnyUnit && (
            <div className="w-full">
                <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">وحدات الشعبة</h3>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    وحدتان تخصصيتان
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch">
                    {canViewTab('u_depots_south') && (
                      <HomeCard 
                        href="/departments/southern?tab=u_depots_south" 
                        theme={theme} 
                        badge="المستودعات والناقلة" 
                        count={4} 
                        countLabel="فروع ومستودعات" 
                        title={getLiveUnitTitle(orgChartData, 'u_depots_southern', getLiveUnitTitle(orgChartData, 'u_depots_south', 'وحدة المستودعات والشركات الناقلة الأهلية'))} 
                        icon={<Warehouse className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_depots_southern', getLiveUnitDesc(orgChartData, 'u_depots_south', 'مستودعات وشركات النقل في الجنوب وواسط'))} 
                      />
                    )}
                    {canViewTab('u_tech_south') && (
                      <HomeCard 
                        href="/departments/southern?tab=u_tech_south" 
                        theme={theme} 
                        badge="المتابعة الفنية" 
                        count={4} 
                        countLabel="فروع متابعة" 
                        title={getLiveUnitTitle(orgChartData, 'u_tech_southern', getLiveUnitTitle(orgChartData, 'u_tech_south', 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط'))} 
                        icon={<Wrench className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} 
                        desc={getLiveUnitDesc(orgChartData, 'u_tech_southern', getLiveUnitDesc(orgChartData, 'u_tech_south', 'المتابعة الفنية للمحافظات الجنوبية'))} 
                      />
                    )}
                </div>
            </div>
            )}
            <div className="w-full">
                <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700 mt-8">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">إدارة وأعمال الشعبة</h3>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                    6 أقسام عمل ومتابعة
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 sm:gap-4 justify-center items-stretch">
                  {/* الموقف الصباحي للشعبة - متاح لكافة كادر الشعبة */}
                  <HomeCard 
                    href="/departments/southern?tab=morning_status" 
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
                      <HomeCard href="/departments/southern?tab=staff_mail" theme={theme} badge="المراسلات" count={counts.staffMail} countLabel="كتاب محال" title="بريد موظفي الشعبة المحال" desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة" icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} />
                      <HomeCard href="/departments/southern?tab=staff_evaluations" theme={theme} badge="تقييم الأداء" count={counts.staffEvaluations} countLabel="تقييم أداء" title="تقييم موظفي الشعبة" desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري" icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} />
                      <HomeCard href="/departments/southern?tab=staff_activity_log" theme={theme} badge="سجل النشاط" count={counts.staffActivity} countLabel="حركة يومية" title="سجل حركات موظفي الشعبة" desc="متابعة العمليات والحركات اليومية لكادر الشعبة" icon={<Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} />
                    </>
                  )}
                  {(canViewTab('southern_positions') || canViewTab('southern_admin') || canViewTab('southern_products') || canViewTab('southern_factories') || canViewTab('southern_stations')) && (
                      <HomeCard href="/departments/southern?tab=positions" theme={theme} badge="24 موقف رسمي" badgeColor="bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/40" count={24} countLabel="موقف رسمي" title="المواقف" desc="الإدارة والأمن، حركة المنتجات، المعامل، المحطات" icon={<FileSpreadsheet className="w-8 h-8 sm:w-12 sm:h-12 text-teal-400"/>} />
                  )}
                  {(canViewTab('southern_incoming_mail') || canViewTab('southern_outgoing_mail') || canViewTab('southern_archive') || canViewTab('southern_admin')) && (
                      <HomeCard href="/departments/southern?tab=admin_archive" theme={theme} badge="الأرشيف المركزي" count={counts.archive} countLabel="كتاب وأرشيف" title="الإدارة والأرشفة" desc="البريد الوارد، البريد الصادر، الأرشفة والمراسلات" icon={<FolderArchive className="w-8 h-8 sm:w-12 sm:h-12 text-indigo-400"/>} />
                  )}
                  {canViewTab('southern_stationery') && <HomeCard href="/departments/southern?tab=stationery" theme={theme} badge="الطلبات" count={counts.stationery} countLabel="طلب واحتياج" title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات وتجهيزات" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} />}
                </div>
            </div>
          </div> : <div className="text-center text-slate-400 font-black p-10">لا توجد صلاحية لعرض هذه الشعبة</div>}
        </div>}

        {/* بريد موظفي الشعبة المحال */}
        {!unauthorizedTab && activeTab === 'morning_status' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
            <DivisionMorningStatusSection 
              departmentId="southern" 
              departmentName="شعبة متابعة المنطقة الجنوبية وفرع واسط" 
              onBack={() => router.push('/departments/southern?tab=home')} 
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
              divisionScope="south" 
              divisionName="شعبة متابعة المنطقة الجنوبية وفرع واسط" 
            />
          </div>
        )}
        {!unauthorizedTab && activeTab === 'staff_mail' && staffToolOk('staff_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة متابعة الجنوبية وواسط" />
            </div>
        )}

        {/* تقييم موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && staffToolOk('staff_evaluations') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة متابعة الجنوبية وواسط" permPrefix="southern" />
            </div>
        )}

        {/* سجل حركات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && staffToolOk('staff_activity_log') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="شعبة متابعة الجنوبية وواسط" isDirectorView={false} />
            </div>
        )}

        {/* اقتراحات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'suggestions' && staffToolOk('suggestions') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab="suggestions" departmentName="شعبة متابعة المنطقة الجنوبية وفرع واسط" onBack={() => router.push('/departments/southern?tab=home')} />
            </div>
        )}
        
        {activeTab === 'positions' && (canViewTab('southern_positions') || canViewTab('southern_admin') || canViewTab('southern_products') || canViewTab('southern_factories') || canViewTab('southern_stations')) && (
          <BranchPositionsTab
            departmentName="شعبة متابعة الجنوبية وواسط"
            theme={theme}
            canView={canView}
            canViewTab={canViewTab}
            baseHref="/departments/southern"
            tabPrefix="southern"
            dbUser={dbUser}
            onDownloadAllEmpty={handleDownloadAllEmpty}
          />
        )}

        {activeTab === 'admin' && canViewTab('southern_admin') && <Panel theme={theme}><AdminSecurity dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="southern_admin" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'products' && canViewTab('southern_products') && <Panel theme={theme}><ProductsMovement dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="southern_products" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'factories' && canViewTab('southern_factories') && <Panel theme={theme}><FactoriesDepts dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="southern_factories" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'stations' && canViewTab('southern_stations') && <Panel theme={theme}><StationsGenerators dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="southern_stations" collectionPrefix={COLLECTION_PREFIX} /></Panel>}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('southern_stationery') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="شعبة متابعة الجنوبية وواسط" activeTab={activeTab} isAdmin={false} />
            </div>
        )}

        {!unauthorizedTab && ['admin_archive', 'incoming_mail', 'outgoing_mail', 'archive'].includes(activeTab) && (
            <BranchAdminArchiveHub 
              departmentName="شعبة متابعة الجنوبية وواسط" 
              theme={theme} 
              title="الإدارة والأرشفة"
              initialSubTab={activeTab === 'outgoing_mail' ? 'outgoing' : activeTab === 'archive' ? 'archive' : 'incoming'}
            />
        )}

        {!unauthorizedTab && ['u_depots_south', 'u_tech_south'].includes(activeTab) && canViewTab(activeTab) && (
            <div className="rounded-3xl p-6 sm:p-8 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50 space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center">
                            {activeTab === 'u_depots_south' ? <Warehouse className="w-6 h-6 text-emerald-400" /> : <Wrench className="w-6 h-6 text-emerald-400" />}
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">
                                {activeTab === 'u_depots_south' ? 'وحدة المستودعات والشركات الناقلة الأهلية' : 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط'}
                            </h3>
                            <p className="text-xs text-slate-400 font-bold mt-0.5">
                                {activeTab === 'u_depots_south' ? 'متابعة حركة المستودعات والشركات الناقلة في محافظات البصرة، ميسان، ذي قار، واسط' : 'متابعة الخطط والمواقف الفنية والتشغيلية لمحافظات المنطقة الجنوبية وواسط'}
                            </p>
                        </div>
                    </div>
                    <Link href="/departments/southern?tab=home" className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-xs border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white">
                        الرئيسية للشعبة
                    </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="font-black text-emerald-600 dark:text-emerald-400 text-sm">مواقف الوحدة وسجلاتها</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                            استعراض وتحديث مواقف الخزن، حركة المنتجات، وتجهيز المحطات والمعامل التابعة للقاطع.
                        </p>
                        <Link href="/departments/southern?tab=positions" className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition">
                            <FileSpreadsheet className="w-4 h-4" /> استعراض المواقف
                        </Link>
                    </div>

                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="font-black text-amber-500 text-sm">البريد والمخاطبات الخاصة بالوحدة</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                            متابعة الكتب الرسمية والإحالات والمخاطبات الصادرة والواردة الخاصة بنطاق عمل الوحدة.
                        </p>
                        <div className="flex gap-2">
                            <Link href="/departments/southern?tab=incoming_mail" className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs rounded-xl shadow transition">
                                <Mail className="w-3.5 h-3.5" /> البريد الوارد
                            </Link>
                            <Link href="/departments/southern?tab=outgoing_mail" className="inline-flex items-center gap-2 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl shadow transition">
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

export default function SouthernPage() {
  return <Suspense fallback={null}><SouthernContent /></Suspense>;
}
