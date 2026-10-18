"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { 
  Briefcase, Layers, Users, Zap, FileText, Archive, Home, Send, 
  Mail, PenTool, ClipboardList, BookOpen, UserCog, Calculator, 
  ShieldCheck, Cpu, MessageSquare, GraduationCap, TrendingUp, 
  CheckCircle, Plane, Calendar, Clock, X, Plus, Lightbulb, Award, Activity, Radio 
} from 'lucide-react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';
import DepartmentActivityLogsTab from '@/components/DepartmentActivityLogsTab';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import { isSupervisoryRole } from '@/lib/departments';

// استدعاء مكونات اللوجستية
import CommitteesTab from './components/CommitteesTab';
import GeneratorsTab from './components/GeneratorsTab';
import ReportsTab from './components/ReportsTab';
import ArchivesTab from './components/ArchivesTab';
import ElectronicSystemsTab from './components/ElectronicSystemsTab';

const DEPARTMENTS = ['مقر الشركة', 'بغداد', 'البصرة', 'ميسان', 'ذي قار', 'واسط', 'النجف', 'كربلاء', 'بابل', 'الديوانية', 'نينوى', 'كركوك', 'صلاح الدين', 'الأنبار', 'ديالى'];

function LogisticsContent() {
  const { user, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';

  const [dbUser, setDbUser] = useState<any>(null);
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
      setTheme(localStorage.getItem('opdc_theme') || 'dark');
      const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
      window.addEventListener('themeChange', handleThemeChange);
      return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, 'users_login', user.uid), (d) => { if(d.exists()) setDbUser(d.data()); });
    return () => unsub();
  }, [user]);

  if (loading || !user || !dbUser) return null;

  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(dbUser?.role);
  const isSupervisory = isSupervisoryRole(dbUser?.role);
  const canView = (module: string) => 
    isLeadership || 
    dbUser?.role === 'admin' || 
    dbUser?.permissions?.[module] === 'view' || 
    dbUser?.permissions?.[module] === 'edit' ||
    (module === 'committees' && dbUser?.assignedReportKey === 'committees') ||
    (module === 'generators' && dbUser?.assignedReportKey === 'generators') ||
    (module === 'minister' && dbUser?.assignedReportKey === 'minister') ||
    (module === 'deputy' && dbUser?.assignedReportKey === 'deputy');
  const canViewTab = canView;

  const visibleCards = [
    { id: 'archive', perm: 'archive_merged', title: 'البريد الوارد والصادر', desc: 'إدارة البريد المحول والأرشفة المحلية', icon: <Archive className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>, bg: theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50', borderC: theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200' },
    { id: 'staff_mail', perm: 'is_supervisory', title: 'بريد موظفي الشعبة المحال', desc: 'متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة', icon: <Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>, bg: theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50', borderC: theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200' },
    { id: 'staff_evaluations', perm: 'is_supervisory', title: 'تقييم موظفي الشعبة', desc: 'استمارة تقييم الحافز وتقييم الأداء والعمل الدوري', icon: <Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>, bg: theme === 'dark' ? 'bg-yellow-500/20' : 'bg-yellow-50', borderC: theme === 'dark' ? 'border-yellow-500/50' : 'border-yellow-200' },
    { id: 'staff_activity_log', perm: 'is_supervisory', title: 'سجل حركات موظفي الشعبة', desc: 'متابعة العمليات والحركات اليومية لكادر الشعبة', icon: <Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>, bg: theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50', borderC: theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200' },
    { id: 'suggestions', perm: 'is_supervisory', title: 'اقتراحات موظفي الشعبة', desc: 'مراجعة مقترحات كادر الشعبة وإحالتها لمدير القسم', icon: <Lightbulb className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>, bg: theme === 'dark' ? 'bg-yellow-500/20' : 'bg-yellow-50', borderC: theme === 'dark' ? 'border-yellow-500/50' : 'border-yellow-200' },
    { id: 'stationery', perm: 'logistics_stationery', title: 'احتياجات الشعبة', desc: 'قرطاسية وأثاث وحاسبات وتجهيزات', icon: <PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>, bg: theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50', borderC: theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200' },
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
  
  let unauthorizedTab = activeTab !== 'home' && activeRequiresPerm[activeTab] && !canView(activeRequiresPerm[activeTab]);
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log', 'suggestions'].includes(activeTab) && !isSupervisory) {
    unauthorizedTab = true;
  }
  if (activeTab === 'archive' && !canView('archive') && !canView('logistics_incoming_mail') && !canView('logistics_outgoing_mail')) {
    unauthorizedTab = true;
  }
  if (activeTab === 'correspondence' && !canView('minister') && !canView('deputy')) {
    unauthorizedTab = true;
  }
  if (activeTab === 'technical' && !canView('generators') && !canView('electronic_systems')) {
    unauthorizedTab = true;
  }
  if (['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && !canView(`logistics_${activeTab}`)) {
    unauthorizedTab = true;
  }

  const hasAnyUnit = canView('committees') || canView('generators') || canView('electronic_systems') || canView('minister') || canView('deputy');

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-500">
        
        {/* الترويسة */}
        {activeTab === 'home' && (
        <div className="flex items-center gap-4 mb-6 relative z-10 no-print">
           <div className={`h-14 w-14 rounded-2xl flex items-center justify-center shadow-xl border ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-600/60' : 'bg-white border-slate-200'}`}>
               <Layers className={`w-7 h-7 ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-600'}`} />
           </div>
           <div>
               <h2 className={`text-2xl font-black transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>شعبة المتابعة اللوجستية</h2>
               <p className={`text-sm font-bold mt-1 transition-colors ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-700'}`}>إدارة اللجان، المولدات السكنية، تقارير الوزير والوكيل، والبريد الوارد والصادر والرقابة على كوادر الشعبة</p>
           </div>
        </div>
        )}

        {/* البطاقات الرئيسية */}
        {activeTab === 'home' && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  {hasAnyUnit && (
                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>وحدات الشعبة</h3>
                      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-6 justify-center">
                          {canView('committees') && <HomeCard id="committees" theme={theme} title="وحدة متابعة اللجان التحقيقية" icon={<ShieldCheck className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} desc="" bg={theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50'} borderC={theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200'} />}
                          {(canView('generators') || canView('electronic_systems')) && <HomeCard id="technical" theme={theme} title="وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات" icon={<Cpu className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} desc="" bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} />}
                          {(canView('minister') || canView('deputy')) && <HomeCard id="correspondence" theme={theme} title="وحدة متابعة اجابات المراسلات" icon={<MessageSquare className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} desc="" bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} />}
                      </div>
                  </div>
                  )}
                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 mt-8 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>إدارة وأعمال الشعبة</h3>
                      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 justify-center">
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
        
        {/* بريد موظفي الشعبة المحال (قاعدة إشراف مسؤول الشعبة) */}
        {!unauthorizedTab && activeTab === 'staff_mail' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة المتابعة اللوجستية" />
            </div>
        )}

        {/* تقييم موظفي الشعبة (حافز وأداء) */}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة المتابعة اللوجستية" />
            </div>
        )}

        {/* سجل حركات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="شعبة المتابعة اللوجستية" isDirectorView={false} />
            </div>
        )}

        {/* اقتراحات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'suggestions' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab="suggestions" departmentName="شعبة المتابعة اللوجستية" onBack={() => router.push('?tab=home')} />
            </div>
        )}

        {activeTab === 'correspondence' && !unauthorizedTab && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>وحدة متابعة إجابات المراسلات</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-3 sm:gap-6 justify-center max-w-4xl mx-auto">
                          {canView('minister') && <HomeCard id="minister" theme={theme} title="تقارير السيد الوزير" icon={<FileText className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} desc="المواقف المرفوعة إلى مكتب السيد الوزير" bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} />}
                          {canView('deputy') && <HomeCard id="deputy" theme={theme} title="تقارير السيد الوكيل" icon={<FileText className="w-8 h-8 sm:w-12 sm:h-12 text-fuchsia-400"/>} desc="المواقف المرفوعة إلى مكتب السيد الوكيل" bg={theme === 'dark' ? 'bg-fuchsia-500/20' : 'bg-fuchsia-50'} borderC={theme === 'dark' ? 'border-fuchsia-500/50' : 'border-fuchsia-200'} />}
                      </div>
                  </div>
              </div>
           </div>
        )}

        {activeTab === 'technical' && !unauthorizedTab && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-3 sm:gap-6 justify-center max-w-4xl mx-auto">
                          {canView('generators') && <HomeCard id="generators" theme={theme} title="المولدات السكنية" icon={<Zap className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} desc="مواقف وتجهيز المولدات الأهلية" bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} />}
                          {canView('electronic_systems') && <HomeCard id="electronic_systems" theme={theme} title="متابعة الأنظمة الإلكترونية" icon={<Radio className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400 animate-pulse"/>} desc="نظام متابعة الحوضيات ونظام تعقب المركبات (GPRS / GPS)" bg={theme === 'dark' ? 'bg-gradient-to-br from-cyan-950/40 via-slate-900/60 to-blue-950/40 shadow-lg shadow-cyan-500/10' : 'bg-gradient-to-br from-cyan-50 to-blue-50'} borderC={theme === 'dark' ? 'border-cyan-500/50 hover:border-cyan-400' : 'border-cyan-300 hover:border-cyan-500'} />}
                      </div>
                  </div>
              </div>
           </div>
        )}

        {!unauthorizedTab && activeTab === 'committees' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><CommitteesTab dbUser={dbUser} user={user} DEPARTMENTS={DEPARTMENTS} /></div>}
        {!unauthorizedTab && activeTab === 'generators' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><GeneratorsTab dbUser={dbUser} user={user} /></div>}
        {!unauthorizedTab && activeTab === 'electronic_systems' && <div className="rounded-3xl p-3 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ElectronicSystemsTab dbUser={dbUser} user={user} theme={theme} /></div>}
        {!unauthorizedTab && activeTab === 'minister' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ReportsTab dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} type="minister" /></div>}
        {!unauthorizedTab && activeTab === 'deputy' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ReportsTab dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} type="deputy" /></div>}
        {!unauthorizedTab && activeTab === 'archive' && <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ArchivesTab dbUser={dbUser} theme={theme} /></div>}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('logistics_stationery') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="شعبة المتابعة اللوجستية" activeTab={activeTab} isAdmin={false} />
            </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function HomeCard({ id, title, desc, icon, bg, borderC, theme }: any) {
  return (
    <Link href={`/departments/logistics?tab=${id}`}>
      <div className={`group relative ${bg} p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border ${borderC} shadow-md transition-all duration-300 hover:-translate-y-2 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full`}>
         <div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900"></div>
         <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700' : 'bg-white border-slate-100'}`}>
                {icon}
            </div>
            <h3 className={`text-sm sm:text-lg font-black leading-snug transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{title}</h3>
            {desc && <p className={`text-xs font-bold transition-colors ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{desc}</p>}
         </div>
      </div>
    </Link>
  );
}

export default function LogisticsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-[#0f172a] w-full flex items-center justify-center"><div className="animate-spin rounded-full border-4 border-cyan-500 border-t-transparent w-8 h-8 sm:w-12 sm:h-12"></div></div>}>
      <LogisticsContent />
    </Suspense>
  );
}