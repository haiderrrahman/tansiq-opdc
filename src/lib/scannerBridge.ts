/**
 * جسر السكنر المحلي الموحّد — OPDC Scan Agent v2 (مبني على NAPS2.Sdk + WIA / TWAIN 32-bit & 64-bit)
 *
 * المعمارية:
 *   [صفحة النظام في المتصفح] ⇄ http://127.0.0.1:47321 (CORS + Token + Private Network Access)
 *                            ⇄ [OPDC-Scan-Agent على ويندوز (C# / .NET 8 + NAPS2.Sdk)]
 *                            ⇄ [TWAIN / WIA] ⇄ [السكنر]
 *
 * ملاحظة أمنية ومتصفح Chrome/Edge:
 *   - لا يُرسل أي طلب إلى 127.0.0.1 تلقائياً عند فتح الصفحة؛ فقط عند ضغط المستخدم على «سحب من السكنر» أو «فحص الاتصال».
 *   - المتصفحات الحديثة تعفي 127.0.0.1 من قيود Mixed Content عند استدعائه من HTTPS، وتطلب موافقة مرة واحدة للوصول للشبكة المحلية.
 */

export const SCANNER_SETUP_EVENT = 'opdc:scanner-setup';
export const SCANNER_SESSION_EVENT = 'opdc:scanner-session';

// رابط تنزيل أداة السكنر لويندوز (ملف واحد بدون فك ضغط)
export const SCANNER_WIN_AGENT_URL = '/scanner/Install-OPDC-Scanner.cmd';
export const SCANNER_TOOL_URL = SCANNER_WIN_AGENT_URL;
export const LATEST_SCANNER_AGENT_VERSION = '2.4.0';

export const LOCAL_AGENT_PORT = 47321;
export const LOCAL_AGENT_TOKEN = 'opdc-local-scan-agent-v2';

export const WINDOWS_AGENT_ENDPOINTS = [
  `http://127.0.0.1:${LOCAL_AGENT_PORT}`,
  `http://localhost:${LOCAL_AGENT_PORT}`,
] as const;

export const SCAN_PREFS_KEY = 'opdc_scan_prefs_v5';
export const PREFERRED_SCANNER_KEY = 'opdc_preferred_scanner_v2';

export type ScanColor = 'gray' | 'color' | 'bw';
export type ScanSource = 'flatbed' | 'feeder' | 'duplex';
export type ScannerDriver = 'wia' | 'twain';
export type BridgeKind = 'opdc_agent';

export type ScanOptions = {
  dpi?: number;
  color?: ScanColor;
  source?: ScanSource;
  /** للتوافق مع الأزرار القديمة */
  feeder?: boolean;
  duplex?: boolean;
  deviceId?: string;
  deviceName?: string;
  driver?: ScannerDriver;
  includePdf?: boolean;
  mode?: 'direct' | 'dialog';
};

export type ScanOutput = {
  success: boolean;
  image?: string;
  pages?: string[];
  pdf?: string;
  count?: number;
  deviceName?: string;
  driver?: string;
  method?: string;
  code?: string;
  error?: string;
};

export type ScannerDeviceInfo = {
  id: string;
  productName: string;
  driver: ScannerDriver;
  isDefault?: boolean;
  bridgeKind: BridgeKind;
};

export type ScanPrefs = {
  color: ScanColor;
  dpi: number;
  source: ScanSource;
  deviceId: string;
  deviceName: string;
  driver: ScannerDriver | '';
};

export type DetectedOS = 'windows' | 'mac' | 'mobile' | 'other';

export function detectClientOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent || '';
  const maxTouch = (navigator as unknown as { maxTouchPoints?: number }).maxTouchPoints || 0;
  if (/Android|iPhone|iPod/i.test(ua)) return 'mobile';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouch > 1)) return 'mobile';
  if (/Windows NT/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
  return 'other';
}

export const isWindowsDesktop = () => detectClientOS() === 'windows';
export const isMacDesktop = () => detectClientOS() === 'mac';
export const isMobileOrTablet = () => detectClientOS() === 'mobile';

