import { NextRequest, NextResponse } from 'next/server';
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
const ALLOWED_DIRS = ['main', 'y2024', 'old'] as const;

let buildPromise: Promise<void> | null = null;

interface ArchivePdfStat {
  relPath: string;
  size: number;
  mtimeMs: number;
}

function scanArchivePdfs(sinceMs = 0): {
  totalFiles: number;
  totalBytes: number;
  newFiles: number;
  newBytes: number;
  matched: ArchivePdfStat[];
} {
  let totalFiles = 0;
  let totalBytes = 0;
  let newFiles = 0;
  let newBytes = 0;
  const matched: ArchivePdfStat[] = [];
  const threshold = sinceMs > 0 ? sinceMs - 60_000 : 0;

  if (!fs.existsSync(ARCHIVE_ROOT)) {
    return { totalFiles: 0, totalBytes: 0, newFiles: 0, newBytes: 0, matched: [] };
  }

  for (const sub of ALLOWED_DIRS) {
    const subDir = path.join(ARCHIVE_ROOT, sub);
    if (!fs.existsSync(subDir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(subDir);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (!name.toLowerCase().endsWith('.pdf')) continue;
      const full = path.join(subDir, name);
      try {
        const st = fs.statSync(full);
        if (!st.isFile()) continue;
        totalFiles++;
        totalBytes += st.size;
        if (threshold === 0 || st.mtimeMs >= threshold) {
          newFiles++;
          newBytes += st.size;
          if (threshold > 0 && matched.length < 2000) {
            matched.push({
              relPath: `${sub}/${name}`,
              size: st.size,
              mtimeMs: Math.round(st.mtimeMs),
            });
          }
        }
      } catch {
        /* ignore unreadable file */
      }
    }
  }

  return { totalFiles, totalBytes, newFiles, newBytes, matched };
}

async function ensureFullBundleUpToDate(): Promise<void> {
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

async function buildIncrementalZip(sinceMs: number): Promise<string> {
  if (!fs.existsSync(ARCHIVE_ROOT)) {
    throw new Error('مجلد الأرشيف اللوجستي غير موجود على الخادم.');
  }
  const tmpZip = `/tmp/tansiq_logistics_inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.zip`;
  const thresholdSec = Math.max(0, (sinceMs - 60_000) / 1000);
  const pyScript = `
import os, sys, zipfile
root = sys.argv[1]
out_path = sys.argv[2]
threshold_sec = float(sys.argv[3])
allowed_dirs = ('main', 'y2024', 'old')
count = 0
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
            if os.path.isfile(full) and os.path.getmtime(full) >= threshold_sec:
                zf.write(full, os.path.join('pdfs', sub, name))
                count += 1
print(count)
`;
  try {
    await execFileAsync('python3', ['-c', pyScript, ARCHIVE_ROOT, tmpZip, String(thresholdSec)], {
      maxBuffer: 10 * 1024 * 1024,
      timeout: 180000,
    });
    return tmpZip;
  } catch (e) {
    try { if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip); } catch { /* */ }
    throw e;
  }
}

export async function GET(req: NextRequest) {
  try {
    const sinceParam = req.nextUrl.searchParams.get('since');
    const checkOnly = req.nextUrl.searchParams.get('check') === '1';
    const sinceMs = sinceParam ? Number(sinceParam) : 0;

    if (checkOnly) {
      const info = scanArchivePdfs(Number.isFinite(sinceMs) && sinceMs > 0 ? sinceMs : 0);
      return NextResponse.json({
        totalFiles: info.totalFiles,
        totalBytes: info.totalBytes,
        newFiles: info.newFiles,
        newBytes: info.newBytes,
        sinceMs: Number.isFinite(sinceMs) && sinceMs > 0 ? sinceMs : 0,
        files: info.matched,
      });
    }

    const today = new Date().toISOString().slice(0, 10);

    // وضع التحديث الإضافي (ملفات PDF الجديدة فقط منذ آخر نسخة)
    if (Number.isFinite(sinceMs) && sinceMs > 0) {
      const incZip = await buildIncrementalZip(sinceMs);
      const stat = fs.statSync(incZip);
      const displayName = `تحديث_أرشيف_PDF_اللوجستية_${today}.zip`;
      const encoded = encodeURIComponent(displayName);

      const nodeStream = fs.createReadStream(incZip);
      nodeStream.on('close', () => {
        try { if (fs.existsSync(incZip)) fs.unlinkSync(incZip); } catch { /* */ }
      });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      return new NextResponse(webStream, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Length': String(stat.size),
          'Content-Disposition': `attachment; filename="logistics-archive-update-${today}.zip"; filename*=UTF-8''${encoded}`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // وضع النسخة الكاملة (أول مرة)
    await ensureFullBundleUpToDate();
    const stat = fs.statSync(CACHE_ZIP);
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
