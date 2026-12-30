'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicViewShell from '@/components/PublicViewShell';
import seedMarchMinisterRaw from '@/data/minister_letters_2026_03_seed.json';
import { FileText, CheckCircle2, Clock, AlertTriangle, Search, Building2, Calendar } from 'lucide-react';

interface MinisterItem {
  id?: string;
  department?: string;
  bookNumberDate?: string;
  subject?: string;
  source?: string;
  concernedParty?: string;
  executionStatus?: string;
  rawStatus?: string;
  nonExecutionReason?: string;
  month?: string;
}

function normalizeMinisterStatus(item: MinisterItem): 'منجز' | 'قيد الإجراء' | 'غير منجز' {
  const s = String(item.executionStatus || item.rawStatus || '').trim();
  if (s.includes('غير منجز') || s.includes('متأخر') || s.includes('لم ينجز')) return 'غير منجز';
  if (s.includes('منجز') || s.includes('مكتمل') || s.includes('تم ')) return 'منجز';
  return 'قيد الإجراء';
}

function MinisterReportReadOnlyBody() {
  const [items, setItems] = useState<MinisterItem[]>((seedMarchMinisterRaw as any)?.items || []);
  const [loading, setLoading] = useState(true);
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'منجز' | 'قيد الإجراء' | 'غير منجز'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'system_settings', 'public_minister_report_view'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (Array.isArray(data?.items) && data.items.length > 0) {
            setItems(data.items);
          }
        }
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const months = useMemo(() => {
    const s = new Set<string>();
    items.forEach((it) => { if (it.month) s.add(String(it.month)); });
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const departments = useMemo(() => {
    const s = new Set<string>();
    items.forEach((it) => { if (it.department) s.add(String(it.department).trim()); });
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (monthFilter !== 'all' && String(it.month || '') !== monthFilter) return false;
      if (deptFilter !== 'all' && String(it.department || '').trim() !== deptFilter) return false;
      const st = normalizeMinisterStatus(it);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const hay = `${it.department || ''} ${it.bookNumberDate || ''} ${it.subject || ''} ${it.source || ''} ${it.concernedParty || ''} ${it.rawStatus || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, monthFilter, deptFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const done = filtered.filter((it) => normalizeMinisterStatus(it) === 'منجز').length;
    const notDone = filtered.filter((it) => normalizeMinisterStatus(it) === 'غير منجز').length;
    const inProgress = total - done - notDone;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, notDone, pct };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* بطاقات الإحصائيات */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>إجمالي الكتب والتوجيهات</span>
            <FileText className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{stats.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>منجز</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">{stats.done}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700">
            <span>قيد الإجراء</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-2">{stats.inProgress}</div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700">
            <span>غير منجز / متأخر</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-2">{stats.notDone}</div>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-700">
            <span>نسبة الإنجاز</span>
            <Building2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-indigo-700 mt-2">{stats.pct}%</div>
        </div>
      </div>

      {/* شريط الفلاتر والبحث */}
      <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالموضوع أو رقم الكتاب أو الهيأة أو المصدر..."
            className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-slate-500" />
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-black text-slate-800"
          >
            <option value="all">كل الأشهر ({months.length})</option>
            {months.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-black text-slate-800 max-w-[220px]"
        >
          <option value="all">كل الهيآت والفروع ({departments.length})</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-black text-slate-800"
        >
          <option value="all">كل الحالات</option>
          <option value="منجز">منجز</option>
          <option value="قيد الإجراء">قيد الإجراء</option>
          <option value="غير منجز">غير منجز</option>
        </select>
      </div>

      {/* الجدول الرسمي */}
      <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="p-3 font-black w-12">ت</th>
                <th className="p-3 font-black">الهيأة / الفرع</th>
                <th className="p-3 font-black">العدد والتاريخ</th>
                <th className="p-3 font-black">الموضوع</th>
                <th className="p-3 font-black">المصدر / الجهة المعنية</th>
                <th className="p-3 font-black">الموقف التنفيذي</th>
                <th className="p-3 font-black">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500 font-bold">جاري تحميل تقرير السيد الوزير...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500 font-bold">لا توجد سجلات مطابقة.</td>
                </tr>
              ) : (
                filtered.map((it, idx) => {
                  const st = normalizeMinisterStatus(it);
                  const stCls =
                    st === 'منجز'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : st === 'غير منجز'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200';
                  return (
                    <tr key={it.id || idx} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-bold text-slate-500">{idx + 1}</td>
                      <td className="p-3 font-black text-slate-900">{it.department || '—'}</td>
                      <td className="p-3 font-mono font-bold text-indigo-700 whitespace-nowrap">{it.bookNumberDate || '—'}</td>
                      <td className="p-3 font-bold text-slate-800 max-w-[260px]">{it.subject || '—'}</td>
                      <td className="p-3 font-semibold text-slate-600">
                        <div>{it.source || '—'}</div>
                        {it.concernedParty && <div className="text-[11px] text-slate-500">{it.concernedParty}</div>}
                      </td>
                      <td className="p-3 font-semibold text-slate-700 max-w-[240px]">
                        {it.rawStatus || it.nonExecutionReason || '—'}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg border text-xs font-black ${stCls}`}>{st}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function PublicMinisterReportViewPage() {
  return (
    <PublicViewShell
      viewKey="minister-report"
      title="تقرير السيد الوزير — شعبة المتابعة اللوجستية (استعراض كلي)"
      subtitle="عرض رسمي مباشر لكتب وتوجيهات السيد الوزير ومواقف الإنجاز للهيآت والفروع — قراءة فقط"
    >
      <MinisterReportReadOnlyBody />
    </PublicViewShell>
  );
}
