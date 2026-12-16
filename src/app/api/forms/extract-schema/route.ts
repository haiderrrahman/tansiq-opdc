/**
 * استخراج حقول وأعمدة استمارة ذكية من صورة كتاب رسمي أو جدول أو ملف PDF بالذكاء الاصطناعي.
 * - لا يحفظ الملفات المرفوعة: تُستخدم مرة واحدة لتوليد جدول الحقول ديناميكياً وتُهمل.
 */
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const FIREBASE_API_KEY =
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM';
const ANTHROPIC_MODEL = process.env.AI_EXTRACT_MODEL || 'claude-sonnet-4-20250514';

async function verifyUser(req: NextRequest): Promise<string | null> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  try {
    const { getAdminAuth } = await import('@/lib/firebaseAdmin');
    const d = await getAdminAuth().verifyIdToken(token);
    if (d?.uid) return d.uid;
  } catch { /* نتحقق عبر خدمة Firebase العامة */ }
  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    if (!r.ok) return null;
    const j = await r.json();
    return j?.users?.[0]?.localId || null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const uid = await verifyUser(req);
  if (!uid) return NextResponse.json({ error: 'يجب تسجيل الدخول' }, { status: 401 });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }

  const files: Array<{ mime: string; data: string; name?: string }> = Array.isArray(body?.files)
    ? body.files.slice(0, 4)
    : [];
  if (!files.length) {
    return NextResponse.json({ error: 'يرجى إرفاق صورة أو ملف PDF واحد على الأقل' }, { status: 400 });
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;

  if (!anthropicKey && !geminiKey) {
    return NextResponse.json(
      {
        error:
          'خدمة القراءة التلقائية للصور بالذكاء الاصطناعي تتطلب تفعيل ANTHROPIC_API_KEY أو GEMINI_API_KEY في إعدادات الخادم، ويمكنك إنشاء الجدول فوراً عبر لصق الأعمدة أو استيراد رأس إكسل أو القوالب الجاهزة أدناه.',
        code: 'NO_AI_KEY',
      },
      { status: 501 }
    );
  }

  const promptText = `أنت محلل وثائق إدارية ذكي لشركة توزيع المنتجات النفطية العراقية.
انظر إلى الصور أو ملفات PDF المرفقة (قد تكون كتاباً رسمياً يطلب بيانات + صورة لجدول أو استمارة بأعمدة متعددة، حتى لو كان الجدول مائلاً أو عمودياً).
المطلوب:
1. استخرج عنواناً واضحاً ومختصراً للاستمارة ("title").
2. استخرج رقم الكتاب/البرقية وتاريخه إن وجد ("orderNumber").
3. استخرج ملخص التعليمات المطلوبة من الموظفين ("details").
4. استخرج جميع أعمدة/حقول الجدول المطلوب ملؤها بالترتيب الدقيق من اليمين إلى اليسار، مع تجاهل عمود التسلسل (ت).
   لكل حقل حدد:
   - "key": معرف إنجليزي فريد (snake_case)
   - "label": اسم العمود الدقيق كما في الوثيقة بالعربية
   - "type": واحد من "text" | "date" | "select" | "number" | "textarea"
   - "options": مصفوفة خيارات فقط إذا كان النوع "select" (مثل ["نعم", "لا"] أو ["ذكر", "أنثى"])
   - "required": true
   - "group": اسم تصنيف مختصر للحقل (مثل "البيانات الشخصية" أو "البيانات الوظيفية" أو "السكن والاتصال")

أعد JSON فقط بهذا الشكل بلا أي نص إضافي:
{
  "title": "...",
  "orderNumber": "...",
  "details": "...",
  "fields": [
    { "key": "...", "label": "...", "type": "text", "required": true, "group": "..." }
  ]
}`;

  try {
    let rawJsonText = '';

    if (anthropicKey) {
      const content: any[] = [];
      for (const f of files) {
        if (!f?.data) continue;
        if (f.mime === 'application/pdf') {
          content.push({
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data: f.data },
          });
        } else if (/^image\/(png|jpeg|webp|gif)$/.test(f.mime)) {
          content.push({
            type: 'image',
            source: { type: 'base64', media_type: f.mime, data: f.data },
          });
        }
      }
      content.push({ type: 'text', text: promptText });

      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: ANTHROPIC_MODEL,
          max_tokens: 6000,
          messages: [{ role: 'user', content }],
        }),
      });
      const j = await r.json();
      if (!r.ok) {
        return NextResponse.json(
          { error: `تعذر تحليل الصور (${j?.error?.message || r.status})` },
          { status: 502 }
        );
      }
      rawJsonText = (j?.content || [])
        .filter((c: any) => c.type === 'text')
        .map((c: any) => c.text)
        .join('');
    } else if (geminiKey) {
      const parts: any[] = [{ text: promptText }];
      for (const f of files) {
        if (!f?.data || !f?.mime) continue;
        parts.push({ inlineData: { mimeType: f.mime, data: f.data } });
      }
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_OCR_MODEL || 'gemini-3.5-flash-lite'}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({ contents: [{ parts }] }),
        }
      );
      const j = await r.json();
      if (!r.ok) {
        return NextResponse.json(
          { error: `تعذر تحليل الصور (${j?.error?.message || r.status})` },
          { status: 502 }
        );
      }
      rawJsonText = (j?.candidates?.[0]?.content?.parts || [])
        .map((p: any) => p.text || '')
        .join('');
    }

    const m = rawJsonText.match(/\{[\s\S]*\}/);
    if (!m) {
      return NextResponse.json({ error: 'لم يتم التعرف على بنية جدول واضحة في الصورة' }, { status: 422 });
    }
    const parsed = JSON.parse(m[0]);
    const cleanFields = (Array.isArray(parsed?.fields) ? parsed.fields : [])
      .filter((f: any) => f && typeof f.label === 'string' && f.label.trim().length > 0)
      .map((f: any, idx: number) => ({
        key: String(f.key || `col_${idx + 1}`).replace(/[^a-zA-Z0-9_]/g, '_') || `col_${idx + 1}`,
        label: String(f.label).trim(),
        type: ['text', 'date', 'select', 'number', 'textarea'].includes(f.type) ? f.type : 'text',
        options: Array.isArray(f.options) && f.options.length > 0 ? f.options.map(String) : undefined,
        required: f.required !== false,
        group: f.group ? String(f.group).trim() : 'حقول الاستمارة',
      }));

    if (!cleanFields.length) {
      return NextResponse.json({ error: 'لم يتم استخراج أعمدة جدول من الصورة' }, { status: 422 });
    }

    return NextResponse.json({
      title: String(parsed?.title || '').trim(),
      orderNumber: String(parsed?.orderNumber || '').trim(),
      details: String(parsed?.details || '').trim(),
      fields: cleanFields,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: `خطأ أثناء تحليل الصورة (${e?.message || 'غير معروف'})` },
      { status: 502 }
    );
  }
}
