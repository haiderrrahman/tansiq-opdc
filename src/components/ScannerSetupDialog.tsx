'use client';

/**
 * نافذة موحّدة لتثبيت وفحص برنامج السكنر (تُفتح من أي مكان في النظام عبر openScannerSetup()).
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ScanLine, X, Download, CheckCircle2, AlertTriangle, Loader2, Monitor, FolderOpen, Upload } from 'lucide-react';
import {
  SCANNER_SETUP_EVENT, SCANNER_ZIP_URL, isScannerBridgeOnline, linkScanFolder, getLinkedScanFolderName,
  supportsScanFolder, getScanMode, setScanMode,
} from '@/lib/scannerBridge';

export default function ScannerSetupDialog() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle');
  const [info, setInfo] = useState<string>('');
  const [folderName, setFolderName] = useState('');
  const [folderErr, setFolderErr] = useState('');

  useEffect(() => { if (open) getLinkedScanFolderName().then(setFolderName).catch(() => {}); }, [open]);

  const linkFolder = async () => {
    setFolderErr('');
    try { setFolderName(await linkScanFolder()); }
    catch (e: any) { if (e?.name !== 'AbortError') setFolderErr(e?.message || 'تعذّر ربط المجلد'); }
  };

  useEffect(() => {
    const onOpen = () => { setOpen(true); setState('idle'); setInfo(''); };
    window.addEventListener(SCANNER_SETUP_EVENT, onOpen);
    return () => window.removeEventListener(SCANNER_SETUP_EVENT, onOpen);
  }, []);

  const check = async () => {
    setState('checking');
    const ok = await isScannerBridgeOnline();
    if (!ok) { setState('fail'); return; }
    setScanMode('bridge');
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
              <h2 id="scanner-setup-title" className="text-lg font-black">السحب من السكنر</h2>
              <p className="text-sm text-petrol-100">بدون تنصيب برامج — حاسوب وموبايل</p>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"><X className="w-5 h-5" aria-hidden /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-base text-slate-900 dark:text-slate-100">
          {/* الطريقة الموصى بها: بدون أي تنصيب (لا يعترض عليها كاسبرسكاي أو غيره) */}
          <div className="rounded-2xl border-2 border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-2"><FolderOpen className="w-5 h-5" aria-hidden /> الطريقة السهلة — بدون تنصيب أي برنامج</div>
            <ol className="space-y-2 text-sm">
              {[
                <>اسحب الورقة من السكنر بالطريقة المعتادة (زر السكنر، أو تطبيق <b>Windows Scan</b> / <b>الفاكس والمسح الضوئي</b>) واجعل نوع الملف <b>JPG</b>.</>,
                <>اضغط «ربط مجلد السكنر» مرة واحدة واختر المجلد الذي تُحفظ فيه الصور (غالباً <b dir="ltr">Documents\Scanned Documents</b> أو <b dir="ltr">Pictures\Scans</b>).</>,
                <>بعدها أي «سحب من السكنر» بالنظام يأخذ الصفحات الجديدة من المجلد تلقائياً (عدة صفحات تُدمج معاً).</>,
              ].map((t, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">{i + 1}</span>
                  <span className="leading-6">{t}</span>
                </li>
              ))}
            </ol>
            {folderName && (
              <div role="status" className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden /> مجلد السكنر المربوط: <b dir="ltr">{folderName}</b>
              </div>
            )}
            {folderErr && <div role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300">{folderErr}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" onClick={linkFolder} disabled={!supportsScanFolder()}
                className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center justify-center gap-2 disabled:opacity-50">
                <FolderOpen className="w-5 h-5" aria-hidden /> {folderName ? 'تغيير مجلد السكنر' : 'ربط مجلد السكنر'}
              </button>
              <button type="button" onClick={() => { setScanMode('folder'); setOpen(false); }}
                className="h-11 rounded-xl border-2 border-emerald-600 text-emerald-800 dark:text-emerald-300 font-black flex items-center justify-center gap-2">
                <Upload className="w-5 h-5" aria-hidden /> بدون ربط: اختيار الصورة يدوياً
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-5">
              {supportsScanFolder() ? 'يعمل على Google Chrome و Microsoft Edge (ويندوز 7 فما فوق).' : 'هذا المتصفح لا يدعم ربط المجلد — سيُفتح اختيار الملف عند كل سحب.'} على الموبايل يُفتح اختيار الصورة أو الكاميرا مباشرة.
            </p>
          </div>

          {!isWindows && (
            <div className="p-3 rounded-xl border-2 border-gold-300 bg-gold-50 dark:bg-gold-900/30 dark:border-gold-700 flex gap-2 text-sm font-bold">
              <Monitor className="w-5 h-5 shrink-0" aria-hidden />
              من هذا الجهاز: اضغط «سحب من السكنر» واختر صورة المستند أو صوّره بالكاميرا.
            </div>
          )}

          {/* الطريقة المتقدمة القديمة (اختيارية) */}
          <details className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
            <summary className="font-black cursor-pointer text-slate-700 dark:text-slate-200">طريقة متقدمة (اختيارية): برنامج السحب المباشر</summary>
            <div className="mt-3 space-y-3 text-sm">
              <p className="leading-6 text-slate-600 dark:text-slate-400">يسحب بدون أي نافذة، لكنه برنامج يعمل بالخلفية فبعض برامج الحماية (مثل كاسبرسكاي) تمنعه. لا تحتاجه إذا كانت الطريقة السهلة تكفي.</p>
              {state === 'ok' && (
                <div role="status" className="p-2.5 rounded-xl border-2 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 flex gap-2 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden />
                  <span>البرنامج يعمل وصار هو طريقة السحب على هذا الحاسوب. {info}</span>
                </div>
              )}
              {state === 'fail' && (
                <div role="alert" className="p-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 flex gap-2 font-bold">
                  <AlertTriangle className="w-5 h-5 text-rose-700 dark:text-rose-300 shrink-0" aria-hidden />
                  <span>البرنامج غير مشغّل. استخدم الطريقة السهلة أعلاه.</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a href={SCANNER_ZIP_URL} download="OPDC_Scanner.zip"
                  className="h-11 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white font-black flex items-center justify-center gap-2">
                  <Download className="w-5 h-5" aria-hidden /> تحميل البرنامج
                </a>
                <button type="button" onClick={check} disabled={state === 'checking'}
                  className="h-11 rounded-xl border-2 border-petrol-600 text-petrol-800 dark:text-petrol-200 font-black flex items-center justify-center gap-2 disabled:opacity-60">
                  {state === 'checking' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <ScanLine className="w-5 h-5" aria-hidden />}
                  فحص البرنامج واستخدامه
                </button>
              </div>
              {getScanMode() === 'bridge' && (
                <button type="button" onClick={() => { setScanMode('folder'); setState('idle'); }} className="text-xs font-black text-emerald-700 dark:text-emerald-300 underline">
                  الرجوع للطريقة السهلة (بدون برنامج)
                </button>
              )}
            </div>
          </details>
        </div>
      </div>
    </div>,
    document.body
  );
}
