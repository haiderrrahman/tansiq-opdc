/**
 * جسر السكنر المباشر الموحّد لكافة الأنظمة والمتصفحات (ويندوز، ماك، تابلت، وهواتف):
 *
 *  1) على ويندوز: يتصل تلقائياً ببرنامج السكنر المعتمد (scanner_service.exe — VintaSoft Web TWAIN Service 12.2)
 *     عبر https://localhost:25329/api/VintasoftTwainApi أو http://localhost:25319/api/VintasoftTwainApi.
 *  2) على أجهزة الماك (macOS): يتصل تلقائياً ببرنامج ربط سكنر الماك (OPDC-Mac-Scanner — ImageCaptureCore)
 *     عبر http://127.0.0.1:25318 (USB + Wi-Fi AirScan).
 *  3) على التابلت والهواتف (أو أي جهاز بالشبكة): يدعم الاتصال بجسر سكنر الشبكة المحلية (إن حُدّد عنوان IP الحاسوب)
 *     أو فتح نافذة السكنر وتنزيل البرامج المرفقة والمسح الفوري للمستند.
 *
 *  بمجرد الضغط على «سحب من السكنر»: يفحص النظام الجسر النشط تلقائياً، فإذا وجده يسحب من السكنر العامل فوراً
 *  ويضغط المستند ويرفقه بنقرة واحدة! وإذا لم يكن البرنامج مثبّتاً بعد يفتح نافذة التحميل المرفق فوراً.
 */

export const SCANNER_SETUP_EVENT = 'opdc:scanner-setup';
export const SCANNER_SESSION_EVENT = 'opdc:scanner-session';
export const SCANNER_SERVICE_EXE_URL = '/scanner/scanner_service.exe';
export const SCANNER_MAC_ZIP_URL = '/scanner/OPDC-Mac-Scanner.zip';
export const SCANNER_TOOL_URL = SCANNER_SERVICE_EXE_URL;

export const VINTASOFT_ENDPOINTS = [
  'https://localhost:25329/api/VintasoftTwainApi',
  'https://127.0.0.1:25329/api/VintasoftTwainApi',
  'http://localhost:25319/api/VintasoftTwainApi',
  'http://127.0.0.1:25319/api/VintasoftTwainApi',
] as const;

export const MAC_BRIDGE_ENDPOINTS = [
  'http://127.0.0.1:25318',
  'http://localhost:25318',
] as const;

export const SCAN_PREFS_KEY = 'opdc_scan_prefs_v2';
export const PREFERRED_SCANNER_KEY = 'opdc_preferred_scanner_v1';
export const NETWORK_BRIDGE_HOST_KEY = 'opdc_scanner_lan_host_v1';

export type ScanColor = 'gray' | 'color' | 'bw';
export type BridgeKind = 'vintasoft' | 'mac_bridge';

export type ScanOptions = {
  dpi?: number;
  color?: ScanColor;
  feeder?: boolean;
  showUI?: boolean;
  deviceName?: string;
  mode?: 'direct' | 'dialog';
};

export type ScanOutput = {
  success: boolean;
  image?: string;
  pages?: string[];
  pdf?: string;
  count?: number;
  deviceName?: string;
  method?: string;
  code?: string;
  error?: string;
};

export type ScannerDeviceInfo = {
  productName: string;
  productFamily?: string;
  manufacturer?: string;
  isDefault?: boolean;
  isTwain2?: boolean;
  bridgeKind?: BridgeKind;
};

export type DetectedOS = 'windows' | 'mac' | 'mobile' | 'other';

