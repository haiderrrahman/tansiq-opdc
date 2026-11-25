/**
 * قراءة ذكية لجدول موقف من صفوف خام (إكسل/CSV/Word/ناتج الذكاء الاصطناعي):
 *  - يتجاوز سطور العنوان (شركة/قسم/شعبة/شهر) حتى لو كانت مدمجة على كل الأعمدة
 *  - يجد سطر العناوين بأفضل تطابق مع حقول الموقف (حتى لو لم يكن في أول سطر)
 *  - إذا لم توجد عناوين أصلاً: يطابق الأعمدة بترتيب حقول النموذج، ويتجاوز عمود التسلسل
 *  - يحذف سطور المجموع/الإجمالي وتكرار العناوين والسطور الفارغة
 */
import { buildHeaderIndexMap } from './branchReports';

type F = { name: string; label: string; type?: string; aliases?: string[] };

const clean = (s: any) => String(s ?? '')
  .replace(/\s+/g, ' ')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/[​-‍﻿]/g, '')
  .trim()
  .toLowerCase();

const localYmd = (d: Date) => { const s = new Date(d.getTime() + 12 * 3600 * 1000); return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`; };
const txt = (v: any) => (v instanceof Date ? localYmd(v) : String(v ?? '')).trim();
const isEmpty = (v: any) => {
  const t = txt(v);
  return t === '' || t === 'لا توجد بيانات';
};
const NUM_RE = /^[-+]?[\d٠-٩][\d٠-٩,٬.٫\s]*%?$/;
export const looksNumeric = (v: any) => typeof v === 'number' || NUM_RE.test(txt(v));

export const KNOWN_BRANCHES = [
  'بابل', 'الديوانية', 'كربلاء المقدسة', 'كربلاء', 'النجف الاشرف', 'النجف', 'المثنى',
  'البصرة', 'ميسان', 'ذي قار', 'واسط', 'بغداد', 'الانبار', 'صلاح الدين', 'نينوى', 'ديالى', 'كركوك',
  'الرصافة', 'الكرخ', 'السليمانية', 'اربيل', 'دهوك',
];
const KNOWN_CLEAN = KNOWN_BRANCHES.map(clean);

/** خلية تمثل اسم فرع (قصيرة: «البصرة» أو «فرع البصرة»، وليست عنواناً طويلاً يذكر فرعاً) */
export function cellBranch(v: any): string | null {
  const c = clean(v).replace(/^فرع\s+/, '').replace(/^هيا?ه\s+/, '');
  if (!c || c.length > 18) return null;
  const i = KNOWN_CLEAN.findIndex((b) => c === b || c === b.replace(/^ال/, '') || b === c.replace(/^ال/, ''));
  return i >= 0 ? KNOWN_BRANCHES[i] : null;
}

const TOTAL_RE = /^(ال)?(مجموع|اجمالي|المجموع|الاجمالي|الكلي|المجموع الكلي|المجموع العام|total|grand total|sum)\b/;
/** سطر مجموع/إجمالي */
export function isTotalRow(row: any[]): boolean {
  const firstTexts = row.filter((c) => !isEmpty(c) && !looksNumeric(c)).slice(0, 2).map(clean);
  return firstTexts.some((t) => TOTAL_RE.test(t) || t === 'المجموع' || t === 'مجموع' || t === 'الاجمالي' || t === 'اجمالي');
}

/** سطر عنوان: خلية واحدة غير فارغة، أو نفس النص مكرر في كل الخلايا (دمج)، بلا أرقام */
export function isTitleRow(row: any[]): boolean {
  const vals = row.filter((c) => !isEmpty(c));
  if (vals.length === 0) return false;
  if (vals.some((v) => typeof v === 'number')) return false;
  const uniq = new Set(vals.map(clean));
  if (uniq.size === 1) {
    const only = Array.from(uniq)[0];
    // اسم فرع وحده في سطر يُعدّ بيانات (قد يُدمج مع ما بعده) — العنوان أطول من ذلك
    return !cellBranch(only) && (only.length > 12 || vals.length > 1);
  }
  return false;
}

export function headerScore(fields: F[], row: any[]): number {
  if (!row || isTitleRow(row)) return 0;
  // سطر فيه اسم فرع أو أرقام هو سطر بيانات لا سطر عناوين (حتى لو تشابه نصه مع أسماء الحقول)
  if (row.some((c) => cellBranch(c))) return 0;
  if (row.filter((c) => !isEmpty(c) && looksNumeric(c)).length >= 2) return 0;
  const cells = row.map((c) => (looksNumeric(c) ? '' : txt(c)));
  const map = buildHeaderIndexMap(fields as any, cells);
  return Object.values(map).filter((i) => i >= 0).length;
}

/** هل السطر عبارة عن فروع كعناوين أعمدة (جدول مقلوب)؟ — صارم: 3 فروع مختلفة على الأقل في خلايا قصيرة */
export function transposedBranchColumns(row: any[]): { col: number; branch: string }[] {
  if (!row || isTitleRow(row)) return [];
  const out: { col: number; branch: string }[] = [];
  const seen = new Set<string>();
  row.forEach((cell, col) => {
    const b = cellBranch(cell);
    if (b && !seen.has(b)) { seen.add(b); out.push({ col, branch: b }); }
  });
  return out.length >= 3 ? out : [];
}

export interface SmartTable {
  header: string[];
  rows: any[][];
  headerIndex: number;      // -1 = بلا عناوين (مطابقة بالترتيب)
  score: number;            // عدد الحقول التي طابقت عمودًا
  positional: boolean;
}

/**
 * استخراج جدول الموقف من صفوف خام.
 */
export function extractSmartTable(rawRows: any[][], fields: F[]): SmartTable {
  const rows = (rawRows || []).map((r) => (Array.isArray(r) ? r : []));
  const minScore = Math.max(1, Math.min(2, fields.length));

  // 1) أفضل سطر عناوين ضمن أول 30 سطراً
  let bestIdx = -1; let bestScore = 0;
  for (let i = 0; i < Math.min(30, rows.length); i++) {
    const s = headerScore(fields, rows[i]);
    if (s > bestScore) { bestScore = s; bestIdx = i; }
  }

  if (bestIdx >= 0 && bestScore >= minScore) {
    let header = rows[bestIdx].map(clean);
    let start = bestIdx + 1;
    // صف عناوين فرعي مدمج أسفل الهيدر (مثل: معامل الطابوق ← الكمية المجهزة)
    const next = rows[bestIdx + 1] || [];
    const nextClean = next.map(clean);
    const hasSub = !next.some((c) => typeof c === 'number' || looksNumeric(c)) &&
      nextClean.some((c) => ['الكلي', 'المجهزه', 'الكميه', 'المنفذ', 'العامله', 'سعه', 'حجم', 'لتر', 'طن', 'العدد', 'النسبه'].some((w) => c && c.includes(w)));
    if (hasSub && rows.length > bestIdx + 2) {
      header = header.map((h, i) => {
        const sub = nextClean[i] || '';
        if (!h) return sub;
        if (!sub || h === sub) return h;
        return `${h} ${sub}`.trim();
      });
      start = bestIdx + 2;
    }
    const headerSet = header.filter(Boolean);
    const data = rows.slice(start).filter((r) => {
      if (!r.some((c) => !isEmpty(c))) return false;
      if (isTotalRow(r) || isTitleRow(r)) return false;
      // تكرار سطر العناوين (جداول متعددة الصفحات)
      const rc = r.map(clean);
      const same = rc.filter((c, i) => c && c === header[i]).length;
      if (headerSet.length >= 2 && same >= Math.ceil(headerSet.length / 2)) return false;
      return true;
    });
    return { header, rows: data, headerIndex: bestIdx, score: bestScore, positional: false };
  }

  // 2) بلا عناوين: نأخذ سطور البيانات ونطابقها بترتيب حقول النموذج
  const dataRows = rows.filter((r) => r.some((c) => !isEmpty(c)) && !isTitleRow(r) && !isTotalRow(r));
  if (!dataRows.length) return { header: [], rows: [], headerIndex: -1, score: 0, positional: true };

  const width = Math.max(...dataRows.map((r) => {
    let last = -1; r.forEach((c, i) => { if (!isEmpty(c)) last = i; }); return last + 1;
  }));
  let firstCol = Math.min(...dataRows.map((r) => r.findIndex((c) => !isEmpty(c))).filter((i) => i >= 0));
  if (!isFinite(firstCol)) firstCol = 0;

  // عمود التسلسل (1، 2، 3 ...) يُتجاوز إذا لم يكن الحقل الأول رقمياً
  const firstFieldIsNumber = fields[0]?.type === 'number';
  const colVals = dataRows.map((r) => txt(r[firstCol]));
  const isSerial = !firstFieldIsNumber && colVals.length >= 2 &&
    colVals.every((v, i) => Number(v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) === i + 1);
  if (isSerial) firstCol += 1;

  const used = Math.max(0, width - firstCol);
  const header: string[] = new Array(width).fill('');
  for (let k = 0; k < Math.min(used, fields.length); k++) header[firstCol + k] = clean(fields[k].label);
  return { header, rows: dataRows, headerIndex: -1, score: Math.min(used, fields.length), positional: true };
}

/** تحويل أرقام عربية/فواصل آلاف عربية إلى رقم */
export function parseLooseNumber(v: any): number {
  if (typeof v === 'number') return v;
  const s = txt(v)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[٬,\s]/g, '')
    .replace(/٫/g, '.')
    .replace(/[%٪]/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}
