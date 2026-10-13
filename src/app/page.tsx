"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { Monitor, Truck, FileSignature, Bus, Map, MapPin, Droplets, TrendingUp, ShieldCheck, Layers, Cpu, Target, Info, X, Globe, LayoutDashboard, ArrowLeft, Lock, Network, UserCheck, Sparkles, Search, FileSpreadsheet, Droplet, ClipboardCheck, Building } from 'lucide-react';
import Link from 'next/link';
import { isExternalInquiryUser, getUserExternalEntity, getExternalUserCards, type ExternalPortalCard } from '@/lib/departments';

export default function MainPortal() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const [showAbout, setShowAbout] = useState(false);
  const [theme, setTheme] = useState('dark');

  const displayName = profile?.name || user?.displayName || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_name') : '') || '';
  const displayPhoto = profile?.photoURL || user?.photoURL || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_photo') : '') || '';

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
  }, [user, profile, loading, router]);

  useEffect(() => {
    
    ['/departments/southern','/departments/central','/departments/middle-euphrates','/departments/western','/departments/fuel-reports','/departments/private-transport'].forEach((href) => {
      try { router.prefetch(href); } catch {}
    });
  }, [user, router]);
  const isAdmin = profile?.role === 'admin';
  const isTopDirectorOrAdmin = ['admin', 'department_manager', 'director'].includes(profile?.role);
  const perms = profile?.permissions || {};
  const userDept = profile?.department || '';

  const canAccessLogistics = isTopDirectorOrAdmin || userDept.includes('اللوجستية') || perms['logistics_follow_up'] === 'view' || perms['logistics_follow_up'] === 'edit' || ['committees', 'generators', 'minister', 'deputy', 'archive', 'electronic_systems', 'correspondence'].some(k => perms[k] === 'view' || perms[k] === 'edit') || Object.keys(perms).some(k => k.startsWith('logistics_'));
  const canAccessCentral = isTopDirectorOrAdmin || userDept.includes('المركزية') || profile?.role === 'deputy_manager_2' || perms['central_follow_up'] === 'view' || perms['central_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('central_') || ['u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'].includes(k));
  const canAccessWestern = isTopDirectorOrAdmin || userDept.includes('الغربية') || perms['western_follow_up'] === 'view' || perms['western_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('western_') || ['u_depots_west', 'u_tech_west'].includes(k));
  const canAccessSouthern = isTopDirectorOrAdmin || userDept.includes('الجنوبية') || perms['southern_follow_up'] === 'view' || perms['southern_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('southern_') || ['u_depots_south', 'u_tech_south'].includes(k));
  const canAccessMiddle = isTopDirectorOrAdmin || userDept.includes('الفرات') || profile?.role === 'deputy_manager_1' || perms['middle_euphrates_follow_up'] === 'view' || perms['middle_euphrates_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('middle_euphrates_') || ['u_depots_middle', 'u_tech_middle'].includes(k));
  
  // شعبة الإدارة والحاسبة: لا تظهر إلا للمنتسبين إليها أو من لديه صلاحية خاصة بها، أو إدارة النظام العليا
  const adminSpecificKeys = ['admin_and_it', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'admin_stationery', 'admin_archive'];
  const hasAdminPerm = Object.keys(perms).some(k => 
    (adminSpecificKeys.includes(k) || k.startsWith('fp_')) && (perms[k] === 'view' || perms[k] === 'edit')
  );
  const canAccessAdmin = isTopDirectorOrAdmin || userDept.includes('الإدارة') || userDept.includes('الحاسبة') || hasAdminPerm;
  const canAccessTankers = isTopDirectorOrAdmin || userDept === 'شعبة متابعة الحوضيات' || perms['tankers_follow_up'] === 'view' || perms['tankers_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('tankers_') || k.startsWith('u_tankers_'));
  const canAccessPrivateTrans = isTopDirectorOrAdmin || userDept === 'شعبة متابعة النقل الأهلي' || perms['private_transport'] === 'view' || perms['private_transport'] === 'edit' || Object.keys(perms).some(k => k.startsWith('private_transport_'));
  const canAccessNational = isTopDirectorOrAdmin || perms['national_center_reports'] === 'view' || perms['national_center_reports'] === 'edit';
  const canAccessDepartmentFollowup = isTopDirectorOrAdmin || userDept.includes('مكتب مدير') || perms['department_followup'] === 'view' || perms['department_followup'] === 'edit' || canAccessNational || perms['manager_mail'] === 'view' || perms['manager_mail'] === 'edit' || perms['mail_tracking'] === 'view' || perms['mail_tracking'] === 'edit' || perms['evaluations'] === 'view' || perms['evaluations'] === 'edit' || perms['stationery'] === 'view' || perms['stationery'] === 'edit';
  const canAccessPerformance = isTopDirectorOrAdmin || userDept.includes('تقييم الأداء') || perms['performance_spss'] === 'view' || perms['performance_spss'] === 'edit' || Object.keys(perms).some(k => k.startsWith('performance_'));

  const divisions = [
    { id: 'department-followup', name: 'مدير القسم', subtitle: 'السيد علي صباح حسن', badge: 'الإشراف المركزي', count: 'متابعة الأقسام والشعب', btnLabel: 'دخول لمدير القسم', icon: <LayoutDashboard className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/20', link: '/departments/department-followup', show: canAccessDepartmentFollowup },
    { id: 'admin', name: 'شعبة الإدارة والحاسبة', subtitle: 'مسؤول الشعبة: السيد منار يحيى كاظم', badge: 'الإدارة والتقنية', count: '4 وحدات تخصصية', btnLabel: 'دخول للشعبة', icon: <Cpu className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-slate-600 dark:text-slate-300', iconBg: 'bg-slate-500/20', link: '/departments/admin', show: canAccessAdmin },
    { id: 'logistics', name: 'شعبة المتابعة اللوجستية', subtitle: 'مسؤول الشعبة: السيد حيدر رحمن خليف', badge: 'المتابعة واللوجستيات', count: '7 أقسام عمل ومتابعة', btnLabel: 'دخول للشعبة', icon: <Layers className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-cyan-600 dark:text-cyan-400', iconBg: 'bg-cyan-500/20', link: '/departments/logistics', show: canAccessLogistics },
    { id: 'tankers', name: 'شعبة متابعة الحوضيات', subtitle: 'مسؤول الشعبة: السيد محمد أحمد كاظم', badge: 'أسطول النقل', count: 'متابعة حركة الحوضيات', btnLabel: 'دخول للشعبة', icon: <Truck className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-rose-600 dark:text-rose-400', iconBg: 'bg-rose-500/20', link: '/departments/tankers', show: canAccessTankers },
    { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', subtitle: 'مسؤول الشعبة: السيد محمد رضى فاضل', badge: 'وحدتان • 24 موقف رسمي', count: '4 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <MapPin className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/southern', show: canAccessSouthern },
    { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', subtitle: 'مسؤول الشعبة: السيد حازم عامر جعفر', badge: '5 وحدات • 24 موقف رسمي', count: 'مقر وهيأة بغداد (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Target className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-fuchsia-600 dark:text-fuchsia-400', iconBg: 'bg-fuchsia-500/20', link: '/departments/central', show: canAccessCentral },
    { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', subtitle: 'مسؤول الشعبة: السيد علي جبار سلمان', badge: 'وحدتان • 24 موقف رسمي', count: '5 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Map className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-orange-600 dark:text-orange-400', iconBg: 'bg-orange-500/20', link: '/departments/western', show: canAccessWestern },
    { id: 'middle-euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', subtitle: 'مسؤول الشعبة: السيد محمد محسن هاشم', badge: 'وحدتان • 24 موقف رسمي', count: '4 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Droplets className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-500/20', link: '/departments/middle-euphrates', show: canAccessMiddle },
    { id: 'private-transport', name: 'شعبة النقل الأهلي', subtitle: 'مسؤول الشعبة: السيد ياسر مهدي صادق', badge: 'النقل الخاص', count: 'الشركات والخطوط الأهلية', btnLabel: 'دخول للشعبة', icon: <Bus className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-yellow-600 dark:text-yellow-400', iconBg: 'bg-yellow-500/20', link: '/departments/private-transport', show: canAccessPrivateTrans },
    { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', subtitle: 'مسؤول الوحدة: السيد محمد خالد هلال', badge: 'الجودة والتقييم', count: 'المؤشرات والتقارير الإحصائية', btnLabel: 'دخول للوحدة', icon: <TrendingUp className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/performance', show: canAccessPerformance },
    { id: 'users', name: 'إدارة المستخدمين والصلاحيات', subtitle: 'إشراف إدارة النظام', badge: 'الأمان والتصنيف', count: 'المستخدمين وأذونات المواقف', btnLabel: 'دخول للإدارة', icon: <ShieldCheck className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-500/20', link: '/users', show: isAdmin },

    { id: 'about', name: 'عن النظام', btnLabel: '', icon: <Info className="w-10 h-10 sm:w-16 sm:h-16" />, iconColor: 'text-slate-600 dark:text-slate-400', iconBg: 'bg-slate-500/20', link: '#', isModal: true, show: true },
  ];

  const visibleDivisions = divisions.filter(d => d.show);

  const isExternal = isExternalInquiryUser(profile || user);
  const userEntity = getUserExternalEntity(profile || user);

  if (loading || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  const renderExternalCardIcon = (type: ExternalPortalCard['iconType']) => {
    switch (type) {
      case 'search': return <Search className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'southern': return <FileSpreadsheet className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'middle': return <Droplets className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'western': return <Map className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'central': return <Target className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'transport': return <Bus className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'tankers': return <Truck className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'fuel': return <Droplet className="w-10 h-10 sm:w-12 sm:h-12" />;
      case 'committees': return <ClipboardCheck className="w-10 h-10 sm:w-12 sm:h-12" />;
      default: return <Search className="w-10 h-10 sm:w-12 sm:h-12" />;
    }
  };

  if (isExternal) {
    const externalCards = getExternalUserCards(profile || user);
    const isSingleCard = externalCards.length === 1;

    let portalSubtitle = 'بوابة المواقف والمتابعة المخصصة';
    if (isSingleCard && externalCards[0].id === 'inquiries') {
      portalSubtitle = 'مكتب الاستعلامات والمتابعة';
    } else if (externalCards.every(c => c.id.includes('position'))) {
      portalSubtitle = 'بوابة المواقف والمتابعة الميدانية';
    }

    return (
      <DashboardLayout>
        <div className="text-center mb-8 space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500 mt-4 relative z-10">
           <h2 className="text-2xl sm:text-4xl font-black tracking-tight drop-shadow-lg text-slate-900 dark:text-white">
             وزارة النفط - شركة توزيع المنتجات النفطية
           </h2>
           <h3 className="text-lg sm:text-2xl font-black drop-shadow-md text-indigo-700 dark:text-indigo-300">
             {portalSubtitle}
           </h3>
           <div className="inline-block mt-2 px-6 sm:px-8 py-2 sm:py-2.5 backdrop-blur-xl border rounded-full shadow-lg bg-indigo-50/80 border-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-800">
              <p className="text-xs sm:text-base font-extrabold text-indigo-800 dark:text-indigo-200">
                 {userEntity || 'الجهة الخارجية التابعة للشركة'}
              </p>
           </div>
        </div>

        {/* عرض بطاقات الواجهات المخصصة للجهة الخارجية */}
        {isSingleCard ? (
          <div className="max-w-xl mx-auto px-4 relative z-10 animate-in fade-in zoom-in-95 duration-500">
             {externalCards.map(card => (
               <Link 
                 key={card.id}
                 href={card.href} 
                 prefetch={true}
                 className={`group relative flex flex-col items-center text-center p-8 sm:p-10 rounded-3xl bg-gradient-to-br ${card.gradient} border-2 ${card.borderGlow} transition-all duration-300 backdrop-blur-xl gap-5 overflow-hidden hover:scale-[1.02]`}
               >
                  <div className={`h-20 w-20 sm:h-24 sm:w-24 rounded-3xl ${card.iconBg} flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                     {renderExternalCardIcon(card.iconType)}
                  </div>
                  
                  <div>
                     <span className={`text-[11px] font-black px-3 py-1 rounded-full border ${card.badgeStyle}`}>
                        {card.category}
                     </span>
                     <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-3 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {card.title}
                     </h3>
                     <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 mt-2 max-w-md mx-auto leading-relaxed">
                        {card.desc}
                     </p>
                  </div>

                  <div className={`w-full sm:w-auto px-8 py-3.5 rounded-2xl text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg ${card.btnClass} group-hover:translate-x-[-4px] transition-all`}>
                     <span>{card.btnLabel}</span>
                     <ArrowLeft className="w-5 h-5 group-hover:translate-x-[-3px] transition-transform" />
                  </div>
               </Link>
             ))}
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 relative z-10 animate-in fade-in zoom-in-95 duration-500">
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
               {externalCards.map(card => (
                 <Link 
                   key={card.id}
                   href={card.href} 
                   prefetch={true}
                   className={`group relative flex flex-col items-center text-center p-6 sm:p-8 rounded-3xl bg-gradient-to-br ${card.gradient} border-2 ${card.borderGlow} transition-all duration-300 backdrop-blur-xl justify-between gap-5 overflow-hidden hover:scale-[1.02]`}
                 >
                    <div className="flex flex-col items-center gap-4 w-full">
                      <div className={`h-16 w-16 sm:h-20 sm:w-20 rounded-2xl ${card.iconBg} flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                         {renderExternalCardIcon(card.iconType)}
                      </div>
                      
                      <div>
                         <span className={`text-[10px] sm:text-[11px] font-black px-3 py-0.5 rounded-full border ${card.badgeStyle}`}>
                            {card.category}
                         </span>
                         <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {card.title}
                         </h3>
                         <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed line-clamp-3">
                            {card.desc}
                         </p>
                      </div>
                    </div>

                    <div className={`w-full px-5 py-2.5 rounded-xl text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg ${card.btnClass} group-hover:translate-x-[-3px] transition-all mt-2`}>
                       <span>{card.btnLabel}</span>
                       <ArrowLeft className="w-4 h-4 group-hover:translate-x-[-2px] transition-transform" />
                    </div>
                 </Link>
               ))}
             </div>
          </div>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
       {/* تم نقل المؤثرات إلى DashboardLayout لتظهر بكل النظام */}

       <div className="text-center mb-8 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500 mt-4 relative z-10">
          <h2 className={`text-2xl sm:text-4xl font-black tracking-tight drop-shadow-lg transition-colors text-slate-900 dark:text-white`}>وزارة النفط - شركة توزيع المنتجات النفطية</h2>
          <h3 className={`text-lg sm:text-2xl font-black drop-shadow-md transition-colors text-cyan-700 dark:text-cyan-300`}>قسم التنسيق والمتابعة المركزي</h3>
          <div className={`inline-block mt-2 px-6 sm:px-8 py-2 sm:py-2.5 backdrop-blur-xl border rounded-full shadow-lg transition-colors bg-white/80 border-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)] dark:bg-slate-800/80 dark:border-cyan-500/30 dark:shadow-[0_0_20px_rgba(6,182,212,0.3)]`}>
             <p className={`text-xs sm:text-base font-extrabold transition-colors text-cyan-700 dark:text-cyan-400`}>اللوحة المركزية لإدارة الشعب والوحدات</p>
          </div>
       </div>

       {/* بطاقة مميزة لملف الموظف الشخصي في الصفحة الرئيسية لسهولة الوصول في الموبايل والحاسوب */}
       <div className="max-w-5xl mx-auto mb-8 px-2 relative z-10 animate-in fade-in slide-in-from-top-4 duration-500">
          <Link 
            href="/employee-profile" 
            prefetch={true}
            className="group relative flex flex-col sm:flex-row items-center justify-between p-4 sm:p-6 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-blue-500/10 hover:from-emerald-500/20 hover:via-cyan-500/20 hover:to-blue-500/20 border-2 border-cyan-500/40 hover:border-cyan-400 shadow-xl hover:shadow-cyan-500/20 transition-all duration-300 backdrop-blur-xl gap-4 sm:gap-6 overflow-hidden"
          >
             <div className="absolute top-0 right-0 -mr-10 -mt-10 w-36 h-36 bg-cyan-500/15 rounded-full blur-2xl group-hover:scale-150 transition-transform"></div>
             
             <div className="flex items-center gap-4 sm:gap-5 z-10 w-full sm:w-auto">
                <div className="relative flex-shrink-0">
                   <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-2 border-cyan-500/50 shadow-lg overflow-hidden flex items-center justify-center bg-white dark:bg-slate-900 group-hover:scale-105 transition-transform">
                      {displayPhoto ? (
                         <img src={displayPhoto} alt="Profile" className="w-full h-full object-cover" />
                      ) : (
                         <UserCheck className="w-8 h-8 sm:w-10 sm:h-10 text-cyan-600 dark:text-cyan-400" />
                      )}
                   </div>
                   <div className="absolute -bottom-1 -right-1 p-1 bg-emerald-500 rounded-lg text-white shadow-md">
                      <Sparkles className="w-3.5 h-3.5" />
                   </div>
                </div>
                
                <div className="text-right flex-1">
                   <div className="flex items-center gap-2">
                      <span className="text-[10px] sm:text-xs font-black px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                         الخدمات الشخصية للموظف
                      </span>
                      <span className="animate-pulse flex h-2 w-2 rounded-full bg-emerald-400"></span>
                   </div>
                   <h3 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white mt-1 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                      ملفي الشخصي {displayName ? `(${displayName})` : ''}
                   </h3>
                   <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                      سجل الخدمات، الإجازات، الزمنيات، الحضور، الإيفادات، وتغيير كلمة المرور والصورة
                   </p>
                </div>
             </div>

             <div className="z-10 flex-shrink-0 w-full sm:w-auto">
                <div className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-cyan-600/30 group-hover:from-cyan-500 group-hover:to-blue-500 group-hover:shadow-cyan-500/40 group-hover:translate-x-[-4px] transition-all">
                   <span>دخول لملفي الشخصي</span>
                   <ArrowLeft className="w-5 h-5 group-hover:translate-x-[-3px] transition-transform" />
                </div>
             </div>
          </Link>
       </div>

       <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center max-w-6xl mx-auto relative z-10 w-full no-print">
          {visibleDivisions.map((div, i) => {
             const cardContent = (
                <>
                  <div className={`absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 ${div.iconBg.replace('/20', '')}`}></div>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center space-y-2 sm:space-y-4 h-full">
                     <div className={`p-3 sm:p-4 rounded-2xl border shadow-xl group-hover:scale-110 transition-transform duration-300 ${div.iconColor} bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>{div.icon}</div>
                     <h3 className={`text-[11px] sm:text-base font-black leading-snug drop-shadow-md transition-colors text-slate-800 dark:text-white`}>{div.name}</h3>
                     {(div as any).subtitle && (
                       <span className="inline-flex items-center justify-center px-2 sm:px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-700 dark:text-blue-300 text-[9px] sm:text-xs font-black mt-1 shadow-sm max-w-full">
                         {(div as any).subtitle}
                       </span>
                     )}
                     {(div as any).badge && (
                       <span className="inline-flex items-center justify-center px-2 sm:px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-[9px] sm:text-xs font-black shadow-sm">
                         {(div as any).badge}
                       </span>
                     )}
                     {(div as any).count && (
                       <span className="text-[9px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400">
                         {(div as any).count}
                       </span>
                     )}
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