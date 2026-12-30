/**
 * قراءة بيانات الكتاب الرسمي الممسوح بالسكنر (العدد، التاريخ، الجهة، الموضوع) تلقائياً
 * لدعم البريد الوارد والصادر في نظام قسم التنسيق والمتابعة المركزي.
 * - يدعم ANTHROPIC_API_KEY أو GEMINI_API_KEY (أو GOOGLE_GENERATIVE_AI_API_KEY) المفعّل في Vercel.
 * - لا يُحفظ الملف في الخادم إطلاقاً.
 */
import { NextRequest, NextResponse } from 'next/server';
import { STAFF_DATA } from '@/lib/staffData';
import fs from 'fs';
import path from 'path';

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

function extractSingleBookNumber(raw: string): string {
  const s = normalizeDigits(String(raw || '')).trim();
  if (!s) return '';
  if (['بلا', 'بدون', 'بل', '-', '--'].includes(s)) return 'بلا';
  // في الكتب الرسمية العراقية يكون العدد بصيغة «١٠٢ / ٤٢٢٢٩» أو «٤٢٢٢٩ / ١٠٢» أو «١٠٢/أ/٣٣٨٧» أو «١/١٥١٨٧»
  // حيث 102 أو 1 هو رمز الهيأة/الدائرة القصير (1-3 أرقام)، بينما رقم الكتاب الصحيح هو الرقم التسلسلي الأطول/الأكبر (مثل 42229).
  if (/[\/\\]/.test(s)) {
    const parts = s.split(/[\/\\]+/).map((p) => p.trim()).filter(Boolean);
    const numParts: string[] = [];
    for (const p of parts) {
      const m = p.match(/\d+/g);
      if (m && m.length > 0) {
        m.forEach((n) => numParts.push(n.replace(/^0+(?=\d)/, '')));
      }
    }
    if (numParts.length === 1) return numParts[0];
    if (numParts.length > 1) {
      // استبعاد أرقام السنوات (2020..2035) إذا وُجد رقم تسلسلي آخر
      const nonYears = numParts.filter((n) => !(n.length === 4 && Number(n) >= 2020 && Number(n) <= 2035));
      const pool = nonYears.length > 0 ? nonYears : numParts;
      // اختيار الرقم الأطول عدداً للخانات (مثل 42229 مقابل 102)، وعند التساوي نختار الأكبر قيمةً
      pool.sort((a, b) => {
        if (b.length !== a.length) return b.length - a.length;
        return Number(b) - Number(a);
      });
      return pool[0];
    }
  }
  const nums = s.match(/\d+/g);
  if (nums && nums.length > 0) {
    const clean = nums.map((n) => n.replace(/^0+(?=\d)/, ''));
    clean.sort((a, b) => (b.length !== a.length ? b.length - a.length : Number(b) - Number(a)));
    return clean[0];
  }
  return s;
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

function buildPrompt(direction: 'incoming' | 'outgoing', isLogistics: boolean): string {
  const partyRule = direction === 'outgoing'
    ? `- "party": الجهة الصادر إليها الكتاب (المكتوبة بعد كلمة «إلى /» مباشرةً، مثال: "هيأة الشؤون القانونية" أو "فرع توزيع بغداد") بدون كلمة «إلى/» أو «المحترم».`
    : `- "party": الجهة المُرسِلة (الوارد منها الكتاب) فقط! استخرجها من الترويسة العليا للكتاب تحت «شركة توزيع المنتجات النفطية» مباشرةً (مثال: "هيأة إدارة وتنمية الموارد البشرية" أو "هيأة توزيع المنطقة الغربية / فرع الانبار") ومن عنوان الموقّع أسفل الكتاب. **تحذير مهم جداً:** لا تأخذ أبداً ما هو مكتوب بعد كلمة «إلى /» لأن ذلك هو المستلم وليس الجهة الوارد منها الكتاب!`;

  const chairRule = isLogistics
    ? `\n- "committeeChair": اسم رئيس اللجنة التحقيقية أو الإدارية فقط إذا ذُكر صراحةً في الكتاب (بدون كلمة «رئيس اللجنة» أو «السيد»)، وإلا اجعلها "".`
    : '';

  const staffNamesHint = STAFF_DATA.map((s: any) => s?.name).filter(Boolean).slice(0, 80).join('، ');

  return `أنت تقرأ صورة كتاب إداري رسمي عراقي (شركة توزيع المنتجات النفطية / وزارة النفط).
استخرج الحقول التالية بدقة فائقة:
- "direction": إذا كان الكتاب صادراً من «قسم التنسيق والمتابعة المركزي» أو «شعبة المتابعة اللوجستية» اجعلها "outgoing"، وإذا كان وارداً إليهما من جهة أخرى اجعلها "incoming".
- "number": الرقم التسلسلي الأساسي الواحد فقط للكتاب أو المذكرة أو الأمر الإداري أو البرقية بأرقام لاتينية. **تنبيه مهم جداً:** في كتب الشركة يُكتب رمز الهيأة/الدائرة (مثل ١٠٢ أو ١٠١ أو ١٠٣ أو ١) بجانب الرقم التسلسلي الحقيقي مفصولاً بشرطة مائلة (مثل «١٠٢ / ٤٢٢٢٩» أو «٤٢٢٢٩ / ١٠٢» أو «١٠٢/أ/٣٣٨٧» أو «١/١٥١٨٧») — تجاهل رمز الهيأة القصير (مثل 102 أو 1) واستخرج الرقم التسلسلي الحقيقي الطويل فقط (مثال: استخرج "42229" وليس "102"، واستخرج "3387" وليس "102"، واستخرج "15187" وليس "1") — بدون حروف أو شوارح أو كلمة "العدد". دقّق جيداً في الأرقام المكتوبة بخط اليد (خاصة الفرق بين ٢ و ٣ و ٧ و ٨).
- "date": تاريخ الكتاب الأصلي بصيغة YYYY-MM-DD (مثال: «٢٠ / ١٢ / ٢٠٢٦» تصبح "2026-12-20")، من حقل «التاريخ» أعلى الكتاب أو تحت التوقيع، وتجاهل تاريخ أختام الوارد الدائرية أو المربعة المضافة لاحقاً.
${partyRule}
- "subject": عنوان/موضوع الكتاب المكتوب بعد كلمة «م/» أو «الموضوع:» مباشرةً بدقة وبشكل واضح ومختصر بدون كلمة «م/» (مثال: «م/ غلق التحقيق» -> "غلق التحقيق").
- "author": اسم المحرر المكتوب أسفل الكتاب بجانب كلمة «المحرر/» (إن وُجد). إن كان قريباً من أحد أسماء جدول الملاك الرسمي فاختر الاسم الرسمي المطابق من هذه القائمة: (${staffNamesHint}).${chairRule}

قواعد:
- إذا لم تجد حقلاً واضحاً اجعل قيمته سلسلة فارغة "".
- لا تخترع أي معلومة غير موجودة في الكتاب.
- أعد JSON فقط بهذا الشكل بلا أي نص إضافي:
${isLogistics ? '{"direction":"incoming","number":"","date":"","party":"","subject":"","author":"","committeeChair":""}' : '{"direction":"incoming","number":"","date":"","party":"","subject":"","author":""}'}`;
}

export async function POST(req: NextRequest) {
  const uid = await verifyUser(req);
  if (!uid) return NextResponse.json({ ok: false, error: 'يجب تسجيل الدخول' }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'طلب غير صالح' }, { status: 400 }); }

  const direction: 'incoming' | 'outgoing' = body?.direction === 'outgoing' ? 'outgoing' : 'incoming';
  const isLogistics = Boolean(body?.isLogistics) || String(body?.departmentName || '').includes('اللوجستية');
  const PROMPT = buildPrompt(direction, isLogistics);

  let mime = 'application/pdf';
  let b64 = '';
  const archivePath = String(body?.archivePath || '').trim();
  if (archivePath && /^(main|y2024|old)\/[a-zA-Z0-9_-]+\.pdf$/.test(archivePath)) {
    const ARCHIVE_ROOT = process.env.LOGISTICS_ARCHIVE_DIR || '/var/www/tansiq-archives/logistics';
    const fullPath = path.resolve(ARCHIVE_ROOT, archivePath);
    if (!fullPath.startsWith(path.resolve(ARCHIVE_ROOT) + path.sep) || !fs.existsSync(fullPath)) {
      return NextResponse.json({ ok: false, error: 'ملف الأرشيف غير موجود' }, { status: 404 });
    }
    b64 = fs.readFileSync(fullPath).toString('base64');
    mime = 'application/pdf';
  } else {
    const rawDataUrl = String(body?.image || '');
    // دعم صيغ Data URL القياسية وصيغ jsPDF التي تتضمن ;filename=generated.pdf; قبل ;base64,
    const match = rawDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf)(?:;[^;,]+)*;base64,(.+)$/i);
    if (!match) {
      return NextResponse.json({ ok: false, error: 'صيغة الصورة أو ملف PDF غير مدعومة للقراءة التلقائية' }, { status: 400 });
    }
    mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    b64 = match[2].replace(/\s+/g, '');
  }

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
  let invalidKeyDetected = false;

  // 1) القراءة عبر Gemini Flash (فورية ودقيقة جداً للكتب العربية الرسمية مع تدرج تلقائي للنماذج)
  if (geminiKey) {
    const modelsToTry = Array.from(new Set([
      process.env.GEMINI_OCR_MODEL,
      'gemini-3.5-flash-lite',
      'gemini-3-flash-preview',
      'gemini-3.8-flash',
      'gemini-2.5-flash',
    ].filter(Boolean) as string[]));

    for (const model of modelsToTry) {
      try {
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
              maxOutputTokens: 1500,
              responseMimeType: 'application/json',
            },
          }),
        });
        if (r.ok) {
          const j = await r.json();
          const parts = j?.candidates?.[0]?.content?.parts || [];
          const answerParts = Array.isArray(parts)
            ? parts.filter((p: any) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
            : [];
          const txt = answerParts.length > 0
            ? answerParts.map((p: any) => p.text).join('\n')
            : (Array.isArray(parts) ? parts.map((p: any) => p?.text || '').join('\n') : '');
          parsed = parseJsonLoose(txt);
          if (parsed && typeof parsed === 'object') break;
        } else {
          const errJson = await r.json().catch(() => null);
          const errMsg = String(errJson?.error?.message || '');
          if (r.status === 400 && /api key not valid/i.test(errMsg)) {
            invalidKeyDetected = true;
            break;
          }
        }
      } catch {}
    }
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
    if (invalidKeyDetected) {
      return NextResponse.json({
        ok: false,
        code: 'INVALID_AI_KEY',
        error: 'مفتاح GEMINI_API_KEY على الخادم غير صالح — يرجى تحديثه بمفتاح صحيح من Google AI Studio',
      }, { status: 200 });
    }
    return NextResponse.json({ ok: false, error: 'تعذّر قراءة نص الكتاب تلقائياً' }, { status: 200 });
  }

  return NextResponse.json({
    ok: true,
    fields: {
      direction: parsed.direction === 'outgoing' ? 'outgoing' : (parsed.direction === 'incoming' ? 'incoming' : direction),
      number: extractSingleBookNumber(String(parsed.number || '')).slice(0, 30),
      date: normalizeDateIso(String(parsed.date || '')),
      party: String(parsed.party || '').trim().slice(0, 160),
      subject: String(parsed.subject || '').trim().slice(0, 300),
      author: String(parsed.author || '').trim().slice(0, 120),
      ...(isLogistics ? { committeeChair: String(parsed.committeeChair || '').trim().slice(0, 140) } : {}),
    },
  });
}
