"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy, deleteDoc, doc } from 'firebase/firestore';
import { Cpu, BookOpen, Megaphone, PenTool, Mail, ClipboardList, Plus, X, Search, Clock, FileText, Trash2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import Link from 'next/link';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const formatDateSafe = (date: any) => { if (!date) return '-'; const d = date.toDate ? date.toDate() : new Date(date); return isNaN(d.getTime()) ? '-' : d.toLocaleString('ar-IQ'); };

function AdminContent() {
  const { user, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';

  const [instructions, setInstructions] = useState<any[]>([]);
  const [circulars, setCirculars] = useState<any[]>([]);
  const [stationery, setStationery] = useState<any[]>([]);
  const [mail, setMail] = useState<any[]>([]);

  const [showInstForm, setShowInstForm] = useState(false);
  const [showCircForm, setShowCircForm] = useState(false);
  const [showStatForm, setShowStatForm] = useState(false);
  const [showMailForm, setShowMailForm] = useState(false);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    try {
        // إضافة دوال الكتم (err) => console.warn لمنع الانهيار
        const unsub1 = onSnapshot(query(collection(db, 'admin_instructions'), orderBy('timestamp', 'desc')), (s) => setInstructions(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        const unsub2 = onSnapshot(query(collection(db, 'admin_circulars'), orderBy('timestamp', 'desc')), (s) => setCirculars(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        const unsub3 = onSnapshot(query(collection(db, 'admin_stationery'), orderBy('timestamp', 'desc')), (s) => setStationery(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        const unsub4 = onSnapshot(query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc')), (s) => setMail(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        return () => { unsub1(); unsub2(); unsub3(); unsub4(); };
    } catch (e) { console.error(e); }
  }, [user]);

  const handleDelete = async (collectionName: string, id: string) => { 
      if(window.confirm('هل أنت متأكد من الحذف؟')) { 
          try { await deleteDoc(doc(db, collectionName, id)); } catch(err) { alert("تأكد من الصلاحيات"); }
      } 
  };

  const handleAddInstruction = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         await addDoc(collection(db, 'admin_instructions'), { title: form.elements.namedItem('title').value, details: form.elements.namedItem('details').value, timestamp: serverTimestamp() });
         setShowInstForm(false);
      } catch(err) { alert("حدث خطأ، تأكد من صلاحيات الفايربيس"); }
  };

  const handleAddCircular = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         await addDoc(collection(db, 'admin_circulars'), { title: form.elements.namedItem('title').value, source: form.elements.namedItem('source').value, date: form.elements.namedItem('date').value, timestamp: serverTimestamp() });
         setShowCircForm(false);
      } catch(err) { alert("حدث خطأ، تأكد من صلاحيات الفايربيس"); }
  };

  const handleAddStationery = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         await addDoc(collection(db, 'admin_stationery'), { item: form.elements.namedItem('item').value, quantity: form.elements.namedItem('qty').value, requester: user?.displayName || 'موظف', status: 'قيد التجهيز', timestamp: serverTimestamp() });
         setShowStatForm(false);
      } catch(err) { alert("حدث خطأ، تأكد من صلاحيات الفايربيس"); }
  };

  const handleAddMail = async (e: any) => {
      e.preventDefault(); 
      try {
         const form = e.currentTarget;
         await addDoc(collection(db, 'admin_mail'), { type: form.elements.namedItem('type').value, subject: form.elements.namedItem('subject').value, number: form.elements.namedItem('number').value, date: form.elements.namedItem('date').value, timestamp: serverTimestamp() });
         setShowMailForm(false);
      } catch(err) { alert("حدث خطأ، تأكد من صلاحيات الفايربيس"); }
  };

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
        
        <div className="flex items-center gap-4 mb-8 relative z-10">
           <div className="h-14 w-14 rounded-2xl bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-md border border-slate-300/60 dark:border-slate-600/60 flex items-center justify-center shadow-xl"><Cpu className="w-7 h-7 text-slate-600 dark:text-slate-300 drop-shadow-[0_0_10px_rgba(203,213,225,0.5)]" /></div>
           <div><h2 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white tracking-tight drop-shadow-md">شعبة الإدارة والحاسبة</h2><p className="text-sm font-bold text-slate-400 mt-1">إدارة الموارد، القرطاسية، التعاميم، والبريد الرسمي</p></div>
        </div>

        <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2.5rem] border border-slate-300/60 dark:border-slate-600/60 p-6 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.4)] min-h-[60vh] relative z-10 flex flex-col">
            
            {activeTab === 'home' && (
               <div className="space-y-8 animate-in fade-in duration-300">
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-6 justify-center">
                     <HomeCard id="instructions" title="التعليمات" icon={<BookOpen className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />
                     <HomeCard id="circulars" title="التعاميم" icon={<Megaphone className="w-10 h-10 sm:w-12 sm:h-12 text-amber-400"/>} bg="bg-amber-500/20" borderC="border-amber-500/50" />
                     <HomeCard id="forms" title="ملء المعلومات" icon={<ClipboardList className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                     <HomeCard id="stationery" title="احتياجات القرطاسية" icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />
                     <HomeCard id="mail" title="البريد" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} bg="bg-rose-500/20" borderC="border-rose-500/50" />
                  </div>
               </div>
            )}

            {activeTab === 'instructions' && (
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><BookOpen className="w-5 h-5 text-blue-400"/> الاطلاع على التعليمات</h3>
                     <button onClick={() => setShowInstForm(true)} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-blue-500/30"><Plus className="w-4 h-4"/> إضافة تعليمات</button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     {instructions.length === 0 ? <div className="col-span-full py-10 text-center text-slate-500 font-bold bg-white/40 dark:bg-white/40 dark:bg-[#0a0f1c]/40 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">لا توجد تعليمات مضافة.</div> : instructions.map((item, i) => (
                        <div key={i} className="bg-white/60 dark:bg-white/60 dark:bg-[#0a0f1c]/60 p-5 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-lg relative group">
                           <button onClick={() => handleDelete('admin_instructions', item.id)} className="absolute top-3 left-3 p-1.5 bg-rose-500/20 text-rose-400 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="w-4 h-4"/></button>
                           <h4 className="font-black text-slate-800 dark:text-white mb-2 text-lg">{item.title}</h4>
                           <p className="text-sm text-slate-400 leading-relaxed mb-4">{item.details}</p>
                           <div className="text-[10px] text-slate-500 flex items-center gap-1"><Clock className="w-3 h-3"/> {formatDateSafe(item.timestamp)}</div>
                        </div>
                     ))}
                  </div>
               </div>
            )}

            {activeTab === 'circulars' && (
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Megaphone className="w-5 h-5 text-amber-400"/> الاطلاع على التعاميم</h3>
                     <button onClick={() => setShowCircForm(true)} className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-amber-500/30"><Plus className="w-4 h-4"/> تعميم جديد</button>
                  </div>
                  <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-2xl">
                     <table className="w-full text-right text-sm">
                        <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-amber-400"><tr><th className="p-4 font-black">عنوان التعميم</th><th className="p-4 font-black">الجهة المصدرة</th><th className="p-4 font-black">التاريخ</th><th className="p-4 font-black text-center">إدارة</th></tr></thead>
                        <tbody className="text-slate-200 font-bold divide-y divide-slate-700/50">
                           {circulars.map((circ, i) => (
                              <tr key={i} className="hover:bg-slate-50/50 dark:bg-slate-800/50">
                                 <td className="p-4 text-slate-800 dark:text-white">{circ.title}</td><td className="p-4 text-slate-400">{circ.source}</td><td className="p-4">{circ.date}</td>
                                 <td className="p-4 text-center"><button onClick={() => handleDelete('admin_circulars', circ.id)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4"/></button></td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  </div>
               </div>
            )}

            {activeTab === 'stationery' && (
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><PenTool className="w-5 h-5 text-purple-400"/> طلبات واحتياجات القرطاسية</h3>
                     <button onClick={() => setShowStatForm(true)} className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-purple-500/30"><Plus className="w-4 h-4"/> طلب قرطاسية</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                     {stationery.map((stat, i) => (
                        <div key={i} className="bg-white/60 dark:bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-lg relative group">
                           <button onClick={() => handleDelete('admin_stationery', stat.id)} className="absolute top-2 left-2 p-1.5 text-slate-500 hover:text-rose-400 opacity-0 group-hover:opacity-100"><Trash2 className="w-4 h-4"/></button>
                           <h4 className="font-black text-purple-300 mb-1">{stat.item}</h4>
                           <p className="text-xs text-slate-400 font-bold mb-3">الكمية: <span className="text-slate-800 dark:text-white">{stat.quantity}</span> | بواسطة: {stat.requester}</p>
                           <span className="px-2 py-1 bg-amber-500/20 text-amber-400 text-[10px] font-bold rounded-md border border-amber-500/30">{stat.status}</span>
                        </div>
                     ))}
                  </div>
               </div>
            )}

            {activeTab === 'mail' && (
               <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Mail className="w-5 h-5 text-rose-400"/> البريد الصادر والوارد</h3>
                     <button onClick={() => setShowMailForm(true)} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-rose-500/30"><Plus className="w-4 h-4"/> تسجيل بريد</button>
                  </div>
                  <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-white/60 dark:bg-[#0a0f1c]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-2xl">
                     <table className="w-full text-right text-sm">
                        <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-rose-400"><tr><th className="p-4 font-black">النوع</th><th className="p-4 font-black">الموضوع</th><th className="p-4 font-black">الرقم</th><th className="p-4 font-black">التاريخ</th><th className="p-4 font-black text-center">إدارة</th></tr></thead>
                        <tbody className="text-slate-200 font-bold divide-y divide-slate-700/50">
                           {mail.map((m, i) => (
                              <tr key={i} className="hover:bg-slate-50/50 dark:bg-slate-800/50">
                                 <td className="p-4"><span className={`px-2 py-1 rounded-md text-[10px] ${m.type === 'صادر' ? 'bg-sky-500/20 text-sky-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{m.type}</span></td>
                                 <td className="p-4 text-slate-800 dark:text-white">{m.subject}</td><td className="p-4 text-slate-400">{m.number}</td><td className="p-4">{m.date}</td>
                                 <td className="p-4 text-center"><button onClick={() => handleDelete('admin_mail', m.id)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4"/></button></td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  </div>
               </div>
            )}

            {activeTab === 'forms' && (
               <div className="flex flex-col items-center justify-center flex-1 space-y-6 animate-in fade-in duration-300 py-10">
                  <div className="w-24 h-24 bg-emerald-500/10 rounded-full flex items-center justify-center border border-emerald-500/30 animate-pulse shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                     <ClipboardList className="w-12 h-12 text-emerald-400" />
                  </div>
                  <h3 className="text-2xl font-black text-slate-800 dark:text-white">الاستمارات وملء المعلومات</h3>
                  <p className="text-slate-400 font-bold max-w-md mx-auto text-center">هذا القسم مخصص لجمع البيانات وملء الاستمارات المطلوبة من قبل الموظفين.</p>
                  <button className="px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl shadow-lg shadow-emerald-500/30 transition-all">إنشاء استمارة جديدة</button>
               </div>
            )}

        </div>
      </div>

      <AnimatePresence>
         {showInstForm && (
            <BasicModal title="إضافة تعليمات جديدة" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} onClose={() => setShowInstForm(false)} onSubmit={handleAddInstruction} btnColor="blue">
               <input name="title" required placeholder="عنوان التعليمات" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <textarea name="details" required rows={4} placeholder="تفاصيل ونص التعليمات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
            </BasicModal>
         )}
         {showCircForm && (
            <BasicModal title="إضافة تعميم جديد" icon={<Megaphone className="w-5 h-5 text-amber-400"/>} onClose={() => setShowCircForm(false)} onSubmit={handleAddCircular} btnColor="amber">
               <input name="title" required placeholder="موضوع التعميم" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input name="source" required placeholder="الجهة المصدرة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="date" name="date" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none" />
            </BasicModal>
         )}
         {showStatForm && (
            <BasicModal title="طلب قرطاسية" icon={<PenTool className="w-5 h-5 text-purple-400"/>} onClose={() => setShowStatForm(false)} onSubmit={handleAddStationery} btnColor="purple">
               <input name="item" required placeholder="المادة المطلوبة (مثال: ورق A4، أقلام)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="number" name="qty" required placeholder="الكمية المطلوبة" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
            </BasicModal>
         )}
         {showMailForm && (
            <BasicModal title="تسجيل بريد" icon={<Mail className="w-5 h-5 text-rose-400"/>} onClose={() => setShowMailForm(false)} onSubmit={handleAddMail} btnColor="rose">
               <select name="type" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4">
                  <option value="وارد">بريد وارد</option><option value="صادر">بريد صادر</option>
               </select>
               <input name="subject" required placeholder="موضوع الكتاب" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input name="number" required placeholder="رقم الكتاب" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" />
               <input type="date" name="date" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none" />
            </BasicModal>
         )}
      </AnimatePresence>

    </DashboardLayout>
  );
}

function BasicModal({ title, icon, onClose, onSubmit, children, btnColor }: any) {
   return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
         <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-md overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-white/40 dark:bg-[#0a0f1c]/40"><h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">{icon} {title}</h3><button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
            <form onSubmit={onSubmit} className="p-6">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
                  <button type="button" onClick={onClose} className="px-5 py-2.5 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button>
                  <button type="submit" className={`px-5 py-2.5 bg-${btnColor}-600 text-slate-800 dark:text-white font-black rounded-xl shadow-lg shadow-${btnColor}-500/30 hover:bg-${btnColor}-500 transition-all`}>حفظ البيانات</button>
               </div>
            </form>
         </div>
      </div>
   )
}

function HomeCard({ id, title, icon, bg, borderC }: any) {
  return (
    <Link href={`/departments/admin?tab=${id}`}>
      <div className={`group relative ${bg} backdrop-blur-xl p-5 sm:p-6 rounded-[2rem] border ${borderC} shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_15px_40px_rgba(6,182,212,0.15)] overflow-hidden text-center flex flex-col items-center h-full`}>
         <div className={`absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900`}></div>
         <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className="p-4 rounded-2xl bg-white/80 dark:bg-white/80 dark:bg-[#0a0f1c]/80 border border-slate-200 dark:border-slate-700 shadow-xl group-hover:scale-110 transition-transform duration-300">{icon}</div>
            <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white leading-snug drop-shadow-md">{title}</h3>
         </div>
      </div>
    </Link>
  );
}

export default function AdminPage() {
  return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]" />}><AdminContent /></Suspense>;
}