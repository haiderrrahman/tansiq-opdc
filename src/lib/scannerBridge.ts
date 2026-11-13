/**
 * مكتبة السكنر الموحّدة لكل النظام (البريد الوارد والصادر في كل الشعب، الملفات، اللجان...).
 * تتصل ببرنامج "OPDC Scanner Bridge 3.0" المثبّت على حاسوب ويندوز (7/8/10/11) عبر 127.0.0.1:47115،
 * مع دعم البرنامج القديم على المنفذ 8000 لمن لم يحدّثه بعد.
 *  - سحب مباشر بدون نوافذ، ومن مُلقّم الأوراق (عدة صفحات تُدمج في صورة واحدة طولية).
 *  - إذا لم يكن البرنامج مثبتاً تُفتح نافذة التثبيت الموحّدة تلقائياً.
 */

export const SCANNER_SETUP_EVENT = 'opdc:scanner-setup';
export const SCANNER_ZIP_URL = '/scanner/OPDC_Scanner.zip';

const BASES = ['http://127.0.0.1:47115', 'http://localhost:47115'];
const LEGACY_BASE = 'http://127.0.0.1:8000';
let cachedBase: string | null = null;
let cachedLegacy = false;

function withTimeout(ms: number): { signal?: AbortSignal; done: () => void } {
  if (typeof AbortController === 'undefined') return { done: () => {} };
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(t) };
}

async function tryPing(base: string, ms = 1800): Promise<boolean> {
  const t = withTimeout(ms);
  try {
    const r = await fetch(`${base}/ping`, { signal: t.signal, cache: 'no-store' });
    return r.ok;
  } catch {
    return false;
  } finally { t.done(); }
}

/** يبحث عن برنامج السكنر على هذا الحاسوب ويعيد true إذا كان يعمل */
export async function isScannerBridgeOnline(): Promise<boolean> {
  if (cachedBase && (await tryPing(cachedBase, 1200))) return true;
  for (const b of BASES) {
    if (await tryPing(b)) { cachedBase = b; cachedLegacy = false; return true; }
  }
  if (await tryPing(LEGACY_BASE)) { cachedBase = LEGACY_BASE; cachedLegacy = true; return true; }
  cachedBase = null;
  return false;
}

/** بديل متوافق مع الكود القديم: يعيد كائناً فيه ok */
export async function scannerPing(): Promise<{ ok: boolean }> {
  return { ok: await isScannerBridgeOnline() };
}

export function openScannerSetup(): void {
  try { window.dispatchEvent(new CustomEvent(SCANNER_SETUP_EVENT)); } catch { /* */ }
}

const SCAN_ERRORS: Record<string, string> = {
  NO_SCANNER: 'لا يوجد سكنر معرّف على هذا الحاسوب. تأكد من توصيله وتشغيله وتثبيت تعريفه (Driver).',
  PAPER_EMPTY: 'لا توجد ورقة في السكنر. ضع الكتاب ثم أعد المحاولة.',
  BUSY: 'السكنر مشغول بعملية أخرى. انتظر لحظات ثم أعد المحاولة.',
  OFFLINE: 'السكنر غير متصل أو مطفأ. شغّله ثم أعد المحاولة.',
  CANCELLED: 'أُلغيت عملية السحب.',
  NO_IMAGE: 'لم يُستلم أي مستند من السكنر.',
  FORBIDDEN: 'رُفض الطلب من برنامج السكنر. حدّث البرنامج من نافذة التثبيت.',
  FORBIDDEN_ORIGIN: 'برنامج السكنر لا يقبل الطلب من هذه الصفحة. حدّث البرنامج من نافذة التثبيت.',
  ERROR: 'تعذّر السحب من السكنر. تأكد من توصيله وتعريفه على ويندوز.',
};

export function scannerErrorMessage(code: string): string {
  return SCAN_ERRORS[code] || SCAN_ERRORS.ERROR;
}

