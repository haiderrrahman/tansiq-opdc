import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

const MAIL_STORAGE_ROOT = process.env.MAIL_STORAGE_DIR || '/var/www/tansiq-storage/mail';
const SCANNER_STORAGE_ROOT = process.env.LOCAL_STORAGE_DIR || '/var/www/tansiq-storage/scanner';
const PUBLIC_BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tansiq.online').replace(/\/+$/, '');

function decodeBase64DataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const m = String(dataUrl || '').match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
  if (!m) return null;
  return {
    mime: m[1].toLowerCase(),
    buffer: Buffer.from(m[2], 'base64'),
  };
}

function readLocalFileFromApiUrl(apiUrl: string): { mime: string; buffer: Buffer } | null {
  const cleaned = String(apiUrl || '').trim();
  if (!cleaned.startsWith('/api/files/')) return null;
  const rel = cleaned.slice('/api/files/'.length).split('?')[0];
  const segments = rel
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    })
    .filter(Boolean);

  if (segments.length === 0 || segments.some((s) => s === '.' || s === '..' || s.includes('..') || s.includes('\\') || s.includes('\0'))) {
    return null;
  }

  const tryRead = (root: string, segs: string[]) => {
    const resolvedRoot = path.resolve(root);
    const full = path.resolve(resolvedRoot, ...segs);
    if (!full.startsWith(resolvedRoot + path.sep)) return null;
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    const ext = path.extname(full).toLowerCase();
    const mime =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.png'
          ? 'image/png'
          : ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : 'application/octet-stream';
    return { mime, buffer: fs.readFileSync(full) };
  };

  if (segments[0] === 'mail' && segments.length > 1) {
    return tryRead(MAIL_STORAGE_ROOT, segments.slice(1)) || tryRead(SCANNER_STORAGE_ROOT, segments);
  }
  return tryRead(SCANNER_STORAGE_ROOT, segments);
}