const SCAN_ERRORS: Record<string, string> = {
  NOT_INSTALLED: 'أداة السكنر المحلي (OPDC Scan Agent) غير مشغّلة أو غير مثبّتة بعد على هذا الحاسوب. نزّلها وشغّلها مرة واحدة فقط.',
  NO_SCANNER: 'أداة السكنر تعمل بنجاح، لكن لا يوجد جهاز سكنر موصّل أو مشغّل حالياً. شغّل السكنر وتأكد من توصيله ثم أعد المحاولة.',
  PAPER_EMPTY: 'لا توجد ورقة في السكنر (أو الملقّم التلقائي فارغ). ضع المستند ثم أعد المحاولة.',
  PAPER_JAM: 'الورقة عالقة داخل السكنر. أخرج الورقة ثم أعد المحاولة.',
  BUSY: 'السكنر مشغول حالياً بعملية أخرى. انتظر لحظات ثم أعد المحاولة.',
  OFFLINE: 'السكنر مطفأ أو غير متصل بالحاسوب. شغّله ثم أعد المحاولة.',
  CANCELLED: 'تم إلغاء عملية المسح الضوئي.',
  UNAUTHORIZED: 'رمز المصادقة بين المتصفح وأداة السكنر غير متطابق.',
  SCAN_FAILED: 'تعذّر السحب من السكنر. تأكد من تشغيل السكنر ووضع الورقة بشكل صحيح.',
  NO_IMAGE: 'لم يتم استلام أي صورة ممسوحة من السكنر.',
  ERROR: 'حدث خطأ أثناء الاتصال بالسكنر.',
};

export function scannerErrorMessage(code: string, rawMsg?: string): string {
  if (rawMsg && /[\u0600-\u06FF]/.test(rawMsg)) return rawMsg;
  if (SCAN_ERRORS[code]) {
    if (code === 'SCAN_FAILED' && rawMsg) {
      const detail = String(rawMsg).replace(/\s+/g, ' ').trim().slice(0, 120);
      return detail ? `${SCAN_ERRORS.SCAN_FAILED} [${detail}]` : SCAN_ERRORS.SCAN_FAILED;
    }
    return SCAN_ERRORS[code];
  }
  const m = String(rawMsg || '').toLowerCase();
  if (m.includes('paper') && (m.includes('empty') || m.includes('out') || m.includes('feeder'))) return SCAN_ERRORS.PAPER_EMPTY;
  if (m.includes('jam')) return SCAN_ERRORS.PAPER_JAM;
  if (m.includes('offline') || m.includes('not ready') || m.includes('power')) return SCAN_ERRORS.OFFLINE;
  if (m.includes('busy') || m.includes('in use')) return SCAN_ERRORS.BUSY;
  if (m.includes('cancel')) return SCAN_ERRORS.CANCELLED;
  return rawMsg ? `${SCAN_ERRORS.SCAN_FAILED} (${rawMsg})` : SCAN_ERRORS.ERROR;
}

export function readScanPrefs(): ScanPrefs {
  const defaults: ScanPrefs = {
    color: 'color',
    dpi: 200,
    source: 'feeder',
    deviceId: '',
    deviceName: '',
    driver: '',
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(SCAN_PREFS_KEY) || '{}');
    const savedDev = localStorage.getItem(PREFERRED_SCANNER_KEY) || '';
    const source: ScanSource =
      saved.source === 'feeder' || saved.source === 'duplex' || saved.source === 'flatbed'
        ? saved.source
        : 'feeder';
    return {
      color: saved.color === 'gray' || saved.color === 'bw' || saved.color === 'color' ? saved.color : 'color',
      dpi: [150, 200, 300].includes(Number(saved.dpi)) ? Number(saved.dpi) : 200,
      source,
      deviceId: String(saved.deviceId || ''),
      deviceName: String(saved.deviceName || savedDev || ''),
      driver: saved.driver === 'wia' || saved.driver === 'twain' ? saved.driver : '',
    };
  } catch {
    return defaults;
  }
}

export function saveScanPrefs(patch: Partial<ScanPrefs>) {
  if (typeof window === 'undefined') return;
  try {
    const cur = readScanPrefs();
    const next = { ...cur, ...patch };
    localStorage.setItem(SCAN_PREFS_KEY, JSON.stringify(next));
    if (patch.deviceName !== undefined) {
      localStorage.setItem(PREFERRED_SCANNER_KEY, String(patch.deviceName || ''));
    }
  } catch { /* ignore storage errors */ }
}