export function detectClientOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent || '';
  const maxTouch = (navigator as any).maxTouchPoints || 0;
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
  NOT_INSTALLED: 'برنامج ربط السكنر غير مشغّل أو غير مثبّت بعد على هذا الجهاز. نزّله وثبّته من النافذة أدناه مرة واحدة فقط.',
  NO_SCANNER: 'برنامج السكنر يعمل بنجاح، لكن لا يوجد جهاز سكنر موصّل أو مشغّل حالياً. شغّل السكنر وتأكد من توصيله ثم أعد المحاولة.',
  PAPER_EMPTY: 'لا توجد ورقة في السكنر (أو الملقّم فارغ). ضع المستند ثم أعد المحاولة.',
  PAPER_JAM: 'الورقة عالقة داخل السكنر. أخرج الورقة ثم أعد المحاولة.',
  BUSY: 'السكنر مشغول حالياً بعملية أخرى. انتظر لحظات ثم أعد المحاولة.',
  OFFLINE: 'السكنر مطفأ أو غير متصل بالحاسوب. شغّله ثم أعد المحاولة.',
  CANCELLED: 'تم إلغاء عملية السحب.',
  SCAN_FAILED: 'تعذّر السحب من السكنر. تأكد من تشغيل السكنر ووضع الورقة بشكل صحيح.',
  NO_IMAGE: 'لم يتم استلام أي صورة ممسوحة من السكنر.',
  ERROR: 'حدث خطأ أثناء الاتصال بالسكنر.',
};

export function scannerErrorMessage(code: string, rawMsg?: string): string {
  if (rawMsg && /[\u0600-\u06FF]/.test(rawMsg)) return rawMsg;
  if (SCAN_ERRORS[code]) return SCAN_ERRORS[code];
  const m = String(rawMsg || '').toLowerCase();
  if (m.includes('paper') && (m.includes('empty') || m.includes('out') || m.includes('feeder'))) return SCAN_ERRORS.PAPER_EMPTY;
  if (m.includes('jam')) return SCAN_ERRORS.PAPER_JAM;
  if (m.includes('offline') || m.includes('not ready') || m.includes('power')) return SCAN_ERRORS.OFFLINE;
  if (m.includes('busy') || m.includes('in use') || m.includes('opened already')) return SCAN_ERRORS.BUSY;
  if (m.includes('cancel')) return SCAN_ERRORS.CANCELLED;
  return rawMsg ? `${SCAN_ERRORS.SCAN_FAILED} (${rawMsg})` : SCAN_ERRORS.ERROR;
}

export function readScanPrefs(): {
  color: ScanColor;
  dpi: number;
  feeder: boolean;
  showUI: boolean;
  deviceName: string;
  lanHost: string;
} {
  const defaults = { color: 'color' as ScanColor, dpi: 200, feeder: false, showUI: false, deviceName: '', lanHost: '' };
  if (typeof window === 'undefined') return defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(SCAN_PREFS_KEY) || '{}');
    const savedDev = localStorage.getItem(PREFERRED_SCANNER_KEY) || '';
    const lanHost = localStorage.getItem(NETWORK_BRIDGE_HOST_KEY) || '';
    return {
      color: saved.color === 'gray' || saved.color === 'bw' || saved.color === 'color' ? saved.color : 'color',
      dpi: [150, 200, 300].includes(Number(saved.dpi)) ? Number(saved.dpi) : 200,
      feeder: Boolean(saved.feeder),
      showUI: Boolean(saved.showUI),
      deviceName: String(saved.deviceName || savedDev || ''),
      lanHost: String(saved.lanHost || lanHost || '').trim(),
    };
  } catch {
    return defaults;
  }
}

export function saveScanPrefs(patch: Partial<{
  color: ScanColor;
  dpi: number;
  feeder: boolean;
  showUI: boolean;
  deviceName: string;
  lanHost: string;
}>) {
  if (typeof window === 'undefined') return;
  try {
    const cur = readScanPrefs();
    const next = { ...cur, ...patch };
    localStorage.setItem(SCAN_PREFS_KEY, JSON.stringify(next));
    if (patch.deviceName !== undefined) {
      localStorage.setItem(PREFERRED_SCANNER_KEY, String(patch.deviceName || ''));
    }
    if (patch.lanHost !== undefined) {
      localStorage.setItem(NETWORK_BRIDGE_HOST_KEY, String(patch.lanHost || '').trim());
    }
  } catch { /* */ }
}

/* ───────────── اتصال بجسور السكنر (ويندوز VintaSoft + ماك/شبكة OPDC) ───────────── */
let cachedBridge: { kind: BridgeKind; url: string } | null = null;

