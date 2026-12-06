// تطبيق إكمالات الموظفين المعلّقة على جدول الملاك.
// الموظف الذي يُرفض حفظه المباشر (لعدم مطابقة سجله) تُحفظ بياناته في staff_selffill_queue/{uid}.
// عند فتح جدول الملاك بحساب يملك تعديل الملاك تُطبَّق تلقائياً على سجله — تُملأ الحقول الفارغة فقط.
import { db } from '@/lib/firebase';
import { collection, doc, FieldPath, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { readStaffCache } from '@/lib/qualityRoster';
import { cleanPersonName, normalizeArabic } from '@/lib/syncEngine';

const isEmpty = (v: any) => {
  if (v === undefined || v === null) return true;
  const s = String(v).trim();
  return s === '' || s === '#NULL!' || s === '-' || s === '—' || s === 'غير محدد' || s === 'غير مسجل';
};

let running = false;

export async function applyPendingSelfFills(): Promise<{ applied: number; unmatched: number }> {
  if (running) return { applied: 0, unmatched: 0 };
  running = true;
  let applied = 0;
  let unmatched = 0;
  try {
    const snap = await getDocs(query(collection(db, 'staff_selffill_queue'), where('status', '==', 'pending')));
    const roster = readStaffCache() || [];
    for (const qd of snap.docs) {
      const q: any = qd.data() || {};
      const sheet: Record<string, string> = q.sheet || {};
      const sens: Record<string, string> = q.sensitive || {};

      // 1) تحديد سجل الموظف: المعرّفات المرسلة، ثم UID / اسم المستخدم / المعرّف الرسمي / الاسم الكامل (وحيد)
      const candidates: string[] = Array.from(new Set([...(q.targetIds || []), q.uid, q.employeeId, q.officialId].map((x: any) => String(x || '').trim()).filter(Boolean)));
      const uname = String(q.username || '').trim().toLowerCase();
      const nName = normalizeArabic(cleanPersonName(String(q.name || '')));
      const byRoster = roster.filter((r: any) =>
        (uname && String(r.username || '').toLowerCase() === uname) ||
        (q.officialId && String(r.officialId || r.id || '') === String(q.officialId)) ||
        (nName && normalizeArabic(cleanPersonName(String(r.name || r.fullName || ''))) === nName));
      if (byRoster.length === 1) {
        const r: any = byRoster[0];
        [r.firestoreDocId, r.id].map((x: any) => String(x || '').trim()).filter(Boolean).forEach((x) => { if (!candidates.includes(x)) candidates.push(x); });
      }

      let target: { col: string; id: string; data: any } | null = null;
      for (const id of candidates) {
        for (const col of ['quality_roster_hub', 'performance_staff_directory']) {
          const d = await getDoc(doc(db, col, id)).catch(() => null);
          if (d && d.exists()) { target = { col, id, data: d.data() }; break; }
        }
        if (target) break;
      }
      if (!target) { unmatched++; continue; }

      const nowIso = new Date().toISOString();
      const curSheet = target.data?.sheet || {};
      const args: any[] = [];
      Object.entries(sheet).forEach(([k, v]) => { if (String(v || '').trim() && isEmpty(curSheet[k])) args.push(new FieldPath('sheet', k), String(v).trim()); });
      if (args.length) {
        args.push('updatedAt', nowIso, 'updatedAtMs', Date.now(), 'selfFilledAt', nowIso);
        await (updateDoc as any)(doc(db, target.col, target.id), ...args);
      }

      if (Object.keys(sens).length) {
        const sRef = doc(db, 'staff_sensitive', target.id);
        const cur = await getDoc(sRef).catch(() => null);
        const curVals: Record<string, any> = (cur && cur.exists() && (cur.data() as any).values) || {};
        const toSet: Record<string, string> = {};
        Object.entries(sens).forEach(([k, v]) => { if (String(v || '').trim() && isEmpty(curVals[k])) toSet[k] = String(v).trim(); });
        if (Object.keys(toSet).length) {
          await setDoc(sRef, { name: String(target.data?.name || q.name || ''), values: toSet, updatedAt: nowIso }, { merge: true });
        }
      }

      await setDoc(doc(db, 'staff_selffill_queue', qd.id), { status: 'applied', appliedAt: nowIso, appliedTo: `${target.col}/${target.id}` }, { merge: true });
      applied++;
    }
  } catch (e) {
    console.warn('applyPendingSelfFills:', e);
  } finally {
    running = false;
  }
  return { applied, unmatched };
}
