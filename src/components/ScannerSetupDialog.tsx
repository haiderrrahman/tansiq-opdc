'use client';

/**
 * نافذة المسح الضوئي المباشر وإدارة الصفحات — OPDC Scan Agent v2 (NAPS2.Sdk — WIA / TWAIN)
 *
 * تجمع بين أفضل ممارسات أنظمة الأرشفة الحديثة:
 *  - الاتصال الآمن بـ OPDC-Scan-Agent على http://127.0.0.1:47321 (بدون شهادة SSL وبدون تراخيص مدفوعة)
 *  - اختيار السكنر (WIA / TWAIN 32-bit & 64-bit) والمصدر (مسطح / ملقّم ADF / وجهين Duplex) والدقة (150/200/300 DPI)
 *  - معاينة الصفحات الممسوحة + إضافة صفحات أخرى + تدوير 90° + إعادة ترتيب + حذف + تصدير PDF + إرفاق فوري بالمعاملة
 */
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ScanLine, X, Download, Loader2, CheckCircle2, AlertTriangle, Trash2,
  ChevronLeft, ChevronRight, Plus, Paperclip, Camera, FileDown, RefreshCw,
  RotateCw, Laptop, ShieldCheck, Layers,
} from 'lucide-react';
import {
  SCANNER_SETUP_EVENT,
  SCANNER_SESSION_EVENT,
  SCANNER_WIN_AGENT_URL,
  LATEST_SCANNER_AGENT_VERSION,
  LOCAL_AGENT_PORT,
  finishScan,
  scannerErrorMessage,
  stitchPages,
  pagesToPdf,
  rotatePageImage,
  listConnectedScanners,
  directScanFromService,
  readScanPrefs,
  saveScanPrefs,
  type ScanColor,
  type ScanSource,
  type ScanOptions,
  type ScanPrefs,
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
  return c.toDataURL('image/jpeg', 0.8);
}

