import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { Readable } from 'stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);
const ARCHIVE_ROOT = process.env.LOGISTICS_ARCHIVE_DIR || '/var/www/tansiq-archives/logistics';
const INDEX_PATH = path.join(ARCHIVE_ROOT, 'index.json');
const CACHE_ZIP = '/tmp/tansiq_logistics_archive_bundle.zip';
const CACHE_META = '/tmp/tansiq_logistics_archive_bundle.mtime';

let buildPromise: Promise<void> | null = null;

async function ensureBundleUpToDate(): Promise<void> {
  if (!fs.existsSync(ARCHIVE_ROOT)) {
    throw new Error('مجلد الأرشيف اللوجستي غير موجود على الخادم.');
  }
  const indexMtime = fs.existsSync(INDEX_PATH) ? String(fs.statSync(INDEX_PATH).mtimeMs) : '0';
  if (fs.existsSync(CACHE_ZIP) && fs.existsSync(CACHE_META)) {
    const savedMtime = fs.readFileSync(CACHE_META, 'utf8').trim();
    if (savedMtime === indexMtime) {
      return;
    }
  }

  if (buildPromise) {
    await buildPromise;
    return;
  }

  buildPromise = (async () => {
    const tmpZip = `${CACHE_ZIP}.tmp_${Date.now()}`;
    const pyScript = `
import os, sys, zipfile
root = sys.argv[1]
out_path = sys.argv[2]
allowed_dirs = ('main', 'y2024', 'old')
with zipfile.ZipFile(out_path, 'w', compression=zipfile.ZIP_STORED, allowZip64=True) as zf:
    idx = os.path.join(root, 'index.json')
    if os.path.isfile(idx):
        zf.write(idx, 'index.json')
    for sub in allowed_dirs:
        sub_dir = os.path.join(root, sub)
        if not os.path.isdir(sub_dir):
            continue
        for name in sorted(os.listdir(sub_dir)):
            if not name.lower().endswith('.pdf'):
                continue
            full = os.path.join(sub_dir, name)
            if os.path.isfile(full):
                zf.write(full, os.path.join('pdfs', sub, name))
`;
    try {
      await execFileAsync('python3', ['-c', pyScript, ARCHIVE_ROOT, tmpZip], {
        maxBuffer: 10 * 1024 * 1024,
        timeout: 180000,
      });
      fs.renameSync(tmpZip, CACHE_ZIP);
      fs.writeFileSync(CACHE_META, indexMtime, 'utf8');
    } catch (e) {
      try { if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip); } catch { /* */ }
      throw e;
    }
  })();

  try {
    await buildPromise;
  } finally {
    buildPromise = null;
  }
}

export async function GET() {
  try {
    await ensureBundleUpToDate();
    const stat = fs.statSync(CACHE_ZIP);
    const today = new Date().toISOString().slice(0, 10);
    const displayName = `أرشيف_PDF_اللوجستية_الكامل_${today}.zip`;
    const encoded = encodeURIComponent(displayName);

    const nodeStream = fs.createReadStream(CACHE_ZIP);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(stat.size),
        'Content-Disposition': `attachment; filename="logistics-archive-${today}.zip"; filename*=UTF-8''${encoded}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'تعذر تجهيز حزمة ملفات PDF للأرشيف اللوجستي' },
      { status: 500 }
    );
  }
}
