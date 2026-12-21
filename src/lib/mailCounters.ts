import { db } from '@/lib/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';

export type MailCounterType = 'IN' | 'OUT';

function toWesternDigits(val: string): string {
  return val
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

/**
 * استخراج الرقم التسلسلي الأساسي من نص رقم الكتاب مع تجاهل النصوص غير الرقمية مثل "بلا" أو "قيد الإصدار"
 */
function parseSequentialInt(raw: any): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  const str = toWesternDigits(String(raw || '')).trim();
  if (!str) return 0;
  // إذا كان الرقم الصريح عدداً صحيحاً (مثل "3215") أو يبدأ بعدد (مثل "3215/1")
  const pureMatch = str.match(/^(\d{1,7})$/);
  if (pureMatch) return parseInt(pureMatch[1], 10);
  const slashMatch = str.match(/^(\d{1,7})\s*[/\\-]/);
  if (slashMatch) return parseInt(slashMatch[1], 10);
  return 0;
}

function extractMailYear(m: any): number | null {
  const candidates = [
    m?.incomingDate,
    m?.incomingStamp?.incomingDate,
    m?.date,
    m?.outgoingUnitStamp?.date,
    m?.issuedAt,
  ];
  for (const c of candidates) {
    const s = toWesternDigits(String(c || '')).trim();
    const match = s.match(/(20\d{2})/);
    if (match) {
      const y = parseInt(match[1], 10);
      if (y >= 2020 && y <= 2100) return y;
    }
  }
  if (m?.timestamp?.seconds) {
    return new Date(m.timestamp.seconds * 1000).getFullYear();
  }
  return null;
}

/**
 * حساب أعلى رقم وارد أو صادر موجود فعلياً في admin_mail لسنة محددة
 * يُستخدم لتهيئة عدّاد السنة لأول مرة حتى لا يبدأ من 1 أو يكرر أي رقم مسجل سابقاً.
 */
export async function computeMaxExistingNumberForYear(
  type: MailCounterType,
  year: number,
  localMailList?: any[]
): Promise<number> {
  let docsData: any[] = Array.isArray(localMailList) ? localMailList : [];
  if (docsData.length === 0) {
    try {
      const snap = await getDocs(collection(db, 'admin_mail'));
      docsData = snap.docs.map((d) => d.data());
    } catch {
      docsData = [];
    }
  }

  let maxNum = 0;
  for (const m of docsData) {
    if (!m) continue;
    const itemYear = extractMailYear(m);
    if (itemYear !== null && itemYear !== year) continue;

    if (type === 'IN') {
      if (m.type !== 'وارد') continue;
      const n1 = parseSequentialInt(m.incomingNumber);
      const n2 = parseSequentialInt(m.incomingStamp?.incomingNumber);
      const n3 = parseSequentialInt(m.inboundRegistryNumber);
      const best = Math.max(n1, n2, n3);
      if (best > maxNum) maxNum = best;
    } else {
      const isIssuedOutgoing =
        m.isIssued === true ||
        m.stage === 'archived_outgoing' ||
        Boolean(m.outgoingUnitStamp?.number) ||
        (m.type === 'صادر' && !m.isDraft);
      if (!isIssuedOutgoing) continue;
      const n1 = parseSequentialInt(m.outgoingUnitStamp?.number);
      const n2 = parseSequentialInt(m.number);
      const best = Math.max(n1, n2);
      if (best > maxNum) maxNum = best;
    }
  }

  return maxNum;
}

export function getMailCounterId(type: MailCounterType, year: number): string {
  return `${type}_${year}`;
}

/**
 * معاينة الرقم التالي المقترح (قراءة فقط بدون حجز أو تعديل على العدّاد)
 */
export async function previewNextMailNumber(
  type: MailCounterType,
  year: number = new Date().getFullYear(),
  localMailList?: any[]
): Promise<string> {
  const counterId = getMailCounterId(type, year);
  try {
    const snap = await getDoc(doc(db, 'mail_counters', counterId));
    if (snap.exists()) {
      const last = Number(snap.data()?.lastNumber || 0);
      if (Number.isInteger(last) && last >= 0) {
        return String(last + 1);
      }
    }
  } catch {
    // في حال عدم نشر القواعد بعد أو عدم وجود المستند نرجع للحساب من admin_mail
  }

  const maxExisting = await computeMaxExistingNumberForYear(type, year, localMailList);
  const base = type === 'IN' ? Math.max(maxExisting, 0) : Math.max(maxExisting, 0);
  return String(base + 1);
}

/**
 * حجز رقم وارد/صادر جديد بشكل ذرّي (Atomic) عبر Firestore runTransaction
 * - إذا لم يكن عدّاد السنة موجوداً: يهيّئه لأول مرة بدءاً من أعلى رقم موجود فعلياً في admin_mail + 1
 * - إذا كان موجوداً: يزيد lastNumber بمقدار +1 بالضبط (متوافق حرفياً مع firestore.rules)
 */
export async function reserveNextMailNumber(params: {
  type: MailCounterType;
  year?: number;
  updatedBy?: string;
  updatedByUid?: string;
  localMailList?: any[];
}): Promise<{ number: string; counterId: string; atomic: boolean }> {
  const year = params.year || new Date().getFullYear();
  const counterId = getMailCounterId(params.type, year);
  const counterRef = doc(db, 'mail_counters', counterId);

  // نتحقق أولاً خارج الـ transaction هل العدّاد غير موجود لنحسب أعلى رقم موجود مسبقاً في admin_mail
  let seedMax = 0;
  let counterExistsBefore = false;
  try {
    const preSnap = await getDoc(counterRef);
    counterExistsBefore = preSnap.exists();
  } catch {
    counterExistsBefore = false;
  }

  if (!counterExistsBefore) {
    seedMax = await computeMaxExistingNumberForYear(params.type, year, params.localMailList);
  }

  const safeUpdatedBy = String(params.updatedBy || 'موظف').slice(0, 160);
  const safeUpdatedByUid = String(params.updatedByUid || '').slice(0, 128);

  try {
    const reserved = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        const nextNum = Math.max(0, Math.floor(seedMax)) + 1;
        tx.set(counterRef, {
          type: params.type,
          year,
          lastNumber: nextNum,
          seededFrom: Math.max(0, Math.floor(seedMax)),
          updatedAt: serverTimestamp(),
          updatedBy: safeUpdatedBy,
          updatedByUid: safeUpdatedByUid,
        });
        return nextNum;
      }

      const currentLast = Number(snap.data()?.lastNumber || 0);
      const nextNum = Math.floor(currentLast) + 1;
      tx.update(counterRef, {
        lastNumber: nextNum,
        updatedAt: serverTimestamp(),
        updatedBy: safeUpdatedBy,
        updatedByUid: safeUpdatedByUid,
      });
      return nextNum;
    });

    return { number: String(reserved), counterId, atomic: true };
  } catch (err) {
    console.warn(`[mailCounters] Transaction fallback for ${counterId}:`, err);
    const fallbackMax = await computeMaxExistingNumberForYear(params.type, year, params.localMailList);
    return { number: String(fallbackMax + 1), counterId, atomic: false };
  }
}
