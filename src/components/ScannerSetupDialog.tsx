'use client';

/**
 * نافذة موحّدة لتثبيت وفحص برنامج السكنر (تُفتح من أي مكان في النظام عبر openScannerSetup()).
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ScanLine, X, Download, CheckCircle2, AlertTriangle, Loader2, Monitor } from 'lucide-react';
import { SCANNER_SETUP_EVENT, SCANNER_ZIP_URL, isScannerBridgeOnline } from '@/lib/scannerBridge';

export default function ScannerSetupDialog() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle');
  const [info, setInfo] = useState<string>('');

  useEffect(() => {
    const onOpen = () => { setOpen(true); setState('idle'); setInfo(''); };
    window.addEventListener(SCANNER_SETUP_EVENT, onOpen);
    return () => window.removeEventListener(SCANNER_SETUP_EVENT, onOpen);
  }, []);

  const check = async () => {
    setState('checking');
    const ok = await isScannerBridgeOnline();
    if (!ok) { setState('fail'); return; }
    try {
      const r = await fetch('http://127.0.0.1:47115/health', { cache: 'no-store' });
      const d = await r.json();
      const names = (d?.scanners || []).map((s: any) => s.name).filter(Boolean);
      setInfo(names.length ? `الأجهزة المعرّفة: ${names.join('، ')}` : 'البرنامج يعمل، لكن لا يوجد سكنر معرّف على ويندوز. تأكد من توصيله وتثبيت تعريفه.');
    } catch { setInfo('البرنامج يعمل (نسخة قديمة). يُفضّل تحديثه بالتنصيب الجديد.'); }
    setState('ok');
  };

  if (!open || typeof document === 'undefined') return null;
  const isWindows = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);

  return createPortal(
    <div className="fixed inset-0 z-[10040] bg-black/70 flex items-stretch sm:items-center justify-center sm:p-4" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="scanner-setup-title">
      <div className="w-full sm:max-w-lg h-full sm:h-auto sm:max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-petrol-800 text-white shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-white/10 text-gold-300 flex items-center justify-center"><ScanLine className="w-6 h-6" aria-hidden /></span>
            <div>
              <h2 id="scanner-setup-title" className="text-lg font-black">ربط السكنر بهذا الحاسوب</h2>
              <p className="text-sm text-petrol-100">مرة واحدة لكل حاسوب — ويندوز 7 و 8 و 10 و 11</p>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"><X className="w-5 h-5" aria-hidden /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-base text-slate-900 dark:text-slate-100">
          {!isWindows && (
            <div className="p-3 rounded-xl border-2 border-gold-300 bg-gold-50 dark:bg-gold-900/30 dark:border-gold-700 flex gap-2 text-sm font-bold">
              <Monitor className="w-5 h-5 shrink-0" aria-hidden />
              السحب المباشر من السكنر يعمل من حاسوب ويندوز موصول به السكنر. من هذا الجهاز يمكنك إرفاق صورة أو ملف PDF بدلاً منه.
            </div>
          )}
          <ol className="space-y-3">
            {[
              <>حمّل البرنامج من الزر أدناه، وفك ضغطه.</>,
              <>انقر مرتين على <b className="font-mono" dir="ltr">install.bat</b>. إذا ظهرت «Windows protected your PC» اضغط <b>More info</b> ثم <b>Run anyway</b>.</>,
              <>تظهر كلمة <b className="text-emerald-700 dark:text-emerald-300">SUCCESS</b>. البرنامج يعمل بالخلفية ويبدأ وحده مع كل تشغيل للحاسوب.</>,
              <>اضغط «فحص الاتصال» هنا، ثم «سحب من السكنر» في البريد.</>,
            ].map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-7 h-7 shrink-0 rounded-full bg-petrol-700 text-white text-sm font-black flex items-center justify-center">{i + 1}</span>
                <span className="leading-7">{t}</span>
              </li>
            ))}
          </ol>

          {state === 'ok' && (
            <div role="status" className="p-3 rounded-xl border-2 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 flex gap-2 font-bold">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden />
              <span>برنامج السكنر يعمل على هذا الحاسوب. {info}</span>
            </div>
          )}
          {state === 'fail' && (
            <div role="alert" className="p-3 rounded-xl border-2 border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 flex gap-2 font-bold">
              <AlertTriangle className="w-5 h-5 text-rose-700 dark:text-rose-300 shrink-0" aria-hidden />
              <span>البرنامج غير مشغّل على هذا الحاسوب بعد. ثبّته من الخطوات أعلاه، وإذا كان مثبتاً أعد تشغيل الحاسوب أو شغّل test.bat.</span>
            </div>
          )}

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-6">
            يعمل مع أي سكنر أو طابعة بسكنر معرّفة على ويندوز. يسحب مباشرة بدون نوافذ، ومن مُلقّم الأوراق يسحب كل الصفحات.
            البرنامج يستقبل الطلبات من هذا الحاسوب ومن صفحات النظام فقط. التنصيب الجديد يزيل البرنامج القديم تلقائياً.
          </p>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
          <a href={SCANNER_ZIP_URL} download="OPDC_Scanner.zip"
            className="h-12 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white font-black flex items-center justify-center gap-2">
            <Download className="w-5 h-5" aria-hidden /> تحميل برنامج السكنر
          </a>
          <button type="button" onClick={check} disabled={state === 'checking'}
            className="h-12 rounded-xl border-2 border-petrol-600 text-petrol-800 dark:text-petrol-200 font-black flex items-center justify-center gap-2 disabled:opacity-60">
            {state === 'checking' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <ScanLine className="w-5 h-5" aria-hidden />}
            فحص الاتصال
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
