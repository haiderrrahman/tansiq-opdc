import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

const STORAGE_ROOT = process.env.LOCAL_STORAGE_DIR || '/var/www/tansiq-storage/scanner';

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export async function GET(
  _req: NextRequest,
  context: { params: { path: string[] } }
) {
  try {
    const segments = context.params?.path || [];
    if (!Array.isArray(segments) || segments.length === 0) {
      return NextResponse.json({ error: 'مسار غير صالح' }, { status: 400 });
    }

    const joined = segments.join('/').replace(/\\/g, '/').replace(/\.\./g, '').replace(/^\/+/, '');
    const fullPath = path.resolve(STORAGE_ROOT, joined);
    const resolvedRoot = path.resolve(STORAGE_ROOT);

    if (!fullPath.startsWith(resolvedRoot + path.sep)) {
      return NextResponse.json({ error: 'وصول غير مصرح' }, { status: 403 });
    }

    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      return NextResponse.json({ error: 'الملف غير موجود' }, { status: 404 });
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const data = fs.readFileSync(fullPath);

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
