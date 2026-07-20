"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Archive, Plus, Trash2, Edit, X, Printer, Paperclip, Search,
  FileText, ArrowDownToLine, ArrowUpFromLine, Filter, Eye,
  Download, Upload, AlertCircle, CheckCircle2, Clock, BarChart3,
  ChevronDown, ChevronUp, RefreshCw, Database, FolderOpen, FileDown
} from 'lucide-react';
import { useArchiveDB } from '@/hooks/useArchiveDB';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (d: any) => {
  if (!d) return '-';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('ar-IQ', { year: 'numeric', month: '2-digit', day: '2-digit' });
};
const today = () => new Date().toISOString().split('T')[0];
const escape = (v: any) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const INCOMING_SOURCES = [
  'مقر الشركة', 'الأمانة العامة لمجلس الوزراء', 'وزارة النفط',
  'دائرة التقطير', 'دائرة التوزيع', 'مكتب الوزير', 'مكتب الوكيل',
  'الإدارة العامة', 'قسم الشؤون الإدارية', 'مديرية الفروع',
];
const CATEGORIES = ['عام', 'إداري', 'مالي', 'قانوني', 'فني', 'سري', 'عاجل'];
const SECTIONS = ['الشعبة اللوجستية', 'المتابعة المركزية', 'قسم الوقود', 'قسم التخطيط', 'الشؤون القانونية'];

// ─── Stats Card ───────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl p-5 border backdrop-blur-xl bg-gradient-to-br ${color} flex items-center gap-4 group hover:-translate-y-1 transition-transform duration-300`}>
      <div className="absolute top-0 right-0 w-24 h-24 opacity-5 rounded-full bg-white -translate-y-1/2 translate-x-1/2" />
      <div className="p-3 rounded-2xl bg-white/10">{icon}</div>
      <div>
        <p className="text-xs font-bold opacity-70">{label}</p>
        <p className="text-3xl font-black">{value.toLocaleString()}</p>
      </div>
    </div>
  );
}

