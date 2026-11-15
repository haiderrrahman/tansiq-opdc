/**
 * استيراد ذكي لأي ملف موقف: إكسل/CSV ← قراءة محلية، Word ← جداول المستند محلياً،
 * صورة/PDF (أو Word بلا جدول مفهوم) ← الذكاء الاصطناعي عبر /api/reports/ai-extract.
 * الملف الأصلي لا يُحفظ في أي مكان: تُستخرج البيانات فقط.
 */
import { auth } from '@/lib/firebase';
import { extractSmartTable } from '@/lib/smartTable';
import { extractMonthInfoFromText } from '@/lib/xlsxReports';

type F = { name: string; label: string; type?: string; aliases?: string[] };
export type SmartParsed = { header: string[]; rows: any[][]; detectedMonth: string | null; via: 'excel' | 'word' | 'ai' };

const lowerName = (f: File) => String(f?.name || '').toLowerCase();
export const isSpreadsheetFile = (f: File) => /\.(xlsx|xlsm|xls|csv|html?|txt)$/.test(lowerName(f));
export const isWordFile = (f: File) => /\.(docx|doc)$/.test(lowerName(f)) || /word/.test(f?.type || '');
export const isImageFile = (f: File) => /^image\//.test(f?.type || '') || /\.(png|jpe?g|webp|heic)$/.test(lowerName(f));
export const isPdfFile = (f: File) => f?.type === 'application/pdf' || /\.pdf$/.test(lowerName(f));

const cleanLabel = (s: string) => String(s || '')
  .replace(/\s+/g, ' ').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim().toLowerCase();

/** جداول مستند Word كصفوف خام (كل جدول على حدة) + نص المستند */
async function readDocx(file: File): Promise<{ tables: string[][][]; text: string }> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) return { tables: [], text: '' };
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const textOf = (el: Element) => Array.from(el.getElementsByTagNameNS(W, 't')).map((t) => t.textContent || '').join('');
  const tables: string[][][] = [];
  Array.from(dom.getElementsByTagNameNS(W, 'tbl')).forEach((tbl) => {
    // جداول متداخلة: نأخذ سطور الجدول المباشرة فقط
    const rows = Array.from(tbl.getElementsByTagNameNS(W, 'tr')).filter((tr) => tr.parentNode === tbl);
    const grid: string[][] = rows.map((tr) => {
      const cells: string[] = [];
      Array.from(tr.childNodes).forEach((n: any) => {
        if (n.localName !== 'tc') return;
        const span = Number(n.getElementsByTagNameNS(W, 'gridSpan')?.[0]?.getAttributeNS(W, 'val') || n.getElementsByTagNameNS(W, 'gridSpan')?.[0]?.getAttribute('w:val') || 1);
        const val = Array.from(n.getElementsByTagNameNS(W, 'p')).map((p: any) => textOf(p)).join(' ').trim();
        cells.push(val);
        for (let k = 1; k < span; k++) cells.push(val);
      });
      return cells;
    });
    // الدمج العمودي (vMerge): الخلية الفارغة تأخذ قيمة التي فوقها في عمود الفرع
    for (let r = 1; r < grid.length; r++) {
      grid[r].forEach((c, i) => { if (!c && grid[r - 1]?.[i] && i <= 1) grid[r][i] = grid[r - 1][i]; });
    }
    tables.push(grid);
  });
  const text = Array.from(dom.getElementsByTagNameNS(W, 'p')).map((p) => textOf(p)).filter(Boolean).join('\n');
  return { tables, text };
}

async function toBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 0x8000)));
  return btoa(s);
}

