"use client";
import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import Link from 'next/link';
import { Globe, Clock, LayoutDashboard } from 'lucide-react';
import MailTrackingTab from '../admin/components/MailTrackingTab';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';

function DepartmentFollowupContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [mail, setMail] = useState<any[]>([]);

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
        const unsub = onSnapshot(query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc')), (s) => setMail(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        return () => unsub();
    } catch (e) { console.error(e); }
  }, [user]);

  const isAdminRole = user?.role === 'admin' || profile?.role === 'admin';
  const isDeptManager = ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(profile?.role);
  const perms = profile?.permissions || {};
  
  const canAccessNational = isAdminRole || isDeptManager || perms['national_center_reports'] === 'view' || perms['national_center_reports'] === 'edit';
  const canTrackMail = isDeptManager || isAdminRole;

  const canAccessPage = canAccessNational || canTrackMail;

  if (loading || !user) return (
    <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
      <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  if (!canAccessPage) return (
    <DashboardLayout>
      <div className="flex h-screen items-center justify-center text-slate-500 font-bold text-xl">
        لا توجد صلاحية للوصول إلى هذه الصفحة
      </div>
    </DashboardLayout>
  );

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        {activeTab === 'home' && (
          <>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative z-10 no-print mt-6">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-blue-500/20 border-blue-500/50">
                  <LayoutDashboard className="w-7 h-7 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">مكتب مدير القسم</h2>
                  <p className="text-sm font-bold mt-1 text-blue-700 dark:text-blue-400">لوحة المتابعة الشاملة</p>
                </div>
              </div>
            </div>

            <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
              <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch">
                {canAccessNational && (
                  <Link href="/departments/fuel-reports" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-blue-500/20 border-blue-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-blue-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <Globe className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-blue-500 dark:group-hover:text-blue-300 transition-colors">الموقف الكلي للشعب</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-blue-500 shadow-lg shadow-blue-500/30">دخول للموقف</div>
                  </Link>
                )}

                {canTrackMail && (
                  <Link href="/departments/department-followup?tab=mail_tracking" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-indigo-500/20 border-indigo-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-indigo-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <Clock className="w-10 h-10 sm:w-12 sm:h-12 text-indigo-400"/>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-indigo-500 dark:group-hover:text-indigo-300 transition-colors">متابعة إنجاز البريد</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-indigo-500 shadow-lg shadow-indigo-500/30">دخول للمتابعة</div>
                  </Link>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === 'mail_tracking' && canTrackMail && (
            <div className="space-y-6 animate-in fade-in duration-300 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة للوحة القسم</button>
                   <h2 className="text-xl font-black text-slate-800 dark:text-white">متابعة إنجاز البريد</h2>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <MailTrackingTab mail={mail} />
                </div>
            </div>
        )}

      </div>
    </DashboardLayout>
  );
}


export default function DepartmentFollowupPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]"><div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" /></div>}>
      <DepartmentFollowupContent />
    </Suspense>
  );
}
