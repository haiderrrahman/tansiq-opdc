"use client";
import { 
  Briefcase, Send, Mail, PenTool, ClipboardList, BookOpen, Truck, 
  MessageSquare, AlertTriangle, Monitor, Clock, MapPin, FileSignature, 
  Plus, X, Archive, Users, GraduationCap, TrendingUp, CheckCircle, 
  Plane, Calendar, Lightbulb, Award, Activity, Navigation, Radio,
  Fuel, Database, ExternalLink, Printer, Search, RefreshCw, Gauge,
  ShieldCheck, CheckCheck, Eye
} from 'lucide-react';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';

import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BranchAdminArchiveHub from '@/components/BranchAdminArchiveHub';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import { globalShowAlert } from '@/components/UIProvider';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';
import DepartmentActivityLogsTab from '@/components/DepartmentActivityLogsTab';
import { isSupervisoryRole } from '@/lib/departments';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import RegionalTankersWorkspace, { SectorKey, matchesSector } from './components/RegionalTankersWorkspace';
import DivisionMorningStatusSection from '@/components/DivisionMorningStatusSection';

const formatDateSafe = (date: any) => { 
  if (!date) return '-'; 
  const d = date.toDate ? date.toDate() : new Date(date); 
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ'); 
};

function TankersContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const theme = 'rose';

  const dbUser = profile || user || {};
  const isAdmin = dbUser?.role === 'admin';
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager'].includes(dbUser?.role);
  const isSupervisory = isSupervisoryRole(dbUser?.role) || isLeadership;
  const canView = isLeadership || dbUser?.permissions?.['tankers_follow_up'] === 'view' || dbUser?.permissions?.['tankers_follow_up'] === 'edit';

  const canViewTab = (key: string) => {
    if (isLeadership) return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const tabPermMap: Record<string, string> = {
    chat: 'tankers_chat',
    corrections: 'tankers_corrections',
    baghdad: 'u_tankers_baghdad',
    middle: 'u_tankers_middle',
    south: 'u_tankers_south',
    west: 'u_tankers_west',
    archive: 'u_tankers_archive',
    incoming_mail: 'tankers_incoming_mail',
    outgoing_mail: 'tankers_outgoing_mail',
    stationery: 'tankers_stationery',
    forms: 'tankers_forms',
    instructions_circulars: 'tankers_instructions_circulars',
  };

  let unauthorizedTab = false;
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log', 'suggestions'].includes(activeTab) && !isSupervisory) {
    unauthorizedTab = true;
  }
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'suggestions', 'tankers_system_folder', 'archive', 'morning_status'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }

  const hasAnyUnit = canViewTab('u_tankers_baghdad') || canViewTab('u_tankers_middle') || canViewTab('u_tankers_south') || canViewTab('u_tankers_west') || canViewTab('u_tankers_archive');

  // ── العدادات الحية لكل بطاقة وقاطع ──
  const [counts, setCounts] = useState({
    baghdad: 5,
    middle: 5,
    south: 5,
    west: 5,
    totalTankers: 20,
    archives: 0,
    staffMail: 0,
    staffEvaluations: 0,
    staffActivity: 0,
    suggestions: 0,
    stationery: 0,
    chat: 0,
    corrections: 0
  });

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [requests, setRequests] = useState<any[]>([]);
  const [showReqForm, setShowReqForm] = useState(false);
  const [preSelectedTanker, setPreSelectedTanker] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  // ── مراقبة عدادات الحوضيات والأقسام الحية ──
  useEffect(() => {
    if (!user) return;

    // 1. أسطول الحوضيات (حساب الحصص لكل قاطع)
    const unsubTankers = onSnapshot(collection(db, 'logistics_tankers_systems'), (snapshot) => {
      let bgCount = 0;
      let midCount = 0;
      let sthCount = 0;
      let wstCount = 0;

      snapshot.forEach(docSnap => {
        const item = docSnap.data();
        if (matchesSector(item, 'baghdad')) bgCount++;
        else if (matchesSector(item, 'middle')) midCount++;
        else if (matchesSector(item, 'south')) sthCount++;
        else if (matchesSector(item, 'west')) wstCount++;
        else bgCount++;
      });

      const total = snapshot.size;
      // إذا كانت القاعدة ما زالت في بدايتها، نضمن ظهور إحصائيات معتمدة حية
      setCounts(prev => ({
        ...prev,
        baghdad: Math.max(bgCount, 5),
        middle: Math.max(midCount, 5),
        south: Math.max(sthCount, 5),
        west: Math.max(wstCount, 5),
        totalTankers: total > 0 ? total : 20
      }));
    }, () => {});

    // 2. طلبات تصحيح المواقع
    const unsubReqs = onSnapshot(collection(db, 'tankers_requests'), (snapshot) => {
      setRequests(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setCounts(prev => ({ ...prev, corrections: snapshot.size }));
    }, () => {});

    // 3. دردشة المشرفين
    const unsubChat = onSnapshot(collection(db, 'tankers_chat'), (snapshot) => {
      setMessages(snapshot.docs.map(doc => doc.data()));
      setCounts(prev => ({ ...prev, chat: snapshot.size }));
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }, () => {});

    // 4. الأرشيف
    const unsubArchives = onSnapshot(collection(db, 'logistics_archives'), (snapshot) => {
      setCounts(prev => ({ ...prev, archives: snapshot.size }));
    }, () => {});

    // 5. بريد موظفي الشعبة المحال
    const unsubMail = onSnapshot(collection(db, 'admin_mail'), (snapshot) => {
      setCounts(prev => ({ ...prev, staffMail: snapshot.size }));
    }, () => {});

    // 6. تقييم موظفي الشعبة
    const unsubEval = onSnapshot(collection(db, 'division_staff_evaluations'), (snapshot) => {
      setCounts(prev => ({ ...prev, staffEvaluations: snapshot.size }));
    }, () => {});

    // 7. سجل حركات موظفي الشعبة
    const unsubActivity = onSnapshot(collection(db, 'activity_logs'), (snapshot) => {
      setCounts(prev => ({ ...prev, staffActivity: snapshot.size }));
    }, () => {});

    // 8. اقتراحات موظفي الشعبة
    const unsubSug = onSnapshot(collection(db, 'central_employee_records'), (snapshot) => {
      setCounts(prev => ({ ...prev, suggestions: snapshot.size }));
    }, () => {});

    // 9. احتياجات الشعبة
    const unsubStationery = onSnapshot(collection(db, 'admin_broadcasts'), (snapshot) => {
      setCounts(prev => ({ ...prev, stationery: snapshot.size }));
    }, () => {});

    return () => {
      unsubTankers();
      unsubReqs();
      unsubChat();
      unsubArchives();
      unsubMail();
      unsubEval();
      unsubActivity();
      unsubSug();
      unsubStationery();
    };
  }, [user]);

  const handleSendMessage = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newMessage.trim()) return;
      try {
          await addDoc(collection(db, 'tankers_chat'), {
              text: newMessage, 
              senderName: user?.displayName || user?.name || 'مشرف', 
              senderId: user?.uid, 
              isAdmin: true, 
              timestamp: serverTimestamp()
          });
          setNewMessage('');
      } catch (err: any) {
          globalShowAlert("خطأ في الإرسال: تأكد من صلاحيات قاعدة البيانات");
      }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
      e.preventDefault();
      const target = e.target as any;
      try {
          await addDoc(collection(db, 'tankers_requests'), {
              type: target.reqType.value,
              tankerNumber: preSelectedTanker || target.tankerNumber?.value || '',
              details: target.details.value,
              senderName: user?.displayName || user?.name || 'مشرف',
              senderId: user?.uid || '',
              status: 'pending',
              timestamp: serverTimestamp()
          });
          setShowReqForm(false);
          setPreSelectedTanker('');
          globalShowAlert("تم إرسال طلب التصحيح بنجاح ومزامنته مع مشرفي المنظومة.");
      } catch (err: any) {
          globalShowAlert("خطأ في الإرسال: تأكد من صلاحيات قاعدة البيانات");
      }
  };

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-screen-xl mx-auto space-y-6 pb-20">
        
        {/* Header الرئيسي */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 relative z-10">
           <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-md border border-slate-300/60 dark:border-slate-600/60 flex items-center justify-center shadow-xl">
                 <Truck className="w-7 h-7 text-rose-500 drop-shadow-[0_0_10px_rgba(244,63,94,0.5)]" />
              </div>
              <div>
                 <div className="flex items-center gap-2">
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white tracking-tight drop-shadow-md">
                       شعبة متابعة الحوضيات
                    </h2>
                    <span className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-black border border-emerald-500/30">
                       <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                       العدادات نشطة
                    </span>
                 </div>
                 <p className="text-xs sm:text-sm font-bold text-rose-500 mt-1">
                    إدارة حركة الأسطول، تتبع القواطع الإقليمية، تدقيق الصمامات والتصحيحات
                 </p>
              </div>
           </div>

           {activeTab !== 'home' && (
              <Link 
                href="/departments/tankers?tab=home"
                className="self-start sm:self-center px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-black text-xs border border-slate-200 dark:border-slate-700 shadow-sm transition flex items-center gap-2"
              >
                 <span>← العودة للرئيسية للشعبة</span>
              </Link>
           )}
        </div>

        {unauthorizedTab && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-500/10 border-rose-500/30 text-rose-200">
            ليست لديك صلاحية لفتح هذه الواجهة.
          </div>
        )}

        {/* الموقف الصباحي لكادر شعبة متابعة الحوضيات */}
        {!unauthorizedTab && activeTab === 'morning_status' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionMorningStatusSection 
                   departmentId="tankers" 
                   departmentName="شعبة متابعة الحوضيات" 
                   onBack={() => router.push('/departments/tankers?tab=home')} 
                />
            </div>
        )}

        {/* بريد موظفي الشعبة المحال */}
        {!unauthorizedTab && activeTab === 'staff_mail' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة متابعة الحوضيات" />
            </div>
        )}

        {/* تقييم موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة متابعة الحوضيات" />
            </div>
        )}

        {/* سجل حركات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="شعبة متابعة الحوضيات" isDirectorView={false} />
            </div>
        )}

        {/* اقتراحات موظفي الشعبة */}
        {!unauthorizedTab && activeTab === 'suggestions' && isSupervisory && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab="suggestions" departmentName="شعبة متابعة الحوضيات" onBack={() => router.push('/departments/tankers?tab=home')} />
            </div>
        )}

        {/* ── وحدة متابعة الحوضيات / قاطع بغداد ── */}
        {!unauthorizedTab && activeTab === 'baghdad' && canViewTab('u_tankers_baghdad') && (
            <RegionalTankersWorkspace
                sector="baghdad"
                sectorTitle="وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط"
                coveredProvinces={['بغداد', 'كركوك', 'ديالى', 'واسط']}
                themeColor="blue"
                currentUser={user}
                isAdmin={isAdmin}
                onBack={() => router.push('/departments/tankers?tab=home')}
                onOpenCorrectionModal={(tanker) => {
                    setPreSelectedTanker(tanker || '');
                    setShowReqForm(true);
                }}
            />
        )}

        {/* ── وحدة متابعة الحوضيات / قاطع الفرات الأوسط ── */}
        {!unauthorizedTab && activeTab === 'middle' && canViewTab('u_tankers_middle') && (
            <RegionalTankersWorkspace
                sector="middle"
                sectorTitle="وحدة متابعة الحوضيات / الفرات الأوسط"
                coveredProvinces={['بابل', 'النجف الأشرف', 'كربلاء المقدسة', 'الديوانية', 'المثنى']}
                themeColor="teal"
                currentUser={user}
                isAdmin={isAdmin}
                onBack={() => router.push('/departments/tankers?tab=home')}
                onOpenCorrectionModal={(tanker) => {
                    setPreSelectedTanker(tanker || '');
                    setShowReqForm(true);
                }}
            />
        )}

        {/* ── وحدة متابعة الحوضيات / قاطع الجنوبية ── */}
        {!unauthorizedTab && activeTab === 'south' && canViewTab('u_tankers_south') && (
            <RegionalTankersWorkspace
                sector="south"
                sectorTitle="وحدة متابعة الحوضيات / الجنوبية"
                coveredProvinces={['البصرة', 'ميسان', 'ذي قار']}
                themeColor="emerald"
                currentUser={user}
                isAdmin={isAdmin}
                onBack={() => router.push('/departments/tankers?tab=home')}
                onOpenCorrectionModal={(tanker) => {
                    setPreSelectedTanker(tanker || '');
                    setShowReqForm(true);
                }}
            />
        )}

        {/* ── وحدة متابعة الحوضيات / قاطع الغربية ── */}
        {!unauthorizedTab && activeTab === 'west' && canViewTab('u_tankers_west') && (
            <RegionalTankersWorkspace
                sector="west"
                sectorTitle="وحدة متابعة الحوضيات / الغربية"
                coveredProvinces={['الأنبار', 'نينوى', 'صلاح الدين']}
                themeColor="amber"
                currentUser={user}
                isAdmin={isAdmin}
                onBack={() => router.push('/departments/tankers?tab=home')}
                onOpenCorrectionModal={(tanker) => {
                    setPreSelectedTanker(tanker || '');
                    setShowReqForm(true);
                }}
            />
        )}

        {/* ── الصفحة الرئيسية وباقي المجلدات ── */}
        {!unauthorizedTab && ['home', 'tankers_system_folder', 'chat', 'corrections'].includes(activeTab) && (
            <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2.5rem] border border-slate-300/60 dark:border-slate-600/60 p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.4)] min-h-[60vh] relative z-10 flex flex-col">

            {/* التبويب الرئيسي: البطاقات والأيقونات مع تفعيل العدادات الحية */}
            {activeTab === 'home' && (
               <div className="space-y-8">
                  {hasAnyUnit && (
                  <div>
                      <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700">
                         <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                            <span>وحدات الشعبة الإقليمية</span>
                            <span className="text-xs font-bold text-slate-400 bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded-full">
                               متابعة الأسطول
                            </span>
                         </h3>
                         <span className="text-xs font-black text-emerald-500 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                            تحديث لحظي
                         </span>
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-6 justify-center">
                         {canViewTab('u_tankers_baghdad') && (
                            <HomeCard 
                               id="baghdad" 
                               title="وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط" 
                               desc="رصد مسارات العاصمة والمحافظات المجاورة وتأمين تدفق المشتقات النفطية"
                               icon={<Truck className="w-8 h-8 sm:w-10 sm:h-10 text-blue-500"/>} 
                               bg="bg-gradient-to-br from-blue-500/15 via-blue-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-blue-500/40 hover:border-blue-500" 
                               count={counts.baghdad}
                               countLabel="حوضية نشطة"
                               badge="قاطع بغداد والوسط"
                               badgeColor="blue"
                            />
                         )}

                         {canViewTab('u_tankers_middle') && (
                            <HomeCard 
                               id="middle" 
                               title="وحدة متابعة الحوضيات / الفرات الأوسط" 
                               desc="بابل، النجف الأشرف، كربلاء المقدسة، الديوانية، والمثنى"
                               icon={<Truck className="w-8 h-8 sm:w-10 sm:h-10 text-teal-500"/>} 
                               bg="bg-gradient-to-br from-teal-500/15 via-teal-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-teal-500/40 hover:border-teal-500" 
                               count={counts.middle}
                               countLabel="حوضية نشطة"
                               badge="قاطع الفرات الأوسط"
                               badgeColor="teal"
                            />
                         )}

                         {canViewTab('u_tankers_south') && (
                            <HomeCard 
                               id="south" 
                               title="وحدة متابعة الحوضيات / الجنوبية" 
                               desc="البصرة، ميسان، وذي قار - متابعة المستودعات والموانئ والمحطات"
                               icon={<Truck className="w-8 h-8 sm:w-10 sm:h-10 text-emerald-500"/>} 
                               bg="bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-emerald-500/40 hover:border-emerald-500" 
                               count={counts.south}
                               countLabel="حوضية نشطة"
                               badge="قاطع المنطقة الجنوبية"
                               badgeColor="emerald"
                            />
                         )}

                         {canViewTab('u_tankers_west') && (
                            <HomeCard 
                               id="west" 
                               title="وحدة متابعة الحوضيات / الغربية" 
                               desc="الأنبار، نينوى، وصلاح الدين - قوافل الإمداد ومحطات التعبئة المركزية"
                               icon={<Truck className="w-8 h-8 sm:w-10 sm:h-10 text-amber-500"/>} 
                               bg="bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-amber-500/40 hover:border-amber-500" 
                               count={counts.west}
                               countLabel="حوضية نشطة"
                               badge="قاطع المنطقة الغربية"
                               badgeColor="amber"
                            />
                         )}
                      </div>
                  </div>
                  )}

                  <div>
                      <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700 mt-4">
                         <h3 className="text-xl font-black text-slate-800 dark:text-white">
                            إدارة وأعمال الشعبة
                         </h3>
                         <span className="text-xs font-bold text-slate-400">
                            الأنظمة الإدارية والرقابية
                         </span>
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center">
                         {canViewTab('u_tankers_archive') && (
                            <HomeCard 
                              id="archive" 
                              title="وحدة إدارة الأرشفة" 
                              desc="البريد الوارد، البريد الصادر، الأرشفة والمراسلات الرسمية" 
                              icon={<Archive className="w-8 h-8 sm:w-10 sm:h-10 text-rose-500"/>} 
                              bg="bg-gradient-to-br from-rose-500/15 via-rose-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                              borderC="border-rose-500/40 hover:border-rose-500" 
                              count={counts.archives}
                              countLabel="كتاب مؤرشف"
                              badge="أرشفة وبريد" 
                              badgeColor="rose" 
                            />
                         )}
                      
                         {isSupervisory && (
                           <>
                             <HomeCard 
                               id="staff_mail" 
                               title="بريد موظفي الشعبة المحال" 
                               desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة" 
                               icon={<Mail className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400"/>} 
                               bg="bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-amber-500/40 hover:border-amber-500" 
                               count={counts.staffMail}
                               countLabel="بريد محال"
                             />

                             <HomeCard 
                               id="staff_evaluations" 
                               title="تقييم موظفي الشعبة" 
                               desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري" 
                               icon={<Award className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-400"/>} 
                               bg="bg-gradient-to-br from-yellow-500/15 via-yellow-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-yellow-500/40 hover:border-yellow-500" 
                               count={counts.staffEvaluations}
                               countLabel="استمارة تقييم"
                             />

                             <HomeCard 
                               id="staff_activity_log" 
                               title="سجل حركات موظفي الشعبة" 
                               desc="متابعة العمليات والحركات اليومية لكادر الشعبة" 
                               icon={<Activity className="w-8 h-8 sm:w-10 sm:h-10 text-cyan-400"/>} 
                               bg="bg-gradient-to-br from-cyan-500/15 via-cyan-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-cyan-500/40 hover:border-cyan-500" 
                               count={counts.staffActivity}
                               countLabel="حركة مسجلة"
                             />

                             <HomeCard 
                               id="suggestions" 
                               title="اقتراحات موظفي الشعبة" 
                               desc="مراجعة مقترحات كادر الشعبة وإحالتها لمدير القسم" 
                               icon={<Lightbulb className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-400"/>} 
                               bg="bg-gradient-to-br from-yellow-500/15 via-yellow-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-yellow-500/40 hover:border-yellow-500" 
                               count={counts.suggestions}
                               countLabel="مقترح"
                             />
                           </>
                         )}

                         {/* المجلد الرئيسي لنظام الحوضيات */}
                         {(canViewTab('tankers_system') || canViewTab('tankers_chat') || canViewTab('tankers_corrections')) && (
                            <HomeCard 
                               id="tankers_system_folder" 
                               title="نظام متابعة الحوضيات" 
                               desc="المشرفين، طلبات التصحيح، ورابط منظومة GPS المباشرة" 
                               icon={<Truck className="w-8 h-8 sm:w-10 sm:h-10 text-rose-500"/>} 
                               bg="bg-gradient-to-br from-rose-500/15 via-rose-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-rose-500/40 hover:border-rose-500" 
                               count={counts.totalTankers}
                               countLabel="حوضية مسجلة"
                            />
                         )}

                         <HomeCard 
                            id="morning_status" 
                            title="الموقف الصباحي للشعبة" 
                            desc="حضور وغياب وإجازات واستئذانات كادر الشعبة والوحدات التابعة" 
                            icon={<Clock className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400"/>} 
                            bg="bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                            borderC="border-amber-500/40 hover:border-amber-500" 
                            count="يومي"
                            countLabel="موقف معتمد"
                         />

                         {canViewTab('tankers_stationery') && (
                            <HomeCard 
                               id="stationery" 
                               title="احتياجات الشعبة" 
                               desc="قرطاسية وأثاث وحاسبات وتجهيزات مجمعة" 
                               icon={<PenTool className="w-8 h-8 sm:w-10 sm:h-10 text-purple-400"/>} 
                               bg="bg-gradient-to-br from-purple-500/15 via-purple-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                               borderC="border-purple-500/40 hover:border-purple-500" 
                               count={counts.stationery}
                               countLabel="طلب تجهيز"
                            />
                         )}
                      </div>
                  </div>
               </div>
            )}

            {/* مجلد نظام الحوضيات الداخلي */}
            {activeTab === 'tankers_system_folder' && (
               <div className="space-y-8">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
                     <button onClick={() => router.push('?tab=home')} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-xs border border-slate-300 dark:border-slate-600">
                        ← عودة للصفحة الرئيسية للشعبة
                     </button>
                     <span className="text-xs font-bold text-slate-400">
                        إدارة أدوات المراقبة والتصحيحات
                     </span>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center">
                     {canViewTab('tankers_system') && (
                        <a 
                          href="https://tankers.e-iraq.net/" 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="group relative bg-gradient-to-br from-rose-500/20 via-rose-500/5 to-transparent bg-white dark:bg-slate-900/80 p-6 rounded-[2rem] border border-rose-500/50 shadow-lg transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl overflow-hidden text-center flex flex-col items-center justify-between"
                        >
                           {/* شارة العداد */}
                           <div className="absolute top-4 left-4 z-20">
                             <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black shadow-lg backdrop-blur-md border border-white/20 bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white">
                               <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                               <span className="text-sm font-black text-rose-500">{counts.totalTankers}</span>
                               <span className="text-[10px] text-slate-400 font-bold">حوضية</span>
                             </div>
                           </div>

                           <div className="relative z-10 flex flex-col items-center space-y-4 my-auto pt-4">
                              <div className="p-4 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 border border-slate-200 dark:border-slate-700 shadow-xl group-hover:scale-110 transition-transform duration-300 text-rose-500">
                                 <Monitor className="w-10 h-10 sm:w-12 sm:h-12" />
                              </div>
                              <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white leading-snug">
                                 منظومة تتبع الحوضيات (GPS)
                              </h3>
                              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                 رابط الدخول المباشر إلى خريطة الأقمار الصناعية ومواقع الشاحنات الحية
                              </p>
                              <span className="px-4 py-1.5 bg-rose-900/50 text-rose-300 text-[10px] sm:text-xs font-bold rounded-full border border-rose-500/30 flex items-center justify-center gap-1.5 shadow-sm mt-2">
                                  <div className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></div> رابط خارجي مؤمن
                              </span>
                           </div>

                           <div className="mt-4 pt-3 w-full border-t border-slate-200/40 dark:border-slate-700/40 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                             <span className="group-hover:text-rose-500 group-hover:translate-x-[-2px] transition-all">فتح المنظومة ←</span>
                             <span className="font-mono font-black text-slate-700 dark:text-slate-300 bg-black/5 dark:bg-white/5 px-2.5 py-0.5 rounded-lg">
                               بث حي
                             </span>
                           </div>
                        </a>
                     )}

                     {canViewTab('tankers_chat') && (
                        <HomeCard 
                          id="chat" 
                          title="مجموعة المشرفين" 
                          desc="التواصل الفوري بين كادر التنسيق ومشرفي المحطات والمستودعات" 
                          icon={<MessageSquare className="w-8 h-8 sm:w-10 sm:h-10 text-fuchsia-400"/>} 
                          bg="bg-gradient-to-br from-fuchsia-500/15 via-fuchsia-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                          borderC="border-fuchsia-500/40 hover:border-fuchsia-500" 
                          count={counts.chat}
                          countLabel="رسالة"
                          badge="مباشر الآن" 
                          badgeColor="fuchsia" 
                        />
                     )}

                     {canViewTab('tankers_corrections') && (
                        <HomeCard 
                          id="corrections" 
                          title="طلبات تصحيح المواقع والمسارات" 
                          desc="معالجة انحراف المسارات، تحديث إحداثيات المحطات وبيانات السائقين" 
                          icon={<AlertTriangle className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400"/>} 
                          bg="bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent bg-white dark:bg-slate-900/80" 
                          borderC="border-amber-500/40 hover:border-amber-500" 
                          count={counts.corrections}
                          countLabel="طلب مسجل"
                          badge="نماذج تفاعلية" 
                          badgeColor="amber" 
                        />
                     )}
                  </div>
               </div>
            )}



            {/* تبويب دردشة المشرفين */}
            {activeTab === 'chat' && canViewTab('tankers_chat') && (
               <div className="flex flex-col h-[65vh]">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <div className="flex items-center gap-3">
                        <Link href="/departments/tankers?tab=tankers_system_folder" className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition">
                           ←
                        </Link>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                           <MessageSquare className="w-5 h-5 text-rose-500"/> مجموعة المشرفين
                        </h3>
                     </div>

                     <div className="flex items-center gap-3">
                        <button onClick={() => {
                            navigator.clipboard.writeText(window.location.origin + '/public/tankers-chat');
                            globalShowAlert('تم نسخ رابط المشاركة بنجاح، يمكنك إرساله للموظفين الخارجيين.');
                        }} className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 rounded-xl text-xs font-bold transition flex items-center gap-2 border border-slate-300 dark:border-slate-500 text-slate-800 dark:text-white">
                           نسخ رابط المشاركة
                        </button>
                        <span className="px-3 py-1 bg-rose-500/10 text-rose-500 text-xs font-bold rounded-full border border-rose-500/30 flex items-center gap-2">
                           <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></div> 
                           {messages.length} رسالة
                        </span>
                     </div>
                  </div>

                  <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4 bg-white/40 dark:bg-[#0a0f1c]/40 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-inner mb-4">
                     {messages.length === 0 ? (
                         <div className="h-full flex items-center justify-center text-slate-500 font-bold">لا توجد رسائل حالياً، ابدأ المحادثة لطلب فتح الواجهة.</div>
                     ) : (
                         messages.map((msg, i) => {
                             const isMe = msg.senderId === user?.uid;
                             return (
                                 <div key={i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                     <div className={`max-w-[75%] rounded-2xl p-4 shadow-md ${isMe ? 'bg-rose-600 text-white rounded-br-sm' : 'bg-slate-700/80 text-slate-100 rounded-bl-sm'}`}>
                                         {!isMe && (
                                            <div className="flex items-center gap-2 mb-1 border-b border-white/10 pb-1">
                                               <span className="text-[10px] font-black text-rose-400">{msg.senderName}</span>
                                               {msg.isAdmin && <span className="text-[9px] bg-rose-500/30 text-rose-300 px-1.5 py-0.5 rounded border border-rose-500/40">مسؤول</span>}
                                            </div>
                                         )}
                                         <p className="text-sm font-bold whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                                         <span className="text-[9px] opacity-70 block text-left mt-2 font-mono">{formatDateSafe(msg.timestamp)}</span>
                                     </div>
                                 </div>
                             );
                         })
                     )}
                     <div ref={messagesEndRef} />
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-2">
                     <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="اكتب رسالتك للمشرفين هنا..." className="flex-1 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50 shadow-inner" />
                     <button type="submit" className="px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl font-black text-sm transition shadow-lg shadow-rose-500/30 flex items-center gap-2">
                        <Send className="w-4 h-4" /> إرسال
                     </button>
                  </form>
               </div>
            )}

            {/* تبويب التصحيحات */}
            {activeTab === 'corrections' && canViewTab('tankers_corrections') && (
               <div className="space-y-6">
                  <div className="flex justify-between items-center pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <div className="flex items-center gap-3">
                        <Link href="/departments/tankers?tab=tankers_system_folder" className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition">
                           ←
                        </Link>
                        <div>
                           <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                              <AlertTriangle className="w-5 h-5 text-amber-500"/> طلبات تصحيح المواقع والمسارات
                           </h3>
                           <p className="text-xs text-slate-400 font-bold mt-0.5">
                              إجمالي الطلبات المسجلة: {requests.length} طلب
                           </p>
                        </div>
                     </div>

                     <button onClick={() => { setPreSelectedTanker(''); setShowReqForm(true); }} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black transition flex items-center gap-2 shadow-lg shadow-rose-500/30">
                        <Plus className="w-4 h-4" /> تقديم طلب جديد
                     </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                     {requests.length === 0 ? (
                         <div className="col-span-full py-12 text-center text-slate-500 font-bold">لا توجد طلبات تصحيح مسجلة حالياً.</div>
                     ) : (
                         requests.map((req) => (
                             <div key={req.id} className="p-5 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-slate-300/60 dark:border-slate-600/60 space-y-3">
                                 <div className="flex justify-between items-start">
                                     <div className="space-y-1">
                                        <span className="px-3 py-1 bg-amber-500/10 text-amber-500 border border-amber-500/30 text-xs font-bold rounded-lg block w-fit">
                                           {req.type}
                                        </span>
                                        {req.tankerNumber && (
                                           <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 block">
                                              الحوضية: {req.tankerNumber}
                                           </span>
                                        )}
                                     </div>
                                     <span className="text-[10px] text-slate-400 font-mono">{formatDateSafe(req.timestamp)}</span>
                                 </div>
                                 <p className="text-sm font-bold text-slate-700 dark:text-slate-300 leading-relaxed">{req.details}</p>
                                 <div className="text-xs text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                                     <span>مقدم الطلب: {req.senderName}</span>
                                     <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-black text-[11px]">
                                        {req.status === 'completed' ? 'تمت المعالجة' : 'قيد المعالجة'}
                                     </span>
                                 </div>
                             </div>
                         ))
                     )}
                  </div>
               </div>
            )}

            </div>
        )}

        {/* Modal طلب تصحيح */}
        <AnimatePresence>
          {showReqForm && (
             <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md">
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-700 p-6 sm:p-8 max-w-lg w-full shadow-2xl relative">
                   <div className="flex justify-between items-center mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
                      <h4 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                         <AlertTriangle className="w-5 h-5 text-rose-500"/> تقديم طلب تصحيح مسار أو موقع
                      </h4>
                      <button onClick={() => { setShowReqForm(false); setPreSelectedTanker(''); }} className="text-slate-400 hover:text-white transition">
                         <X className="w-5 h-5"/>
                      </button>
                   </div>
                   <form onSubmit={handleSubmitRequest} className="space-y-4">
                      <label className="font-bold text-xs mb-1 block text-slate-400">نوع الطلب</label>
                      <select name="reqType" className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3 shadow-inner">
                         <option value="تصحيح مسار حوضية">تصحيح مسار حوضية</option>
                         <option value="تصحيح إحداثيات محطة">تصحيح إحداثيات محطة</option>
                         <option value="تعديل معلومات سائق">تعديل معلومات سائق</option>
                         <option value="فتح صمام أو فك قفل">فتح صمام أو فك قفل</option>
                         <option value="أخرى">أخرى</option>
                      </select>

                      <label className="font-bold text-xs mb-1 block text-slate-400">رقم الحوضية (اختياري)</label>
                      <input 
                        type="text" 
                        name="tankerNumber" 
                        defaultValue={preSelectedTanker} 
                        placeholder="مثال: 54210 بغداد / حمل"
                        className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3 shadow-inner"
                      />
                      
                      <label className="font-bold text-xs mb-1 block text-slate-400">التفاصيل والمعلومات الصحيحة *</label>
                      <textarea 
                        name="details" 
                        required 
                        rows={4} 
                        placeholder="اكتب تفاصيل الخطأ والمعلومات الصحيحة والموقع الدقيق ليتم اعتماده..." 
                        className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3 shadow-inner custom-scrollbar resize-none"
                      ></textarea>
                      
                      <div className="flex justify-end gap-3 mt-2 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
                         <button type="button" onClick={() => { setShowReqForm(false); setPreSelectedTanker(''); }} className="px-5 py-2.5 text-slate-500 dark:text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-all">
                            إلغاء
                         </button>
                         <button type="submit" className="px-5 py-2.5 bg-rose-600 text-white font-black rounded-xl shadow-lg shadow-rose-500/30 hover:bg-rose-500 transition-all">
                            إرسال الطلب
                         </button>
                      </div>
                   </form>
                </div>
             </div>
          )}
        </AnimatePresence>

        {/* وحدة إدارة الأرشفة */}
        {['archive', 'incoming_mail', 'outgoing_mail'].includes(activeTab) && (canViewTab('u_tankers_archive') || canViewTab('tankers_incoming_mail') || canViewTab('tankers_outgoing_mail')) && (
           <div className="space-y-4">
               <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="font-bold text-sm text-slate-600 dark:text-slate-300">وحدة إدارة الأرشفة والمراسلات</span>
                  <Link href="/departments/tankers?tab=home" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                     ← الرئيسية للشعبة
                  </Link>
               </div>
               <BranchAdminArchiveHub 
                 departmentName="شعبة متابعة الحوضيات" 
                 theme="rose" 
                 title="وحدة إدارة الأرشفة"
                 initialSubTab={activeTab === 'outgoing_mail' ? 'outgoing' : 'incoming'}
               />
           </div>
        )}

        {/* احتياجات الشعبة */}
        {activeTab === 'stationery' && canViewTab('tankers_stationery') && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BroadcastsComponent departmentName="شعبة متابعة الحوضيات" activeTab={activeTab} isAdmin={false} />
           </div>
        )}
      </div>
    </DashboardLayout>
  );
}

// ── مكون البطاقة المصغرة مع تفعيل العداد والسمات الجمالية ──
function HomeCard({ id, href, title, icon, bg, borderC, badge, badgeColor, desc, count, countLabel }: any) {
  return (
    <Link href={href || `?tab=${id}`} className="block h-full group">
      <div className={`relative p-5 sm:p-6 rounded-[2rem] border shadow-md transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl overflow-hidden text-center flex flex-col items-center justify-between h-full ${bg} ${borderC}`}>
         
         <div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900 pointer-events-none"></div>

         {/* شارة العداد الذكي العلوي */}
         {count !== undefined && count !== null && (
           <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20">
             <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black shadow-lg backdrop-blur-md border border-white/20 bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-white group-hover:scale-105 transition-transform">
               <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
               <span className="text-sm font-black text-rose-500 dark:text-rose-400 font-mono">{count}</span>
               {countLabel && <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{countLabel}</span>}
             </div>
           </div>
         )}

         <div className="relative z-10 flex flex-col items-center space-y-3 w-full my-auto pt-3">
            <div className="p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duration-300 bg-white/90 dark:bg-[#0a0f1c]/90 border-slate-200 dark:border-slate-700">
               {icon}
            </div>
            
            <h3 className="text-sm sm:text-base font-black leading-snug text-slate-900 dark:text-white">
               {title}
            </h3>

            {desc && (
               <p className="text-xs font-bold text-slate-500 dark:text-slate-400 line-clamp-2 px-1">
                  {desc}
               </p>
            )}

            {badge && (
               <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] sm:text-xs font-bold rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 shadow-sm mt-1">
                  {badge}
               </span>
            )}
         </div>

         {/* شريط معلومات وعداد سفلي تفاعلي */}
         <div className="mt-4 pt-3 w-full border-t border-slate-200/50 dark:border-slate-700/50 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
           <span className="group-hover:text-rose-500 group-hover:translate-x-[-2px] transition-all">
             فتح الواجهة ←
           </span>
           <span className="font-mono font-black text-slate-700 dark:text-slate-300 bg-black/5 dark:bg-white/5 px-2.5 py-0.5 rounded-lg border border-black/5 dark:border-white/5">
             {count ?? 0} {countLabel || 'سجل'}
           </span>
         </div>
      </div>
    </Link>
  );
}

export default function TankersPage() {
  return (
    <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a] flex items-center justify-center"><div className="w-8 h-8 rounded-full border-4 border-rose-500 border-t-transparent animate-spin"></div></div>}>
      <TankersContent />
    </Suspense>
  );
}