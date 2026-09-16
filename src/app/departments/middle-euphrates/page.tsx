"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { ShieldCheck, Droplet, Factory, Zap, MapPin, Send, Mail, PenTool, ClipboardList, BookOpen } from 'lucide-react';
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
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';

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

  const canViewTab = (key: string) => {
    if (dbUser?.role === 'admin') return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const handleDownloadAllEmpty = () => {
    exportAllEmptyReportsXlsx('شعبة الفرات الأوسط', BRANCH_REPORTS, DEPARTMENTS).catch(e => {
      console.error(e);
      alert('حدث خطأ أثناء تنزيل المواقف الفارغة.');
    });
  };

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        

        {activeTab === 'admin' && canViewTab('middle_euphrates_admin') && <Panel theme={theme}><AdminSecurity dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_admin" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'products' && canViewTab('middle_euphrates_products') && <Panel theme={theme}><ProductsMovement dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_products" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'factories' && canViewTab('middle_euphrates_factories') && <Panel theme={theme}><FactoriesDepts dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_factories" collectionPrefix={COLLECTION_PREFIX} /></Panel>}
        {activeTab === 'stations' && canViewTab('middle_euphrates_stations') && <Panel theme={theme}><StationsGenerators dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey="middle_euphrates_stations" collectionPrefix={COLLECTION_PREFIX} /></Panel>}

        {['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && (
            <div className={`rounded-3xl p-6 shadow-xl border ${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
                <BroadcastsComponent departmentName="متابعة الفرات الاوسط" activeTab={activeTab} isAdmin={false} />
            </div>
        )}

        {activeTab === 'incoming_mail' && (
            <div className={`rounded-3xl p-6 shadow-xl border ${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
                <BranchMailSystem departmentName="متابعة الفرات الاوسط" mode="incoming" theme={theme} />
            </div>
        )}
        {activeTab === 'outgoing_mail' && (
            <div className={`rounded-3xl p-6 shadow-xl border ${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
                <BranchMailSystem departmentName="متابعة الفرات الاوسط" mode="outgoing" theme={theme} />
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

export default function MiddleEuphratesPage() {
  return <Suspense fallback={null}><MiddleEuphratesContent /></Suspense>;
}
