import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

const ARCHIVE_ROOT = process.env.LOGISTICS_ARCHIVE_DIR || '/var/www/tansiq-archives/logistics';
const INDEX_PATH = path.join(ARCHIVE_ROOT, 'index.json');

export interface LogisticsArchiveItem {
  id: string;
  type: 'incoming' | 'outgoing' | 'archive_2024' | 'archive_old' | 'unindexed';
  serial: string;
  committeeChair?: string;
  subject?: string;
  party?: string;
  bookNo?: string;
  bookDate?: string;
  prepDate?: string;
  author?: string;
  issuingDept?: string;
  referredTo?: string;
  year?: number;
  notes?: string;
  filePath?: string;
  fileName?: string;
}

interface IndexedRecord extends LogisticsArchiveItem {
  _haystack: string;
  _chairNorm: string;
  _bookNoNorm: string;
  _sortDate: number;
  _regDate: number;
  _bookNoNum: number;
  _sortOrder: number;
}

interface CachedIndex {
  mtimeMs: number;
  generatedAt: string;
  stats: Record<string, number>;
  uniquePdfCount: number;
  totalRecords: number;
  records: IndexedRecord[];
  committeeChairs: string[];
  years: number[];
}

let cached: CachedIndex | null = null;

function normArabic(raw: string): string {
  return String(raw || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىي]/g, 'ي')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseSortableDate(raw?: string, fallbackYear?: number): number {
  const maxYear = new Date().getFullYear() + 1;
  const s = String(raw || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();

  const makeScore = (y: number, m: number, d: number) => {
    if (y < 2000 || y > maxYear) return 0;
    const mm = Math.min(12, Math.max(1, m));
    const dd = Math.min(31, Math.max(1, d));
    return y * 10000 + mm * 100 + dd;
  };

  // DD/MM/YYYY or D/M/YYYY
  const m1 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})$/);
  if (m1) return makeScore(Number(m1[3]), Number(m1[2]), Number(m1[1]));

  // YYYY-MM-DD or YYYY/MM/DD
  const m2 = s.match(/^(20\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m2) return makeScore(Number(m2[1]), Number(m2[2]), Number(m2[3]));

  // Fallback to year only
  if (fallbackYear && fallbackYear >= 2000 && fallbackYear <= maxYear) {
    return fallbackYear * 10000;
  }
  return 0;
}

function extractInsertionOrder(r: LogisticsArchiveItem, fallbackIdx: number): number {
  // الترتيب حسب أحدث رقم ملف أو تسلسل إضافة
  const mFile = String(r.filePath || '').match(/main_(\d+)\.pdf$/);
  if (mFile) return 1_000_000 + Number(mFile[1]);
  const mId = String(r.id || '').match(/^(?:in|out)_(\d+)$/);
  if (mId) return 500_000 + Number(mId[1]);
  const serialNum = Number(String(r.serial || '').replace(/[^0-9]/g, ''));
  if (Number.isFinite(serialNum) && serialNum > 0) return serialNum;
  return fallbackIdx;
}

