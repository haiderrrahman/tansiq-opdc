'use client';

/**
 * نافذة «السحب من السكنر» الموحّدة لكل النظام (الإصدار الجديد — أداة WIA لويندوز 10/11).
 *  - تُفتح تلقائياً عند الضغط على أي زر «سحب من السكنر» (requestScan) أو للتثبيت فقط (openScannerSetup).
 *  - إعدادات السحب: اللون، الدقة، الزجاج أو المُلقّم — ثم «ابدأ السحب» فتظهر الصفحات لحظياً.
 *  - ترتيب الصفحات وحذفها وسحب صفحة أخرى، ثم «إرفاق» فتُضغط وتُحفظ مع المعاملة (ويمكن تنزيلها PDF).
 *  - على الموبايل/ماك: تصوير المستند بالكاميرا أو اختيار صورة (لا توجد أداة سكنر هناك).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ScanLine, X, Download, Loader2, CheckCircle2, AlertTriangle, Trash2, ChevronLeft, ChevronRight, Plus, Paperclip,
  Camera, FileDown, Settings2, Printer,
} from 'lucide-react';
import {
  SCANNER_SETUP_EVENT, SCANNER_SESSION_EVENT, SCANNER_TOOL_URL, openScanSession, finishScan, scannerErrorMessage,
  stitchPages, pagesToPdf, isWindowsDesktop, type ScanSession, type ScanEvent, type ScanColor, type ScanOptions,
} from '@/lib/scannerBridge';

type Page = { id: string; src: string };
type Phase = 'ready' | 'waiting' | 'scanning' | 'error' | 'notInstalled';

const PREF_KEY = 'opdc_scan_prefs_v2';
const readPrefs = (): { color: ScanColor; dpi: number; feeder: boolean } => {
  try { return { color: 'gray', dpi: 200, feeder: false, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { return { color: 'gray', dpi: 200, feeder: false }; }
};

const readAsDataUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });

/** ضغط صورة (كاميرا/ملف) لحجم المستندات: أقصى ضلع 2000 بكسل JPEG */
async function compressPhoto(src: string, gray: boolean): Promise<string> {
  const im = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const s = Math.min(1, 2000 / Math.max(im.width, im.height));
  const c = document.createElement('canvas');
  c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
  const ctx = c.getContext('2d');
  if (!ctx) return src;
  if (gray) ctx.filter = 'grayscale(1) contrast(1.15)';
  ctx.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

export default function ScannerSetupDialog() {
  const [open, setOpen] = useState(false);
  const [setupOnly, setSetupOnly] = useState(false);
  const [prefs, setPrefs] = useState(readPrefs);
  const [phase, setPhase] = useState<Phase>('ready');
  const [errCode, setErrCode] = useState('');
  const [device, setDevice] = useState('');
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const sessionRef = useRef<ScanSession | null>(null);
  const unsubRef = useRef<() => void>(() => {});
  const seenRef = useRef<Set<string>>(new Set());
  const waitTimer = useRef<any>(null);
  const isWin = typeof window !== 'undefined' && isWindowsDesktop();

  const savePrefs = (p: typeof prefs) => { setPrefs(p); try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* */ } };

  const reset = () => {
    setPhase('ready'); setErrCode(''); setDevice(''); setPages([]); setBusy(false);
    seenRef.current = new Set();
  };

  const closeSession = useCallback(async () => {
    clearTimeout(waitTimer.current);
    try { unsubRef.current(); } catch { /* */ }
    unsubRef.current = () => {};
    const s = sessionRef.current;
    sessionRef.current = null;
    if (s) await s.close();
  }, []);

  useEffect(() => {
    const onScan = (e: Event) => {
      const o = ((e as CustomEvent).detail || {}) as ScanOptions;
      reset();
      setSetupOnly(false);
      setShowSetup(false);
      if (o.color || o.dpi || typeof o.feeder === 'boolean') {
        const p = readPrefs();
        savePrefs({ color: o.color || p.color, dpi: o.dpi || p.dpi, feeder: typeof o.feeder === 'boolean' ? o.feeder : p.feeder });
      }
      setOpen(true);
    };
    const onSetup = () => { reset(); setSetupOnly(true); setShowSetup(true); setOpen(true); };
    window.addEventListener(SCANNER_SESSION_EVENT, onScan);
    window.addEventListener(SCANNER_SETUP_EVENT, onSetup);
    return () => {
      window.removeEventListener(SCANNER_SESSION_EVENT, onScan);
      window.removeEventListener(SCANNER_SETUP_EVENT, onSetup);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onEvents = useCallback((events: ScanEvent[]) => {
    events.forEach((ev) => {
      if (seenRef.current.has(ev.id)) return;
      seenRef.current.add(ev.id);
      clearTimeout(waitTimer.current);
      if (ev.kind === 'page') {
        setPages((p) => [...p, { id: ev.id, src: ev.src }]);
        setPhase('scanning');
      } else if (ev.state === 'started') setPhase('scanning');
      else if (ev.state === 'device') setDevice(ev.msg);
      else if (ev.state === 'error') { setErrCode(ev.msg || 'SCAN_FAILED'); setPhase('error'); }
      else if (ev.state === 'done') setPhase('ready');
    });
  }, []);

  const startScan = async () => {
    setErrCode('');
    try {
      if (!sessionRef.current) {
        sessionRef.current = await openScanSession();
        unsubRef.current = sessionRef.current.listen(onEvents);
      }
      setPhase('waiting');
      sessionRef.current.launch(prefs);
      clearTimeout(waitTimer.current);
      // إذا لم تردّ الأداة خلال 15 ثانية فهي غير مثبتة (أو رُفض فتح الرابط)
      waitTimer.current = setTimeout(() => { setPhase((ph) => (ph === 'waiting' ? 'notInstalled' : ph)); }, 15000);
    } catch (e: any) {
      setErrCode('SESSION'); setPhase('error');
      console.warn('scan session error', e?.message);
    }
  };

  const pickPhotos = (capture: boolean) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = !capture;
    if (capture) input.setAttribute('capture', 'environment');
    input.onchange = async () => {
      const files = Array.from(input.files || []).slice(0, 12);
      for (const f of files) {
        try {
          const src = await compressPhoto(await readAsDataUrl(f), prefs.color !== 'color');
          setPages((p) => [...p, { id: `f${Date.now()}${Math.random()}`, src }]);
        } catch { /* */ }
      }
    };
    input.click();
  };

  const move = (i: number, d: number) => setPages((p) => {
    const j = i + d;
    if (j < 0 || j >= p.length) return p;
    const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  const cancel = async () => {
    setOpen(false);
    if (!setupOnly) finishScan({ success: false, code: 'CANCELLED', error: scannerErrorMessage('CANCELLED') });
    await closeSession();
  };

  const attach = async () => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const srcs = pages.map((p) => p.src);
      const image = await stitchPages(srcs);
      let pdf = '';
      try { pdf = await pagesToPdf(srcs); } catch { /* */ }
      finishScan({ success: true, image, pages: srcs, pdf, count: srcs.length, method: sessionRef.current ? 'wia' : 'photo' });
      setOpen(false);
      await closeSession();
    } finally { setBusy(false); }
  };

  const downloadPdf = async () => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const pdf = await pagesToPdf(pages.map((p) => p.src));
      const a = document.createElement('a');
      a.href = pdf; a.download = `مستند_ممسوح_${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
    } finally { setBusy(false); }
  };

  if (!open || typeof document === 'undefined') return null;

  const sizeKb = Math.round(pages.reduce((s, p) => s + p.src.length * 0.75, 0) / 1024);
  const seg = (active: boolean) => `h-9 px-3 rounded-xl text-xs font-black border transition ${active ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'}`;

  const setupBox = (
    <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/15 p-4 space-y-3">
      <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-black text-sm">
        <Settings2 className="w-4 h-4" /> تثبيت أداة السكنر (مرة واحدة لكل حاسوب ويندوز 10 / 11)
      </div>
      <ol className="text-[13px] leading-7 text-slate-700 dark:text-slate-200 list-decimal pr-5 space-y-0.5">
        <li>نزّل الأداة من الزر أدناه وفك ضغطها (Extract All).</li>
        <li>شغّل <b>install.cmd</b> بنقرة مزدوجة — لا يحتاج صلاحيات مدير ولا يثبت أي برنامج خلفي.</li>
        <li>ارجع هنا واضغط <b>«ابدأ السحب»</b>. إذا سألك المتصفح «فتح opdc-scan؟» فعّل «السماح دائماً» ثم «فتح».</li>
      </ol>
      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-6">
        الأداة سكربت نصي مفتوح يستخدم خدمة الماسح الضوئي الأصلية في ويندوز (WIA)، فتتعرف على أي سكنر معرّف على الجهاز (USB أو شبكة أو طابعة متعددة الوظائف).
        تعمل فقط عند ضغطك «ابدأ السحب» وتغلق نفسها بعد إرسال الصفحات.
      </p>
      <a href={SCANNER_TOOL_URL} download className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-black">
        <Download className="w-4 h-4" /> تنزيل أداة السكنر (ZIP)
      </a>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-[10040] flex items-center justify-center bg-black/60 p-3" dir="rtl" role="dialog" aria-modal="true">
      <div className="w-full max-w-3xl max-h-[94vh] flex flex-col rounded-3xl overflow-hidden bg-white dark:bg-[#0c1a13] border border-slate-200 dark:border-emerald-900/50 shadow-2xl">
        {/* الترويسة */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-emerald-700 text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center"><ScanLine className="w-5 h-5" /></span>
            <div>
              <div className="text-lg font-black">{setupOnly ? 'أداة السكنر' : 'السحب من السكنر'}</div>
              <div className="text-xs text-emerald-100">{isWin ? 'أي سكنر على ويندوز 10 / 11 — تُضغط الصفحات وتُحفظ مع المعاملة' : 'صوّر المستند بالكاميرا أو اختر صورته'}</div>
            </div>
          </div>
          <button type="button" onClick={cancel} className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="إغلاق"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {setupOnly ? setupBox : (
            <>
              {/* الإعدادات */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-slate-500 ml-1">اللون:</span>
                  {([['gray', 'رمادي'], ['color', 'ملوّن'], ['bw', 'أبيض وأسود']] as [ScanColor, string][]).map(([v, l]) => (
                    <button key={v} type="button" className={seg(prefs.color === v)} onClick={() => savePrefs({ ...prefs, color: v })}>{l}</button>
                  ))}
                </div>
                {isWin && (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-slate-500 ml-1">الدقة:</span>
                      {[150, 200, 300].map((d) => (
                        <button key={d} type="button" className={seg(prefs.dpi === d)} onClick={() => savePrefs({ ...prefs, dpi: d })}>{d}</button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-slate-500 ml-1">المصدر:</span>
                      <button type="button" className={seg(!prefs.feeder)} onClick={() => savePrefs({ ...prefs, feeder: false })}>الزجاج</button>
                      <button type="button" className={seg(prefs.feeder)} onClick={() => savePrefs({ ...prefs, feeder: true })}>المُلقّم (عدة أوراق)</button>
                    </div>
                  </>
                )}
              </div>

              {/* زر السحب والحالة */}
              <div className="flex flex-wrap items-center gap-2">
                {isWin ? (
                  <button type="button" onClick={startScan} disabled={phase === 'waiting' || phase === 'scanning'}
                    className="inline-flex items-center gap-2 h-12 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-base font-black disabled:opacity-60">
                    {phase === 'waiting' || phase === 'scanning' ? <Loader2 className="w-5 h-5 animate-spin" /> : pages.length ? <Plus className="w-5 h-5" /> : <Printer className="w-5 h-5" />}
                    {phase === 'waiting' ? 'بانتظار أداة السكنر…' : phase === 'scanning' ? 'جارٍ السحب…' : pages.length ? 'سحب صفحة أخرى' : 'ابدأ السحب'}
                  </button>
                ) : null}
                <button type="button" onClick={() => pickPhotos(true)} className="inline-flex items-center gap-2 h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-black hover:border-emerald-400">
                  <Camera className="w-5 h-5" /> {isWin ? 'صورة' : 'تصوير المستند'}
                </button>
                {!isWin && (
                  <button type="button" onClick={() => pickPhotos(false)} className="inline-flex items-center gap-2 h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-black hover:border-emerald-400">
                    <Paperclip className="w-5 h-5" /> اختيار صورة
                  </button>
                )}
                {isWin && (
                  <button type="button" onClick={() => setShowSetup((v) => !v)} className="mr-auto text-xs font-black text-amber-700 dark:text-amber-300 underline underline-offset-4">
                    {showSetup ? 'إخفاء التثبيت' : 'تثبيت / إعادة تثبيت الأداة'}
                  </button>
                )}
              </div>

              {device && (phase === 'scanning' || pages.length > 0) && (
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> السكنر: {device}</div>
              )}
              {phase === 'waiting' && (
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">إذا سألك المتصفح «فتح opdc-scan؟» فعّل «السماح دائماً» واضغط «فتح». ستظهر نافذة تقدّم السحب من ويندوز.</div>
              )}
              {phase === 'error' && (
                <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-3 text-sm font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" /> {scannerErrorMessage(errCode)}
                </div>
              )}
              {phase === 'notInstalled' && (
                <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-3 text-sm font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" /> {scannerErrorMessage('NOT_INSTALLED')} ثبّتها من الخطوات أدناه ثم اضغط «ابدأ السحب».
                </div>
              )}
              {isWin && (showSetup || phase === 'notInstalled') && setupBox}

              {/* الصفحات */}
              {pages.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-black text-slate-500">
                    <span>الصفحات ({pages.length}) — الحجم بعد الضغط ≈ {sizeKb} ك.ب</span>
                    <button type="button" onClick={downloadPdf} disabled={busy} className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 hover:underline"><FileDown className="w-4 h-4" /> تنزيل PDF</button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {pages.map((p, i) => (
                      <div key={p.id} className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.src} alt={`صفحة ${i + 1}`} className="w-full h-40 object-contain bg-white" />
                        <div className="flex items-center justify-between px-1.5 py-1 text-[11px] font-black text-slate-600 dark:text-slate-300">
                          <span>صفحة {i + 1}</span>
                          <span className="flex items-center gap-0.5">
                            <button type="button" onClick={() => move(i, -1)} className="p-1 hover:text-emerald-600" aria-label="تقديم"><ChevronRight className="w-4 h-4" /></button>
                            <button type="button" onClick={() => move(i, 1)} className="p-1 hover:text-emerald-600" aria-label="تأخير"><ChevronLeft className="w-4 h-4" /></button>
                            <button type="button" onClick={() => setPages((x) => x.filter((y) => y.id !== p.id))} className="p-1 hover:text-rose-600" aria-label="حذف"><Trash2 className="w-4 h-4" /></button>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {!setupOnly && (
          <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-black/20">
            <button type="button" onClick={cancel} className="h-11 px-5 rounded-xl text-sm font-black text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/5">إلغاء</button>
            <button type="button" onClick={attach} disabled={!pages.length || busy}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />} إرفاق {pages.length ? `(${pages.length} ${pages.length === 1 ? 'صفحة' : 'صفحات'})` : ''}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
