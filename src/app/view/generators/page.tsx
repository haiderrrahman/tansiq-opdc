'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicViewShell from '@/components/PublicViewShell';
import seedGenerators from '@/data/generators_seed.json';
import { Zap, Fuel, Gauge, CheckCircle2, Search, Calendar, Building2 } from 'lucide-react';

interface GeneratorRow {
  id?: string;
  province?: string;
  month?: string;
  registeredCount?: number;
  suppliedCount?: number;
  totalCapacityKV?: number;
  allocatedQuantity?: number;
  totalSuppliedActualLiters?: number;
  registeredGasOilActual?: number;
  notes?: string;
}

function GeneratorsReadOnlyBody() {
  const [items, setItems] = useState<GeneratorRow[]>((seedGenerators as GeneratorRow[]) || []);
  const [loading, setLoading] = useState(true);
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'system_settings', 'public_generators_view'),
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

  const activeMonth = monthFilter || months[0] || '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (activeMonth && activeMonth !== 'all' && String(it.month || '') !== activeMonth) return false;
      if (q) {
        const hay = `${it.province || ''} ${it.notes || ''} ${it.month || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeMonth, search]);

  const totals = useMemo(() => {
    const registered = filtered.reduce((a, g) => a + (Number(g.registeredCount) || 0), 0);
    const supplied = filtered.reduce((a, g) => a + (Number(g.suppliedCount) || 0), 0);
    const capacity = filtered.reduce((a, g) => a + (Number(g.totalCapacityKV) || 0), 0);
    const actualLiters = filtered.reduce((a, g) => a + (Number(g.totalSuppliedActualLiters) || 0), 0);
    const registeredGasOil = filtered.reduce((a, g) => a + (Number(g.registeredGasOilActual) || 0), 0);
    const supplyRate = registered > 0 ? Math.round((supplied / registered) * 100) : 0;
    return { registered, supplied, capacity, actualLiters, registeredGasOil, supplyRate };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* بطاقات المؤشرات */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>المولدات المسجلة</span>
            <Zap className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{totals.registered.toLocaleString('en-US')}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>المولدات المجهزة</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">{totals.supplied.toLocaleString('en-US')}</div>
        </div>
        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200">
          <div className="flex items-center justify-between text-xs font-bold text-sky-700">
            <span>القدرة الكلية (KV)</span>
            <Gauge className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-black text-sky-700 mt-2">{totals.capacity.toLocaleString('en-US')}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700">
            <span>الكمية المجهزة الفعلي (لتر)</span>
            <Fuel className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-700 mt-2">{totals.actualLiters.toLocaleString('en-US')}</div>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-700">
            <span>نسبة التجهيز</span>
            <Building2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-indigo-700 mt-2">{totals.supplyRate}%</div>
        </div>
      </div>

      {/* الفلاتر */}
      <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الفرع / المحافظة أو الملاحظات..."
            className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-900 focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-slate-500" />
          <select
            value={activeMonth}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-black text-slate-800"
          >
            {months.map((m) => (
              <option key={m} value={m}>شهر {m}</option>
            ))}
            <option value="all">كل الأشهر</option>
          </select>
        </div>
      </div>

      {/* الجدول */}
      <div className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="p-3 font-black w-12">ت</th>
                <th className="p-3 font-black">الفرع / المحافظة</th>
                <th className="p-3 font-black">الشهر</th>
                <th className="p-3 font-black">المسجلة</th>
                <th className="p-3 font-black">المجهزة</th>
                <th className="p-3 font-black">القدرة الكلية (KV)</th>
                <th className="p-3 font-black">الحصة المخصصة</th>
                <th className="p-3 font-black">المجهز الفعلي (لتر)</th>
                <th className="p-3 font-black">زيت الغاز المسجل</th>
                <th className="p-3 font-black">الملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-slate-500 font-bold">جاري تحميل موقف المولدات...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-slate-500 font-bold">لا توجد بيانات مطابقة.</td>
                </tr>
              ) : (
                <>
                  {filtered.map((g, idx) => (
                    <tr key={g.id || `${g.province}-${g.month}-${idx}`} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-bold text-slate-500">{idx + 1}</td>
                      <td className="p-3 font-black text-slate-900">{g.province || '—'}</td>
                      <td className="p-3 font-mono font-bold text-slate-600">{g.month || '—'}</td>
                      <td className="p-3 font-mono font-bold text-slate-800">{(Number(g.registeredCount) || 0).toLocaleString('en-US')}</td>
                      <td className="p-3 font-mono font-black text-emerald-700">{(Number(g.suppliedCount) || 0).toLocaleString('en-US')}</td>
                      <td className="p-3 font-mono font-bold text-sky-700">{(Number(g.totalCapacityKV) || 0).toLocaleString('en-US')}</td>
                      <td className="p-3 font-mono font-bold text-slate-700">{(Number(g.allocatedQuantity) || 0).toLocaleString('en-US')}</td>
                      <td className="p-3 font-mono font-black text-amber-700">{(Number(g.totalSuppliedActualLiters) || 0).toLocaleString('en-US')}</td>
                      <td className="p-3 font-mono font-bold text-slate-700">{(Number(g.registeredGasOilActual) || 0).toLocaleString('en-US')}</td>
                      <td className="p-3 font-semibold text-slate-600 max-w-[200px]">{g.notes || '—'}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300">
                    <td colSpan={3} className="p-3">المجموع الكلي ({filtered.length} فرع)</td>
                    <td className="p-3 font-mono">{totals.registered.toLocaleString('en-US')}</td>
                    <td className="p-3 font-mono text-emerald-700">{totals.supplied.toLocaleString('en-US')}</td>
                    <td className="p-3 font-mono text-sky-700">{totals.capacity.toLocaleString('en-US')}</td>
                    <td className="p-3">—</td>
                    <td className="p-3 font-mono text-amber-700">{totals.actualLiters.toLocaleString('en-US')}</td>
                    <td className="p-3 font-mono">{totals.registeredGasOil.toLocaleString('en-US')}</td>
                    <td className="p-3">نسبة التجهيز: {totals.supplyRate}%</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function PublicGeneratorsViewPage() {
  return (
    <PublicViewShell
      viewKey="generators"
      title="موقف المولدات السكنية — شعبة المتابعة اللوجستية (استعراض كلي)"
      subtitle="عرض رسمي مباشر للموقف الشهري للمولدات السكنية والكميات المجهزة حسب الفروع — قراءة فقط"
    >
      <GeneratorsReadOnlyBody />
    </PublicViewShell>
  );
}