async function resolveOptionalImageBuffer(input?: string): Promise<{ mime: string; buffer: Buffer } | null> {
  if (!input || typeof input !== 'string') return null;
  if (input.startsWith('data:')) return decodeBase64DataUrl(input);
  if (input.startsWith('/api/files/')) return readLocalFileFromApiUrl(input);
  if (/^https?:\/\//i.test(input)) {
    try {
      const r = await fetch(input);
      if (!r.ok) return null;
      const mime = (r.headers.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase();
      const ab = await r.arrayBuffer();
      return { mime, buffer: Buffer.from(ab) };
    } catch {
      return null;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    // 1. التحقق من الهوية
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return NextResponse.json({ ok: false, error: 'غير مصرح: يجب تسجيل الدخول' }, { status: 401 });
    }

    if (hasAdminCredentials()) {
      const adminAuth = getAdminAuth();
      const adminDb = getAdminDb();
      const decoded = await adminAuth.verifyIdToken(token);
      const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
      if (!userDoc.exists || userDoc.data()?.isActive === false) {
        return NextResponse.json({ ok: false, error: 'الحساب غير مفعّل' }, { status: 403 });
      }
    } else {
      const verifiedUid = req.headers.get('x-opdc-uid') || '';
      if (!verifiedUid) {
        return NextResponse.json({ ok: false, error: 'غير مصرح: جلسة غير صالحة' }, { status: 401 });
      }
    }

    const body = await req.json().catch(() => null);
    const mailId = String(body?.mailId || '').trim();
    const stampType: 'incoming' | 'outgoing' = body?.type === 'outgoing' ? 'outgoing' : 'incoming';
    const rawYear = Number(body?.year);
    const year = Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100 ? rawYear : new Date().getFullYear();

    if (!mailId) {
      return NextResponse.json({ ok: false, error: 'معرّف الكتاب مفقود' }, { status: 400 });
    }

    // 2. تحميل الملف الأصلي (PDF أو صورة)
    let sourceFile: { mime: string; buffer: Buffer } | null = null;
    if (typeof body?.attachmentUrl === 'string' && body.attachmentUrl.startsWith('/api/files/')) {
      sourceFile = readLocalFileFromApiUrl(body.attachmentUrl);
    }
    if (!sourceFile && typeof body?.attachmentBase64 === 'string' && body.attachmentBase64.startsWith('data:')) {
      sourceFile = decodeBase64DataUrl(body.attachmentBase64);
    }

    if (!sourceFile) {
      return NextResponse.json({ ok: false, error: 'تعذّر قراءة ملف الكتاب الأصلي للختم' }, { status: 400 });
    }

    // 3. فتح أو إنشاء وثيقة PDF عبر pdf-lib
    let pdfDoc: PDFDocument;
    if (sourceFile.mime === 'application/pdf') {
      pdfDoc = await PDFDocument.load(sourceFile.buffer, { ignoreEncryption: true });
    } else {
      pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595.28, 841.89]); // A4
      const img = sourceFile.mime === 'image/png'
        ? await pdfDoc.embedPng(sourceFile.buffer)
        : await pdfDoc.embedJpg(sourceFile.buffer);
      const dims = img.scaleToFit(page.getWidth() - 20, page.getHeight() - 20);
      page.drawImage(img, {
        x: (page.getWidth() - dims.width) / 2,
        y: (page.getHeight() - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    }

    const pages = pdfDoc.getPages();
    if (pages.length === 0) {
      return NextResponse.json({ ok: false, error: 'ملف PDF لا يحتوي على صفحات' }, { status: 400 });
    }
    const firstPage = pages[0];
    const pageWidth = firstPage.getWidth();
    const pageHeight = firstPage.getHeight();

    // 4. توليد رمز QR يشير إلى صفحة صحة الصدور العامة
    const verifyUrl = `${PUBLIC_BASE_URL}/track/mail/${encodeURIComponent(mailId)}`;
    const qrBuffer = await QRCode.toBuffer(verifyUrl, {
      type: 'png',
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
    });
    const qrImage = await pdfDoc.embedPng(qrBuffer);

    // 5. دمج الختم العربي PNG + رمز QR + صورة التوقيع الرسمي (إن وُجدت)
    const stampRes = await resolveOptionalImageBuffer(body?.stampImageBase64);
    const sigRes = stampType === 'outgoing' ? await resolveOptionalImageBuffer(body?.signatureImageBase64) : null;

    const qrSize = 64;
    const margin = 16;

    if (stampType === 'incoming') {
      // ختم الوارد في الزاوية العليا اليسرى للصفحة الأولى
      const stampWidth = 175;
      const stampHeight = 72;
      const topY = pageHeight - margin - stampHeight;

      firstPage.drawImage(qrImage, {
        x: margin,
        y: topY + (stampHeight - qrSize) / 2,
        width: qrSize,
        height: qrSize,
      });

      if (stampRes) {
        const stampImg = stampRes.mime === 'image/png'
          ? await pdfDoc.embedPng(stampRes.buffer)
          : await pdfDoc.embedJpg(stampRes.buffer);
        firstPage.drawImage(stampImg, {
          x: margin + qrSize + 6,
          y: topY,
          width: stampWidth,
          height: stampHeight,
        });
      }
    } else {
      // ختم الصادر + التوقيع الرسمي + QR في الزاوية السفلى اليسرى للصفحة الأولى
      const stampWidth = 185;
      const stampHeight = 82;
      const bottomY = margin;

      firstPage.drawImage(qrImage, {
        x: margin,
        y: bottomY + (stampHeight - qrSize) / 2,
        width: qrSize,
        height: qrSize,
      });

      if (stampRes) {
        const stampImg = stampRes.mime === 'image/png'
          ? await pdfDoc.embedPng(stampRes.buffer)
          : await pdfDoc.embedJpg(stampRes.buffer);
        firstPage.drawImage(stampImg, {
          x: margin + qrSize + 6,
          y: bottomY,
          width: stampWidth,
          height: stampHeight,
        });
      }

      if (sigRes) {
        try {
          const sigImg = sigRes.mime === 'image/png'
            ? await pdfDoc.embedPng(sigRes.buffer)
            : await pdfDoc.embedJpg(sigRes.buffer);
          const sigDims = sigImg.scaleToFit(120, 56);
          firstPage.drawImage(sigImg, {
            x: Math.min(pageWidth - sigDims.width - margin, margin + qrSize + stampWidth + 14),
            y: bottomY + (stampHeight - sigDims.height) / 2,
            width: sigDims.width,
            height: sigDims.height,
          });
        } catch (sigErr) {
          console.warn('[stamp-pdf] Could not embed signature image:', sigErr);
        }
      }
    }

    // 6. حفظ النسخة المختومة وحساب sha256 الجديد
    const stampedBytes = await pdfDoc.save();
    const stampedBuffer = Buffer.from(stampedBytes);
    const sha256 = crypto.createHash('sha256').update(stampedBuffer).digest('hex');

    const safeFileName = `stamped_${Date.now()}_${sha256.slice(0, 10)}.pdf`;
    const relPath = `${year}/${stampType}/${safeFileName}`;

    const parentStorageDir = path.dirname(MAIL_STORAGE_ROOT);
    const canWriteToMailRoot = fs.existsSync(MAIL_STORAGE_ROOT) || fs.existsSync(parentStorageDir);

    if (canWriteToMailRoot) {
      const resolvedRoot = path.resolve(MAIL_STORAGE_ROOT);
      const targetFull = path.resolve(resolvedRoot, relPath);
      if (!targetFull.startsWith(resolvedRoot + path.sep)) {
        return NextResponse.json({ ok: false, error: 'مسار الملف غير صالح' }, { status: 400 });
      }
      fs.mkdirSync(path.dirname(targetFull), { recursive: true });
      fs.writeFileSync(targetFull, stampedBuffer);

      const url = `/api/files/mail/${relPath.split('/').map(encodeURIComponent).join('/')}`;
      return NextResponse.json(
        {
          ok: true,
          url,
          sha256,
          sizeBytes: stampedBuffer.length,
          verifyUrl,
          storage: 'vps_mail_ssd',
        },
        { status: 200 }
      );
    }

    // في بيئة التطوير المحلية بدون قرص VPS
    return NextResponse.json(
      {
        ok: true,
        url: `data:application/pdf;base64,${stampedBuffer.toString('base64')}`,
        sha256,
        sizeBytes: stampedBuffer.length,
        verifyUrl,
        storage: 'inline_dev_fallback',
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('Error in /api/mail/stamp-pdf:', error);
    return NextResponse.json({ ok: false, error: error?.message || 'حدث خطأ أثناء ختم ملف PDF' }, { status: 500 });
  }
}
