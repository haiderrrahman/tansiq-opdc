"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { ShieldCheck, Droplet, Factory, Zap, MapPin } from 'lucide-react';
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
import { FileDown } from 'lucide-react';

function MiddleEuphratesContent() {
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

  useEffect(() => { if (!loading && !user) router.replace('/auth/login'); }, [user, loading, router]);

  const dbUser = profile || user || {};
  const canView = dbUser?.role === 'admin' || dbUser?.permissions?.[PERMISSION_KEY] === 'view' || dbUser?.permissions?.[PERMISSION_KEY] === 'edit';

  const handleDownloadAllEmpty = () => {
    exportAllEmptyReportsXlsx('شعبة الفرات الأوسط', BRANCH_REPORTS, DEPARTMENTS).catch(e => {
      console.error(e);
      alert('حدث خطأ أثناء تنزيل المواقف الفارغة.');
    });
  };

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        {activeTab === 'home' && <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-cyan-500/20 border-cyan-500/50"><MapPin className="w-7 h-7 text-cyan-400" /></div>
            <div><h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>شعبة متابعة الفرات الأوسط</h2><p className={`text-sm font-bold mt-1 ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-700'}`}>بابل، الديوانية، كربلاء، النجف، المثنى</p></div>
          </div>
          {canView && (
            <button onClick={handleDownloadAllEmpty} className="px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-black flex items-center gap-2 shadow-lg transition-colors">
              <FileDown className="w-5 h-5" />
              تحميل المواقف الفارغة
            </button>
          )}
        </div>}

        {activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 backdrop-blur-2xl border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
          {canView ? <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 justify-center items-stretch">
            <HomeCard href="/departments/middle-euphrates?tab=admin" theme={theme} title="الإدارة والأمن" desc="اللجان، الجولات، الكوادر" icon={<ShieldCheck className="w-12 h-12"/>} />
            <HomeCard href="/departments/middle-euphrates?tab=products" theme={theme} title="حركة المنتجات" desc="الزيوت، الغاز، POS، النقل" icon={<Droplet className="w-12 h-12"/>} />
            <HomeCard href="/departments/middle-euphrates?tab=factories" theme={theme} title="المعامل ودوائر الدولة" desc="المجهز للمعامل" icon={<Factory className="w-12 h-12"/>} />
            <HomeCard href="/departments/middle-euphrates?tab=stations" theme={theme} title="المحطات والمولدات" desc="موقف تجهيز محطات الوقود" icon={<Zap className="w-12 h-12"/>} />
          </div> : <div className="text-center text-slate-400 font-black p-10">لا توجد صلاحية لعرض هذه الشعبة</div>}
        </div>}

        {activeTab === 'admin' && <Panel theme={theme}><AdminSecurity dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey={PERMISSION_KEY} collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'products' && <Panel theme={theme}><ProductsMovement dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey={PERMISSION_KEY} collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'factories' && <Panel theme={theme}><FactoriesDepts dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey={PERMISSION_KEY} collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'stations' && <Panel theme={theme}><StationsGenerators dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey={PERMISSION_KEY} collectionPrefix={COLLECTION_PREFIX} /></Panel>}
      </div>
    </DashboardLayout>
  );
}

function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 backdrop-blur-xl border-slate-700/50' : 'bg-white border-slate-200'}`}>{children}</div>; }
function HomeCard({ href, title, desc, icon, theme }: any) {
  return <Link href={href} prefetch={true} className={`group relative p-6 rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700 hover:border-cyan-500/50' : 'bg-white border-slate-200 hover:border-cyan-300'}`}><div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700 text-cyan-400' : 'bg-slate-50 border-slate-100 text-cyan-600'}`}>{icon}</div><h3 className={`text-lg font-black leading-snug mt-4 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{title}</h3><p className={`text-xs font-bold mt-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{desc}</p></Link>;
}

export default function MiddleEuphratesPage() {
  return <Suspense fallback={null}><MiddleEuphratesContent /></Suspense>;
}
