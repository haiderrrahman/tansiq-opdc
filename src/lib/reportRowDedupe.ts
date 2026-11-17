/**
 * توحيد قيود الموقف بنفس قاعدة عارض المواقف في الشعب (SharedReportViewer) حرفياً،
 * حتى يطابق «الموقف الكلي» في صفحة مدير القسم ما تراه كل شعبة عندها بالضبط:
 *  1) لكل (الفترة + الفرع + موضوع القيد) يبقى القيد الأحدث فقط.
 *  2) النسخة المصفّرة القديمة لقيد له نسخة أحدث فيها أرقام تُستبعد.
 * (المنطق منسوخ من العارض عمداً دون تعديل العارض نفسه.)
 */
const normalizeBranchName = (b: any) => String(b || '')
  .replace(/^فرع\s+/, '')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .trim()
  .toLowerCase();

const SUBJECT_META_KEYS = new Set([
  'id', 'branch', 'notes', 'month', 'periodMonth', 'reportMonth', 'selectedMonth', 'year', 'periodKey',
  'week', 'weekNumber', 'weekId', 'date', 'periodDate', 'createdAt', 'updatedAt', 'timestamp',
  'isReportMeta', '_localUpdated', 'updatedBy', 'createdBy', 'source', 'importedAt', 'excelImported',
]);

const shortHash = (str: string): string => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
};

const getPayloadSubject = (p: any): string => {
  if (!p) return '';
  const known = String(
    p.product || p.projectName || p.stationName || p.orderNumber || p.committeeName || p.tankerType || p.department || p.title || ''
  ).trim();
  if (known) return known;
  const parts = Object.keys(p)
    .filter((k) => !SUBJECT_META_KEYS.has(k))
    .sort()
    .map((k) => {
      const v = p[k];
      if (v === null || v === undefined) return '';
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v).trim();
      return '';
    })
    .filter(Boolean);
  if (parts.length === 0) return '';
  const full = parts.join('|');
  const readable = parts.find((x) => isNaN(Number(x))) || parts[0];
  return `${String(readable).slice(0, 30)}_${shortHash(full)}`;
};

const getRowSubjectKey = (r: any): string => {
  if (!r) return '';
  const b = normalizeBranchName(r.branch);
  const p = getPayloadSubject(r)
    .toLowerCase()
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, '_');
  return `${b}___${p}`;
};

export const extractDocTimeSecs = (docItem: any): number => {
  if (!docItem) return 0;
  const raw = docItem._serverUpdated || docItem._localUpdated || docItem.updatedAt || docItem.timestamp || docItem.createdAt;
  if (!raw) return 0;
  if (typeof raw === 'number') return raw > 1e11 ? Math.floor(raw / 1000) : raw;
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    return isNaN(ms) ? 0 : Math.floor(ms / 1000);
  }
  if (typeof raw?.seconds === 'number') return raw.seconds;
  if (typeof raw?._seconds === 'number') return raw._seconds;
  if (typeof raw?.toMillis === 'function') return Math.floor(raw.toMillis() / 1000);
  return 0;
};

export function dedupeReportRows(rows: any[]): any[] {
  const mergedMap = new Map<string, any>();
  const subjectPeriodMap = new Map<string, any>();

  (rows || []).forEach((d) => {
    if (!d || d.isReportMeta) return;
    const pKey = String(d.periodKey || d.weekId || d.month || d.periodMonth || d.date || '');
    const subjKey = getRowSubjectKey(d);
    const dedupeKey = `${pKey}___${subjKey}`;

    if (dedupeKey && dedupeKey !== '______') {
      const existing = subjectPeriodMap.get(dedupeKey);
      if (!existing) {
        subjectPeriodMap.set(dedupeKey, d);
        mergedMap.set(d.id || dedupeKey, d);
      } else if (extractDocTimeSecs(d) >= extractDocTimeSecs(existing)) {
        mergedMap.delete(existing.id || dedupeKey);
        subjectPeriodMap.set(dedupeKey, d);
        mergedMap.set(d.id || dedupeKey, d);
      }
    } else {
      const id = d.id || `${d.branch || ''}_${d.product || ''}_${d.weekId || d.month || ''}_${JSON.stringify(d)}`;
      if (!mergedMap.has(id)) mergedMap.set(id, d);
    }
  });

  const mergedList = Array.from(mergedMap.values());
  const numOrEmptyZero = (v: any) => v === '' || v === null || v === undefined || Number(String(v).replace(/,/g, '')) === 0;
  const isAllZero = (d: any) => {
    const nums = Object.keys(d).filter((k) => !SUBJECT_META_KEYS.has(k) && !k.startsWith('_') && (typeof d[k] === 'number' || (typeof d[k] === 'string' && /^[\d,.\s]*$/.test(d[k]))));
    return nums.length > 0 && nums.every((k) => numOrEmptyZero(d[k]));
  };
  const sibKey = (d: any) => `${String(d.periodKey || d.weekId || d.month || d.periodMonth || d.date || '')}___${normalizeBranchName(d.branch)}___${String(getPayloadSubject(d)).replace(/_[0-9a-f]{1,8}$/, '')}___${String(d.notes || '').trim()}`;
  const newestNonZero = new Map<string, number>();
  mergedList.forEach((d) => {
    if (!isAllZero(d)) { const k = sibKey(d); newestNonZero.set(k, Math.max(newestNonZero.get(k) || 0, extractDocTimeSecs(d))); }
  });
  return mergedList.filter((d) => {
    if (!isAllZero(d)) return true;
    const t = newestNonZero.get(sibKey(d));
    return !(t !== undefined && t >= extractDocTimeSecs(d));
  });
}

/* ───────── مجموعات تأكّد وصول نسختها من قاعدة البيانات في هذه الجلسة ─────────
 * بعد وصول نسخة الخادم لمجموعة، تُعتمد وحدها ولا تُخلط بنسخ المتصفح القديمة
 * (قيود حُذفت أو استُبدلت في الشعبة كانت تبقى في ذاكرة المتصفح وتدخل في مجموع الموقف الكلي).
 */
const serverLoaded = new Set<string>();
export const markCollectionServerLoaded = (name: string) => { if (name) serverLoaded.add(name); };
export const isCollectionServerLoaded = (name: string) => serverLoaded.has(name);
export const resetServerLoadedCollections = () => serverLoaded.clear();
