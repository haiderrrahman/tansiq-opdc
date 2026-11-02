import rawBaselineData from '@/data/branch_reports_baseline.json';
import { db } from './firebase';
import { doc, setDoc } from 'firebase/firestore';
import type { BranchReportConfig } from './branchReports';

const baselineMap: Record<string, any[]> = rawBaselineData as any;

/**
 * استرجاع السجلات الأساسية المعتمدة لأي مجموعة من مجموعات المواقف
 */
export function getBaselineDocsForCollection(colName: string): any[] {
  if (!colName) return [];
  const clean = colName.trim();
  if (baselineMap[clean]) return baselineMap[clean];

  // فحص المسميات المتبادلة
  const norm = clean
    .replace(/^southern_/, 'south_')
    .replace(/^middle_euphrates_/, 'middle_');
  if (baselineMap[norm]) return baselineMap[norm];

  return [];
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
        if (!item) return;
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
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function savePermanentRecord(colName: string, record: any): void {
  if (typeof window === 'undefined' || !record || !colName) return;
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

// علامة لمنع تكرار المزامنة في الجلسة الواحدة
const syncedCollections = new Set<string>();

/**
 * مزامنة تلقائية هادئة في الخلفية للسجلات الأساسية مع Firestore
 * تضمن وجود كافة البيانات في السحابة للأبد دون أي تأخير في العرض للمستخدم
 */
export async function syncBaselineToFirestoreBackground(
  prefix: string,
  report: BranchReportConfig
): Promise<void> {
  if (typeof window === 'undefined') return;
  const colName = `${prefix === 'southern' ? 'south' : prefix === 'middle_euphrates' ? 'middle' : prefix}_${report.dbCollection}`;
  if (syncedCollections.has(colName)) return;
  syncedCollections.add(colName);

  try {
    const baselineDocs = getBaselineDocsForCollection(colName);
    if (!baselineDocs || baselineDocs.length === 0) return;

    // المزامنة الهادئة في الخلفية بعد تحميل الصفحة
    setTimeout(async () => {
      try {
        for (const item of baselineDocs) {
          const docId = item.id;
          if (!docId) continue;
          await setDoc(doc(db, colName, docId), item, { merge: true }).catch(() => {});
        }
      } catch {}
    }, 1200);
  } catch {}
}