/* ───────────── أدوات الاتصال بـ OPDC Scan Agent ───────────── */

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 2500
): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: ctrl.signal,
      mode: 'cors',
      cache: 'no-store',
      // Chrome/Edge (Local Network Access): يعرّف الطلب أنه للحاسوب نفسه
      targetAddressSpace: 'loopback',
    } as RequestInit);
    const text = await res.text();
    let parsed: unknown = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { error: text };
    }
    if (!res.ok) {
      const errObj = parsed as { error?: string; code?: string };
      const err = new Error(errObj?.error || `HTTP ${res.status}`) as Error & { code?: string };
      err.code = errObj?.code;
      throw err;
    }
    return parsed as T;
  } finally {
    clearTimeout(timer);
  }
}

function agentHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'X-OPDC-Agent-Token': LOCAL_AGENT_TOKEN,
    ...extra,
  };
}

/** فحص سريع لوجود أداة السكنر المحلي على ويندوز (OPDC-Scan-Agent) */
export async function probeScannerService(timeoutMs = 1800): Promise<{
  ok: boolean;
  bridgeKind?: BridgeKind;
  serviceUrl?: string;
  serviceVersion?: string;
}> {
  for (const url of WINDOWS_AGENT_ENDPOINTS) {
    try {
      const health = await fetchJsonWithTimeout<{ ok?: boolean; version?: string; agent?: string }>(
        `${url}/health`,
        { method: 'GET' },
        timeoutMs
      );
      if (health && health.ok) {
        return {
          ok: true,
          bridgeKind: 'opdc_agent',
          serviceUrl: url,
          serviceVersion: health.version || '2.0.0',
        };
      }
    } catch {
      // جرّب العنوان التالي
    }
  }
  return { ok: false };
}

export async function scannerPing(): Promise<{
  ok: boolean;
  bridgeKind?: BridgeKind;
  serviceUrl?: string;
  serviceVersion?: string;
}> {
  return probeScannerService(30000);
}

/** جلب قائمة أجهزة السكنر الموصولة فعلياً على ويندوز (WIA + TWAIN) */
export async function listConnectedScanners(): Promise<{
  ok: boolean;
  bridgeKind?: BridgeKind;
  serviceUrl?: string;
  serviceVersion?: string;
  devices: ScannerDeviceInfo[];
  selectedDevice?: string;
}> {
  // مهلة طويلة: أول اتصال يُظهر طلب إذن «الوصول للشبكة المحلية» في Chrome/Edge وينتظر موافقة الموظف
  const probe = await probeScannerService(30000);
  if (!probe.ok || !probe.serviceUrl || !probe.bridgeKind) {
    return { ok: false, devices: [] };
  }

  try {
    const res = await fetchJsonWithTimeout<{
      ok?: boolean;
      devices?: Array<{ id?: string; name?: string; productName?: string; driver?: string; isDefault?: boolean }>;
    }>(
      `${probe.serviceUrl}/devices`,
      { method: 'GET', headers: agentHeaders() },
      45000 // أول فحص لسكنرات TWAIN يشغّل عامل 32-bit وقد يأخذ ثوانيَ
    );

    const devices: ScannerDeviceInfo[] = (res?.devices || [])
      .map((d, idx) => {
        const name = String(d.name || d.productName || '').trim();
        const drv: ScannerDriver = d.driver === 'twain' ? 'twain' : 'wia';
        return {
          id: String(d.id || name || `dev_${idx}`),
          productName: name,
          driver: drv,
          isDefault: Boolean(d.isDefault || idx === 0),
          bridgeKind: 'opdc_agent' as const,
        };
      })
      .filter((d) => Boolean(d.productName));

    const prefs = readScanPrefs();
    const matched =
      devices.find((d) => prefs.deviceId && d.id === prefs.deviceId) ||
      devices.find((d) => prefs.deviceName && d.productName === prefs.deviceName) ||
      devices[0];

    return {
      ok: true,
      bridgeKind: probe.bridgeKind,
      serviceUrl: probe.serviceUrl,
      serviceVersion: probe.serviceVersion,
      devices,
      selectedDevice: matched?.productName || '',
    };
  } catch {
    return {
      ok: true,
      bridgeKind: probe.bridgeKind,
      serviceUrl: probe.serviceUrl,
      serviceVersion: probe.serviceVersion,
      devices: [],
    };
  }
}

