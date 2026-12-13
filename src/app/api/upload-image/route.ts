import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getAdminAuth, getAdminDb, getAdminStorage, hasAdminCredentials } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

const STORAGE_ROOT = process.env.LOCAL_STORAGE_DIR || '/var/www/tansiq-storage/scanner';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(req: NextRequest) {
  try {
    // 1. Verify Authorization Bearer token
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ error: 'غير مصرح: يجب تسجيل الدخول' }, { status: 401 });
    }

    let uploaderUid = 'verified_user';
    if (hasAdminCredentials()) {
      const adminAuth = getAdminAuth();
      const adminDb = getAdminDb();
      const decoded = await adminAuth.verifyIdToken(token);
      uploaderUid = decoded.uid;
      const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
      if (!userDoc.exists || userDoc.data()?.isActive === false) {
        return NextResponse.json({ error: 'الحساب غير مفعّل أو غير موجود' }, { status: 403 });
      }
    } else {
      // على خادم DigitalOcean: نعتمد ترويسة التحقق الموقّعة من middleware.ts (x-opdc-uid)
      const verifiedUid = req.headers.get('x-opdc-uid') || '';
      if (!verifiedUid) {
        return NextResponse.json({ error: 'غير مصرح: جلسة غير صالحة' }, { status: 401 });
      }
      uploaderUid = verifiedUid;
    }

    const { base64, path: reqPath } = await req.json();

    if (!base64 || !reqPath || typeof reqPath !== 'string') {
      return NextResponse.json({ error: 'البيانات غير مكتملة' }, { status: 400 });
    }

    // 2. Path sanitization to prevent directory traversal
    const cleanPath = reqPath.replace(/\\/g, '/').replace(/\.\./g, '').replace(/^\/+/, '');
    if (!cleanPath || cleanPath.includes('..')) {
      return NextResponse.json({ error: 'مسار الملف غير صالح' }, { status: 400 });
    }

    // 3. Validate base64 & MIME type
    const mimeMatch = base64.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,/);
    const contentType = mimeMatch ? mimeMatch[1].toLowerCase() : 'application/pdf';

    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      return NextResponse.json({ error: 'نوع الملف غير مدعوم (يسمح فقط بالصور و PDF)' }, { status: 400 });
    }

    const base64Data = base64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: 'حجم الملف يتجاوز الحد المسموح (15 ميجابايت)' }, { status: 400 });
    }

    // 4. الحفظ المباشر على قرص السيرفر الخاص (DigitalOcean 50 GB SSD) إن كان متاحاً — لتوفير مساحة Firebase Storage و Firestore بالكامل
    if (fs.existsSync(STORAGE_ROOT)) {
      const targetFull = path.resolve(STORAGE_ROOT, cleanPath);
      const resolvedRoot = path.resolve(STORAGE_ROOT);
      if (!targetFull.startsWith(resolvedRoot + path.sep)) {
        return NextResponse.json({ error: 'مسار الملف غير صالح' }, { status: 400 });
      }
      fs.mkdirSync(path.dirname(targetFull), { recursive: true });
      fs.writeFileSync(targetFull, buffer);
      const publicUrl = `/api/files/${cleanPath.split('/').map(encodeURIComponent).join('/')}`;
      return NextResponse.json({ url: publicUrl, storage: 'vps_ssd', sizeBytes: buffer.length }, { status: 200 });
    }

    // 5. احتياط: Firebase Storage في بيئات أخرى
    const bucket = getAdminStorage().bucket();
    const file = bucket.file(cleanPath);

    await file.save(buffer, {
      metadata: {
        contentType,
        metadata: {
          uploadedBy: uploaderUid,
          uploadedAt: new Date().toISOString(),
        }
      },
    });

    const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media`;
    return NextResponse.json({ url: publicUrl, storage: 'firebase', sizeBytes: buffer.length }, { status: 200 });

  } catch (error: any) {
    console.error('Error in secure upload-image API:', error);
    return NextResponse.json({ error: error.message || 'حدث خطأ أثناء رفع الملف' }, { status: 500 });
  }
}
