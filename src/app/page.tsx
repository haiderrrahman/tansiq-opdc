"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { Monitor, Truck, FileSignature, Bus, Map, MapPin, Droplets, TrendingUp, ShieldCheck, Layers, Cpu, Target, Info, X, Globe, ArrowLeft, Lock } from 'lucide-react';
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
  const isAdmin = profile?.role === 'admin' || profile?.uid === 'master';
  const perms = profile?.permissions || {};

  const canAccessLogistics = isAdmin || ['committees', 'generators', 'minister', 'deputy', 'archive'].some(k => perms[k] === 'view' || perms[k] === 'edit');
  const canAccessCentral = isAdmin || perms['central_follow_up'] === 'view' || perms['central_follow_up'] === 'edit' || ['central_baghdad', 'central_storage', 'central_fuel', 'central_power'].some(k => perms[k] === 'view' || perms[k] === 'edit');
  const canAccessWestern = isAdmin || perms['western_follow_up'] === 'view' || perms['western_follow_up'] === 'edit' || perms['western_fuel'] === 'view' || perms['western_fuel'] === 'edit';
  const canAccessSouthern = isAdmin || perms['southern_follow_up'] === 'view' || perms['southern_follow_up'] === 'edit' || perms['southern_fuel'] === 'view' || perms['southern_fuel'] === 'edit';
  const canAccessMiddle = isAdmin || perms['middle_euphrates_follow_up'] === 'view' || perms['middle_euphrates_follow_up'] === 'edit' || perms['middle_euphrates_fuel'] === 'view' || perms['middle_euphrates_fuel'] === 'edit';
  
  const canAccessAdmin = isAdmin;
  const canAccessTankers = isAdmin;
  const canAccessPrivateTrans = isAdmin || perms['private_transport'] === 'view' || perms['private_transport'] === 'edit' || perms['transport_contracts'] === 'view' || perms['transport_contracts'] === 'edit';
  const canAccessNational = isAdmin;
  const canAccessPerformance = isAdmin || perms['performance_spss'] === 'view' || perms['performance_spss'] === 'edit';
  const canAccessContracts = isAdmin || perms['transport_contracts'] === 'view' || perms['transport_contracts'] === 'edit';

  const divisions = [
    { id: 'national-center', name: 'الموقف الكلي للشعب', btnLabel: 'دخول للموقف', icon: <Globe className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-blue-400' : 'text-blue-600', iconBg: 'bg-blue-500/20', link: '/departments/fuel-reports', show: canAccessNational },
    { id: 'middle-euphrates', name: 'متابعة الفرات الاوسط', btnLabel: 'دخول للشعبة', icon: <Droplets className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-teal-400' : 'text-teal-600', iconBg: 'bg-teal-500/20', link: '/departments/middle-euphrates', show: canAccessMiddle },
    { id: 'western', name: 'متابعة الغربية وكركوك', btnLabel: 'دخول للشعبة', icon: <Map className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-orange-400' : 'text-orange-600', iconBg: 'bg-orange-500/20', link: '/departments/western', show: canAccessWestern },
    { id: 'southern', name: 'متابعة الجنوبية وواسط', btnLabel: 'دخول للشعبة', icon: <MapPin className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600', iconBg: 'bg-emerald-500/20', link: '/departments/southern', show: canAccessSouthern },
    { id: 'central', name: 'المتابعة المركزية', btnLabel: 'دخول للشعبة', icon: <Target className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-fuchsia-400' : 'text-fuchsia-600', iconBg: 'bg-fuchsia-500/20', link: '/departments/central', show: canAccessCentral },
    { id: 'logistics', name: 'المتابعة اللوجستية', btnLabel: 'دخول للشعبة', icon: <Layers className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-cyan-400' : 'text-cyan-600', iconBg: 'bg-cyan-500/20', link: '/departments/logistics', show: canAccessLogistics },
    { id: 'admin', name: 'الادارة والحاسبة', btnLabel: 'دخول للشعبة', icon: <Cpu className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-slate-300' : 'text-slate-600', iconBg: 'bg-slate-500/20', link: '/departments/admin', show: canAccessAdmin },
    { id: 'private-transport', name: 'النقل الخاص والعقود', btnLabel: 'دخول للشعبة', icon: <Bus className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-yellow-400' : 'text-yellow-600', iconBg: 'bg-yellow-500/20', link: '/departments/private-transport', show: canAccessPrivateTrans },
    { id: 'tankers', name: 'متابعة الحوضيات', btnLabel: 'دخول للشعبة', icon: <Truck className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-rose-400' : 'text-rose-600', iconBg: 'bg-rose-500/20', link: '/departments/tankers', show: canAccessTankers },
    { id: 'performance', name: 'تقييم الأداء', btnLabel: 'دخول للتقييم', icon: <TrendingUp className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600', iconBg: 'bg-emerald-500/20', link: '/departments/performance', show: canAccessPerformance },
    { id: 'contracts', name: 'شعبة متابعة عقود الشركات الناقلة الأهلية', btnLabel: 'دخول للشعبة', icon: <FileSignature className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-purple-400' : 'text-purple-600', iconBg: 'bg-purple-500/20', link: '/departments/contracts', show: canAccessContracts },
    { id: 'users', name: 'إدارة المستخدمين والصلاحيات', btnLabel: 'دخول للإدارة', icon: <ShieldCheck className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-indigo-400' : 'text-indigo-600', iconBg: 'bg-indigo-500/20', link: '/users', show: isAdmin },
    { id: 'about', name: 'عن النظام', btnLabel: '', icon: <Info className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: theme === 'dark' ? 'text-slate-400' : 'text-slate-600', iconBg: 'bg-slate-500/20', link: '#', isModal: true, show: true },
  ];

  const visibleDivisions = divisions.filter(d => d.show);

  return (
    <DashboardLayout>
       {/* تم نقل المؤثرات إلى DashboardLayout لتظهر بكل النظام */}

       <div className="text-center mb-12 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 mt-6 relative z-10">
          <h2 className={`text-2xl sm:text-4xl font-black tracking-tight drop-shadow-lg transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>وزارة النفط - شركة توزيع المنتجات النفطية</h2>
          <h3 className={`text-lg sm:text-2xl font-black drop-shadow-md transition-colors ${theme === 'dark' ? 'text-cyan-300' : 'text-cyan-700'}`}>قسم التنسيق والمتابعة المركزي</h3>
          <div className={`inline-block mt-3 px-6 sm:px-8 py-2 sm:py-2.5 backdrop-blur-xl border rounded-full shadow-lg transition-colors ${theme === 'dark' ? 'bg-slate-800/80 border-cyan-500/30 shadow-[0_0_20px_rgba(6,182,212,0.3)]' : 'bg-white/80 border-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)]'}`}>
             <p className={`text-xs sm:text-base font-extrabold transition-colors ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-700'}`}>اللوحة المركزية لإدارة الشعب والوحدات</p>
          </div>
       </div>

       <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center max-w-6xl mx-auto relative z-10 w-full no-print">
          {visibleDivisions.map((div, i) => {
             const cardContent = (
                <>
                  <div className={`absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 ${div.iconBg.replace('/20', '')}`}></div>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center space-y-2 sm:space-y-4 h-full">
                     <div className={`p-3 sm:p-4 rounded-2xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${div.iconColor} ${theme === 'dark' ? 'bg-[#0a0f1c]/80 border-slate-700' : 'bg-slate-50 border-slate-100'}`}>{div.icon}</div>
                     <h3 className={`text-[11px] sm:text-base font-black leading-snug drop-shadow-md transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{div.name}</h3>
                     <div className="pt-1 sm:pt-2">
                        {div.id === 'about' ? (
                           <span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors ${theme === 'dark' ? 'bg-[#0a0f1c]/50 text-slate-300 border-slate-600' : 'bg-slate-100 text-slate-600 border-slate-200'}`}><Info className="w-2.5 h-2.5 sm:w-3 sm:h-3"/> حول النظام</span>
                        ) : div.link !== '#' ? ( 
                           <span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors ${theme === 'dark' ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 group-hover:bg-cyan-500 group-hover:text-white' : 'bg-cyan-50 text-cyan-700 border-cyan-200 group-hover:bg-cyan-600 group-hover:text-white'}`}>{div.btnLabel || 'دخول'} <ArrowLeft className="w-2.5 h-2.5 sm:w-3 sm:h-3"/></span>
                        ) : ( 
                           <span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors ${theme === 'dark' ? 'bg-slate-800/80 text-slate-500 border-slate-700' : 'bg-slate-100 text-slate-400 border-slate-200'}`}>قريباً <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3"/></span>
                        )}
                     </div>
                  </div>
                </>
             );

             const commonClasses = `group relative backdrop-blur-xl p-3 sm:p-6 rounded-[1.5rem] sm:rounded-3xl border shadow-lg transition-all duration-300 hover:-translate-y-2 overflow-hidden animate-in fade-in zoom-in-95 aspect-square sm:aspect-auto flex flex-col justify-center ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60 hover:border-slate-500 hover:shadow-[0_15px_40px_rgba(6,182,212,0.25)]' : 'bg-white/80 border-slate-200 hover:border-cyan-300 hover:shadow-xl'}`;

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
             <div className={`w-full max-w-md overflow-hidden border relative p-6 sm:p-8 text-center flex flex-col items-center shadow-2xl rounded-[2.5rem] transition-colors ${theme === 'dark' ? 'bg-slate-800/90 backdrop-blur-2xl border-slate-600/60' : 'bg-white border-slate-200'}`}>
                <button onClick={() => setShowAbout(false)} className={`absolute top-5 left-5 p-2 rounded-xl transition-all ${theme === 'dark' ? 'bg-[#0a0f1c]/50 text-slate-400 hover:text-rose-400 hover:bg-slate-700/50' : 'bg-slate-100 text-slate-500 hover:text-rose-500 hover:bg-slate-200'}`}><X className="w-5 h-5"/></button>
                <div className={`h-24 w-24 mb-6 rounded-2xl flex items-center justify-center bg-emerald-500/20 border border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.3)]`}>
                   <ShieldCheck className="w-12 h-12 text-emerald-400" />
                </div>
                <h3 className={`text-xl font-black mb-2 transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>وزارة النفط</h3>
                <h4 className={`text-lg font-black mb-2 transition-colors ${theme === 'dark' ? 'text-cyan-400' : 'text-cyan-600'}`}>شركة توزيع المنتجات النفطية</h4>
                <p className={`text-sm font-bold mb-6 px-4 py-1.5 rounded-full inline-block transition-colors ${theme === 'dark' ? 'text-slate-300 bg-slate-700/50' : 'text-slate-600 bg-slate-100'}`}>قسم التنسيق والمتابعة المركزي</p>
                <div className={`p-5 rounded-2xl border mb-6 w-full shadow-inner transition-colors ${theme === 'dark' ? 'bg-[#0a0f1c]/50 border-slate-700/50' : 'bg-slate-50 border-slate-200'}`}><p className={`text-sm font-bold leading-loose transition-colors ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>نظام خاص بقسم التنسيق والشعب وكافة الأعمال التي يقوم بها القسم.</p></div>
                <div className={`border-t pt-6 w-full transition-colors ${theme === 'dark' ? 'border-slate-700/50' : 'border-slate-200'}`}><p className={`text-xs font-bold mb-2 transition-colors ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>تصميم وتطوير</p><p className={`text-2xl font-black tracking-wide transition-colors ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>حيدر رحمن</p><p className={`text-xs font-black mt-4 transition-colors ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>2026</p></div>
             </div>
          </div>
       )}
    </DashboardLayout>
  );
}