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
const CHECK_EVERY_MS = 20 * 60 * 1000;
const MIN_CHECK_GAP_MS = 10 * 60 * 1000;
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
    let lastCheckedAt = 0;
    const check = async (force = false) => {
      if (busy.current || !navigator.onLine) return;
      if (!force && Date.now() - lastCheckedAt < MIN_CHECK_GAP_MS) return;
      busy.current = true;
      lastCheckedAt = Date.now();
      try {
        const res = await fetch('/api/version');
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
    const onVisible = () => { if (document.visibilityState === 'visible') check(false); };
    const t0 = window.setTimeout(() => check(true), 8000);
    const timer = window.setInterval(() => check(true), CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // عدم إظهار إشعار مسرحي أو شريط تحديث مزعج للمستخدمين (يُحدَّث بصمت عند إخفاء التبويب فقط)
  void available;
  void info;
  void countdown;
  return null;
}
