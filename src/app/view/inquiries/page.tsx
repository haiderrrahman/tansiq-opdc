'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicViewShell from '@/components/PublicViewShell';
import { Search, Inbox, CheckCircle2, Clock, Building2 } from 'lucide-react';

interface PublicInquiryItem {
  id: string;
  trackingCode?: string;
  number?: string;
  date?: string;
  party?: string;
  applicantName?: string;
  subject?: string;
  department?: string;
  status?: string;
  actionTaken?: string;
  createdAt?: any;
}

function InquiriesReadOnlyBody() {
  const [items, setItems] = useState<PublicInquiryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let primary: PublicInquiryItem[] = [];
    let mirror: PublicInquiryItem[] = [];

    const merge = () => {
      const byId = new Map<string, PublicInquiryItem>();
      mirror.forEach((x) => byId.set(x.id, x));
      primary.forEach((x) => byId.set(x.id, x));
      const merged = Array.from(byId.values()).sort((a, b) => {
        const da = String(a.date || a.createdAt || '');
        const dbStr = String(b.date || b.createdAt || '');
        return dbStr.localeCompare(da);
      });
      setItems(merged);
      setLoading(false);
    };

    // 1. قراءة ملخص الاستعلامات الرسمي المجهّز للاطلاع (بدون أرقام هواتف أو ملاحظات خاصة)
    const uMirror = onSnapshot(
      collection(db, 'developer_chats', 'public_inquiries_view', 'messages'),
      (snap) => {
        mirror = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        merge();
      },
      () => merge()
    );

    // 2. قراءة مباشرة من admin_inquiries في حال كان الزائر مسجلاً بحساب مخوّل
    const uPrimary = onSnapshot(
      collection(db, 'admin_inquiries'),
      (snap) => {
        primary = snap.docs.map((d) => {
          const data: any = d.data() || {};
          return {
            id: d.id,
            trackingCode: data.trackingCode || data.code || d.id.slice(0, 8),
            number: data.bookNumber || data.number || data.refNumber || '',
            date: data.date || data.bookDate || (typeof data.createdAt === 'string' ? data.createdAt.slice(0, 10) : ''),
            party: data.entity || data.party || data.fromEntity || '',
            applicantName: data.applicantName || data.visitorName || data.name || '',
            subject: data.subject || data.title || data.summary || '',
            department: data.department || data.targetDepartment || data.assignedDivision || '',
            status: data.status || 'قيد المتابعة',
            actionTaken: data.actionTaken || data.resolution || '',
            createdAt: data.createdAt,
          };
        });
        merge();
      },
      () => merge()
    );

    return () => {
      uMirror();
      uPrimary();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const st = String(it.status || '').trim();
      if (statusFilter === 'done' && !/(منجز|مكتمل|مغلق|تم)/.test(st)) return false;
      if (statusFilter === 'pending' && /(منجز|مكتمل|مغلق|تم)/.test(st)) return false;
      if (q) {
        const hay = `${it.trackingCode || ''} ${it.number || ''} ${it.party || ''} ${it.applicantName || ''} ${it.subject || ''} ${it.department || ''} ${it.actionTaken || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, search]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const done = filtered.filter((it) => /(منجز|مكتمل|مغلق|تم)/.test(String(it.status || ''))).length;
    const pending = total - done;
    return { total, done, pending, pct: total ? Math.round((done / total) * 100) : 0 };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span>إجمالي الاستعلامات</span>
            <Inbox className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-black text-white mt-2">{stats.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/30">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
            <span>منجز / مكتمل</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-300 mt-2">{stats.done}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/30">
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span>قيد المتابعة</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-300 mt-2">{stats.pending}</div>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-500/30">
          <div className="text-xs font-bold text-indigo-300">نسبة الإنجاز</div>
          <div className="text-2xl font-black text-indigo-200 mt-2">{stats.pct}%</div>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالموضوع، الجهة، رقم الكتاب، أو الشعبة المعنية..."
            className="w-full h-10 pr-10 pl-3 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div className="flex gap-2">
          {([
            ['all', 'الكل'],
            ['pending', 'قيد المتابعة'],
            ['done', 'منجز'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                statusFilter === k
                  ? 'bg-sky-600 text-white border-sky-500'
                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm font-bold text-slate-400">جاري تحميل سجل الاستعلامات...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm font-bold text-slate-400">
            لا توجد سجلات استعلامات معروضة حالياً.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-900 text-slate-200 border-b border-slate-700">
                <tr>
                  <th className="p-3 font-black text-center w-12">ت</th>
                  <th className="p-3 font-black whitespace-nowrap">الرقم / الرمز</th>
                  <th className="p-3 font-black whitespace-nowrap">التاريخ</th>
                  <th className="p-3 font-black min-w-[160px]">الجهة / المراجع</th>
                  <th className="p-3 font-black min-w-[260px]">الموضوع</th>
                  <th className="p-3 font-black whitespace-nowrap">الشعبة المعنية</th>
                  <th className="p-3 font-black min-w-[200px]">الإجراء المتخذ</th>
                  <th className="p-3 font-black text-center whitespace-nowrap">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((it, idx) => {
                  const isDone = /(منجز|مكتمل|مغلق|تم)/.test(String(it.status || ''));
                  return (
                    <tr key={it.id || idx} className="hover:bg-slate-800/50 transition">
                      <td className="p-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                      <td className="p-3 font-mono text-sky-300 font-bold whitespace-nowrap">{it.number || it.trackingCode || '—'}</td>
                      <td className="p-3 font-mono text-slate-300 whitespace-nowrap">{it.date || '—'}</td>
                      <td className="p-3 font-bold text-white">{it.party || it.applicantName || '—'}</td>
                      <td className="p-3 text-slate-200">{it.subject || '—'}</td>
                      <td className="p-3 text-cyan-300 font-bold whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          {it.department || '—'}
                        </span>
                      </td>
                      <td className="p-3 text-slate-300">{it.actionTaken || '—'}</td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                            isDone
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {it.status || 'قيد المتابعة'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PublicInquiriesViewPage() {
  return (
    <PublicViewShell
      viewKey="inquiries"
      title="سجل الاستعلامات المركزي — استعراض كلي"
      subtitle="متابعة حالة الاستعلامات والمعاملات الرسمية (للاطلاع فقط مع حماية البيانات الشخصية)"
    >
      <InquiriesReadOnlyBody />
    </PublicViewShell>
  );
}
