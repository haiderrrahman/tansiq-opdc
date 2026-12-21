// تطبيق تحديثات وإكمالات وتصحيحات الموظفين المعلّقة على جدول الملاك (تزامن كامل ثنائي الاتجاه).
// الموظف الذي يُرفض حفظه المباشر تُحفظ بياناته في staff_selffill_queue/{uid} (بما فيها التصحيحات والحقول الجديدة من الاستمارات).
// عند فتح جدول الملاك بحساب يملك تعديل الملاك تُطبَّق تلقائياً على سجله في quality_roster_hub و performance_staff_directory و staff_sensitive.
import { db } from '@/lib/firebase';
import { collection, doc, FieldPath, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { readStaffCache } from '@/lib/qualityRoster';
import { cleanPersonName, normalizeArabic } from '@/lib/syncEngine';

const SAFE_TOP_LEVEL_KEYS = new Set(['phone', 'education', 'jobTitle', 'birthDate', 'hireDate', 'grade', 'stage']);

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
      const topLevel: Record<string, string> = q.topLevel || {};
      const extraFormFields: Record<string, any> = q.extraFormFields || {};

      // 1) تحديد سجل الموظف: المعرّفات المرسلة، ثم UID / اسم المستخدم / المعرّف الرسمي / الاسم الكامل (وحيد)
      const candidates: string[] = Array.from(
        new Set([...(q.targetIds || []), q.uid, q.employeeId, q.officialId].map((x: any) => String(x || '').trim()).filter(Boolean))
      );
      const uname = String(q.username || '').trim().toLowerCase();
      const nName = normalizeArabic(cleanPersonName(String(q.name || '')));
      const byRoster = roster.filter((r: any) =>
        (uname && String(r.username || '').toLowerCase() === uname) ||
        (q.officialId && String(r.officialId || r.id || '') === String(q.officialId)) ||
        (nName && normalizeArabic(cleanPersonName(String(r.name || r.fullName || ''))) === nName)
      );
      if (byRoster.length === 1) {
        const r: any = byRoster[0];
        [r.firestoreDocId, r.id].map((x: any) => String(x || '').trim()).filter(Boolean).forEach((x) => {
          if (!candidates.includes(x)) candidates.push(x);
        });
      }

      const foundTargets: Array<{ col: string; id: string; data: any }> = [];
      for (const id of candidates) {
        for (const col of ['quality_roster_hub', 'performance_staff_directory']) {
          const d = await getDoc(doc(db, col, id)).catch(() => null);
          if (d && d.exists()) {
            foundTargets.push({ col, id, data: d.data() });
          }
        }
        if (foundTargets.length > 0) break;
      }
      if (foundTargets.length === 0) {
        unmatched++;
        continue;
      }

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const primary = foundTargets[0];

      for (const target of foundTargets) {
        const args: any[] = [];
        Object.entries(sheet).forEach(([k, v]) => {
          const sv = String(v ?? '').trim().slice(0, 300);
          if (sv) args.push(new FieldPath('sheet', k), sv);
        });
        Object.entries(extraFormFields).forEach(([k, v]) => {
          if (v && typeof v === 'object' && String(v.value ?? '').trim()) {
            args.push(new FieldPath('extraFormFields', k), {
              label: String(v.label || k).slice(0, 120),
              value: String(v.value).trim().slice(0, 300),
              formId: String(v.formId || ''),
              formTitle: String(v.formTitle || '').slice(0, 150),
              updatedAt: String(v.updatedAt || nowIso),
            });
          }
        });
        Object.entries(topLevel).forEach(([k, v]) => {
          const sv = String(v ?? '').trim().slice(0, 200);
          if (SAFE_TOP_LEVEL_KEYS.has(k) && sv) {
            args.push(k, sv);
          }
        });
        if (args.length) {
          args.push('updatedAt', nowIso, 'updatedAtMs', nowMs, 'selfFilledAt', nowIso);
          await (updateDoc as any)(doc(db, target.col, target.id), ...args);
        }
      }

      if (Object.keys(sens).length) {
        const sRef = doc(db, 'staff_sensitive', primary.id);
        const toSet: Record<string, string> = {};
        Object.entries(sens).forEach(([k, v]) => {
          const sv = String(v ?? '').trim().slice(0, 300);
          if (sv) toSet[k] = sv;
        });
        if (Object.keys(toSet).length) {
          await setDoc(sRef, { name: String(primary.data?.name || q.name || ''), values: toSet, updatedAt: nowIso }, { merge: true });
        }
      }

      await setDoc(
        doc(db, 'staff_selffill_queue', qd.id),
        { status: 'applied', appliedAt: nowIso, appliedTo: `${primary.col}/${primary.id}` },
        { merge: true }
      );
      applied++;
    }
  } catch (e) {
    console.warn('applyPendingSelfFills:', e);
  } finally {
    running = false;
  }
  return { applied, unmatched };
}