function loadIndex(): CachedIndex | null {
  try {
    if (!fs.existsSync(INDEX_PATH)) return null;
    const st = fs.statSync(INDEX_PATH);
    if (cached && cached.mtimeMs === st.mtimeMs) return cached;

    const raw = fs.readFileSync(INDEX_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    const chairSet = new Set<string>();
    const yearSet = new Set<number>();
    const maxValidYear = new Date().getFullYear() + 1;

    const records: IndexedRecord[] = (parsed.records || []).map((r: LogisticsArchiveItem, idx: number) => {
      if (r.committeeChair && r.committeeChair.trim()) chairSet.add(r.committeeChair.trim());
      if (r.year && r.year >= 2018 && r.year <= maxValidYear) yearSet.add(r.year);
      const hay = normArabic([
        r.bookNo,
        r.committeeChair,
        r.subject,
        r.party,
        r.bookDate,
        r.referredTo,
        r.author,
        r.issuingDept,
        r.notes,
        r.fileName,
        r.serial,
      ].filter(Boolean).join(' '));
      const receiptMatch = String(r.notes || '').match(/(\d{1,2}[\/\-]\d{1,2}[\/\-]20\d{2}|20\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2})/);
      const receiptSortDate = receiptMatch ? parseSortableDate(receiptMatch[1]) : 0;
      const baseSortDate = parseSortableDate(r.bookDate, r.year) || parseSortableDate(r.prepDate, r.year);
      const sortDate = Math.max(baseSortDate, receiptSortDate);
      const regDate = receiptSortDate || parseSortableDate(r.prepDate, r.year) || baseSortDate;
      const bookNoDigits = String(r.bookNo || '')
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .match(/\d+/);
      const bookNoNum = bookNoDigits ? Number(bookNoDigits[0]) : 0;
      return {
        ...r,
        _haystack: hay,
        _chairNorm: normArabic(r.committeeChair || ''),
        _bookNoNorm: normArabic(r.bookNo || ''),
        _sortDate: sortDate,
        _regDate: regDate,
        _bookNoNum: bookNoNum,
        _sortOrder: extractInsertionOrder(r, idx),
      };
    });

    // ترتيب البريد الوارد والصادر حسب أحدث تاريخ أولاً، ثم الأحدث إضافةً عند تساوي التاريخ
    records.sort((a, b) => {
      if (b._sortDate !== a._sortDate) return b._sortDate - a._sortDate;
      return b._sortOrder - a._sortOrder;
    });

    cached = {
      mtimeMs: st.mtimeMs,
      generatedAt: parsed.generatedAt || '',
      stats: parsed.stats || {},
      uniquePdfCount: parsed.uniquePdfCount || 0,
      totalRecords: records.length,
      records,
      committeeChairs: Array.from(chairSet).sort((a, b) => a.localeCompare(b, 'ar')),
      years: Array.from(yearSet).sort((a, b) => b - a),
    };
    return cached;
  } catch (err) {
    console.error('[logistics-archive-search] failed to load index:', err);
    return null;
  }
}