async function postTwainApi<T = any>(serviceUrl: string, action: string, payload: Record<string, any>, timeoutMs = 120000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${serviceUrl}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : {}; } catch { json = { errorMessage: text || `HTTP ${res.status}` }; }
    if (!res.ok || (json && json.errorMessage)) {
      const msg = [json?.errorMessage, json?.Message, json?.MessageDetail].filter(Boolean).join(' ') || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMacBridge<T = any>(baseUrl: string, path: string, method: 'GET' | 'POST' = 'GET', body?: any, timeoutMs = 120000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const json = await res.json();
    if (!res.ok || json?.ok === false) {
      throw new Error(json?.error || `HTTP ${res.status}`);
    }
    return json as T;
  } finally {
    clearTimeout(timer);
  }
}

async function tryCreateSessionOnEndpoint(endpoint: string, isTwain2Compatible = true, timeoutMs = 2000): Promise<{ serviceUrl: string; sessionId: string; serviceVersion: string }> {
  const data = await postTwainApi<{ sessionId: string; serviceVersion: string }>(
    endpoint,
    'CreateTwainSession',
    {
      isTwain2Compatible,
      regUser: null,
      regUrl: null,
      regCode: null,
      expirationDate: null,
      is32BitDevicesSupported: true,
      is64BitDevicesSupported: true,
      applicationUrl: typeof window !== 'undefined' ? window.location.href : 'https://tansiq.online',
      countryCode: 1,
      languageType: 2,
    },
    timeoutMs
  );
  if (!data?.sessionId) throw new Error('No sessionId');
  return { serviceUrl: endpoint, sessionId: data.sessionId, serviceVersion: data.serviceVersion || '' };
}

function buildLanEndpoints(lanHost: string): Array<{ kind: BridgeKind; url: string }> {
  const raw = String(lanHost || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!raw) return [];
  const hostOnly = raw.split(':')[0];
  return [
    { kind: 'mac_bridge', url: `http://${hostOnly}:25318` },
    { kind: 'vintasoft', url: `https://${hostOnly}:25329/api/VintasoftTwainApi` },
    { kind: 'vintasoft', url: `http://${hostOnly}:25319/api/VintasoftTwainApi` },
  ];
}

