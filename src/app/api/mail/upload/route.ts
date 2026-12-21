import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

const MAIL_STORAGE_ROOT = process.env.MAIL_STORAGE_DIR || '/var/www/tansiq-storage/mail';
const FALLBACK_SCANNER_ROOT = process.env.LOCAL_STORAGE_DIR || '/var/www/tansiq-storage/scanner';

const ALLOWED_CATEGORIES = new Set(['incoming', 'outgoing', 'attachments']);

const EXT_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(req: NextRequest) {
  try {
    // 1. التحقق من الهوية عبر Bearer Token (Firebase Admin أو ترويسة middleware الموقّعة)
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ ok: false, error: 'غير مصرح: يجب تسجيل الدخول' }, { status: 401 });
    }

    let uploaderUid = 'verified_user';
    if (hasAdminCredentials()) {
      const adminAuth = getAdminAuth();
      const adminDb = getAdminDb();
      const decoded = await adminAuth.verifyIdToken(token);
      uploaderUid = decoded.uid;
      const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
      if (!userDoc.exists || userDoc.data()?.isActive === false) {
        return NextResponse.json({ ok: false, error: 'الحساب غير مفعّل أو غير موجود' }, { status: 403 });
      }
    } else {
      const verifiedUid = req.headers.get('x-opdc-uid') || '';
      if (!verifiedUid) {
        return NextResponse.json({ ok: false, error: 'غير مصرح: جلسة غير صالحة' }, { status: 401 });
      }
      uploaderUid = verifiedUid;
    }

    const body = await req.json().catch(() => null);
    const base64: string = typeof body?.base64 === 'string' ? body.base64 : '';
    const rawCategory: string = typeof body?.category === 'string' ? body.category.trim().toLowerCase() : 'attachments';
    const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'attachments';
    const rawYear = Number(body?.year);
    const year = Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100
      ? rawYear
      : new Date().getFullYear();

    if (!base64) {
      return NextResponse.json({ ok: false, error: 'محتوى الملف مفقود' }, { status: 400 });
    }

    // 2. التحقق من نوع الملف وحجمه
    const mimeMatch = base64.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,/);
    const contentType = mimeMatch ? mimeMatch[1].toLowerCase() : 'application/pdf';
    const ext = EXT_BY_MIME[contentType];
    if (!ext) {
      return NextResponse.json(
        { ok: false, error: 'نوع الملف غير مدعوم (يُسمح فقط بملفات PDF والصور JPG/PNG/WebP)' },
        { status: 400 }
      );
    }

    const base64Data = base64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length === 0) {
      return NextResponse.json({ ok: false, error: 'الملف فارغ' }, { status: 400 });
    }
    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ ok: false, error: 'حجم الملف يتجاوز الحد المسموح (15 ميجابايت)' }, { status: 400 });
    }

    // 3. حساب بصمة SHA-256 للملف
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    // 4. تحديد المسار الآمن على VPS: /var/www/tansiq-storage/mail/{YEAR}/{category}/{file}
    const safeFileName = `${Date.now()}_${sha256.slice(0, 10)}${ext}`;
    const relPath = `${year}/${category}/${safeFileName}`;

    // التأكد من وجود مجلد التخزين على السيرفر (أو إنشائه إن كان المجلد الأب موجوداً)
    const parentStorageDir = path.dirname(MAIL_STORAGE_ROOT);
    const canWriteToMailRoot = fs.existsSync(MAIL_STORAGE_ROOT) || fs.existsSync(parentStorageDir);

    if (canWriteToMailRoot) {
      const resolvedRoot = path.resolve(MAIL_STORAGE_ROOT);
      const targetFull = path.resolve(resolvedRoot, relPath);
      if (!targetFull.startsWith(resolvedRoot + path.sep)) {
        return NextResponse.json({ ok: false, error: 'مسار الملف غير صالح' }, { status: 400 });
      }
      fs.mkdirSync(path.dirname(targetFull), { recursive: true });
      fs.writeFileSync(targetFull, buffer);

      const url = `/api/files/mail/${relPath.split('/').map(encodeURIComponent).join('/')}`;
      return NextResponse.json(
        {
          ok: true,
          url,
          sha256,
          sizeBytes: buffer.length,
          mimeType: contentType,
          storage: 'vps_mail_ssd',
          uploadedBy: uploaderUid,
        },
        { status: 200 }
      );
    }

    // احتياط في حال كانت البيئة تحتوي scanner root فقط
    if (fs.existsSync(FALLBACK_SCANNER_ROOT)) {
      const resolvedFallback = path.resolve(FALLBACK_SCANNER_ROOT);
      const fallbackRel = `mail/${relPath}`;
      const targetFull = path.resolve(resolvedFallback, fallbackRel);
      if (!targetFull.startsWith(resolvedFallback + path.sep)) {
        return NextResponse.json({ ok: false, error: 'مسار الملف غير صالح' }, { status: 400 });
      }
      fs.mkdirSync(path.dirname(targetFull), { recursive: true });
      fs.writeFileSync(targetFull, buffer);

      const url = `/api/files/${fallbackRel.split('/').map(encodeURIComponent).join('/')}`;
      return NextResponse.json(
        {
          ok: true,
          url,
          sha256,
          sizeBytes: buffer.length,
          mimeType: contentType,
          storage: 'vps_scanner_fallback',
          uploadedBy: uploaderUid,
        },
        { status: 200 }
      );
    }

    // في بيئة التطوير المحلية بدون قرص VPS، نعيد بصمة sha256 ليُحفظ المرفق محلياً بأمان
    return NextResponse.json(
      {
        ok: false,
        code: 'NO_VPS_STORAGE',
        sha256,
        sizeBytes: buffer.length,
        error: 'مجلد تخزين VPS غير متوفر في بيئة التطوير المحلية',
      },
      { status: 503 }
    );
  } catch (error: any) {
    console.error('Error in /api/mail/upload:', error);
    return NextResponse.json({ ok: false, error: error?.message || 'حدث خطأ أثناء رفع مرفق البريد' }, { status: 500 });
  }
}
