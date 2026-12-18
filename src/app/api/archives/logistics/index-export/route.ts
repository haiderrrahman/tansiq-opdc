import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ARCHIVE_ROOT = process.env.LOGISTICS_ARCHIVE_DIR || '/var/www/tansiq-archives/logistics';
const INDEX_PATH = path.join(ARCHIVE_ROOT, 'index.json');

export async function GET() {
  try {
    if (!fs.existsSync(INDEX_PATH)) {
      return NextResponse.json({ records: [], totalRecords: 0 });
    }
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const records = Array.isArray(parsed?.records) ? parsed.records : [];
    return NextResponse.json({
      generatedAt: parsed?.generatedAt || null,
      totalRecords: records.length,
      uniquePdfCount: parsed?.uniquePdfCount || 0,
      records,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'تعذر قراءة فهرس الأرشيف اللوجستي' },
      { status: 500 }
    );
  }
}
