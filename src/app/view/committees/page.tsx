'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicViewShell from '@/components/PublicViewShell';
import {
  CommitteeItem,
  normalizeCommitteeStatus,
  resolveCommitteeWorkplace,
  dedupeCommitteesForExport,
  PERM_COMMITTEE_DEFINITIONS,
} from '@/lib/committeesReports';
import { Search, CheckCircle2, Clock, AlertTriangle, Layers, Eye, X, Building2 } from 'lucide-react';

function CommitteesReadOnlyBody() {
  const [items, setItems] = useState<CommitteeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState<'all' | 'temp' | 'perm'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'منجز' | 'مستمر' | 'متأخر'>('all');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CommitteeItem | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'committees'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }) as CommitteeItem)
          .filter((c: any) => c && c.isDeleted !== true && c.deleted !== true);
        setItems(dedupeCommitteesForExport(list));
        setLoading(false);
      },
      (err) => {
        console.warn('[view/committees] snapshot error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const enriched = useMemo(() => {
    return items.map((c) => {
      const isPerm = Boolean(
        c.isPermanent ||
          c.permanentKey ||
          (c.type && String(c.type).includes('دائم')) ||
          (c.sheetName && c.sheetName !== 'ورقة1' && !String(c.sheetName).includes('الاوامر'))
      );
      const normStatus = normalizeCommitteeStatus(
        c.status || c.statusRaw,
        c.legalRecommendations,
        c.notes,
        c.headResponse,
        c
      );
      const entity = resolveCommitteeWorkplace(c) || 'غير محدد';
      const permDefTitle = c.permanentKey
        ? PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === c.permanentKey)?.title || ''
        : '';
      const displayName = String(c.name || c.permanentTitle || c.title || permDefTitle || c.subject || '—').trim();
      return { ...c, _isPerm: isPerm, _normStatus: normStatus, _entity: entity, _displayName: displayName };
    });
  }, [items]);

  const entities = useMemo(() => {
    const s = new Set<string>();
    enriched.forEach((c) => {
      if (c._entity && c._entity !== 'غير محدد') s.add(c._entity);
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((c) => {
      if (modeFilter === 'perm' && !c._isPerm) return false;
      if (modeFilter === 'temp' && c._isPerm) return false;
      if (statusFilter !== 'all' && c._normStatus !== statusFilter) return false;
      if (entityFilter !== 'all' && c._entity !== entityFilter) return false;
      if (q) {
        const hay = `${c._displayName} ${c.subject || ''} ${c.headAndMembers || ''} ${c.orderNumber || ''} ${c._entity} ${c.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, modeFilter, statusFilter, entityFilter, search]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const done = filtered.filter((c) => c._normStatus === 'منجز').length;
    const delayed = filtered.filter((c) => c._normStatus === 'متأخر').length;
    const active = total - done - delayed;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { total, done, active, delayed, pct };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* بطاقات الإحصائيات الكلية */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span>إجمالي اللجان والقضايا</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-white mt-2">{stats.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/30">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
            <span>منجز</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-300 mt-2">{stats.done}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/30">
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span>قيد الإنجاز / مستمر</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-300 mt-2">{stats.active}</div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30">
          <div className="flex items-center justify-between text-xs font-bold text-rose-300">
            <span>متأخر</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-300 mt-2">{stats.delayed}</div>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-500/30 col-span-2 lg:col-span-1">
          <div className="text-xs font-bold text-indigo-300">نسبة الإنجاز الكلية</div>
          <div className="text-2xl font-black text-indigo-200 mt-2">{stats.pct}%</div>
        </div>
      </div>

      {/* شريط الفلاتر والبحث */}
      <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم اللجنة، الموضوع، رقم الأمر، رئيس اللجنة أو الجهة..."
            className="w-full h-10 pr-10 pl-3 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {([
            ['all', 'الكل'],
            ['temp', 'اللجان المؤقتة'],
            ['perm', 'اللجان الدائمية'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setModeFilter(k)}
              className={`px-3 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                modeFilter === k
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
              }`}
            >
              {lbl}
            </button>
          ))}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-10 px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
          >
            <option value="all">جميع الحالات</option>
            <option value="منجز">منجز</option>
            <option value="مستمر">مستمر</option>
            <option value="متأخر">متأخر</option>
          </select>
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="h-10 px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white max-w-[230px]"
          >
            <option value="all">كافة الهيئات والفروع</option>
            {entities.map((ent) => (
              <option key={ent} value={ent}>{ent}</option>
            ))}
          </select>
        </div>
      </div>

      {/* الجدول الشامل (قراءة فقط) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm font-bold text-slate-400">جاري تحميل اللجان...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm font-bold text-slate-400">لا توجد لجان مطابقة لمعايير البحث</div>
        ) : (
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-900 text-slate-200 border-b border-slate-700">
                <tr>
                  <th className="p-3 font-black text-center w-12">ت</th>
                  <th className="p-3 font-black min-w-[200px]">اسم اللجنة</th>
                  <th className="p-3 font-black whitespace-nowrap">النوع</th>
                  <th className="p-3 font-black whitespace-nowrap">رقم الأمر / الإحالة</th>
                  <th className="p-3 font-black whitespace-nowrap">التاريخ</th>
                  <th className="p-3 font-black min-w-[220px]">رئيس وأعضاء اللجنة</th>
                  <th className="p-3 font-black min-w-[260px]">الموضوع</th>
                  <th className="p-3 font-black whitespace-nowrap">الجهة / الفرع</th>
                  <th className="p-3 font-black text-center whitespace-nowrap">الحالة</th>
                  <th className="p-3 font-black text-center w-16">عرض</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((c, idx) => (
                  <tr
                    key={c.id || idx}
                    onClick={() => setSelected(c)}
                    className="hover:bg-slate-800/60 transition cursor-pointer"
                  >
                    <td className="p-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                    <td className="p-3 font-black text-white">{c._displayName}</td>
                    <td className="p-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${c._isPerm ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'}`}>
                        {c._isPerm ? 'دائمية' : 'مؤقتة'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-200 whitespace-nowrap">{c.orderNumber || c.adminOrderNumber || '—'}</td>
                    <td className="p-3 font-mono text-slate-300 whitespace-nowrap">{c.orderDate || c.adminOrderDate || '—'}</td>
                    <td className="p-3 text-slate-300 max-w-[260px] line-clamp-2">{c.headAndMembers || c.headName || '—'}</td>
                    <td className="p-3 text-slate-200 max-w-[320px]">{c.subject || '—'}</td>
                    <td className="p-3 text-cyan-300 font-bold whitespace-nowrap">{c._entity}</td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                          c._normStatus === 'منجز'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : c._normStatus === 'متأخر'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {c._normStatus}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setSelected(c); }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/30 text-emerald-400"
                        title="عرض التفاصيل"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* نافذة تفاصيل اللجنة (قراءة فقط) */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <span className="text-[11px] font-black text-emerald-400 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" />
                  {resolveCommitteeWorkplace(selected) || 'قسم التنسيق والمتابعة المركزي'}
                </span>
                <h3 className="text-base font-black text-white mt-1">{(selected as any)._displayName || selected.name}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                ['رقم الأمر / الإحالة', selected.orderNumber || selected.adminOrderNumber || '—'],
                ['تاريخ الأمر / الإحالة', selected.orderDate || selected.adminOrderDate || '—'],
                ['حالة اللجنة', (selected as any)._normStatus || selected.status || 'مستمر'],
                ['المصادقة', selected.dgApproval || '—'],
                ['رفع التوصيات للقانونية', selected.legalRecommendations || '—'],
                ['صدر الأمر الإداري بالتوصيات', selected.orderIssued || '—'],
              ].map(([k, v]) => (
                <div key={k} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400">{k}</div>
                  <div className="font-black text-white mt-0.5">{v}</div>
                </div>
              ))}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 sm:col-span-2">
                <div className="text-[10px] font-bold text-slate-400">رئيس وأعضاء اللجنة</div>
                <div className="font-bold text-slate-200 mt-1 whitespace-pre-wrap">{selected.headAndMembers || selected.headName || '—'}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 sm:col-span-2">
                <div className="text-[10px] font-bold text-slate-400">موضوع اللجنة</div>
                <div className="font-bold text-slate-200 mt-1 whitespace-pre-wrap">{selected.subject || '—'}</div>
              </div>
              {(selected.followupInquiries || selected.headResponse || selected.notes) && (
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 sm:col-span-2 space-y-2">
                  {selected.followupInquiries && (
                    <div><span className="text-slate-400 font-bold">إجراءاتنا: </span><span className="text-slate-200 font-bold">{selected.followupInquiries}</span></div>
                  )}
                  {selected.headResponse && (
                    <div><span className="text-slate-400 font-bold">إجابة رئيس اللجنة: </span><span className="text-slate-200 font-bold">{selected.headResponse}</span></div>
                  )}
                  {selected.notes && (
                    <div><span className="text-slate-400 font-bold">ملاحظات: </span><span className="text-slate-200 font-bold">{selected.notes}</span></div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PublicCommitteesViewPage() {
  return (
    <PublicViewShell
      viewKey="committees"
      title="موقف اللجان التحقيقية والدائمية — استعراض كلي"
      subtitle="عرض شامل ومباشر لموقف وإحصائيات اللجان التحقيقية (للاطلاع فقط بدون تعديل أو إضافة)"
    >
      <CommitteesReadOnlyBody />
    </PublicViewShell>
  );
}
