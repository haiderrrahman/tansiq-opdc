/**
 * عدّاد خفيف بدل onSnapshot(...).size
 * الاستماع اللحظي لمجموعة كاملة فقط لمعرفة عدد وثائقها كان يُحتسب قراءةً لكل وثيقة مع كل فتح للصفحة
 * (السبب الرئيسي لتجاوز حد القراءات اليومي المجاني). العدّ من الخادم يُحتسب قراءة واحدة لكل 1000 وثيقة،
 * ويُعاد كل 5 دقائق ويُشارك بين الصفحات.
 */
import { getCountFromServer, queryEqual, type Query } from 'firebase/firestore';

const REFRESH_MS = 5 * 60 * 1000;
type Entry = { q: Query; value: number | null; at: number; inflight: Promise<number> | null };
const cache: Entry[] = [];

function entryFor(q: Query): Entry {
  let e = cache.find((x) => {
    try { return queryEqual(x.q, q); } catch { return false; }
  });
  if (!e) {
    e = { q, value: null, at: 0, inflight: null };
    cache.push(e);
  }
  return e;
}

async function fetchCount(e: Entry): Promise<number> {
  if (e.value !== null && Date.now() - e.at < REFRESH_MS) return e.value;
  if (!e.inflight) {
    e.inflight = getCountFromServer(e.q)
      .then((snap) => {
        e.value = snap.data().count;
        e.at = Date.now();
        return e.value;
      })
      .finally(() => { e.inflight = null; });
  }
  return e.inflight;
}

export function subscribeCount(q: Query, onCount: (n: number) => void, onError?: (err: any) => void): () => void {
  let alive = true;
  const e = entryFor(q);
  if (e.value !== null) onCount(e.value);
  const run = () => {
    fetchCount(e)
      .then((n) => { if (alive) onCount(n); })
      .catch((err) => { if (alive && onError) onError(err); });
  };
  run();
  const timer = setInterval(run, REFRESH_MS);
  return () => {
    alive = false;
    clearInterval(timer);
  };
}
