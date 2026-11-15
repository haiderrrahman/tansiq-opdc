/**
 * إرسال تلقائي في الخلفية لكل ما حُفظ على الجهاز ولم يصل لقاعدة البيانات بعد:
 *  - قيود المواقف الدورية (opdc_report_pending_<المجموعة>)
 *  - الموقف الصباحي (opdc_morning_status_pending_<التاريخ>_<الشعبة>)
 * يعمل بعد فتح أي صفحة بلحظات، وكل دقيقة، وفور عودة الإنترنت — دون انتظار فتح الموقف نفسه.
 * لا يكتب فوق نسخة أحدث في السحابة (الموقف الصباحي يُقارن قبل الرفع).
 */
import { doc, getDoc, getDocs, setDoc, serverTimestamp, collection, query, where } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { getPendingRecords, clearPendingRecords, toUploadableRecord, isPendingSuperseded, recordPeriodKey } from '@/lib/branchReportBaseline';
import { unifiedDeptDocRef, isNewerMorningStatus, pendingKeyFor } from '@/lib/morningStatus';

const REPORT_PREFIX = 'opdc_report_pending_';
const MORNING_PREFIX = 'opdc_morning_status_pending_';
let running = false;

function keysWith(prefix: string): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) out.push(k);
    }
  } catch { /* */ }
  return out;
}

async function flushReports(): Promise<number> {
  let sent = 0;
  for (const key of keysWith(REPORT_PREFIX)) {
    const col = key.slice(REPORT_PREFIX.length);
    // نجلب سجلات الفترة من قاعدة البيانات مرة واحدة لكل فترة: لا نرفع نسخة أقدم مما هو محفوظ
    const serverByPeriod = new Map<string, any[]>();
    for (const rec of getPendingRecords(col)) {
      if (!rec?.id) continue;
      const pk = recordPeriodKey(rec);
      if (pk && !serverByPeriod.has(pk)) {
        try {
          const field = rec.periodKey ? 'periodKey' : (rec.weekId ? 'weekId' : (rec.periodDate ? 'periodDate' : 'periodMonth'));
          const snap = await getDocs(query(collection(db, col), where(field, '==', pk)));
          serverByPeriod.set(pk, snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch { serverByPeriod.set(pk, []); }
      }
      const serverDocs = serverByPeriod.get(pk) || [];
      if (serverDocs.some((d) => String(d.id) === String(rec.id))) { clearPendingRecords(col, [String(rec.id)]); continue; }
      if (isPendingSuperseded(rec, serverDocs)) { clearPendingRecords(col, [String(rec.id)]); continue; }
      try {
        await setDoc(doc(db, col, String(rec.id)), toUploadableRecord(rec, serverTimestamp), { merge: true });
        clearPendingRecords(col, [String(rec.id)]);
        sent++;
      } catch { /* يبقى معلّقاً ويُعاد في الدورة التالية */ }
    }
  }
  return sent;
}

async function flushMorning(): Promise<number> {
  let sent = 0;
  for (const key of keysWith(MORNING_PREFIX)) {
    const docId = key.slice(MORNING_PREFIX.length);
    const date = docId.slice(0, 10);
    const dept = docId.slice(11);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !dept) { try { localStorage.removeItem(key); } catch { /* */ } continue; }
    let local: any = null;
    try { local = JSON.parse(localStorage.getItem(`opdc_morning_status_${docId}`) || 'null'); } catch { /* */ }
    if (!local || !Array.isArray(local.records) || local.records.length === 0) { try { localStorage.removeItem(key); } catch { /* */ } continue; }
    try {
      const ref = unifiedDeptDocRef(date, dept);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const raw: any = snap.data();
        const cloud = raw?.statusData || raw;
        // في السحابة نسخة أحدث (حفظها زميل): لا نكتب فوقها
        if (!isNewerMorningStatus(cloud, local)) { localStorage.removeItem(pendingKeyFor(docId)); continue; }
      }
      const clean = JSON.parse(JSON.stringify({ ...local, id: docId, date, isSubmitted: true }));
      await setDoc(ref, clean, { merge: true });
      fetch('/api/morning-status/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId, statusData: clean }) }).catch(() => {});
      localStorage.removeItem(pendingKeyFor(docId));
      sent++;
    } catch { /* يُعاد لاحقاً */ }
  }
  return sent;
}

export async function flushPendingWrites(): Promise<number> {
  if (running || typeof window === 'undefined') return 0;
  if (navigator.onLine === false || !auth.currentUser) return 0;
  running = true;
  try {
    return (await flushReports()) + (await flushMorning());
  } finally {
    running = false;
  }
}

/** يُشغَّل مرة واحدة من مزود الواجهة */
export function startPendingSync(): () => void {
  if (typeof window === 'undefined') return () => {};
  const run = () => { flushPendingWrites().catch(() => {}); };
  const t0 = window.setTimeout(run, 4000);
  const timer = window.setInterval(run, 60000);
  window.addEventListener('online', run);
  return () => { window.clearTimeout(t0); window.clearInterval(timer); window.removeEventListener('online', run); };
}
