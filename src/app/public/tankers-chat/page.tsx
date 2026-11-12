"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { auth, db } from '@/lib/firebase';
import { signInAnonymously } from 'firebase/auth';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { MessageSquare, Send, User, Phone, LogIn, ShieldAlert } from 'lucide-react';
import { globalShowAlert } from '@/components/UIProvider';

const formatDateSafe = (date: any) => {
  if (!date) return '-';
  const d = date.toDate ? date.toDate() : new Date(date);
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
};

export default function PublicTankersChat() {
  const { user, loading } = useAuth();
  
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const qMsg = query(collection(db, 'tankers_chat'), orderBy('timestamp', 'asc'));
    const unsub = onSnapshot(qMsg, (s) => setMessages(s.docs.map(d => ({ id: d.id, ...d.data() }))), (error) => console.error("Chat error:", error));
    return () => unsub();
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      globalShowAlert("يرجى إدخال الاسم ورقم الهاتف بشكل صحيح");
      return;
    }
    setIsLoggingIn(true);
    try {
      localStorage.setItem('tankers_guest_name', name.trim());
      localStorage.setItem('tankers_guest_phone', phone.trim());
      await signInAnonymously(auth);
      // AuthContext will automatically pick this up and set the user
    } catch (err) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء تسجيل الدخول، يرجى المحاولة مرة أخرى");
      setIsLoggingIn(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user) return;
    try {
      await addDoc(collection(db, 'tankers_chat'), {
          text: newMessage,
          senderName: user.name || user.displayName || 'ضيف',
          phone: user.phone || '',
          senderId: user.uid,
          isGuest: user.isAnonymous || false,
          isAdmin: !user.isAnonymous && user.role === 'admin' ? true : (!user.isAnonymous ? true : false),
          timestamp: serverTimestamp()
      });
      setNewMessage('');
    } catch (err: any) {
      globalShowAlert("خطأ في الإرسال: تأكد من اتصالك بالإنترنت");
    }
  };

  if (loading) return <div className="h-screen flex items-center justify-center bg-slate-50 dark:bg-[#12201a]"><div className="w-10 h-10 border-4 border-rose-500 border-t-transparent rounded-full animate-spin"></div></div>;

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-100 dark:bg-[#0a1c13]">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
          <div className="p-8 text-center bg-rose-500/10 border-b border-rose-500/20">
            <div className="w-20 h-20 mx-auto bg-white dark:bg-slate-800 rounded-full flex items-center justify-center shadow-lg mb-4">
              <MessageSquare className="w-10 h-10 text-rose-500" />
            </div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">مجموعة المشرفين</h2>
            <p className="text-sm font-bold text-rose-500 mt-2">شعبة متابعة الحوضيات</p>
          </div>
          
          <form onSubmit={handleLogin} className="p-8 space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-600 dark:text-slate-400 block">الاسم الكامل</label>
              <div className="relative">
                <input type="text" required value={name} onChange={e => setName(e.target.value)} placeholder="أدخل اسمك الثلاثي" className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-10 text-sm font-bold focus:border-rose-500 outline-none transition-all" />
                <User className="w-5 h-5 absolute right-3 top-3.5 text-slate-400" />
              </div>
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-600 dark:text-slate-400 block">رقم الهاتف</label>
              <div className="relative">
                <input type="tel" required value={phone} onChange={e => setPhone(e.target.value)} placeholder="07XXXXXXXXX" className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-10 text-sm font-bold focus:border-rose-500 outline-none transition-all" dir="ltr" />
                <Phone className="w-5 h-5 absolute left-3 top-3.5 text-slate-400" />
              </div>
            </div>

            <button type="submit" disabled={isLoggingIn} className="w-full h-14 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-lg shadow-lg shadow-rose-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
              {isLoggingIn ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <><LogIn className="w-5 h-5"/> الدخول للمجموعة</>}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0a1c13] flex flex-col items-center py-6 px-4">
       <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col h-[90vh] overflow-hidden">
          
          {/* Header */}
          <div className="p-4 sm:p-6 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center z-10">
             <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-rose-500/20 flex items-center justify-center border border-rose-500/30">
                   <MessageSquare className="w-6 h-6 text-rose-500" />
                </div>
                <div>
                   <h2 className="text-lg font-black text-slate-800 dark:text-white leading-tight">مجموعة المشرفين</h2>
                   <p className="text-xs font-bold text-slate-500 flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> متصل - شعبة متابعة الحوضيات</p>
                </div>
             </div>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4 bg-slate-50/50 dark:bg-transparent">
             {messages.length === 0 ? (
                 <div className="h-full flex items-center justify-center text-slate-400 font-bold text-sm bg-white/50 dark:bg-slate-800/50 rounded-2xl">لا توجد رسائل حالياً، يمكنك البدء بالمحادثة.</div>
             ) : (
                 messages.map((msg, i) => {
                     const isMe = msg.senderId === user?.uid;
                     return (
                         <div key={i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                             <div className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3 sm:p-4 shadow-sm ${isMe ? 'bg-rose-600 text-white rounded-br-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm border border-slate-200 dark:border-slate-700'}`}>
                                 {!isMe && (
                                    <div className="flex items-center gap-2 mb-1">
                                       <p className={`text-[10px] sm:text-xs font-black ${msg.isAdmin ? 'text-rose-500 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{msg.senderName}</p>
                                       {msg.isAdmin && <span className="text-[9px] bg-rose-500/10 text-rose-500 dark:text-rose-400 px-1.5 py-0.5 rounded flex items-center gap-1 font-bold border border-rose-500/20"><ShieldAlert className="w-3 h-3"/> أدمن</span>}
                                    </div>
                                 )}
                                 <p className="text-sm font-bold leading-relaxed">{msg.text}</p>
                                 <p className={`text-[10px] mt-1 text-left ${isMe ? 'text-rose-200' : 'text-slate-400'}`}>{formatDateSafe(msg.timestamp)}</p>
                             </div>
                         </div>
                     )
                 })
             )}
             <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
             <form onSubmit={handleSendMessage} className="flex gap-2 sm:gap-3">
                <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="اكتب رسالتك هنا..." className="flex-1 h-12 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-sm font-bold text-slate-800 dark:text-white focus:border-rose-500 outline-none transition-all" />
                <button type="submit" disabled={!newMessage.trim()} className="w-12 h-12 bg-rose-600 hover:bg-rose-500 text-white rounded-xl flex items-center justify-center shadow-lg shadow-rose-500/30 transition-all disabled:opacity-50 shrink-0"><Send className="w-5 h-5 rtl:rotate-180" /></button>
             </form>
          </div>

       </div>
    </div>
  );
}
