"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Layers, Users, Zap, FileText, Archive, Home, Send, Mail, PenTool, ClipboardList, BookOpen, Factory } from 'lucide-react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';

// استدعاء مكونات اللوجستية (تأكد من صحة المسارات لديك)
import CommitteesTab from './components/CommitteesTab';
import GeneratorsTab from './components/GeneratorsTab';
import ReportsTab from './components/ReportsTab';
import ArchivesTab from './components/ArchivesTab';

const DEPARTMENTS = ['مقر الشركة', 'بغداد', 'البصرة', 'ميسان', 'ذي قار', 'واسط', 'النجف', 'كربلاء', 'بابل', 'الديوانية', 'نينوى', 'كركوك', 'صلاح الدين', 'الأنبار', 'ديالى'];

function LogisticsContent() {
  const { user, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const activeUnit = searchParams.get('unit') || null;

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

  const canView = (module: string) => dbUser?.role === 'admin' || dbUser?.permissions?.[module] === 'view' || dbUser?.permissions?.[module] === 'edit';
  const canViewTab = canView;
  const visibleCards = [
    { id: 'committees', perm: 'committees', title: 'إدارة اللجان', desc: 'متابعة اللجان التحقيقية والدائمية', icon: <Users className="w-12 h-12 text-cyan-400"/>, bg: theme === 'dark' ? 'bg-cyan-500/20' : 'bg-cyan-50', borderC: theme === 'dark' ? 'border-cyan-500/50' : 'border-cyan-200' },
    { id: 'generators', perm: 'generators', title: 'المولدات السكنية', desc: 'مواقف وتجهيز المولدات الأهلية', icon: <Zap className="w-12 h-12 text-amber-400"/>, bg: theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50', borderC: theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200' },
    { id: 'minister', perm: 'minister', title: 'تقارير السيد الوزير', desc: 'المواقف المرفوعة إلى مكتب السيد الوزير', icon: <FileText className="w-12 h-12 text-blue-400"/>, bg: theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50', borderC: theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200' },
    { id: 'deputy', perm: 'deputy', title: 'تقارير السيد الوكيل', desc: 'المواقف المرفوعة إلى مكتب السيد الوكيل', icon: <FileText className="w-12 h-12 text-fuchsia-400"/>, bg: theme === 'dark' ? 'bg-fuchsia-500/20' : 'bg-fuchsia-50', borderC: theme === 'dark' ? 'border-fuchsia-500/50' : 'border-fuchsia-200' },
    { id: 'archive', perm: 'archive', title: 'الصادر والوارد', desc: 'أرشفة الكتب والمخاطبات الرسمية', icon: <Archive className="w-12 h-12 text-emerald-400"/>, bg: theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50', borderC: theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200' },
  
    { id: 'stationery', perm: 'logistics_stationery', title: 'احتياجات الشعبة', desc: 'قرطاسية وأثاث وحاسبات', icon: <PenTool className="w-12 h-12 text-purple-400"/>, bg: theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50', borderC: theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200' },
    { id: 'forms', perm: 'logistics_forms', title: 'ملء المعلومات', desc: 'استمارات وطلبات المعلومات من الإدارة', icon: <ClipboardList className="w-12 h-12 text-emerald-400"/>, bg: theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50', borderC: theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200' },
    { id: 'instructions_circulars', perm: 'logistics_instructions_circulars', title: 'التعليمات والتعاميم', desc: 'التعاميم والتعليمات الواردة من الإدارة', icon: <BookOpen className="w-12 h-12 text-blue-400"/>, bg: theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50', borderC: theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200' },
  
    { id: 'incoming_mail', perm: 'logistics_incoming_mail', title: 'البريد الوارد', desc: 'البريد المحول للشعبة', icon: <Mail className="w-12 h-12 text-rose-400"/>, bg: theme === 'dark' ? 'bg-rose-500/20' : 'bg-rose-50', borderC: theme === 'dark' ? 'border-rose-500/50' : 'border-rose-200' },
    { id: 'outgoing_mail', perm: 'logistics_outgoing_mail', title: 'البريد الصادر', desc: 'إنشاء بريد صادر جديد', icon: <Send className="w-12 h-12 text-sky-400"/>, bg: theme === 'dark' ? 'bg-sky-500/20' : 'bg-sky-50', borderC: theme === 'dark' ? 'border-sky-500/50' : 'border-sky-200' },
  ].filter((card) => card.perm === 'always_true' || canView(card.perm));
  const activeRequiresPerm: Record<string, string> = { committees: 'committees', generators: 'generators', minister: 'minister', deputy: 'deputy', archive: 'archive' };
  const unauthorizedTab = activeTab !== 'home' && activeRequiresPerm[activeTab] && !canView(activeRequiresPerm[activeTab]);

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-500">
        
        {/* الترويسة تتغير للون الأسود في النهار */}
        {activeTab === 'home' && (
        <div className="flex items-center gap-4 mb-6 relative z-10 no-print">
           <div className={`h-14 w-14 rounded-2xl flex items-center justify-center shadow-xl border ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-600/60' : 'bg-white border-slate-200'}`}>
               <Layers className={`w-7 h-7 ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-600'}`} />
           </div>
           <div>
               <h2 className={`text-2xl font-black transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>شعبة المتابعة اللوجستية</h2>
               <p className={`text-sm font-bold mt-1 transition-colors ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-700'}`}>إدارة اللجان، المولدات السكنية، تقارير الوزير والوكيل، والصادر والوارد</p>
           </div>
        </div>
        )}

        {/* البطاقات الملونة */}
        {!activeUnit && activeTab === 'home' && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 justify-center">
                 <HomeCard id="unit_scrap" href="?unit=scrap" title="وحدة متابعة ساحات الخردة والسكراب" icon={<Layers className="w-12 h-12 text-teal-400"/>} bg={theme === 'dark' ? 'bg-teal-500/20' : 'bg-teal-50'} borderC={theme === 'dark' ? 'border-teal-500/50' : 'border-teal-200'} />
                 <HomeCard id="unit_tech_baghdad" href="?unit=tech_baghdad" title="وحدة المتابعة الفنية / بغداد" icon={<Zap className="w-12 h-12 text-amber-400"/>} bg={theme === 'dark' ? 'bg-amber-500/20' : 'bg-amber-50'} borderC={theme === 'dark' ? 'border-amber-500/50' : 'border-amber-200'} />
                 <HomeCard id="unit_warehouses_baghdad" href="?unit=warehouses_baghdad" title="وحدة متابعة مستودعات بغداد" icon={<Archive className="w-12 h-12 text-blue-400"/>} bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} />
                 <HomeCard id="unit_taiji_gas" href="?unit=taiji_gas" title="وحدة متابعة معمل غاز التاجي" icon={<Factory className="w-12 h-12 text-purple-400"/>} bg={theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50'} borderC={theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200'} />
                 <HomeCard id="unit_baghdad_gas" href="?unit=baghdad_gas" title="وحدة متابعة غاز بغداد" icon={<Factory className="w-12 h-12 text-pink-400"/>} bg={theme === 'dark' ? 'bg-pink-500/20' : 'bg-pink-50'} borderC={theme === 'dark' ? 'border-pink-500/50' : 'border-pink-200'} />
              </div>
           </div>
        )}

        {activeUnit && activeTab === 'home' && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-6">
                <div className="flex justify-start">
                   <button onClick={() => router.push('?')} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-sm border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300">العودة للوحدات</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 justify-center">
                    {visibleCards.length === 0 ? (
                      <div className={`col-span-full rounded-3xl p-8 text-center font-black ${theme === 'dark' ? 'bg-slate-900 text-slate-300 border border-slate-700' : 'bg-slate-50 text-slate-700 border border-slate-200'}`}>لا توجد صلاحيات مفعلة لهذا المستخدم داخل شعبة اللوجستية.</div>
                    ) : visibleCards.map((card) => <HomeCard key={card.id} theme={theme} href={`/departments/logistics?unit=${activeUnit}&tab=${card.id}`} {...card} />)}
                </div>
              </div>
           </div>
        )}

        

        {/* عرض المحتوى */}
        {unauthorizedTab && <div className={`rounded-3xl p-8 text-center font-black border ${theme === 'dark' ? 'bg-rose-500/10 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>ليست لديك صلاحية لفتح هذه الواجهة.</div>}
        {!unauthorizedTab && activeTab === 'committees' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><CommitteesTab dbUser={dbUser} user={user} DEPARTMENTS={DEPARTMENTS} /></div>}
        {!unauthorizedTab && activeTab === 'generators' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><GeneratorsTab dbUser={dbUser} user={user} /></div>}
        {!unauthorizedTab && activeTab === 'minister' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ReportsTab dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} type="minister" /></div>}
        {!unauthorizedTab && activeTab === 'deputy' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ReportsTab dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} type="deputy" /></div>}
        {!unauthorizedTab && activeTab === 'archive' && <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50"><ArchivesTab dbUser={dbUser} /></div>}


        {!unauthorizedTab && ['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(`logistics_${activeTab}`) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                {['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(`logistics_${activeTab}`) && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BroadcastsComponent departmentName="شعبة المتابعة اللوجستية" activeTab={activeTab} isAdmin={false} />
           </div>
        )}
            </div>
        )}

        {!unauthorizedTab && activeTab === 'incoming_mail' && canViewTab('logistics_incoming_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="incoming" theme={theme} />
            </div>
        )}
        {!unauthorizedTab && activeTab === 'outgoing_mail' && canViewTab('logistics_outgoing_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="outgoing" theme={theme} />
            </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function HomeCard({ id, title, desc, icon, bg, borderC, theme }: any) {
  return (
    <Link href={`/departments/logistics?tab=${id}`}>
      <div className={`group relative ${bg} p-6 rounded-[2.5rem] border ${borderC} shadow-md transition-all duration-300 hover:-translate-y-2 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full`}>
         <div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900"></div>
         <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700' : 'bg-white border-slate-100'}`}>
                {icon}
            </div>
            <h3 className={`text-lg font-black leading-snug transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{title}</h3>
            <p className={`text-xs font-bold transition-colors ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{desc}</p>
         </div>
      </div>
    </Link>
  );
}

export default function LogisticsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-[#0f172a] w-full flex items-center justify-center"><div className="animate-spin rounded-full border-4 border-cyan-500 border-t-transparent w-12 h-12"></div></div>}>
      <LogisticsContent />
    </Suspense>
  );
}