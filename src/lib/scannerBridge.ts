/**
 * السكنر الموحّد لكل النظام (البريد الوارد والصادر، الملفات، اللجان، الملاك...) — الإصدار الجديد:
 *
 *  «أداة السكنر» صغيرة لويندوز 10/11 (سكربت نصي مفتوح يُثبَّت مرة واحدة بدون صلاحيات مدير):
 *   - تعمل فقط عند ضغط «ابدأ السحب» في النظام عبر رابط opdc-scan:// — بدون برنامج خلفي وبدون منفذ مفتوح.
 *   - تتعرف على أي سكنر معرّف على ويندوز (USB / شبكة / طابعة متعددة الوظائف) عبر WIA الأصلية بويندوز،
 *     وتسحب من الزجاج أو من مُلقّم الأوراق (عدة صفحات).
 *   - تضغط كل صفحة (JPG صغير) وترسلها مباشرة لجلسة سحب مؤقتة في قاعدة البيانات (scan_sessions/{رمز}).
 *  النظام يستلم الصفحات لحظياً، ثم يحفظها صورة مضغوطة أو PDF مع المعاملة (أونلاين ويُفتح من أي جهاز).
 *
 *  أُزيلت الطرق القديمة كلها (برنامج الجسر على منفذ محلي، وربط مجلد السكنر).
 */
import { collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, setDoc, Timestamp } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';

export const SCANNER_SETUP_EVENT = 'opdc:scanner-setup';
export const SCANNER_SESSION_EVENT = 'opdc:scanner-session';
export const SCANNER_TOOL_URL = '/scanner/OPDC-Scan-Tool.zip';
export const SCAN_PROTOCOL = 'opdc-scan';

export type ScanColor = 'gray' | 'color' | 'bw';
export type ScanOptions = { dpi?: number; color?: ScanColor; feeder?: boolean; mode?: 'direct' | 'dialog' };
export type ScanOutput = { success: boolean; image?: string; pages?: string[]; pdf?: string; count?: number; method?: string; code?: string; error?: string };

const SCAN_ERRORS: Record<string, string> = {
  NO_SCANNER: 'لا يوجد سكنر معرّف على هذا الحاسوب. تأكد من توصيله وتشغيله وأن ويندوز يتعرف عليه (الإعدادات ← الطابعات والماسحات الضوئية).',
  NO_WIA: 'خدمة الماسح الضوئي في ويندوز (WIA) لا تعمل على هذا الحاسوب.',
  PAPER_EMPTY: 'لا توجد ورقة في السكنر. ضع الكتاب ثم أعد المحاولة.',
  PAPER_JAM: 'الورقة عالقة في السكنر. أخرجها ثم أعد المحاولة.',
  BUSY: 'السكنر مشغول بعملية أخرى. انتظر لحظات ثم أعد المحاولة.',
  OFFLINE: 'السكنر غير متصل أو مطفأ. شغّله ثم أعد المحاولة.',
  CANCELLED: 'أُلغيت عملية السحب.',
  SCAN_FAILED: 'تعذّر السحب من السكنر. تأكد من توصيله وتعريفه على ويندوز.',
  UPLOAD_FAILED: 'سُحبت الصفحة لكن تعذّر إرسالها للنظام. تأكد من الإنترنت ثم أعد المحاولة.',
  NOT_INSTALLED: 'أداة السكنر غير مثبتة على هذا الحاسوب (أو لم يُسمح للمتصفح بفتحها).',
  NO_IMAGE: 'لم يُستلم أي مستند.',
  SESSION: 'تعذّر فتح جلسة السحب. تأكد من الإنترنت وأنك مسجّل الدخول، ثم أعد المحاولة.',
  ERROR: 'تعذّر السحب من السكنر.',
};
export function scannerErrorMessage(code: string): string {
  return SCAN_ERRORS[code] || SCAN_ERRORS.ERROR;
}

export const isWindowsDesktop = () =>
  typeof navigator !== 'undefined' && /Windows NT/i.test(navigator.userAgent) && !/Mobile|Android|iPhone|iPad/i.test(navigator.userAgent);

/* ───────────── جلسة السحب ───────────── */
const randomToken = () => {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 57]).join('');
};

export type ScanEvent =
  | { kind: 'page'; id: string; src: string; w: number; h: number }
  | { kind: 'status'; id: string; state: string; msg: string };

export type ScanSession = {
  token: string;
  launch: (opts: ScanOptions) => void;
  listen: (cb: (events: ScanEvent[]) => void) => () => void;
  close: () => Promise<void>;
};

