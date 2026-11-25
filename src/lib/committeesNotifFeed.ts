// قراءة مُخففة لمجموعة اللجان لأغراض الإشعار الدوري فقط (كل 10 أيام).
// بدل مستمع لحظي كامل في كل جلسة: نقرأ من الكاش المحلي أولاً، ونجلب من الخادم
// مرة واحدة كل 6 ساعات كحد أقصى لكل متصفح. يقلل القراءات على Firestore بشكل كبير.
import { db } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';

const KEY = 'opdc_committees_notif_fetch_at';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

let inflight: Promise<any[]> | null = null;
let memo: any[] | null = null;
const CACHE_KEY = 'opdc_committees_notif_cache_v1';

function lastFetchAt(): number {
  try { return Number(localStorage.getItem(KEY) || 0) || 0; } catch { return 0; }
}
function markFetched() {
  try { localStorage.setItem(KEY, String(Date.now())); } catch {}
}

export function loadCommitteesForNotif(): Promise<any[]> {
  if (inflight) return inflight;
  inflight = (async () => {
    const ref = collection(db, 'committees');
    const fresh = Date.now() - lastFetchAt() < MAX_AGE_MS;
    if (fresh) {
      if (memo) return memo;
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        const arr = raw ? JSON.parse(raw) : null;
        if (Array.isArray(arr) && arr.length) { memo = arr; return arr; }
      } catch {}
    }
    const snap = await getDocs(ref);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    memo = list;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(list)); } catch {}
    markFetched();
    return list;
  })().finally(() => {
    setTimeout(() => { inflight = null; }, 5000);
  });
  return inflight;
}
