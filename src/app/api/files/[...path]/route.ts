import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

const SCANNER_ROOT = process.env.LOCAL_STORAGE_DIR || '/var/www/tansiq-storage/scanner';
const MAIL_ROOT = process.env.MAIL_STORAGE_DIR || '/var/www/tansiq-storage/mail';

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function hasUnsafeSegment(segments: string[]): boolean {
  return segments.some((seg) => {
    if (!seg || seg === '.' || seg === '..') return true;
    if (seg.includes('..') || seg.includes('/') || seg.includes('\\') || seg.includes('\0')) return true;
    return false;
  });
}

function resolveSafeFile(rootDir: string, relativeSegments: string[]): string | null {
  if (relativeSegments.length === 0) return null;
  const resolvedRoot = path.resolve(rootDir);
  const fullPath = path.resolve(resolvedRoot, ...relativeSegments);
  if (!fullPath.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
    return fullPath;
  }
  return null;
}

export async function GET(
  _req: NextRequest,
  context: { params: { path: string[] } }
) {
  try {
    const rawSegments = context.params?.path || [];
    if (!Array.isArray(rawSegments) || rawSegments.length === 0) {
      return NextResponse.json({ error: 'مسار غير صالح' }, { status: 400 });
    }

    const segments = rawSegments.map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });

    // حماية صارمة ضد Path Traversal
    if (hasUnsafeSegment(segments)) {
      return NextResponse.json({ error: 'وصول غير مصرح' }, { status: 403 });
    }

    let matchedFile: string | null = null;

    if (segments[0] === 'mail' && segments.length > 1) {
      // 1) البحث أولاً في مسار البريد الجديد /var/www/tansiq-storage/mail/...
      matchedFile = resolveSafeFile(MAIL_ROOT, segments.slice(1));
      // 2) توافق عكسي: إن كان الملف مرفوعاً سابقاً تحت /var/www/tansiq-storage/scanner/mail/...
      if (!matchedFile) {
        matchedFile = resolveSafeFile(SCANNER_ROOT, segments);
      }
    } else {
      // مسار السكنر والمرفقات القديمة بدون أي تغيير
      matchedFile = resolveSafeFile(SCANNER_ROOT, segments);
    }

    if (!matchedFile) {
      return NextResponse.json({ error: 'الملف غير موجود' }, { status: 404 });
    }

    const ext = path.extname(matchedFile).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const data = fs.readFileSync(matchedFile);

    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(data.length),
        'Content-Disposition': 'inline',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'تعذر قراءة الملف' }, { status: 500 });
  }
}