export async function openScanSession(): Promise<ScanSession> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('سجّل الدخول أولاً.');
  const token = randomToken();
  const sessionRef = doc(db, 'scan_sessions', token);
  await setDoc(sessionRef, {
    uid,
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + 30 * 60 * 1000),
  });
  const pagesCol = collection(db, 'scan_sessions', token, 'pages');
  const opts = (db as any)?.app?.options || {};
  const projectId = String(opts.projectId || '');
  const apiKey = String(opts.apiKey || '');

  return {
    token,
    launch: (o: ScanOptions) => {
      const q = new URLSearchParams({
        t: token, p: projectId, k: apiKey,
        dpi: String(o.dpi || 200), c: o.color || 'gray', src: o.feeder ? 'feed' : 'flat',
      });
      // رابط الأداة: يفتحه ويندوز بأداة السكنر المثبتة (المتصفح قد يسأل مرة: «فتح opdc-scan؟»)
      const a = document.createElement('a');
      a.href = `${SCAN_PROTOCOL}://scan/?${q.toString()}`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 0);
    },
    listen: (cb) => onSnapshot(query(pagesCol, orderBy('createdAt', 'asc')), (snap) => {
      cb(snap.docs.map((d) => {
        const x: any = d.data();
        if (x.kind === 'page') return { kind: 'page', id: d.id, src: `data:${x.mime || 'image/jpeg'};base64,${x.data}`, w: Number(x.w) || 0, h: Number(x.h) || 0 } as ScanEvent;
        return { kind: 'status', id: d.id, state: String(x.state || ''), msg: String(x.msg || '') } as ScanEvent;
      }));
    }, () => {}),
    close: async () => {
      // الجلسة مؤقتة: تُحذف صفحاتها بعد الاستلام (الملف النهائي يُحفظ مع المعاملة نفسها)
      try {
        const s = await getDocs(pagesCol);
        await Promise.all(s.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
        await deleteDoc(sessionRef).catch(() => {});
      } catch { /* */ }
    },
  };
}

/* ───────────── تجهيز الناتج: صورة واحدة مضغوطة + PDF ───────────── */
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });

/** دمج الصفحات في صورة واحدة طولية مضغوطة (مرفقات النظام القديمة صورة واحدة) */
export async function stitchPages(pages: string[], quality = 0.72): Promise<string> {
  const list = pages.slice(0, 12);
  if (list.length === 0) return '';
  const imgs = await Promise.all(list.map(loadImg));
  const width = Math.min(1400, Math.max(...imgs.map((i) => i.width)));
  const heights = imgs.map((i) => Math.round(i.height * (width / i.width)));
  const gap = list.length > 1 ? 14 : 0;
  const total = Math.min(30000, heights.reduce((a, b) => a + b, 0) + gap * (imgs.length - 1));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = total;
  const ctx = canvas.getContext('2d');
  if (!ctx) return list[0];
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, total);
  let y = 0;
  imgs.forEach((im, i) => { ctx.drawImage(im, 0, y, width, heights[i]); y += heights[i] + gap; });
  return canvas.toDataURL('image/jpeg', quality);
}

/** PDF مضغوط (صفحة A4 لكل صفحة ممسوحة) */
export async function pagesToPdf(pages: string[]): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const imgs = await Promise.all(pages.map(loadImg));
  imgs.forEach((im, i) => {
    if (i > 0) pdf.addPage('a4', im.width > im.height ? 'landscape' : 'portrait');
    else if (im.width > im.height) { pdf.deletePage(1); pdf.addPage('a4', 'landscape'); }
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const r = Math.min(pw / im.width, ph / im.height);
    const w = im.width * r, h = im.height * r;
    pdf.addImage(pages[i], 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h, undefined, 'FAST');
  });
  return pdf.output('datauristring');
}

/* ───────────── واجهة متوافقة مع كل أماكن النظام ───────────── */
type Pending = { resolve: (o: ScanOutput) => void; opts: ScanOptions };
let pending: Pending | null = null;

/** يفتح نافذة «السحب من السكنر» وينتظر حتى يضغط الموظف «إرفاق» أو يلغي */
export function requestScan(opts: ScanOptions = {}): Promise<ScanOutput> {
  if (pending) pending.resolve({ success: false, code: 'CANCELLED', error: scannerErrorMessage('CANCELLED') });
  return new Promise<ScanOutput>((resolve) => {
    pending = { resolve, opts };
    try { window.dispatchEvent(new CustomEvent(SCANNER_SESSION_EVENT, { detail: opts })); } catch { resolve({ success: false, code: 'ERROR', error: scannerErrorMessage('ERROR') }); }
  });
}
/** تستدعيها نافذة السحب عند الإرفاق أو الإلغاء */
export function finishScan(out: ScanOutput) {
  const p = pending;
  pending = null;
  p?.resolve(out);
}

/** للتوافق مع الكود السابق: الأداة لا تحتاج فحص اتصال (النافذة تتولى التثبيت والفحص) */
export async function scannerPing(): Promise<{ ok: boolean }> {
  return { ok: true };
}

export function openScannerSetup(): void {
  try { window.dispatchEvent(new CustomEvent(SCANNER_SETUP_EVENT)); } catch { /* */ }
}

/**
 * يعيد Response متوافقاً مع الكود السابق:
 *   { success, image (صورة واحدة مضغوطة تضم كل الصفحات), pages, pdf, count, method } أو { success:false, code, error }
 */
export async function scannerFetchScan(opts: ScanOptions = {}): Promise<Response> {
  const out = await requestScan(opts);
  return new Response(JSON.stringify(out), { status: out.success ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
}

/** يسحب مستنداً ويعيده كصورة data URL، أو يرمي خطأ برسالة عربية واضحة */
export async function scanToDataUrl(opts: ScanOptions = {}): Promise<string> {
  const out = await requestScan(opts);
  if (!out.success || !out.image) throw new Error(out.error || scannerErrorMessage(String(out.code || 'ERROR')));
  return String(out.image);
}