/* ───────────── معالجة الصفحات (تدوير، دمج، تحويل إلى PDF) ───────────── */

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });

export async function rotatePageImage(src: string, degrees = 90): Promise<string> {
  if (src.startsWith('data:application/pdf')) return src;
  const im = await loadImg(src);
  const rad = ((degrees % 360) * Math.PI) / 180;
  const swap = Math.abs(degrees % 180) === 90;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? im.height : im.width;
  canvas.height = swap ? im.width : im.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(im, -im.width / 2, -im.height / 2);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export async function stitchPages(pages: string[], quality = 0.78): Promise<string> {
  const list = pages.slice(0, 20);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  const imgs = await Promise.all(list.map(loadImg));
  const width = Math.min(1500, Math.max(...imgs.map((i) => i.width)));
  const heights = imgs.map((i) => Math.round(i.height * (width / i.width)));
  const gap = 14;
  const total = Math.min(30000, heights.reduce((a, b) => a + b, 0) + gap * (imgs.length - 1));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = total;
  const ctx = canvas.getContext('2d');
  if (!ctx) return list[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, total);
  let y = 0;
  imgs.forEach((im, i) => {
    ctx.drawImage(im, 0, y, width, heights[i]);
    y += heights[i] + gap;
  });
  return canvas.toDataURL('image/jpeg', quality);
}

export async function pagesToPdf(pages: string[]): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const imgs = await Promise.all(pages.map(loadImg));
  imgs.forEach((im, i) => {
    // ضغط ذكي لكل صفحة بدقة A4 عالية الوضوح للنص العربي قبل دمجها في ملف PDF واحد
    const maxDim = 1350;
    const scale = Math.min(1, maxDim / Math.max(im.width || 1, im.height || 1));
    const cw = Math.max(1, Math.round(im.width * scale));
    const ch = Math.max(1, Math.round(im.height * scale));
    let compressedSrc = pages[i];
    try {
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(im, 0, 0, cw, ch);
        compressedSrc = canvas.toDataURL('image/jpeg', 0.68);
      }
    } catch { /* fallback to original page */ }

    if (i > 0) pdf.addPage('a4', cw > ch ? 'landscape' : 'portrait');
    else if (cw > ch) {
      pdf.deletePage(1);
      pdf.addPage('a4', 'landscape');
    }
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const r = Math.min(pw / cw, ph / ch);
    const w = cw * r;
    const h = ch * r;
    pdf.addImage(compressedSrc, 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h, undefined, 'FAST');
  });
  const rawPdfUri = pdf.output('datauristring');
  // إزالة ;filename=generated.pdf من ترويسة jsPDF حتى تتوافق تماماً مع OCR وخادم الرفع
  return rawPdfUri.replace(/^data:application\/pdf;[^,]*base64,/i, 'data:application/pdf;base64,');
}

/* ───────────── المسح الضوئي المباشر عبر OPDC Scan Agent ───────────── */

