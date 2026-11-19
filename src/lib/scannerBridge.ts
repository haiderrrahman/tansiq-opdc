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
  // الطريقة بلا برنامج جاهزة دائماً (مجلد السكنر أو اختيار الملف) — فوراً بلا انتظار حتى تبقى نافذة الاختيار مسموحة
  if (getScanMode() !== 'bridge') return { ok: true };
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
  // الطريقة الافتراضية بلا أي برنامج (لا يعترض عليها مضاد الفيروسات): مجلد السكنر أو اختيار الملف
  if (getScanMode() !== 'bridge') return scanWithoutInstall();
  const online = cachedBase ? true : await isScannerBridgeOnline();
  if (!online || !cachedBase) {
    // البرنامج غير شغال: نرجع للطريقة بلا برنامج بدل إيقاف الموظف
    return scanWithoutInstall();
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


/* ════════════════ السحب بلا برامج (الطريقة الافتراضية) ════════════════
 * 1) «مجلد السكنر»: يُربط مرة واحدة المجلد الذي يحفظ فيه السكنر صوره (زر السكنر أو تطبيق Windows Scan/Fax and Scan)،
 *    فيأخذ النظام آخر الصفحات الجديدة منه تلقائياً بضغطة واحدة — بدون تنصيب، بدون برامج خلفية، بدون منافذ.
 * 2) إذا لم يُربط مجلد أو لم توجد صفحات جديدة: نافذة اختيار الملف (صور السكنر أو صورة من كاميرا الموبايل).
 */
export type ScanMode = 'folder' | 'bridge';
const MODE_KEY = 'opdc_scan_mode';
const TAKEN_KEY = 'opdc_scan_taken_v1';
const FOLDER_IDB = 'opdc_scan_folder';
const IMG_RE = /\.(jpe?g|png|bmp|gif|webp)$/i;

export function getScanMode(): ScanMode {
  try { return (localStorage.getItem(MODE_KEY) as ScanMode) === 'bridge' ? 'bridge' : 'folder'; } catch { return 'folder'; }
}
export function setScanMode(m: ScanMode) {
  try { localStorage.setItem(MODE_KEY, m); } catch { /* */ }
}
export const supportsScanFolder = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(FOLDER_IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('h');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbGet(): Promise<any> {
  try {
    const db = await idb();
    return await new Promise((res) => { const q = db.transaction('h').objectStore('h').get('folder'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
  } catch { return null; }
}
async function idbSet(v: any) {
  const db = await idb();
  await new Promise<void>((res, rej) => { const t = db.transaction('h', 'readwrite'); t.objectStore('h').put(v, 'folder'); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}

/** ربط مجلد السكنر (مرة واحدة لكل حاسوب) — يُستدعى من زر */
export async function linkScanFolder(): Promise<string> {
  if (!supportsScanFolder()) throw new Error('هذا المتصفح لا يدعم ربط المجلد. استخدم Google Chrome أو Microsoft Edge، أو اختر الملف يدوياً.');
  const h = await (window as any).showDirectoryPicker({ id: 'opdc-scans', mode: 'read' });
  await idbSet(h);
  setScanMode('folder');
  // الملفات الموجودة حالياً تُعتبر قديمة: لا تُسحب إلا الصفحات الجديدة بعد الربط
  try { await markExistingTaken(h); } catch { /* */ }
  return String(h.name || '');
}
export async function getLinkedScanFolderName(): Promise<string> {
  const h = await idbGet();
  return h ? String(h.name || '') : '';
}

function takenSet(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(TAKEN_KEY) || '[]')); } catch { return new Set(); }
}
function saveTaken(set: Set<string>) {
  try { localStorage.setItem(TAKEN_KEY, JSON.stringify(Array.from(set).slice(-500))); } catch { /* */ }
}
async function listImages(h: any): Promise<File[]> {
  const out: File[] = [];
  for await (const entry of h.values()) {
    if (entry.kind === 'file' && IMG_RE.test(entry.name)) {
      try { out.push(await entry.getFile()); } catch { /* */ }
    }
  }
  return out;
}
async function markExistingTaken(h: any) {
  const set = takenSet();
  (await listImages(h)).forEach((f) => set.add(`${f.name}|${f.lastModified}`));
  saveTaken(set);
}

const readAsDataUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });

/** الصفحات الجديدة في مجلد السكنر (آخر 30 دقيقة ولم تُسحب سابقاً) مرتبة حسب وقت السحب */
async function newPagesFromFolder(): Promise<File[] | null> {
  const h = await idbGet();
  if (!h) return null;
  try {
    let perm = await h.queryPermission?.({ mode: 'read' });
    if (perm !== 'granted') perm = await h.requestPermission?.({ mode: 'read' });
    if (perm !== 'granted') return null;
  } catch { return null; }
  const set = takenSet();
  const since = Date.now() - 30 * 60 * 1000;
  const files = (await listImages(h))
    .filter((f) => f.lastModified >= since && !set.has(`${f.name}|${f.lastModified}`))
    .sort((a, b) => a.lastModified - b.lastModified)
    .slice(0, 8);
  if (files.length) { files.forEach((f) => set.add(`${f.name}|${f.lastModified}`)); saveTaken(set); }
  return files;
}

/** نافذة اختيار الملف (تعمل بكل المتصفحات والموبايل؛ على الموبايل تتيح الكاميرا) */
function pickFiles(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,application/pdf';
    input.multiple = true;
    input.style.display = 'none';
    let done = false;
    const finish = (files: File[]) => { if (done) return; done = true; resolve(files); setTimeout(() => input.remove(), 0); };
    input.addEventListener('change', () => finish(Array.from(input.files || [])));
    input.addEventListener('cancel', () => finish([]));
    // متصفحات قديمة لا ترسل cancel: نعتبره إلغاءً إذا عاد التركيز للصفحة بلا اختيار
    window.addEventListener('focus', () => setTimeout(() => { if (!input.files?.length) finish([]); }, 1200), { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

const fail = (code: string, error: string, status = 400) =>
  new Response(JSON.stringify({ success: false, code, error }), { status, headers: { 'Content-Type': 'application/json' } });

async function scanWithoutInstall(): Promise<Response> {
  // أول مرة على حاسوب يدعم ربط المجلد: نعرض شرح الطريقة السهلة مرة واحدة
  try {
    if (supportsScanFolder() && !localStorage.getItem('opdc_scan_intro_v1') && !(await idbGet())) {
      localStorage.setItem('opdc_scan_intro_v1', '1');
      openScannerSetup();
      return fail('SETUP', 'اربط مجلد السكنر (مرة واحدة) أو اختر «اختيار الصورة يدوياً»، ثم اضغط سحب من السكنر مرة أخرى.');
    }
  } catch { /* */ }
  let files: File[] | null = null;
  let method = 'folder';
  try { files = await newPagesFromFolder(); } catch { files = null; }
  if (!files || files.length === 0) {
    method = 'file';
    files = await pickFiles();
  }
  if (!files.length) return fail('CANCELLED', files === null ? 'لم يُختر أي ملف.' : 'لا توجد صفحات جديدة في مجلد السكنر ولم يُختر ملف. اسحب الورقة من السكنر أولاً ثم أعد المحاولة.');
  if (files.some((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))) {
    return fail('PDF_NOT_SUPPORTED', 'الملف PDF: اجعل السكنر يحفظ بصيغة صورة (JPG) أو اختر صورة. (من إعدادات السكنر: نوع الملف JPEG)');
  }
  const imgs = files.filter((f) => f.type.startsWith('image/') || IMG_RE.test(f.name)).slice(0, 8);
  if (!imgs.length) return fail('NO_IMAGE', 'الملف المختار ليس صورة. اختر صورة المستند (JPG أو PNG).');
  const pages = await Promise.all(imgs.map(readAsDataUrl));
  const image = await stitchPages(pages);
  return new Response(JSON.stringify({ success: true, image, pages, count: pages.length, method }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}
