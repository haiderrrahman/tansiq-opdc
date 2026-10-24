"use client";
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
import AdminSecurity from '../southern/components/AdminSecurity';
import ProductsMovement from '../southern/components/ProductsMovement';
import FactoriesDepts from '../southern/components/FactoriesDepts';
import StationsGenerators from '../southern/components/StationsGenerators';

const DEPARTMENTS = ['بابل', 'الديوانية', 'كربلاء المقدسة', 'النجف الاشرف', 'المثنى'];
const PERMISSION_KEY = 'middle_euphrates_follow_up';
const COLLECTION_PREFIX = 'middle';

import { exportAllEmptyReportsXlsx } from '@/lib/xlsxReports';
import { BRANCH_REPORTS } from '@/lib/branchReports';

import BranchMailSystem from '@/components/BranchMailSystem';
import BranchAdminArchiveHub from '@/components/BranchAdminArchiveHub';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import { globalShowAlert } from '@/components/UIProvider';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';
import DepartmentActivityLogsTab from '@/components/DepartmentActivityLogsTab';
import { isSupervisoryRole } from '@/lib/departments';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import BranchPositionsTab from '@/components/BranchPositionsTab';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import DivisionMorningStatusSection from '@/components/DivisionMorningStatusSection';

function MiddleEuphratesContent() {
  const { user, profile, loading } = useAuth() as any;
  const dbUser = profile || user || {};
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
  });

  useEffect(() => {
    const qStaffMail = query(
      collection(db, 'admin_mail'),
      where('recipientDept', 'in', ['شعبة متابعة الفرات الاوسط', 'شعبة متابعة فروع الفرات الأوسط', 'الفرات الأوسط'])
    );
    const unsubStaffMail = onSnapshot(qStaffMail, (snap) => {
      setCounts((prev) => ({ ...prev, staffMail: snap.size }));
    }, (err) => console.log('Middle Euphrates staffMail listener error:', err));

    const qStaffEval = query(
      collection(db, 'division_staff_evaluations'),
      where('department', 'in', ['شعبة متابعة الفرات الاوسط', 'شعبة متابعة فروع الفرات الأوسط', 'الفرات الأوسط'])
    );
    const unsubStaffEval = onSnapshot(qStaffEval, (snap) => {
      setCounts((prev) => ({ ...prev, staffEvaluations: snap.size }));
    }, (err) => console.log('Middle Euphrates staffEval listener error:', err));

    const qActivity = query(
      collection(db, 'activity_logs'),
      where('department', 'in', ['شعبة متابعة الفرات الاوسط', 'شعبة متابعة فروع الفرات الأوسط', 'الفرات الأوسط'])
    );
    const unsubActivity = onSnapshot(qActivity, (snap) => {
      setCounts((prev) => ({ ...prev, staffActivity: snap.size }));
    }, (err) => console.log('Middle Euphrates activity listener error:', err));

    const qArchive = collection(db, 'middle_euphrates_incoming_mail');
    const unsubArchive = onSnapshot(qArchive, (snap) => {
      setCounts((prev) => ({ ...prev, archive: snap.size }));
    }, (err) => console.log('Middle Euphrates archive listener error:', err));

    const qStationery = query(
      collection(db, 'admin_broadcasts'),
      where('department', 'in', ['شعبة متابعة الفرات الاوسط', 'شعبة متابعة فروع الفرات الأوسط', 'الفرات الأوسط'])
    );
    const unsubStationery = onSnapshot(qStationery, (snap) => {
      setCounts((prev) => ({ ...prev, stationery: snap.size }));
    }, (err) => console.log('Middle Euphrates stationery listener error:', err));

    return () => {
      unsubStaffMail();
      unsubStaffEval();
      unsubActivity();
      unsubArchive();
      unsubStationery();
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

  const effectiveUser = dbUser || profile || user || {};
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager'].includes(effectiveUser?.role);
  const isSupervisory = isSupervisoryRole(effectiveUser?.role) || isLeadership;
  const canView = isLeadership || effectiveUser?.permissions?.[PERMISSION_KEY] === 'view' || effectiveUser?.permissions?.[PERMISSION_KEY] === 'edit';

  const canViewTab = (key: string) => {
    if (isLeadership) return true;
    const p = effectiveUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const tabPermMap: Record<string, string> = {
    positions: 'middle_euphrates_positions',
    admin: 'middle_euphrates_admin',
    products: 'middle_euphrates_products',
    factories: 'middle_euphrates_factories',
    stations: 'middle_euphrates_stations',
    u_depots_middle: 'u_depots_middle',
    u_tech_middle: 'u_tech_middle',
    incoming_mail: 'middle_euphrates_incoming_mail',
    outgoing_mail: 'middle_euphrates_outgoing_mail',
    archive: 'middle_euphrates_archive',
    stationery: 'middle_euphrates_stationery',
    instructions_circulars: 'middle_euphrates_instructions_circulars',
    forms: 'middle_euphrates_forms',
  };

  let unauthorizedTab = false;
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log'].includes(activeTab) && !isSupervisory) {
    unauthorizedTab = true;
  }
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'admin_archive'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }

  const hasAnyUnit = canViewTab('u_depots_middle') || canViewTab('u_tech_middle');

  const handleDownloadAllEmpty = () => {
    exportAllEmptyReportsXlsx('شعبة متابعة الفرات الأوسط', BRANCH_REPORTS, DEPARTMENTS).catch(e => {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل المواقف الفارغة.');
    });
  };

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        {unauthorizedTab && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-500/10 border-rose-500/30 text-rose-200">
            ليست لديك صلاحية لفتح هذه الواجهة.
          </div>
        )}

        {activeTab === 'home' && <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-teal-500/20 border-teal-500/50"><MapPin className="w-7 h-7 text-teal-400" /></div>
            <div><h2 className={`text-2xl font-black tracking-tight text-slate-900 dark:text-white`}>شعبة متابعة فروع الفرات الأوسط</h2><p className={`text-sm font-bold mt-1 text-teal-700 dark:text-teal-400`}>النجف الأشرف، كربلاء المقدسة، بابل، الديوانية</p></div>
          </div>
        </div>}

        {activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
          {canView ? <div className="space-y-8 w-full">
            {hasAnyUnit && (
            <div className="w-full">
                <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">وحدات الشعبة</h3>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                    وحدتان تخصصيتان
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch">
                    {canViewTab('u_depots_middle') && <HomeCard href="/departments/middle-euphrates?tab=u_depots_middle" theme={theme} badge="المستودعات" count={4} countLabel="فروع ومستودعات" title="وحدة متابعة المستودعات" icon={<Warehouse className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="مستودعات الفرات الأوسط والمنافذ التوزيعية" />}
                    {canViewTab('u_tech_middle') && <HomeCard href="/departments/middle-euphrates?tab=u_tech_middle" theme={theme} badge="المتابعة الفنية" count={4} countLabel="فروع متابعة" title="وحدة المتابعة الفنية لهيأة توزيع الفرات الأوسط" icon={<Wrench className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="المتابعة الفنية لفروع الفرات الأوسط" />}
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
                <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch">
                  {isSupervisory && (
                    <>
                      <HomeCard 
                      href="/departments/middle-euphrates?tab=morning_status" 
                      theme={theme} 
                      badge="موقف يومي" 
                      count="يومي" 
                      countLabel="موقف معتمد" 
                      title="الموقف الصباحي للشعبة" 
                      desc="حضور وغياب وإجازات واستئذانات كادر الشعبة والوحدات التابعة" 
                      icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} 
                    />
                    <HomeCard href="/departments/middle-euphrates?tab=staff_mail" theme={theme} badge="المراسلات" count={counts.staffMail} countLabel="كتاب محال" title="بريد موظفي الشعبة المحال" desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة" icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} />
                      <HomeCard href="/departments/middle-euphrates?tab=staff_evaluations" theme={theme} badge="تقييم الأداء" count={counts.staffEvaluations} countLabel="تقييم أداء" title="تقييم موظفي الشعبة" desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري" icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} />
                      <HomeCard href="/departments/middle-euphrates?tab=staff_activity_log" theme={theme} badge="سجل النشاط" count={counts.staffActivity} countLabel="حركة يومية" title="سجل حركات موظفي الشعبة" desc="متابعة العمليات والحركات اليومية لكادر الشعبة" icon={<Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} />
                    </>
                  )}
                  {(canViewTab('middle_euphrates_admin') || canViewTab('middle_euphrates_products') || canViewTab('middle_euphrates_factories') || canViewTab('middle_euphrates_stations')) && (
                      <HomeCard href="/departments/middle-euphrates?tab=positions" theme={theme} badge="24 موقف رسمي" badgeColor="bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/40" count={24} countLabel="موقف رسمي" title="المواقف" desc="الإدارة والأمن، حركة المنتجات، المعامل، المحطات" icon={<FileSpreadsheet className="w-8 h-8 sm:w-12 sm:h-12 text-teal-400"/>} />
                  )}
                  {(canViewTab('middle_euphrates_incoming_mail') || canViewTab('middle_euphrates_outgoing_mail') || canViewTab('middle_euphrates_archive') || canViewTab('middle_euphrates_admin')) && (
                      <HomeCard href="/departments/middle-euphrates?tab=admin_archive" theme={theme} badge="الأرشيف المركزي" count={counts.archive} countLabel="كتاب وأرشيف" title="الإدارة والأرشفة" desc="البريد الوارد، البريد الصادر، الأرشفة والمراسلات" icon={<FolderArchive className="w-8 h-8 sm:w-12 sm:h-12 text-indigo-400"/>} />
                  )}
                  {canViewTab('middle_euphrates_stationery') && <HomeCard href="/departments/middle-euphrates?tab=stationery" theme={theme} badge="الطلبات" count={counts.stationery} countLabel="طلب واحتياج" title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات وتجهيزات" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} />}
                </div>
            </div>
          </div> : <div className="text-center text-slate-400 font-black p-10">لا توجد صلاحية لعرض هذه الشعبة</div>}
        </div>}

        {!unauthorizedTab && activeTab === 'morning_status' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
            <DivisionMorningStatusSection 
              departmentId="middle_euphrates" 
              departmentName="شعبة متابعة فروع الفرات الأوسط" 
              onBack={() => router.push('/departments/middle-euphrates?tab=home')} 
            />
          </div>
        )}

        {/* بريد موظفي الشعبة المحال */}
        {!unauthorizedTab && activeTab === 'staff_mail' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة متابعة الفرات الاوسط" />
            </div>
        )}

        {/* تقييم موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة متابعة الفرات الاوسط" />
            </div>
        )}

        {/* سجل حركات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="شعبة متابعة الفرات الاوسط" isDirectorView={false} />
            </div>
        )}

        {/* اقتراحات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'suggestions' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab="suggestions" departmentName="شعبة متابعة فروع الفرات الأوسط" onBack={() => router.push('/departments/middle-euphrates?tab=home')} />
            </div>
        )}
        
        {activeTab === 'positions' && (canViewTab('middle_euphrates_positions') || canViewTab('middle_euphrates_admin') || canViewTab('middle_euphrates_products') || canViewTab('middle_euphrates_factories') || canViewTab('middle_euphrates_stations')) && (
          <BranchPositionsTab
            departmentName="شعبة متابعة فروع الفرات الأوسط"
            theme={theme}
            canView={canView}
            canViewTab={canViewTab}
            baseHref="/departments/middle-euphrates"
            tabPrefix="middle_euphrates"
            dbUser={dbUser}
            onDownloadAllEmpty={handleDownloadAllEmpty}
          />
        )}

        {activeTab === 'admin' && canViewTab('middle_euphrates_admin') && <Panel theme={theme}><AdminSecurity dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_admin" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'products' && canViewTab('middle_euphrates_products') && <Panel theme={theme}><ProductsMovement dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_products" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'factories' && canViewTab('middle_euphrates_factories') && <Panel theme={theme}><FactoriesDepts dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_factories" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'stations' && canViewTab('middle_euphrates_stations') && <Panel theme={theme}><StationsGenerators dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_stations" collectionPrefix={COLLECTION_PREFIX} /></Panel>}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('middle_euphrates_stationery') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="شعبة متابعة الفرات الاوسط" activeTab={activeTab} isAdmin={false} />
            </div>
        )}

        {!unauthorizedTab && ['admin_archive', 'incoming_mail', 'outgoing_mail', 'archive'].includes(activeTab) && (
            <BranchAdminArchiveHub 
              departmentName="شعبة متابعة الفرات الاوسط" 
              theme={theme} 
              title="الإدارة والأرشفة"
              initialSubTab={activeTab === 'outgoing_mail' ? 'outgoing' : activeTab === 'archive' ? 'archive' : 'incoming'}
            />
        )}

        {!unauthorizedTab && ['u_depots_middle', 'u_tech_middle'].includes(activeTab) && canViewTab(activeTab) && (
            <div className="rounded-3xl p-6 sm:p-8 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 space-y-6 animate-in fade-in duration-300">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-2xl bg-teal-500/20 border border-teal-500/50 flex items-center justify-center">
                            {activeTab === 'u_depots_middle' ? <Warehouse className="w-6 h-6 text-teal-400" /> : <Wrench className="w-6 h-6 text-teal-400" />}
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">
                                {activeTab === 'u_depots_middle' ? 'وحدة متابعة المستودعات' : 'وحدة المتابعة الفنية لهيأة توزيع الفرات الأوسط'}
                            </h3>
                            <p className="text-xs text-slate-400 font-bold mt-0.5">
                                {activeTab === 'u_depots_middle' ? 'متابعة حركة المستودعات والمنافذ التوزيعية في محافظات النجف، كربلاء، بابل، الديوانية' : 'متابعة الخطط والمواقف الفنية والتشغيلية لمحافظات الفرات الأوسط'}
                            </p>
                        </div>
                    </div>
                    <Link href="/departments/middle-euphrates?tab=home" className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-xs border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white">
                        الرئيسية للشعبة
                    </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="font-black text-teal-600 dark:text-teal-400 text-sm">مواقف الوحدة وسجلاتها</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                            استعراض وتحديث مواقف الخزن، حركة المنتجات، وتجهيز المحطات والمعامل التابعة للقاطع.
                        </p>
                        <Link href="/departments/middle-euphrates?tab=positions" className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs rounded-xl shadow-md transition">
                            <FileSpreadsheet className="w-4 h-4" /> استعراض المواقف
                        </Link>
                    </div>

                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="font-black text-amber-500 text-sm">البريد والمخاطبات الخاصة بالوحدة</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                            متابعة الكتب الرسمية والإحالات والمخاطبات الصادرة والواردة الخاصة بنطاق عمل الوحدة.
                        </p>
                        <div className="flex gap-2">
                            <Link href="/departments/middle-euphrates?tab=incoming_mail" className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs rounded-xl shadow transition">
                                <Mail className="w-3.5 h-3.5" /> البريد الوارد
                            </Link>
                            <Link href="/departments/middle-euphrates?tab=outgoing_mail" className="inline-flex items-center gap-2 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl shadow transition">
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

function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border transition-colors bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:backdrop-blur-xl dark:border-slate-700/50`}>{children}</div>; }
function HomeCard({ href, title, desc, icon, theme, badge, badgeColor, count, countLabel }: any) {
  return (
    <Link 
      href={href} 
      prefetch={true} 
      className="group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl overflow-hidden text-center flex flex-col justify-between items-center h-full bg-white border-slate-200 hover:border-teal-400 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-teal-500/50"
    >
      <div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900 pointer-events-none"></div>

      {/* شارة العداد الذكي العلوي */}
      {count !== undefined && count !== null && (
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black shadow-lg backdrop-blur-md border border-white/20 bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-white group-hover:scale-105 transition-transform">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-sm font-black text-teal-600 dark:text-teal-400 font-mono">{count}</span>
            {countLabel && <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{countLabel}</span>}
          </div>
        </div>
      )}

      {badge && (
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10">
          <span className={`text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full border shadow-sm ${badgeColor || 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'}`}>
            {badge}
          </span>
        </div>
      )}

      <div className="relative z-10 flex flex-col items-center space-y-3 w-full my-auto pt-3">
        <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duration-300 bg-slate-50 border-slate-100 text-teal-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-teal-400 mt-1">
          {icon}
        </div>
        <h3 className="text-sm sm:text-lg font-black leading-snug text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
          {title}
        </h3>
        {desc && <p className="text-xs font-bold mt-1.5 text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">{desc}</p>}
      </div>

      {/* شريط معلومات وعداد سفلي تفاعلي */}
      <div className="mt-4 pt-3 w-full border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
        <span className="group-hover:text-teal-500 group-hover:translate-x-[-2px] transition-all">فتح الواجهة ←</span>
        {count !== undefined && count !== null ? (
          <span className="font-mono font-black text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2.5 py-0.5 rounded-lg border border-teal-500/20">
            {count} {countLabel || 'سجل'}
          </span>
        ) : (
          <span>سجلات نشطة</span>
        )}
      </div>
    </Link>
  );
}

export default function MiddleEuphratesPage() {
  return <Suspense fallback={null}><MiddleEuphratesContent /></Suspense>;
}
