/**
 * ساعة موحّدة للنظام: وقت الخادم بتوقيت بغداد، لا ساعة الجهاز.
 * السبب: جهاز ساعته أو تاريخه غير مضبوط كان يرسل الموقف الصباحي بتاريخ خاطئ فيظهر «مرسول» عنده
 * ولا يظهر عند وحدة البصمة (التي تعرض تاريخ اليوم الصحيح).
 */
const KEY = 'opdc_clock_offset_ms';
let offsetMs = 0;
let synced = false;
let syncing: Promise<void> | null = null;

if (typeof window !== 'undefined') {
  try {
    const v = Number(localStorage.getItem(KEY));
    if (isFinite(v)) offsetMs = v;
  } catch { /* */ }
}

/** الوقت الحالي المصحَّح (ميلي ثانية) */
export function nowMs(): number {
  return Date.now() + offsetMs;
}

/** فرق ساعة الجهاز عن الخادم بالدقائق (موجب = الجهاز متأخر) */
export function clockSkewMinutes(): number {
  return Math.round(offsetMs / 60000);
}

export function isClockSynced(): boolean {
  return synced;
}

/** تاريخ اليوم YYYY-MM-DD بتوقيت بغداد حسب وقت الخادم */
export function baghdadDateString(ms: number = nowMs()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baghdad', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  } catch {
    const d = new Date(ms + 3 * 3600000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
}

export function syncServerClock(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const t0 = Date.now();
      const r = await fetch(`/api/time?_t=${t0}`, { cache: 'no-store' });
      const j = await r.json();
      const t1 = Date.now();
      if (typeof j?.now === 'number' && t1 - t0 < 15000) {
        const off = j.now - (t0 + t1) / 2;
        // فروق أقل من دقيقتين لا تؤثر — نتجاهلها حتى لا نتأثر بتأخير الشبكة
        offsetMs = Math.abs(off) >= 120000 ? Math.round(off) : 0;
        synced = true;
        try { localStorage.setItem(KEY, String(offsetMs)); } catch { /* */ }
        try { window.dispatchEvent(new CustomEvent('opdc_clock_synced', { detail: { offsetMs } })); } catch { /* */ }
      }
    } catch { /* بلا اتصال: نبقى على آخر فرق معروف */ }
    finally { setTimeout(() => { syncing = null; }, 5 * 60000); }
  })();
  return syncing;
}

if (typeof window !== 'undefined') {
  syncServerClock();
  window.addEventListener('focus', () => { if (!syncing) syncServerClock(); });
}
