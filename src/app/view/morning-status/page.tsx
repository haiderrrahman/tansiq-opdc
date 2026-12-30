'use client';

import React, { useEffect, useMemo, useState } from 'react';
import PublicViewShell from '@/components/PublicViewShell';
import {
  DivisionMorningStatus,
  getTodayDateString,
  listenDailyMorningStatus,
} from '@/lib/morningStatus';
import { Calendar, Users, CheckCircle2, Clock, Plane, AlertTriangle } from 'lucide-react';

function MorningStatusReadOnlyBody() {
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [statusesMap, setStatusesMap] = useState<Record<string, DivisionMorningStatus>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsub = listenDailyMorningStatus(selectedDate, (map) => {
      setStatusesMap(map || {});
      setLoading(false);
    });
    const fallbackTimer = window.setTimeout(() => setLoading(false), 3500);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [selectedDate]);

  const divisionRows = useMemo(() => {
    return Object.values(statusesMap)
      .filter((d) => d && Array.isArray(d.records) && d.records.length > 0)
      .map((d) => {
        const recs = d.records || [];
        const total = recs.length;
        const present = recs.filter((r) => r.status === 'حضور' || r.status === 'زمنية').length;
        const leave = recs.filter((r) =>
          ['إجازة', 'أمومة', 'إجازة 5 سنوات', 'استراحة'].includes(String(r.status || ''))
        ).length;
        const sick = recs.filter((r) => ['مرضية', 'عجز طبي'].includes(String(r.status || ''))).length;
        const mission = recs.filter((r) => ['إيفاد', 'واجب عمل'].includes(String(r.status || ''))).length;
        const absent = recs.filter((r) => r.status === 'غياب').length;
        const deputed = recs.filter((r) => r.status === 'منسب خارج القسم').length;
        const pct = total ? Math.round((present / total) * 100) : 0;
        return {
          id: d.departmentId || d.id,
          name: d.departmentName || d.departmentId || 'شعبة',
          total,
          present,
          leave,
          sick,
          mission,
          absent,
          deputed,
          pct,
          updatedBy: (d as any).updatedByName || (d as any).submittedBy || '—',
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [statusesMap]);

  const totals = useMemo(() => {
    return divisionRows.reduce(
      (acc, r) => {
        acc.total += r.total;
        acc.present += r.present;
        acc.leave += r.leave;
        acc.sick += r.sick;
        acc.mission += r.mission;
        acc.absent += r.absent;
        return acc;
      },
      { total: 0, present: 0, leave: 0, sick: 0, mission: 0, absent: 0 }
    );
  }, [divisionRows]);

  const overallPct = totals.total ? Math.round((totals.present / totals.total) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* شريط اختيار التاريخ */}
      <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-5 h-5 text-emerald-600" />
          <span className="text-xs sm:text-sm font-black text-slate-900">تاريخ الموقف الصباحي:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono font-bold text-slate-900"
          />
        </div>
        <div className="text-xs font-bold text-slate-600">
          عدد الشعب والوحدات المرسلة للموقف: <strong className="text-emerald-600">{divisionRows.length}</strong>
        </div>
      </div>

      {/* بطاقات الإحصائيات الكلية */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>إجمالي الملاك</span>
            <Users className="w-4 h-4 text-cyan-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{totals.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-500/30">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
            <span>الحضور ({overallPct}%)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">{totals.present}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-500/30">
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-700">
            <span>الإجازات</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-2">{totals.leave}</div>
        </div>
        <div className="p-4 rounded-2xl bg-pink-950/40 border border-pink-500/30">
          <div className="text-[11px] font-bold text-pink-300">المرضيات</div>
          <div className="text-2xl font-black text-pink-300 mt-2">{totals.sick}</div>
        </div>
        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-500/30">
          <div className="flex items-center justify-between text-[11px] font-bold text-sky-700">
            <span>إيفاد / واجب</span>
            <Plane className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-black text-sky-700 mt-2">{totals.mission}</div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-500/30">
          <div className="flex items-center justify-between text-[11px] font-bold text-rose-700">
            <span>الغيابات</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-2">{totals.absent}</div>
        </div>
      </div>

      {/* جدول الموقف حسب الشعب والوحدات */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm font-bold text-slate-600">جاري تحميل الموقف الصباحي...</div>
        ) : divisionRows.length === 0 ? (
          <div className="py-16 text-center text-sm font-bold text-slate-600">
            لا توجد مواقف صباحية مسجلة لتاريخ ({selectedDate}) حتى الآن.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="bg-white text-slate-800 border-b border-slate-300">
                <tr>
                  <th className="p-3 font-black text-center w-12">ت</th>
                  <th className="p-3 font-black min-w-[220px]">الشعبة / الوحدة</th>
                  <th className="p-3 font-black text-center">الكلي</th>
                  <th className="p-3 font-black text-center text-emerald-700">الحضور</th>
                  <th className="p-3 font-black text-center text-amber-700">الإجازات</th>
                  <th className="p-3 font-black text-center text-pink-300">المرضيات</th>
                  <th className="p-3 font-black text-center text-sky-700">إيفاد / واجب</th>
                  <th className="p-3 font-black text-center text-rose-700">غياب</th>
                  <th className="p-3 font-black text-center">نسبة الحضور</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {divisionRows.map((r, idx) => (
                  <tr key={r.id || idx} className="hover:bg-slate-100 transition">
                    <td className="p-3 text-center text-slate-600 font-bold">{idx + 1}</td>
                    <td className="p-3 font-black text-slate-900">{r.name}</td>
                    <td className="p-3 text-center font-black text-slate-800">{r.total}</td>
                    <td className="p-3 text-center font-black text-emerald-700">{r.present}</td>
                    <td className="p-3 text-center font-bold text-amber-700">{r.leave}</td>
                    <td className="p-3 text-center font-bold text-pink-300">{r.sick}</td>
                    <td className="p-3 text-center font-bold text-sky-700">{r.mission}</td>
                    <td className="p-3 text-center font-bold text-rose-700">{r.absent}</td>
                    <td className="p-3 text-center">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 border border-emerald-500/30">
                        {r.pct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PublicMorningStatusViewPage() {
  return (
    <PublicViewShell
      viewKey="morning-status"
      title="الموقف الصباحي الكلي للقسم — استعراض كلي"
      subtitle="عرض إجمالي الحضور والإجازات والمواقف اليومية لجميع الشعب والوحدات (للاطلاع فقط)"
    >
      <MorningStatusReadOnlyBody />
    </PublicViewShell>
  );
}
