'use client';

/**
 * موافقات إجازات الموظفين من الموقف الصباحي (مدير القسم).
 * قائمة مرتبة حسب الشعبة: «بانتظار موافقتك» ثم «تمت المصادقة».
 * عند الموافقة تختفي الإجازة من الانتظار فوراً وتنتقل إلى «تمت المصادقة».
 */

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, ShieldCheck, Sun, Plus, Loader2, CheckCheck, Search, ChevronDown } from 'lucide-react';
import { globalShowConfirm } from '@/components/UIProvider';

import type { MorningLeaveRow } from '@/lib/leaveApprovals';
export type LeaveApprovalRow = MorningLeaveRow;

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const dayTitle = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  if (!y) return key;
  const dt = new Date(y, m - 1, d);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t.getTime() - dt.getTime()) / 86400000);
  const rel = diff === 0 ? 'اليوم' : diff === 1 ? 'أمس' : DAYS[dt.getDay()];
  return `${rel} — ${d}/${m}/${y}`;
};

const fmtTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'ص' : 'م'} — ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

export default function MorningLeaveApprovalsPanel({
  rows,
  canApprove,
  approvingId,
  onApprove,
  dateLabel,
  alwaysShow = false,
}: {
  rows: LeaveApprovalRow[];
  canApprove: boolean;
  approvingId: string | null;
  onApprove: (row: LeaveApprovalRow) => Promise<void>;
  /** عنوان فرعي (مثلاً تاريخ اليوم)؛ إذا كانت القائمة لعدة أيام تُجمَّع حسب التاريخ */
  dateLabel?: string;
  /** عرض اللوحة دائماً حتى لو لم توجد إجازات */
  alwaysShow?: boolean;
}) {
  const pending = useMemo(() => rows.filter((r) => !r.approved), [rows]);
  const approved = useMemo(() => rows.filter((r) => r.approved).sort((a, b) => String(b.approvedAt || '').localeCompare(String(a.approvedAt || ''))), [rows]);
  const [tab, setTab] = useState<'pending' | 'approved'>('pending');
  const [q, setQ] = useState('');
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [open, setOpen] = useState(true);

  const list = (tab === 'pending' ? pending : approved).filter((r) =>
    !q.trim() || `${r.employeeName} ${r.departmentName} ${r.unit || ''} ${r.notes || ''}`.includes(q.trim())
  );

  // عدة أيام: تجميع حسب التاريخ (الأحدث أولاً) مع اسم الشعبة على كل موظف؛ يوم واحد: تجميع حسب الشعبة
  const multiDay = useMemo(() => new Set(rows.map((r) => r.date)).size > 1, [rows]);
  const groups = useMemo(() => {
    const g = new Map<string, LeaveApprovalRow[]>();
    list.forEach((r) => {
      const k = multiDay ? r.date : (r.departmentShortName || r.departmentName || 'غير محدد');
      g.set(k, [...(g.get(k) || []), r]);
    });
    const entries = Array.from(g.entries());
    if (multiDay) entries.sort((a, b) => b[0].localeCompare(a[0]));
    return entries;
  }, [list, multiDay]);

  const approveAll = () => {
    const targets = pending.filter((r) => list.includes(r));
    if (!targets.length) return;
    globalShowConfirm(
      `ستتم الموافقة على ${targets.length} إجازة دفعة واحدة وإبلاغ وحدة البصمة والشعب المعنية. هل أنت متأكد؟`,
      async () => {
        setBulk({ done: 0, total: targets.length });
        for (let i = 0; i < targets.length; i++) {
          await onApprove(targets[i]);
          setBulk({ done: i + 1, total: targets.length });
        }
        setBulk(null);
      },
      undefined,
      { title: 'موافقة على الكل', confirmText: 'نعم، موافقة على الكل', cancelText: 'إلغاء' } as any
    );
  };

  if (rows.length === 0 && !alwaysShow) return null;

  return (
    <section dir="rtl" className="no-print rounded-3xl border-2 border-gold-300 dark:border-gold-700/60 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      {/* الترويسة */}
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-3 px-4 sm:px-6 py-4 bg-gold-50 dark:bg-gold-950/30 text-right">
        <span className="w-12 h-12 rounded-2xl bg-gold-500 text-white flex items-center justify-center shrink-0 shadow">
          <ShieldCheck className="w-7 h-7" aria-hidden />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-lg sm:text-xl font-black text-slate-900 dark:text-white">موافقات إجازات الموظفين</span>
          <span className="block text-sm font-bold text-slate-600 dark:text-slate-300">{dateLabel || 'من الموقف الصباحي لكل الشعب'}</span>
        </span>
        {pending.length > 0 ? (
          <span className="px-3 py-1.5 rounded-full bg-rose-600 text-white text-sm font-black shrink-0">{pending.length} بانتظار</span>
        ) : (
          <span className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-sm font-black shrink-0">الكل مصادق ✓</span>
        )}
        <ChevronDown className={`w-6 h-6 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div className="p-3 sm:p-5 space-y-4">
          {/* التبويبات */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div className="grid grid-cols-2 gap-2 flex-1 sm:flex-none sm:w-auto" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'pending'} onClick={() => setTab('pending')}
                className={`h-12 px-2 sm:px-4 rounded-xl text-[15px] sm:text-base font-black flex items-center justify-center gap-1.5 sm:gap-2 border-2 ${tab === 'pending' ? 'bg-gold-500 border-gold-500 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                <Clock className="w-5 h-5 shrink-0" aria-hidden /> <span className="whitespace-nowrap"><span className="hidden sm:inline">بانتظار الموافقة</span><span className="sm:hidden">بالانتظار</span> ({pending.length})</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === 'approved'} onClick={() => setTab('approved')}
                className={`h-12 px-2 sm:px-4 rounded-xl text-[15px] sm:text-base font-black flex items-center justify-center gap-1.5 sm:gap-2 border-2 ${tab === 'approved' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden /> <span className="whitespace-nowrap"><span className="hidden sm:inline">تمت المصادقة</span><span className="sm:hidden">الموافق عليها</span> ({approved.length})</span>
              </button>
            </div>
            <div className="relative flex-1">
              <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث باسم الموظف أو الشعبة"
                className="w-full h-12 pr-10 pl-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white" />
            </div>
            {canApprove && tab === 'pending' && pending.length > 1 && (
              <button type="button" onClick={approveAll} disabled={!!bulk || !!approvingId}
                className="h-12 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-black flex items-center justify-center gap-2 disabled:opacity-60">
                {bulk ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <CheckCheck className="w-5 h-5" aria-hidden />}
                {bulk ? `جارٍ الموافقة ${bulk.done}/${bulk.total}` : `موافقة على الكل (${list.filter((r) => !r.approved).length})`}
              </button>
            )}
          </div>

          {!canApprove && tab === 'pending' && pending.length > 0 && (
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">الموافقة من صلاحية مدير القسم. يمكنك متابعة حالة الإجازات هنا.</p>
          )}

          {/* القائمة */}
          {list.length === 0 ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" aria-hidden />
              <p className="mt-3 text-lg font-black text-slate-800 dark:text-slate-100">
                {tab === 'pending' ? (q ? 'لا توجد نتائج' : 'لا توجد إجازات بانتظار الموافقة') : 'لم تتم المصادقة على أي إجازة بعد'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {groups.map(([dept, items]) => (
                <div key={dept}>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-1.5 h-6 rounded-full bg-petrol-600" aria-hidden />
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">{multiDay ? dayTitle(dept) : dept}</h3>
                    <span className="text-sm font-bold text-slate-500 dark:text-slate-400">({items.length})</span>
                  </div>
                  <ul className="grid gap-2 lg:grid-cols-2">
                    {items.map((r) => {
                      const busy = approvingId === r.leaveDocId;
                      return (
                        <li key={r.leaveDocId}
                          className={`flex flex-col sm:flex-row sm:items-center gap-3 p-3 sm:p-4 rounded-2xl border-2 ${r.approved ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60'}`}>
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${r.kind === 'مرضية' ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300' : 'bg-gold-100 text-gold-800 dark:bg-gold-950 dark:text-gold-300'}`}>
                              {r.kind === 'مرضية' ? <Plus className="w-6 h-6" aria-hidden /> : <Sun className="w-6 h-6" aria-hidden />}
                            </span>
                            <div className="min-w-0">
                              <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">{r.employeeName}</div>
                              <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
                                {r.kind === 'مرضية' ? 'إجازة مرضية' : 'إجازة اعتيادية'}
                                {multiDay ? ` • ${r.departmentShortName}` : ''}
                                {r.unit ? ` • ${r.unit}` : ''}
                              </div>
                              {r.notes && r.notes !== r.kind && (
                                <div className="text-sm text-slate-700 dark:text-slate-200 mt-0.5">{r.notes}</div>
                              )}
                              {r.approved ? (
                                <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                                  ✓ تمت الموافقة{r.approvedAt ? ` — ${fmtTime(r.approvedAt)}` : ''}{r.approvedBy && r.approvedBy !== 'مدير قسم التنسيق والمتابعة المركزي' ? ` — ${r.approvedBy}` : ''}
                                </div>
                              ) : r.submittedBy ? (
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">رفعها: {r.submittedBy}</div>
                              ) : null}
                            </div>
                          </div>
                          {canApprove && !r.approved && (
                            <button type="button" disabled={busy || !!bulk} onClick={() => onApprove(r)}
                              className="h-12 sm:w-36 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-black flex items-center justify-center gap-2 shrink-0 disabled:opacity-60">
                              {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <CheckCircle2 className="w-5 h-5" aria-hidden />}
                              {busy ? 'جارٍ…' : 'موافقة'}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
