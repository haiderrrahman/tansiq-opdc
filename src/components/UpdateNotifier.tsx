'use client';

/**
 * يكتشف نشر نسخة جديدة من النظام أثناء فتح الصفحة، ويعرض شريطاً لتحديثها.
 * بدون هذا تبقى النافذة المفتوحة تعمل بالكود القديم مع الأنماط الجديدة فتختلط الألوان (مثل النهاري مع الليلي).
 * يحدّث تلقائياً إذا كانت الصفحة في الخلفية، أو إذا كان المستخدم خاملاً (دقيقة بلا تفاعل) ولا توجد نافذة إدخال
 * مفتوحة ولا حقل قيد الكتابة — وينتظر قبلها اكتمال أي حفظ معلّق في قاعدة البيانات حتى لا تضيع العمليات.
 */

import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { CURRENT_VERSION } from '@/lib/appVersion';
import { db } from '@/lib/firebase';
import { waitForPendingWrites } from 'firebase/firestore';

const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID || '';
const CHECK_EVERY_MS = 3 * 60 * 1000;
const IDLE_MS = 60 * 1000;

// هل يوجد عمل جارٍ قد يضيع بالتحديث؟ (نافذة/نموذج مفتوح، حقل قيد الكتابة، أو تحديد نص)
function hasWorkInProgress(): boolean {
  try {
    const a = document.activeElement as HTMLElement | null;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return true;
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]'));
    if (dialogs.some((d) => (d as HTMLElement).offsetParent !== null || (d as HTMLElement).getClientRects().length > 0)) return true;
    const sel = window.getSelection?.();
    if (sel && String(sel).trim().length > 0) return true;
  } catch { /* */ }
  return false;
}

async function hardReload() {
  try {
    // انتظار اكتمال أي حفظ معلّق (حد أقصى 10 ثوانٍ) حتى لا تضيع العمليات
    await Promise.race([waitForPendingWrites(db), new Promise((r) => setTimeout(r, 10000))]);
  } catch { /* */ }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('opdc-dynamic')).map((k) => caches.delete(k)));
    }
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.update?.();
  } catch { /* تجاهل */ }
  window.location.reload();
}

export default function UpdateNotifier() {
  const [available, setAvailable] = useState(false);
  const [info, setInfo] = useState<{ version?: string; title?: string; items?: { type: string; text: string }[] } | null>(null);
  const busy = useRef(false);
  const lastActivity = useRef(Date.now());
  const [countdown, setCountdown] = useState<number | null>(null);

  // تتبع نشاط المستخدم
  useEffect(() => {
    const mark = () => { lastActivity.current = Date.now(); };
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'];
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true, capture: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, mark, { capture: true } as any));
  }, []);

  // تحديث تلقائي عند الخمول وعدم وجود عمل جارٍ
  useEffect(() => {
    if (!available) return;
    const tick = window.setInterval(() => {
      const idleFor = Date.now() - lastActivity.current;
      if (hasWorkInProgress()) { setCountdown(null); return; }
      const left = Math.max(0, Math.ceil((IDLE_MS - idleFor) / 1000));
      setCountdown(left);
      if (left <= 0) { window.clearInterval(tick); hardReload(); }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [available]);

  useEffect(() => {
    if (!CURRENT) return;
    const check = async () => {
      if (busy.current || !navigator.onLine) return;
      busy.current = true;
      try {
        const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const v = data?.v;
          if (v && v !== CURRENT) {
            setInfo({ version: data.version, title: data.title, items: Array.isArray(data.items) ? data.items : [] });
            if (document.visibilityState === 'hidden') { hardReload(); return; }
            setAvailable(true);
          }
        }
      } catch { /* بلا اتصال */ } finally { busy.current = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    const t0 = window.setTimeout(check, 1200);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!available) return null;

  return (
    <div
      role="status"
      dir="rtl"
      className="fixed z-[10050] left-1/2 -translate-x-1/2 bottom-[max(1rem,env(safe-area-inset-bottom))] w-[calc(100%-2rem)] max-w-xl rounded-2xl bg-petrol-800 text-white shadow-2xl border border-gold-400/60 p-3 sm:p-4 flex items-center gap-3 print:hidden"
    >
      <RefreshCw className="w-6 h-6 text-gold-300 shrink-0" aria-hidden />
      <div className="flex-1 min-w-0">
        <div className="text-base font-black">
          يتوفر تحديث جديد للنظام{info?.version ? ` (v${info.version})` : ''}
        </div>
        {info?.title ? (
          <div className="text-sm text-gold-200 font-black mt-0.5">سبب التحديث: {info.title}</div>
        ) : null}
        {info?.items && info.items.length > 0 ? (
          <ul className="mt-1 space-y-0.5 text-[12.5px] text-petrol-100 list-disc pr-4 max-h-28 overflow-y-auto">
            {info.items.map((it, i) => <li key={i}>{it.text}</li>)}
          </ul>
        ) : null}
        <div className="text-xs text-petrol-200 mt-1">
          {countdown !== null
            ? `سيتحدث تلقائياً خلال ${countdown} ثانية ما دام لا يوجد عمل جارٍ (أي حركة تؤجّل التحديث).`
            : 'لديك عمل مفتوح — سيتحدث تلقائياً بعد انتهائك وحفظه، أو اضغط «تحديث الآن».'}
          {' '}(نسختك الحالية v{CURRENT_VERSION})
        </div>
      </div>
      <button
        type="button"
        onClick={hardReload}
        className="h-11 px-5 rounded-xl bg-gold-400 hover:bg-gold-300 text-petrol-950 font-black text-base shrink-0"
      >
        تحديث الآن
      </button>
    </div>
  );
}
