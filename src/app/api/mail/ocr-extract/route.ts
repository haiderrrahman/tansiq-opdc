/**
 * قراءة بيانات الكتاب الرسمي الممسوح بالسكنر (العدد، التاريخ، الجهة، الموضوع) تلقائياً
 * لدعم البريد الوارد والصادر في نظام قسم التنسيق والمتابعة المركزي.
 * - يدعم ANTHROPIC_API_KEY أو GEMINI_API_KEY (أو GOOGLE_GENERATIVE_AI_API_KEY) المفعّل في Vercel.
 * - لا يُحفظ الملف في الخادم إطلاقاً.
 */
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 45;

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM';

async function verifyUser(req: NextRequest): Promise<string | null> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  try {
    const { getAdminAuth } = await import('@/lib/firebaseAdmin');
    const d = await getAdminAuth().verifyIdToken(token);
    if (d?.uid) return d.uid;
  } catch { /* fallback */ }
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

function normalizeDigits(s: string): string {
  return String(s || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function normalizeDateIso(raw: string): string {
  const s = normalizeDigits(raw).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${mm}-${dd}`;
  }
  const ymd = s.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return '';
}

function parseJsonLoose(text: string): any {
  const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch {}
  }
  try { return JSON.parse(cleaned); } catch { return null; }
}

const PROMPT = `أنت تقرأ صورة كتاب إداري رسمي عراقي (شركة توزيع المنتجات النفطية / وزارة النفط).
استخرج الحقول التالية بدقة من ترويسة الكتاب ومتنه:
- "number": رقم الكتاب (العدد) بأرقام لاتينية كما ورد (مثال: "1062/2699" أو "4512") بدون كلمة "العدد".
- "date": تاريخ الكتاب بصيغة YYYY-MM-DD (مثال: "2026-12-02").
- "party": الجهة الوارد منها الكتاب (أو الجهة الصادر إليها بعد كلمة "إلى /") بشكل مختصر وواضح (مثال: "فرع توزيع بغداد" أو "هيأة التفتيش" أو "شعبة المتابعة اللوجستية").
- "subject": موضوع الكتاب بعد كلمة "م/" أو "الموضوع:" بشكل واضح ومختصر.

قواعد:
- إذا لم تجد حقلاً واضحاً اجعل قيمته سلسلة فارغة "".
- لا تخترع أي معلومة غير موجودة في الكتاب.
- أعد JSON فقط بهذا الشكل بلا أي نص إضافي:
{"number":"","date":"","party":"","subject":""}`;

export async function POST(req: NextRequest) {
  const uid = await verifyUser(req);
  if (!uid) return NextResponse.json({ ok: false, error: 'يجب تسجيل الدخول' }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'طلب غير صالح' }, { status: 400 }); }

  const rawDataUrl = String(body?.image || '');
  const match = rawDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,(.+)$/i);
  if (!match) {
    return NextResponse.json({ ok: false, error: 'صيغة الصورة غير مدعومة للقراءة التلقائية' }, { status: 400 });
  }
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const b64 = match[2];

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (!anthropicKey && !geminiKey) {
    return NextResponse.json({
      ok: false,
      code: 'NO_AI_KEY',
      error: 'مفتاح الذكاء الاصطناعي غير مضاف بعد في Vercel',
    }, { status: 501 });
  }

  let parsed: any = null;

  // 1) القراءة عبر Gemini 3.5 Flash Lite (فورية ودقيقة جداً للكتب العربية الرسمية)
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_OCR_MODEL || 'gemini-3.5-flash-lite';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiKey,
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inline_data: { mime_type: mime, data: b64 } },
              { text: PROMPT },
            ],
          }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 500,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (r.ok) {
        const j = await r.json();
        const parts = j?.candidates?.[0]?.content?.parts || [];
        const txt = Array.isArray(parts) ? parts.map((p: any) => p?.text || '').join('\n') : '';
        parsed = parseJsonLoose(txt);
      }
    } catch {}
  }

  // 2) محاولة القراءة عبر Claude (Anthropic) إن لم تنجح الأولى أو كان مفتاح Anthropic هو المتوفر
  if (!parsed && anthropicKey) {
    try {
      const model = process.env.AI_EXTRACT_MODEL || 'claude-sonnet-4-5';
      const mediaBlock = mime === 'application/pdf'
        ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 } }
        : { type: 'image', source: { type: 'base64', media_type: mime, data: b64 } };
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 400,
          temperature: 0,
          messages: [{ role: 'user', content: [mediaBlock, { type: 'text', text: PROMPT }] }],
        }),
      });
      if (r.ok) {
        const j = await r.json();
        const txt = Array.isArray(j?.content) ? j.content.map((c: any) => c?.text || '').join('\n') : '';
        parsed = parseJsonLoose(txt);
      }
    } catch {}
  }

  if (!parsed || typeof parsed !== 'object') {
    return NextResponse.json({ ok: false, error: 'تعذّر قراءة نص الكتاب تلقائياً' }, { status: 200 });
  }

  return NextResponse.json({
    ok: true,
    fields: {
      number: normalizeDigits(String(parsed.number || '')).trim().slice(0, 60),
      date: normalizeDateIso(String(parsed.date || '')),
      party: String(parsed.party || '').trim().slice(0, 160),
      subject: String(parsed.subject || '').trim().slice(0, 300),
    },
  });
}