export async function GET(req: NextRequest) {
  const idx = loadIndex();
  if (!idx) {
    return NextResponse.json({
      ok: true,
      ready: false,
      total: 0,
      items: [],
      stats: {},
      years: [],
      committeeChairs: [],
    });
  }

  const sp = req.nextUrl.searchParams;

  // بحث دفعي سريع بأرقام الكتب لربط أرقام الأوامر الإدارية بمرفقات البريد الوارد والصادر تلقائياً
  const bookNosParam = (sp.get('bookNos') || '').trim();
  if (bookNosParam) {
    const requested = Array.from(
      new Set(
        bookNosParam
          .split(',')
          .map((s) => normArabic(s).replace(/^0+(?=\d)/, ''))
          .filter((s) => s.length >= 1 && s !== 'بلا')
      )
    ).slice(0, 600);
    const reqSet = new Set(requested);
    const priority: Record<string, number> = {
      incoming: 1,
      outgoing: 2,
      archive_2024: 3,
      archive_old: 4,
      unindexed: 5,
    };
    const matches: Record<string, LogisticsArchiveItem> = {};
    for (let i = 0; i < idx.records.length; i++) {
      const r = idx.records[i];
      if (!r.filePath || !r._bookNoNorm) continue;
      const key = r._bookNoNorm.replace(/^0+(?=\d)/, '');
      if (!reqSet.has(key)) continue;
      const existing = matches[key];
      if (!existing || (priority[r.type] || 9) < (priority[existing.type] || 9)) {
        const { _haystack, _chairNorm, _bookNoNorm, _sortDate, _regDate, _bookNoNum, _sortOrder, ...clean } = r;
        matches[key] = clean;
      }
    }
    return NextResponse.json({ ok: true, ready: true, matches });
  }

  const type = (sp.get('type') || 'all').trim();
  const q = normArabic(sp.get('q') || '');
  const chair = normArabic(sp.get('chair') || '');
  const bookNo = normArabic(sp.get('bookNo') || '');
  const yearParam = Number(sp.get('year') || 0);
  const dateFrom = (sp.get('dateFrom') || '').trim();
  const dateTo = (sp.get('dateTo') || '').trim();
  const onlyWithChair = sp.get('onlyWithChair') === '1';
  const onlyWithPdf = sp.get('onlyWithPdf') === '1';
  const sortBy = (sp.get('sortBy') || 'date').trim();
  const sortDir = sp.get('sortDir') === 'asc' ? 'asc' : 'desc';
  const page = Math.max(1, Number(sp.get('page') || 1));
  const limit = Math.min(200, Math.max(10, Number(sp.get('limit') || 50)));

  const toIsoDate = (raw?: string) => {
    const s = String(raw || '').trim();
    const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return '';
  };

  const tokens = q ? q.split(' ').filter(Boolean) : [];
  const tokenMatches = (hay: string, tok: string) => {
    if (hay.includes(tok)) return true;
    if (tok.startsWith('ال') && tok.length >= 4 && hay.includes(tok.slice(2))) return true;
    return false;
  };

  const matched: IndexedRecord[] = [];
  for (let i = 0; i < idx.records.length; i++) {
    const r = idx.records[i];
    if (type !== 'all' && r.type !== type) continue;
    if (yearParam > 0 && r.year !== yearParam) continue;
    if (dateFrom || dateTo) {
      const iso = toIsoDate(r.bookDate);
      if (!iso) continue;
      if (dateFrom && iso < dateFrom) continue;
      if (dateTo && iso > dateTo) continue;
    }
    if (onlyWithChair && !r._chairNorm) continue;
    if (onlyWithPdf && !r.filePath) continue;
    if (chair && !r._chairNorm.includes(chair)) continue;
    if (bookNo && r._bookNoNorm !== bookNo && !r._bookNoNorm.includes(bookNo)) continue;
    if (tokens.length > 0) {
      let allMatch = true;
      for (let t = 0; t < tokens.length; t++) {
        if (!tokenMatches(r._haystack, tokens[t])) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) continue;
    }
    matched.push(r);
  }

  // تطبيق الترتيب حسب الطلب (الافتراضي date + desc محفوظ مسبقاً في idx.records بدون كلفة إضافية)
  if (sortBy !== 'date' || sortDir !== 'desc') {
    const dir = sortDir === 'asc' ? 1 : -1;
    matched.sort((a, b) => {
      let av = a._sortDate;
      let bv = b._sortDate;
      if (sortBy === 'regDate') {
        av = a._regDate;
        bv = b._regDate;
      } else if (sortBy === 'bookNo') {
        av = a._bookNoNum;
        bv = b._bookNoNum;
      }
      // السجلات الفارغة تبقى في النهاية دائماً عند الترتيب التصاعدي حتى لا تظهر الفراغات أولاً
      if (av === 0 && bv !== 0) return 1;
      if (bv === 0 && av !== 0) return -1;
      if (av !== bv) return (av - bv) * dir;
      return (a._sortOrder - b._sortOrder) * dir;
    });
  }

  const total = matched.length;
  const start = (page - 1) * limit;
  const items: LogisticsArchiveItem[] = matched.slice(start, start + limit).map((r) => {
    const { _haystack, _chairNorm, _bookNoNorm, _sortDate, _regDate, _bookNoNum, _sortOrder, ...clean } = r;
    return clean;
  });

  return NextResponse.json({
    ok: true,
    ready: true,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    stats: idx.stats,
    totalRecords: idx.totalRecords,
    uniquePdfCount: idx.uniquePdfCount,
    years: idx.years,
    items,
  });
}

/* ───────────────────────────────────────────────────────────────────────────
   مطابقة ذكية ومدقّقة لأوامر اللجان التحقيقية (رقم الأمر + رئيس اللجنة + أوليات الموضوع + التاريخ)
   ─────────────────────────────────────────────────────────────────────────── */

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'على', 'الى', 'إلى', 'عن', 'مع', 'او', 'أو', 'ان', 'أن', 'لا', 'ما',
  'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'الذين', 'حول', 'بشأن', 'بشان', 'بخصوص',
  'لجنة', 'لجنه', 'تحقيقية', 'تحقيقيه', 'تشكيل', 'امر', 'أمر', 'اداري', 'إداري',
  'كتاب', 'الكتاب', 'رقم', 'العدد', 'ذات', 'بتاريخ', 'تاريخ', 'بموجب', 'استنادا', 'استناداً',
  'للوقوف', 'اسباب', 'أسباب', 'موضوع', 'الموضوع', 'شركة', 'شركه', 'قسم', 'شعبة', 'شعبه',
  'هيئة', 'هيأه', 'هياه', 'دائرة', 'دائره', 'فرع', 'توزيع', 'المنتجات', 'النفطية', 'النفطيه',
  'جاء', 'بمطالعة', 'بمطالعه', 'قرار', 'مجلس', 'ادارة', 'إدارة', 'لغرض', 'وحسب', 'عدم',
]);

