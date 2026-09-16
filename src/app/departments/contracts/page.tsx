"use client";
import { Send, Mail, PenTool, ClipboardList, BookOpen, Building2, FileSignature, Home, Plus, Trash2, Truck } from 'lucide-react';


import React, { Suspense, useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';

import Link from 'next/link';

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const CONTRACT_STATUSES = ['نافذ', 'قيد التجديد', 'متوقف', 'منتهي'];

function ContractsContent() {
  const { user, loading, profile } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [contracts, setContracts] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);

  useEffect(() => { const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t); const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark'); window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h); }, []);
  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'private_transport_contracts'), orderBy('timestamp', 'desc')), s => setContracts(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setContracts([]));
    const u2 = onSnapshot(query(collection(db, 'private_transport_companies'), orderBy('timestamp', 'desc')), s => setCompanies(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setCompanies([]));
    return () => { u1(); u2(); };
  }, [user]);

  const dbUser = profile || user || {};
  const isAdmin = dbUser?.role === 'admin' || dbUser?.uid === 'master';
  const canEdit = isAdmin || dbUser?.permissions?.['contracts_contracts'] === 'edit'; // Using generic edit check for now, can be specific later

  const canViewTab = (key: string) => {
    if (isAdmin) return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };
  if (loading || !user) return null;

  const addContract = async (e: any) => {
    e.preventDefault(); const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_contracts'), {
      companyName: f.companyName.value, contractNo: f.contractNo.value, contractSubject: f.contractSubject.value, startDate: f.startDate.value, endDate: f.endDate.value,
      governorate: f.governorate.value, vehiclesCount: num(f.vehiclesCount.value), contractValue: num(f.contractValue.value), status: f.status.value, notes: f.notes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    }); f.reset();
  };
  const addCompany = async (e: any) => {
    e.preventDefault(); const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_companies'), {
      companyName: f.companyName.value, ownerName: f.ownerName.value, phone: f.phone.value, governorate: f.governorate.value, vehiclesCount: num(f.vehiclesCount.value), notes: f.notes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    }); f.reset();
  };

  const card = `rounded-[2rem] border shadow-xl ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60 text-white' : 'bg-white/90 border-slate-200 text-slate-900'}`;
  const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`;

  return <DashboardLayout><div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
    <div className="flex items-center gap-4 relative z-10"><div className="h-14 w-14 rounded-2xl bg-purple-500/20 border border-purple-500/50 flex items-center justify-center"><FileSignature className="w-7 h-7 text-purple-400" /></div><div><h2 className="text-3xl font-black text-slate-800 dark:text-white drop-shadow-md">شعبة متابعة عقود الشركات الناقلة الأهلية</h2><p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">متابعة الشركات، العقود، تواريخ النفاذ والانتهاء، والملاحظات.</p></div></div>
    <div className={`${card} p-6 sm:p-8 relative z-10 min-h-[60vh]`}>
      {activeTab === 'home' && <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {canViewTab('contracts_contracts') && <HomeCard href="/departments/contracts?tab=contracts" icon={<FileSignature className="w-10 h-10 text-purple-400"/>} title="ملفات العقود" desc="إضافة ومتابعة عقود الشركات الناقلة الأهلية وتواريخها وحالتها." />}
        {canViewTab('contracts_companies') && <HomeCard href="/departments/contracts?tab=companies" icon={<Truck className="w-10 h-10 text-amber-400"/>} title="الشركات الناقلة" desc="قاعدة بيانات الشركات، المحافظات، عدد العجلات، ومعلومات الاتصال." />}
        <div className="p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50"><p className="text-slate-500 dark:text-slate-400 font-bold text-sm">العقود النافذة</p><p className="text-5xl font-black text-purple-400 mt-4">{contracts.filter(c=>c.status==='نافذ').length}</p><p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">من أصل {contracts.length} عقد</p></div>
      
        <HomeCard href="/departments/contracts?tab=incoming_mail" icon={<Mail className="w-10 h-10 text-rose-400"/>} title="البريد الوارد" desc="البريد المحول للشعبة" />
        <HomeCard href="/departments/contracts?tab=outgoing_mail" icon={<Send className="w-10 h-10 text-sky-400"/>} title="البريد الصادر" desc="إنشاء بريد صادر جديد" />
        <HomeCard href="/departments/contracts?tab=stationery" icon={<PenTool className="w-10 h-10 text-purple-400"/>} title="احتياجات القرطاسية" desc="طلبات وتجهيز القرطاسية للشعبة" />
        <HomeCard href="/departments/contracts?tab=forms" icon={<ClipboardList className="w-10 h-10 text-emerald-400"/>} title="ملء المعلومات" desc="استمارات وطلبات المعلومات من الإدارة" />
        <HomeCard href="/departments/contracts?tab=instructions_circulars" icon={<BookOpen className="w-10 h-10 text-blue-400"/>} title="التعليمات والتعاميم" desc="التعاميم والتعليمات الواردة من الإدارة" />
</div>}
      {activeTab === 'contracts' && canViewTab('contracts_contracts') && <div className="space-y-6"><div className="border-b border-slate-200/50 dark:border-slate-700/50 pb-4"><h3 className="text-xl font-black flex items-center gap-2"><FileSignature className="w-5 h-5 text-purple-400"/> ملفات العقود</h3></div>
        {canEdit && <form onSubmit={addContract} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white/40 dark:bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
          <input name="companyName" required placeholder="اسم الشركة الناقلة" className={input}/><input name="contractNo" required placeholder="رقم العقد" className={input}/><input name="contractSubject" placeholder="موضوع العقد" className={input}/><input name="governorate" placeholder="المحافظة" className={input}/>
          <input name="startDate" type="date" required className={input}/><input name="endDate" type="date" required className={input}/><input name="vehiclesCount" type="number" placeholder="عدد العجلات" className={input}/><input name="contractValue" type="number" placeholder="قيمة العقد" className={input}/>
          <select name="status" className={input}>{CONTRACT_STATUSES.map(s=><option key={s}>{s}</option>)}</select><input name="notes" placeholder="ملاحظات" className={`${input} md:col-span-2`}/><button className="rounded-xl bg-purple-600 text-white font-black flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ العقد</button>
        </form>}
        <DataTable rows={contracts} columns={[['companyName','الشركة'],['contractNo','رقم العقد'],['contractSubject','الموضوع'],['governorate','المحافظة'],['startDate','البداية'],['endDate','النهاية'],['vehiclesCount','العجلات'],['contractValue','القيمة'],['status','الحالة'],['notes','ملاحظات']]} collectionName="private_transport_contracts" canEdit={canEdit}/>
      </div>}
      {activeTab === 'companies' && canViewTab('contracts_companies') && <div className="space-y-6"><div className="border-b border-slate-200/50 dark:border-slate-700/50 pb-4"><h3 className="text-xl font-black flex items-center gap-2"><Building2 className="w-5 h-5 text-amber-400"/> الشركات الناقلة</h3></div>
        {canEdit && <form onSubmit={addCompany} className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white/40 dark:bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
          <input name="companyName" required placeholder="اسم الشركة" className={input}/><input name="ownerName" placeholder="اسم المدير / المخول" className={input}/><input name="phone" placeholder="رقم الهاتف" className={input}/><input name="governorate" placeholder="المحافظة" className={input}/><input name="vehiclesCount" type="number" placeholder="عدد العجلات" className={input}/><input name="notes" placeholder="ملاحظات" className={input}/><button className="md:col-span-3 rounded-xl bg-amber-600 text-white font-black py-2 flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ الشركة</button>
        </form>}
        <DataTable rows={companies} columns={[['companyName','الشركة'],['ownerName','المدير/المخول'],['phone','الهاتف'],['governorate','المحافظة'],['vehiclesCount','عدد العجلات'],['notes','ملاحظات']]} collectionName="private_transport_companies" canEdit={canEdit}/>
      </div>}
    </div>
  </div></DashboardLayout>;
}

function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="block p-6 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 hover:border-purple-500/50 transition-all"><div className="mb-4">{icon}</div><h3 className="font-black text-slate-800 dark:text-white text-lg mb-2">{title}</h3><p className="text-sm text-slate-500 dark:text-slate-400 font-bold leading-relaxed">{desc}</p></Link>; }
function DataTable({ rows, columns, collectionName, canEdit }: any) { return <div className="overflow-x-auto rounded-2xl border border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a0f1c]/50"><table className="w-full text-sm text-right"><thead className="bg-slate-50/80 dark:bg-slate-800/80 text-purple-700 dark:text-purple-300"><tr>{columns.map((c:any)=><th key={c[0]} className="p-3 font-black whitespace-nowrap">{c[1]}</th>)}<th className="p-3 font-black">التاريخ</th>{canEdit && <th className="p-3 font-black">حذف</th>}</tr></thead><tbody>{rows.length===0?<tr><td colSpan={columns.length+2} className="p-8 text-center text-slate-500 font-bold">لا توجد بيانات.</td></tr>:rows.map((r:any)=><tr key={r.id} className="border-t border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50/30 dark:bg-slate-800/30">{columns.map((c:any)=><td key={c[0]} className="p-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{r[c[0]] ?? '-'}</td>)}<td className="p-3 text-slate-500 dark:text-slate-400 font-bold whitespace-nowrap">{fmt(r.timestamp)}</td>{canEdit && <td className="p-3"><button onClick={()=>{ if(confirm('حذف السجل؟')) deleteDoc(doc(db, collectionName, r.id)); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400"><Trash2 className="w-4 h-4"/></button></td>}</tr>)}</tbody></table></div>; }

export default function ContractsPage() { return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]"/>}><ContractsContent /></Suspense>; }
