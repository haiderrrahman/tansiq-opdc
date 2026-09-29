"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { Monitor, Truck, FileSignature, Bus, Map, MapPin, Droplets, TrendingUp, ShieldCheck, Layers, Cpu, Target, Info, X, Globe, LayoutDashboard, ArrowLeft, Lock, Network, UserCircle, Briefcase } from 'lucide-react';
import Link from 'next/link';

export default function MainPortal() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const [showAbout, setShowAbout] = useState(false);
  const [theme, setTheme] = useState('dark');

  // قراءة الثيم والتجاوب مع الوضع الليلي/النهاري
  useEffect(() => {
      const currentTheme = localStorage.getItem('opdc_theme') || 'dark';
      setTheme(currentTheme);
      const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
      window.addEventListener('themeChange', handleThemeChange);
      return () => window.removeEventListener('themeChange', handleThemeChange);
  }, []);

  useEffect(() => { 
    if (!loading && !user) {
      router.replace('/auth/login');
    }
  }, [user, loading, router]);

  useEffect(() => { 
    ['/departments/southern','/departments/central','/departments/middle-euphrates','/departments/western','/departments/fuel-reports','/departments/private-transport'].forEach((href) => {
      try { router.prefetch(href); } catch {}
    });
  }, [user, router]);
  const isAdmin = profile?.role === 'admin';
  const perms = profile?.permissions || {};

  const canAccessLogistics = isAdmin || ['committees', 'generators', 'minister', 'deputy', 'archive'].some(k => perms[k] === 'view' || perms[k] === 'edit');
  const canAccessCentral = isAdmin || perms['central_follow_up'] === 'view' || perms['central_follow_up'] === 'edit' || ['central_baghdad', 'central_storage', 'central_fuel', 'central_power'].some(k => perms[k] === 'view' || perms[k] === 'edit');
  const canAccessWestern = isAdmin || perms['western_follow_up'] === 'view' || perms['western_follow_up'] === 'edit' || perms['western_fuel'] === 'view' || perms['western_fuel'] === 'edit';
  const canAccessSouthern = isAdmin || perms['southern_follow_up'] === 'view' || perms['southern_follow_up'] === 'edit' || perms['southern_fuel'] === 'view' || perms['southern_fuel'] === 'edit';
  const canAccessMiddle = isAdmin || perms['middle_euphrates_follow_up'] === 'view' || perms['middle_euphrates_follow_up'] === 'edit' || perms['middle_euphrates_fuel'] === 'view' || perms['middle_euphrates_fuel'] === 'edit';
  
  const canAccessAdmin = isAdmin || ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(profile?.role);
  const canAccessTankers = isAdmin;
  const canAccessPrivateTrans = isAdmin || perms['private_transport'] === 'view' || perms['private_transport'] === 'edit';
  const canAccessNational = isAdmin || ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(profile?.role) || perms['national_center_reports'] === 'view' || perms['national_center_reports'] === 'edit';
  const canAccessPerformance = isAdmin || perms['performance_spss'] === 'view' || perms['performance_spss'] === 'edit';

  const divisions = [
    { id: 'employee-profile', name: 'ملفي الشخصي (الخدمات والوثائق)', btnLabel: 'دخول لملفي', icon: <Briefcase className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-amber-600 dark:text-amber-400', iconBg: 'bg-amber-500/20', link: '/employee-profile', show: true },
    { id: 'admin', name: 'شعبة الإدارة والحاسبة', btnLabel: 'دخول للشعبة', icon: <Cpu className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-slate-600 dark:text-slate-300', iconBg: 'bg-slate-500/20', link: '/departments/admin', show: canAccessAdmin },
    { id: 'logistics', name: 'شعبة المتابعة اللوجستية', btnLabel: 'دخول للشعبة', icon: <Layers className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-cyan-600 dark:text-cyan-400', iconBg: 'bg-cyan-500/20', link: '/departments/logistics', show: canAccessLogistics },
    { id: 'private-transport', name: 'شعبة النقل الأهلي', btnLabel: 'دخول للشعبة', icon: <Bus className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-yellow-600 dark:text-yellow-400', iconBg: 'bg-yellow-500/20', link: '/departments/private-transport', show: canAccessPrivateTrans },
    { id: 'tankers', name: 'شعبة متابعة الحوضيات', btnLabel: 'دخول للشعبة', icon: <Truck className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-rose-600 dark:text-rose-400', iconBg: 'bg-rose-500/20', link: '/departments/tankers', show: canAccessTankers },
    { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', btnLabel: 'دخول للشعبة', icon: <MapPin className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/southern', show: canAccessSouthern },
    { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', btnLabel: 'دخول للشعبة', icon: <Target className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-fuchsia-600 dark:text-fuchsia-400', iconBg: 'bg-fuchsia-500/20', link: '/departments/central', show: canAccessCentral },
    { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', btnLabel: 'دخول للشعبة', icon: <Map className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-orange-600 dark:text-orange-400', iconBg: 'bg-orange-500/20', link: '/departments/western', show: canAccessWestern },
    { id: 'middle-euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', btnLabel: 'دخول للشعبة', icon: <Droplets className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-500/20', link: '/departments/middle-euphrates', show: canAccessMiddle },
    { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', btnLabel: 'دخول للوحدة', icon: <TrendingUp className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/performance', show: canAccessPerformance },
    { id: 'department-followup', name: 'مكتب مدير القسم', btnLabel: 'دخول للقسم', icon: <LayoutDashboard className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/20', link: '/departments/department-followup', show: canAccessNational || isAdmin || ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(profile?.role) },
    { id: 'users', name: 'إدارة المستخدمين والصلاحيات', btnLabel: 'دخول للإدارة', icon: <ShieldCheck className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-500/20', link: '/users', show: isAdmin },

    { id: 'about', name: 'عن النظام', btnLabel: '', icon: <Info className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-slate-600 dark:text-slate-400', iconBg: 'bg-slate-500/20', link: '#', isModal: true, show: true },
  ];

  const visibleDivisions = divisions.filter(d => d.show);

  return (
    <DashboardLayout>
       {/* تم نقل المؤثرات إلى DashboardLayout لتظهر بكل النظام */}

       <div className="text-center mb-8 space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500 mt-4 relative z-10">
          <h2 className={`text-2xl sm:text-4xl font-black tracking-tight drop-shadow-lg transition-colors text-slate-900 dark:text-white`}>وزارة النفط - شركة توزيع المنتجات النفطية</h2>
          <h3 className={`text-lg sm:text-2xl font-black drop-shadow-md transition-colors text-cyan-700 dark:text-cyan-300`}>قسم التنسيق والمتابعة المركزي</h3>
          <div className={`inline-block mt-2 px-6 sm:px-8 py-1.5 sm:py-2 backdrop-blur-xl border rounded-full shadow-lg transition-colors bg-white/80 border-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)] dark:bg-slate-800/80 dark:border-cyan-500/30 dark:shadow-[0_0_20px_rgba(6,182,212,0.3)]`}>
             <p className={`text-xs sm:text-base font-extrabold transition-colors text-cyan-700 dark:text-cyan-400`}>اللوحة المركزية لإدارة الشعب والوحدات</p>
          </div>
       </div>

       {/* 🌟 بطاقة ملفي الشخصي المميزة في أعلى الصفحة الرئيسية 🌟 */}
       <div className="max-w-6xl mx-auto mb-8 px-2 sm:px-0 relative z-10 animate-in fade-in slide-in-from-bottom-5 duration-500">
          <div className="relative overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-cyan-500/10 backdrop-blur-2xl p-4 sm:p-7 shadow-[0_10px_35px_rgba(245,158,11,0.15)] dark:border-amber-500/30 dark:bg-slate-900/80 dark:shadow-[0_10px_40px_rgba(245,158,11,0.12)]">
             {/* Glow accents */}
             <div className="absolute top-0 right-0 -mr-16 -mt-16 w-56 h-56 rounded-full bg-amber-500/15 blur-3xl pointer-events-none"></div>
             <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-56 h-56 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none"></div>

             <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-5 text-center md:text-right">
                {/* User avatar and welcoming */}
                <div className="flex flex-col sm:flex-row items-center gap-4">
                   <div className="relative">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl border-2 border-amber-400/80 shadow-xl overflow-hidden bg-white dark:bg-slate-800 flex items-center justify-center">
                         {profile?.photoURL ? (
                            <img src={profile.photoURL} alt={profile?.name || 'User'} className="w-full h-full object-cover" />
                         ) : (
                            <UserCircle className="w-full h-full text-amber-500/80" />
                         )}
                      </div>
                      <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 flex items-center justify-center" title="متصل">
                         <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                      </span>
                   </div>

                   <div className="space-y-1">
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                         <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-extrabold text-[11px] border border-amber-500/30">
                            ملفي الشخصي
                         </span>
                         <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                            {profile?.department || 'قسم التنسيق والمتابعة المركزي'}
                         </span>
                      </div>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
                         {profile?.name || user?.displayName || 'الموظف'}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-bold max-w-xl">
                         بوابتك الشخصية المباشرة لمتابعة سجلاتك الوظيفية، الإجازات، الزمنيات، الحضور، الإيفادات، وتوجيه المقترحات للإدارة.
                      </p>
                   </div>
                </div>

                {/* Quick CTA button */}
                <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full md:w-auto">
                   <Link
                      href="/employee-profile"
                      className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-amber-500/30 hover:shadow-amber-500/50 hover:scale-[1.02] active:scale-95 transition-all group"
                   >
                      <Briefcase className="w-5 h-5 group-hover:rotate-6 transition-transform" />
                      <span>الدخول لملفي الشخصي</span>
                      <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                   </Link>
                </div>
             </div>

             {/* Quick pills row */}
             <div className="mt-4 pt-4 border-t border-amber-500/20 flex flex-wrap items-center justify-center md:justify-start gap-2 text-[11px] font-bold">
                <span className="text-slate-500 dark:text-slate-400 ml-1">الخدمات السريعة:</span>
                <Link href="/employee-profile?tab=leaves" className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition-colors flex items-center gap-1">
                   📅 الإجازات
                </Link>
                <Link href="/employee-profile?tab=time_offs" className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition-colors flex items-center gap-1">
                   ⏱️ الزمنيات
                </Link>
                <Link href="/employee-profile?tab=attendance" className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition-colors flex items-center gap-1">
                   ✅ الحضور
                </Link>
                <Link href="/employee-profile?tab=overtime" className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition-colors flex items-center gap-1">
                   ⏳ الساعات الإضافية
                </Link>
                <Link href="/employee-profile?tab=suggestions" className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition-colors flex items-center gap-1">
                   💡 اقتراحي للإدارة
                </Link>
                <Link href="/employee-profile?tab=instructions_circulars" className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition-colors flex items-center gap-1">
                   📖 التعاميم والتعليمات
                </Link>
             </div>
          </div>
       </div>

       <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center max-w-6xl mx-auto relative z-10 w-full no-print">
          {visibleDivisions.map((div, i) => {
             const cardContent = (
                <>
                  <div className={`absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 ${div.iconBg.replace('/20', '')}`}></div>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center space-y-2 sm:space-y-4 h-full">
                     <div className={`p-3 sm:p-4 rounded-2xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${div.iconColor} bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>{div.icon}</div>
                     <h3 className={`text-[11px] sm:text-base font-black leading-snug drop-shadow-md transition-colors text-slate-800 dark:text-white`}>{div.name}</h3>
                     <div className="pt-1 sm:pt-2">
                        {div.id === 'about' ? (
                           <span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#0a0f1c]/50 dark:text-slate-300 dark:border-slate-600`}><Info className="w-2.5 h-2.5 sm:w-3 sm:h-3"/> حول النظام</span>
                        ) : div.link !== '#' ? ( 
                           <span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors bg-cyan-50 text-cyan-700 border-cyan-200 group-hover:bg-cyan-600 group-hover:text-white dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40 dark:group-hover:bg-cyan-500 dark:group-hover:text-white`}>{div.btnLabel || 'دخول'} <ArrowLeft className="w-2.5 h-2.5 sm:w-3 sm:h-3"/></span>
                        ) : ( 
                           <span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/80 dark:text-slate-500 dark:border-slate-700`}>قريباً <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3"/></span>
                        )}
                     </div>
                  </div>
                </>
             );

             const commonClasses = `group relative backdrop-blur-xl p-3 sm:p-6 rounded-[1.5rem] sm:rounded-3xl border shadow-lg transition-all duration-300 hover:-translate-y-2 overflow-hidden animate-in fade-in zoom-in-95 aspect-square sm:aspect-auto flex flex-col justify-center bg-white/80 border-slate-200 hover:border-cyan-300 hover:shadow-xl dark:bg-slate-800/60 dark:border-slate-600/60 dark:hover:border-slate-500 dark:hover:shadow-[0_15px_40px_rgba(6,182,212,0.25)]`;

             if (div.isModal) {
                return (
                   <button
                      key={`div-${div.id}`}
                      onClick={() => setShowAbout(true)}
                      className={commonClasses}
                      style={{ animationDelay: `${i * 40}ms` }}
                   >
                      {cardContent}
                   </button>
                );
             }
             return ( <Link key={`div-${div.id}`} href={div.link} prefetch={true} className={commonClasses} style={{ animationDelay: `${i * 40}ms` }}>{cardContent}</Link> );
          })}
       </div>

       {showAbout && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
             <div className={`w-full max-w-md overflow-hidden border relative p-6 sm:p-8 text-center flex flex-col items-center shadow-2xl rounded-[2.5rem] transition-colors bg-white border-slate-200 dark:bg-slate-800/90 dark:backdrop-blur-2xl dark:border-slate-600/60`}>
                <button onClick={() => setShowAbout(false)} className={`absolute top-5 left-5 p-2 rounded-xl transition-all bg-slate-100 text-slate-500 hover:text-rose-500 hover:bg-slate-200 dark:bg-[#0a0f1c]/50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-slate-700/50`}><X className="w-5 h-5"/></button>
                <img src="/logo.png" alt="شعار وزارة النفط" className="w-24 h-24 mb-6 drop-shadow-xl hover:scale-110 transition-transform duration-500"/>
                <h3 className={`text-xl font-black mb-2 transition-colors text-slate-800 dark:text-white`}>وزارة النفط</h3>
                <h4 className={`text-lg font-black mb-2 transition-colors text-cyan-600 dark:text-cyan-400`}>شركة توزيع المنتجات النفطية</h4>
                <p className={`text-sm font-bold mb-6 px-4 py-1.5 rounded-full inline-block transition-colors text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-700/50`}>قسم التنسيق والمتابعة المركزي</p>
                <div className={`p-5 rounded-2xl border mb-6 w-full shadow-inner transition-colors bg-slate-50 border-slate-200 dark:bg-[#0a0f1c]/50 dark:border-slate-700/50`}><p className={`text-sm font-bold leading-loose transition-colors text-slate-600 dark:text-slate-300`}>نظام خاص بقسم التنسيق والشعب وكافة الأعمال التي يقوم بها القسم.</p></div>
                <div className={`border-t pt-6 w-full transition-colors border-slate-200 dark:border-slate-700/50`}><p className={`text-xs font-bold mb-2 transition-colors text-slate-400 dark:text-slate-500`}>تصميم وتطوير</p><p className={`text-2xl font-black tracking-wide transition-colors text-slate-800 dark:text-white`}>حيدر رحمن</p><p className={`text-xs font-black mt-4 transition-colors text-slate-400 dark:text-slate-500`}>2026</p></div>
             </div>
          </div>
       )}
    </DashboardLayout>
  );
}