function extractSubjectTokens(text: string): string[] {
  const cleaned = normArabic(text).replace(/[^\u0621-\u064A0-9\s]/g, ' ');
  const parts = cleaned.split(/\s+/).filter((w) => w.length >= 3 && !ARABIC_STOPWORDS.has(w) && !/^\d+$/.test(w));
  return Array.from(new Set(parts)).slice(0, 18);
}

function extractChairTokens(chair: string): string[] {
  const cleaned = normArabic(chair).replace(/[^\u0621-\u064A\s]/g, ' ');
  const ignore = new Set(['رئيس', 'اللجنة', 'اللجنه', 'السيد', 'السيدة', 'السيده', 'المهندس', 'الدكتور', 'دكتور', 'مهندس', 'قانوني', 'اقدم', 'مدير', 'عضو', 'ملاحظ']);
  const parts = cleaned.split(/\s+/).filter((w) => w.length >= 2 && !ignore.has(w));
  return parts.slice(0, 4);
}

function extractYearFromDateStr(raw?: string): number {
  const s = normArabic(raw || '');
  if (!s) return 0;
  const m4 = s.match(/(20[12]\d)/);
  if (m4) return Number(m4[1]);
  const m2 = s.match(/^\d{1,2}[\/\-]\d{1,2}[\/\-](\d{2})$/);
  if (m2) return 2000 + Number(m2[1]);
  return 0;
}

function parseDmyTuple(raw?: string): [number, number, number] | null {
  const s = normArabic(raw || '');
  if (!s) return null;
  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return [y, Number(m[2]), Number(m[1])];
  }
  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

function bookNoCoreMatches(recordBookNoNorm: string, targetCore: string): boolean {
  if (!recordBookNoNorm || !targetCore) return false;
  const rCore = recordBookNoNorm.replace(/^0+(?=\d)/, '');
  if (rCore === targetCore) return true;
  const segs = recordBookNoNorm.split(/[\/\-\\\s]+/).map((s) => s.replace(/^0+(?=\d)/, ''));
  return segs.includes(targetCore);
}

interface SmartMatchQueryItem {
  id: string;
  orderNo?: string;
  orderDate?: string;
  chair?: string;
  subject?: string;
  referralNo?: string;
}

