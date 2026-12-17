import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

const ARCHIVE_ROOT = process.env.LOGISTICS_ARCHIVE_DIR || '/var/www/tansiq-archives/logistics';

export async function GET(req: NextRequest) {
  const rel = (req.nextUrl.searchParams.get('path') || '').trim();
  const download = req.nextUrl.searchParams.get('download') === '1';
  const displayName = (req.nextUrl.searchParams.get('name') || '').trim();

  // Strict allowlist: only main/, y2024/, old/ with safe ASCII filenames ending in .pdf
  if (!/^(main|y2024|old)\/[a-zA-Z0-9_-]+\.pdf$/.test(rel)) {
    return NextResponse.json({ error: 'مسار الملف غير صالح' }, { status: 400 });
  }

  const resolvedRoot = path.resolve(ARCHIVE_ROOT);
  const fullPath = path.resolve(resolvedRoot, rel);
  if (!fullPath.startsWith(resolvedRoot + path.sep)) {
    return NextResponse.json({ error: 'وصول غير مصرح به' }, { status: 403 });
  }

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: 'الملف غير موجود' }, { status: 404 });
  }

  const buf = fs.readFileSync(fullPath);
  const safeFileName = (displayName || path.basename(fullPath)).replace(/[\r\n"]/g, '');
  const encodedName = encodeURIComponent(safeFileName);
  const disposition = download
    ? `attachment; filename="document.pdf"; filename*=UTF-8''${encodedName}`
    : `inline; filename="document.pdf"; filename*=UTF-8''${encodedName}`;

  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(buf.length),
      'Content-Disposition': disposition,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