/** فحص شامل وسريع لأي برنامج سكنر نشط (ويندوز scanner_service.exe أو ماك OPDC-Mac-Scanner أو جسر الشبكة) */
export async function probeScannerService(timeoutMs = 1800): Promise<{
  ok: boolean;
  bridgeKind?: BridgeKind;
  serviceUrl?: string;
  serviceVersion?: string;
}> {
  const os = detectClientOS();
  const { lanHost } = readScanPrefs();

  const ordered: Array<{ kind: BridgeKind; url: string }> = [];
  if (cachedBridge) ordered.push(cachedBridge);

  if (lanHost) {
    ordered.push(...buildLanEndpoints(lanHost));
  }

  if (os === 'mac') {
    MAC_BRIDGE_ENDPOINTS.forEach((url) => ordered.push({ kind: 'mac_bridge', url }));
    VINTASOFT_ENDPOINTS.forEach((url) => ordered.push({ kind: 'vintasoft', url }));
  } else if (os === 'windows') {
    VINTASOFT_ENDPOINTS.forEach((url) => ordered.push({ kind: 'vintasoft', url }));
    MAC_BRIDGE_ENDPOINTS.forEach((url) => ordered.push({ kind: 'mac_bridge', url }));
  } else {
    // تابلت أو هاتف أو لينكس: نفحص الجسر المحلي وجسر الشبكة بسرعة
    if (!lanHost) {
      // بدون عنوان شبكة على الهاتف لا نطيل الانتظار (فحص خاطف 700ms فقط)
      timeoutMs = Math.min(timeoutMs, 750);
    }
    MAC_BRIDGE_ENDPOINTS.forEach((url) => ordered.push({ kind: 'mac_bridge', url }));
    VINTASOFT_ENDPOINTS.slice(0, 2).forEach((url) => ordered.push({ kind: 'vintasoft', url }));
  }

  const seen = new Set<string>();
  for (const cand of ordered) {
    const key = `${cand.kind}:${cand.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      if (cand.kind === 'mac_bridge') {
        const pong = await fetchMacBridge<{ ok: boolean; serviceVersion?: string }>(cand.url, '/ping', 'GET', undefined, timeoutMs);
        if (pong?.ok) {
          cachedBridge = cand;
          return { ok: true, bridgeKind: 'mac_bridge', serviceUrl: cand.url, serviceVersion: pong.serviceVersion || '1.0' };
        }
      } else {
        const sess = await tryCreateSessionOnEndpoint(cand.url, true, timeoutMs);
        cachedBridge = cand;
        void postTwainApi(cand.url, 'CloseTwainSession', { twainSessionId: sess.sessionId }, 1800).catch(() => {});
        return { ok: true, bridgeKind: 'vintasoft', serviceUrl: cand.url, serviceVersion: sess.serviceVersion };
      }
    } catch {
      // نجرب العنوان التالي
    }
  }

  cachedBridge = null;
  return { ok: false };
}

/**
 * للتوافق مع كافة شاشات البريد واللجان والملاك:
 * نسمح دائماً بالانتقال إلى scannerFetchScan التي تفحص برنامج السكنر النشط وتسحب فوراً بنقرة واحدة،
 * وإذا لم يكن البرنامج مثبّتاً بعد تفتح نافذة السكنر وبرامج التنصيب المرفقة مع حفظ المرفق مباشرةً في المعاملة المفتوحة!
 */
export async function scannerPing(): Promise<{ ok: boolean; bridgeKind?: BridgeKind; serviceUrl?: string; serviceVersion?: string }> {
  const res = await probeScannerService(1500);
  if (res.ok) return res;
  return { ok: true };
}

function isVirtualScannerName(name: string): boolean {
  return /freeimage|virtual|simulator|sample|twacker|software scanner/i.test(name);
}

function chooseBestDevice(devices: ScannerDeviceInfo[], preferredName?: string): ScannerDeviceInfo | null {
  if (!devices.length) return null;
  if (preferredName) {
    const exact = devices.find((d) => d.productName === preferredName);
    if (exact) return exact;
  }
  const realDevices = devices.filter((d) => !isVirtualScannerName(d.productName));
  const pool = realDevices.length > 0 ? realDevices : devices;
  return pool.find((d) => d.isDefault) || pool[0];
}

/** جلب قائمة أجهزة السكنر المتصلة فعلياً (سواء عبر scanner_service.exe على ويندوز أو OPDC-Mac-Scanner على الماك) */
export async function listConnectedScanners(): Promise<{
  ok: boolean;
  bridgeKind?: BridgeKind;
  serviceUrl?: string;
  serviceVersion?: string;
  devices: ScannerDeviceInfo[];
  selectedDevice?: string;
  error?: string;
}> {
  const probe = await probeScannerService(2200);
  if (!probe.ok || !probe.serviceUrl || !probe.bridgeKind) {
    return { ok: false, devices: [], error: SCAN_ERRORS.NOT_INSTALLED };
  }

  const { serviceUrl, bridgeKind } = probe;

  if (bridgeKind === 'mac_bridge') {
    try {
      const info = await fetchMacBridge<{ devices?: Array<{ productName: string; isDefault?: boolean }>; serviceVersion?: string }>(
        serviceUrl,
        '/devices',
        'GET',
        undefined,
        5000
      );
      const list: ScannerDeviceInfo[] = (info?.devices || [])
        .filter((d) => d?.productName)
        .map((d, idx) => ({
          productName: String(d.productName),
          isDefault: Boolean(d.isDefault ?? idx === 0),
          bridgeKind: 'mac_bridge',
        }));
      const chosen = chooseBestDevice(list, readScanPrefs().deviceName);
      return {
        ok: true,
        bridgeKind: 'mac_bridge',
        serviceUrl,
        serviceVersion: info?.serviceVersion || probe.serviceVersion,
        devices: list,
        selectedDevice: chosen?.productName || '',
      };
    } catch (e: any) {
      return { ok: false, devices: [], error: e?.message || SCAN_ERRORS.NOT_INSTALLED };
    }
  }

  // VintaSoft Web TWAIN Service (Windows)
  const allDevices: ScannerDeviceInfo[] = [];
  const seenNames = new Set<string>();

  for (const twain2 of [true, false]) {
    let sessionId = '';
    try {
      const sess = await tryCreateSessionOnEndpoint(serviceUrl, twain2, 3500);
      sessionId = sess.sessionId;
      await postTwainApi(serviceUrl, 'OpenDeviceManager', {
        twainSessionId: sessionId,
        applicationProductName: 'OPDC Coordination Scanner',
        topMostUiWindow: true,
      }, 6000);
      const info = await postTwainApi<{ devices?: any[]; defaultDeviceIndex?: number }>(
        serviceUrl,
        'GetDeviceInfos',
        { twainSessionId: sessionId },
        6000
      );
      const rawList = Array.isArray(info?.devices) ? info.devices : [];
      const defIdx = typeof info?.defaultDeviceIndex === 'number' ? info.defaultDeviceIndex : 0;
      rawList.forEach((d, idx) => {
        const pName = String(d?.productName || '').trim();
        if (!pName || seenNames.has(pName)) return;
        seenNames.add(pName);
        allDevices.push({
          productName: pName,
          productFamily: d?.productFamily,
          manufacturer: d?.manufacturer,
          isDefault: idx === defIdx,
          isTwain2: twain2,
          bridgeKind: 'vintasoft',
        });
      });
      if (allDevices.some((d) => !isVirtualScannerName(d.productName))) break;
    } catch {
      // نجرب وضع التوافق الآخر
    } finally {
      if (sessionId) {
        await postTwainApi(serviceUrl, 'CloseTwainSession', { twainSessionId: sessionId }, 2000).catch(() => {});
      }
    }
  }

  const chosen = chooseBestDevice(allDevices, readScanPrefs().deviceName);
  return {
    ok: true,
    bridgeKind: 'vintasoft',
    serviceUrl,
    serviceVersion: probe.serviceVersion,
    devices: allDevices,
    selectedDevice: chosen?.productName || '',
  };
}

/* ───────────── معالجة وضغط الصفحات الممسوحة ودمجها ───────────── */
const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });

async function optimizeScannedPage(rawDataUrl: string, colorMode: ScanColor): Promise<string> {
  const im = await loadImg(rawDataUrl);
  const maxDim = 1750;
  const scale = Math.min(1, maxDim / Math.max(im.width, im.height));
  const w = Math.max(1, Math.round(im.width * scale));
  const h = Math.max(1, Math.round(im.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  if (colorMode === 'gray') ctx.filter = 'grayscale(1) contrast(1.12)';
  else if (colorMode === 'bw') ctx.filter = 'grayscale(1) contrast(1.45)';
  ctx.drawImage(im, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export async function stitchPages(pages: string[], quality = 0.76): Promise<string> {
  const list = pages.slice(0, 15);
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
    if (i > 0) pdf.addPage('a4', im.width > im.height ? 'landscape' : 'portrait');
    else if (im.width > im.height) {
      pdf.deletePage(1);
      pdf.addPage('a4', 'landscape');
    }
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const r = Math.min(pw / im.width, ph / im.height);
    const w = im.width * r;
    const h = im.height * r;
    pdf.addImage(pages[i], 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h, undefined, 'FAST');
  });
  return pdf.output('datauristring');
}

/** السحب المباشر الفوري من السكنر العامل (ويندوز أو ماك أو جسر الشبكة) */
export async function directScanFromService(
  opts: ScanOptions = {},
  onPage?: (pageDataUrl: string, pageNumber: number, deviceName: string) => void
): Promise<ScanOutput> {
  const savedPrefs = readScanPrefs();
  const color: ScanColor = opts.color || savedPrefs.color || 'color';
  const dpi = opts.dpi || savedPrefs.dpi || 200;
  const feeder = typeof opts.feeder === 'boolean' ? opts.feeder : savedPrefs.feeder;
  const preferShowUI = typeof opts.showUI === 'boolean' ? opts.showUI : savedPrefs.showUI;
  const preferredDevice = opts.deviceName || savedPrefs.deviceName;

  const discovery = await listConnectedScanners();
  if (!discovery.ok || !discovery.serviceUrl || !discovery.bridgeKind) {
    return { success: false, code: 'NOT_INSTALLED', error: SCAN_ERRORS.NOT_INSTALLED };
  }
  if (discovery.devices.length === 0) {
    return { success: false, code: 'NO_SCANNER', error: SCAN_ERRORS.NO_SCANNER };
  }

  const targetDevice = chooseBestDevice(discovery.devices, preferredDevice);
  if (!targetDevice) {
    return { success: false, code: 'NO_SCANNER', error: SCAN_ERRORS.NO_SCANNER };
  }

  const serviceUrl = discovery.serviceUrl;
  const deviceName = targetDevice.productName;

  // 1. السحب عبر برنامج سكنر الماك (ImageCaptureCore)
  if (discovery.bridgeKind === 'mac_bridge') {
    try {
      const res = await fetchMacBridge<{ ok: boolean; pages?: string[]; deviceName?: string; error?: string }>(
        serviceUrl,
        '/scan',
        'POST',
        { deviceName, dpi, color, feeder },
        150000
      );
      const rawPages = Array.isArray(res?.pages) ? res.pages : [];
      if (!rawPages.length) {
        return { success: false, code: 'NO_IMAGE', error: res?.error || SCAN_ERRORS.NO_IMAGE };
      }
      const optimizedPages: string[] = [];
      for (let i = 0; i < rawPages.length; i++) {
        const opt = await optimizeScannedPage(rawPages[i], color);
        optimizedPages.push(opt);
        onPage?.(opt, optimizedPages.length, res.deviceName || deviceName);
      }
      const image = await stitchPages(optimizedPages);
      let pdf = '';
      try { pdf = await pagesToPdf(optimizedPages); } catch { /* */ }
      return {
        success: true,
        image,
        pages: optimizedPages,
        pdf,
        count: optimizedPages.length,
        deviceName: res.deviceName || deviceName,
        method: 'mac_scanner_service',
      };
    } catch (e: any) {
      return { success: false, code: 'SCAN_FAILED', error: scannerErrorMessage('SCAN_FAILED', e?.message) };
    }
  }

  // 2. السحب عبر برنامج سكنر الويندوز (scanner_service.exe — VintaSoft Web TWAIN Service)
  const isTwain2 = targetDevice.isTwain2 !== false;

  const runAttempt = async (showUI: boolean): Promise<ScanOutput> => {
    let sessionId = '';
    let deviceOpened = false;
    let keepAliveTimer: any = null;
    const pages: string[] = [];

    try {
      const sess = await tryCreateSessionOnEndpoint(serviceUrl, isTwain2, 6000);
      sessionId = sess.sessionId;

      keepAliveTimer = setInterval(() => {
        postTwainApi(serviceUrl, 'RefreshTwainSession', { twainSessionId: sessionId }, 4000).catch(() => {});
      }, 25000);

      await postTwainApi(serviceUrl, 'OpenDeviceManager', {
        twainSessionId: sessionId,
        applicationProductName: 'OPDC Coordination Scanner',
        topMostUiWindow: true,
      }, 8000);

      await postTwainApi(serviceUrl, 'OpenDevice', {
        deviceName,
        twainSessionId: sessionId,
        showUI,
        showIndicators: true,
      }, 20000);
      deviceOpened = true;

      const setCapSafe = async (capabilityId: number, capabilityValue: string | number) => {
        try {
          await postTwainApi(serviceUrl, 'SetDeviceCapability', {
            twainSessionId: sessionId,
            deviceName,
            capabilityId,
            capabilityValue: String(capabilityValue),
          }, 4000);
        } catch { /* */ }
      };

      await setCapSafe(1, -1);
      await setCapSafe(257, color === 'bw' ? 0 : color === 'gray' ? 1 : 2);
      await setCapSafe(4376, dpi);
      await setCapSafe(4377, dpi);
      if (feeder) await setCapSafe(4098, 'true');

      let guard = 0;
      let lastError = '';
      while (guard < 80) {
        guard += 1;
        const step = await postTwainApi<{
          acquireModalState: number;
          imageId?: string;
          errorMessage?: string;
        }>(
          serviceUrl,
          'AcquireModal',
          {
            twainSessionId: sessionId,
            deviceName,
            isProgressResponseEnabled: false,
          },
          180000
        );

        const state = Number(step?.acquireModalState ?? 0);
        if (state === 2 && step.imageId) {
          const imgRes = await postTwainApi<{ imageAsBase64String?: string }>(
            serviceUrl,
            'GetImage',
            {
              twainSessionId: sessionId,
              imageId: step.imageId,
              imageEncoderName: 'PNG',
            },
            45000
          );
          if (imgRes?.imageAsBase64String) {
            const rawSrc = `data:image/png;base64,${imgRes.imageAsBase64String}`;
            const optimized = await optimizeScannedPage(rawSrc, color);
            pages.push(optimized);
            onPage?.(optimized, pages.length, deviceName);
          }
          await postTwainApi(serviceUrl, 'DeleteImage', {
            twainSessionId: sessionId,
            imageId: step.imageId,
          }, 4000).catch(() => {});
        } else if (state === 4) {
          lastError = step?.errorMessage || '';
          if (pages.length > 0) break;
        } else if (state === 5 || state === 6) {
          if (pages.length === 0) {
            return { success: false, code: 'CANCELLED', error: SCAN_ERRORS.CANCELLED };
          }
          break;
        } else if (state === 0 || state === 9) {
          break;
        }
      }

      if (pages.length === 0) {
        return {
          success: false,
          code: lastError ? 'SCAN_FAILED' : 'NO_IMAGE',
          error: scannerErrorMessage(lastError ? 'SCAN_FAILED' : 'NO_IMAGE', lastError),
        };
      }

      const image = await stitchPages(pages);
      let pdf = '';
      try { pdf = await pagesToPdf(pages); } catch { /* */ }

      return {
        success: true,
        image,
        pages,
        pdf,
        count: pages.length,
        deviceName,
        method: 'scanner_service',
      };
    } catch (err: any) {
      const msg = String(err?.message || '');
      return {
        success: false,
        code: 'SCAN_FAILED',
        error: scannerErrorMessage('SCAN_FAILED', msg),
      };
    } finally {
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      if (sessionId) {
        await postTwainApi(serviceUrl, 'DeleteAllImages', { twainSessionId: sessionId }, 3000).catch(() => {});
        if (deviceOpened) {
          await postTwainApi(serviceUrl, 'CloseDevice', { twainSessionId: sessionId }, 4000).catch(() => {});
        }
        await postTwainApi(serviceUrl, 'CloseTwainSession', { twainSessionId: sessionId }, 3000).catch(() => {});
      }
    }
  };

  const first = await runAttempt(preferShowUI);
  if (!first.success && !preferShowUI && first.code !== 'CANCELLED') {
    const retryWithUi = await runAttempt(true);
    if (retryWithUi.success || retryWithUi.code === 'CANCELLED') return retryWithUi;
  }
  return first;
}

/* ───────────── نافذة الإعداد والتنزيل الموحدة ───────────── */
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
  } catch { /* */ }
}

/**
 * الدالة الموحّدة لكل أزرار «سحب من السكنر» في النظام (على كافة المتصفحات: ويندوز، ماك، تابلت، هاتف):
 *  1) تفحص تلقائياً اتصال برنامج السكنر النشط وتسحب منه فوراً وترفق الملف بنقرة واحدة!
 *  2) إذا لم يكن برنامج السكنر مثبّتاً/مشغّلاً بعد على الجهاز، تفتح نافذة السكنر وبرامج التثبيت المرفقة وتنتظر إتمام السحب أو الإرفاق!
 */
export async function scannerFetchScan(opts: ScanOptions = {}): Promise<Response> {
  if (opts.mode !== 'dialog') {
    const out = await directScanFromService(opts);
    if (out.success) {
      return new Response(JSON.stringify(out), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (out.code === 'NOT_INSTALLED') {
      // لم يُثبَّت البرنامج بعد على هذا الجهاز: نفتح النافذة التي تعرض برنامج التنصيب المرفق وتتيح الإرفاق مباشرة دون فشل المعاملة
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
