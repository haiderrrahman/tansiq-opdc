'use client';

/**
 * التنبيه الذكي لكل النظام:
 *  - انقطاع الإنترنت: شريط ثابت أعلى الشاشة، وعند عودته تنبيه "عاد الاتصال" مع عدد ما أُرسل.
 *  - الحفظ: إذا تأخر أكثر من ثانية يظهر "جارٍ الحفظ…"، ثم "تم الحفظ ✓". بلا إنترنت: "محفوظ على الجهاز بانتظار الاتصال".
 *  - الفشل: رسالة واضحة بالسبب (إنترنت، صلاحية، ملف تالف، بيانات ناقصة...) وماذا يفعل الموظف.
 *  - يحذّر قبل إغلاق الصفحة إذا بقيت تعديلات لم تصل للخادم.
 * يعمل على كروم/إيدج/فايرفوكس/سفاري (حاسوب وموبايل) وويندوز 7 فما فوق.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WifiOff, Wifi, CheckCircle2, AlertTriangle, Loader2, X, CloudOff } from 'lucide-react';
import { SAVE_EVENT, type SaveEvent } from '@/lib/saveTracker';
import { describeError, type SmartError } from '@/lib/smartErrors';

type Toast =
  | { id: number; kind: 'success'; title: string; text?: string }
  | { id: number; kind: 'online'; title: string; text?: string }
  | { id: number; kind: 'error'; err: SmartError; label: string };

const SLOW_MS = 1200;

export default function SmartStatus() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<Record<number, { label: string; at: number }>>({});
  const [showPending, setShowPending] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const slowIds = useRef<Set<number>>(new Set());
  const flushedWhileOffline = useRef(0);
  const offlineSince = useRef<number | null>(null);
  const seq = useRef(0);

  const pushToast = useCallback((t: Omit<Toast, 'id'> & { id?: number }, ms = 4500) => {
    const id = ++seq.current;
    setToasts((prev) => [...prev.filter((x) => !(x.kind === t.kind && x.kind !== 'error')), { ...(t as any), id }].slice(-3));
    if (ms > 0) window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), ms);
  }, []);

  // ── الاتصال ──
  useEffect(() => {
    const initial = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    setOnline(initial);
    if (!initial) offlineSince.current = Date.now();
    const goOff = () => { setOnline(false); offlineSince.current = Date.now(); flushedWhileOffline.current = 0; };
    const goOn = () => {
      setOnline(true);
      const mins = offlineSince.current ? Math.round((Date.now() - offlineSince.current) / 60000) : 0;
      offlineSince.current = null;
      pushToast({ kind: 'online', title: 'عاد الاتصال بالإنترنت', text: mins > 0 ? `كان مقطوعاً ${mins} دقيقة. يجري إرسال ما حُفظ أثناء الانقطاع.` : 'يجري إرسال أي تعديل معلّق.' } as any);
    };
    window.addEventListener('offline', goOff);
    window.addEventListener('online', goOn);
    return () => { window.removeEventListener('offline', goOff); window.removeEventListener('online', goOn); };
  }, [pushToast]);

  // ── عمليات الحفظ ──
  useEffect(() => {
    const onSave = (ev: Event) => {
      const d = (ev as CustomEvent<SaveEvent>).detail;
      if (!d) return;
      if (d.state === 'pending') {
        setPending((p) => ({ ...p, [d.id]: { label: d.label, at: Date.now() } }));
        window.setTimeout(() => {
          setPending((p) => {
            if (p[d.id]) { slowIds.current.add(d.id); setShowPending(true); }
            return p;
          });
        }, SLOW_MS);
        return;
      }
      setPending((p) => { const n = { ...p }; delete n[d.id]; return n; });
      const wasSlow = slowIds.current.delete(d.id);
      if (d.state === 'success' && wasSlow) {
        pushToast({ kind: 'success', title: `تم ${d.label.replace(/^حفظ /, 'حفظ ')} بنجاح`, text: 'وصلت البيانات إلى الخادم.' } as any, 3000);
      }
      if (d.state === 'error') {
        pushToast({ kind: 'error', err: describeError(d.error, d.label), label: d.label } as any, 12000);
      }
    };
    window.addEventListener(SAVE_EVENT, onSave as EventListener);
    return () => window.removeEventListener(SAVE_EVENT, onSave as EventListener);
  }, [pushToast]);

  const pendingCount = Object.keys(pending).length;
  useEffect(() => { if (pendingCount === 0) setShowPending(false); }, [pendingCount]);

  // ── تحذير قبل الإغلاق إذا بقي حفظ معلّق ──
  useEffect(() => {
    if (pendingCount === 0) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = 'توجد تعديلات لم تصل للخادم بعد.'; return e.returnValue; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingCount]);

  const firstLabel = Object.values(pending)[0]?.label || 'الحفظ';

  return (
    <>
      {/* شريط انقطاع الإنترنت */}
      {!online && (
        <div role="alert" dir="rtl" className="fixed top-0 inset-x-0 z-[10060] bg-rose-700 text-white px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] flex items-center justify-center gap-3 shadow-lg print:hidden">
          <WifiOff className="w-5 h-5 shrink-0" aria-hidden />
          <p className="text-base font-bold text-center">
            انقطع الإنترنت. يمكنك المتابعة، وما تحفظه يبقى على الجهاز ويُرسل تلقائياً عند عودة الاتصال — لا تغلق الصفحة.
          </p>
        </div>
      )}

      <div dir="rtl" aria-live="polite" className="fixed z-[10055] bottom-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] lg:bottom-6 right-3 left-3 sm:left-auto sm:w-[26rem] flex flex-col gap-2 pointer-events-none print:hidden">
        {/* حفظ معلّق */}
        {showPending && pendingCount > 0 && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 shadow-xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
            {online ? <Loader2 className="w-6 h-6 text-petrol-700 dark:text-petrol-300 animate-spin shrink-0" aria-hidden /> : <CloudOff className="w-6 h-6 text-gold-700 dark:text-gold-300 shrink-0" aria-hidden />}
            <div className="min-w-0">
              <div className="text-base font-black text-slate-900 dark:text-white">
                {online ? `جارٍ ${firstLabel}…` : 'محفوظ على الجهاز بانتظار الإنترنت'}
              </div>
              <div className="text-sm text-slate-700 dark:text-slate-300">
                {online ? (pendingCount > 1 ? `${pendingCount} عمليات قيد الإرسال` : 'الاتصال بطيء قليلاً، يرجى الانتظار') : `${pendingCount} تعديل سيُرسل تلقائياً عند عودة الاتصال`}
              </div>
            </div>
          </div>
        )}

        {toasts.map((t) => (
          <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto relative rounded-2xl px-4 py-3 pl-12 shadow-xl border-2 ${t.kind === 'error'
              ? 'bg-rose-50 border-rose-300 dark:bg-rose-950 dark:border-rose-800'
              : t.kind === 'online'
                ? 'bg-petrol-50 border-petrol-300 dark:bg-petrol-950 dark:border-petrol-700'
                : 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950 dark:border-emerald-800'}`}>
            <button type="button" aria-label="إغلاق" onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
              className="absolute left-2 top-2 h-8 w-8 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10">
              <X className="w-5 h-5" aria-hidden />
            </button>
            {t.kind === 'error' ? (
              <div className="flex gap-3">
                <AlertTriangle className="w-6 h-6 text-rose-700 dark:text-rose-300 shrink-0 mt-0.5" aria-hidden />
                <div className="min-w-0">
                  <div className="text-base font-black text-rose-900 dark:text-rose-100">{t.err.title}</div>
                  <div className="text-sm text-rose-900 dark:text-rose-200 mt-0.5">{t.err.cause}</div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">ماذا أفعل؟ {t.err.tip}</div>
                </div>
              </div>
            ) : (
              <div className="flex gap-3 items-start">
                {t.kind === 'online'
                  ? <Wifi className="w-6 h-6 text-petrol-700 dark:text-petrol-300 shrink-0" aria-hidden />
                  : <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden />}
                <div className="min-w-0">
                  <div className="text-base font-black text-slate-900 dark:text-white">{t.title}</div>
                  {t.text && <div className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">{t.text}</div>}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
