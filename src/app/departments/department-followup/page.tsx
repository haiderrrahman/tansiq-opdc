"use client";

import { isWriteLevel, hasStaffToolPerm } from '@/lib/permissionActions';
import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import UnifiedHomeCard from '@/components/HomeCard';
import Link from 'next/link';
import { 
  Globe, Clock, LayoutDashboard, Mail, Briefcase, 
  Archive, Send, Award, PenTool, Radio, ShieldCheck, 
  Sparkles, CheckCircle, ArrowLeft, ArrowRight, UserCheck, Lightbulb, Activity, FileSignature,
  Info, X, Calendar
} from 'lucide-react';
import { listenMorningLeaveApprovals } from '@/lib/leaveApprovals';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { isSupervisoryRole } from '@/lib/departments';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadMailTrackingTab = () => import('../admin/components/MailTrackingTab');
const MailTrackingTab = dynamic(loadMailTrackingTab, { ssr: false, loading: () => <TabLoading /> });
const loadBranchMailbox = () => import('@/components/BranchMailbox');
const BranchMailbox = dynamic(loadBranchMailbox, { ssr: false, loading: () => <TabLoading /> });
const loadBranchMailSystem = () => import('@/components/BranchMailSystem');
const BranchMailSystem = dynamic(loadBranchMailSystem, { ssr: false, loading: () => <TabLoading /> });
const loadManagerOutgoingMailTab = () => import('@/components/ManagerOutgoingMailTab');
const ManagerOutgoingMailTab = dynamic(loadManagerOutgoingMailTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionHeadsEvaluationTab = () => import('@/components/DivisionHeadsEvaluationTab');
const DivisionHeadsEvaluationTab = dynamic(loadDivisionHeadsEvaluationTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffForwardedMailTab = () => import('@/components/DivisionStaffForwardedMailTab');
const DivisionStaffForwardedMailTab = dynamic(loadDivisionStaffForwardedMailTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffEvaluationTab = () => import('@/components/DivisionStaffEvaluationTab');
const DivisionStaffEvaluationTab = dynamic(loadDivisionStaffEvaluationTab, { ssr: false, loading: () => <TabLoading /> });
const loadBroadcastsComponent = () => import('@/components/BroadcastsComponent');
const BroadcastsComponent = dynamic(loadBroadcastsComponent, { ssr: false, loading: () => <TabLoading /> });
const loadDirectorLeaveApprovals = () => import('@/components/DirectorLeaveApprovals');
const DirectorLeaveApprovals = dynamic(loadDirectorLeaveApprovals, { ssr: false, loading: () => <TabLoading /> });
const loadCentralEmployeeRecordManager = () => import('@/components/CentralEmployeeRecordManager');
const CentralEmployeeRecordManager = dynamic(loadCentralEmployeeRecordManager, { ssr: false, loading: () => <TabLoading /> });
const loadDepartmentActivityLogsTab = () => import('@/components/DepartmentActivityLogsTab');
const DepartmentActivityLogsTab = dynamic(loadDepartmentActivityLogsTab, { ssr: false, loading: () => <TabLoading /> });
const loadCentralArchiveUnitTab = () => import('@/components/CentralArchiveUnitTab');
const CentralArchiveUnitTab = dynamic(loadCentralArchiveUnitTab, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadMailTrackingTab().catch(() => {}); loadBranchMailbox().catch(() => {}); loadBranchMailSystem().catch(() => {}); loadManagerOutgoingMailTab().catch(() => {}); loadDivisionHeadsEvaluationTab().catch(() => {}); loadDivisionStaffForwardedMailTab().catch(() => {}); loadDivisionStaffEvaluationTab().catch(() => {}); loadBroadcastsComponent().catch(() => {}); loadDirectorLeaveApprovals().catch(() => {}); loadCentralEmployeeRecordManager().catch(() => {}); loadDepartmentActivityLogsTab().catch(() => {}); loadCentralArchiveUnitTab().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

function DepartmentFollowupContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [mail, setMail] = useState<any[]>([]);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);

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

  useEffect(() => {
    if (!user) return;
    try {
        const unsub = onSnapshot(
          query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc')), 
          (s) => setMail(s.docs.map(d => ({ id: d.id, ...d.data() }))), 
          (err) => console.warn("Firebase Warning:", err.message)
        );
        return () => unsub();
    } catch (e) { console.error(e); }
  }, [user]);

  // عدد إجازات الموقف الصباحي بانتظار موافقة مدير القسم (نفس مصدر قائمة الموافقات)
  useEffect(() => {
    if (!user) return;
    return listenMorningLeaveApprovals((rows) => setPendingLeavesCount(rows.filter((r) => !r.approved).length), { days: 30 });
  }, [user]);

  const effectiveUser = profile || user || {};
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager'].includes(effectiveUser?.role) || isSupervisoryRole(effectiveUser?.role);
  const isSupervisory = isSupervisoryRole(effectiveUser?.role) || ['branch_manager', 'deputy_branch_manager', 'unit_manager', 'deputy_unit_manager'].includes(effectiveUser?.role);
  // أدوات متابعة الموظفين: للمسؤول تلقائياً، ولغيره حسب صلاحيات الصفحات
  const staffToolOk = (t: string) => isSupervisory || hasStaffToolPerm(effectiveUser, 'director', t);
  const perms = effectiveUser?.permissions || {};
  const canView = (key: string) => isLeadership || perms[key] === 'view' || isWriteLevel(perms[key]);

  const outgoingAwaitingSignCount = mail.filter(m => 
    m.type === 'صادر' && (!m.managerSignature && (m.stage === 'awaiting_manager_signature' || m.status === 'بانتظار توقيع ومصادقة مدير القسم' || m.isDraft))
  ).length;

  // سجل العمليات المركزي وموافقات الإجازات: للمدير ووكلائه تلقائياً، ولغيرهم حسب الصلاحيات
  const isTopRole = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(effectiveUser?.role);
  const canOpsLog = isTopRole || hasStaffToolPerm(effectiveUser, 'director', 'operations_log');
  const canSeeLeaveApprovals = isTopRole || hasStaffToolPerm(effectiveUser, 'director', 'leave_approvals');
  const canApproveLeaves = isTopRole || hasStaffToolPerm(effectiveUser, 'director', 'leave_approvals', 'approve');

  const isTabUnauthorized = activeTab !== 'home' && (
    (['staff_mail', 'staff_evaluations'].includes(activeTab) && !staffToolOk(activeTab)) ||
    (activeTab === 'operations_log' && !canOpsLog) ||
    (activeTab === 'leaves' && !canSeeLeaveApprovals) ||
    (!['staff_mail', 'staff_evaluations', 'suggestions', 'leaves', 'operations_log', 'manager_outgoing'].includes(activeTab) && !canView(activeTab))
  );

  if (loading) return (
    <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
      <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20">
        
        {/* الترويسة القيادية لمكتب مدير القسم */}
        {activeTab === 'home' && (
          <>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print opdc-div-hero mt-6">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl flex items-center justify-center border shadow-lg bg-gradient-to-br from-blue-500/20 to-indigo-500/20 border-blue-500/40">
                  <LayoutDashboard className="w-8 h-8 text-blue-500 dark:text-blue-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">مدير القسم</h2>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-blue-500" /> الإدارة العليا
                    </span>
                  </div>
                  <p className="text-sm font-extrabold mt-1 text-slate-700 dark:text-slate-300">
                    السيد <span className="text-blue-600 dark:text-blue-400 font-black">علي صباح حسن</span> - مدير قسم التنسيق والمتابعة المركزي
                  </p>
                </div>
              </div>

              {/* شارات مهام الإدارة العليا */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-rose-500" />
                  <span>التهميش والتوجيه</span>
                </div>
                <div className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  <span>تقييم مسؤولي الشعب</span>
                </div>
                <div className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-500" />
                  <span>متابعة إنجاز البريد</span>
                </div>
                <Link href="/departments/department-followup?tab=operations_log" className="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5 hover:bg-cyan-500/20 transition-colors">
                  <Activity className="w-3.5 h-3.5 text-cyan-500" />
                  <span>سجل الحركات والعمليات الشامل</span>
                </Link>
                <Link 
                  href="/departments/department-followup?tab=leaves" 
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                    pendingLeavesCount > 0
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300 animate-pulse'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-rose-500" />
                  <span>إجازات وموافقات الدوام</span>
                  {pendingLeavesCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-600 text-white font-mono font-black">
                      {pendingLeavesCount}
                    </span>
                  )}
                </Link>
                <Link 
                  href="/departments/department-followup?tab=manager_outgoing" 
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                    outgoingAwaitingSignCount > 0
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
                      : 'bg-cyan-500/10 border-cyan-500/20 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
                  }`}
                >
                  <FileSignature className="w-3.5 h-3.5 text-cyan-500" />
                  <span>البريد الصادر والتوقيع</span>
                  {outgoingAwaitingSignCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-500 text-white font-mono font-black animate-pulse">
                      {outgoingAwaitingSignCount}
                    </span>
                  )}
                </Link>
              </div>
            </div>

            {/* بطاقات مكتب مدير القسم */}
            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 space-y-8">
              
              {/* أولاً: المهام القيادية المباشرة لمدير القسم */}
              <div>
                <h3 className="text-lg sm:text-xl font-black mb-4 border-b pb-2 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-blue-500" />
                  <span>المهام القيادية والتوجيه المباشر لمدير القسم</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 justify-center items-stretch">
                  
                  {/* 1. بريد وتهميش مدير القسم */}
                  {canView('manager_mail') && (
                    <DirectorCard 
                      href="/departments/department-followup?tab=manager_mail"
                      icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400" />}
                      title="بريد وتهميش مدير القسم"
                      desc="استعراض الكتب الرسمية الواردة، كتابة الهامش الإلكتروني، التوقيع، وتوجيه الإحالات الفورية للشعب والكوادر"
                      btnLabel="الهامش والتوجيه"
                      bg="bg-rose-500/15"
                      borderC="border-rose-500/40 hover:border-rose-400"
                      btnColor="bg-rose-500 text-white shadow-rose-500/30"
                    />
                  )}

                  {/* 2. البريد الصادر وتوقيع مدير القسم */}
                  {canView('manager_mail') && (
                    <DirectorCard 
                      href="/departments/department-followup?tab=manager_outgoing"
                      icon={<FileSignature className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400" />}
                      title="البريد الصادر وتوقيع المدير"
                      desc="مسودات الكتب الصادرة المرفوعة من كافة الشعب والكوادر، المصادقة والتوقيع الإلكتروني، وإحالتها لوحدة الصادر للخروج من القسم"
                      btnLabel={outgoingAwaitingSignCount > 0 ? `توقيع الصادر (${outgoingAwaitingSignCount})` : 'البريد الصادر وتوقيع المدير'}
                      bg="bg-cyan-500/15"
                      borderC="border-cyan-500/40 hover:border-cyan-400"
                      btnColor="bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-cyan-500/30"
                    />
                  )}

                  {/* 2. متابعة إنجاز البريد المركزي */}
                  {canView('mail_tracking') && (
                    <DirectorCard 
                      href="/departments/department-followup?tab=mail_tracking"
                      icon={<Clock className="w-10 h-10 sm:w-12 sm:h-12 text-indigo-400" />}
                      title="متابعة إنجاز البريد"
                      desc="الرقابة الشاملة على إنجاز الكتب المحالة لكافة الشعب والكوادر، ونسب الإنجاز، والمعاملات المتأخرة والردود"
                      btnLabel="لوحة متابعة الإنجاز"
                      bg="bg-indigo-500/15"
                      borderC="border-indigo-500/40 hover:border-indigo-400"
                      btnColor="bg-indigo-500 text-white shadow-indigo-500/30"
                    />
                  )}

                  {/* 3. تقييم مسؤولي الشعب والوكلاء */}
                  {canView('evaluations') && (
                    <DirectorCard 
                      href="/departments/department-followup?tab=evaluations"
                      icon={<Award className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400" />}
                      title="تقييم مسؤولي الشعب والوكلاء"
                      desc="منظومة تقييم الأداء القيادي للوكلاء ومسؤولي الشعب التسعة، ومطابقة المعايير واعتماد الاستمارات الرسمية"
                      btnLabel="منظومة التقييم القيادي"
                      bg="bg-amber-500/15"
                      borderC="border-amber-500/40 hover:border-amber-400"
                      btnColor="bg-amber-500 text-slate-950 shadow-amber-500/30"
                    />
                  )}

                  {/* 4. الموقف الشهري الكلي للشعب الأربعة والتقارير */}
                  {canView('national_center_reports') && (
                    <DirectorCard 
                      href="/departments/fuel-reports"
                      icon={<Globe className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400" />}
                      title="الموقف الشهري الكلي للشعب الأربعة"
                      desc="الموقف الشهري الشامل الموحد لشعب الفرات الأوسط، الجنوبية، المركزية، والغربية، والمواقف الوقودية والمحطات"
                      btnLabel="عرض الموقف الشهري الكلي"
                      bg="bg-blue-500/15"
                      borderC="border-blue-500/40 hover:border-blue-400"
                      btnColor="bg-blue-500 text-white shadow-blue-500/30"
                    />
                  )}

                  {/* 5. سجل العمليات والحركات المركزي لكافة الموظفين والمسؤولين */}
                  <DirectorCard 
                    href="/departments/department-followup?tab=operations_log"
                    icon={<Activity className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400" />}
                    title="سجل العمليات والحركات المركزي"
                    desc="متابعة ورقابة حركات كافة موظفي ومسؤولي الشعب، تسجيل الدخول، الإجراءات، التعديلات والمراسلات لحظة بلحظة"
                    btnLabel="سجل حركات الموظفين والمسؤولين"
                    bg="bg-cyan-500/15"
                    borderC="border-cyan-500/40 hover:border-cyan-400"
                    btnColor="bg-cyan-600 text-white shadow-cyan-500/30"
                  />

                  {/* 6. موافقات إجازات الموظفين (الموقف الصباحي) */}
                  <DirectorCard 
                    href="/departments/department-followup?tab=leaves"
                    icon={<Calendar className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400" />}
                    title="موافقات إجازات الموظفين (الموقف الصباحي)"
                    desc="استعراض ومصادقة الإجازات الاعتيادية والمرضية المحالة لمدير القسم من الموقف الصباحي لكافة الشعب، واتخاذ القرار الإداري وإشعار وحدة البصمة فوراً"
                    btnLabel={pendingLeavesCount > 0 ? `موافقات الإجازات (${pendingLeavesCount})` : 'إجازات وموافقات الدوام'}
                    bg="bg-rose-500/15"
                    borderC="border-rose-500/40 hover:border-rose-400"
                    btnColor="bg-rose-600 text-white shadow-rose-500/30"
                  />
                </div>
              </div>

              {/* ثانياً: المتابعة الإدارية وشؤون مكتب مدير القسم */}
              <div>
                <h3 className="text-lg sm:text-xl font-black mb-4 border-b pb-2 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700 flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-teal-500" />
                  <span>المتابعة الإدارية وشؤون مكتب مدير القسم</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 justify-center items-stretch">
                  
                  {isSupervisory && (
                    <>
                      {/* 5. بريد موظفي مدير القسم المحال */}
                      <DirectorCard 
                        href="/departments/department-followup?tab=staff_mail"
                        icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-teal-400" />}
                        title="بريد موظفي مدير القسم المحال"
                        desc="الرقابة اللحظية على الكتب المحالة لكادر مدير القسم وحالة القراءة والإنجاز"
                        btnLabel="بريد كادر المدير"
                        bg="bg-teal-500/15"
                        borderC="border-teal-500/40 hover:border-teal-400"
                        btnColor="bg-teal-500 text-white shadow-teal-500/30"
                      />

                      {/* 6. تقييم موظفي مدير القسم */}
                      <DirectorCard 
                        href="/departments/department-followup?tab=staff_evaluations"
                        icon={<Award className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400" />}
                        title="تقييم موظفي مدير القسم"
                        desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري لكادر مدير قسم التنسيق والمتابعة المركزي"
                        btnLabel="تقييم كادر المدير"
                        bg="bg-emerald-500/15"
                        borderC="border-emerald-500/40 hover:border-emerald-400"
                        btnColor="bg-emerald-500 text-white shadow-emerald-500/30"
                      />
                    </>
                  )}

                  {/* 7. احتياجات مدير القسم */}
                  {canView('stationery') && (
                    <DirectorCard 
                      href="/departments/department-followup?tab=stationery"
                      icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400" />}
                      title="احتياجات مدير القسم"
                      desc="طلبات القرطاسية والأثاث والحاسبات والتجهيزات الخاصة بمدير القسم"
                      btnLabel="طلبات التجهيز"
                      bg="bg-purple-500/15"
                      borderC="border-purple-500/40 hover:border-purple-400"
                      btnColor="bg-purple-500 text-white shadow-purple-500/30"
                    />
                  )}

                  {/* 8. اقتراحات الموظفين للاطلاع */}
                  <DirectorCard 
                    href="/departments/department-followup?tab=suggestions"
                    icon={<Lightbulb className="w-10 h-10 sm:w-12 sm:h-12 text-yellow-400" />}
                    title="اقتراحات الموظفين"
                    desc="استعراض ومتابعة كافة المقترحات والأفكار التطويرية المقدمة من كوادر ومنتسبي القسم للاطلاع عليها والتوجيه بشأنها"
                    btnLabel="استعراض المقترحات"
                    bg="bg-yellow-500/15"
                    borderC="border-yellow-500/40 hover:border-yellow-400"
                    btnColor="bg-yellow-500 text-slate-950 shadow-yellow-500/30"
                  />
                </div>
              </div>

            </div>
          </>
        )}

        {isTabUnauthorized && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200 mt-6">
            ليست لديك صلاحية للوصول إلى هذا التبويب.
          </div>
        )}

        {/* عرض المحتوى بحسب التبويب النشط */}

        {/* 1. بريد وتهميش مدير القسم */}
        {activeTab === 'manager_mail' && canView('manager_mail') && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">بريد وتهميش مدير القسم</h2>
                     <p className="text-xs font-bold text-slate-500">التهميش، التوقيع، وتوجيه الإحالات للشعب والكوادر</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <BranchMailbox departmentName="مكتب مدير القسم" theme={theme} />
                </div>
            </div>
        )}

        {/* 2. البريد الصادر وتوقيع مدير القسم ومتابعة الخروج من القسم */}
        {activeTab === 'manager_outgoing' && canView('manager_mail') && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">البريد الصادر وتوقيع مدير القسم</h2>
                     <p className="text-xs font-bold text-slate-500">متابعة مسودات الكتب الصادرة، التوقيع والمصادقة، والخروج من القسم</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <ManagerOutgoingMailTab departmentName="مكتب مدير القسم" theme={theme} />
                </div>
            </div>
        )}

        {/* سجل العمليات والحركات المركزي لكافة الموظفين والمسؤولين */}
        {!isTabUnauthorized && activeTab === 'operations_log' && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">سجل العمليات والحركات المركزي</h2>
                     <p className="text-xs font-bold text-slate-500">متابعة ورقابة حركات وعمليات كافة موظفي ومسؤولي القسم لحظياً</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <DepartmentActivityLogsTab departmentName="مكتب مدير القسم" isDirectorView={true} />
                </div>
            </div>
        )}

        {/* 2. متابعة إنجاز البريد المركزي */}
        {activeTab === 'mail_tracking' && canView('mail_tracking') && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">متابعة إنجاز البريد</h2>
                     <p className="text-xs font-bold text-slate-500">الرقابة اللحظية على نسب الإنجاز والمعاملات المحالة للشعب والكوادر</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <MailTrackingTab mail={mail} />
                </div>
            </div>
        )}

        {/* 3. تقييم مسؤولي الشعب والوكلاء */}
        {activeTab === 'evaluations' && canView('evaluations') && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">تقييم مسؤولي الشعب والوكلاء</h2>
                     <p className="text-xs font-bold text-slate-500">منظومة تقييم القيادات الإدارية ومسؤولي الشعب التسعة</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <DivisionHeadsEvaluationTab />
                </div>
            </div>
        )}

        {/* 4. بريد موظفي مدير القسم المحال */}
        {!isTabUnauthorized && staffToolOk('staff_mail') && activeTab === 'staff_mail' && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">بريد موظفي مدير القسم المحال</h2>
                     <p className="text-xs font-bold text-slate-500">متابعة لحظية لقراءة وإنجاز كتب كوادر مدير القسم</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <DivisionStaffForwardedMailTab departmentName="مكتب مدير القسم" />
                </div>
            </div>
        )}

        {/* 5. تقييم موظفي مدير القسم */}
        {!isTabUnauthorized && staffToolOk('staff_evaluations') && activeTab === 'staff_evaluations' && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">تقييم موظفي مدير القسم</h2>
                     <p className="text-xs font-bold text-slate-500">استمارة تقييم الحافز وتقييم الأداء والعمل الدوري لكادر مدير قسم التنسيق والمتابعة المركزي</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <DivisionStaffEvaluationTab departmentName="مكتب مدير القسم" permPrefix="director" />
                </div>
            </div>
        )}

        {/* 6. احتياجات مدير القسم */}
        {activeTab === 'stationery' && canView('stationery') && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">احتياجات مدير القسم</h2>
                     <p className="text-xs font-bold text-slate-500">طلبات القرطاسية والأثاث والحاسبات والتجهيزات لمدير القسم</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <BroadcastsComponent departmentName="مكتب مدير القسم" activeTab="stationery" isAdmin={false} />
                </div>
            </div>
        )}

        {/* 7. اقتراحات الموظفين للاطلاع */}
        {activeTab === 'suggestions' && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">اقتراحات الموظفين</h2>
                     <p className="text-xs font-bold text-slate-500">استعراض المقترحات والأفكار التطويرية المقدمة من كوادر ومنتسبي القسم للاطلاع والتوجيه</p>
                   </div>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <CentralEmployeeRecordManager activeTab="suggestions" onBack={() => router.push('/departments/department-followup?tab=home')} />
                </div>
            </div>
        )}

        {/* 8. إجازات وموافقات الدوام (الموقف الصباحي) */}
        {!isTabUnauthorized && activeTab === 'leaves' && (
            <div className="space-y-6 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2">
                     <ArrowRight className="w-4 h-4" /> العودة لمدير القسم
                   </button>
                   <div>
                     <h2 className="text-xl font-black text-slate-800 dark:text-white">موافقات إجازات الموظفين (الموقف الصباحي)</h2>
                     <p className="text-xs font-bold text-slate-500">استعراض ومصادقة الإجازات الاعتيادية والمرضية المحالة لمدير القسم من الموقف الصباحي لكافة الشعب، وإشعار وحدة البصمة فوراً</p>
                   </div>
                </div>
                <DirectorLeaveApprovals
                   canApprove={canApproveLeaves}
                   approverName={String(effectiveUser?.name || effectiveUser?.displayName || '')}
                />
                <details className="rounded-3xl no-print border bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:border-slate-600/60">
                   <summary className="cursor-pointer select-none px-5 py-4 text-base font-black text-slate-800 dark:text-white">
                     السجل التفصيلي لطلبات الإجازات (من الملف الشخصي والسجلات المركزية)
                   </summary>
                   <div className="p-4 sm:p-6 pt-0">
                     <CentralEmployeeRecordManager activeTab="leaves" onBack={() => router.push('/departments/department-followup?tab=home')} />
                   </div>
                </details>
            </div>
        )}

        {/* دعم البريد الصادر والوارد القديم لو تم استدعاؤه */}
        {activeTab === 'incoming_mail' && (
            <div className="space-y-6">
                <BranchMailSystem departmentName="مكتب مدير القسم" mode="incoming" />
            </div>
        )}
        {activeTab === 'outgoing_mail' && (
            <div className="space-y-6">
                <BranchMailSystem departmentName="مكتب مدير القسم" mode="outgoing" />
            </div>
        )}
        {activeTab === 'archive_unit' && (
            <CentralArchiveUnitTab departmentName="مكتب مدير القسم" />
        )}
        {activeTab === 'papers_unit' && (
            <div className="space-y-6">
                <div className="flex items-center gap-3 mb-4">
                    <Radio className="w-8 h-8 text-sky-500 dark:text-sky-400" />
                    <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة الإبراق</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-sky-500/30 p-5">
                        <h4 className="font-black text-sky-500 mb-4 flex items-center gap-2"><Mail className="w-5 h-5"/> استقبال البريد الخارجي الوارد</h4>
                        <button onClick={() => router.push('/departments/department-followup?tab=incoming_mail')} className="mt-4 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                            <Mail className="w-4 h-4"/> عرض الوارد
                        </button>
                    </div>
                    <div className="bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-cyan-500/30 p-5">
                        <h4 className="font-black text-cyan-500 mb-4 flex items-center gap-2"><Send className="w-5 h-5"/> إرسال البريد الخارجي الصادر</h4>
                        <button onClick={() => router.push('/departments/department-followup?tab=outgoing_mail')} className="mt-4 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                            <Send className="w-4 h-4"/> عرض الصادر
                        </button>
                    </div>
                </div>
            </div>
        )}

      </div>
    </DashboardLayout>
  );
}

function DirectorCard(props: any) {
  return <UnifiedHomeCard {...props} />;
}

export default function DepartmentFollowupPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    }>
      <DepartmentFollowupContent />
    </Suspense>
  );
}
