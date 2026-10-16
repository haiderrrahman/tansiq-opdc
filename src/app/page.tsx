"use client";

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { 
  Truck, 
  Bus, 
  Map, 
  MapPin, 
  Droplets, 
  TrendingUp, 
  ShieldCheck, 
  Layers, 
  Cpu, 
  Target, 
  Info, 
  X, 
  LayoutDashboard, 
  ArrowLeft, 
  Lock, 
  UserCheck, 
  Sparkles, 
  Search, 
  FileSpreadsheet, 
  Droplet, 
  ClipboardCheck 
} from 'lucide-react';
import Link from 'next/link';
import { isExternalInquiryUser, getUserExternalEntity, getExternalUserCards, type ExternalPortalCard } from '@/lib/departments';

interface DivisionItem {
  id: string;
  name: string;
  subtitle?: string;
  badge?: string;
  count?: string;
  btnLabel?: string;
  icon: React.ReactNode;
  iconColor: string;
  iconBg: string;
  link: string;
  isModal?: boolean;
  show?: boolean;
}

// بطاقة اللوحة الرئيسية المحسنة والخفيفة مع تفادي إعادة التصيير غير الضرورية
const DashboardCard = React.memo(function DashboardCard({
  item,
  onOpenAbout,
}: {
  item: DivisionItem;
  onOpenAbout: () => void;
}) {
  const isAbout = item.id === 'about';
  const isAvailable = item.link !== '#';

  const cardInner = (
    <div className="flex flex-col justify-between h-full p-4 sm:p-5 w-full">
      {/* القسم العلوي: الأيقونة والعناوين */}
      <div className="flex flex-col items-center text-center w-full">
        {/* حاوية الأيقونة مع منع الانكماش */}
        <div
          className={`shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border flex items-center justify-center mb-3 shadow-sm transition-transform duration-200 group-hover:scale-105 ${item.iconColor} bg-slate-50 border-slate-100 dark:bg-slate-800/80 dark:border-slate-700/80`}
        >
          {item.icon}
        </div>

        {/* عنوان البطاقة: 18px للحاسوب، 16px للموبايل/التابلت، font-bold */}
        <h3 className="text-[16px] md:text-[18px] font-bold text-slate-800 dark:text-white leading-snug line-clamp-2">
          {item.name}
        </h3>

        {/* اسم المسؤول: بادج تعريفي هادئ 13px حاسوب، 12px موبايل، font-medium وغير تفاعلي لتمييزه عن زر الإجراء */}
        {item.subtitle && (
          <div className="mt-2 w-full flex justify-center">
            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800/90 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/60 text-[12px] md:text-[13px] font-medium max-w-full text-center select-none truncate">
              {item.subtitle}
            </span>
          </div>
        )}

        {/* بادج الإحصائيات أو التخصص: 13px للحاسوب، 12px للموبايل، font-medium */}
        {item.badge && (
          <div className="mt-1.5 w-full flex justify-center">
            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-[12px] md:text-[13px] font-medium">
              {item.badge}
            </span>
          </div>
        )}

        {/* النص الفرعي / الوصف: 13px للحاسوب، 12px للموبايل، font-normal بلون رمادي هادئ */}
        {item.count && (
          <p className="mt-2 text-[12px] md:text-[13px] font-normal text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {item.count}
          </p>
        )}
      </div>

      {/* القسم السفلي: زر الإجراء محاذى بدقة في أسفل البطاقة عبر mt-auto */}
      <div className="mt-auto pt-4 w-full flex justify-center">
        {isAbout ? (
          <span className="w-full sm:w-auto px-4 py-2 text-[13px] font-semibold rounded-xl border flex items-center justify-center gap-1.5 transition-colors duration-200 bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>حول النظام</span>
          </span>
        ) : isAvailable ? (
          <span className="w-full sm:w-auto px-4 py-2 text-[13px] font-semibold rounded-xl border flex items-center justify-center gap-1.5 transition-colors duration-200 bg-cyan-50 text-cyan-700 border-cyan-200 group-hover:bg-cyan-600 group-hover:text-white dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30 dark:group-hover:bg-cyan-500 dark:group-hover:text-white">
            <span>{item.btnLabel || 'دخول'}</span>
            <ArrowLeft className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-[-2px] transition-transform duration-200" />
          </span>
        ) : (
          <span className="w-full sm:w-auto px-4 py-2 text-[13px] font-semibold rounded-xl border flex items-center justify-center gap-1.5 transition-colors duration-200 bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/80 dark:text-slate-500 dark:border-slate-700">
            <span>قريباً</span>
            <Lock className="w-3.5 h-3.5 shrink-0" />
          </span>
        )}
      </div>
    </div>
  );

  const cardContainerClass =
    "group relative rounded-3xl border transition-transform duration-200 ease-out hover:-translate-y-1 overflow-hidden flex flex-col justify-between h-full min-h-[280px] sm:min-h-[300px] bg-white border-slate-200/90 shadow-sm hover:shadow-md hover:border-cyan-400/60 dark:bg-slate-900/90 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:shadow-[0_8px_25px_rgba(6,182,212,0.15)]";

  if (item.isModal) {
    return (
      <button
        onClick={onOpenAbout}
        className={`${cardContainerClass} text-right w-full cursor-pointer`}
      >
        {cardInner}
      </button>
    );
  }

  return (
    <Link
      href={item.link}
      prefetch={true}
      className={cardContainerClass}
    >
      {cardInner}
    </Link>
  );
});

