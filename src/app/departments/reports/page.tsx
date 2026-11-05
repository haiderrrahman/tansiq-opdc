"use client";
import { Send, Mail, PenTool, ClipboardList, BookOpen, FileText, Plus, Printer, Search, CheckCircle2, Clock, AlertTriangle, X, Trash2, Edit } from 'lucide-react';
import { logActivityEvent } from '@/lib/activityLog';


import React, { useState, useMemo, useRef, Suspense } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';


const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleDateString('ar-IQ'); };
const statusColor = (status: string) =>
  status === 'منجز' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' :
  status === 'قيد الإنجاز' ? 'bg-amber-500/20 text-amber-400 border-amber-500/50' :
  'bg-rose-500/20 text-rose-400 border-rose-500/50';

const STATUSES = ['منجز', 'قيد الإنجاز', 'غير منجز'];

function PieChartSvg({ data }: { data: { name: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <div className="flex items-center justify-center h-full text-slate-500 font-bold text-sm">لا توجد بيانات</div>;
  let cumAngle = -90;
  const R = 80, cx = 120, cy = 120;
  const slices = data.map(d => {
    const angle = (d.value / total) * 360;
    const start = cumAngle;
    cumAngle += angle;
    return { ...d, startAngle: start, angle };
  });
  const polarToXY = (angle: number, r: number) => {
    const rad = (angle * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  return (
    <div className="flex flex-col items-center gap-4">
      <svg width="240" height="240" viewBox="0 0 240 240">
        {slices.map((s, i) => {
          if (s.angle < 1) return null;
          const p1 = polarToXY(s.startAngle, R);
          const p2 = polarToXY(s.startAngle + s.angle, R);
          const largeArc = s.angle > 180 ? 1 : 0;
          return (
            <path
              key={i}
              d={`M${cx},${cy} L${p1.x},${p1.y} A${R},${R} 0 ${largeArc},1 ${p2.x},${p2.y} Z`}
              fill={s.color}
              opacity={0.85}
            />
          );
        })}
        <circle cx={cx} cy={cy} r={R * 0.55} fill="#0f172a" />
        <text x={cx} y={cy - 6} textAnchor="middle" fill="#e2e8f0" fontSize="18" fontWeight="900">{total}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700">إجمالي</text>
      </svg>
      <div className="flex flex-wrap gap-3 justify-center">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-2 text-sm font-bold text-slate-300">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
            {d.name} ({d.value})
          </div>
        ))}
      </div>
    </div>
  );
}

function BarChartSvg({ data }: { data: { name: string; count: number }[] }) {
  if (!data.length) return <div className="flex items-center justify-center h-full text-slate-500 font-bold text-sm">لا توجد بيانات</div>;
  const max = Math.max(...data.map(d => d.count), 1);
  const barW = Math.min(48, Math.floor(320 / data.length) - 8);
  const colors = ['#6366f1', '#8b5cf6', '#d946ef', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e'];
  return (
    <div className="w-full overflow-x-auto">
      <svg width="100%" viewBox={`0 0 ${Math.max(340, data.length * (barW + 12) + 40)} 200`} style={{ minWidth: 340 }}>
        {data.map((d, i) => {
          const h = Math.max(6, (d.count / max) * 140);
          const x = 20 + i * (barW + 12);
          const y = 160 - h;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={h} rx="6" fill={colors[i % colors.length]} opacity={0.85} />
              <text x={x + barW / 2} y={y - 4} textAnchor="middle" fill="#e2e8f0" fontSize="12" fontWeight="900">{d.count}</text>
              <text x={x + barW / 2} y={180} textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700">
                {d.name.length > 8 ? d.name.slice(0, 7) + '…' : d.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ReportsContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const [theme, setTheme] = useState('dark');
  const [docs, setDocs] = useState<any[]>([]);
  const [filterStatus, setFilterStatus] = useState('الكل');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);

  React.useEffect(() => {
    const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t);
    const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h);
  }, []);
  React.useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);
  React.useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(query(collection(db, 'official_letters'), orderBy('timestamp', 'desc')), s => setDocs(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setDocs([]));
    return () => unsub();
  }, [user]);

  const isAdmin = profile?.role === 'admin';
  const canEdit = isAdmin;

  const filtered = useMemo(() => safeArray(docs).filter(d => {
    const matchStatus = filterStatus === 'الكل' || d.status === filterStatus;
    const matchSearch = !searchQuery || d.subject?.includes(searchQuery) || d.numberDate?.includes(searchQuery) || d.from?.includes(searchQuery);
    return matchStatus && matchSearch;
  }), [docs, filterStatus, searchQuery]);

  const stats = useMemo(() => {
    const total = docs.length;
    const completed = docs.filter(d => d.status === 'منجز').length;
    const pending = docs.filter(d => d.status === 'قيد الإنجاز').length;
    const failed = docs.filter(d => d.status === 'غير منجز').length;
    return { total, completed, pending, failed };
  }, [docs]);

  const pieData = [
    { name: 'منجز', value: stats.completed, color: '#10b981' },
    { name: 'قيد الإنجاز', value: stats.pending, color: '#f59e0b' },
    { name: 'غير منجز', value: stats.failed, color: '#f43f5e' },
  ];

  const barData = useMemo(() => {
    const grouped: Record<string, number> = {};
    filtered.forEach(d => {
      const name = d.to?.split(' - ')?.[0]?.trim() || d.to || 'غير محدد';
      grouped[name] = (grouped[name] || 0) + 1;
    });
    return Object.entries(grouped).map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEdit) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      if (editingItem?.id) {
        await updateDoc(doc(db, 'official_letters', editingItem.id), { ...data, updatedAt: serverTimestamp() });
        logActivityEvent({ action: 'تعديل كتاب رسمي', module: 'الكتب الرسمية', details: String((data as any).subject || (data as any).title || editingItem.id), performedBy: profile || user });
      } else {
        await addDoc(collection(db, 'official_letters'), { ...data, createdBy: user?.uid, timestamp: serverTimestamp() });
        logActivityEvent({ action: 'إضافة كتاب رسمي', module: 'الكتب الرسمية', details: String((data as any).subject || (data as any).title || ''), performedBy: profile || user });
      }
      setShowForm(false); setEditingItem(null);
    } catch { globalShowAlert('خطأ في الحفظ'); }
  };

  const handleDelete = async (id: string) => {
    if (!canEdit) return;
    globalShowConfirm('تأكيد الحذف؟', async () => {
      await deleteDoc(doc(db, 'official_letters', id));
    });
  };

  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const reportTitle = `تقرير المخاطبات الرسمية`;
    const htmlRows = filtered.map((row, i) => `
      <tr>
         <td>${i+1}</td>
         <td style="direction: ltr;">${printEscape(row.numberDate || '-')}</td>
         <td style="white-space: pre-wrap; text-align: right;">${printEscape(row.subject || '-')}</td>
         <td>${printEscape(row.from || '-')}</td>
         <td>${printEscape(row.to || '-')}</td>
         <td class="font-bold">${printEscape(row.status || '-')}</td>
         <td style="white-space: pre-wrap; text-align: right;">${printEscape(row.reason || '-')}</td>
         <td>${printEscape(fmt(row.timestamp))}</td>
      </tr>
    `).join('');

    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>${reportTitle}</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; direction: rtl; font-family: Arial, Tahoma, sans-serif; color: #000; background: #fff; }
    .header { text-align: center; margin-bottom: 20px; }
    .header h2 { font-size: 24px; font-weight: 900; margin-bottom: 8px; }
    .header h3 { font-size: 20px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid black !important; padding: 8px; text-align: center; vertical-align: middle; word-wrap: break-word; }
    th { background-color: #e5e7eb !important; font-weight: bold; }
    .font-bold { font-weight: bold; }
  </style>
</head>
<body>
  <div class="header">
    <h2>قسم التنسيق والمتابعة المركزي</h2>
    <h3>${reportTitle}</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:3%">ت</th>
        <th style="width:12%">رقم وتاريخ الكتاب</th>
        <th style="width:25%">الموضوع</th>
        <th style="width:12%">الجهة الوارد منها</th>
        <th style="width:12%">الجهة المعنية</th>
        <th style="width:8%">الحالة</th>
        <th style="width:16%">توضيح (غير المنجز)</th>
        <th style="width:12%">التاريخ</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows.length ? htmlRows : '<tr><td colspan="8">لا توجد كتب</td></tr>'}
    </tbody>
  </table>
  <script>
    (function(){
      var done = false;
      function doPrint() { if(done) return; done = true; window.print(); }
      if(document.readyState === 'complete') { doPrint(); } else { window.onload = doPrint; }
      window.onafterprint = function() { window.close(); };
    })();
  </script>
</body>
</html>`;

    const w = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
    if (!w) return window.print();
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const card = `rounded-[2rem] border shadow-xl transition-colors bg-white/90 border-slate-200 dark:bg-slate-800/60 dark:border-slate-600/60`;
  const input = `w-full rounded-xl px-3 py-2.5 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-white`;

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
        <div className="flex items-center gap-4 relative z-10">
          <div className={`h-14 w-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/50 flex items-center justify-center`}>
            <FileText className="w-7 h-7 text-indigo-400" />
          </div>
          <div>
            <h2 className={`text-3xl font-black text-slate-900 dark:text-white`}>لوحة المخاطبات الرسمية</h2>
            <p className={`text-sm font-bold mt-1 text-indigo-600 dark:text-indigo-400`}>موجز حالة إنجاز المخاطبات الرسمية</p>
          </div>
          <div className="mr-auto flex gap-3">
            <button onClick={handlePrint} className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-800 dark:text-white font-black flex items-center gap-2 text-sm">
              <Printer className="w-4 h-4" /> طباعة
            </button>
            {canEdit && (
              <button onClick={() => { setEditingItem(null); setShowForm(true); }} className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black flex items-center gap-2 text-sm">
                <Plus className="w-4 h-4" /> إضافة كتاب
              </button>
            )}
          </div>
        </div>

        {/* بطاقات الإحصاء */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 relative z-10">
          {[
            { title: 'إجمالي الكتب', value: stats.total, icon: <FileText className="w-6 h-6 text-blue-400" />, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/30' },
            { title: 'منجز', value: stats.completed, icon: <CheckCircle2 className="w-6 h-6 text-emerald-400" />, color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
            { title: 'قيد الإنجاز', value: stats.pending, icon: <Clock className="w-6 h-6 text-amber-400" />, color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' },
            { title: 'غير منجز', value: stats.failed, icon: <AlertTriangle className="w-6 h-6 text-rose-400" />, color: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/30' },
          ].map((s, i) => (
            <div key={i} className={`p-5 rounded-3xl border flex items-center justify-between ${s.bg}`}>
              <div>
                <p className={`text-xs font-black text-slate-400 mb-1`}>{s.title}</p>
                <p className={`text-3xl font-black ${s.color}`}>{s.value}</p>
              </div>
              <div className="p-3 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60">{s.icon}</div>
            </div>
          ))}
        </div>

        {/* الرسوم البيانية */}
        <div className="grid grid-cols-2 lg:grid-cols-2 gap-6 relative z-10">
          <div className={`${card} p-6 flex flex-col items-center`}>
            <h3 className={`text-sm sm:text-lg font-black mb-4 self-start text-slate-900 dark:text-white`}>تحليل حالة الإنجاز</h3>
            <PieChartSvg data={pieData} />
          </div>
          <div className={`${card} p-6`}>
            <h3 className={`text-sm sm:text-lg font-black mb-4 text-slate-900 dark:text-white`}>توزيع الكتب حسب الجهات</h3>
            <BarChartSvg data={barData} />
          </div>
        </div>

        {/* فلاتر البحث */}
        <div className={`${card} p-4 flex flex-col sm:flex-row gap-4 relative z-10`}>
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="بحث برقم الكتاب، الموضوع، الجهة..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className={`${input} pr-9`}
            />
          </div>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={`${input} w-full sm:w-48`}>
            <option value="الكل">جميع الحالات</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {/* جدول البيانات */}
        <div className={`${card} overflow-hidden relative z-10`}>
          <div className={`p-5 border-b flex justify-between items-center border-slate-200 dark:border-slate-700/50`}>
            <h3 className={`text-sm sm:text-lg font-black text-slate-900 dark:text-white`}>تفاصيل المخاطبات الرسمية</h3>
            <span className="text-xs font-bold text-slate-400">{filtered.length} كتاب</span>
          </div>
          <div className="overflow-x-auto">
            <table className={`w-full text-sm text-right min-w-[900px]`}>
              <thead className="bg-slate-100 text-indigo-700 dark:bg-slate-800/80 dark:text-indigo-300">
                <tr>
                  <th className="p-4 font-black">ت</th>
                  <th className="p-4 font-black">رقم وتاريخ الكتاب</th>
                  <th className="p-4 font-black w-1/4">الموضوع</th>
                  <th className="p-4 font-black">الجهة الوارد منها</th>
                  <th className="p-4 font-black">الجهة المعنية</th>
                  <th className="p-4 font-black text-center">الحالة</th>
                  <th className="p-4 font-black">التاريخ</th>
                  {canEdit && <th className="p-4 font-black text-center">إدارة</th>}
                </tr>
              </thead>
              <tbody className={`divide-y font-bold text-slate-700 divide-slate-100 dark:text-slate-200 dark:divide-slate-700/50`}>
                {filtered.length === 0 ? (
                  <tr><td colSpan={canEdit ? 8 : 7} className="p-10 text-center text-slate-500">لا توجد بيانات مطابقة للبحث.</td></tr>
                ) : filtered.map((row, i) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <td className="p-4 text-slate-500">{i + 1}</td>
                    <td className="p-4 text-indigo-400 font-black">{row.numberDate || '-'}</td>
                    <td className="p-4 leading-snug">{row.subject || '-'}</td>
                    <td className="p-4 text-slate-400">{row.from || '-'}</td>
                    <td className="p-4 text-slate-300">{row.to || '-'}</td>
                    <td className="p-4 text-center">
                      <span className={`px-3 py-1.5 rounded-full text-[11px] font-black border inline-flex items-center gap-1 ${statusColor(row.status)}`}>
                        {row.status === 'قيد الإنجاز' && <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />}
                        {row.status || '-'}
                      </span>
                    </td>
                    <td className="p-4 text-slate-400 text-xs">{fmt(row.timestamp)}</td>
                    {canEdit && (
                      <td className="p-4 text-center">
                        <div className="flex justify-center gap-2">
                          <button onClick={() => { setEditingItem(row); setShowForm(true); }} className="p-2 rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-600 hover:text-white"><Edit className="w-4 h-4" /></button>
                          <button onClick={() => handleDelete(row.id)} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* نافذة إدخال / تعديل */}
      {showForm && (
        <div className="fixed inset-0 z-[250] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2rem] shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-black text-slate-800 dark:text-white">{editingItem ? 'تعديل الكتاب' : 'إضافة كتاب رسمي'}</h3>
              <button onClick={() => { setShowForm(false); setEditingItem(null); }} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-black text-slate-400 mb-1">الموضوع</label>
                  <input name="subject" required defaultValue={editingItem?.subject || ''} className="w-full bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-cyan-400" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 mb-1">رقم وتاريخ الكتاب</label>
                  <input name="numberDate" required defaultValue={editingItem?.numberDate || ''} placeholder="مثال: 123 في 01/01/2026" className="w-full bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-cyan-400" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 mb-1">الجهة الوارد منها</label>
                  <input name="from" required defaultValue={editingItem?.from || ''} className="w-full bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-cyan-400" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 mb-1">الجهة المعنية بالإجراء</label>
                  <input name="to" required defaultValue={editingItem?.to || ''} className="w-full bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-cyan-400" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 mb-1">حالة التنفيذ</label>
                  <select name="status" defaultValue={editingItem?.status || 'قيد الإنجاز'} className="w-full bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-cyan-400">
                    {STATUSES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-black text-slate-400 mb-1">توضيح / سبب عدم الإنجاز</label>
                  <textarea name="reason" rows={3} defaultValue={editingItem?.reason || ''} className="w-full bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-cyan-400 resize-none" />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => { setShowForm(false); setEditingItem(null); }} className="px-6 py-3 rounded-xl bg-slate-700 text-slate-800 dark:text-white font-black">إلغاء</button>
                <button type="submit" className="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black">حفظ</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default function ReportsPage() {
  return <Suspense fallback={null}><ReportsContent /></Suspense>;
}