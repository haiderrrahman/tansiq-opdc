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

function loadIndex(): CachedIndex | null {
  try {
    if (!fs.existsSync(INDEX_PATH)) return null;
    const st = fs.statSync(INDEX_PATH);
    if (cached && cached.mtimeMs === st.mtimeMs) return cached;

    const raw = fs.readFileSync(INDEX_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    const chairSet = new Set<string>();
    const yearSet = new Set<number>();

    const records: IndexedRecord[] = (parsed.records || []).map((r: LogisticsArchiveItem) => {
      if (r.committeeChair && r.committeeChair.trim()) chairSet.add(r.committeeChair.trim());
      if (r.year && r.year >= 2018) yearSet.add(r.year);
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
      return {
        ...r,
        _haystack: hay,
        _chairNorm: normArabic(r.committeeChair || ''),
        _bookNoNorm: normArabic(r.bookNo || ''),
      };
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
        const { _haystack, _chairNorm, _bookNoNorm, ...clean } = r;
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

  const filtered: LogisticsArchiveItem[] = [];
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
    const { _haystack, _chairNorm, _bookNoNorm, ...clean } = r;
    filtered.push(clean);
  }

  const total = filtered.length;
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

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
