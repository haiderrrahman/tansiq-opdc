"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { Monitor, Truck, FileSignature, Bus, Map, MapPin, Droplets, TrendingUp, ShieldCheck, Layers, Cpu, Target, Info, X, Globe, ArrowLeft, Lock, Building2, Zap, Activity, Navigation, Box, FileText, CheckCircle, Database, Server, Fingerprint, Mail, Archive, File, FileCode, Users, List, Building, BarChart, Settings, NotebookTabs, HardDrive, ClipboardList, BookOpen, Ban } from 'lucide-react';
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
    { 
        id: 'central', 
        name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 
        btnLabel: 'دخول للشعبة', 
        icon: <Target className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-fuchsia-600 dark:text-fuchsia-400', 
        iconBg: 'bg-fuchsia-500/20', 
        link: '/departments/central', 
        show: canAccessCentral,
        units: [
            { name: 'وحدة المتابعة الفنية في مقر الشركة', icon: <Building2 className="w-4 h-4" /> },
            { name: 'وحدة المتابعة الفنية لهيأة توزيع بغداد', icon: <MapPin className="w-4 h-4" /> },
            { name: 'وحدة متابعة محطات الكهرباء', icon: <Zap className="w-4 h-4" /> },
            { name: 'وحدة المتابعة والشركات الناقلة الاهلية', icon: <Truck className="w-4 h-4" /> },
            { name: 'وحدة متابعة نشاط النقل والتكيل', icon: <Activity className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'tankers', 
        name: 'شعبة متابعة / الحوضيات', 
        btnLabel: 'دخول للشعبة', 
        icon: <Truck className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-rose-600 dark:text-rose-400', 
        iconBg: 'bg-rose-500/20', 
        link: '/departments/tankers', 
        show: canAccessTankers,
        units: [
            { name: 'وحدة متابعة الحوضيات / بغداد-كركوك-ديالى-واسط', icon: <Navigation className="w-4 h-4" /> },
            { name: 'وحدة متابعة الحوضيات / الفرات الاوسط', icon: <Droplets className="w-4 h-4" /> },
            { name: 'وحدة متابعة الحوضيات / المنطقة الجنوبية', icon: <MapPin className="w-4 h-4" /> },
            { name: 'وحدة متابعة الحوضيات / المنطقة الغربية', icon: <Map className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'private-transport', 
        name: 'شعبة النقل الاهلي', 
        btnLabel: 'دخول للشعبة', 
        icon: <Bus className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-yellow-600 dark:text-yellow-400', 
        iconBg: 'bg-yellow-500/20', 
        link: '/departments/private-transport', 
        show: canAccessPrivateTrans,
        units: [
            { name: 'وحدة متابعة مواقع التحميل والتفريغ', icon: <Box className="w-4 h-4" /> },
            { name: 'وحدة الادارة', icon: <ClipboardList className="w-4 h-4" /> },
            { name: 'وحدة وضع ورفع المنع الخاص بالسائقين والحوضيات', icon: <Ban className="w-4 h-4" /> },
            { name: 'وحدة الاعتمادية', icon: <CheckCircle className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'middle-euphrates', 
        name: 'شعبة متابعة فروع الفرات الاوسط', 
        btnLabel: 'دخول للشعبة', 
        icon: <Droplets className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-teal-600 dark:text-teal-400', 
        iconBg: 'bg-teal-500/20', 
        link: '/departments/middle-euphrates', 
        show: canAccessMiddle,
        units: [
            { name: 'وحدة متابعة المستودعات', icon: <Database className="w-4 h-4" /> },
            { name: 'وحدة المتابعة الفنية لهيأة توزيع الفرات الاوسط', icon: <Activity className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'western', 
        name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 
        btnLabel: 'دخول للشعبة', 
        icon: <Map className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-orange-600 dark:text-orange-400', 
        iconBg: 'bg-orange-500/20', 
        link: '/departments/western', 
        show: canAccessWestern,
        units: [
            { name: 'وحدة المستودعات والشركات الناقلة الاهلية', icon: <HardDrive className="w-4 h-4" /> },
            { name: 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربية وفرعي كركوك وديالى', icon: <Activity className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'southern', 
        name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 
        btnLabel: 'دخول للشعبة', 
        icon: <MapPin className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-emerald-600 dark:text-emerald-400', 
        iconBg: 'bg-emerald-500/20', 
        link: '/departments/southern', 
        show: canAccessSouthern,
        units: [
            { name: 'وحدة متابعة المستودعات', icon: <Database className="w-4 h-4" /> },
            { name: 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط', icon: <Activity className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'logistics', 
        name: 'شعبة المتابعة اللوجستية', 
        btnLabel: 'دخول للشعبة', 
        icon: <Layers className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-cyan-600 dark:text-cyan-400', 
        iconBg: 'bg-cyan-500/20', 
        link: '/departments/logistics', 
        show: canAccessLogistics,
        units: [
            { name: 'وحدة متابعة اللجان التحقيقية', icon: <Users className="w-4 h-4" /> },
            { name: 'وحدة المتابعة الفنية للأنظمة والبرامج الخاصة بالحوضيات', icon: <FileCode className="w-4 h-4" /> },
            { name: 'وحدة متابعة اجابات المراسلات', icon: <Mail className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'admin', 
        name: 'شعبة الادارة والحاسبة', 
        btnLabel: 'دخول للشعبة', 
        icon: <Cpu className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-slate-600 dark:text-slate-300', 
        iconBg: 'bg-slate-500/20', 
        link: '/departments/admin', 
        show: canAccessAdmin,
        units: [
            { name: 'وحدة البصمة', icon: <Fingerprint className="w-4 h-4" /> },
            { name: 'وحدة الوارد', icon: <NotebookTabs className="w-4 h-4" /> },
            { name: 'وحدة الصادر', icon: <FileSignature className="w-4 h-4" /> },
            { name: 'وحدة الارشفة', icon: <Archive className="w-4 h-4" /> },
            { name: 'وحدة الاوراق', icon: <FileText className="w-4 h-4" /> },
        ]
    },
    { 
        id: 'performance', 
        name: 'وحدة تقييم الأداء المؤسسي', 
        btnLabel: 'دخول للتقييم', 
        icon: <TrendingUp className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-emerald-600 dark:text-emerald-400', 
        iconBg: 'bg-emerald-500/20', 
        link: '/departments/performance', 
        show: canAccessPerformance,
        units: [] 
    },
    { 
        id: 'national-center', 
        name: 'الموقف الكلي للشعب', 
        btnLabel: 'دخول للموقف', 
        icon: <Globe className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-blue-600 dark:text-blue-400', 
        iconBg: 'bg-blue-500/20', 
        link: '/departments/fuel-reports', 
        show: canAccessNational,
        units: []
    },
    { 
        id: 'users', 
        name: 'إدارة المستخدمين والصلاحيات', 
        btnLabel: 'دخول للإدارة', 
        icon: <ShieldCheck className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-indigo-600 dark:text-indigo-400', 
        iconBg: 'bg-indigo-500/20', 
        link: '/users', 
        show: isAdmin,
        units: []
    },
    { 
        id: 'about', 
        name: 'عن النظام', 
        btnLabel: '', 
        icon: <Info className="w-10 h-10 sm:w-16 sm:h-16" />, 
        iconColor: 'text-slate-600 dark:text-slate-400', 
        iconBg: 'bg-slate-500/20', 
        link: '#', 
        isModal: true, 
        show: true,
        units: []
    },
  ];

  const visibleDivisions = divisions.filter(d => d.show);

  return (
    <DashboardLayout>
       {/* تم نقل المؤثرات إلى DashboardLayout لتظهر بكل النظام */}

       <div className="text-center mb-12 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 mt-6 relative z-10">
          <h2 className={`text-2xl sm:text-4xl font-black tracking-tight drop-shadow-lg transition-colors text-slate-900 dark:text-white`}>وزارة النفط - شركة توزيع المنتجات النفطية</h2>
          <h3 className={`text-lg sm:text-2xl font-black drop-shadow-md transition-colors text-cyan-700 dark:text-cyan-300`}>قسم التنسيق والمتابعة المركزي</h3>
          <div className={`inline-block mt-3 px-6 sm:px-8 py-2 sm:py-2.5 backdrop-blur-xl border rounded-full shadow-lg transition-colors bg-white/80 border-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)] dark:bg-slate-800/80 dark:border-cyan-500/30 dark:shadow-[0_0_20px_rgba(6,182,212,0.3)]`}>
             <p className={`text-xs sm:text-base font-extrabold transition-colors text-cyan-700 dark:text-cyan-400`}>اللوحة المركزية لإدارة الشعب والوحدات</p>
          </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 justify-center max-w-7xl mx-auto relative z-10 w-full no-print px-2 pb-12">
          {visibleDivisions.map((div, i) => {
             const cardContent = (
                <>
                  <div className={`absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 ${div.iconBg.replace('/20', '')}`}></div>
                  <div className="relative z-10 flex flex-col items-center text-center h-full w-full">
                     <div className={`p-3 sm:p-4 rounded-2xl border shadow-xl group-hover:scale-110 transition-transform duration-300 mb-4 ${div.iconColor} bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>{div.icon}</div>
                     <h3 className={`text-[13px] sm:text-base font-black leading-snug drop-shadow-md transition-colors text-slate-800 dark:text-white min-h-[3rem] flex items-center justify-center`}>{div.name}</h3>
                     
                     {/* Units List */}
                     {div.units && div.units.length > 0 && (
                        <div className="w-full flex-grow flex flex-col gap-2 mt-4 mb-6">
                           {div.units.map((unit, idx) => (
                              <div key={idx} className="flex items-center gap-2.5 px-3 py-2 text-[11px] sm:text-xs bg-slate-100/50 dark:bg-slate-900/40 rounded-xl text-right w-full border border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-200/80 dark:hover:bg-slate-800/80 transition-colors shadow-sm">
                                 <div className={`${div.iconColor.split(' ')[0]} shrink-0 opacity-80`}>{unit.icon}</div>
                                 <span className="font-bold text-slate-700 dark:text-slate-300 leading-tight">{unit.name}</span>
                              </div>
                           ))}
                        </div>
                     )}

                     <div className="pt-2 mt-auto">
                        {div.id === 'about' ? (
                           <span className={`px-4 py-1.5 sm:px-5 sm:py-2 text-[10px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1.5 transition-colors bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#0a0f1c]/50 dark:text-slate-300 dark:border-slate-600`}><Info className="w-3 h-3 sm:w-3.5 sm:h-3.5"/> حول النظام</span>
                        ) : div.link !== '#' ? ( 
                           <span className={`px-4 py-1.5 sm:px-5 sm:py-2 text-[10px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1.5 transition-colors bg-cyan-50 text-cyan-700 border-cyan-200 group-hover:bg-cyan-600 group-hover:text-white dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40 dark:group-hover:bg-cyan-500 dark:group-hover:text-white shadow-sm`}>{div.btnLabel || 'دخول'} <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5"/></span>
                        ) : ( 
                           <span className={`px-4 py-1.5 sm:px-5 sm:py-2 text-[10px] sm:text-xs font-bold rounded-full border flex items-center justify-center gap-1.5 transition-colors bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/80 dark:text-slate-500 dark:border-slate-700`}>قريباً <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5"/></span>
                        )}
                     </div>
                  </div>
                </>
             );

             const commonClasses = `group relative backdrop-blur-xl p-4 sm:p-6 rounded-[1.5rem] sm:rounded-3xl border shadow-lg transition-all duration-300 hover:-translate-y-2 overflow-hidden animate-in fade-in zoom-in-95 h-full flex flex-col items-center bg-white/80 border-slate-200 hover:border-cyan-300 hover:shadow-xl dark:bg-slate-800/60 dark:border-slate-600/60 dark:hover:border-slate-500 dark:hover:shadow-[0_15px_40px_rgba(6,182,212,0.25)]`;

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