"use client";
import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import Link from 'next/link';
import { Globe, Clock, LayoutDashboard, Mail, Briefcase, ClipboardList, BookOpen, GraduationCap, TrendingUp, CheckCircle, Plane, Calendar, X, Plus, Lightbulb, Users, Radio, Archive, Send } from 'lucide-react';
import MailTrackingTab from '../admin/components/MailTrackingTab';
import BranchMailbox from '@/components/BranchMailbox';
import BranchMailSystem from '@/components/BranchMailSystem';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import EmployeeProfileTabs from '@/components/EmployeeProfileTabs';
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

            {activeTab === 'incoming_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailSystem departmentName="مكتب مدير القسم" mode="incoming" />
                </div>
            )}
            {activeTab === 'outgoing_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailSystem departmentName="مكتب مدير القسم" mode="outgoing" />
                </div>
            )}
            {activeTab === 'archive_unit' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-4">
                        <Archive className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة الأرشفة</h2>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold -mt-4 mb-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
                        📁 يُؤرشف هنا كل البريد الوارد المنجز (من وحدة الوارد) والبريد الصادر المنجز (من وحدة الصادر)
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-emerald-500/30 p-5">
                            <h4 className="font-black text-emerald-500 mb-4 flex items-center gap-2"><Archive className="w-5 h-5"/> أرشيف الوارد المركزي</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">تصفح جميع الكتب الواردة المنجزة</p>
                            <button onClick={() => router.push('/departments/department-followup?tab=incoming_mail')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Archive className="w-4 h-4"/> فتح الأرشيف
                            </button>
                        </div>
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-cyan-500/30 p-5">
                            <h4 className="font-black text-cyan-500 mb-4 flex items-center gap-2"><Archive className="w-5 h-5"/> أرشيف الصادر المركزي</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">تصفح جميع الكتب الصادرة المنجزة</p>
                            <button onClick={() => router.push('/departments/department-followup?tab=outgoing_mail')} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Archive className="w-4 h-4"/> فتح الأرشيف
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {activeTab === 'papers_unit' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-4">
                        <Radio className="w-8 h-8 text-sky-500 dark:text-sky-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة الإبراق</h2>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold -mt-4 mb-4 bg-sky-500/10 border border-sky-500/20 rounded-xl px-4 py-3">
                        📡 وحدة الإبراق هي نقطة استقبال البريد الخارجي وتحوله لوحدة الوارد → مكتب مدير القسم. كذلك تستقبل البريد الصادر الخارجي بعد توقيع مدير القسم.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-sky-500/30 p-5">
                            <h4 className="font-black text-sky-500 mb-4 flex items-center gap-2"><Mail className="w-5 h-5"/> استقبال البريد الخارجي الوارد</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400">الكتب الواردة من خارج القسم عبر وحدة الإبراق</p>
                            <button onClick={() => router.push('/departments/department-followup?tab=incoming_mail')} className="mt-4 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Mail className="w-4 h-4"/> عرض الوارد
                            </button>
                        </div>
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-cyan-500/30 p-5">
                            <h4 className="font-black text-cyan-500 mb-4 flex items-center gap-2"><Send className="w-5 h-5"/> إرسال البريد الخارجي الصادر</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400">الكتب الصادرة إلى خارج القسم عبر وحدة الإبراق</p>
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

                {canTrackMail && (
                  <Link href="/departments/department-followup?tab=manager_mail" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-rose-500/20 border-rose-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-rose-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-rose-500 dark:group-hover:text-rose-300 transition-colors">البريد الوارد للمدير</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-rose-500 shadow-lg shadow-rose-500/30">التهميش وإعادة التوجيه</div>
                  </Link>
                )}
              
                {canAccessPage && (
                  <Link href="/departments/department-followup?tab=services" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-orange-500/20 border-orange-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-orange-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-10 h-10 sm:w-12 sm:h-12 text-orange-400 lucide lucide-briefcase"><rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-orange-500 dark:group-hover:text-orange-300 transition-colors">ملف الموظف</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-orange-500 shadow-lg shadow-orange-500/30">دخول للملف</div>
                  </Link>
                )}

                {canAccessPage && (
                  <Link href="/departments/department-followup?tab=stationery" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-purple-500/20 border-purple-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-purple-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400 lucide lucide-pen-tool"><path d="m12 19 7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="m2 2 7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-purple-500 dark:group-hover:text-purple-300 transition-colors">احتياجات الشعبة</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-purple-500 shadow-lg shadow-purple-500/30">دخول للطلبات</div>
                  </Link>
                )}
</div>
            </div>
          </>
        )}

        {activeTab === 'services' && canAccessPage && (
            <div className="space-y-6 animate-in fade-in duration-300 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة للوحة القسم</button>
                   <h2 className="text-xl font-black text-slate-800 dark:text-white">ملف الموظف</h2>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                    <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center items-stretch">
                        <HomeCard href="/departments/department-followup?tab=forms" theme={theme} title="ملء المعلومات" desc="استمارات ونماذج الشعبة" icon={<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=instructions_circulars" theme={theme} title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية" icon={<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=attendance" theme={theme} title="حضور الموظفين" desc="" icon={<CheckCircle className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=missions" theme={theme} title="الايفادات" desc="" icon={<Plane className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=leaves" theme={theme} title="الاجازات" desc="" icon={<Calendar className="w-8 h-8 sm:w-12 sm:h-12 text-rose-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=time_offs" theme={theme} title="الزمنيات" desc="" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-lime-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=overtime" theme={theme} title="الساعات الاضافية" desc="" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=work_duties" theme={theme} title="واجبات العمل" desc="" icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=absences" theme={theme} title="الغيابات" desc="" icon={<X className="w-8 h-8 sm:w-12 sm:h-12 text-red-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=sick_leaves" theme={theme} title="المرضيات" desc="" icon={<Plus className="w-8 h-8 sm:w-12 sm:h-12 text-pink-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=suggestions" theme={theme} title="اقتراحات الموظف" desc="" icon={<Lightbulb className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} />
                        <HomeCard href="/departments/department-followup?tab=employee_file" theme={theme} title="ملف الموظف" desc="ملف شخصي" icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>} />
                    </div>
                </div>
            </div>
        )}

        {canAccessPage && ['suggestions'].includes(activeTab) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 mt-6 animate-in fade-in">
                <CentralEmployeeRecordManager activeTab={activeTab.replace('_emp', '')} onBack={() => router.push('/departments/department-followup?tab=services')} />
            </div>
        )}

        {canAccessPage && ['missions', 'leaves', 'time_offs', 'attendance', 'overtime', 'work_duties', 'absences', 'sick_leaves'].includes(activeTab) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 mt-6 animate-in fade-in">
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/department-followup?tab=services')} />
            </div>
        )}

        {canAccessPage && activeTab === 'employee_file' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 mt-6 animate-in fade-in">
                <EmployeeProfileTabs employeeId={user?.uid} isAdmin={false} />
            </div>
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

        {activeTab === 'manager_mail' && canTrackMail && (
            <div className="space-y-6 animate-in fade-in duration-300 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة للوحة القسم</button>
                   <h2 className="text-xl font-black text-slate-800 dark:text-white">البريد الوارد للمدير</h2>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                   <BranchMailbox departmentName="مكتب مدير القسم" theme={theme} />
                </div>
            </div>
        )}


            {activeTab === 'incoming_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailSystem departmentName="مكتب مدير القسم" mode="incoming" />
                </div>
            )}
            {activeTab === 'outgoing_mail' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <BranchMailSystem departmentName="مكتب مدير القسم" mode="outgoing" />
                </div>
            )}
            {activeTab === 'archive_unit' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-4">
                        <Archive className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة الأرشفة</h2>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold -mt-4 mb-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
                        📁 يُؤرشف هنا كل البريد الوارد المنجز (من وحدة الوارد) والبريد الصادر المنجز (من وحدة الصادر)
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-emerald-500/30 p-5">
                            <h4 className="font-black text-emerald-500 mb-4 flex items-center gap-2"><Archive className="w-5 h-5"/> أرشيف الوارد المركزي</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">تصفح جميع الكتب الواردة المنجزة</p>
                            <button onClick={() => router.push('/departments/department-followup?tab=incoming_mail')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Archive className="w-4 h-4"/> فتح الأرشيف
                            </button>
                        </div>
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-cyan-500/30 p-5">
                            <h4 className="font-black text-cyan-500 mb-4 flex items-center gap-2"><Archive className="w-5 h-5"/> أرشيف الصادر المركزي</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">تصفح جميع الكتب الصادرة المنجزة</p>
                            <button onClick={() => router.push('/departments/department-followup?tab=outgoing_mail')} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Archive className="w-4 h-4"/> فتح الأرشيف
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {activeTab === 'papers_unit' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-4">
                        <Radio className="w-8 h-8 text-sky-500 dark:text-sky-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">وحدة الإبراق</h2>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold -mt-4 mb-4 bg-sky-500/10 border border-sky-500/20 rounded-xl px-4 py-3">
                        📡 وحدة الإبراق هي نقطة استقبال البريد الخارجي وتحوله لوحدة الوارد → مكتب مدير القسم. كذلك تستقبل البريد الصادر الخارجي بعد توقيع مدير القسم.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-sky-500/30 p-5">
                            <h4 className="font-black text-sky-500 mb-4 flex items-center gap-2"><Mail className="w-5 h-5"/> استقبال البريد الخارجي الوارد</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400">الكتب الواردة من خارج القسم عبر وحدة الإبراق</p>
                            <button onClick={() => router.push('/departments/department-followup?tab=incoming_mail')} className="mt-4 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors">
                                <Mail className="w-4 h-4"/> عرض الوارد
                            </button>
                        </div>
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-cyan-500/30 p-5">
                            <h4 className="font-black text-cyan-500 mb-4 flex items-center gap-2"><Send className="w-5 h-5"/> إرسال البريد الخارجي الصادر</h4>
                            <p className="text-sm text-slate-500 dark:text-slate-400">الكتب الصادرة إلى خارج القسم عبر وحدة الإبراق</p>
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

function HomeCard({ href, title, desc, icon, theme }: any) {
  return <Link href={href} prefetch={true} className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-cyan-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-cyan-500/50`}><div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-cyan-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-cyan-400`}>{icon}</div><h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>{title}</h3><p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>{desc}</p></Link>;
}


export default function DepartmentFollowupPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]"><div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" /></div>}>
      <DepartmentFollowupContent />
    </Suspense>
  );
}