/** تصغير الصورة قبل الإرسال (حد الحجم ~4MB لطلبات الخادم) مع الحفاظ على وضوح الأرقام */
async function shrinkImage(file: File): Promise<{ data: string; mime: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const maxSide = 2200;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let q = 0.85;
    let blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', q));
    while (blob.size > 3_000_000 && q > 0.45) { q -= 0.1; blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', q)); }
    return { data: await toBase64(blob), mime: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}

async function aiExtract(fields: F[], opts: { reportTitle: string; branches: string[]; mime?: string; data?: string; text?: string }): Promise<{ month: string | null; rows: Record<string, any>[] }> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  const r = await fetch('/api/reports/ai-extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({
      fields: fields.map((f) => ({ name: f.name, label: f.label, type: f.type })),
      reportTitle: opts.reportTitle, branches: opts.branches, mime: opts.mime, data: opts.data, text: opts.text,
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || `تعذرت القراءة (${r.status})`);
  return { month: j.month || null, rows: Array.isArray(j.rows) ? j.rows : [] };
}

/** صفوف الذكاء الاصطناعي ← نفس شكل ناتج قراءة الإكسل (عناوين = تسميات الحقول) */
function aiToParsed(fields: F[], ai: { month: string | null; rows: Record<string, any>[] }): SmartParsed {
  const header = fields.map((f) => cleanLabel(f.label));
  const rows = ai.rows.map((o) => fields.map((f) => (o[f.name] ?? '')));
  return { header, rows, detectedMonth: ai.month, via: 'ai' };
}

/**
 * يقرأ ملف Word/صورة/PDF ويعيد جدول الموقف. (الإكسل يُقرأ بالمسار المعتاد readReportWorkbook)
 */
export async function smartReadNonSpreadsheet(file: File, fields: F[], ctx: { reportTitle: string; branches: string[] }): Promise<SmartParsed> {
  if (isWordFile(file)) {
    if (lowerName(file).endsWith('.doc')) throw new Error('صيغة Word القديمة (.doc) غير مدعومة — احفظ الملف بصيغة .docx');
    const { tables, text } = await readDocx(file);
    const month = extractMonthInfoFromText(text)?.monthKey || extractMonthInfoFromText(file.name)?.monthKey || null;
    let best: ReturnType<typeof extractSmartTable> | null = null;
    for (const t of tables) {
      const s = extractSmartTable(t, fields as any);
      if (!s.positional && s.rows.length && (!best || s.score > best.score)) best = s;
    }
    if (best && best.score >= Math.min(2, fields.length)) {
      return { header: best.header, rows: best.rows, detectedMonth: month, via: 'word' };
    }
    // لا يوجد جدول مفهوم: نرسل نص المستند وجداوله للذكاء الاصطناعي
    const tablesText = tables.map((t) => t.map((r) => r.join(' | ')).join('\n')).join('\n\n');
    const ai = await aiExtract(fields, { ...ctx, text: `${text}\n\n${tablesText}`.slice(0, 120000) });
    const p = aiToParsed(fields, ai);
    return { ...p, detectedMonth: p.detectedMonth || month };
  }
  if (isPdfFile(file)) {
    if (file.size > 3_000_000) throw new Error('ملف PDF كبير (أكثر من 3MB) — صوّر صفحة الجدول وارفعها كصورة');
    const ai = await aiExtract(fields, { ...ctx, mime: 'application/pdf', data: await toBase64(file) });
    const p = aiToParsed(fields, ai);
    return { ...p, detectedMonth: p.detectedMonth || extractMonthInfoFromText(file.name)?.monthKey || null };
  }
  if (isImageFile(file)) {
    const { data, mime } = await shrinkImage(file);
    const ai = await aiExtract(fields, { ...ctx, mime, data });
    const p = aiToParsed(fields, ai);
    return { ...p, detectedMonth: p.detectedMonth || extractMonthInfoFromText(file.name)?.monthKey || null };
  }
  throw new Error('نوع الملف غير مدعوم — المدعوم: Excel أو CSV أو Word أو PDF أو صورة');
}

/** إشعار للرافع بأن الموقف وصل لقاعدة البيانات (إشعار النظام إن سُمح به) */
export function notifyUploadDone(reportTitle: string, rows: number, periodDesc: string) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const show = () => {
      try {
        new Notification('تم الحفظ والرفع لقاعدة البيانات ✓', {
          body: `${reportTitle}\n${rows} قيد — ${periodDesc}`,
          icon: '/icons/icon-192.png',
          tag: `upload_${reportTitle}_${periodDesc}`,
        });
      } catch { /* */ }
    };
    if (Notification.permission === 'granted') show();
    else if (Notification.permission === 'default') Notification.requestPermission().then((p) => { if (p === 'granted') show(); }).catch(() => {});
  } catch { /* */ }
}