export async function POST(req: NextRequest) {
  const idx = loadIndex();
  if (!idx) {
    return NextResponse.json({ ok: true, ready: false, matches: {} });
  }

  let body: any = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const queries: SmartMatchQueryItem[] = Array.isArray(body?.items) ? body.items.slice(0, 500) : [];
  if (queries.length === 0) {
    return NextResponse.json({ ok: true, ready: true, matches: {} });
  }

  // فهرس سريع برقم الكتاب لتسريع البحث
  const byBookNo = new Map<string, IndexedRecord[]>();
  for (let i = 0; i < idx.records.length; i++) {
    const r = idx.records[i];
    if (!r.filePath || !r._bookNoNorm) continue;
    const keys = new Set<string>([
      r._bookNoNorm.replace(/^0+(?=\d)/, ''),
      ...r._bookNoNorm.split(/[\/\-\\\s]+/).map((s) => s.replace(/^0+(?=\d)/, '')),
    ]);
    keys.forEach((k) => {
      if (!k || k === 'بلا') return;
      const arr = byBookNo.get(k);
      if (arr) arr.push(r);
      else byBookNo.set(k, [r]);
    });
  }

  const matches: Record<string, LogisticsArchiveItem & { matchScore: number; verifiedBy: string[] }> = {};

  for (const qItem of queries) {
    if (!qItem?.id) continue;
    const targetCore = normArabic(qItem.orderNo || '').replace(/^0+(?=\d)/, '');
    const chairTokens = extractChairTokens(qItem.chair || '');
    const subjectTokens = extractSubjectTokens(qItem.subject || '');
    const refCore = normArabic(qItem.referralNo || '').replace(/^0+(?=\d)/, '');
    const targetYear = extractYearFromDateStr(qItem.orderDate);
    const targetDmy = parseDmyTuple(qItem.orderDate);

    // 1) المرشحون المطابقون لرقم الأمر
    let candidates: IndexedRecord[] = targetCore ? (byBookNo.get(targetCore) || []) : [];

    // 2) إذا لم نجد برقم الأمر وكان لدينا اسم رئيس لجنة واضح، نبحث بالاسم + أوليات الموضوع
    if (candidates.length === 0 && chairTokens.length >= 2) {
      const firstTwo = `${chairTokens[0]} ${chairTokens[1]}`;
      candidates = idx.records.filter((r) => r.filePath && (r._chairNorm.includes(firstTwo) || r._haystack.includes(firstTwo)));
    }

    if (candidates.length === 0) continue;

    let best: (IndexedRecord & { _score: number; _verified: string[] }) | null = null;

    for (const r of candidates) {
      let score = 0;
      const verified: string[] = [];

      const hasBookNo = Boolean(targetCore && bookNoCoreMatches(r._bookNoNorm, targetCore));
      if (hasBookNo) {
        score += 60;
        verified.push('رقم الأمر');
      }

      // تدقيق اسم رئيس اللجنة
      if (chairTokens.length >= 2) {
        const hitCount = chairTokens.filter((t) => r._chairNorm.includes(t) || r._haystack.includes(t)).length;
        if (hitCount >= 2) {
          score += 40 + Math.min(10, (hitCount - 2) * 5);
          verified.push('رئيس اللجنة');
        }
      }

      // تدقيق رقم كتاب الإحالة
      if (refCore && refCore.length >= 2 && r._haystack.includes(refCore)) {
        score += 25;
        verified.push('رقم الإحالة');
      }

      // تدقيق أوليات الموضوع
      if (subjectTokens.length > 0) {
        let subjHits = 0;
        for (const tok of subjectTokens) {
          if (r._haystack.includes(tok) || (tok.startsWith('ال') && tok.length >= 4 && r._haystack.includes(tok.slice(2)))) {
            subjHits++;
          }
        }
        if (subjHits >= 2) {
          score += Math.min(35, subjHits * 7);
          verified.push('أوليات الموضوع');
        } else if (subjHits === 1) {
          score += 5;
        }
      }

      // تدقيق التاريخ والسنة
      const recYear = r.year || extractYearFromDateStr(r.bookDate);
      const recDmy = parseDmyTuple(r.bookDate);
      if (targetDmy && recDmy && targetDmy[0] === recDmy[0] && targetDmy[1] === recDmy[1] && targetDmy[2] === recDmy[2]) {
        score += 22;
        verified.push('التاريخ');
      } else if (targetYear > 0 && recYear > 0) {
        if (targetYear === recYear) {
          score += 12;
          verified.push('السنة');
        } else if (Math.abs(targetYear - recYear) >= 1) {
          score -= 30; // سنة مختلفة — عقوبة قوية لتجنّب ربط كتاب من سنة أخرى بنفس الرقم
        }
      }

      // تفضيل البريد الوارد كما طلب المستخدم
      if (r.type === 'incoming') score += 5;
      else if (r.type === 'outgoing') score += 2;

      // حد القبول:
      // - إذا تطابق رقم الأمر: يكفي >= 55 (أي نفس السنة أو وجود تأكيد إضافي) — وإذا وُجدت عدة كتب بنفس الرقم فالأعلى نقاطاً يفوز
      // - إذا لم يتطابق رقم الأمر: يشترط وجود اسم رئيس اللجنة + أوليات الموضوع/الإحالة (>= 70)
      const accepted = hasBookNo ? score >= 50 : score >= 70 && verified.includes('رئيس اللجنة');
      if (!accepted) continue;

      if (!best || score > best._score) {
        best = { ...r, _score: score, _verified: verified };
      }
    }

    if (best) {
      const { _haystack, _chairNorm, _bookNoNorm, _sortDate, _regDate, _bookNoNum, _sortOrder, _score, _verified, ...clean } = best;
      matches[qItem.id] = {
        ...clean,
        matchScore: _score,
        verifiedBy: _verified,
      };
    }
  }

  return NextResponse.json({ ok: true, ready: true, matches });
}
