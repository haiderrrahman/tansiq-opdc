"use client";
import { 
  Briefcase, Send, Mail, PenTool, ClipboardList, BookOpen, Truck, 
  MessageSquare, AlertTriangle, Monitor, Clock, MapPin, FileSignature, 
  Plus, X, Archive, Users, GraduationCap, TrendingUp, CheckCircle, 
  Plane, Calendar, Lightbulb, Award, Activity 
} from 'lucide-react';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';

import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';

import { AnimatePresence } from 'motion/react';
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

const formatDateSafe = (date: any) => { if (!date) return '-'; const d = date.toDate ? date.toDate() : new Date(date); return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ'); };

function TankersContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const theme = 'rose';

  const dbUser = profile || user || {};
  const isAdmin = dbUser?.role === 'admin' || ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(dbUser?.role);
  const isSupervisory = isSupervisoryRole(dbUser?.role);
  const canView = isAdmin || dbUser?.permissions?.['tankers_follow_up'] === 'view' || dbUser?.permissions?.['tankers_follow_up'] === 'edit';

  const canViewTab = (key: string) => {
    if (isAdmin) return true;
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
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log'].includes(activeTab) && !isSupervisory) {
    unauthorizedTab = true;
  }
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'tankers_system_folder', 'archive'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }
  if (activeTab === 'archive' && !canViewTab('u_tankers_archive') && !canViewTab('tankers_incoming_mail') && !canViewTab('tankers_outgoing_mail')) {
    unauthorizedTab = true;
  }
  if (activeTab === 'tankers_system_folder' && !canViewTab('tankers_system') && !canViewTab('tankers_chat') && !canViewTab('tankers_corrections')) {
    unauthorizedTab = true;
  }

  const hasAnyUnit = canViewTab('u_tankers_baghdad') || canViewTab('u_tankers_middle') || canViewTab('u_tankers_south') || canViewTab('u_tankers_west') || canViewTab('u_tankers_archive');

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [requests, setRequests] = useState<any[]>([]);
  const [showReqForm, setShowReqForm] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    try {
        const q = query(collection(db, 'tankers_chat'), orderBy('timestamp', 'asc'));
        const unsub = onSnapshot(q, (snapshot) => {
            setMessages(snapshot.docs.map(doc => doc.data()));
            setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
        });
        return () => unsub();
    } catch(e) {}
  }, [user]);

  useEffect(() => {
    if (!user) return;
    try {
        const q = query(collection(db, 'tankers_requests'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, (snapshot) => {
            setRequests(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });
        return () => unsub();
    } catch(e) {}
  }, [user]);

  const handleSendMessage = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newMessage.trim()) return;
      try {
          await addDoc(collection(db, 'tankers_chat'), {
              text: newMessage, senderName: user?.displayName || user?.name || 'مشرف', senderId: user?.uid, isAdmin: true, timestamp: serverTimestamp()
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
              details: target.details.value,
              senderName: user?.displayName || user?.name || 'مشرف',
              status: 'pending',
              timestamp: serverTimestamp()
          });
          setShowReqForm(false);
      } catch (err: any) {
          globalShowAlert("خطأ في الإرسال: تأكد من صلاحيات قاعدة البيانات");
      }
  };

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-screen-xl mx-auto space-y-6 pb-20">
        
        <div className="flex items-center gap-4 mb-8 relative z-10">
           <div className="h-14 w-14 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-md border border-slate-300/60 dark:border-slate-600/60 flex items-center justify-center shadow-xl"><Truck className="w-7 h-7 text-rose-400 drop-shadow-[0_0_10px_rgba(244,63,94,0.5)]" /></div>
           <div><h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white tracking-tight drop-shadow-md">شعبة متابعة الحوضيات</h2><p className="text-sm font-bold text-rose-400 mt-1">إدارة الدخول، طلبات الواجهة، وتصحيح المواقع والرقابة على كوادر الشعبة</p></div>
        </div>

        {unauthorizedTab && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-500/10 border-rose-500/30 text-rose-200">
            ليست لديك صلاحية لفتح هذه الواجهة.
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

        {!unauthorizedTab && ['home', 'tankers_system_folder', 'chat', 'corrections'].includes(activeTab) && (
            <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2.5rem] border border-slate-300/60 dark:border-slate-600/60 p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.4)] min-h-[60vh] relative z-10 flex flex-col">

            {/* التبويب الرئيسي: البطاقات والأيقونات */}
            {activeTab === 'home' && (
               <div className="space-y-8 animate-in fade-in duration-300">
                  {hasAnyUnit && (
                  <div className="mb-8">
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700">وحدات الشعبة</h3>
                      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-3 sm:gap-6 justify-center">
                     {canViewTab('u_tankers_baghdad') && <HomeCard id="baghdad" title="وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_middle') && <HomeCard id="middle" title="وحدة متابعة الحوضيات / الفرات الأوسط" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_south') && <HomeCard id="south" title="وحدة متابعة الحوضيات / الجنوبية" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_west') && <HomeCard id="west" title="وحدة متابعة الحوضيات / الغربية" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_archive') && (
                        <HomeCard 
                          id="archive" 
                          title="وحدة إدارة الأرشفة" 
                          desc="البريد الوارد، البريد الصادر، الأرشفة والمراسلات" 
                          icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} 
                          bg="bg-rose-500/20" 
                          borderC="border-rose-500/50" 
                          badge="أرشفة وبريد" 
                          badgeColor="rose" 
                        />
                     )}
                      </div>
                  </div>
                  )}
                  <div>
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700 mt-8">إدارة وأعمال الشعبة</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-3 sm:gap-6 justify-center">
                     
                     {isSupervisory && (
                       <>
                         <HomeCard id="staff_mail" title="بريد موظفي الشعبة المحال" desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة" icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                         <HomeCard id="staff_evaluations" title="تقييم موظفي الشعبة" desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري" icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} bg="bg-yellow-500/20" borderC="border-yellow-500/50" />
                         <HomeCard id="staff_activity_log" title="سجل حركات موظفي الشعبة" desc="متابعة العمليات والحركات اليومية لكادر الشعبة" icon={<Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />
                       </>
                     )}

                     {/* المجلد الرئيسي لنظام الحوضيات */}
                     {(canViewTab('tankers_system') || canViewTab('tankers_chat') || canViewTab('tankers_corrections')) && (
                        <HomeCard id="tankers_system_folder" title="نظام متابعة الحوضيات" desc="المشرفين، الطلبات، ورابط النظام" icon={<Truck className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                     )}

                     {canViewTab('tankers_stationery') && <HomeCard id="stationery" title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات وتجهيزات" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />}
                  </div>
                  </div>
               </div>
            )}

            {/* مجلد نظام الحوضيات الداخلي */}
            {activeTab === 'tankers_system_folder' && (
               <div className="space-y-8 animate-in fade-in duration-300">
                  <div className="flex items-center gap-3 mb-4">
                     <button onClick={() => router.push('?tab=home')} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-sm border border-slate-300 dark:border-slate-600">عودة للصفحة الرئيسية</button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-3 sm:gap-6 justify-center">
                     {canViewTab('tankers_system') && (
                     <a href="https://tankers.e-iraq.net/" target="_blank" rel="noopener noreferrer" className="group relative bg-rose-500/20 backdrop-blur-xl p-5 sm:p-6 rounded-[2rem] border border-rose-500/50 shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_15px_40px_rgba(244,63,94,0.25)] overflow-hidden text-center flex flex-col items-center">
                        <div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900">
                        </div>
                        <div className="relative z-10 flex flex-col items-center space-y-4">
                           <div className="p-4 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 border border-slate-200 dark:border-slate-700 shadow-xl group-hover:scale-110 transition-transform duration-300 text-rose-400">
                              <Monitor className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14" />
                           </div>
                           <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white leading-snug drop-shadow-md">نظام متابعة الحوضيات</h3>
                           <span className="px-4 py-1.5 bg-rose-900/50 text-rose-300 text-[10px] sm:text-xs font-bold rounded-full border border-rose-500/30 flex items-center justify-center gap-1.5 shadow-sm mt-2">
                               <div className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></div> رابط خارجي (GPS)
                           </span>
                        </div>
                     </a>
                     )}

                     {canViewTab('tankers_chat') && <HomeCard id="chat" title="مجموعة المشرفين" icon={<MessageSquare className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-fuchsia-400"/>} bg="bg-fuchsia-500/20" borderC="border-fuchsia-500/50" badge="نشط الآن" badgeColor="fuchsia" />}
                     {canViewTab('tankers_corrections') && <HomeCard id="corrections" title="طلبات تصحيح المواقع" icon={<AlertTriangle className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" badge="نماذج تفاعلية" badgeColor="amber" />}
                  </div>
               </div>
            )}

            {/* تبويب دردشة المشرفين */}
            {activeTab === 'chat' && canViewTab('tankers_chat') && (
               <div className="flex flex-col h-[65vh] animate-in fade-in duration-300">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><MessageSquare className="w-5 h-5 text-rose-400"/> مجموعة المشرفين</h3>
                     <div className="flex items-center gap-3">
                        <button onClick={() => {
                           navigator.clipboard.writeText(window.location.origin + '/public/tankers-chat');
                           globalShowAlert('تم نسخ رابط المشاركة بنجاح، يمكنك إرساله للموظفين الخارجيين.');
                        }} className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 rounded-xl text-xs font-bold transition flex items-center gap-2 border border-slate-300 dark:border-slate-500 text-slate-800 dark:text-white">
                           نسخ رابط المشاركة
                        </button>
                        <span className="px-3 py-1 bg-rose-500/10 text-rose-400 text-xs font-bold rounded-full border border-rose-500/30 flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-rose-400 animate-pulse"></div> مباشر</span>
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
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex justify-between items-center pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><AlertTriangle className="w-5 h-5 text-amber-400"/> طلبات تصحيح المواقع والمسارات</h3>
                     <button onClick={() => setShowReqForm(true)} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black transition flex items-center gap-2 shadow-lg shadow-rose-500/30">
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
                                     <span className="px-3 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/30 text-xs font-bold rounded-lg">{req.type}</span>
                                     <span className="text-[10px] text-slate-400 font-mono">{formatDateSafe(req.timestamp)}</span>
                                 </div>
                                 <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{req.details}</p>
                                 <div className="text-xs text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between">
                                     <span>مقدم الطلب: {req.senderName}</span>
                                     <span className="text-amber-500 font-black">قيد المعالجة</span>
                                 </div>
                             </div>
                         ))
                     )}
                  </div>
               </div>
            )}

            {['baghdad', 'middle', 'south', 'west'].includes(activeTab) && (
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-2xl bg-rose-500/20 border border-rose-500/50 flex items-center justify-center">
                           <Truck className="w-6 h-6 text-rose-400" />
                        </div>
                        <div>
                           <h3 className="text-xl font-black text-slate-800 dark:text-white">
                              {activeTab === 'baghdad' && 'وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط'}
                              {activeTab === 'middle' && 'وحدة متابعة الحوضيات / الفرات الأوسط'}
                              {activeTab === 'south' && 'وحدة متابعة الحوضيات / الجنوبية'}
                              {activeTab === 'west' && 'وحدة متابعة الحوضيات / الغربية'}
                           </h3>
                           <p className="text-xs text-slate-400 font-bold mt-0.5">متابعة حركة الأسطول والمسارات المعتمدة وطلبات التصحيح</p>
                        </div>
                     </div>
                     <Link href="/departments/tankers?tab=home" className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition font-bold text-xs border border-slate-300 dark:border-slate-600">
                        الرئيسية للشعبة
                     </Link>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="p-6 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-slate-300/60 dark:border-slate-600/60 space-y-4">
                        <h4 className="font-black text-rose-400 text-sm">نظام تتبع الحوضيات المباشر</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                           يمكنك الانتقال المباشر لمنظومة التتبع لمراقبة مواقع الحوضيات عبر الأقمار الصناعية لنطاق هذه الوحدة.
                        </p>
                        <a href="https://tankers.e-iraq.net/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-md transition">
                           <Monitor className="w-4 h-4" /> فتح منظومة التتبع
                        </a>
                     </div>

                     <div className="p-6 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-slate-300/60 dark:border-slate-600/60 space-y-4">
                        <h4 className="font-black text-amber-400 text-sm">طلبات تصحيح المسار والمواقع</h4>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">
                           في حال وجود انحراف أو خطأ في إحداثيات محطة أو مسار حوضية ضمن هذا القاطع، يرجى تقديم طلب تصحيح رسمي.
                        </p>
                        <Link href="/departments/tankers?tab=corrections" className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl shadow-md transition">
                           <AlertTriangle className="w-4 h-4" /> الانتقال لطلبات التصحيح
                        </Link>
                     </div>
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
                      <h4 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-rose-500"/> تقديم طلب تصحيح مسار أو موقع</h4>
                      <button onClick={() => setShowReqForm(false)} className="text-slate-400 hover:text-white transition"><X className="w-5 h-5"/></button>
                   </div>
                   <form onSubmit={handleSubmitRequest} className="space-y-4">
                      <label className="font-bold text-xs mb-2 block text-slate-400">نوع الطلب</label>
                      <select name="reqType" className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 shadow-inner">
                         <option value="تصحيح إحداثيات محطة">تصحيح إحداثيات محطة</option>
                         <option value="تصحيح مسار حوضية">تصحيح مسار حوضية</option>
                         <option value="تعديل معلومات سائق">تعديل معلومات سائق</option>
                         <option value="أخرى">أخرى</option>
                      </select>
                      
                      <label className="font-bold text-xs mb-2 block text-slate-400">التفاصيل والمعلومات الصحيحة</label>
                      <textarea name="details" required rows={4} placeholder="اكتب تفاصيل الخطأ والمعلومات الصحيحة ليتم تعديلها..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 shadow-inner custom-scrollbar resize-none"></textarea>
                      
                      <div className="flex justify-end gap-3 mt-2 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
                         <button type="button" onClick={() => setShowReqForm(false)} className="px-5 py-2.5 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button>
                         <button type="submit" className="px-5 py-2.5 bg-rose-600 text-white font-black rounded-xl shadow-lg shadow-rose-500/30 hover:bg-rose-500 transition-all">إرسال الطلب</button>
                      </div>
                   </form>
                </div>
             </div>
          )}
        </AnimatePresence>

        {['archive', 'incoming_mail', 'outgoing_mail'].includes(activeTab) && (canViewTab('u_tankers_archive') || canViewTab('tankers_incoming_mail') || canViewTab('tankers_outgoing_mail')) && (
           <div className="space-y-4">
               <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="font-bold text-sm text-slate-600 dark:text-slate-300">وحدة إدارة الأرشفة</span>
                  <Link href="/departments/tankers?tab=home" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                     الرئيسية للشعبة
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

        {activeTab === 'stationery' && canViewTab('tankers_stationery') && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BroadcastsComponent departmentName="شعبة متابعة الحوضيات" activeTab={activeTab} isAdmin={false} />
           </div>
        )}
      </div>
    </DashboardLayout>
  );
}

// مكون البطاقة المصغرة لضمان توحيد التصميم
function HomeCard({ id, title, icon, bg, borderC, badge, badgeColor, desc }: any) {
  return (
    <Link href={`?tab=${id}`} className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50`}>
        <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 ${bg} ${borderC} dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>
           {icon}
        </div>
        <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>{title}</h3>
        {desc && <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>{desc}</p>}
        {badge && <span className={`px-4 py-1.5 bg-${badgeColor}-900/50 text-${badgeColor}-300 text-[10px] sm:text-xs font-bold rounded-full border border-${badgeColor}-500/30 flex items-center justify-center gap-1.5 shadow-sm mt-2`}>{badge}</span>}
    </Link>
  );
}

export default function TankersPage() {
  return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]" />}><TankersContent /></Suspense>;
}