export default function ScannerSetupDialog() {
  const [open, setOpen] = useState(false);
  const [setupOnly, setSetupOnly] = useState(false);
  const [prefs, setPrefs] = useState<ScanPrefs>(readScanPrefs);
  const [checking, setChecking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [serviceOk, setServiceOk] = useState<boolean | null>(null);
  const [serviceVersion, setServiceVersion] = useState('');
  const [devices, setDevices] = useState<ScannerDeviceInfo[]>([]);
  const [errMsg, setErrMsg] = useState('');
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const updatePrefs = useCallback((patch: Partial<ScanPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveScanPrefs(patch);
      return next;
    });
  }, []);

  const checkServiceAndDevices = useCallback(async () => {
    setChecking(true);
    setErrMsg('');
    try {
      const info = await listConnectedScanners();
      setServiceOk(info.ok);
      setServiceVersion(info.serviceVersion || '');
      setDevices(info.devices || []);
      if (info.ok && info.devices.length > 0) {
        const cur = readScanPrefs();
        const exists = info.devices.some((d) => d.id === cur.deviceId || d.productName === cur.deviceName);
        if (!exists) {
          const first = info.devices[0];
          updatePrefs({ deviceId: first.id, deviceName: first.productName, driver: first.driver });
        }
      } else if (info.ok && info.devices.length === 0) {
        setErrMsg(scannerErrorMessage('NO_SCANNER'));
      }
    } catch {
      setServiceOk(false);
    } finally {
      setChecking(false);
    }
  }, [updatePrefs]);

  useEffect(() => {
    const onScan = (e: Event) => {
      const o = ((e as CustomEvent).detail || {}) as ScanOptions;
      setPages([]);
      setErrMsg('');
      setSetupOnly(false);
      const cur = readScanPrefs();
      const merged: ScanPrefs = {
        ...cur,
        ...(o.color ? { color: o.color } : {}),
        ...(o.dpi ? { dpi: o.dpi } : {}),
        ...(o.source ? { source: o.source } : o.duplex ? { source: 'duplex' } : o.feeder ? { source: 'feeder' } : {}),
      };
      setPrefs(merged);
      setOpen(true);
      void checkServiceAndDevices();
    };
    const onSetup = () => {
      setPages([]);
      setErrMsg('');
      setSetupOnly(true);
      setPrefs(readScanPrefs());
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

  const handleScanNow = async () => {
    setScanning(true);
    setErrMsg('');
    try {
      const out = await directScanFromService(
        {
          deviceId: prefs.deviceId || undefined,
          deviceName: prefs.deviceName || undefined,
          driver: prefs.driver || undefined,
          dpi: prefs.dpi,
          color: prefs.color,
          source: prefs.source,
          duplex: prefs.source === 'duplex',
        },
        (pageUrl, num) => {
          setPages((prev) => [...prev, { id: `scan_${Date.now()}_${num}_${Math.random()}`, src: pageUrl }]);
        }
      );
      if (!out.success) {
        if (out.code !== 'CANCELLED') {
          setErrMsg(out.error || scannerErrorMessage(String(out.code || 'SCAN_FAILED')));
        }
        if (out.code === 'NOT_INSTALLED') setServiceOk(false);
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
      const files = Array.from(input.files || []).slice(0, 15);
      const added: Page[] = [];
      for (const f of files) {
        try {
          const dataUrl = await readAsDataUrl(f);
          const src = await compressPhoto(dataUrl, prefs.color);
          added.push({ id: `f_${Date.now()}_${Math.random()}`, src });
        } catch { /* ignore */ }
      }
      if (added.length > 0) {
        if (!setupOnly && added.length === 1 && added[0].src.startsWith('data:application/pdf') && pages.length === 0) {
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

  const movePage = (i: number, delta: number) =>
    setPages((p) => {
      const j = i + delta;
      if (j < 0 || j >= p.length) return p;
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const rotatePage = async (id: string) => {
    const target = pages.find((p) => p.id === id);
    if (!target || target.src.startsWith('data:application/pdf')) return;
    try {
      const rotated = await rotatePageImage(target.src, 90);
      setPages((prev) => prev.map((p) => (p.id === id ? { ...p, src: rotated } : p)));
    } catch { /* ignore */ }
  };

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
      let pdf = '';
      if (srcs.length === 1 && srcs[0].startsWith('data:application/pdf')) {
        pdf = srcs[0];
      } else {
        try { pdf = await pagesToPdf(srcs); } catch { /* ignore */ }
      }
      // دمج جميع الصفحات الممسوحة في ملف PDF واحد مضغوط عالي الوضوح لرفعه مباشرة كملف واحد دون تقطيع
      const image = pdf || (srcs.length === 1 ? srcs[0] : await stitchPages(srcs));
      finishScan({
        success: true,
        image,
        pages: srcs,
        pdf,
        count: srcs.length,
        deviceName: prefs.deviceName || undefined,
        method: serviceOk ? 'opdc_scan_agent' : 'photo',
      });
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const pdf = pages[0].src.startsWith('data:application/pdf')
        ? pages[0].src
        : await pagesToPdf(pages.map((p) => p.src));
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
        ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
    }`;

  return createPortal(
    <div className="fixed inset-0 z-[10040] flex items-center justify-center bg-black/65 p-3" dir="rtl" role="dialog" aria-modal="true">
      <div className="w-full max-w-4xl max-h-[94vh] flex flex-col rounded-3xl overflow-hidden bg-white dark:bg-[#0c1a13] border border-slate-200 dark:border-emerald-900/50 shadow-2xl">
        {/* الترويسة */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-emerald-700 text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <ScanLine className="w-5 h-5" />
            </span>
            <div>
              <div className="text-lg font-black">مركز المسح الضوئي المباشر (OPDC Scan Agent)</div>
              <div className="text-xs text-emerald-100">
                ربط مباشر وآمن مع سكنرات ويندوز (WIA / TWAIN 32-bit &amp; 64-bit) — مسطح، ملقّم ADF، ووجهين Duplex
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={cancel}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* 1. حالة الاتصال بأداة السكنر المحلي */}
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              serviceOk
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-amber-300 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-900/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-sm">
                {checking ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span className="text-slate-700 dark:text-slate-200">
                      جاري فحص أداة السكنر المحلي (127.0.0.1:{LOCAL_AGENT_PORT})...
                    </span>
                  </>
                ) : serviceOk ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-800 dark:text-emerald-200">
                      متصل بأداة السكنر بنجاح {serviceVersion ? `(v${serviceVersion})` : ''} — جاهز للمسح الفوري
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    <span className="text-amber-900 dark:text-amber-200">
                      أداة السكنر المحلي غير مشغّلة على هذا الحاسوب — نزّلها وشغّلها مرة واحدة فقط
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
                <span>فحص الاتصال</span>
              </button>
            </div>

            {serviceOk ? (
              <div className="space-y-3 pt-1">
                {serviceVersion && serviceVersion < LATEST_SCANNER_AGENT_VERSION && (
                  <div className="rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        يتوفر تحديث مهم لأداة السكنر (v{LATEST_SCANNER_AGENT_VERSION}) لدعم سحب كافة أوراق الملقّم (ADF) في ملف PDF واحد — نزّل ملف التحديث وشغّله مرة واحدة على حاسبة الويندوز.
                      </span>
                    </div>
                    <a
                      href={SCANNER_WIN_AGENT_URL}
                      download="Install-OPDC-Scanner.cmd"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-xs shadow-sm shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>تنزيل التحديث (v{LATEST_SCANNER_AGENT_VERSION})</span>
                    </a>
                  </div>
                )}
                {devices.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                        جهاز السكنر المتصل ({devices.length} جهاز مكتشف):
                      </label>
                      <select
                        value={prefs.deviceId || devices[0]?.id || ''}
                        onChange={(e) => {
                          const found = devices.find((d) => d.id === e.target.value);
                          if (found) {
                            updatePrefs({ deviceId: found.id, deviceName: found.productName, driver: found.driver });
                          }
                        }}
                        className="w-full h-10 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
                      >
                        {devices.map((d) => (
                          <option key={`${d.driver}-${d.id}`} value={d.id}>
                            {d.productName} [{d.driver.toUpperCase()}] {d.isDefault ? ' — الافتراضي' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                    أداة السكنر تعمل، لكن لم يتم اكتشاف سكنر مشغّل. تأكد من توصيل السكنر بالـ USB وتشغيله ثم اضغط «فحص الاتصال».
                  </div>
                )}
              </div>
            ) : (
              /* بطاقة التثبيت السريع بنقرة واحدة (ملف واحد بدون فك ضغط) */
              <div className="rounded-2xl border-2 border-emerald-500 ring-2 ring-emerald-500/15 p-4 space-y-2.5 bg-white dark:bg-slate-900/90">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black text-sm text-slate-900 dark:text-white">
                    <Laptop className="w-4 h-4 text-emerald-600" />
                    <span>تثبيت أداة السكنر السريع (ملف واحد — بدون فك ضغط)</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                    Windows 10 / 11
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <a
                    href={SCANNER_WIN_AGENT_URL}
                    download="Install-OPDC-Scanner.cmd"
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black shadow-md"
                  >
                    <Download className="w-4 h-4" /> 1. تنزيل أداة السكنر (Install-OPDC-Scanner.cmd)
                  </a>
                </div>
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                  2. افتح الملف الذي نزل بنقرة مزدوجة عادية ← تظهر رسالة نجاح ويثبّت نفسه تلقائياً مع ويندوز ← 3. اضغط <b>«فحص الاتصال»</b> أعلاه.
                </div>
                <div className="flex items-start gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>آمن 100% عبر PowerShell الرسمي من مايكروسوفت — لا يحتاج فك ضغط ولا صلاحيات مدير. وإذا طلب المتصفح إذن الشبكة المحلية اضغط <b>سماح (Allow)</b>.</span>
                </div>
              </div>
            )}
          </div>

          {/* 2. أزرار المسح السريع + إعدادات مبسطة قابلة للفتح */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleScanNow}
                  disabled={scanning || !serviceOk || devices.length === 0}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black shadow-md disabled:opacity-50"
                >
                  {scanning ? <Loader2 className="w-5 h-5 animate-spin" /> : pages.length > 0 ? <Plus className="w-5 h-5" /> : <ScanLine className="w-5 h-5" />}
                  <span>
                    {scanning
                      ? 'جاري سحب المستند من السكنر...'
                      : pages.length > 0
                        ? 'سحب صفحة إضافية'
                        : 'بدء المسح الضوئي الآن'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => pickPhotos(true)}
                  className="inline-flex items-center gap-1.5 h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                >
                  <Camera className="w-4 h-4 text-emerald-600" />
                  <span>كاميرا</span>
                </button>

                <button
                  type="button"
                  onClick={() => pickPhotos(false)}
                  className="inline-flex items-center gap-1.5 h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                >
                  <Paperclip className="w-4 h-4 text-emerald-600" />
                  <span>ملف</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-black text-slate-600 dark:text-slate-300 hover:border-emerald-500"
              >
                {showAdvanced
                  ? 'إخفاء الإعدادات ▲'
                  : `الإعدادات: ${prefs.source === 'duplex' ? 'وجهين' : prefs.source === 'feeder' ? 'ملقّم ADF' : 'مسطح'} • ${prefs.color === 'color' ? 'ملون' : prefs.color === 'bw' ? 'أبيض وأسود' : 'رمادي'} • ${prefs.dpi} DPI ▼`}
              </button>
            </div>

            {showAdvanced && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">مصدر الورق</div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      ['flatbed', 'مسطح'],
                      ['feeder', 'ملقّم ADF'],
                      ['duplex', 'وجهين'],
                    ] as Array<[ScanSource, string]>).map(([val, lbl]) => (
                      <button key={val} type="button" onClick={() => updatePrefs({ source: val })} className={seg(prefs.source === val)}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">نوع اللون</div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      ['gray', 'رمادي (موصى به)'],
                      ['color', 'ملون'],
                      ['bw', 'أبيض وأسود'],
                    ] as Array<[ScanColor, string]>).map(([val, lbl]) => (
                      <button key={val} type="button" onClick={() => updatePrefs({ color: val })} className={seg(prefs.color === val)}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">الدقة (DPI)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[150, 200, 300].map((d) => (
                      <button key={d} type="button" onClick={() => updatePrefs({ dpi: d })} className={seg(prefs.dpi === d)}>
                        {d} DPI
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {errMsg && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-black text-rose-700 dark:text-rose-300">
              {errMsg}
            </div>
          )}

          {/* 3. معاينة وإدارة صفحات المستند الممسوح */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-black text-slate-800 dark:text-slate-100">
                <Layers className="w-4 h-4 text-emerald-600" />
                <span>معاينة المستند ({pages.length} صفحة)</span>
                {pages.length > 0 && (
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    • الحجم التقريبي: {sizeKb} KB
                  </span>
                )}
              </div>
              {pages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPages([])}
                  className="text-xs font-black text-rose-600 hover:underline"
                >
                  مسح كل الصفحات
                </button>
              )}
            </div>

            {pages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                ستظهر هنا صفحات الكتاب فور سحبها من السكنر — يمكنك إضافة صفحات أخرى، تدويرها، إعادة ترتيبها، أو حذفها قبل الحفظ.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {pages.map((p, idx) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[3/4] bg-white dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                      {p.src.startsWith('data:application/pdf') ? (
                        <div className="text-center p-3 text-xs font-black text-emerald-700 dark:text-emerald-400">
                          ملف PDF جاهز
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.src} alt={`صفحة ${idx + 1}`} className="w-full h-full object-contain" />
                      )}
                      <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-lg bg-slate-900/75 text-white text-[10px] font-black">
                        صفحة {idx + 1}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 p-1.5 bg-slate-100 dark:bg-slate-800/80">
                      <button
                        type="button"
                        onClick={() => movePage(idx, -1)}
                        disabled={idx === 0}
                        title="تحريك لليمين"
                        className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(p.id)}
                        disabled={p.src.startsWith('data:application/pdf')}
                        title="تدوير 90°"
                        className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePage(idx, 1)}
                        disabled={idx === pages.length - 1}
                        title="تحريك لليسار"
                        className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPages((prev) => prev.filter((x) => x.id !== p.id))}
                        title="حذف الصفحة"
                        className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* الشريط السفلي */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={cancel}
            className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200"
          >
            إغلاق
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {pages.length > 0 && (
              <button
                type="button"
                onClick={downloadPdf}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-black hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50"
              >
                <FileDown className="w-4 h-4" />
                <span>تنزيل PDF</span>
              </button>
            )}

            {!setupOnly && (
              <button
                type="button"
                onClick={attach}
                disabled={busy || pages.length === 0}
                className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-sm disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>حفظ وإرفاق المستند ({pages.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
