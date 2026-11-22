'use client';

/**
 * يكتشف نشر نسخة جديدة من النظام أثناء فتح الصفحة، ويعرض شريطاً لتحديثها.
 * بدون هذا تبقى النافذة المفتوحة تعمل بالكود القديم مع الأنماط الجديدة فتختلط الألوان (مثل النهاري مع الليلي).
 * لا يحدّث تلقائياً حتى لا يضيع إدخال لم يُحفظ؛ يحدّث تلقائياً فقط إذا كانت الصفحة مخفية (في الخلفية).
 */

import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { CURRENT_VERSION } from '@/lib/appVersion';

const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID || '';
const CHECK_EVERY_MS = 3 * 60 * 1000;

async function hardReload() {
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
        <div className="text-xs text-petrol-200 mt-1">احفظ عملك ثم اضغط «تحديث الآن». (نسختك الحالية v{CURRENT_VERSION})</div>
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
