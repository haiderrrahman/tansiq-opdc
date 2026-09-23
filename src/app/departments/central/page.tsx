"use client";
import { Search, Send, Mail, PenTool, ClipboardList, BookOpen, ShieldCheck, Droplet, Factory, Zap, MapPin, FileDown, FileSpreadsheet } from 'lucide-react';


import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';

import Link from 'next/link';
import AdminSecurity from '../southern/components/AdminSecurity';
import ProductsMovement from '../southern/components/ProductsMovement';
import FactoriesDepts from '../southern/components/FactoriesDepts';
import StationsGenerators from '../southern/components/StationsGenerators';

const DEPARTMENTS = ['بغداد'];
const PERMISSION_KEY = 'central_follow_up';
const COLLECTION_PREFIX = 'central';

import { exportAllEmptyReportsXlsx } from '@/lib/xlsxReports';
import { BRANCH_REPORTS } from '@/lib/branchReports';

import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import InquiriesModule from '@/components/InquiriesModule';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

function CentralContent() {
  const { user, profile, loading } = useAuth() as any;
  const dbUser = profile || user || {};
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const activeUnit = searchParams.get('unit') || null;
  const [unauthorizedTab, setUnauthorizedTab] = useState(false);
  const [theme, setTheme] = useState('dark');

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

  const canView = dbUser?.role === 'admin' || dbUser?.permissions?.[PERMISSION_KEY] === 'view' || dbUser?.permissions?.[PERMISSION_KEY] === 'edit';

  const canViewTab = (key: string) => {
    if (dbUser?.role === 'admin') return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const handleDownloadAllEmpty = () => {
    exportAllEmptyReportsXlsx('الشعبة المركزية', BRANCH_REPORTS, DEPARTMENTS).catch(e => {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل المواقف الفارغة.');
    });
  };

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        {activeTab === 'home' && <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-cyan-500/20 border-cyan-500/50"><MapPin className="w-7 h-7 text-cyan-400" /></div>
            <div><h2 className={`text-2xl font-black tracking-tight text-slate-900 dark:text-white`}>شعبة المتابعة المركزية</h2><p className={`text-sm font-bold mt-1 text-cyan-700 dark:text-cyan-400`}>بغداد الرصافة والكرخ</p></div>
          </div>
        </div>}

        {!activeUnit && activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
          {canView ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 justify-center items-stretch">
            <HomeCard href="?unit=tech_hq" theme={theme} title="المتابعة الفنية / مقر الشركة" icon={<Zap className="w-12 h-12 text-teal-400"/>} />
            <HomeCard href="?unit=tech_baghdad" theme={theme} title="المتابعة الفنية / نهاية توزيع بغداد" icon={<MapPin className="w-12 h-12 text-rose-400"/>} />
            <HomeCard href="?unit=power_stations" theme={theme} title="متابعة محطات الكهرباء" icon={<Zap className="w-12 h-12 text-amber-400"/>} />
            <HomeCard href="?unit=warehouses_private" theme={theme} title="متابعة المستودعات والشركات الناقلة الأهلية" icon={<Factory className="w-12 h-12 text-purple-400"/>} />
            <HomeCard href="?unit=transport_weighing" theme={theme} title="متابعة نشاط النقل والكيل" icon={<MapPin className="w-12 h-12 text-blue-400"/>} />
          </div> : <div className="text-center text-slate-400 font-black p-10">لا توجد صلاحية لعرض هذه الشعبة</div>}
        </div>}

        {activeUnit && activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
          {canView ? <div className="space-y-6">
            <div className="flex justify-start">
               <button onClick={() => router.push('?')} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-sm border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300">العودة للوحدات</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 justify-center items-stretch">
            {(canViewTab('central_admin') || canViewTab('central_products') || canViewTab('central_factories') || canViewTab('central_stations')) && (
                <HomeCard href={`/departments/central?unit=${activeUnit}&tab=positions`} theme={theme} title="المواقف" desc="الإدارة والأمن، حركة المنتجات، المعامل، المحطات" icon={<FileSpreadsheet className="w-12 h-12 text-teal-400"/>} />
            )}
          
            {canViewTab('central_incoming_mail') && <HomeCard href={`/departments/central?unit=${activeUnit}&tab=incoming_mail`} theme={theme} title="البريد الوارد" desc="البريد المحول للشعبة" icon={<Mail className="w-12 h-12 text-rose-400"/>} />}
            {canViewTab('central_outgoing_mail') && <HomeCard href={`/departments/central?unit=${activeUnit}&tab=outgoing_mail`} theme={theme} title="البريد الصادر" desc="إنشاء بريد صادر جديد" icon={<Send className="w-12 h-12 text-sky-400"/>} />}
            {canViewTab('central_stationery') && <HomeCard href={`/departments/central?unit=${activeUnit}&tab=stationery`} theme={theme} title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات" icon={<PenTool className="w-12 h-12 text-purple-400"/>} />}
            {canViewTab('central_forms') && <HomeCard href={`/departments/central?unit=${activeUnit}&tab=forms`} theme={theme} title="ملء المعلومات" desc="استمارات ونماذج الشعبة" icon={<ClipboardList className="w-12 h-12 text-emerald-400"/>} />}
            {canViewTab('central_instructions_circulars') && <HomeCard href={`/departments/central?unit=${activeUnit}&tab=instructions_circulars`} theme={theme} title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية" icon={<BookOpen className="w-12 h-12 text-blue-400"/>} />}
            <HomeCard href={`/departments/central?unit=${activeUnit}&tab=inquiries`} theme={theme} title="متابعة الاستعلامات" desc="طلبات مراجعي الشعبة" icon={<Search className="w-12 h-12 text-indigo-400"/>} />
            </div>
          </div> : <div className="text-center text-slate-400 font-black p-10">لا توجد صلاحية لعرض هذه الشعبة</div>}
        </div>}
        {activeTab === 'positions' && canViewTab('central_positions') && (
          <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
             <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 rounded-xl bg-teal-500/20 flex items-center justify-center">
                       <FileSpreadsheet className="w-5 h-5 text-teal-400"/>
                   </div>
                   <h3 className="text-xl font-black text-slate-800 dark:text-white">المواقف</h3>
                </div>
                {canView && (
                  <button onClick={handleDownloadAllEmpty} className="px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-black flex items-center gap-2 shadow-lg transition-colors">
                    <FileDown className="w-5 h-5" />
                    تحميل المواقف الفارغة
                  </button>
                )}
             </div>
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 justify-center items-stretch">
                {canViewTab('central_admin') && <HomeCard href="/departments/central?tab=admin" theme={theme} title="الإدارة والأمن" desc="اللجان، الجولات، الكوادر" icon={<ShieldCheck className="w-12 h-12"/>} />}
                {canViewTab('central_products') && <HomeCard href="/departments/central?tab=products" theme={theme} title="حركة المنتجات" desc="الزيوت، الغاز، POS، النقل" icon={<Droplet className="w-12 h-12"/>} />}
                {canViewTab('central_factories') && <HomeCard href="/departments/central?tab=factories" theme={theme} title="المعامل ودوائر الدولة" desc="المجهز للمعامل" icon={<Factory className="w-12 h-12"/>} />}
                {canViewTab('central_stations') && <HomeCard href="/departments/central?tab=stations" theme={theme} title="المحطات والمولدات" desc="موقف تجهيز محطات الوقود" icon={<Zap className="w-12 h-12"/>} />}
             </div>
          </div>
        )}

        

        {activeTab === 'admin' && canViewTab('central_admin') && <Panel theme={theme}><AdminSecurity dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_admin" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'products' && canViewTab('central_products') && <Panel theme={theme}><ProductsMovement dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_products" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'factories' && canViewTab('central_factories') && <Panel theme={theme}><FactoriesDepts dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_factories" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'stations' && canViewTab('central_stations') && <Panel theme={theme}><StationsGenerators dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="central_stations" collectionPrefix={COLLECTION_PREFIX} /></Panel>}

        {!unauthorizedTab && ['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(`central_${activeTab}`) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                {['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(`central_${activeTab}`) && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BroadcastsComponent departmentName="المتابعة المركزية" activeTab={activeTab} isAdmin={false} />
           </div>
        )}
            </div>
        )}

        {!unauthorizedTab && activeTab === 'incoming_mail' && canViewTab('central_incoming_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BranchMailSystem departmentName="المتابعة المركزية" mode="incoming" theme={theme} />
            </div>
        )}
        {!unauthorizedTab && activeTab === 'outgoing_mail' && canViewTab('central_outgoing_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BranchMailSystem departmentName="المتابعة المركزية" mode="outgoing" theme={theme} />
            </div>
        )}
        
        {!unauthorizedTab && activeTab === 'inquiries' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <InquiriesModule displayFullName={displayFullName} resolveUserName={resolveUserName} />
            </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border transition-colors bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:backdrop-blur-xl dark:border-slate-700/50`}>{children}</div>; }
function HomeCard({ href, title, desc, icon, theme }: any) {
  return <Link href={href} prefetch={true} className={`group relative p-6 rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-cyan-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-cyan-500/50`}><div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-cyan-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-cyan-400`}>{icon}</div><h3 className={`text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>{title}</h3><p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>{desc}</p></Link>;
}

export default function CentralPage() {
  return <Suspense fallback={null}><CentralContent /></Suspense>;
}
