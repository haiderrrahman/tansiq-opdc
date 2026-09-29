"use client";
import { Briefcase, Send, Mail, PenTool, ClipboardList, BookOpen, Truck, MessageSquare, AlertTriangle, Monitor, Clock, MapPin, FileSignature, Plus, X, Archive, Users, GraduationCap, TrendingUp, CheckCircle, Plane, Calendar, Lightbulb } from 'lucide-react';


import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';


import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';

import { AnimatePresence } from 'motion/react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import EmployeeProfileTabs from '@/components/EmployeeProfileTabs';

const formatDateSafe = (date: any) => { if (!date) return '-'; const d = date.toDate ? date.toDate() : new Date(date); return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ'); };

function TankersContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home'; // تم تغيير التبويب الافتراضي إلى home
  const theme = 'rose';

  const dbUser = profile || user || {};
  const canView = dbUser?.role === 'admin' || dbUser?.permissions?.['tankers_follow_up'] === 'view' || dbUser?.permissions?.['tankers_follow_up'] === 'edit';

  const canViewTab = (key: string) => {
    if (dbUser?.role === 'admin') return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [requests, setRequests] = useState<any[]>([]);
  const [showReqForm, setShowReqForm] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    try {
        const qMsg = query(collection(db, 'tankers_chat'), orderBy('timestamp', 'asc'));
        const unsub1 = onSnapshot(qMsg, (s) => setMessages(s.docs.map(d => ({ id: d.id, ...d.data() }))), (error) => console.error("Chat error:", error));
        
        const qReq = query(collection(db, 'tankers_requests'), orderBy('timestamp', 'desc'));
        const unsub2 = onSnapshot(qReq, (s) => setRequests(s.docs.map(d => ({ id: d.id, ...d.data() }))), (error) => console.error("Req error:", error));
        
        return () => { unsub1(); unsub2(); };
    } catch (e) {
        console.error("Firestore init error", e);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === 'chat') {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, activeTab]);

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
           <div><h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white tracking-tight drop-shadow-md">شعبة متابعة الحوضيات</h2><p className="text-sm font-bold text-rose-400 mt-1">إدارة الدخول، طلبات الواجهة، وتصحيح المواقع والمستندات</p></div>
        </div>

        {['home', 'tankers_system_folder', 'chat', 'corrections'].includes(activeTab) && (
            <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2.5rem] border border-slate-300/60 dark:border-slate-600/60 p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.4)] min-h-[60vh] relative z-10 flex flex-col">

            {/* التبويب الرئيسي: البطاقات والأيقونات */}
            {activeTab === 'home' && (
               <div className="space-y-8 animate-in fade-in duration-300">
                  <div className="mb-8">
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700">وحدات الشعبة</h3>
                      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-3 sm:gap-6 justify-center">
                     {canViewTab('u_tankers_baghdad') && <HomeCard id="unit_cvzk9" title="وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_middle') && <HomeCard id="unit_gqmpie" title="وحدة متابعة الحوضيات / الفرات الأوسط" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_south') && <HomeCard id="unit_196xjr" title="وحدة متابعة الحوضيات / الجنوبية" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_west') && <HomeCard id="unit_ommeu8" title="وحدة متابعة الحوضيات / الغربية" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                     {canViewTab('u_tankers_archive') && <HomeCard id="unit_w4eio8" title="وحدة إدارة الأرشفة" icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}
                      </div>
                  </div>
                  <div>
                      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700 mt-8">ملف الموظف</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-3 sm:gap-6 justify-center">
                     {/* المجلد الرئيسي لنظام الحوضيات */}
                     {(canViewTab('tankers_chat') || canViewTab('tankers_corrections')) && (
                        <HomeCard id="tankers_system_folder" title="نظام متابعة الحوضيات" desc="المشرفين، الطلبات، ورابط النظام" icon={<Truck className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                     )}

                     {canViewTab('tankers_incoming_mail') && <HomeCard id="incoming_mail" title="البريد الوارد" desc="البريد المحول للشعبة" icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />}
                     {canViewTab('tankers_outgoing_mail') && <HomeCard id="outgoing_mail" title="البريد الصادر" desc="إنشاء بريد صادر جديد" icon={<Send className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-sky-400"/>} bg="bg-sky-500/20" borderC="border-sky-500/50" />}
                     {canViewTab('tankers_stationery') && <HomeCard id="stationery" title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />}
                     {canViewTab('tankers_forms') && <HomeCard id="forms" title="ملء المعلومات" desc="استمارات ونماذج الشعبة" icon={<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />}
                     {canViewTab('tankers_instructions_circulars') && <HomeCard id="instructions_circulars" title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية" icon={<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />}
                     
                     <HomeCard id="committees_emp" title="اللجان" desc="" icon={<Users className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                     <HomeCard id="courses" title="الدورات" desc="" icon={<GraduationCap className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-indigo-400"/>} bg="bg-indigo-500/20" borderC="border-indigo-500/50" />
                     <HomeCard id="bonuses_title" title="العلاوات وتغير عنوان" desc="" icon={<TrendingUp className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-pink-400"/>} bg="bg-pink-500/20" borderC="border-pink-500/50" />
                     <HomeCard id="attendance" title="حضور الموظفين" desc="" icon={<CheckCircle className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                     <HomeCard id="missions" title="الايفادات" desc="" icon={<Plane className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-cyan-400"/>} bg="bg-cyan-500/20" borderC="border-cyan-500/50" />
                     <HomeCard id="leaves" title="الاجازات" desc="" icon={<Calendar className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                     <HomeCard id="time_offs" title="الزمنيات" desc="" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-lime-400"/>} bg="bg-lime-500/20" borderC="border-lime-500/50" />
                     <HomeCard id="overtime" title="الساعات الاضافية" desc="" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-orange-400"/>} bg="bg-orange-500/20" borderC="border-orange-500/50" />
                     <HomeCard id="work_duties" title="واجبات العمل" desc="" icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />
                     <HomeCard id="absences" title="الغيابات" desc="" icon={<X className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-red-400"/>} bg="bg-red-500/20" borderC="border-red-500/50" />
                     <HomeCard id="sick_leaves" title="المرضيات" desc="" icon={<Plus className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-pink-400"/>} bg="bg-pink-500/20" borderC="border-pink-500/50" />
                     <HomeCard id="suggestions" title="اقتراحات الموظف" desc="" icon={<Lightbulb className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-yellow-400"/>} bg="bg-yellow-500/20" borderC="border-yellow-500/50" />
                     <HomeCard id="employee_file" title="ملف الموظف" desc="ملف شخصي" icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-orange-400"/>} bg="bg-orange-500/20" borderC="border-orange-500/50" />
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
                     {/* بطاقة رابط النظام الخارجي */}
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

                     {/* بطاقة الدردشة */}
                     {canViewTab('tankers_chat') && <HomeCard id="chat" title="مجموعة المشرفين" icon={<MessageSquare className="w-8 h-8 sm:w-12 sm:h-12 sm:w-14 sm:h-14 text-fuchsia-400"/>} bg="bg-fuchsia-500/20" borderC="border-fuchsia-500/50" badge="نشط الآن" badgeColor="fuchsia" />}
                     
                     {/* بطاقة التصحيحات */}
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
                                            <div className="flex items-center gap-2 mb-1">
                                               <p className="text-[10px] font-black text-rose-300">{msg.senderName}</p>
                                               {msg.isAdmin && <span className="text-[8px] bg-rose-500/20 text-rose-200 px-1.5 py-0.5 rounded border border-rose-500/30">أدمن</span>}
                                               {msg.isGuest && msg.phone && <span className="text-[8px] bg-slate-500/30 text-slate-300 px-1.5 py-0.5 rounded border border-slate-500/50">{msg.phone}</span>}
                                            </div>
                                         )}
                                         <p className="text-sm font-bold leading-relaxed">{msg.text}</p>
                                         <p className={`text-[9px] mt-2 text-right ${isMe ? 'text-rose-200' : 'text-slate-400'}`}>{formatDateSafe(msg.timestamp)}</p>
                                     </div>
                                 </div>
                             )
                         })
                     )}
                     <div ref={messagesEndRef} />
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-3">
                     <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="اكتب رسالتك هنا (مثال: أرجو فتح الواجهة)..." className="flex-1 bg-white/80 dark:bg-[#0a0f1c]/80 border border-slate-300/60 dark:border-slate-600/60 rounded-2xl px-5 text-sm font-bold text-slate-800 dark:text-white focus:border-rose-500 outline-none shadow-inner" />
                     <button type="submit" disabled={!newMessage.trim()} className="px-6 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-rose-500/30 transition-all disabled:opacity-50"><Send className="w-5 h-5 rtl:rotate-180" /></button>
                  </form>
               </div>
            )}

            {/* تبويب التصحيحات */}
            {activeTab === 'corrections' && canViewTab('tankers_corrections') && (
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><AlertTriangle className="w-5 h-5 text-rose-400"/> طلبات تصحيح المواقع والمستندات</h3>
                     <button onClick={() => setShowReqForm(true)} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-rose-500/30"><Plus className="w-4 h-4"/> إرسال طلب تصحيح</button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-4">
                     {requests.length === 0 ? (
                         <div className="col-span-full py-10 text-center text-slate-500 font-bold bg-white/40 dark:bg-[#0a0f1c]/40 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">لا توجد طلبات تصحيح سابقة.</div>
                     ) : (
                         requests.map((req, i) => (
                            <div key={i} className="bg-white/60 dark:bg-[#0a0f1c]/60 p-5 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-lg relative overflow-hidden group">
                               <div className={`absolute top-0 right-0 w-1.5 h-full ${req.status === 'pending' ? 'bg-amber-500' : 'bg-emerald-500'}`}></div>
                               <div className="flex items-center gap-2 mb-3">
                                  {req.type === 'موقع' ? <MapPin className="w-5 h-5 text-sky-400"/> : <FileSignature className="w-5 h-5 text-purple-400"/>}
                                  <h4 className="font-black text-slate-800 dark:text-white">تصحيح {req.type}</h4>
                               </div>
                               <p className="text-sm text-slate-600 dark:text-slate-300 font-bold mb-4 line-clamp-3 bg-slate-50/50 dark:bg-slate-800/50 p-3 rounded-xl">{req.details}</p>
                               <div className="flex justify-between items-center text-[10px] font-bold border-t border-slate-200/50 dark:border-slate-700/50 pt-3">
                                  <span className="text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3"/> {formatDateSafe(req.timestamp)}</span>
                                  <span className={`px-2 py-1 rounded-md ${req.status === 'pending' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'}`}>{req.status === 'pending' ? 'قيد المراجعة' : 'تم التصحيح'}</span>
                               </div>
                            </div>
                         ))
                     )}
                  </div>
               </div>
            )}

        </div>
        )}
      </div>

      <AnimatePresence>
         {showReqForm && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
               <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-md overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                  <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40"><h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-rose-400"/> إرسال طلب تصحيح</h3><button type="button" onClick={() => setShowReqForm(false)} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
                  <form onSubmit={handleSubmitRequest} className="p-6">
                     <label className="font-bold text-xs mb-2 block text-slate-400">نوع التصحيح المطلوب</label>
                     <select name="reqType" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 shadow-inner">
                        <option value="موقع">تصحيح موقع (GPS)</option>
                        <option value="مستند">تصحيح مستند / معلومات</option>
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

    
        
        {activeTab === 'incoming_mail' && canViewTab('tankers_incoming_mail') && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BranchMailSystem departmentName="شعبة متابعة الحوضيات" mode="incoming" theme="rose" />
           </div>
        )}
        {activeTab === 'outgoing_mail' && canViewTab('tankers_outgoing_mail') && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BranchMailSystem departmentName="شعبة متابعة الحوضيات" mode="outgoing" theme="rose" />
           </div>
        )}
        {['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(`tankers_${activeTab}`) && (
           <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
               <BroadcastsComponent departmentName="شعبة متابعة الحوضيات" activeTab={activeTab} isAdmin={false} />
           </div>
        )}
        {['committees_emp', 'bonuses_title', 'courses', 'suggestions'].includes(activeTab) && (
            <div className="rounded-[2.5rem] p-6 shadow-xl border bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 mt-6 animate-in fade-in">
                <CentralEmployeeRecordManager activeTab={activeTab.replace('_emp', '')} onBack={() => router.push('?tab=home')} />
            </div>
        )}

        {['missions', 'leaves', 'time_offs', 'attendance', 'overtime', 'work_duties', 'absences', 'sick_leaves'].includes(activeTab) && (
            <div className="rounded-[2.5rem] p-6 shadow-xl border bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 mt-6 animate-in fade-in">
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('?tab=home')} />
            </div>
        )}

        {activeTab === 'employee_file' && (
            <div className="rounded-[2.5rem] p-6 shadow-xl border bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 mt-6 animate-in fade-in">
                <EmployeeProfileTabs employeeId={user?.uid} isAdmin={false} onBack={() => router.push('?tab=home')} />
            </div>
        )}
        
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