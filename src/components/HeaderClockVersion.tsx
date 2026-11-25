'use client';

/**
 * ساعة وتاريخ حيّان + رقم الإصدار (يفتح سجل التحديثات) + نافذة «ما الجديد» تظهر مرة واحدة بعد كل تحديث.
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, Wrench, TrendingUp } from 'lucide-react';
import { CURRENT_VERSION } from '@/lib/appVersion';
import type { RELEASES as ReleasesT } from '@/lib/releaseNotes';

const SEEN_KEY = 'opdc_seen_version';

const TYPE_UI = {
  new: { label: 'جديد', cls: 'bg-petrol-100 text-petrol-900 dark:bg-petrol-900/60 dark:text-petrol-100', icon: <Sparkles className="w-4 h-4" aria-hidden /> },
  improve: { label: 'تحسين', cls: 'bg-gold-100 text-gold-900 dark:bg-gold-900/40 dark:text-gold-100', icon: <TrendingUp className="w-4 h-4" aria-hidden /> },
  fix: { label: 'إصلاح', cls: 'bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-100', icon: <Wrench className="w-4 h-4" aria-hidden /> },
} as const;

function fmtNow(d: Date) {
  try {
    return {
      time: d.toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true }),
      date: d.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' }),
      short: `${d.getDate()}/${d.getMonth() + 1}`,
    };
  } catch {
    const p = (n: number) => String(n).padStart(2, '0');
    return { time: `${p(d.getHours())}:${p(d.getMinutes())}`, date: `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`, short: `${d.getDate()}/${d.getMonth() + 1}` };
  }
}

export default function HeaderClockVersion() {
  const [now, setNow] = useState<Date | null>(null);
  const [open, setOpen] = useState<null | 'whatsnew' | 'history'>(null);
  // سجل التحديثات يُحمَّل فقط عند فتح النافذة
  const [RELEASES, setReleases] = useState<typeof ReleasesT>([]);
  useEffect(() => {
    if (!open || RELEASES.length) return;
    import('@/lib/releaseNotes').then((m) => setReleases(m.RELEASES)).catch(() => {});
  }, [open, RELEASES.length]);

  useEffect(() => {
    setNow(new Date());
    // الساعة بالدقائق، فيكفي تحديثها كل 15 ثانية (أخف على الأجهزة القديمة)
    const t = window.setInterval(() => setNow(new Date()), 15000);
    try {
      if (localStorage.getItem(SEEN_KEY) !== CURRENT_VERSION) {
        // تحميل سجل التحديثات مسبقاً ثم فتح «ما الجديد» فور جاهزيته (كان ينتظر 2.5 ثانية ثم يحمّل السجل)
        import('@/lib/releaseNotes')
          .then((m) => { setReleases(m.RELEASES); window.setTimeout(() => setOpen('whatsnew'), 600); })
          .catch(() => {});
      }
    } catch { /* */ }
    return () => window.clearInterval(t);
  }, []);

  // «ما الجديد» يُغلق تلقائياً بعد 10 ثوانٍ (سجل التحديثات الكامل يبقى مفتوحاً)
  useEffect(() => {
    if (open !== 'whatsnew') return;
    const t = window.setTimeout(() => {
      try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch { /* */ }
      setOpen((o) => (o === 'whatsnew' ? null : o));
    }, 10000);
    return () => window.clearTimeout(t);
  }, [open]);

  const preload = () => { if (!RELEASES.length) import('@/lib/releaseNotes').then((m) => setReleases(m.RELEASES)).catch(() => {}); };

  const close = () => {
    try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch { /* */ }
    setOpen(null);
  };

  const f = now ? fmtNow(now) : null;
  const list = open === 'whatsnew' ? RELEASES.slice(0, 1) : RELEASES;

  return (
    <>
      {/* الهاتف: سطران صغيران (الوقت، ثم التاريخ المختصر والإصدار). التابلت: سطر واحد. الحاسوب: التاريخ الكامل مع اليوم */}
      <button
        onMouseEnter={preload}
        onTouchStart={preload}
        type="button"
        onClick={() => setOpen('history')}
        title={f ? `${f.date} — ${f.time} — الإصدار ${CURRENT_VERSION} (اضغط لعرض سجل التحديثات)` : `الإصدار ${CURRENT_VERSION}`}
        aria-label={`${f ? `${f.date} ${f.time}، ` : ''}الإصدار ${CURRENT_VERSION} — عرض سجل التحديثات`}
        className="flex flex-col sm:flex-row items-center gap-0 sm:gap-2 leading-tight rounded-lg px-1 sm:px-1.5 py-0.5 text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10"
        dir="rtl"
      >
        {f && (
          <time dateTime={now!.toISOString()} className="text-[12px] sm:text-sm font-black whitespace-nowrap tabular-nums">
            <span className="hidden sm:inline lg:hidden">{f.short} • </span>
            <span className="hidden lg:inline">{f.date} • </span>
            {f.time}
          </time>
        )}
        <span className="flex items-center gap-1 whitespace-nowrap">
          {f && <span className="sm:hidden text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">{f.short} •</span>}
          <span className="px-1.5 sm:px-2 py-0 sm:py-0.5 rounded-full text-[11px] sm:text-xs font-black bg-gold-100 text-gold-900 dark:bg-gold-900/40 dark:text-gold-100">
            v{CURRENT_VERSION}
          </span>
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10030] bg-black/60 flex items-center justify-center p-4" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="whatsnew-title" onClick={close}>
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-5 py-4 bg-petrol-800 text-white">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-white/10 text-gold-300 flex items-center justify-center"><Sparkles className="w-6 h-6" aria-hidden /></span>
                <div>
                  <h2 id="whatsnew-title" className="text-lg font-black">{open === 'whatsnew' ? `ما الجديد في الإصدار ${CURRENT_VERSION}` : 'سجل التحديثات'}</h2>
                  <p className="text-sm text-petrol-100">{open === 'whatsnew' ? (RELEASES[0]?.title || '') : `الإصدار الحالي ${CURRENT_VERSION}`}</p>
                </div>
              </div>
              <button type="button" onClick={close} aria-label="إغلاق" className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"><X className="w-5 h-5" aria-hidden /></button>
            </div>
            <div className="overflow-y-auto p-5 space-y-5">
              {list.map((r) => (
                <section key={r.version}>
                  {open === 'history' && (
                    <h3 className="text-base font-black text-slate-900 dark:text-white mb-2">
                      v{r.version} — {r.title} <span className="text-sm font-bold text-slate-600 dark:text-slate-400">({r.date})</span>
                    </h3>
                  )}
                  <ul className="space-y-2">
                    {r.items.map((it, i) => {
                      const ui = TYPE_UI[it.type];
                      return (
                        <li key={i} className="flex items-start gap-2">
                          <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-sm font-bold ${ui.cls}`}>{ui.icon}{ui.label}</span>
                          <span className="text-base text-slate-900 dark:text-slate-100 leading-7">{it.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center gap-2">
              {open === 'whatsnew'
                ? <button type="button" onClick={() => setOpen('history')} className="text-sm font-bold text-petrol-800 dark:text-petrol-200 underline">كل التحديثات السابقة</button>
                : <span />}
              <button type="button" onClick={close} className="h-11 px-6 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white font-black text-base">تم</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
