"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { BarChart3, ClipboardCheck, Download, Home, Plus, Trash2, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import BranchMailbox from '@/components/BranchMailbox';

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const scoreLevel = (score: number) => score >= 90 ? 'ممتاز' : score >= 80 ? 'جيد جداً' : score >= 70 ? 'جيد' : score >= 60 ? 'متوسط' : 'يحتاج متابعة';
const csvEscape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function PerformanceContent() {
  const { user, loading, profile } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [spssRows, setSpssRows] = useState<any[]>([]);
  const [qualityRows, setQualityRows] = useState<any[]>([]);

  useEffect(() => { const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t); const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark'); window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h); }, []);
  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'performance_spss_files'), orderBy('timestamp', 'desc')), s => setSpssRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setSpssRows([]));
    const u2 = onSnapshot(query(collection(db, 'performance_quality_evaluations'), orderBy('timestamp', 'desc')), s => setQualityRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setQualityRows([]));
    return () => { u1(); u2(); };
  }, [user]);

  const isAdmin = profile?.role === 'admin' || profile?.uid === 'master';
  const canEdit = isAdmin || profile?.permissions?.performance_spss === 'edit';
  const avgQuality = useMemo(() => qualityRows.length ? Math.round(qualityRows.reduce((a, r) => a + num(r.score), 0) / qualityRows.length) : 0, [qualityRows]);
  if (loading || !user) return null;

  const addSpss = async (e: any) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'performance_spss_files'), {
      fileName: f.fileName.value, variableName: f.variableName.value, variableLabel: f.variableLabel.value,
      department: f.department.value, month: f.month.value, sampleSize: num(f.sampleSize.value), mean: num(f.mean.value), stdDev: num(f.stdDev.value), score: num(f.score.value), notes: f.notes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    });
    f.reset();
  };

  const addQuality = async (e: any) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'performance_quality_evaluations'), {
      indicator: f.indicator.value, department: f.department.value, month: f.month.value,
      target: num(f.target.value), achieved: num(f.achieved.value), weight: num(f.weight.value), score: num(f.score.value), qualityNotes: f.qualityNotes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    });
    f.reset();
  };

  const exportSpssCsv = () => {
    const headers = ['fileName','variableName','variableLabel','department','month','sampleSize','mean','stdDev','score','level','notes'];
    const lines = [headers.join(',')].concat(spssRows.map(r => [r.fileName,r.variableName,r.variableLabel,r.department,r.month,r.sampleSize,r.mean,r.stdDev,r.score,scoreLevel(num(r.score)),r.notes].map(csvEscape).join(',')));
    const blob = new Blob([`\ufeff${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'performance-spss-data.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const card = `rounded-[2rem] border shadow-xl bg-white/90 border-slate-200 text-slate-900 dark:bg-slate-800/60 dark:border-slate-600/60 dark:text-white`;
  const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-white/80 dark:dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-white`;

  return <DashboardLayout>
    <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
      <div className="flex items-center gap-4 relative z-10"><div className="h-14 w-14 rounded-2xl bg-yellow-500/20 border border-yellow-500/50 flex items-center justify-center"><TrendingUp className="w-7 h-7 text-yellow-400" /></div><div><h2 className="text-3xl font-black text-white">وحدة تقييم الأداء</h2><p className="text-sm font-bold text-slate-400 mt-1">ملفات SPSS وتقييم الأداء والجودة</p></div></div>
      <div className={`${card} p-6 sm:p-8 relative z-10 min-h-[60vh]`}>
        {activeTab === 'home' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <HomeCard href="/departments/performance?tab=spss" icon={<BarChart3 className="w-10 h-10 text-cyan-400"/>} title="ملف SPSS" desc="إدخال متغيرات ونتائج إحصائية قابلة للتصدير CSV واستيرادها في SPSS." />
              <HomeCard href="/departments/performance?tab=quality" icon={<ClipboardCheck className="w-10 h-10 text-emerald-400"/>} title="تقييم الأداء والجودة" desc="مؤشرات، أهداف، تحقق، وزن، درجة وتقييم نوعي." />
              <div className="p-5 rounded-2xl bg-white/50 dark:bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50"><p className="text-slate-500 dark:text-slate-400 font-bold text-sm">معدل الجودة العام</p><p className="text-5xl font-black text-yellow-400 mt-4">{avgQuality}%</p><p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">{scoreLevel(avgQuality)}</p></div>
            </div>
            <div className="mt-8">
              <BranchMailbox departmentName="وحدة تقييم الأداء" theme={theme} />
            </div>
          </div>
        )}

        {activeTab === 'spss' && <div className="space-y-6">
          <div className="flex flex-wrap justify-between gap-3 items-center border-b border-slate-200/50 dark:border-slate-700/50 pb-4"><h3 className="text-xl font-black flex items-center gap-2"><BarChart3 className="w-5 h-5 text-cyan-400"/> ملف SPSS</h3><button onClick={exportSpssCsv} className="px-4 py-2 rounded-xl bg-cyan-600 text-white font-black text-sm flex gap-2 items-center"><Download className="w-4 h-4"/> تصدير CSV لـ SPSS</button></div>
          {canEdit && <form onSubmit={addSpss} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white/40 dark:bg-white/40 dark:bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
            <input name="fileName" required placeholder="اسم ملف SPSS" className={input}/><input name="variableName" required placeholder="اسم المتغير بالإنكليزي" className={input}/><input name="variableLabel" required placeholder="وصف المتغير" className={input}/><input name="department" required placeholder="الشعبة / الوحدة" className={input}/>
            <input name="month" type="month" required className={input}/><input name="sampleSize" type="number" placeholder="حجم العينة" className={input}/><input name="mean" type="number" step="any" placeholder="Mean" className={input}/><input name="stdDev" type="number" step="any" placeholder="Std. Deviation" className={input}/>
            <input name="score" type="number" step="any" placeholder="الدرجة %" className={input}/><input name="notes" placeholder="ملاحظات" className={`${input} md:col-span-2`}/><button className="rounded-xl bg-cyan-600 text-white font-black flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ</button>
          </form>}
          <DataTable rows={spssRows} columns={[['fileName','اسم الملف'],['variableName','المتغير'],['variableLabel','الوصف'],['department','الشعبة'],['month','الشهر'],['sampleSize','العينة'],['mean','Mean'],['stdDev','StdDev'],['score','الدرجة']]} collectionName="performance_spss_files" canEdit={canEdit}/>
        </div>}

        {activeTab === 'quality' && <div className="space-y-6">
          <div className="border-b border-slate-200/50 dark:border-slate-700/50 pb-4"><h3 className="text-xl font-black flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-emerald-400"/> تقييم الأداء والجودة</h3></div>
          {canEdit && <form onSubmit={addQuality} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white/40 dark:bg-white/40 dark:bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
            <input name="indicator" required placeholder="اسم المؤشر" className={input}/><input name="department" required placeholder="الشعبة / الوحدة" className={input}/><input name="month" type="month" required className={input}/><input name="target" type="number" step="any" placeholder="المستهدف" className={input}/>
            <input name="achieved" type="number" step="any" placeholder="المتحقق" className={input}/><input name="weight" type="number" step="any" placeholder="الوزن" className={input}/><input name="score" type="number" step="any" placeholder="الدرجة %" className={input}/><input name="qualityNotes" placeholder="ملاحظات الجودة" className={input}/>
            <button className="md:col-span-4 rounded-xl bg-emerald-600 text-white font-black py-2 flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ تقييم الأداء والجودة</button>
          </form>}
          <DataTable rows={qualityRows} columns={[['indicator','المؤشر'],['department','الشعبة'],['month','الشهر'],['target','المستهدف'],['achieved','المتحقق'],['weight','الوزن'],['score','الدرجة'],['qualityNotes','ملاحظات']]} collectionName="performance_quality_evaluations" canEdit={canEdit}/>
        </div>}
      </div>
    </div>
  </DashboardLayout>;
}

function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="block p-6 rounded-2xl bg-white/50 dark:bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 hover:border-cyan-500/50 transition-all"><div className="mb-4">{icon}</div><h3 className="font-black text-slate-800 dark:text-white text-lg mb-2">{title}</h3><p className="text-sm text-slate-500 dark:text-slate-400 font-bold leading-relaxed">{desc}</p></Link>; }
function DataTable({ rows, columns, collectionName, canEdit }: any) { return <div className="overflow-x-auto rounded-2xl border border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-white/50 dark:bg-[#0a0f1c]/50"><table className="w-full text-sm text-right"><thead className="bg-slate-50/80 dark:bg-slate-800/80 text-cyan-300"><tr>{columns.map((c:any)=><th key={c[0]} className="p-3 font-black whitespace-nowrap">{c[1]}</th>)}<th className="p-3 font-black">التقييم</th><th className="p-3 font-black">التاريخ</th>{canEdit && <th className="p-3 font-black">حذف</th>}</tr></thead><tbody>{rows.length===0?<tr><td colSpan={columns.length+3} className="p-8 text-center text-slate-500 font-bold">لا توجد بيانات.</td></tr>:rows.map((r:any)=><tr key={r.id} className="border-t border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50/30 dark:bg-slate-800/30">{columns.map((c:any)=><td key={c[0]} className="p-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{r[c[0]] ?? '-'}</td>)}<td className="p-3 font-black text-yellow-400">{scoreLevel(num(r.score))}</td><td className="p-3 text-slate-500 dark:text-slate-400 font-bold whitespace-nowrap">{fmt(r.timestamp)}</td>{canEdit && <td className="p-3"><button onClick={()=>{ if(confirm('حذف السجل؟')) deleteDoc(doc(db, collectionName, r.id)); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400"><Trash2 className="w-4 h-4"/></button></td>}</tr>)}</tbody></table></div>; }

export default function PerformancePage() { return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]"/>}><PerformanceContent /></Suspense>; }