export async function directScanFromService(
  opts: ScanOptions = {},
  onPage?: (pageDataUrl: string, pageNumber: number, deviceName: string) => void
): Promise<ScanOutput> {
  const saved = readScanPrefs();
  const color: ScanColor = opts.color || saved.color || 'color';
  const dpi = opts.dpi || saved.dpi || 200;
  const source: ScanSource =
    opts.source || (opts.duplex ? 'duplex' : opts.feeder ? 'feeder' : saved.source || 'feeder');

  const discovery = await listConnectedScanners();
  if (!discovery.ok || !discovery.serviceUrl || !discovery.bridgeKind) {
    return { success: false, code: 'NOT_INSTALLED', error: SCAN_ERRORS.NOT_INSTALLED };
  }
  if (discovery.devices.length === 0) {
    return { success: false, code: 'NO_SCANNER', error: SCAN_ERRORS.NO_SCANNER };
  }

  const preferredName = opts.deviceName || saved.deviceName;
  const preferredId = opts.deviceId || saved.deviceId;
  const target =
    discovery.devices.find((d) => preferredId && d.id === preferredId) ||
    discovery.devices.find((d) => preferredName && d.productName === preferredName) ||
    discovery.devices[0];

  try {
    const payload = {
      deviceId: target.id,
      deviceName: target.productName,
      driver: opts.driver || target.driver,
      dpi,
      color,
      source,
      duplex: source === 'duplex',
      includePdf: opts.includePdf !== false,
    };
    const res = await fetchJsonWithTimeout<{
      success?: boolean;
      deviceName?: string;
      driver?: string;
      count?: number;
      pages?: string[];
      pdf?: string;
      code?: string;
      error?: string;
    }>(
      `${discovery.serviceUrl}/scan`,
      {
        method: 'POST',
        headers: agentHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
      180000
    );

    if (!res.success || !res.pages?.length) {
      return {
        success: false,
        code: res.code || 'SCAN_FAILED',
        error: scannerErrorMessage(res.code || 'SCAN_FAILED', res.error),
      };
    }

    res.pages.forEach((p, idx) => onPage?.(p, idx + 1, res.deviceName || target.productName));
    const image = await stitchPages(res.pages);
    let pdf = res.pdf || '';
    if (!pdf) {
      try { pdf = await pagesToPdf(res.pages); } catch { /* ignore */ }
    }
    return {
      success: true,
      image,
      pages: res.pages,
      pdf,
      count: res.pages.length,
      deviceName: res.deviceName || target.productName,
      driver: res.driver || target.driver,
      method: 'opdc_scan_agent',
    };
  } catch (e: unknown) {
    const err = e as Error & { code?: string };
    return {
      success: false,
      code: err?.code || 'SCAN_FAILED',
      error: scannerErrorMessage(err?.code || 'SCAN_FAILED', err?.message),
    };
  }
}

/* ───────────── نافذة الإعداد والمعاينة الموحدة ───────────── */

type Pending = { resolve: (o: ScanOutput) => void; opts: ScanOptions };
let pending: Pending | null = null;

export function requestScan(opts: ScanOptions = {}): Promise<ScanOutput> {
  if (pending) pending.resolve({ success: false, code: 'CANCELLED', error: SCAN_ERRORS.CANCELLED });
  return new Promise<ScanOutput>((resolve) => {
    pending = { resolve, opts };
    try {
      window.dispatchEvent(new CustomEvent(SCANNER_SESSION_EVENT, { detail: opts }));
    } catch {
      resolve({ success: false, code: 'ERROR', error: SCAN_ERRORS.ERROR });
    }
  });
}

export function finishScan(out: ScanOutput) {
  const p = pending;
  pending = null;
  p?.resolve(out);
}

export function openScannerSetup(): void {
  try {
    window.dispatchEvent(new CustomEvent(SCANNER_SETUP_EVENT));
  } catch { /* ignore */ }
}

/**
 * الدالة الموحّدة لكل أزرار «سحب من السكنر» في النظام:
 * - في الوضع التفاعلي الافتراضي أو عند عدم تثبيت الأداة، تفتح نافذة المسح والمعاينة (للمعاينة، الترتيب، التدوير، الإضافة، أو تنزيل الأداة).
 * - في الوضع المباشر (mode: 'direct')، تسحب فوراً بنقرة واحدة إذا كانت الأداة تعمل.
 */
export async function scannerFetchScan(opts: ScanOptions = {}): Promise<Response> {
  if (opts.mode === 'direct') {
    const out = await directScanFromService(opts);
    if (out.success) {
      return new Response(JSON.stringify(out), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (out.code === 'NOT_INSTALLED') {
      const dialogOut = await requestScan(opts);
      return new Response(JSON.stringify(dialogOut), {
        status: dialogOut.success ? 200 : 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(out), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // فتح نافذة السكنر التفاعلية (معاينة + إضافة صفحات + تدوير + حذف + إعادة ترتيب + حفظ PDF)
  const out = await requestScan(opts);
  return new Response(JSON.stringify(out), {
    status: out.success ? 200 : 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function scanToDataUrl(opts: ScanOptions = {}): Promise<string> {
  const res = await scannerFetchScan(opts);
  const out: ScanOutput = await res.json().catch(() => ({ success: false, code: 'ERROR' }));
  if (!out.success || !out.image) {
    throw new Error(out.error || scannerErrorMessage(String(out.code || 'ERROR')));
  }
  return String(out.image);
}
