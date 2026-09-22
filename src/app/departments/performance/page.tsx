"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { BarChart3, ClipboardCheck, Download, Home, Plus, Trash2, TrendingUp, Users, UserPlus, FolderOpen, Award, FileBadge, GraduationCap, X, CheckCircle, UploadCloud, Send, Mail, PenTool, ClipboardList, BookOpen, Network, Table2 } from 'lucide-react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import CommitteesManager from '@/components/CommitteesManager';
import OrgChart from '@/components/OrgChart';
import StaffTable from '@/components/StaffTable';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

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
  const [employeesRows, setEmployeesRows] = useState<any[]>([]);

  useEffect(() => { const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t); const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark'); window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h); }, []);
  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'performance_spss_files'), orderBy('timestamp', 'desc')), s => setSpssRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setSpssRows([]));
    const u2 = onSnapshot(query(collection(db, 'performance_quality_evaluations'), orderBy('timestamp', 'desc')), s => setQualityRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setQualityRows([]));
    const u3 = onSnapshot(query(collection(db, 'performance_employees'), orderBy('timestamp', 'desc')), s => setEmployeesRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setEmployeesRows([]));
    return () => { u1(); u2(); u3(); };
  }, [user]);

  const isAdmin = profile?.role === 'admin';
  const canEdit = isAdmin || profile?.permissions?.performance_spss === 'edit';
  const canViewTab = (key: string) => {
    if (isAdmin) return true;
    const p = profile?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };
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
  const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-white`;

  return <DashboardLayout>
    <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
      <div className="flex items-center gap-4 relative z-10"><div className="h-14 w-14 rounded-2xl bg-yellow-500/20 border border-yellow-500/50 flex items-center justify-center"><TrendingUp className="w-7 h-7 text-yellow-400" /></div><div><h2 className="text-3xl font-black text-slate-800 dark:text-white drop-shadow-md">وحدة تقييم الأداء</h2><p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">ملفات SPSS وتقييم الأداء والجودة</p></div></div>
      <div className={`${card} p-6 sm:p-8 relative z-10 min-h-[60vh]`}>
        {activeTab === 'home' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <HomeCard href="/departments/performance?tab=employees" icon={<Users className="w-10 h-10 text-indigo-400"/>} title="إدارة الموظفين" desc="بيانات الموظفين، اللجان، الدورات، المستمسكات، وتقييم الأداء الفردي." />
              <HomeCard href="/departments/performance?tab=spss" icon={<BarChart3 className="w-10 h-10 text-cyan-400"/>} title="ملف SPSS" desc="إدخال متغيرات ونتائج إحصائية قابلة للتصدير CSV واستيرادها في SPSS." />
              <HomeCard href="/departments/performance?tab=quality" icon={<ClipboardCheck className="w-10 h-10 text-emerald-400"/>} title="تقييم الأداء والجودة" desc="مؤشرات، أهداف، تحقق، وزن، درجة وتقييم نوعي." />
              {canViewTab('performance_stationery') && <HomeCard href="/departments/performance?tab=stationery" icon={<PenTool className="w-10 h-10 text-rose-400"/>} title="طلب قرطاسية" desc="تقديم طلبات احتياج القرطاسية والمستلزمات." />}
              {canViewTab('performance_forms') && <HomeCard href="/departments/performance?tab=forms" icon={<ClipboardList className="w-10 h-10 text-fuchsia-400"/>} title="ملء معلومات (إحصائيات)" desc="إدخال وتحديث البيانات الإحصائية المطلوبة." />}
              {canViewTab('performance_instructions_circulars') && <HomeCard href="/departments/performance?tab=instructions_circulars" icon={<BookOpen className="w-10 h-10 text-cyan-400"/>} title="التعليمات والضوابط" desc="استعراض وتأكيد قراءة التعليمات والضوابط المعممة." />}
              
              {canViewTab('performance_incoming_mail') && <HomeCard href="/departments/performance?tab=incoming_mail" icon={<Mail className="w-10 h-10 text-rose-400"/>} title="البريد الوارد" desc="البريد المحول للشعبة" />}
              {canViewTab('performance_outgoing_mail') && <HomeCard href="/departments/performance?tab=outgoing_mail" icon={<Send className="w-10 h-10 text-sky-400"/>} title="البريد الصادر" desc="إنشاء بريد صادر جديد" />}
              <HomeCard href="/departments/performance?tab=committees" icon={<Users className="w-10 h-10 text-teal-400"/>} title="الموقف الشهري للجان" desc="متابعة وتحديث مواقف اللجان وتقاريرها الدورية." />
              <HomeCard href="/departments/performance?tab=org_chart" icon={<Network className="w-10 h-10 text-violet-400"/>} title="هيكلية القسم" desc="مخطط هيكلية قسم التنسيق والمتابعة المركزي والشعب والوحدات." />
              <HomeCard href="/departments/performance?tab=staff_directory" icon={<Table2 className="w-10 h-10 text-orange-400"/>} title="جدول ملاك ومنتسبي القسم" desc="جدول بأسماء جميع منتسبي قسم التنسيق والمتابعة المركزي وعناوينهم." />
              <div className="p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50"><p className="text-slate-500 dark:text-slate-400 font-bold text-sm">معدل الجودة العام</p><p className="text-5xl font-black text-yellow-500 dark:text-yellow-400 mt-4">{avgQuality}%</p><p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">{scoreLevel(avgQuality)}</p></div>
            </div>
          </div>
        )}

        {activeTab === 'spss' && <div className="space-y-6">
          <div className="flex flex-wrap justify-between gap-3 items-center border-b border-slate-200/50 dark:border-slate-700/50 pb-4"><h3 className="text-xl font-black flex items-center gap-2"><BarChart3 className="w-5 h-5 text-cyan-400"/> ملف SPSS</h3><button onClick={exportSpssCsv} className="px-4 py-2 rounded-xl bg-cyan-600 text-white font-black text-sm flex gap-2 items-center"><Download className="w-4 h-4"/> تصدير CSV لـ SPSS</button></div>
          {canEdit && <form onSubmit={addSpss} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white/40 dark:bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
            <input name="fileName" required placeholder="اسم ملف SPSS" className={input}/><input name="variableName" required placeholder="اسم المتغير بالإنكليزي" className={input}/><input name="variableLabel" required placeholder="وصف المتغير" className={input}/><input name="department" required placeholder="الشعبة / الوحدة" className={input}/>
            <input name="month" type="month" required className={input}/><input name="sampleSize" type="number" placeholder="حجم العينة" className={input}/><input name="mean" type="number" step="any" placeholder="Mean" className={input}/><input name="stdDev" type="number" step="any" placeholder="Std. Deviation" className={input}/>
            <input name="score" type="number" step="any" placeholder="الدرجة %" className={input}/><input name="notes" placeholder="ملاحظات" className={`${input} md:col-span-2`}/><button className="rounded-xl bg-cyan-600 text-white font-black flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ</button>
          </form>}
          <DataTable rows={spssRows} columns={[['fileName','اسم الملف'],['variableName','المتغير'],['variableLabel','الوصف'],['department','الشعبة'],['month','الشهر'],['sampleSize','العينة'],['mean','Mean'],['stdDev','StdDev'],['score','الدرجة']]} collectionName="performance_spss_files" canEdit={canEdit}/>
        </div>}

        {activeTab === 'quality' && <div className="space-y-6">
          <div className="border-b border-slate-200/50 dark:border-slate-700/50 pb-4"><h3 className="text-xl font-black flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-emerald-400"/> تقييم الأداء والجودة</h3></div>
          {canEdit && <form onSubmit={addQuality} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white/40 dark:bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">
            <input name="indicator" required placeholder="اسم المؤشر" className={input}/><input name="department" required placeholder="الشعبة / الوحدة" className={input}/><input name="month" type="month" required className={input}/><input name="target" type="number" step="any" placeholder="المستهدف" className={input}/>
            <input name="achieved" type="number" step="any" placeholder="المتحقق" className={input}/><input name="weight" type="number" step="any" placeholder="الوزن" className={input}/><input name="score" type="number" step="any" placeholder="الدرجة %" className={input}/><input name="qualityNotes" placeholder="ملاحظات الجودة" className={input}/>
            <button className="md:col-span-4 rounded-xl bg-emerald-600 text-white font-black py-2 flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ تقييم الأداء والجودة</button>
          </form>}
          <DataTable rows={qualityRows} columns={[['indicator','المؤشر'],['department','الشعبة'],['month','الشهر'],['target','المستهدف'],['achieved','المتحقق'],['weight','الوزن'],['score','الدرجة'],['qualityNotes','ملاحظات']]} collectionName="performance_quality_evaluations" canEdit={canEdit}/>
        </div>}

        {activeTab === 'employees' && (
          <EmployeesTab employees={employeesRows} canEdit={canEdit} user={user} profile={profile} />
        )}

        {activeTab === 'committees' && (
          <div className="animate-in fade-in duration-300">
            <CommitteesManager user={user} profile={profile} canEdit={canEdit} />
          </div>
        )}

        {activeTab === 'incoming_mail' && canViewTab('performance_incoming_mail') && (
          <div className="space-y-6">
            <h2 className="text-2xl font-black text-indigo-900 dark:text-indigo-100 flex items-center gap-3">
              <Mail className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
              البريد الوارد
            </h2>
            <BranchMailSystem departmentName="وحدة تقييم الأداء" mode="incoming" />
          </div>
        )}

        {activeTab === 'org_chart' && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-6">
              <Network className="w-8 h-8 text-violet-600 dark:text-violet-400" />
              <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                مخطط هيكلية قسم التنسيق والمتابعة المركزي
              </h2>
            </div>
            <OrgChart />
          </div>
        )}

        {activeTab === 'staff_directory' && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-6">
              <Table2 className="w-8 h-8 text-orange-600 dark:text-orange-400" />
              <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                جدول ملاك ومنتسبي وعقود القسم
              </h2>
            </div>
            <StaffTable />
          </div>
        )}
      </div>
    </div>
  </DashboardLayout>;
}

function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="group p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:-translate-y-1 transition-all"><div className="mb-4 group-hover:scale-110 transition-transform">{icon}</div><h3 className="text-lg font-black mb-2">{title}</h3><p className="text-xs text-slate-500 font-bold leading-relaxed">{desc}</p></Link>; }
function DataTable({ rows, columns, collectionName, canEdit }: any) { return <div className="overflow-x-auto rounded-2xl border border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a0f1c]/50"><table className="w-full text-sm text-right"><thead className="bg-slate-50/80 dark:bg-slate-800/80 text-cyan-700 dark:text-cyan-300"><tr>{columns.map((c:any)=><th key={c[0]} className="p-3 font-black whitespace-nowrap">{c[1]}</th>)}<th className="p-3 font-black">التقييم</th><th className="p-3 font-black">التاريخ</th>{canEdit && <th className="p-3 font-black">حذف</th>}</tr></thead><tbody>{rows.length===0?<tr><td colSpan={columns.length+3} className="p-8 text-center text-slate-500 font-bold">لا توجد بيانات.</td></tr>:rows.map((r:any)=><tr key={r.id} className="border-t border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50/30 dark:bg-slate-800/30">{columns.map((c:any)=><td key={c[0]} className="p-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{r[c[0]] ?? '-'}</td>)}<td className="p-3 font-black text-yellow-500 dark:text-yellow-400">{scoreLevel(num(r.score))}</td><td className="p-3 text-slate-500 dark:text-slate-400 font-bold whitespace-nowrap">{fmt(r.timestamp)}</td>{canEdit && <td className="p-3"><button onClick={()=>{ globalShowConfirm('حذف السجل؟', async () => { deleteDoc(doc(db, collectionName, r.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400"><Trash2 className="w-4 h-4"/></button></td>}</tr>)}</tbody></table></div>; }

function EmployeesTab({ employees, canEdit, user, profile }: any) {
    const [selectedEmp, setSelectedEmp] = useState<any>(null);
    const [showForm, setShowForm] = useState(false);

    const handleAdd = async (e: any) => {
        e.preventDefault();
        const f = e.currentTarget;
        try {
            await addDoc(collection(db, 'performance_employees'), {
                name: f.empName.value,
                title: f.title.value,
                education: f.education.value,
                birthDate: f.birthDate.value,
                joinDate: f.joinDate.value,
                committees: '',
                courses: '',
                documents: [],
                evaluations: [],
                timestamp: serverTimestamp(),
                createdBy: user.uid
            });
            setShowForm(false);
        } catch (err) { globalShowAlert('خطأ في الإضافة'); }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center border-b border-slate-200/50 dark:border-slate-700/50 pb-4">
                <h3 className="text-xl font-black flex items-center gap-2 text-indigo-600 dark:text-indigo-400"><Users className="w-6 h-6"/> إدارة الموظفين</h3>
                {canEdit && (
                    <button onClick={() => setShowForm(true)} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm flex gap-2 items-center transition-all shadow-lg shadow-indigo-500/20">
                        <UserPlus className="w-4 h-4"/> إضافة موظف
                    </button>
                )}
            </div>

            {showForm && (
                <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-indigo-50/50 dark:bg-indigo-900/10 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/30">
                    <input name="empName" required placeholder="الاسم الرباعي واللقب" className="w-full rounded-xl px-4 py-3 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" />
                    <input name="title" required placeholder="العنوان الوظيفي" className="w-full rounded-xl px-4 py-3 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" />
                    <input name="education" required placeholder="التحصيل الدراسي" className="w-full rounded-xl px-4 py-3 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" />
                    <div><label className="text-xs font-bold text-slate-500 block mb-1">التولد</label><input name="birthDate" type="date" required className="w-full rounded-xl px-4 py-3 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" /></div>
                    <div><label className="text-xs font-bold text-slate-500 block mb-1">تاريخ المباشرة</label><input name="joinDate" type="date" required className="w-full rounded-xl px-4 py-3 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" /></div>
                    <div className="flex items-end gap-2">
                        <button type="submit" className="flex-1 py-3 rounded-xl bg-indigo-600 text-white font-black flex items-center justify-center gap-2"><Plus className="w-4 h-4"/> حفظ</button>
                        <button type="button" onClick={() => setShowForm(false)} className="px-4 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">إلغاء</button>
                    </div>
                </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {employees.map((emp: any) => {
                    const avgEval = emp.evaluations && emp.evaluations.length > 0 ? Math.round(emp.evaluations.reduce((a:number, e:any) => a + Number(e.score), 0) / emp.evaluations.length) : 0;
                    return (
                        <div key={emp.id} onClick={() => setSelectedEmp(emp)} className="cursor-pointer group bg-white/60 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-sm hover:shadow-lg transition-all flex flex-col items-center text-center">
                            <div className="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                                <Users className="w-8 h-8 text-indigo-500 dark:text-indigo-400"/>
                            </div>
                            <h4 className="font-black text-slate-800 dark:text-white text-lg">{emp.name}</h4>
                            <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">{emp.title}</p>
                            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700/50 w-full flex justify-between items-center text-xs font-bold text-slate-500">
                                <span><Award className="w-4 h-4 inline-block mr-1 text-emerald-500"/> التقييم: {avgEval ? `${avgEval}%` : 'لا يوجد'}</span>
                                <span><FolderOpen className="w-4 h-4 inline-block mr-1 text-amber-500"/> {emp.documents?.length || 0} مستمسك</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {selectedEmp && (
                <EmployeeDetailsModal 
                    emp={selectedEmp} 
                    onClose={() => setSelectedEmp(null)} 
                    canEdit={canEdit} 
                    user={user}
                />
            )}
        </div>
    );
}

function EmployeeDetailsModal({ emp, onClose, canEdit, user }: any) {
    const [activeTab, setActiveTab] = useState('info');
    const [committees, setCommittees] = useState(emp.committees || '');
    const [courses, setCourses] = useState(emp.courses || '');
    const [evalScore, setEvalScore] = useState('');
    const [evalNote, setEvalNote] = useState('');
    
    const handleUpdate = async (field: string, value: any) => {
        try {
            await updateDoc(doc(db, 'performance_employees', emp.id), { [field]: value });
        } catch (err) { globalShowAlert('خطأ في التحديث'); }
    };

    const handleAddEvaluation = async (e: any) => {
        e.preventDefault();
        const newEval = { date: new Date().toISOString(), score: evalScore, note: evalNote, by: user.uid };
        await handleUpdate('evaluations', [...(emp.evaluations || []), newEval]);
        setEvalScore(''); setEvalNote('');
    };

    const handleFileUpload = async (e: any) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev: any) => {
            const newDoc = { name: file.name, url: ev.target.result, date: new Date().toISOString() };
            await handleUpdate('documents', [...(emp.documents || []), newDoc]);
        };
        reader.readAsDataURL(file);
    };

    const handleDeleteDoc = async (idx: number) => {
        if(window.confirm('حذف المستمسك؟')) {
            const newDocs = [...emp.documents];
            newDocs.splice(idx, 1);
            await handleUpdate('documents', newDocs);
        }
    };

    const handleDeleteEmp = async () => {
        if(window.confirm('هل أنت متأكد من حذف الموظف نهائياً؟')) {
            await deleteDoc(doc(db, 'performance_employees', emp.id));
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-slate-50 dark:bg-slate-900 w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col border border-slate-300 dark:border-slate-700 shadow-2xl">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-800">
                    <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center"><Users className="w-5 h-5 text-indigo-500"/></div>
                        {emp.name}
                    </h3>
                    <button onClick={onClose} className="p-2 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-900/30 rounded-xl transition-all text-slate-500"><X className="w-6 h-6"/></button>
                </div>
                
                <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
                    <div className="w-full md:w-48 bg-white dark:bg-slate-800 border-l border-slate-200 dark:border-slate-800 flex flex-row md:flex-col overflow-x-auto">
                        <button onClick={() => setActiveTab('info')} className={`p-4 text-sm font-black text-right border-b md:border-b-0 border-l md:border-l-0 whitespace-nowrap ${activeTab === 'info' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 md:border-b-0 md:border-r-4 border-indigo-600' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>البيانات الأساسية</button>
                        <button onClick={() => setActiveTab('committees')} className={`p-4 text-sm font-black text-right border-b md:border-b-0 border-l md:border-l-0 whitespace-nowrap ${activeTab === 'committees' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 md:border-b-0 md:border-r-4 border-indigo-600' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>اللجان</button>
                        <button onClick={() => setActiveTab('courses')} className={`p-4 text-sm font-black text-right border-b md:border-b-0 border-l md:border-l-0 whitespace-nowrap ${activeTab === 'courses' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 md:border-b-0 md:border-r-4 border-indigo-600' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>الدورات التدريبية</button>
                        <button onClick={() => setActiveTab('docs')} className={`p-4 text-sm font-black text-right border-b md:border-b-0 border-l md:border-l-0 whitespace-nowrap ${activeTab === 'docs' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 md:border-b-0 md:border-r-4 border-indigo-600' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>المستمسكات</button>
                        <button onClick={() => setActiveTab('eval')} className={`p-4 text-sm font-black text-right border-b md:border-b-0 border-l md:border-l-0 whitespace-nowrap ${activeTab === 'eval' ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 border-b-2 md:border-b-0 md:border-r-4 border-indigo-600' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}>سجل التقييم</button>
                    </div>

                    <div className="flex-1 p-6 overflow-y-auto custom-scrollbar">
                        {activeTab === 'info' && (
                            <div className="space-y-6">
                                <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2"><FileBadge className="w-5 h-5 text-indigo-500"/> البيانات الوظيفية</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs font-bold text-slate-500 mb-1">الاسم الكامل</p><p className="font-black">{emp.name}</p>
                                    </div>
                                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs font-bold text-slate-500 mb-1">العنوان الوظيفي</p><p className="font-black">{emp.title}</p>
                                    </div>
                                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs font-bold text-slate-500 mb-1">التحصيل الدراسي</p><p className="font-black">{emp.education}</p>
                                    </div>
                                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs font-bold text-slate-500 mb-1">التولد</p><p className="font-black font-mono">{emp.birthDate}</p>
                                    </div>
                                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs font-bold text-slate-500 mb-1">تاريخ المباشرة</p><p className="font-black font-mono">{emp.joinDate}</p>
                                    </div>
                                </div>
                                {canEdit && <div className="mt-8 pt-4 border-t border-rose-200 dark:border-rose-900/30 flex justify-end"><button onClick={handleDeleteEmp} className="px-4 py-2 bg-rose-100 text-rose-600 hover:bg-rose-500 hover:text-white dark:bg-rose-900/30 dark:hover:bg-rose-600 transition-all font-black rounded-xl text-sm flex items-center gap-2"><Trash2 className="w-4 h-4"/> حذف الموظف بالكامل</button></div>}
                            </div>
                        )}

                        {activeTab === 'committees' && (
                            <div className="space-y-4 h-full flex flex-col">
                                <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2"><Users className="w-5 h-5 text-cyan-500"/> اللجان المشارك بها</h4>
                                <textarea value={committees} onChange={e => setCommittees(e.target.value)} disabled={!canEdit} className="flex-1 w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-sm font-bold text-slate-800 dark:text-white outline-none resize-none" placeholder="مثال:&#10;1. لجنة المشتريات 2023&#10;2. لجنة الجرد السنوي 2024"></textarea>
                                {canEdit && <div className="flex justify-end"><button onClick={() => handleUpdate('committees', committees)} className="px-6 py-2 bg-cyan-600 text-white font-black rounded-xl hover:bg-cyan-500 transition-all">حفظ اللجان</button></div>}
                            </div>
                        )}

                        {activeTab === 'courses' && (
                            <div className="space-y-4 h-full flex flex-col">
                                <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2"><GraduationCap className="w-5 h-5 text-fuchsia-500"/> الدورات التدريبية</h4>
                                <textarea value={courses} onChange={e => setCourses(e.target.value)} disabled={!canEdit} className="flex-1 w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-sm font-bold text-slate-800 dark:text-white outline-none resize-none" placeholder="مثال:&#10;1. دورة الحاسوب - مركز التدريب&#10;2. دورة السلامة المهنية"></textarea>
                                {canEdit && <div className="flex justify-end"><button onClick={() => handleUpdate('courses', courses)} className="px-6 py-2 bg-fuchsia-600 text-white font-black rounded-xl hover:bg-fuchsia-500 transition-all">حفظ الدورات</button></div>}
                            </div>
                        )}

                        {activeTab === 'docs' && (
                            <div className="space-y-6">
                                <div className="flex justify-between items-center">
                                    <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2"><FolderOpen className="w-5 h-5 text-amber-500"/> المستمسكات الثبوتية</h4>
                                    {canEdit && (
                                        <label className="cursor-pointer px-4 py-2 bg-amber-500 text-white font-black rounded-xl hover:bg-amber-400 transition-all flex items-center gap-2 text-sm shadow-lg shadow-amber-500/20">
                                            <UploadCloud className="w-4 h-4"/> إضافة مستمسك
                                            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileUpload} />
                                        </label>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {(!emp.documents || emp.documents.length === 0) && <div className="col-span-full p-8 text-center text-slate-400 font-bold bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">لا توجد مستمسكات مرفوعة.</div>}
                                    {emp.documents?.map((doc: any, i: number) => (
                                        <div key={i} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm group">
                                            <div className="p-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
                                                <p className="text-xs font-black truncate max-w-[150px]" title={doc.name}>{doc.name}</p>
                                                {canEdit && <button onClick={() => handleDeleteDoc(i)} className="text-rose-400 hover:text-rose-600"><Trash2 className="w-4 h-4"/></button>}
                                            </div>
                                            <div className="h-40 bg-slate-100 dark:bg-slate-800/50 flex items-center justify-center p-2">
                                                {doc.url.startsWith('data:application/pdf') ? 
                                                    <iframe src={doc.url} className="w-full h-full rounded-lg"></iframe> : 
                                                    <img src={doc.url} alt="doc" className="max-w-full max-h-full object-contain rounded-lg shadow-sm"/>
                                                }
                                            </div>
                                            <div className="p-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 text-center">
                                                <a href={doc.url} download={doc.name} className="text-xs font-bold text-indigo-500 flex items-center justify-center gap-1"><Download className="w-3 h-3"/> تحميل</a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeTab === 'eval' && (
                            <div className="space-y-6">
                                <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2"><Award className="w-5 h-5 text-emerald-500"/> سجل تقييم الموظف</h4>
                                {canEdit && (
                                    <form onSubmit={handleAddEvaluation} className="flex flex-col sm:flex-row gap-3 bg-emerald-50 dark:bg-emerald-900/10 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/30">
                                        <input type="number" min="0" max="100" required placeholder="الدرجة من 100" value={evalScore} onChange={e => setEvalScore(e.target.value)} className="w-32 rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" />
                                        <input required placeholder="ملاحظات التقييم والشهر/السنة" value={evalNote} onChange={e => setEvalNote(e.target.value)} className="flex-1 rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700" />
                                        <button type="submit" className="px-4 py-2 bg-emerald-600 text-white font-black rounded-xl hover:bg-emerald-500 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"><Plus className="w-4 h-4"/> إضافة</button>
                                    </form>
                                )}
                                <div className="space-y-3">
                                    {(!emp.evaluations || emp.evaluations.length === 0) && <p className="text-slate-400 font-bold text-center p-6">لا يوجد سجل تقييم بعد.</p>}
                                    {emp.evaluations?.map((ev: any, i: number) => {
                                        const score = Number(ev.score);
                                        const lvl = score >= 90 ? 'ممتاز' : score >= 80 ? 'جيد جداً' : score >= 70 ? 'جيد' : score >= 60 ? 'متوسط' : 'يحتاج متابعة';
                                        return (
                                            <div key={i} className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex justify-between items-center shadow-sm">
                                                <div>
                                                    <p className="font-black text-slate-800 dark:text-white text-lg">{score}% <span className="text-xs text-emerald-500 font-bold">({lvl})</span></p>
                                                    <p className="text-sm font-bold text-slate-500 mt-1">{ev.note}</p>
                                                </div>
                                                <div className="text-left text-xs font-mono text-slate-400">
                                                    {new Date(ev.date).toLocaleDateString('ar-IQ')}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function PerformancePage() { return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]"/>}><PerformanceContent /></Suspense>; }