/**
 * جسر السكنر المباشر الموحّد للنظام (البريد الوارد والصادر، البريد المحال، اللجان، جدول الملاك، الاستمارات...)
 *
 * يرتبط مباشرةً ببرنامج السكنر المحلي المعتمد (scanner_service.exe — VintaSoft Web TWAIN Service 12.2):
 *  - يتصل محلياً عبر https://localhost:25329/api/VintasoftTwainApi (أو http://localhost:25319/api/VintasoftTwainApi)
 *    بدون أي جلسات وسيطة في قاعدة البيانات وبدون تأخير.
 *  - عند الضغط على «سحب من السكنر» يتصل مباشرةً بالسكنر العامل المعرّف على ويندوز (TWAIN 2.x / TWAIN 1.x / WIA)،
 *    ويسحب الورقة (أو كافة الأوراق من الملقّم ADF)، ويضغطها بوضوح عالٍ للأختام والتواقيع ويرفقها تلقائياً بالمعاملة.
 */

export const SCANNER_SETUP_EVENT = 'opdc:scanner-setup';
export const SCANNER_SESSION_EVENT = 'opdc:scanner-session';
export const SCANNER_SERVICE_EXE_URL = '/scanner/scanner_service.exe';
export const SCANNER_TOOL_URL = SCANNER_SERVICE_EXE_URL;

export const VINTASOFT_ENDPOINTS = [
  'https://localhost:25329/api/VintasoftTwainApi',
  'https://127.0.0.1:25329/api/VintasoftTwainApi',
  'http://localhost:25319/api/VintasoftTwainApi',
  'http://127.0.0.1:25319/api/VintasoftTwainApi',
] as const;

export const SCAN_PREFS_KEY = 'opdc_scan_prefs_v2';
export const PREFERRED_SCANNER_KEY = 'opdc_preferred_scanner_v1';

export type ScanColor = 'gray' | 'color' | 'bw';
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
};

const SCAN_ERRORS: Record<string, string> = {
  NOT_INSTALLED: 'برنامج ربط السكنر (scanner_service.exe) غير مشغّل أو غير مثبّت على هذا الحاسوب.',
  NO_SCANNER: 'لا يوجد سكنر موصّل أو معرّف حالياً على هذا الحاسوب. تأكد من تشغيل السكنر وتوصيل كابل USB أو الشبكة.',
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
  if (SCAN_ERRORS[code]) return SCAN_ERRORS[code];
  const m = String(rawMsg || '').toLowerCase();
  if (m.includes('paper') && (m.includes('empty') || m.includes('out') || m.includes('feeder'))) return SCAN_ERRORS.PAPER_EMPTY;
  if (m.includes('jam')) return SCAN_ERRORS.PAPER_JAM;
  if (m.includes('offline') || m.includes('not ready') || m.includes('power')) return SCAN_ERRORS.OFFLINE;
  if (m.includes('busy') || m.includes('in use') || m.includes('opened already')) return SCAN_ERRORS.BUSY;
  if (m.includes('cancel')) return SCAN_ERRORS.CANCELLED;
  if (rawMsg && /[\u0600-\u06FF]/.test(rawMsg)) return rawMsg;
  return rawMsg ? `${SCAN_ERRORS.SCAN_FAILED} (${rawMsg})` : SCAN_ERRORS.ERROR;
}

export const isWindowsDesktop = () =>
  typeof navigator !== 'undefined' &&
  /Windows NT/i.test(navigator.userAgent) &&
  !/Mobile|Android|iPhone|iPad/i.test(navigator.userAgent);

