"use client";

import { isWriteLevel, hasStaffToolPerm } from '@/lib/permissionActions';
import React, { Suspense, useState, useEffect } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import UnifiedHomeCard from '@/components/HomeCard';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Building2, Mail, Send, Award, PenTool, Lightbulb, 
  ArrowRight, Sparkles, Activity, Archive, Clock
} from 'lucide-react';
import { isSupervisoryRole } from '@/lib/departments';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadBranchMailbox = () => import('@/components/BranchMailbox');
const BranchMailbox = dynamic(loadBranchMailbox, { ssr: false, loading: () => <TabLoading /> });
const loadBranchMailSystem = () => import('@/components/BranchMailSystem');
const BranchMailSystem = dynamic(loadBranchMailSystem, { ssr: false, loading: () => <TabLoading /> });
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
if (typeof window !== 'undefined') {
  const warm = () => { loadBranchMailbox().catch(() => {}); loadBranchMailSystem().catch(() => {}); loadBroadcastsComponent().catch(() => {}); loadDivisionStaffForwardedMailTab().catch(() => {}); loadDivisionStaffEvaluationTab().catch(() => {}); loadDepartmentActivityLogsTab().catch(() => {}); loadCentralEmployeeRecordManager().catch(() => {}); loadDivisionMorningStatusSection().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

function OfficeUnitContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const currentTheme = localStorage.getItem('opdc_theme') || 'dark';
    setTheme(currentTheme);
    const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', handleThemeChange);
    return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => {
    if (!loading && !user) router.replace('/auth/login');
  }, [user, loading, router]);

  const effectiveUser = profile || user || {};
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager'].includes(effectiveUser?.role) || isSupervisoryRole(effectiveUser?.role);
  const isSupervisory = isSupervisoryRole(effectiveUser?.role) || ['branch_manager', 'deputy_branch_manager', 'unit_manager', 'deputy_unit_manager'].includes(effectiveUser?.role);
  // أدوات متابعة الموظفين: للمسؤول تلقائياً، ولغيره حسب صلاحيات الصفحات
  const staffToolOk = (t: string) => isSupervisory || hasStaffToolPerm(effectiveUser, 'office_unit', t);
  const perms = effectiveUser?.permissions || {};
  const canView = (key: string) => isLeadership || perms[key] === 'view' || isWriteLevel(perms[key]);

  const isTabUnauthorized = activeTab !== 'home' && (
    (['staff_mail', 'staff_evaluations'].includes(activeTab) && !staffToolOk(activeTab)) ||
    (!['staff_mail', 'staff_evaluations', 'suggestions', 'activity_logs', 'office_mail', 'archive', 'stationery', 'morning_status'].includes(activeTab) && !canView(activeTab))
  );

  if (loading) return (
    <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
      <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20">
        
        {/* الترويسة الرئيسية لوحدة المكتب */}
        {activeTab === 'home' && (
          <>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print opdc-div-hero mt-6">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl flex items-center justify-center border shadow-lg bg-gradient-to-br from-sky-500/20 to-blue-500/20 border-sky-500/40">
                  <Building2 className="w-8 h-8 text-sky-500 dark:text-sky-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">وحدة المكتب</h2>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-sky-500" /> وحدة رأسية مرتبطة بالقسم مباشرة
                    </span>
                  </div>
                  <p className="text-sm font-extrabold mt-1 text-slate-700 dark:text-slate-300">
                    السيد <span className="text-sky-600 dark:text-sky-400 font-black">علي صباح حسن</span> (مدير القسم) - الإشراف والمتابعة المكتبية
                  </p>
                </div>
              </div>
            </div>

            {/* بطاقات وحدة المكتب */}
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 space-y-6">
              
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6 justify-center items-stretch">
                
                {/* 1. إدارة وأعمال الوحدة */}
                <UnitCard 
                  href="/departments/office-unit?tab=office_mail"
                  icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400" />}
                  title="إدارة وأعمال الوحدة"
                  desc="بريد ومذكرات وحدة المكتب الداخلية والمتابعة الرسمية والتهميشات المباشرة"
                  btnLabel="إدارة بريد الوحدة"
                  bg="bg-rose-500/15"
                  borderC="border-rose-500/40 hover:border-rose-400"
                  btnColor="bg-rose-500 text-white shadow-rose-500/30"
                />

                {/* 2. بريد موظفي وحدة المكتب المحال */}
                {isSupervisory && (
                  <UnitCard 
                    href="/departments/office-unit?tab=staff_mail"
                    icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-teal-400" />}
                    title="بريد موظفي الوحدة المحال"
                    desc="الرقابة اللحظية على الكتب المحالة لكادر ومنتسبي وحدة المكتب وحالة القراءة والإنجاز"
                    btnLabel="بريد كادر الوحدة"
                    bg="bg-teal-500/15"
                    borderC="border-teal-500/40 hover:border-teal-400"
                    btnColor="bg-teal-500 text-white shadow-teal-500/30"
                  />
                )}

                {/* 3. تقييم موظفي وحدة المكتب */}
                {isSupervisory && (
                  <UnitCard 
                    href="/departments/office-unit?tab=staff_evaluations"
                    icon={<Award className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400" />}
                    title="تقييم موظفي الوحدة"
                    desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري لكادر ومنتسبي وحدة المكتب"
                    btnLabel="تقييم كادر الوحدة"
                    bg="bg-emerald-500/15"
                    borderC="border-emerald-500/40 hover:border-emerald-400"
                    btnColor="bg-emerald-500 text-white shadow-emerald-500/30"
                  />
                )}

                {/* 4. سجل حركات موظفي الوحدة */}
                <UnitCard 
                  href="/departments/office-unit?tab=activity_logs"
                  icon={<Activity className="w-10 h-10 sm:w-12 sm:h-12 text-indigo-400" />}
                  title="سجل حركات موظفي الوحدة"
                  desc="المتابعة الرقابية اللحظية لحركات وعمليات كادر ومنتسبي وحدة المكتب"
                  btnLabel="سجل حركات الوحدة"
                  bg="bg-indigo-500/15"
                  borderC="border-indigo-500/40 hover:border-indigo-400"
                  btnColor="bg-indigo-500 text-white shadow-indigo-500/30"
                />

                {/* الموقف الصباحي لوحدة المكتب */}
                <UnitCard 
                  href="/departments/office-unit?tab=morning_status"
                  icon={<Clock className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400" />}
                  title="الموقف الصباحي لوحدة المكتب"
                  desc="حضور وغياب وإجازات واستئذانات كادر وحدة المكتب ومكتب مدير القسم"
                  btnLabel="الموقف الصباحي"
                  bg="bg-amber-500/15"
                  borderC="border-amber-500/40 hover:border-amber-400"
                  btnColor="bg-amber-500 text-slate-950 shadow-amber-500/30"
                />

                {/* 5. البريد الوارد والصادر للوحدة */}
                <UnitCard 
                  href="/departments/office-unit?tab=archive"
                  icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400" />}
                  title="البريد الوارد والصادر"
                  desc="أرشيف الكتب الرسمية والمذكرات الصادرة والواردة الخاصة بوحدة المكتب"
                  btnLabel="أرشيف بريد الوحدة"
                  bg="bg-blue-500/15"
                  borderC="border-blue-500/40 hover:border-blue-400"
                  btnColor="bg-blue-600 text-white shadow-blue-500/30"
                />

                {/* 6. احتياجات وحدة المكتب */}
                <UnitCard 
                  href="/departments/office-unit?tab=stationery"
                  icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400" />}
                  title="احتياجات وحدة المكتب"
                  desc="طلبات القرطاسية والأثاث والحاسبات والتجهيزات الفنية الخاصة بوحدة المكتب"
                  btnLabel="طلبات التجهيز"
                  bg="bg-purple-500/15"
                  borderC="border-purple-500/40 hover:border-purple-400"
                  btnColor="bg-purple-500 text-white shadow-purple-500/30"
                />

                {/* 7. اقتراحات الموظفين */}
                <UnitCard 
                  href="/departments/office-unit?tab=suggestions"
                  icon={<Lightbulb className="w-10 h-10 sm:w-12 sm:h-12 text-yellow-400" />}
                  title="اقتراحات الموظفين"
                  desc="استعراض ومتابعة كافة المقترحات والأفكار التطويرية المقدمة من كوادر ومنتسبي القسم"
                  btnLabel="استعراض المقترحات"
                  bg="bg-yellow-500/15"
                  borderC="border-yellow-500/40 hover:border-yellow-400"
                  btnColor="bg-yellow-500 text-slate-950 shadow-yellow-500/30"
                />

              </div>
            </div>
          </>
        )}

        {isTabUnauthorized && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200 mt-6">
            ليست لديك صلاحية للوصول إلى هذا التبويب.
          </div>
        )}

        {/* الموقف الصباحي لوحدة المكتب */}
        {activeTab === 'morning_status' && (
          <div className="space-y-6 mt-6">
            <DivisionMorningStatusSection 
              departmentId="director_office" 
              departmentName="وحدة المكتب" 
              onBack={() => router.push('/departments/office-unit?tab=home')} 
            />
          </div>
        )}

        {/* 1. إدارة وأعمال الوحدة */}
        {activeTab === 'office_mail' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">إدارة وأعمال وحدة المكتب</h2>
                <p className="text-xs font-bold text-slate-500">بريد ومذكرات وحدة المكتب وتوجيه الإحالات</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <BranchMailbox departmentName="وحدة المكتب" theme={theme} />
            </div>
          </div>
        )}

        {/* 2. بريد موظفي وحدة المكتب المحال */}
        {!isTabUnauthorized && staffToolOk('staff_mail') && activeTab === 'staff_mail' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">بريد موظفي وحدة المكتب المحال</h2>
                <p className="text-xs font-bold text-slate-500">متابعة لحظية لقراءة وإنجاز كتب كادر وحدة المكتب</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <DivisionStaffForwardedMailTab departmentName="وحدة المكتب" />
            </div>
          </div>
        )}

        {/* 3. تقييم موظفي وحدة المكتب */}
        {!isTabUnauthorized && staffToolOk('staff_evaluations') && activeTab === 'staff_evaluations' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">تقييم موظفي وحدة المكتب</h2>
                <p className="text-xs font-bold text-slate-500">استمارة تقييم الحافز وتقييم الأداء والعمل الدوري لكادر وحدة المكتب</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <DivisionStaffEvaluationTab departmentName="وحدة المكتب" permPrefix="office_unit" />
            </div>
          </div>
        )}

        {/* 4. سجل حركات موظفي وحدة المكتب */}
        {activeTab === 'activity_logs' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">سجل حركات موظفي وحدة المكتب</h2>
                <p className="text-xs font-bold text-slate-500">سجل النشاطات والحركات اللحظية لكادر وحدة المكتب</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <DepartmentActivityLogsTab departmentName="وحدة المكتب" isDirectorView={false} />
            </div>
          </div>
        )}

        {/* 5. البريد الوارد والصادر للوحدة */}
        {activeTab === 'archive' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">البريد الوارد والصادر لوحدة المكتب</h2>
                <p className="text-xs font-bold text-slate-500">أرشفة وإدارة البريد الوارد والصادر المباشر لوحدة المكتب</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <BranchMailSystem departmentName="وحدة المكتب" mode="incoming" />
            </div>
          </div>
        )}

        {/* 6. احتياجات وحدة المكتب */}
        {activeTab === 'stationery' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">احتياجات وحدة المكتب</h2>
                <p className="text-xs font-bold text-slate-500">طلبات القرطاسية والأثاث والحاسبات والتجهيزات لوحدة المكتب</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <BroadcastsComponent departmentName="وحدة المكتب" activeTab="stationery" isAdmin={false} />
            </div>
          </div>
        )}

        {/* 7. اقتراحات الموظفين */}
        {activeTab === 'suggestions' && (
          <div className="space-y-6 mt-6">
            <div className="flex items-center gap-4 mb-6">
              <button onClick={() => router.push('/departments/office-unit?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> العودة لوحدة المكتب
              </button>
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white">اقتراحات الموظفين</h2>
                <p className="text-xs font-bold text-slate-500">استعراض المقترحات والأفكار التطويرية المقدمة من كوادر ومنتسبي القسم</p>
              </div>
            </div>
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <CentralEmployeeRecordManager activeTab="suggestions" />
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}

function UnitCard(props: any) {
  return <UnifiedHomeCard {...props} />;
}

export default function OfficeUnitPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    }>
      <OfficeUnitContent />
    </Suspense>
  );
}
