'use client';

/**
 * نافذة السحب المباشر من السكنر وبرامج التعريف المرفقة (تظهر على كافة المتصفحات: ويندوز، ماك، تابلت، وهواتف):
 *  - إذا كان برنامج السكنر مثبّتاً ويعمل على الجهاز (أو عبر الشبكة)، يتم السحب والإرفاق مباشرةً بنقرة واحدة دون فتح النافذة.
 *  - إذا لم يكن البرنامج مثبّتاً بعد على الجهاز، تفتح هذه النافذة وتعرض برامج الربط المرفقة للتنزيل والتنصيب الفوري:
 *      • لويندوز: scanner_service.exe
 *      • للماك: OPDC-Mac-Scanner.zip (Install-Mac-Scanner.command)
 *      • للتابلت والهواتف: الربط عبر شبكة المكتب أو المسح الضوئي بالكاميرا / ملفات الجهاز.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ScanLine, X, Download, Loader2, CheckCircle2, AlertTriangle, Trash2,
  ChevronLeft, ChevronRight, Plus, Paperclip, Camera, FileDown, RefreshCw,
  Printer, ExternalLink, Laptop, Smartphone, Wifi,
} from 'lucide-react';
import {
  SCANNER_SETUP_EVENT,
  SCANNER_SESSION_EVENT,
  SCANNER_SERVICE_EXE_URL,
  SCANNER_MAC_ZIP_URL,
  finishScan,
  scannerErrorMessage,
  stitchPages,
  pagesToPdf,
  detectClientOS,
  listConnectedScanners,
  directScanFromService,
  readScanPrefs,
  saveScanPrefs,
  type ScanColor,
  type ScanOptions,
  type ScannerDeviceInfo,
} from '@/lib/scannerBridge';

type Page = { id: string; src: string };

const readAsDataUrl = (f: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });

async function compressPhoto(src: string, color: ScanColor): Promise<string> {
  if (src.startsWith('data:application/pdf')) return src;
  const im = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
  const s = Math.min(1, 1800 / Math.max(im.width, im.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.width * s));
  c.height = Math.max(1, Math.round(im.height * s));
  const ctx = c.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  if (color === 'gray') ctx.filter = 'grayscale(1) contrast(1.12)';
  else if (color === 'bw') ctx.filter = 'grayscale(1) contrast(1.4)';
  ctx.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}

export default function ScannerSetupDialog() {
  const [open, setOpen] = useState(false);
  const [setupOnly, setSetupOnly] = useState(false);
  const [prefs, setPrefs] = useState(readScanPrefs);
  const [lanInput, setLanInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [serviceOk, setServiceOk] = useState<boolean | null>(null);
  const [serviceVersion, setServiceVersion] = useState('');
  const [devices, setDevices] = useState<ScannerDeviceInfo[]>([]);
  const [errMsg, setErrMsg] = useState('');
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);

  const clientOS = typeof window !== 'undefined' ? detectClientOS() : 'windows';

  const updatePrefs = (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveScanPrefs(patch);
  };

  const checkServiceAndDevices = useCallback(async () => {
    setChecking(true);
    setErrMsg('');
    try {
      const info = await listConnectedScanners();
      setServiceOk(info.ok);
      setServiceVersion(info.serviceVersion || '');
      setDevices(info.devices || []);
      if (info.ok && info.selectedDevice && !readScanPrefs().deviceName) {
        updatePrefs({ deviceName: info.selectedDevice });
      }
      if (info.ok && info.devices.length === 0) {
        setErrMsg(scannerErrorMessage('NO_SCANNER'));
      }
    } catch {
      setServiceOk(false);
    } finally {
      setChecking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onScan = (e: Event) => {
      const o = ((e as CustomEvent).detail || {}) as ScanOptions;
      setPages([]);
      setErrMsg('');
      setSetupOnly(false);
      const cur = readScanPrefs();
      const merged = {
        ...cur,
        ...(o.color ? { color: o.color } : {}),
        ...(o.dpi ? { dpi: o.dpi } : {}),
        ...(typeof o.feeder === 'boolean' ? { feeder: o.feeder } : {}),
      };
      setPrefs(merged);
      setLanInput(merged.lanHost || '');
      setOpen(true);
      void checkServiceAndDevices();
    };
    const onSetup = () => {
      setPages([]);
      setErrMsg('');
      setSetupOnly(true);
      const cur = readScanPrefs();
      setPrefs(cur);
      setLanInput(cur.lanHost || '');
      setOpen(true);
      void checkServiceAndDevices();
    };
    window.addEventListener(SCANNER_SESSION_EVENT, onScan);
    window.addEventListener(SCANNER_SETUP_EVENT, onSetup);
    return () => {
      window.removeEventListener(SCANNER_SESSION_EVENT, onScan);
      window.removeEventListener(SCANNER_SETUP_EVENT, onSetup);
    };
  }, [checkServiceAndDevices]);

  const handleDirectScanInModal = async () => {
    setScanning(true);
    setErrMsg('');
    try {
      const out = await directScanFromService(prefs, (pageUrl, num) => {
        setPages((prev) => [...prev, { id: `scan_${Date.now()}_${num}`, src: pageUrl }]);
      });
      if (!out.success) {
        if (out.code !== 'CANCELLED') {
          setErrMsg(out.error || scannerErrorMessage(String(out.code || 'SCAN_FAILED')));
        }
        if (out.code === 'NOT_INSTALLED') setServiceOk(false);
        return;
      }
      if (!setupOnly && out.image) {
        finishScan(out);
        setOpen(false);
      }
    } finally {
      setScanning(false);
    }
  };

  const pickPhotos = (capture: boolean) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = capture ? 'image/*' : 'image/*,application/pdf';
    input.multiple = !capture;
    if (capture) input.setAttribute('capture', 'environment');
    input.onchange = async () => {
      const files = Array.from(input.files || []).slice(0, 12);
      const added: Page[] = [];
      for (const f of files) {
        try {
          const dataUrl = await readAsDataUrl(f);
          const src = await compressPhoto(dataUrl, prefs.color);
          added.push({ id: `f${Date.now()}${Math.random()}`, src });
        } catch { /* */ }
      }
      if (added.length > 0) {
        // إذا كان ملف PDF واحداً مرفوعاً من خارج وضع الإعداد نرفقه فوراً
        if (!setupOnly && added.length === 1 && added[0].src.startsWith('data:application/pdf')) {
          finishScan({
            success: true,
            image: added[0].src,
            pages: [added[0].src],
            pdf: added[0].src,
            count: 1,
            method: 'file',
          });
          setOpen(false);
          return;
        }
        setPages((p) => [...p, ...added]);
      }
    };
    input.click();
  };

  const move = (i: number, d: number) =>
    setPages((p) => {
      const j = i + d;
      if (j < 0 || j >= p.length) return p;
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const cancel = () => {
    setOpen(false);
    if (!setupOnly) {
      finishScan({ success: false, code: 'CANCELLED', error: scannerErrorMessage('CANCELLED') });
    }
  };

  const attach = async () => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const srcs = pages.map((p) => p.src);
      const image = srcs.length === 1 && srcs[0].startsWith('data:application/pdf') ? srcs[0] : await stitchPages(srcs);
      let pdf = '';
      if (srcs[0].startsWith('data:application/pdf')) pdf = srcs[0];
      else {
        try { pdf = await pagesToPdf(srcs); } catch { /* */ }
      }
      finishScan({ success: true, image, pages: srcs, pdf, count: srcs.length, method: serviceOk ? 'scanner_service' : 'photo' });
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const pdf = pages[0].src.startsWith('data:application/pdf') ? pages[0].src : await pagesToPdf(pages.map((p) => p.src));
      const a = document.createElement('a');
      a.href = pdf;
      a.download = `مستند_ممسوح_${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
    } finally {
      setBusy(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const sizeKb = Math.round(pages.reduce((s, p) => s + p.src.length * 0.75, 0) / 1024);
  const seg = (active: boolean) =>
    `h-9 px-3 rounded-xl text-xs font-black border transition ${
      active
        ? 'bg-emerald-600 border-emerald-600 text-white'
        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
    }`;

  return createPortal(
    <div className="fixed inset-0 z-[10040] flex items-center justify-center bg-black/65 p-3" dir="rtl" role="dialog" aria-modal="true">
      <div className="w-full max-w-3xl max-h-[94vh] flex flex-col rounded-3xl overflow-hidden bg-white dark:bg-[#0c1a13] border border-slate-200 dark:border-emerald-900/50 shadow-2xl">
        {/* الترويسة */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-emerald-700 text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <ScanLine className="w-5 h-5" />
            </span>
            <div>
              <div className="text-lg font-black">السحب المباشر من السكنر وبرامج الربط المرفقة</div>
              <div className="text-xs text-emerald-100">
                يعمل تلقائياً على الويندوز والماك والتابلت والهواتف — يسحب المستند ويرفقه مباشرةً بالمعاملة
              </div>
            </div>
          </div>
          <button type="button" onClick={cancel} className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* 1. حالة الاتصال المباشر بالسكنر + برامج التنصيب المرفقة لكل الأنظمة */}
          <div className={`rounded-2xl border p-4 space-y-3.5 ${
            serviceOk
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
              : 'border-amber-300 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-900/15'
          }`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-sm">
                {checking ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span className="text-slate-700 dark:text-slate-200">جاري الفحص التلقائي لبرنامج السكنر والأجهزة الموصّلة...</span>
                  </>
                ) : serviceOk ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-800 dark:text-emerald-200">
                      متصل ببرنامج السكنر بنجاح {serviceVersion ? `(${serviceVersion})` : ''} — السحب الأوتوماتيكي مفعل!
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    <span className="text-amber-900 dark:text-amber-200">
                      للسحب المباشر بضغطة زر: نزّل وثبّت برنامج ربط السكنر المرفق أدناه (مرّة واحدة فقط)
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={checkServiceAndDevices}
                disabled={checking}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 hover:border-emerald-500 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>فحص الاتصال بالسكنر الآن</span>
              </button>
            </div>

            {serviceOk ? (
              <div className="space-y-2.5 pt-1">
                {devices.length > 0 ? (
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                      السكنر العامل المعتمد ({devices.length} جهاز مكتشف):
                    </label>
                    <select
                      value={prefs.deviceName || devices[0]?.productName || ''}
                      onChange={(e) => updatePrefs({ deviceName: e.target.value })}
                      className="w-full h-10 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
                    >
                      {devices.map((d) => (
                        <option key={d.productName} value={d.productName}>
                          {d.productName} {d.isDefault ? ' (الافتراضي)' : ''}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                      بمجرد الضغط على «سحب من السكنر» في أي شاشة بالنظام، سيسحب مباشرةً من هذا السكنر ويرفق الملف أوتوماتيكياً!
                    </p>
                  </div>
                ) : (
                  <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                    برنامج السكنر يعمل بنجاح، لكن لا يوجد سكنر مشغّل أو موصّل حالياً. شغّل السكنر وتأكد من السلك/الشبكة ثم اضغط «فحص الاتصال بالسكنر الآن».
                  </div>
                )}
              </div>
            ) : (
              /* بطاقات تحميل برامج ربط السكنر المرفقة (تظهر للجميع بوضوح للويندوز والماك والتابلت/الهاتف) */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {/* 1) حزمة الويندوز الرسمية */}
                <div className={`rounded-2xl border p-3.5 space-y-2.5 bg-white dark:bg-slate-900/90 ${
                  clientOS === 'windows' ? 'border-2 border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200 dark:border-slate-700'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-black text-sm text-slate-900 dark:text-white">
                      <Laptop className="w-4 h-4 text-emerald-600" />
                      <span>برنامج السكنر للويندوز (Windows)</span>
                    </div>
                    {clientOS === 'windows' && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">جهازك الحالي</span>
                    )}
                  </div>
                  <p className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                    يربط جميع أجهزة السكنر المعرّفة على ويندوز (TWAIN / WIA / USB / الشبكة) بالمتصفح مباشرةً. نزّله ونصّبه مرة واحدة فقط (Next ← Install).
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={SCANNER_SERVICE_EXE_URL}
                      download="scanner_service.exe"
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" /> تنزيل scanner_service.exe
                    </a>
                    <a
                      href="https://localhost:25329/api/VintasoftTwainApi"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[11px] font-black text-slate-700 dark:text-slate-200"
                      title="اضغط مرة واحدة بعد التنصيب إذا طلب المتصفح السماح بالمنفذ المحلي"
                    >
                      <ExternalLink className="w-3 h-3" /> تفعيل المنفذ
                    </a>
                  </div>
                </div>

                {/* 2) حزمة الماك الرسمية */}
                <div className={`rounded-2xl border p-3.5 space-y-2.5 bg-white dark:bg-slate-900/90 ${
                  clientOS === 'mac' ? 'border-2 border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200 dark:border-slate-700'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-black text-sm text-slate-900 dark:text-white">
                      <Laptop className="w-4 h-4 text-teal-600" />
                      <span>برنامج السكنر للماك (macOS)</span>
                    </div>
                    {clientOS === 'mac' && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">جهازك الحالي</span>
                    )}
                  </div>
                  <p className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                    يربط سكنرات الـ USB والـ Wi-Fi AirScan بأجهزة الماك مباشرةً. نزّل الملف وفك ضغطه ثم افتح <b>Install-Mac-Scanner.command</b> مرة واحدة فقط.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={SCANNER_MAC_ZIP_URL}
                      download="OPDC-Mac-Scanner.zip"
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" /> تنزيل برنامج سكنر الماك (.zip)
                    </a>
                  </div>
                </div>

                {/* 3) ربط التابلت والهواتف عبر الشبكة المحلية */}
                <div className={`md:col-span-2 rounded-2xl border p-3 bg-white/80 dark:bg-slate-900/70 space-y-2 ${
                  clientOS === 'mobile' ? 'border-2 border-emerald-500' : 'border-slate-200 dark:border-slate-700'
                }`}>
                  <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
                    <Smartphone className="w-4 h-4 text-indigo-500" />
                    <Wifi className="w-4 h-4 text-indigo-500" />
                    <span>لأجهزة التابلت والهواتف: يمكنك السحب بالكاميرا الذكية أدناه، أو إدخال IP حاسوب المكتب المربوط بالسكنر على نفس الشبكة:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={lanInput}
                      onChange={(e) => setLanInput(e.target.value)}
                      placeholder="مثال: 192.168.1.25 (اختياري)"
                      className="flex-1 min-w-[180px] h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updatePrefs({ lanHost: lanInput.trim() });
                        void checkServiceAndDevices();
                      }}
                      className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black"
                    >
                      حفظ وفحص سكنر الشبكة
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* إعدادات السحب */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-slate-500 ml-1">اللون:</span>
              {([['color', 'ملوّن (للأختام)'], ['gray', 'رمادي'], ['bw', 'أبيض وأسود']] as [ScanColor, string][]).map(([v, l]) => (
                <button key={v} type="button" className={seg(prefs.color === v)} onClick={() => updatePrefs({ color: v })}>
                  {l}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-slate-500 ml-1">الدقة:</span>
              {[150, 200, 300].map((d) => (
                <button key={d} type="button" className={seg(prefs.dpi === d)} onClick={() => updatePrefs({ dpi: d })}>
                  {d}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-slate-500 ml-1">المصدر:</span>
              <button type="button" className={seg(!prefs.feeder)} onClick={() => updatePrefs({ feeder: false })}>
                الزجاج / تلقائي
              </button>
              <button type="button" className={seg(prefs.feeder)} onClick={() => updatePrefs({ feeder: true })}>
                المُلقّم (ADF عدة أوراق)
              </button>
            </div>
          </div>

          {/* أزرار السحب الفوري والبدائل */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDirectScanInModal}
              disabled={scanning}
              className="inline-flex items-center gap-2 h-12 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-black disabled:opacity-60 shadow-md"
            >
              {scanning ? <Loader2 className="w-5 h-5 animate-spin" /> : pages.length ? <Plus className="w-5 h-5" /> : <Printer className="w-5 h-5" />}
              {scanning ? 'جارٍ السحب من السكنر…' : pages.length ? 'سحب صفحة أخرى من السكنر' : 'سحب مباشر من السكنر الآن'}
            </button>

            <button
              type="button"
              onClick={() => pickPhotos(true)}
              className="inline-flex items-center gap-2 h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-black hover:border-emerald-400"
            >
              <Camera className="w-4 h-4" /> تصوير / مسح بالكاميرا
            </button>

            <button
              type="button"
              onClick={() => pickPhotos(false)}
              className="inline-flex items-center gap-2 h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-black hover:border-emerald-400"
            >
              <Paperclip className="w-4 h-4" /> اختيار ملف PDF أو صورة
            </button>
          </div>

          {errMsg && (
            <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-3 text-sm font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errMsg}</span>
            </div>
          )}

          {/* معاينة الصفحات */}
          {pages.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-black text-slate-500">
                <span>الصفحات الجاهزة للإرفاق ({pages.length}) — الحجم ≈ {sizeKb} ك.ب</span>
                <button type="button" onClick={() => setPages([])} className="text-rose-600 hover:underline">
                  مسح الكل
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {pages.map((p, i) => (
                  <div key={p.id} className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                    {p.src.startsWith('data:application/pdf') ? (
                      <div className="w-full h-44 flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800 text-rose-600 font-black text-xs p-3 text-center">
                        <FileDown className="w-8 h-8 mb-1" />
                        ملف PDF جاهز للإرفاق
                      </div>
                    ) : (
                      <img src={p.src} alt={`صفحة ${i + 1}`} className="w-full h-44 object-contain bg-white" />
                    )}
                    <div className="flex items-center justify-between px-2 py-1.5 bg-slate-900/80 text-white text-xs font-black">
                      <span>صفحة {i + 1}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 disabled:opacity-30" title="تقديم">
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === pages.length - 1} className="p-1 disabled:opacity-30" title="تأخير">
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setPages((x) => x.filter((y) => y.id !== p.id))} className="p-1 text-rose-300" title="حذف">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* التذييل */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <button type="button" onClick={cancel} className="h-10 px-4 rounded-xl text-sm font-black text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800">
            {setupOnly ? 'إغلاق' : 'إلغاء'}
          </button>
          {pages.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadPdf}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                <FileDown className="w-4 h-4" /> تنزيل PDF
              </button>
              {!setupOnly && (
                <button
                  type="button"
                  onClick={attach}
                  disabled={busy}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black disabled:opacity-40"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  إرفاق بالمعاملة ({pages.length})
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
