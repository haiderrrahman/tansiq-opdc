/**
 * محرك قراءة الكتب الرسمية العراقية مباشرة داخل المتصفح (مجاني 100% — بدون مفاتيح API)
 * يعتمد على tesseract.js (ara+eng) مع تحسين تباين الصورة وقصّ النصف العلوي (الترويسة والعدد والتاريخ والموضوع)
 * لضمان دقة عالية وسرعة ممتازة في تعبئة حقول البريد الوارد والصادر تلقائياً.
 */

export type ExtractedLetterFields = {
  number: string;
  date: string;
  party: string;
  subject: string;
  rawText?: string;
};

function normalizeDigits(s: string): string {
  return String(s || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function normalizeDateIso(raw: string): string {
  const s = normalizeDigits(raw).replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const dmy = s.match(/\b(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(20\d{2}|19\d{2})\b/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      return `${dmy[3]}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  const ymd = s.match(/\b(20\d{2}|19\d{2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\b/);
  if (ymd) {
    const mm = Number(ymd[2]);
    const dd = Number(ymd[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      return `${ymd[1]}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  return '';
}

async function prepareHeaderCanvas(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || dataUrl.startsWith('data:application/pdf')) return dataUrl;
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = dataUrl;
  });

  // قصّ أعلى 65% من الكتاب (حيث توجد الترويسة والعدد والتاريخ وإلى/ والموضوع م/) لتسريع القراءة وتقليل الضوضاء
  const cropH = Math.max(200, Math.round(img.height * 0.65));
  const scale = Math.min(2, Math.max(1, 1600 / Math.max(img.width, 1)));
  const w = Math.round(img.width * scale);
  const h = Math.round(cropH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.filter = 'grayscale(1) contrast(1.45) brightness(1.05)';
  ctx.drawImage(img, 0, 0, img.width, cropH, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

export function parseIraqiOfficialLetterText(rawText: string): ExtractedLetterFields {
  const normalized = normalizeDigits(rawText || '')
    .replace(/\r/g, '\n')
    .replace(/[ـ]+/g, '')
    .replace(/[|¦]/g, '/');

  const lines = normalized
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // 1) استخراج التاريخ
  let date = '';
  for (const line of lines) {
    if (/(تاريخ|التاريخ|التأريخ|تأريخ)/i.test(line)) {
      const d = normalizeDateIso(line);
      if (d) { date = d; break; }
    }
  }
  if (!date) {
    for (const line of lines) {
      const d = normalizeDateIso(line);
      if (d) { date = d; break; }
    }
  }

  // 2) استخراج العدد (رقم الكتاب)
  let number = '';
  for (const line of lines) {
    const m = line.match(/(?:العدد|الرقم|رقم\s*الكتاب)\s*[:：\-]?\s*([A-Za-z\u0621-\u064A0-9\/\-\.]{2,35})/);
    if (m && m[1]) {
      const cand = m[1].replace(/^[:\-/\s]+|[:\-/\s]+$/g, '');
      if (/\d/.test(cand) && !/^20\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(cand)) {
        number = cand;
        break;
      }
    }
  }
  if (!number) {
    // محاولة بديلة: البحث عن رقم كتاب بصيغة أرقام مع شرطة مائلة (مثل 1062/2699 أو 14/5/320) في أول 12 سطر
    for (const line of lines.slice(0, 12)) {
      const cleaned = line.replace(/\b\d{1,2}[\/\-.]\d{1,2}[\/\-.]20\d{2}\b/g, '').replace(/\b20\d{2}[\/\-.]\d{1,2}[\/\-.]\d{1,2}\b/g, '');
      const m = cleaned.match(/\b(\d{1,6}\s*\/\s*\d{1,6}(?:\s*\/\s*\d{1,6})?)\b/);
      if (m && m[1]) {
        number = m[1].replace(/\s+/g, '');
        break;
      }
    }
  }

  // 3) استخراج موضوع الكتاب (م/ ... أو الموضوع: ...)
  let subject = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(/(?:^|\s)(?:م\s*[\/\\:\-]|الموضوع\s*[:：\/\-]?)\s*(.+)$/);
    if (m && m[1]) {
      let subj = m[1].replace(/^[\s\/\\:\-ـ]+/, '').trim();
      // تجاهل إذا كان السطر مجرد تحية
      if (subj.length >= 3 && !/^(تحية|السلام\s*عليكم)/.test(subj)) {
        // إذا كان السطر قصيراً جداً والسطر التالي تكملة له وليس تحية
        if (subj.length < 25 && lines[i + 1] && !/^(تحية|السلام|إشارة|الحاقاً|نود|يرجى|نرجو)/.test(lines[i + 1])) {
          subj = `${subj} ${lines[i + 1]}`.trim();
        }
        subject = subj.slice(0, 260);
        break;
      }
    }
  }

  // 4) استخراج الجهة (من الترويسة أو بعد كلمة «إلى /» أو أسماء الهيئات والفروع المعتمدة)
  let party = '';
  const knownEntityPatterns = [
    /(فرع\s+توزيع\s+[\u0621-\u064A\s]{2,28})/,
    /(فرع\s+[\u0621-\u064A]{3,20})/,
    /(هي[أاإ]ة\s+توزيع\s+[\u0621-\u064A\s]{2,24})/,
    /(هي[أاإ]ة\s+[\u0621-\u064A\s]{3,28})/,
    /(قسم\s+[\u0621-\u064A\s]{3,32})/,
    /(شعبة\s+[\u0621-\u064A\s]{3,32})/,
    /(مكتب\s+المدير\s+العام)/,
    /(وزارة\s+[\u0621-\u064A\s]{3,25})/,
  ];

  // نبحث أولاً في أول 10 أسطر (ترويسة الكتاب) مع استثناء السطر العام «شركة توزيع المنتجات النفطية» و«قسم التنسيق والمتابعة» إن وُجدت جهة أكثر تحديداً
  for (const line of lines.slice(0, 12)) {
    if (/جمهورية\s+العراق|وزارة\s+النفط|شركة\s+توزيع\s+المنتجات\s+النفطية/.test(line) && !/فرع|هي[أاإ]ة|قسم|شعبة/.test(line)) {
      continue;
    }
    for (const pat of knownEntityPatterns) {
      const m = line.match(pat);
      if (m && m[1]) {
        const cand = m[1].replace(/\s+/g, ' ').trim();
        if (cand.length >= 5) {
          party = cand.slice(0, 120);
          break;
        }
      }
    }
    if (party) break;
  }

  if (!party) {
    for (const line of lines.slice(0, 14)) {
      const m = line.match(/(?:إلى|الى)\s*[\/\\:\-]\s*(.+)$/);
      if (m && m[1]) {
        const cand = m[1].replace(/المحترم.*$/g, '').trim();
        if (cand.length >= 3) {
          party = cand.slice(0, 120);
          break;
        }
      }
    }
  }

  return { number, date, party, subject, rawText: normalized };
}

export async function recognizeOfficialLetterInBrowser(
  dataUrl: string,
  onProgress?: (percent: number) => void
): Promise<ExtractedLetterFields> {
  if (!dataUrl || dataUrl.startsWith('data:application/pdf')) {
    return { number: '', date: '', party: '', subject: '' };
  }

  const prepared = await prepareHeaderCanvas(dataUrl);
  const Tesseract = await import('tesseract.js');
  const result = await Tesseract.recognize(prepared, 'ara+eng', {
    logger: (m: any) => {
      if (m?.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(Math.round(m.progress * 100));
      }
    },
  });

  const text = result?.data?.text || '';
  return parseIraqiOfficialLetterText(text);
}