export function readScanPrefs(): { color: ScanColor; dpi: number; feeder: boolean; showUI: boolean; deviceName: string } {
  const defaults = { color: 'color' as ScanColor, dpi: 200, feeder: false, showUI: false, deviceName: '' };
  if (typeof window === 'undefined') return defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(SCAN_PREFS_KEY) || '{}');
    const savedDev = localStorage.getItem(PREFERRED_SCANNER_KEY) || '';
    return {
      color: saved.color === 'gray' || saved.color === 'bw' || saved.color === 'color' ? saved.color : 'color',
      dpi: [150, 200, 300].includes(Number(saved.dpi)) ? Number(saved.dpi) : 200,
      feeder: Boolean(saved.feeder),
      showUI: Boolean(saved.showUI),
      deviceName: String(saved.deviceName || savedDev || ''),
    };
  } catch {
    return defaults;
  }
}

export function saveScanPrefs(patch: Partial<{ color: ScanColor; dpi: number; feeder: boolean; showUI: boolean; deviceName: string }>) {
  if (typeof window === 'undefined') return;
  try {
    const cur = readScanPrefs();
    const next = { ...cur, ...patch };
    localStorage.setItem(SCAN_PREFS_KEY, JSON.stringify(next));
    if (patch.deviceName !== undefined) {
      localStorage.setItem(PREFERRED_SCANNER_KEY, String(patch.deviceName || ''));
    }
  } catch { /* */ }
}

/* ───────────── اتصال REST مباشر مع VintaSoft Web TWAIN Service ───────────── */
let cachedServiceUrl: string | null = null;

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

