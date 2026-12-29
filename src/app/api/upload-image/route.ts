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

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM';

async function verifyUploaderUid(req: NextRequest, token: string): Promise<string | null> {
  const mwUid = req.headers.get('x-opdc-uid') || '';
  if (mwUid) return mwUid;
  if (hasAdminCredentials()) {
    try {
      const decoded = await getAdminAuth().verifyIdToken(token);
      if (decoded?.uid) {
        const adminDb = getAdminDb();
        const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get().catch(() => null);
        if (userDoc?.exists && userDoc.data()?.isActive === false) return null;
        return decoded.uid;
      }
    } catch {}
  }
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    });
    if (r.ok) {
      const j = await r.json().catch(() => null);
      const u = j?.users?.[0];
      if (u?.localId && u?.disabled !== true) return String(u.localId);
    }
  } catch {}
  return null;
}

export async function POST(req: NextRequest) {
  try {
    // 1. Verify Authorization Bearer token for any authenticated employee
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'غير مصرح: يجب تسجيل الدخول' }, { status: 401 });
    }

    const uploaderUid = await verifyUploaderUid(req, token);
    if (!uploaderUid) {
      return NextResponse.json({ error: 'غير مصرح: انتهت الجلسة — حدّث الصفحة وأعد المحاولة' }, { status: 401 });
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

    // 3. Validate base64 & MIME type (supports jsPDF ;filename=... parameter)
    const mimeMatch = base64.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+)(?:;[^;,]+)*;base64,/);
    const contentType = mimeMatch ? mimeMatch[1].toLowerCase() : 'application/pdf';

    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      return NextResponse.json({ error: 'نوع الملف غير مدعوم (يسمح فقط بالصور و PDF)' }, { status: 400 });
    }

    const base64Data = base64.replace(/^data:[^,]+;base64,/, '');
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
