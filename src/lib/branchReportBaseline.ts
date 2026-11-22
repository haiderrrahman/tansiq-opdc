import { db } from './firebase';
import { doc, deleteDoc } from 'firebase/firestore';
import type { BranchReportConfig } from './branchReports';

/* السجلات الأساسية المعتمدة (ملف كبير ~1 ميغابايت) لم تعد تُحمَّل مع كل صفحة:
   تُحمَّل عند فتح عارض المواقف فقط، أو تُسجَّل مباشرة في صفحة تقارير الوقود عبر branchBaselineData */
let baselineMap: Record<string, any[]> = {};
let baselineLoaded = false;
let baselineP: Promise<void> | null = null;
export function registerBaselineData(data: any) {
  baselineMap = (data || {}) as Record<string, any[]>;
  baselineLoaded = true;
}
export const isBaselineLoaded = () => baselineLoaded;
export function loadBaselineData(): Promise<void> {
  if (baselineLoaded) return Promise.resolve();
  if (!baselineP) {
    baselineP = import('@/data/branch_reports_baseline.json')
      .then((m: any) => registerBaselineData(m.default || m))
      .catch(() => { baselineP = null; });
  }
  return baselineP;
}

/**
 * فحص ما إذا كان السجل ينتمي لشهر لم يضف بعد (شهر 10 وشهر 11 من عام 2026)
 * لضمان عدم إظهار أو مزامنة أي بيانات مصطنعة إطلاقاً والاعتماد على الإدخال الحقيقي
 */
export function isUnenteredMonth(item: any): boolean {
  if (!item) return false;
  const m = String(item.month || item.periodMonth || item.reportMonth || item.selectedMonth || '');
  const w = String(item.weekId || '');
  const id = String(item.id || '');
  return (
    m === '2026-10' ||
    m === '2026-11' ||
    m.startsWith('2026-10') ||
    m.startsWith('2026-11') ||
    w.startsWith('2026-10') ||
    w.startsWith('2026-11') ||
    id.includes('2026-10') ||
    id.includes('2026-11')
  );
}

export function isSyntheticDoc(item: any): boolean {
  if (!item) return false;
  return Boolean(item.isOfficialBaseline || String(item.id || '').startsWith('base_'));
}

/**
 * استرجاع السجلات الأساسية المعتمدة لأي مجموعة من مجموعات المواقف
 * مع استبعاد قطعي لأي شهر لم يتم إدخاله من قبل المستخدمين
 */
export function getBaselineDocsForCollection(colName: string): any[] {
  if (!colName) return [];
  const clean = colName.trim();
  let list = baselineMap[clean];

  if (!list) {
    const norm = clean
      .replace(/^southern_/, 'south_')
      .replace(/^middle_euphrates_/, 'middle_');
    list = baselineMap[norm];
  }

  if (!Array.isArray(list)) return [];
  return list.filter((item) => !isUnenteredMonth(item));
}

/**
 * استرجاع كافة السجلات الأساسية الرسمية المعتمدة لموقف وشعبة معينة
 */
export function getBaselineDocsForReport(prefix: string, report: BranchReportConfig): any[] {
  if (!report) return [];
  const norm = prefix === 'southern' ? 'south' : prefix === 'middle_euphrates' ? 'middle' : prefix;
  const colName = `${norm}_${report.dbCollection}`;
  
  const map = new Map<string, any>();
  const candidates = [
    colName,
    `${prefix}_${report.dbCollection}`,
    `${norm}_${report.key}`,
    `${prefix}_${report.key}`,
    report.dbCollection,
    report.key
  ];

  candidates.forEach((col) => {
    const list = getBaselineDocsForCollection(col);
    if (Array.isArray(list)) {
      list.forEach((item) => {
        if (!item || isUnenteredMonth(item)) return;
        const id = item.id || `${item.branch || ''}_${item.product || ''}_${item.weekId || item.month || ''}`;
        if (!map.has(id)) {
          map.set(id, item);
        }
      });
    }
  });

  return Array.from(map.values());
}

/**
 * مفتاح التخزين الدائم الآمن في المتصفح الذي يمنع فقدان البيانات نهائياً
 */
const PERM_STORE_PREFIX = 'opdc_perm_store_';

export function getPermanentStoredDocs(colName: string): any[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${PERM_STORE_PREFIX}${colName}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => {
          if (isSyntheticDoc(item) && isUnenteredMonth(item)) return false;
          return true;
        });
      }
    }
  } catch {}
  return [];
}

export function savePermanentRecord(colName: string, record: any): void {
  if (typeof window === 'undefined' || !record || !colName) return;
  // منع حفظ أي سجل مصطنع لشهر 10 أو 11
  if (isSyntheticDoc(record) && isUnenteredMonth(record)) return;
  try {
    const existing = getPermanentStoredDocs(colName);
    const recId = record.id;
    const filtered = existing.filter((r) => r.id !== recId);
    filtered.unshift(record);
    localStorage.setItem(`${PERM_STORE_PREFIX}${colName}`, JSON.stringify(filtered));
  } catch {}
}

export function removePermanentRecord(colName: string, docId: string): void {
  if (typeof window === 'undefined' || !docId || !colName) return;
  try {
    const existing = getPermanentStoredDocs(colName);
    const filtered = existing.filter((r) => r.id !== docId);
    localStorage.setItem(`${PERM_STORE_PREFIX}${colName}`, JSON.stringify(filtered));
  } catch {}
}