async function tryCreateSessionOnEndpoint(endpoint: string, isTwain2Compatible = true, timeoutMs = 2400): Promise<{ serviceUrl: string; sessionId: string; serviceVersion: string }> {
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

/** فحص سريع لاتصال المتصفح ببرنامج scanner_service.exe المحلي */
export async function probeScannerService(timeoutMs = 2400): Promise<{ ok: boolean; serviceUrl?: string; serviceVersion?: string }> {
  const candidates = cachedServiceUrl
    ? [cachedServiceUrl, ...VINTASOFT_ENDPOINTS.filter((u) => u !== cachedServiceUrl)]
    : [...VINTASOFT_ENDPOINTS];

  for (const endpoint of candidates) {
    try {
      const sess = await tryCreateSessionOnEndpoint(endpoint, true, timeoutMs);
      cachedServiceUrl = endpoint;
      // إغلاق جلسة الفحص فوراً
      void postTwainApi(endpoint, 'CloseTwainSession', { twainSessionId: sess.sessionId }, 2000).catch(() => {});
      return { ok: true, serviceUrl: endpoint, serviceVersion: sess.serviceVersion };
    } catch {
      // جرّب المنفذ التالي
    }
  }
  cachedServiceUrl = null;
  return { ok: false };
}

/** للتوافق مع كافة شاشات النظام: يفحص عمل scanner_service.exe على ويندوز، ويسمح بالكاميرا/الملفات على الموبايل والماك */
export async function scannerPing(): Promise<{ ok: boolean; serviceUrl?: string; serviceVersion?: string }> {
  if (!isWindowsDesktop()) return { ok: true };
  return probeScannerService(2500);
}

/** هل اسم الجهاز يبدو ماسحاً وهمياً/برمجياً وليس سكنر فعلي؟ */
function isVirtualScannerName(name: string): boolean {
  return /freeimage|virtual|simulator|sample|twacker|software scanner/i.test(name);
}

/** اختيار السكنر العامل الأفضل تلقائياً */
function chooseBestDevice(
  devices: ScannerDeviceInfo[],
  preferredName?: string
): ScannerDeviceInfo | null {
  if (!devices.length) return null;
  if (preferredName) {
    const exact = devices.find((d) => d.productName === preferredName);
    if (exact) return exact;
  }
  const realDevices = devices.filter((d) => !isVirtualScannerName(d.productName));
  const pool = realDevices.length > 0 ? realDevices : devices;
  return pool.find((d) => d.isDefault) || pool[0];
}

/** جلب قائمة أجهزة السكنر المتصلة فعلياً عبر TWAIN 2.x ثم TWAIN 1.x / WIA */
export async function listConnectedScanners(): Promise<{
  ok: boolean;
  serviceUrl?: string;
  serviceVersion?: string;
  devices: ScannerDeviceInfo[];
  selectedDevice?: string;
  error?: string;
}> {
  const probe = await probeScannerService(2800);
  if (!probe.ok || !probe.serviceUrl) {
    return { ok: false, devices: [], error: SCAN_ERRORS.NOT_INSTALLED };
  }
  const serviceUrl = probe.serviceUrl;
  const allDevices: ScannerDeviceInfo[] = [];
  const seenNames = new Set<string>();

  // نفحص TWAIN 2.x ثم TWAIN 1.x لضمان ظهور جميع تعريفات Canon / HP / Epson / Brother / Ricoh / WIA
  for (const twain2 of [true, false]) {
    let sessionId = '';
    try {
      const sess = await tryCreateSessionOnEndpoint(serviceUrl, twain2, 4000);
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
        });
      });
      // إذا وجدنا سكنر حقيقي في الوضع الأول نكتفي به لسرعة الاستجابة
      if (allDevices.some((d) => !isVirtualScannerName(d.productName))) break;
    } catch {
      // نكمل المحاولة بالوضع الآخر
    } finally {
      if (sessionId) {
        await postTwainApi(serviceUrl, 'CloseTwainSession', { twainSessionId: sessionId }, 2500).catch(() => {});
      }
    }
  }

  const prefs = readScanPrefs();
  const chosen = chooseBestDevice(allDevices, prefs.deviceName);
  return {
    ok: true,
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

/** ضغط الصفحة الممسوحة مع الحفاظ الكامل على حدة النصوص العربية والأختام والتواقيع */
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

/** دمج الصفحات في صورة واحدة طولية مضغوطة (متوافقة مع كافة حقول المرفقات وعارض المستندات) */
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

/** توليد ملف PDF مضغوط (صفحة A4 لكل ورقة ممسوحة) */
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

/**
 * السحب المباشر الفوري من السكنر العامل عبر scanner_service.exe:
 *  - يتصل بالخدمة، يختار السكنر المعرّف تلقائياً، يضبط الدقة واللون والملقّم، ويسحب الأوراق مباشرةً.
 *  - إذا رفض تعريف السكنر العمل بالوضع الصامت (بدون نافذة التعريف)، يعيد المحاولة تلقائياً مع إظهار نافذة التعريف الأصلية.
 */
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
  if (!discovery.ok || !discovery.serviceUrl) {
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
  const isTwain2 = targetDevice.isTwain2 !== false;

  const runAttempt = async (showUI: boolean): Promise<ScanOutput> => {
    let sessionId = '';
    let deviceOpened = false;
    let keepAliveTimer: any = null;
    const pages: string[] = [];

    try {
      const sess = await tryCreateSessionOnEndpoint(serviceUrl, isTwain2, 6000);
      sessionId = sess.sessionId;

      // إبقاء جلسة السكنر نشطة أثناء سحب المستندات متعددة الصفحات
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

      // ضبط إعدادات السكنر (أفضل محاولة — بعض التعريفات تتجاهل خاصية معينة فلا نوقف السحب بسببها)
      const setCapSafe = async (capabilityId: number, capabilityValue: string | number) => {
        try {
          await postTwainApi(serviceUrl, 'SetDeviceCapability', {
            twainSessionId: sessionId,
            deviceName,
            capabilityId,
            capabilityValue: String(capabilityValue),
          }, 4000);
        } catch { /* نتجاهل الخاصية غير المدعومة في هذا الطراز */ }
      };

      // XferCount = -1 (سحب كل الأوراق الموجودة في الملقّم أو ورقة الزجاج)
      await setCapSafe(1, -1);
      // PixelType: 0 = BW, 1 = Gray, 2 = RGB
      await setCapSafe(257, color === 'bw' ? 0 : color === 'gray' ? 1 : 2);
      // الدقة XResolution (4376) & YResolution (4377)
      await setCapSafe(4376, dpi);
      await setCapSafe(4377, dpi);
      // الملقّم التلقائي FeederEnabled (4098) إذا طُلب صراحةً
      if (feeder) {
        await setCapSafe(4098, 'true');
      }

      // حلقة السحب المتتالي حتى انتهاء كل الأوراق (AcquireModal)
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
          // ImageAcquired = 2 -> جلب الصورة الممسوحة بصيغة Base64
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
          // حذف الصورة من ذاكرة الخدمة المؤقتة بعد استلامها
          await postTwainApi(serviceUrl, 'DeleteImage', {
            twainSessionId: sessionId,
            imageId: step.imageId,
          }, 4000).catch(() => {});
        } else if (state === 4) {
          // ScanFailed = 4
          lastError = step?.errorMessage || '';
          if (pages.length > 0) break; // إذا سحب صفحات ثم فرغ الملقّم نكتفي بالصفحات المسحوبة!
        } else if (state === 5 || state === 6) {
          // ScanCanceled = 5, UserInterfaceClosed = 6
          if (pages.length === 0) {
            return { success: false, code: 'CANCELLED', error: SCAN_ERRORS.CANCELLED };
          }
          break;
        } else if (state === 0 || state === 9) {
          // None = 0, ScanFinished = 9
          break;
        }
        // الحالات 1 (ImageAcquiring), 3 (ScanCompleted), 7 (DeviceEvent), 8 (Progress) تستمر للدورة التالية حتى تصل إلى 0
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

  // المحاولة الأولى بالوضع السريع المباشر (بدون نافذة إضافية)، وإذا تطلب تعريف السكنر نافذته الأصلية نفتحها تلقائياً
  const first = await runAttempt(preferShowUI);
  if (!first.success && !preferShowUI && first.code !== 'CANCELLED') {
    const retryWithUi = await runAttempt(true);
    if (retryWithUi.success || retryWithUi.code === 'CANCELLED') return retryWithUi;
  }
  return first;
}

/* ───────────── نافذة الإعداد أو التصوير للموبايل/الماك ───────────── */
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
 * الدالة الموحّدة المستدعاة في كافة شاشات البريد واللجان والاستمارات والملاك:
 *  - على حاسوب ويندوز: إذا كان mode !== 'dialog' تتصل فوراً بـ scanner_service.exe وتسحب من السكنر العامل بنقرة واحدة وترفق الملف مباشرةً!
 *    وإذا لم يكن برنامج السكنر مشغّلاً تفتح نافذة تثبيت/تشغيل scanner_service.exe تلقائياً.
 *  - على الموبايل / التابلت / الماك: تفتح نافذة الكاميرا ورفع الصور.
 */
export async function scannerFetchScan(opts: ScanOptions = {}): Promise<Response> {
  if (isWindowsDesktop() && opts.mode !== 'dialog') {
    const out = await directScanFromService(opts);
    if (!out.success && out.code === 'NOT_INSTALLED') {
      openScannerSetup();
    }
    return new Response(JSON.stringify(out), {
      status: out.success ? 200 : 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const out = await requestScan(opts);
  return new Response(JSON.stringify(out), {
    status: out.success ? 200 : 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** يسحب مستنداً مباشرةً ويعيده كـ Data URL مضغوط جاهز للإرفاق (أو يفتح نافذة التثبيت إن لم يكن البرنامج مشغّلاً) */
export async function scanToDataUrl(opts: ScanOptions = {}): Promise<string> {
  const res = await scannerFetchScan(opts);
  const out: ScanOutput = await res.json().catch(() => ({ success: false, code: 'ERROR' }));
  if (!out.success || !out.image) {
    throw new Error(out.error || scannerErrorMessage(String(out.code || 'ERROR')));
  }
  return String(out.image);
}