/** دمج عدة صفحات في صورة واحدة طولية (لأن مرفقات النظام صورة واحدة) */
async function stitchPages(pages: string[]): Promise<string> {
  const list = pages.slice(0, 8);
  if (list.length <= 1) return list[0] || '';
  const imgs = await Promise.all(list.map((src) => new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src;
  })));
  const width = Math.min(1700, Math.max(...imgs.map((i) => i.width)));
  const heights = imgs.map((i) => Math.round(i.height * (width / i.width)));
  const gap = 16;
  const total = Math.min(30000, heights.reduce((a, b) => a + b, 0) + gap * (imgs.length - 1));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = total;
  const ctx = canvas.getContext('2d');
  if (!ctx) return list[0];
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, total);
  let y = 0;
  imgs.forEach((im, i) => { ctx.drawImage(im, 0, y, width, heights[i]); y += heights[i] + gap; });
  return canvas.toDataURL('image/jpeg', 0.85);
}

export type ScanOptions = { dpi?: number; color?: 'gray' | 'color' | 'bw'; feeder?: boolean; mode?: 'direct' | 'dialog' };

/**
 * يسحب مستنداً ويعيد Response متوافقاً مع الكود القديم:
 *   { success, image (صورة واحدة تضم كل الصفحات), pages, count, method } أو { error } عند الفشل
 */
export async function scannerFetchScan(opts: ScanOptions = {}): Promise<Response> {
  const online = cachedBase ? true : await isScannerBridgeOnline();
  if (!online || !cachedBase) {
    openScannerSetup();
    return new Response(JSON.stringify({ success: false, code: 'BRIDGE_OFFLINE', error: 'برنامج السكنر غير مشغّل على هذا الحاسوب.' }), { status: 503 });
  }
  const t = withTimeout(180000);
  try {
    let url: string;
    if (cachedLegacy) {
      url = `${cachedBase}/scan`;
    } else {
      const q = new URLSearchParams({
        mode: opts.mode || 'direct',
        dpi: String(opts.dpi || 200),
        color: opts.color || 'gray',
        feeder: opts.feeder === false ? '0' : '1',
      });
      url = `${cachedBase}/scan?${q.toString()}`;
    }
    const r = await fetch(url, { signal: t.signal, cache: 'no-store', headers: cachedLegacy ? undefined : { 'X-OPDC': '1' } });
    const data = await r.json().catch(() => ({} as any));
    if (!r.ok || !data?.success) {
      const code = String(data?.code || (r.status === 403 ? 'FORBIDDEN' : 'ERROR'));
      if (code === 'FORBIDDEN' || code === 'FORBIDDEN_ORIGIN') openScannerSetup();
      return new Response(JSON.stringify({ success: false, code, error: data?.error || scannerErrorMessage(code) }), { status: r.status || 500 });
    }
    const pages: string[] = Array.isArray(data.pages) && data.pages.length ? data.pages : [data.image];
    const image = await stitchPages(pages);
    return new Response(JSON.stringify({ ...data, image, pages, count: pages.length }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    const timeout = e?.name === 'AbortError';
    return new Response(JSON.stringify({ success: false, code: timeout ? 'TIMEOUT' : 'ERROR', error: timeout ? 'انتهت مهلة الانتظار (3 دقائق). تأكد من أن السكنر يعمل ثم أعد المحاولة.' : scannerErrorMessage('ERROR') }), { status: 504 });
  } finally { t.done(); }
}

/** يسحب مستنداً ويعيده كصورة data URL، أو يرمي خطأ برسالة عربية واضحة */
export async function scanToDataUrl(opts: ScanOptions = {}): Promise<string> {
  const r = await scannerFetchScan(opts);
  const data = await r.json().catch(() => ({} as any));
  if (!data?.success || !data?.image) throw new Error(data?.error || scannerErrorMessage(String(data?.code || 'ERROR')));
  return String(data.image);
}