/**
 * المزامنة الخلفية:
 * تم إيقاف رفع أي بيانات مصطنعة أو افتراضية إلى السحابة نهائياً.
 * الاعتماد التام والحصري على ما يدخله المستخدمون ومتابعة سجل العمليات الحقيقي.
 */
export async function syncBaselineToFirestoreBackground(
  _prefix: string,
  _report: BranchReportConfig
): Promise<void> {
  // لا يتم إدخال أو مزامنة أي بيانات مصطنعة للسحابة
  return;
}

/* ──────────────────────────────────────────────────────────────────────────
 * قيود بانتظار تأكيد قاعدة البيانات (ضمان عدم تصفير أي موقف):
 * كل قيد يُحفظ أو يُستورد يُسجَّل هنا حتى تؤكد قاعدة البيانات وصوله.
 * ما لم يُؤكد يبقى ظاهراً ويُعاد رفعه تلقائياً عند فتح الموقف، ولا يُمسح بوصول نسخة خالية من الخادم.
 * ────────────────────────────────────────────────────────────────────────── */
const PENDING_PREFIX = 'opdc_report_pending_';

function readPending(colName: string): any[] {
  if (typeof window === 'undefined' || !colName) return [];
  try {
    const raw = localStorage.getItem(`${PENDING_PREFIX}${colName}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function writePending(colName: string, list: any[]) {
  try {
    if (list.length === 0) localStorage.removeItem(`${PENDING_PREFIX}${colName}`);
    else localStorage.setItem(`${PENDING_PREFIX}${colName}`, JSON.stringify(list.slice(-2000)));
  } catch { /* ذاكرة المتصفح ممتلئة: يبقى الحفظ عبر قاعدة البيانات */ }
}

export function markPendingRecords(colName: string, records: any[]): void {
  if (typeof window === 'undefined' || !colName || !records?.length) return;
  const now = Date.now();
  const byId = new Map<string, any>(readPending(colName).map((r) => [String(r.id), r]));
  records.forEach((r) => { if (r && r.id && !r.isReportMeta) byId.set(String(r.id), { ...r, _pendingAt: now }); });
  writePending(colName, Array.from(byId.values()));
}

export function clearPendingRecords(colName: string, ids: string[]): void {
  if (typeof window === 'undefined' || !colName || !ids?.length) return;
  const drop = new Set(ids.map(String));
  const list = readPending(colName);
  const next = list.filter((r) => !drop.has(String(r.id)));
  if (next.length !== list.length) writePending(colName, next);
}

export function getPendingRecords(colName: string): any[] {
  return readPending(colName);
}

/** تحويل قيد محفوظ محلياً إلى صيغة قابلة للرفع (طوابع الوقت تُعاد من الخادم) */
export function toUploadableRecord(rec: any, serverTs: () => any): Record<string, any> {
  const out: Record<string, any> = {};
  Object.entries(rec || {}).forEach(([k, v]) => {
    if (k === '_pendingAt') return;
    if (v && typeof v === 'object' && !Array.isArray(v) && ('_methodName' in (v as any) || 'seconds' in (v as any))) {
      if (k === 'updatedAt' || k === 'createdAt') out[k] = serverTs();
      return;
    }
    if (v !== undefined) out[k] = v;
  });
  out.updatedAt = serverTs();
  return out;
}

/** فترة القيد (شهر/أسبوع/يوم) لمقارنة القيود المعلّقة بما في قاعدة البيانات */
export function recordPeriodKey(r: any): string {
  return String(r?.periodKey || r?.weekId || r?.periodDate || r?.periodMonth || r?.month || '').trim();
}

/** استيراد جديد لفترة يلغي أي نسخ معلّقة أقدم لنفس الفترة (حتى لا تعود بعد التحديث) */
export function dropPendingForPeriods(colName: string, periodKeys: string[]): void {
  if (typeof window === 'undefined' || !colName || !periodKeys?.length) return;
  const keys = new Set(periodKeys.filter(Boolean).map(String));
  const list = readPending(colName);
  const next = list.filter((r) => !keys.has(recordPeriodKey(r)) && !keys.has(String(r?.periodMonth || r?.month || '')));
  if (next.length !== list.length) writePending(colName, next);
}

/** وقت آخر تعديل لسجل من قاعدة البيانات (ميلي ثانية) */
export function serverRecordTimeMs(d: any): number {
  const t = d?.updatedAt ?? d?._serverUpdated ?? d?.timestamp;
  if (t?.toMillis) return t.toMillis();
  if (typeof t?.seconds === 'number') return t.seconds * 1000;
  if (typeof t === 'string' && !isNaN(Date.parse(t))) return Date.parse(t);
  return 0;
}

/**
 * هل القيد المعلّق قديم ولا يجوز رفعه؟ نعم إذا كان في قاعدة البيانات سجل لنفس الفترة أحدث منه
 * (أي أن الموقف أُعيد إدخاله أو استيراده بعد حفظ هذه النسخة).
 */
export function isPendingSuperseded(pending: any, serverDocsOfCollection: any[]): boolean {
  const pk = recordPeriodKey(pending);
  const at = Number(pending?._pendingAt || 0);
  if (!pk || !at) return false;
  return serverDocsOfCollection.some((d) => recordPeriodKey(d) === pk && serverRecordTimeMs(d) > at);
}