// ─── File Drop Zone ───────────────────────────────────────────────────────────
function FileDropZone({ label, accept, file, onChange }: any) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div
      className={`relative border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all duration-200 ${drag ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-600 hover:border-slate-500 bg-slate-900/40'}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onChange(f); }}
      onClick={() => ref.current?.click()}
    >
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => onChange(e.target.files?.[0] || null)} />
      {file ? (
        <div className="flex items-center justify-center gap-2 text-emerald-400 font-bold text-sm">
          <CheckCircle2 className="w-4 h-4" /> {file.name}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 text-slate-400">
          <Paperclip className="w-5 h-5" />
          <span className="text-xs font-bold">{label}</span>
          <span className="text-[10px] opacity-60">اسحب الملف هنا أو اضغط للاختيار</span>
        </div>
      )}
    </div>
  );
}

// ─── Modal ────────────────────────────────────────────────────────────────────
function Modal({ title, onClose, onSubmit, children, color = 'amber' }: any) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-[#0d1629]/95 backdrop-blur-2xl rounded-[2rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-600/50">
        <div className="px-6 py-4 border-b border-slate-700/50 flex justify-between items-center flex-shrink-0">
          <h3 className="text-xl font-black text-white flex items-center gap-2">{title}</h3>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-700 transition-all"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {children}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-700/50">
            <button type="button" onClick={onClose} className="px-6 py-3 font-bold border border-slate-600 rounded-xl text-slate-300 hover:bg-slate-700 transition-all">إلغاء</button>
            <button type="submit" className={`px-8 py-3 font-black rounded-xl text-white shadow-lg transition-all bg-${color}-600 hover:bg-${color}-500`}>حفظ البيانات</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Row Badge ────────────────────────────────────────────────────────────────
function Badge({ label, color }: { label: string; color: string }) {
  return <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${color}`}>{label}</span>;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function ArchivesTab({ dbUser }: any) {
  const { records, loading, addEntry, editEntry, removeEntry, openFile, exportAllJSON, importFromJSON } = useArchiveDB();

  const canEdit = dbUser?.role === 'admin' || dbUser?.permissions?.archive === 'edit';

  // UI state
  const [view, setView] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [search, setSearch] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterFollowUp, setFilterFollowUp] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [showStats, setShowStats] = useState(true);
  const importRef = useRef<HTMLInputElement>(null);

  // Form state
  const [incomingFile, setIncomingFile] = useState<File | null>(null);
  const [outgoingFile, setOutgoingFile] = useState<File | null>(null);
  const [formType, setFormType] = useState<'incoming' | 'outgoing' | 'both'>('incoming');

  const openAddForm = (type: 'incoming' | 'outgoing' | 'both' = 'incoming') => {
    setEditingItem(null);
    setIncomingFile(null);
    setOutgoingFile(null);
    setFormType(type);
    setShowForm(true);
  };
  const openEditForm = (item: any) => {
    setEditingItem(item);
    setIncomingFile(null);
    setOutgoingFile(null);
    setFormType(item.hasOutgoing ? 'both' : 'incoming');
    setShowForm(true);
  };

  // ── Stats ──────────────────────────────────────────────────────────────────
  const thisMonth = new Date().toISOString().slice(0, 7);
  const stats = useMemo(() => ({
    total: records.length,
    incoming: records.filter(r => !r.isStandaloneOutgoing).length,
    outgoing: records.filter(r => r.hasOutgoing || r.isStandaloneOutgoing).length,
    followUp: records.filter(r => r.needsFollowUp).length,
    monthIncoming: records.filter(r => !r.isStandaloneOutgoing && (r.incomingBookDate || '').startsWith(thisMonth)).length,
    monthOutgoing: records.filter(r => (r.hasOutgoing || r.isStandaloneOutgoing) && (r.outgoingBookDate || '').startsWith(thisMonth)).length,
  }), [records, thisMonth]);

  // ── Filter ─────────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let res = records;
    if (view === 'incoming') res = res.filter(r => !r.isStandaloneOutgoing);
    if (view === 'outgoing') res = res.filter(r => r.hasOutgoing || r.isStandaloneOutgoing);
    if (filterFollowUp) res = res.filter(r => r.needsFollowUp);
    if (filterSource) res = res.filter(r => (r.incomingSource || '').includes(filterSource));
    if (filterCategory) res = res.filter(r => r.category === filterCategory);
    if (dateFrom) res = res.filter(r => (r.incomingBookDate || '') >= dateFrom);
    if (dateTo) res = res.filter(r => (r.incomingBookDate || '') <= dateTo);
    if (search) {
      const q = search.toLowerCase();
      res = res.filter(r =>
        (r.subject || '').toLowerCase().includes(q) ||
        (r.incomingBookNo || '').toLowerCase().includes(q) ||
        (r.incomingSource || '').toLowerCase().includes(q) ||
        (r.outgoingBookNo || '').toLowerCase().includes(q) ||
        (r.serialNumber || '').toLowerCase().includes(q)
      );
    }
    return res;
  }, [records, view, search, filterSource, filterCategory, filterFollowUp, dateFrom, dateTo]);

  // ── Handle submit ──────────────────────────────────────────────────────────
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const get = (n: string) => (fd.get(n) as string) || '';
    const payload: any = {
      serialNumber: get('serialNumber'),
      incomingSection: get('incomingSection'),
      incomingDate: get('incomingDate'),
      incomingSource: get('incomingSource'),
      incomingBookNo: get('incomingBookNo'),
      incomingBookDate: get('incomingBookDate'),
      subject: get('subject'),
      category: get('category'),
      confidentiality: get('confidentiality'),
      referredTo: get('referredTo'),
      notes: get('notes'),
      outgoingBookNo: get('outgoingBookNo'),
      outgoingBookDate: get('outgoingBookDate'),
      outgoingDestination: get('outgoingDestination'),
      saveLocation: get('saveLocation'),
      needsFollowUp: (e.target.needsFollowUp as HTMLInputElement).checked,
      hasOutgoing: (e.target.hasOutgoing as HTMLInputElement)?.checked ?? false,
      isStandaloneOutgoing: formType === 'outgoing',
      // carry over existing file IDs
      incomingFileId: editingItem?.incomingFileId || '',
      incomingFileName: editingItem?.incomingFileName || '',
      outgoingFileId: editingItem?.outgoingFileId || '',
      outgoingFileName: editingItem?.outgoingFileName || '',
    };

    try {
      if (editingItem) {
        await editEntry(editingItem.id, payload, incomingFile || undefined, outgoingFile || undefined);
      } else {
        await addEntry(payload, incomingFile || undefined, outgoingFile || undefined);
      }
      setShowForm(false);
    } catch (err) {
      alert('حدث خطأ أثناء الحفظ.');
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────
  const handleDelete = async (record: any) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا السجل؟')) return;
    await removeEntry(record);
  };

  // ── Print ──────────────────────────────────────────────────────────────────
  const handlePrint = () => {
    const rows = filtered.map((a, i) => `
      <tr style="background:${i % 2 === 0 ? '#f8fafc' : '#fff'}">
        <td>${escape(a.serialNumber)}</td>
        <td>${escape(a.incomingBookNo)}<br/><small>${escape(fmt(a.incomingBookDate))}</small></td>
        <td style="text-align:right">${escape(a.subject)}</td>
        <td>${escape(a.incomingSource)}</td>
        <td>${escape(a.outgoingBookNo || '-')}<br/><small>${escape(fmt(a.outgoingBookDate))}</small></td>
        <td>${escape(a.referredTo || '-')}</td>
        <td>${a.needsFollowUp ? '<span style="color:red;font-weight:bold">تحتاج متابعة</span>' : '<span style="color:green">مكتملة</span>'}</td>
        <td>${escape(a.notes || '')}</td>
      </tr>
    `).join('');
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/>
      <title>سجل الصادر والوارد</title>
      <style>
        @page{size:A3 landscape;margin:10mm}
        body{font-family:Arial,Tahoma,sans-serif;font-size:11px;color:#000;background:#fff}
        h2{text-align:center;font-size:16px;margin-bottom:4px}
        h3{text-align:center;font-size:13px;margin-bottom:12px;color:#555}
        table{width:100%;border-collapse:collapse}
        th,td{border:1px solid #000;padding:5px 6px;text-align:center;vertical-align:middle}
        th{background:#dbeafe;font-weight:bold}
        small{font-size:9px;color:#555}
      </style></head><body>
      <h2>قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية</h2>
      <h3>سجل الصادر والوارد (${filtered.length} سجل)</h3>
      <table>
        <thead><tr>
          <th width="4%">ت</th>
          <th width="13%">رقم وتاريخ الوارد</th>
          <th width="26%">الموضوع</th>
          <th width="13%">الجهة الوارد منها</th>
          <th width="13%">رقم وتاريخ الصادر</th>
          <th width="11%">أحيل إلى</th>
          <th width="8%">الحالة</th>
          <th width="12%">ملاحظات</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="8">لا توجد بيانات</td></tr>'}</tbody>
      </table>
      <script>(function(){var done=false;function p(){if(done)return;done=true;window.print();}
      if(document.readyState==='complete'){p();}else{window.onload=p;}window.onafterprint=function(){window.close();};})();</script>
      </body></html>`;
    const w = window.open('', '_blank', 'width=1400,height=900');
    if (!w) return;
    w.document.open(); w.document.write(html); w.document.close();
  };

  // ── Import JSON ────────────────────────────────────────────────────────────
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await importFromJSON(f);
      alert('تم الاستيراد بنجاح!');
    } catch {
      alert('خطأ في الاستيراد. تأكد من صحة الملف.');
    }
    e.target.value = '';
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="flex flex-col items-center gap-4 text-slate-400">
        <div className="w-12 h-12 rounded-full border-4 border-cyan-500 border-t-transparent animate-spin" />
        <p className="font-bold">جاري تحميل الأرشيف...</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-l from-emerald-900/20 to-[#0a0f1c]/60 p-5 rounded-[1.75rem] border border-emerald-500/20">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-500/20 rounded-2xl border border-emerald-500/30">
            <Archive className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">نظام الأرشفة الإدارية</h2>
            <p className="text-xs font-bold text-emerald-400">الصادر والوارد - شعبة المتابعة اللوجستية</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowStats(s => !s)} className="px-3 py-2 bg-slate-700/60 text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-slate-600 border border-slate-600/40">
            <BarChart3 className="w-3.5 h-3.5" /> {showStats ? 'إخفاء' : 'عرض'} الإحصائيات
          </button>
          <button onClick={exportAllJSON} className="px-3 py-2 bg-slate-700/60 text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-slate-600 border border-slate-600/40">
            <Download className="w-3.5 h-3.5" /> نسخ احتياطي
          </button>
          <button onClick={() => importRef.current?.click()} className="px-3 py-2 bg-slate-700/60 text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-slate-600 border border-slate-600/40">
            <Upload className="w-3.5 h-3.5" /> استعادة
          </button>
          <button onClick={handlePrint} className="px-4 py-2 bg-slate-700 text-white rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-slate-600 border border-slate-600/40">
            <Printer className="w-4 h-4" /> طباعة
          </button>
          {canEdit && (
            <button onClick={() => openAddForm('incoming')} className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-black text-sm flex items-center gap-2 hover:bg-emerald-500 shadow-lg shadow-emerald-900/30">
              <Plus className="w-4 h-4" /> إضافة كتاب
            </button>
          )}
        </div>
      </div>

      {/* ── Stats ── */}
      {showStats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard icon={<Database className="w-5 h-5 text-white" />} label="إجمالي السجلات" value={stats.total} color="from-slate-700/80 to-slate-800/80 border-slate-600/40 text-white" />
          <StatCard icon={<ArrowDownToLine className="w-5 h-5 text-blue-300" />} label="إجمالي الوارد" value={stats.incoming} color="from-blue-900/50 to-blue-950/50 border-blue-500/30 text-blue-200" />
          <StatCard icon={<ArrowUpFromLine className="w-5 h-5 text-emerald-300" />} label="إجمالي الصادر" value={stats.outgoing} color="from-emerald-900/50 to-emerald-950/50 border-emerald-500/30 text-emerald-200" />
          <StatCard icon={<AlertCircle className="w-5 h-5 text-amber-300" />} label="تحتاج متابعة" value={stats.followUp} color="from-amber-900/50 to-amber-950/50 border-amber-500/30 text-amber-200" />
          <StatCard icon={<ArrowDownToLine className="w-5 h-5 text-cyan-300" />} label="وارد هذا الشهر" value={stats.monthIncoming} color="from-cyan-900/50 to-cyan-950/50 border-cyan-500/30 text-cyan-200" />
          <StatCard icon={<ArrowUpFromLine className="w-5 h-5 text-violet-300" />} label="صادر هذا الشهر" value={stats.monthOutgoing} color="from-violet-900/50 to-violet-950/50 border-violet-500/30 text-violet-200" />
        </div>
      )}

      {/* ── Search & Filter Bar ── */}
      <div className="bg-[#0a0f1c]/60 rounded-[1.5rem] border border-slate-700/40 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* View tabs */}
          <div className="flex bg-slate-900/60 rounded-xl p-1 border border-slate-700/40 self-start">
            {[{ key: 'all', label: 'الكل', icon: <Archive className="w-3.5 h-3.5" /> },
              { key: 'incoming', label: 'الوارد', icon: <ArrowDownToLine className="w-3.5 h-3.5" /> },
              { key: 'outgoing', label: 'الصادر', icon: <ArrowUpFromLine className="w-3.5 h-3.5" /> }
            ].map(t => (
              <button key={t.key} onClick={() => setView(t.key as any)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all ${view === t.key ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>
          {/* Search */}
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text" placeholder="بحث في الموضوع، رقم الكتاب، الجهة..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full h-10 bg-slate-900/60 border border-slate-700/40 rounded-xl pr-9 pl-3 text-sm font-bold text-white focus:outline-none focus:border-emerald-500 placeholder-slate-500"
            />
          </div>
          {/* Follow-up filter */}
          <label className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl cursor-pointer hover:bg-amber-500/20 transition-all self-start">
            <input type="checkbox" checked={filterFollowUp} onChange={e => setFilterFollowUp(e.target.checked)} className="w-4 h-4 accent-amber-500" />
            <span className="text-xs font-black text-amber-300">تحتاج متابعة</span>
          </label>
          {/* Toggle filters */}
          <button onClick={() => setShowFilters(s => !s)}
            className="flex items-center gap-2 px-3 py-2 bg-slate-800 border border-slate-600/40 rounded-xl text-xs font-bold text-slate-300 hover:bg-slate-700 self-start">
            <Filter className="w-3.5 h-3.5" /> فلترة {showFilters ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
        {/* Extended filters */}
        {showFilters && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-700/40">
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">الجهة</label>
              <select value={filterSource} onChange={e => setFilterSource(e.target.value)}
                className="w-full h-9 bg-slate-900 border border-slate-600 rounded-xl px-2 text-xs text-white font-bold focus:outline-none focus:border-emerald-500">
                <option value="">الكل</option>
                {INCOMING_SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">التصنيف</label>
              <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
                className="w-full h-9 bg-slate-900 border border-slate-600 rounded-xl px-2 text-xs text-white font-bold focus:outline-none focus:border-emerald-500">
                <option value="">الكل</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">من تاريخ</label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                className="w-full h-9 bg-slate-900 border border-slate-600 rounded-xl px-2 text-xs text-slate-300 font-bold focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">إلى تاريخ</label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                className="w-full h-9 bg-slate-900 border border-slate-600 rounded-xl px-2 text-xs text-slate-300 font-bold focus:outline-none focus:border-emerald-500" />
            </div>
          </div>
        )}
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-slate-400">عدد النتائج: <span className="text-white">{filtered.length}</span></span>
          {(search || filterSource || filterCategory || filterFollowUp || dateFrom || dateTo) && (
            <button onClick={() => { setSearch(''); setFilterSource(''); setFilterCategory(''); setFilterFollowUp(false); setDateFrom(''); setDateTo(''); }} className="text-rose-400 hover:text-rose-300 flex items-center gap-1">
              <X className="w-3 h-3" /> مسح الفلاتر
            </button>
          )}
        </div>
      </div>

      {/* ── Table ── */}
      <div className="overflow-x-auto rounded-2xl border border-slate-700/40 bg-[#0a0f1c]/80 shadow-2xl">
        <table className="w-full text-right text-sm min-w-[1400px]">
          <thead>
            <tr className="bg-slate-900/80 text-slate-300 border-b border-slate-700/50">
              <th className="p-3 text-center text-xs font-black text-slate-400 w-10">ت</th>
              <th className="p-3 text-xs font-black">التسلسل</th>
              <th className="p-3 text-xs font-black">
                <div className="flex items-center gap-1"><ArrowDownToLine className="w-3.5 h-3.5 text-blue-400" />رقم وتاريخ الوارد</div>
              </th>
              <th className="p-3 text-xs font-black w-1/4">الموضوع</th>
              <th className="p-3 text-xs font-black">الجهة الوارد منها</th>
              <th className="p-3 text-xs font-black">
                <div className="flex items-center gap-1"><ArrowUpFromLine className="w-3.5 h-3.5 text-emerald-400" />رقم وتاريخ الصادر</div>
              </th>
              <th className="p-3 text-xs font-black">أحيل إلى</th>
              <th className="p-3 text-xs font-black">التصنيف</th>
              <th className="p-3 text-xs font-black">الحالة</th>
              <th className="p-3 text-xs font-black text-center">الملفات</th>
              {canEdit && <th className="p-3 text-xs font-black text-center">إدارة</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 11 : 10} className="py-16 text-center">
                  <div className="flex flex-col items-center gap-3 text-slate-500">
                    <FolderOpen className="w-14 h-14 opacity-30" />
                    <p className="font-bold text-lg">لا توجد سجلات</p>
                    <p className="text-sm opacity-60">ابدأ بإضافة كتاب جديد</p>
                  </div>
                </td>
              </tr>
            ) : filtered.map((a, i) => (
              <tr key={a.id} className={`transition-colors hover:bg-slate-800/40 ${a.needsFollowUp ? 'border-r-2 border-r-amber-500' : ''}`}>
                <td className="p-3 text-center text-slate-500 text-xs font-bold">{i + 1}</td>
                <td className="p-3 text-slate-300 font-black text-xs">{a.serialNumber || '-'}</td>
                <td className="p-3">
                  <div className="text-cyan-300 font-black text-xs">{a.incomingBookNo || '-'}</div>
                  <div className="text-slate-500 text-[10px] mt-0.5">{fmt(a.incomingBookDate)}</div>
                  {a.incomingSection && <div className="text-slate-500 text-[10px]">({a.incomingSection})</div>}
                </td>
                <td className="p-3 text-white font-bold text-xs leading-relaxed whitespace-pre-wrap max-w-xs">{a.subject || '-'}</td>
                <td className="p-3 text-slate-300 font-bold text-xs">{a.incomingSource || '-'}</td>
                <td className="p-3">
                  {a.hasOutgoing || a.outgoingBookNo ? (
                    <>
                      <div className="text-emerald-400 font-black text-xs">{a.outgoingBookNo || '-'}</div>
                      <div className="text-slate-500 text-[10px] mt-0.5">{fmt(a.outgoingBookDate)}</div>
                      {a.outgoingDestination && <div className="text-slate-500 text-[10px]">إلى: {a.outgoingDestination}</div>}
                    </>
                  ) : <span className="text-slate-600 text-[10px]">-</span>}
                </td>
                <td className="p-3 text-slate-400 text-xs">{a.referredTo || '-'}</td>
                <td className="p-3">
                  {a.category && <Badge label={a.category} color="bg-blue-500/20 text-blue-300" />}
                </td>
                <td className="p-3">
                  <div className="flex flex-col gap-1">
                    {a.needsFollowUp && <Badge label="تحتاج متابعة" color="bg-amber-500/20 text-amber-300" />}
                    {a.saveLocation && <span className="text-[10px] text-slate-500">📁 {a.saveLocation}</span>}
                    {a.notes && <span className="text-[10px] text-slate-500 truncate max-w-[100px]" title={a.notes}>{a.notes}</span>}
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex items-center justify-center gap-1.5">
                    {a.incomingFileId && (
                      <button onClick={() => openFile(a.incomingFileId)} title="ملف الوارد"
                        className="p-1.5 bg-blue-500/20 text-blue-400 rounded-lg hover:bg-blue-500 hover:text-white transition-all">
                        <FileDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {a.outgoingFileId && (
                      <button onClick={() => openFile(a.outgoingFileId)} title="ملف الصادر"
                        className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500 hover:text-white transition-all">
                        <FileDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!a.incomingFileId && !a.outgoingFileId && <span className="text-slate-600 text-[10px]">-</span>}
                  </div>
                </td>
                {canEdit && (
                  <td className="p-3">
                    <div className="flex items-center justify-center gap-1.5">
                      <button onClick={() => openEditForm(a)} className="p-1.5 bg-sky-500/20 text-sky-400 rounded-lg hover:bg-sky-500 hover:text-white transition-all">
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(a)} className="p-1.5 bg-rose-500/20 text-rose-400 rounded-lg hover:bg-rose-500 hover:text-white transition-all">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Form Modal ── */}
      {showForm && (
        <Modal
          title={
            <span className="flex items-center gap-2">
              {editingItem ? <Edit className="w-5 h-5 text-amber-400" /> : <Plus className="w-5 h-5 text-emerald-400" />}
              {editingItem ? 'تعديل السجل' : 'إضافة كتاب جديد'}
            </span>
          }
          onClose={() => setShowForm(false)}
          onSubmit={handleSubmit}
          color="emerald"
        >
          {/* Type selector */}
          <div className="flex gap-2 p-1 bg-slate-900/60 rounded-xl w-fit border border-slate-700/40 mb-2">
            {[{ key: 'incoming', label: 'وارد فقط', icon: <ArrowDownToLine className="w-3.5 h-3.5" /> },
              { key: 'both', label: 'وارد وصادر', icon: <RefreshCw className="w-3.5 h-3.5" /> },
              { key: 'outgoing', label: 'صادر مستقل', icon: <ArrowUpFromLine className="w-3.5 h-3.5" /> }
            ].map(t => (
              <button key={t.key} type="button" onClick={() => setFormType(t.key as any)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all ${formType === t.key ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* ── Incoming Section ── */}
            {(formType === 'incoming' || formType === 'both') && (
              <div className="md:col-span-2 bg-blue-950/30 border border-blue-500/20 rounded-2xl p-4">
                <h4 className="text-blue-400 font-black mb-3 flex items-center gap-2">
                  <ArrowDownToLine className="w-4 h-4" /> بيانات الوارد
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <Field label="التسلسل" name="serialNumber" defaultValue={editingItem?.serialNumber} required />
                  <Field label="وارد القسم (رقم)" name="incomingSection" defaultValue={editingItem?.incomingSection} />
                  <Field label="تاريخ وارد القسم" name="incomingDate" type="date" defaultValue={editingItem?.incomingDate || today()} />
                  <Field label="الجهة الوارد منها" name="incomingSource" defaultValue={editingItem?.incomingSource} list="arch-src-list" required />
                  <datalist id="arch-src-list">{INCOMING_SOURCES.map(s => <option key={s} value={s} />)}</datalist>
                  <Field label="رقم الكتاب" name="incomingBookNo" defaultValue={editingItem?.incomingBookNo} required />
                  <Field label="تاريخ الكتاب" name="incomingBookDate" type="date" defaultValue={editingItem?.incomingBookDate || today()} required />
                </div>
                <div className="mt-3">
                  <label className="text-[10px] text-slate-400 mb-1 block font-bold">الموضوع <span className="text-rose-400">*</span></label>
                  <textarea name="subject" required rows={2} defaultValue={editingItem?.subject}
                    className="w-full bg-slate-900 border border-slate-600 rounded-xl p-3 text-sm text-white font-bold outline-none focus:border-blue-400 resize-none" />
                </div>
                <div className="grid grid-cols-3 gap-3 mt-3">
                  <div>
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">التصنيف</label>
                    <select name="category" defaultValue={editingItem?.category || ''}
                      className="w-full h-10 bg-slate-900 border border-slate-600 rounded-xl px-2 text-sm text-white font-bold focus:outline-none focus:border-blue-400">
                      <option value="">غير محدد</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">أحيل إلى</label>
                    <select name="referredTo" defaultValue={editingItem?.referredTo || ''}
                      className="w-full h-10 bg-slate-900 border border-slate-600 rounded-xl px-2 text-sm text-white font-bold focus:outline-none focus:border-blue-400">
                      <option value="">-</option>
                      {SECTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">ملف الحفظ</label>
                    <input name="saveLocation" defaultValue={editingItem?.saveLocation || ''}
                      className="w-full h-10 bg-slate-900 border border-slate-600 rounded-xl px-3 text-sm text-white font-bold focus:outline-none focus:border-blue-400" />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="text-[10px] text-slate-400 mb-1 block font-bold">رفع الكتاب الوارد (PDF / صورة)</label>
                  <FileDropZone label="ملف الكتاب الوارد" accept=".pdf,image/*" file={incomingFile}
                    onChange={setIncomingFile} />
                  {editingItem?.incomingFileName && !incomingFile && (
                    <p className="text-[10px] text-slate-400 mt-1">الملف الحالي: <span className="text-blue-400">{editingItem.incomingFileName}</span></p>
                  )}
                </div>
              </div>
            )}

            {/* ── Outgoing Section ── */}
            {(formType === 'outgoing' || formType === 'both') && (
              <div className="md:col-span-2 bg-emerald-950/30 border border-emerald-500/20 rounded-2xl p-4">
                <h4 className="text-emerald-400 font-black mb-3 flex items-center gap-2">
                  <ArrowUpFromLine className="w-4 h-4" /> بيانات الصادر
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="رقم الصادر" name="outgoingBookNo" defaultValue={editingItem?.outgoingBookNo} />
                  <Field label="تاريخ الصادر" name="outgoingBookDate" type="date" defaultValue={editingItem?.outgoingBookDate} />
                  <Field label="صادر إلى" name="outgoingDestination" defaultValue={editingItem?.outgoingDestination} />
                </div>
                {formType === 'outgoing' && (
                  <div className="mt-3">
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">الموضوع <span className="text-rose-400">*</span></label>
                    <textarea name="subject" required rows={2} defaultValue={editingItem?.subject}
                      className="w-full bg-slate-900 border border-slate-600 rounded-xl p-3 text-sm text-white font-bold outline-none focus:border-emerald-400 resize-none" />
                  </div>
                )}
                <div className="mt-3">
                  <label className="text-[10px] text-slate-400 mb-1 block font-bold">رفع نسخة الصادر (PDF / صورة)</label>
                  <FileDropZone label="ملف الكتاب الصادر" accept=".pdf,image/*" file={outgoingFile}
                    onChange={setOutgoingFile} />
                  {editingItem?.outgoingFileName && !outgoingFile && (
                    <p className="text-[10px] text-slate-400 mt-1">الملف الحالي: <span className="text-emerald-400">{editingItem.outgoingFileName}</span></p>
                  )}
                </div>
              </div>
            )}

            {/* ── Common Fields ── */}
            {formType === 'both' && (
              <div className="md:col-span-2 flex items-center gap-2">
                <input type="checkbox" name="hasOutgoing" id="hasOutgoing" defaultChecked={editingItem?.hasOutgoing ?? true} className="w-4 h-4 accent-emerald-500" />
                <label htmlFor="hasOutgoing" className="text-sm font-bold text-emerald-300">تم إصدار رد (صادر) على هذا الوارد</label>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">ملاحظات</label>
              <textarea name="notes" rows={2} defaultValue={editingItem?.notes || ''}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm text-white font-bold outline-none focus:border-emerald-500 resize-none" />
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <input type="checkbox" name="needsFollowUp" id="needsFollowUp" defaultChecked={editingItem?.needsFollowUp ?? false} className="w-4 h-4 accent-amber-500" />
              <label htmlFor="needsFollowUp" className="text-sm font-bold text-amber-300">يحتاج متابعة</label>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Field helper ──────────────────────────────────────────────────────────────
function Field({ label, name, type = 'text', defaultValue, required, list }: any) {
  return (
    <div>
      <label className="text-[10px] text-slate-400 mb-1 block font-bold">
        {label} {required && <span className="text-rose-400">*</span>}
      </label>
      <input
        type={type} name={name} required={required} defaultValue={defaultValue || ''} list={list}
        className="w-full h-10 bg-slate-900 border border-slate-600 rounded-xl px-3 text-sm text-white font-bold focus:outline-none focus:border-emerald-400"
      />
    </div>
  );
}