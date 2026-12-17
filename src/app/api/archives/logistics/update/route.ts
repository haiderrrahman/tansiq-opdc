import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

const ARCHIVE_ROOT = process.env.LOGISTICS_ARCHIVE_DIR || '/var/www/tansiq-archives/logistics';
const INDEX_PATH = path.join(ARCHIVE_ROOT, 'index.json');
const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM';

async function verifyUser(req: NextRequest): Promise<string | null> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  try {
    const { getAdminAuth } = await import('@/lib/firebaseAdmin');
    const d = await getAdminAuth().verifyIdToken(token);
    if (d?.uid) return d.uid;
  } catch {}
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.users?.[0]?.localId || null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const uid = await verifyUser(req);
  if (!uid) {
    return NextResponse.json({ ok: false, error: 'يجب تسجيل الدخول لتعديل السجل' }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'طلب غير صالح' }, { status: 400 });
  }

  const id = String(body?.id || '').trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: 'معرّف السجل مطلوب' }, { status: 400 });
  }

  if (!fs.existsSync(INDEX_PATH)) {
    return NextResponse.json({ ok: false, error: 'فهرس الأرشيف غير موجود' }, { status: 404 });
  }

  try {
    const raw = fs.readFileSync(INDEX_PATH, 'utf-8');
    const data = JSON.parse(raw);
    const records: any[] = Array.isArray(data.records) ? data.records : [];
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      return NextResponse.json({ ok: false, error: 'السجل غير موجود' }, { status: 404 });
    }

    const rec = { ...records[idx] };
    if (body.type === 'incoming' || body.type === 'outgoing') {
      rec.type = body.type;
    }
    if (typeof body.bookNo === 'string') rec.bookNo = body.bookNo.trim().slice(0, 40);
    if (typeof body.bookDate === 'string') {
      const dt = body.bookDate.trim().slice(0, 20);
      rec.bookDate = dt;
      const mY = dt.match(/(20\d{2})/);
      if (mY) rec.year = Number(mY[1]);
    }
    if (typeof body.subject === 'string') rec.subject = body.subject.trim().slice(0, 400);
    if (typeof body.party === 'string') rec.party = body.party.trim().slice(0, 200);
    if (typeof body.author === 'string') rec.author = body.author.trim().slice(0, 120);
    if (typeof body.committeeChair === 'string') rec.committeeChair = body.committeeChair.trim().slice(0, 160);
    if (typeof body.notes === 'string') rec.notes = body.notes.trim().slice(0, 500);
    if (typeof body.auditedByAi === 'boolean') rec.auditedByAi = body.auditedByAi;

    // إرفاق أو استبدال ملف PDF (من السكنر أو الرفع اليدوي)
    if (typeof body.fileBase64 === 'string' && body.fileBase64.trim()) {
      const rawB64 = body.fileBase64.trim();
      const m = rawB64.match(/^data:application\/pdf;base64,(.+)$/i);
      const b64Data = m ? m[1] : rawB64;
      const buf = Buffer.from(b64Data, 'base64');
      if (buf.length < 100 || buf.length > 25 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: 'حجم الملف غير صالح (الحد الأقصى 25 ميجابايت)' }, { status: 400 });
      }
      const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'doc';
      const relPath = `main/att_${safeId}_${Date.now()}.pdf`;
      const mainDir = path.join(ARCHIVE_ROOT, 'main');
      if (!fs.existsSync(mainDir)) fs.mkdirSync(mainDir, { recursive: true });
      fs.writeFileSync(path.join(ARCHIVE_ROOT, relPath), buf);
      rec.filePath = relPath;
      rec.fileName = String(body.fileName || `${rec.bookNo || safeId}.pdf`).replace(/[\r\n"]/g, '').slice(0, 140);
    }

    rec.updatedAt = new Date().toISOString();

    records[idx] = rec;

    // إعادة حساب إحصائيات الوارد والصادر بدقة (الوارد + الصادر = الإجمالي دائماً)
    let incomingRows = 0;
    let outgoingRows = 0;
    let withChair = 0;
    let withPdf = 0;
    let withoutPdf = 0;
    for (const r of records) {
      if (r.type === 'outgoing') outgoingRows++;
      else {
        r.type = 'incoming';
        incomingRows++;
      }
      if (r.committeeChair && String(r.committeeChair).trim()) withChair++;
      if (r.filePath) withPdf++;
      else withoutPdf++;
    }

    data.stats = {
      incoming_rows: incomingRows,
      outgoing_rows: outgoingRows,
      with_committee_chair: withChair,
      with_pdf: withPdf,
      without_pdf: withoutPdf,
      total_records: records.length,
    };
    data.totalRecords = records.length;

    const tmpPath = `${INDEX_PATH}.tmp.${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf-8');
    fs.renameSync(tmpPath, INDEX_PATH);

    return NextResponse.json({ ok: true, record: rec, stats: data.stats });
  } catch (err) {
    console.error('[logistics-archive-update] error:', err);
    return NextResponse.json({ ok: false, error: 'تعذر حفظ التعديل' }, { status: 500 });
  }
}