export default function MainPortal() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const [showAbout, setShowAbout] = useState(false);

  const displayName = profile?.name || user?.displayName || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_name') : '') || '';
  const displayPhoto = profile?.photoURL || user?.photoURL || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_photo') : '') || '';

  useEffect(() => { 
    if (!loading && !user) {
      router.replace('/auth/login');
    }
  }, [user, profile, loading, router]);

  useEffect(() => {
    ['/departments/southern','/departments/central','/departments/middle-euphrates','/departments/western','/departments/fuel-reports','/departments/private-transport'].forEach((href) => {
      try { router.prefetch(href); } catch {}
    });
  }, [router]);

  const isAdmin = profile?.role === 'admin';
  const isTopDirectorOrAdmin = ['admin', 'department_manager', 'director'].includes(profile?.role);
  const perms = useMemo(() => profile?.permissions || {}, [profile?.permissions]);
  const userDept = profile?.department || '';

  const canAccessLogistics = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('اللوجستية') || perms['logistics_follow_up'] === 'view' || perms['logistics_follow_up'] === 'edit' || ['committees', 'generators', 'minister', 'deputy', 'archive', 'electronic_systems', 'correspondence'].some(k => perms[k] === 'view' || perms[k] === 'edit') || Object.keys(perms).some(k => k.startsWith('logistics_')),
    [isTopDirectorOrAdmin, userDept, perms]
  );

  const canAccessCentral = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('المركزية') || profile?.role === 'deputy_manager_2' || perms['central_follow_up'] === 'view' || perms['central_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('central_') || ['u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'].includes(k)),
    [isTopDirectorOrAdmin, userDept, profile?.role, perms]
  );

  const canAccessWestern = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('الغربية') || perms['western_follow_up'] === 'view' || perms['western_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('western_') || ['u_depots_west', 'u_tech_west'].includes(k)),
    [isTopDirectorOrAdmin, userDept, perms]
  );

  const canAccessSouthern = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('الجنوبية') || perms['southern_follow_up'] === 'view' || perms['southern_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('southern_') || ['u_depots_south', 'u_tech_south'].includes(k)),
    [isTopDirectorOrAdmin, userDept, perms]
  );

  const canAccessMiddle = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('الفرات') || profile?.role === 'deputy_manager_1' || perms['middle_euphrates_follow_up'] === 'view' || perms['middle_euphrates_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('middle_euphrates_') || ['u_depots_middle', 'u_tech_middle'].includes(k)),
    [isTopDirectorOrAdmin, userDept, profile?.role, perms]
  );
  
  const canAccessAdmin = useMemo(() => {
    const adminSpecificKeys = ['admin_and_it', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'admin_stationery', 'admin_archive'];
    const hasAdminPerm = Object.keys(perms).some(k => 
      (adminSpecificKeys.includes(k) || k.startsWith('fp_')) && (perms[k] === 'view' || perms[k] === 'edit')
    );
    return isTopDirectorOrAdmin || userDept.includes('الإدارة') || userDept.includes('الحاسبة') || hasAdminPerm;
  }, [isTopDirectorOrAdmin, userDept, perms]);

  const canAccessTankers = useMemo(() => 
    isTopDirectorOrAdmin || userDept === 'شعبة متابعة الحوضيات' || perms['tankers_follow_up'] === 'view' || perms['tankers_follow_up'] === 'edit' || Object.keys(perms).some(k => k.startsWith('tankers_') || k.startsWith('u_tankers_')),
    [isTopDirectorOrAdmin, userDept, perms]
  );

  const canAccessPrivateTrans = useMemo(() => 
    isTopDirectorOrAdmin || userDept === 'شعبة متابعة النقل الأهلي' || perms['private_transport'] === 'view' || perms['private_transport'] === 'edit' || Object.keys(perms).some(k => k.startsWith('private_transport_')),
    [isTopDirectorOrAdmin, userDept, perms]
  );

  const canAccessNational = useMemo(() => 
    isTopDirectorOrAdmin || perms['national_center_reports'] === 'view' || perms['national_center_reports'] === 'edit',
    [isTopDirectorOrAdmin, perms]
  );

  const canAccessDepartmentFollowup = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('مكتب مدير') || perms['department_followup'] === 'view' || perms['department_followup'] === 'edit' || canAccessNational || perms['manager_mail'] === 'view' || perms['manager_mail'] === 'edit' || perms['mail_tracking'] === 'view' || perms['mail_tracking'] === 'edit' || perms['evaluations'] === 'view' || perms['evaluations'] === 'edit' || perms['stationery'] === 'view' || perms['stationery'] === 'edit',
    [isTopDirectorOrAdmin, userDept, perms, canAccessNational]
  );

  const canAccessPerformance = useMemo(() => 
    isTopDirectorOrAdmin || userDept.includes('تقييم الأداء') || perms['performance_spss'] === 'view' || perms['performance_spss'] === 'edit' || Object.keys(perms).some(k => k.startsWith('performance_')),
    [isTopDirectorOrAdmin, userDept, perms]
  );

  const divisions: DivisionItem[] = useMemo(() => [
    { id: 'department-followup', name: 'مدير القسم', subtitle: 'السيد علي صباح حسن', badge: 'الإشراف المركزي', count: 'متابعة الأقسام والشعب', btnLabel: 'دخول لمدير القسم', icon: <LayoutDashboard className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/20', link: '/departments/department-followup', show: canAccessDepartmentFollowup },
    { id: 'admin', name: 'شعبة الإدارة والحاسبة', subtitle: 'مسؤول الشعبة: السيد منار يحيى كاظم', badge: 'الإدارة والتقنية', count: '4 وحدات تخصصية', btnLabel: 'دخول للشعبة', icon: <Cpu className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-slate-600 dark:text-slate-300', iconBg: 'bg-slate-500/20', link: '/departments/admin', show: canAccessAdmin },
    { id: 'logistics', name: 'شعبة المتابعة اللوجستية', subtitle: 'مسؤول الشعبة: السيد حيدر رحمن خليف', badge: 'المتابعة واللوجستيات', count: '7 أقسام عمل ومتابعة', btnLabel: 'دخول للشعبة', icon: <Layers className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-cyan-600 dark:text-cyan-400', iconBg: 'bg-cyan-500/20', link: '/departments/logistics', show: canAccessLogistics },
    { id: 'tankers', name: 'شعبة متابعة الحوضيات', subtitle: 'مسؤول الشعبة: السيد محمد أحمد كاظم', badge: 'أسطول النقل', count: 'متابعة حركة الحوضيات', btnLabel: 'دخول للشعبة', icon: <Truck className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-rose-600 dark:text-rose-400', iconBg: 'bg-rose-500/20', link: '/departments/tankers', show: canAccessTankers },
    { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', subtitle: 'مسؤول الشعبة: السيد محمد رضى فاضل', badge: 'وحدتان • 24 موقف رسمي', count: '4 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <MapPin className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/southern', show: canAccessSouthern },
    { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', subtitle: 'مسؤول الشعبة: السيد حازم عامر جعفر', badge: '5 وحدات • 24 موقف رسمي', count: 'مقر وهيأة بغداد (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Target className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-fuchsia-600 dark:text-fuchsia-400', iconBg: 'bg-fuchsia-500/20', link: '/departments/central', show: canAccessCentral },
    { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', subtitle: 'مسؤول الشعبة: السيد علي جبار سلمان', badge: 'وحدتان • 24 موقف رسمي', count: '5 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Map className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-orange-600 dark:text-orange-400', iconBg: 'bg-orange-500/20', link: '/departments/western', show: canAccessWestern },
    { id: 'middle-euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', subtitle: 'مسؤول الشعبة: السيد محمد محسن هاشم', badge: 'وحدتان • 24 موقف رسمي', count: '4 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Droplets className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-500/20', link: '/departments/middle-euphrates', show: canAccessMiddle },
    { id: 'private-transport', name: 'شعبة النقل الأهلي', subtitle: 'مسؤول الشعبة: السيد ياسر مهدي صادق', badge: 'النقل الخاص', count: 'الشركات والخطوط الأهلية', btnLabel: 'دخول للشعبة', icon: <Bus className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-yellow-600 dark:text-yellow-400', iconBg: 'bg-yellow-500/20', link: '/departments/private-transport', show: canAccessPrivateTrans },
    { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', subtitle: 'مسؤول الوحدة: السيد محمد خالد هلال', badge: 'الجودة والتقييم', count: 'المؤشرات والتقارير الإحصائية', btnLabel: 'دخول للوحدة', icon: <TrendingUp className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/performance', show: canAccessPerformance },
    { id: 'users', name: 'إدارة المستخدمين والصلاحيات', subtitle: 'إشراف إدارة النظام', badge: 'الأمان والتصنيف', count: 'المستخدمين وأذونات المواقف', btnLabel: 'دخول للإدارة', icon: <ShieldCheck className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-500/20', link: '/users', show: isAdmin },
    { id: 'about', name: 'عن النظام', btnLabel: '', icon: <Info className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-slate-600 dark:text-slate-400', iconBg: 'bg-slate-500/20', link: '#', isModal: true, show: true },
  ], [canAccessDepartmentFollowup, canAccessAdmin, canAccessLogistics, canAccessTankers, canAccessSouthern, canAccessCentral, canAccessWestern, canAccessMiddle, canAccessPrivateTrans, canAccessPerformance, isAdmin]);

  const visibleDivisions = useMemo(() => divisions.filter(d => d.show), [divisions]);

  const handleOpenAbout = useCallback(() => setShowAbout(true), []);
  const handleCloseAbout = useCallback(() => setShowAbout(false), []);

  const isExternal = isExternalInquiryUser(profile || user);
  const userEntity = getUserExternalEntity(profile || user);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  const renderExternalCardIcon = (type: ExternalPortalCard['iconType']) => {
    switch (type) {
      case 'search': return <Search className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'southern': return <FileSpreadsheet className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'middle': return <Droplets className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'western': return <Map className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'central': return <Target className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'transport': return <Bus className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'tankers': return <Truck className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'fuel': return <Droplet className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'committees': return <ClipboardCheck className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      default: return <Search className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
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
        <div className="min-h-full flex flex-col justify-start w-full relative z-10 pt-2 sm:pt-4 pb-8">
          <div className="text-center mb-6 sm:mb-8 space-y-2.5 relative z-10">
             <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
               وزارة النفط - شركة توزيع المنتجات النفطية
             </h2>
             <h3 className="text-base sm:text-xl md:text-2xl font-black text-indigo-700 dark:text-indigo-300">
               {portalSubtitle}
             </h3>
             <div className="inline-block mt-2 px-5 sm:px-7 py-1.5 sm:py-2 border rounded-full shadow-sm bg-indigo-50/90 border-indigo-200 dark:bg-indigo-950/50 dark:border-indigo-800">
                <p className="text-xs sm:text-sm font-extrabold text-indigo-800 dark:text-indigo-200">
                   {userEntity || 'الجهة الخارجية التابعة للشركة'}
                </p>
             </div>
          </div>

          {/* بطاقات الجهات الخارجية */}
          {isSingleCard ? (
            <div className="max-w-xl mx-auto px-4 w-full relative z-10">
               {externalCards.map(card => (
                 <Link 
                   key={card.id}
                   href={card.href} 
                   prefetch={true}
                   className={`group relative flex flex-col items-center text-center p-6 sm:p-8 rounded-3xl bg-gradient-to-br ${card.gradient} border ${card.borderGlow} transition-transform duration-200 ease-out hover:-translate-y-1 gap-5 overflow-hidden shadow-sm hover:shadow-md`}
                 >
                    <div className={`h-16 w-16 sm:h-20 sm:w-20 rounded-2xl ${card.iconBg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}>
                       {renderExternalCardIcon(card.iconType)}
                    </div>
                    
                    <div>
                       <span className={`text-[12px] font-medium px-3 py-0.5 rounded-full border ${card.badgeStyle}`}>
                          {card.category}
                       </span>
                       <h3 className="text-[16px] md:text-[18px] font-bold text-slate-900 dark:text-white mt-2.5">
                          {card.title}
                       </h3>
                       <p className="text-[12px] md:text-[13px] font-normal text-slate-600 dark:text-slate-300 mt-2 max-w-md mx-auto leading-relaxed">
                          {card.desc}
                       </p>
                    </div>

                    <div className={`w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-semibold text-[13px] flex items-center justify-center gap-2 shadow-md ${card.btnClass} mt-auto`}>
                       <span>{card.btnLabel}</span>
                       <ArrowLeft className="w-4 h-4 shrink-0 group-hover:translate-x-[-2px] transition-transform duration-200" />
                    </div>
                 </Link>
               ))}
            </div>
          ) : (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full relative z-10">
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                 {externalCards.map(card => (
                   <Link 
                     key={card.id}
                     href={card.href} 
                     prefetch={true}
                     className={`group relative flex flex-col items-center text-center p-5 sm:p-6 rounded-3xl bg-gradient-to-br ${card.gradient} border ${card.borderGlow} transition-transform duration-200 ease-out hover:-translate-y-1 justify-between gap-4 overflow-hidden shadow-sm hover:shadow-md min-h-[280px]`}
                   >
                      <div className="flex flex-col items-center gap-3 w-full">
                        <div className={`h-14 w-14 sm:h-16 sm:w-16 rounded-2xl ${card.iconBg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}>
                           {renderExternalCardIcon(card.iconType)}
                        </div>
                        
                        <div>
                           <span className={`text-[12px] font-medium px-2.5 py-0.5 rounded-full border ${card.badgeStyle}`}>
                              {card.category}
                           </span>
                           <h3 className="text-[16px] md:text-[18px] font-bold text-slate-900 dark:text-white mt-2">
                              {card.title}
                           </h3>
                           <p className="text-[12px] md:text-[13px] font-normal text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed line-clamp-3">
                              {card.desc}
                           </p>
                        </div>
                      </div>

                      <div className={`w-full px-4 py-2 rounded-xl text-white font-semibold text-[13px] flex items-center justify-center gap-2 shadow-md ${card.btnClass} mt-auto`}>
                         <span>{card.btnLabel}</span>
                         <ArrowLeft className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-[-2px] transition-transform duration-200" />
                      </div>
                   </Link>
                 ))}
               </div>
            </div>
          )}
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
       <div className="min-h-full flex flex-col justify-start w-full relative z-10 pt-2 sm:pt-4 pb-8">
         {/* العنوان الرئيسي للوحة المركزية */}
         <div className="text-center mb-6 sm:mb-8 space-y-2.5 relative z-10 px-4">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
               وزارة النفط - شركة توزيع المنتجات النفطية
            </h2>
            <h3 className="text-base sm:text-xl md:text-2xl font-black text-cyan-700 dark:text-cyan-300">
               قسم التنسيق والمتابعة المركزي
            </h3>
            <div className="inline-block mt-1 px-5 sm:px-7 py-1.5 sm:py-2 border rounded-full shadow-sm bg-white/90 border-cyan-300 dark:bg-slate-800/90 dark:border-cyan-500/30">
               <p className="text-xs sm:text-sm font-extrabold text-cyan-700 dark:text-cyan-400">
                  اللوحة المركزية لإدارة الشعب والوحدات
               </p>
            </div>
         </div>

         {/* بطاقة مميزة لملف الموظف الشخصي في الصفحة الرئيسية */}
         <div className="max-w-7xl mx-auto mb-6 sm:mb-8 px-4 sm:px-6 relative z-10 w-full">
            <Link 
              href="/employee-profile" 
              prefetch={true}
              className="group relative flex flex-col sm:flex-row items-center justify-between p-4 sm:p-5 md:p-6 rounded-3xl bg-white/95 dark:bg-slate-900/90 border border-cyan-500/30 hover:border-cyan-400 shadow-sm hover:shadow-md transition-transform duration-200 ease-out hover:-translate-y-0.5 gap-4 sm:gap-6 overflow-hidden"
            >
               <div className="flex items-center gap-3.5 sm:gap-5 z-10 w-full sm:w-auto">
                  <div className="relative shrink-0">
                     <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border-2 border-cyan-500/50 shadow-sm overflow-hidden flex items-center justify-center bg-slate-50 dark:bg-slate-800 transition-transform duration-200 group-hover:scale-105">
                        {displayPhoto ? (
                           <img src={displayPhoto} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                           <UserCheck className="w-7 h-7 sm:w-8 sm:h-8 text-cyan-600 dark:text-cyan-400" />
                        )}
                     </div>
                     <div className="absolute -bottom-1 -right-1 p-1 bg-emerald-500 rounded-lg text-white shadow-sm">
                        <Sparkles className="w-3 h-3" />
                     </div>
                  </div>
                  
                  <div className="text-right flex-1 min-w-0">
                     <div className="flex items-center gap-2">
                        <span className="text-[11px] sm:text-[12px] font-medium px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25">
                           الخدمات الشخصية للموظف
                        </span>
                        <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                     </div>
                     <h3 className="text-[16px] md:text-[18px] font-bold text-slate-900 dark:text-white mt-1 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors duration-200 truncate">
                        ملفي الشخصي {displayName ? `(${displayName})` : ''}
                     </h3>
                     <p className="text-[12px] md:text-[13px] font-normal text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        سجل الخدمات، الإجازات، الزمنيات، الحضور، الإيفادات، وتغيير كلمة المرور والصورة
                     </p>
                  </div>
               </div>

               <div className="z-10 shrink-0 w-full sm:w-auto">
                  <div className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold text-[13px] flex items-center justify-center gap-2 shadow-sm group-hover:from-cyan-500 group-hover:to-blue-500 transition-colors duration-200">
                     <span>دخول لملفي الشخصي</span>
                     <ArrowLeft className="w-4 h-4 shrink-0 group-hover:translate-x-[-2px] transition-transform duration-200" />
                  </div>
               </div>
            </Link>
         </div>

         {/* شبكة البطاقات المتجاوبة بدقة: 4 أعمدة للشاشات الكبيرة، 3 للابتوب/التابلت الأفقي، 2 للتابلت الرأسي، 1 للهاتف */}
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4 xl:gap-5 px-4 sm:px-6 max-w-7xl mx-auto w-full no-print">
            {visibleDivisions.map((item) => (
               <DashboardCard
                  key={`card-${item.id}`}
                  item={item}
                  onOpenAbout={handleOpenAbout}
               />
            ))}
         </div>

         {/* نافذة "عن النظام" الخفيفة وسريعة الاستجابة */}
         {showAbout && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60">
               <div className="w-full max-w-md overflow-hidden border relative p-6 sm:p-8 text-center flex flex-col items-center shadow-2xl rounded-3xl bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800">
                  <button 
                     onClick={handleCloseAbout} 
                     className="absolute top-4 left-4 p-2 rounded-xl transition-colors bg-slate-100 text-slate-500 hover:text-rose-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-slate-700"
                     title="إغلاق"
                  >
                     <X className="w-5 h-5 shrink-0" />
                  </button>
                  <img src="/logo.svg" alt="شعار وزارة النفط" className="w-20 h-20 mb-4 drop-shadow-md" />
                  <h3 className="text-[18px] font-bold mb-1 text-slate-800 dark:text-white">وزارة النفط</h3>
                  <h4 className="text-[16px] font-bold mb-2 text-cyan-600 dark:text-cyan-400">شركة توزيع المنتجات النفطية</h4>
                  <p className="text-[12px] font-medium mb-4 px-3.5 py-1 rounded-full inline-block text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-800">قسم التنسيق والمتابعة المركزي</p>
                  <div className="p-4 rounded-2xl border mb-5 w-full bg-slate-50 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700/60">
                     <p className="text-[13px] font-normal leading-relaxed text-slate-600 dark:text-slate-300">
                        نظام خاص بقسم التنسيق والشعب وكافة الأعمال والمواقف والمخاطبات التي يقوم بها القسم.
                     </p>
                  </div>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4 w-full">
                     <p className="text-[11px] font-normal text-slate-400 dark:text-slate-500">تصميم وتطوير</p>
                     <p className="text-[18px] font-black tracking-wide text-slate-800 dark:text-white mt-0.5">حيدر رحمن</p>
                     <p className="text-[11px] font-medium mt-2 text-slate-400 dark:text-slate-500">2026</p>
                  </div>
               </div>
            </div>
         )}
       </div>
    </DashboardLayout>
  );
}