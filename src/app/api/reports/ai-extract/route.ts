/**
 * قراءة موقف من صورة أو PDF أو نص مستند بالذكاء الاصطناعي وإرجاع القيود فقط.
 * - لا يُحفظ الملف الأصلي في أي مكان: يُرسل للنموذج مرة واحدة ويُهمل.
 * - يتطلب تسجيل الدخول (رمز Firebase) ومفتاح ANTHROPIC_API_KEY في إعدادات Vercel.
 */
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM';
const MODEL = process.env.AI_EXTRACT_MODEL || 'claude-sonnet-5-5';

async function verifyUser(req: NextRequest): Promise<string | null> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  try {
    const { getAdminAuth } = await import('@/lib/firebaseAdmin');
    const d = await getAdminAuth().verifyIdToken(token);
    if (d?.uid) return d.uid;
  } catch { /* لا يوجد حساب خدمة: نتحقق عبر خدمة Firebase العامة */ }
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.users?.[0]?.localId || null;
  } catch { return null; }
}

type Field = { name: string; label: string; type?: string };

export async function POST(req: NextRequest) {
  const uid = await verifyUser(req);
  if (!uid) return NextResponse.json({ error: 'يجب تسجيل الدخول' }, { status: 401 });

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return NextResponse.json({
      error: 'القراءة بالذكاء الاصطناعي غير مفعّلة بعد: يجب إضافة المفتاح ANTHROPIC_API_KEY في إعدادات Vercel.',
      code: 'NO_AI_KEY',
    }, { status: 501 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 }); }
  const fields: Field[] = Array.isArray(body?.fields) ? body.fields.slice(0, 40) : [];
  if (!fields.length) return NextResponse.json({ error: 'لا توجد حقول للموقف' }, { status: 400 });
  const mime = String(body?.mime || '');
  const data = typeof body?.data === 'string' ? body.data : '';
  const text = typeof body?.text === 'string' ? body.text.slice(0, 120000) : '';
  if (!data && !text) return NextResponse.json({ error: 'لا يوجد محتوى' }, { status: 400 });

  const fieldList = fields.map((f) => `- "${f.name}": ${f.label}${f.type === 'number' ? ' (رقم)' : ''}`).join('\n');
  const branches = Array.isArray(body?.branches) ? body.branches.slice(0, 40).join('، ') : '';
  const instructions = `أنت تستخرج بيانات جدول موقف رسمي لشركة توزيع المنتجات النفطية العراقية.
عنوان الموقف: ${String(body?.reportTitle || '').slice(0, 200)}
الحقول المطلوبة (المفتاح: الوصف):
${fieldList}
${branches ? `الفروع المعتمدة: ${branches}` : ''}

القواعد:
- استخرج كل سطر بيانات في الجدول كقيد واحد، وتجاهل سطور العنوان والترويسة والمجموع/الإجمالي والتواقيع.
- الأرقام تُكتب أرقاماً لاتينية بدون فواصل (مثال 1654500). الخلية الفارغة أو «-» أو «لا يوجد» في حقل رقمي = 0.
- إذا كان اسم الفرع مدمجاً لعدة سطور، كرّره في كل سطر.
- لا تخترع أي قيمة غير موجودة في المستند. النص يُنقل كما هو.
- الشهر إن ظهر في المستند بصيغة YYYY-MM وإلا null.
أعد JSON فقط بهذا الشكل بلا أي شرح:
{"month": "YYYY-MM" أو null, "rows": [ { "<مفتاح الحقل>": قيمة, ... } ]}`;

  const content: any[] = [];
  if (data) {
    if (mime === 'application/pdf') {
      content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } });
    } else if (/^image\/(png|jpeg|webp|gif)$/.test(mime)) {
      content.push({ type: 'image', source: { type: 'base64', media_type: mime, data } });
    } else {
      return NextResponse.json({ error: 'نوع الملف غير مدعوم' }, { status: 400 });
    }
  }
  if (text) content.push({ type: 'text', text: `محتوى المستند:\n${text}` });
  content.push({ type: 'text', text: instructions });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 8000, messages: [{ role: 'user', content }] }),
    });
    const j = await r.json();
    if (!r.ok) {
      return NextResponse.json({ error: `تعذرت القراءة بالذكاء الاصطناعي (${j?.error?.message || r.status})` }, { status: 502 });
    }
    const out = (j?.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
    const m = out.match(/\{[\s\S]*\}/);
    if (!m) return NextResponse.json({ error: 'لم يُفهم رد الذكاء الاصطناعي' }, { status: 502 });
    const parsed = JSON.parse(m[0]);
    const allowed = new Set(fields.map((f) => f.name));
    const rows = (Array.isArray(parsed?.rows) ? parsed.rows : [])
      .filter((x: any) => x && typeof x === 'object')
      .map((x: any) => {
        const o: Record<string, any> = {};
        Object.keys(x).forEach((k) => { if (allowed.has(k)) o[k] = x[k]; });
        return o;
      })
      .filter((o: any) => Object.keys(o).length > 0);
    const month = typeof parsed?.month === 'string' && /^\d{4}-\d{2}$/.test(parsed.month) ? parsed.month : null;
    return NextResponse.json({ month, rows });
  } catch (e: any) {
    return NextResponse.json({ error: `تعذرت القراءة بالذكاء الاصطناعي (${e?.message || 'خطأ'})` }, { status: 502 });
  }
}
