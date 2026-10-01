import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb, getAdminStorage } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(req: NextRequest) {
  try {
    // 1. Verify Authorization Bearer token
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ error: 'غير مصرح: يجب تسجيل الدخول' }, { status: 401 });
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const decoded = await adminAuth.verifyIdToken(token);

    // 2. Verify user is active
    const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
    if (!userDoc.exists || userDoc.data()?.isActive === false) {
      return NextResponse.json({ error: 'الحساب غير مفعّل أو غير موجود' }, { status: 403 });
    }

    const { base64, path } = await req.json();

    if (!base64 || !path || typeof path !== 'string') {
      return NextResponse.json({ error: 'البيانات غير مكتملة' }, { status: 400 });
    }

    // 3. Path sanitization to prevent directory traversal
    const cleanPath = path.replace(/\\/g, '/').replace(/\.\./g, '').replace(/^\/+/, '');
    if (!cleanPath || cleanPath.includes('..')) {
      return NextResponse.json({ error: 'مسار الملف غير صالح' }, { status: 400 });
    }

    // 4. Validate base64 & MIME type
    const mimeMatch = base64.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,/);
    const contentType = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg';

    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      return NextResponse.json({ error: 'نوع الملف غير مدعوم (يسمح فقط بالصور و PDF)' }, { status: 400 });
    }

    const base64Data = base64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: 'حجم الملف يتجاوز الحد المسموح (8 ميجابايت)' }, { status: 400 });
    }

    const bucket = getAdminStorage().bucket();
    const file = bucket.file(cleanPath);

    await file.save(buffer, {
      metadata: {
        contentType,
        metadata: {
          uploadedBy: decoded.uid,
          uploadedAt: new Date().toISOString(),
        }
      },
    });

    const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media`;
    return NextResponse.json({ url: publicUrl }, { status: 200 });

  } catch (error: any) {
    console.error('Error in secure upload-image API:', error);
    return NextResponse.json({ error: error.message || 'حدث خطأ أثناء رفع الملف' }, { status: 500 });
  }
}
