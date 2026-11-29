'use client';

import { collection, doc, getDoc, onSnapshot, setDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  DEFAULT_SHEET_COLUMNS, EXTRA_COLUMNS, calcKindOf, formKeyForHeader, SENSITIVE_COLLECTION, SHEET_SCHEMA_DOC, columnFromHeader, normHeader, type SheetColumn,
} from '@/lib/staffSheet';

const schemaRef = () => doc(db, SHEET_SCHEMA_DOC[0], SHEET_SCHEMA_DOC[1]);

const cleanColumns = (cols: any): SheetColumn[] =>
  (Array.isArray(cols) ? cols : [])
    .filter((c) => c && c.key && c.label)
    .map((c) => {
      const out: SheetColumn = { key: String(c.key), label: String(c.label) };
      if (c.bind) out.bind = c.bind;
      if (c.sensitive) out.sensitive = true;
      if (c.source) out.source = String(c.source);
      if (c.formKey) out.formKey = String(c.formKey);
      return out;
    });

/** الاستماع لأعمدة جدول الملاك (أو الافتراضية إن لم تُحفظ بعد) */
export function listenSheetSchema(cb: (cols: SheetColumn[], meta: { lastImportAt?: string; saved: boolean; grouped?: boolean }) => void) {
  return onSnapshot(schemaRef(), (snap) => {
    const data = snap.exists() ? snap.data() : null;
    const cols = cleanColumns(data?.columns).map((c) => {
      if (c.formKey) return c;
      const extraMatch = EXTRA_COLUMNS.find((x) => x.key === c.key);
      const fk = extraMatch?.formKey || formKeyForHeader(c.source || c.label);
      return fk ? { ...c, formKey: fk } : c;
    });
    // أعمدة النظام والاستمارة الجديدة (مثل الحالة الوظيفية، الأطفال، المرحلة، الشمول بالقوانين، الأقليات، السكن)
    // تُضاف تلقائياً للعرض إن لم تكن بالأعمدة المحفوظة ولم تُحذف عمداً
    const removed = new Set<string>(Array.isArray(data?.removedKeys) ? data.removedKeys : []);
    let withSys = cols.length
      ? [
          ...cols,
          ...EXTRA_COLUMNS.filter(
            (x) =>
              (x.key.startsWith('sys_') || x.key.startsWith('f_')) &&
              !removed.has(x.key) &&
              !cols.some((c) => c.key === x.key || (calcKindOf(x) && calcKindOf(c) === calcKindOf(x)))
          ),
        ]
      : DEFAULT_SHEET_COLUMNS;
    // عمود «لغاية تاريخ» يظهر مباشرة بجانب عمود الحالة الوظيفية (إن لم يُرتَّب يدوياً)
    ['sys_statusUntil', 'sys_statusNote'].forEach((key, off) => {
      if (!cols.length || cols.some((c) => c.key === key)) return;
      const u = withSys.find((c) => c.key === key);
      const si = withSys.findIndex((c) => c.key === 'sys_status');
      if (u && si >= 0) { withSys = withSys.filter((c) => c !== u); withSys.splice(si + 1 + off, 0, u); }
    });
    cb(withSys, { lastImportAt: data?.lastImportAt, saved: cols.length > 0, grouped: Boolean(data?.columnsGroupedV1) });
  }, () => cb(DEFAULT_SHEET_COLUMNS, { saved: false }));
}

export async function saveSheetSchema(columns: SheetColumn[], extra?: Record<string, any>, opts?: { trackRemoved?: boolean }) {
  const payload: Record<string, any> = { columns: cleanColumns(columns), updatedAt: new Date().toISOString(), ...(extra || {}) };
  if (opts?.trackRemoved) {
    // أعمدة النظام والاستمارة المحذوفة عمداً من «إدارة الأعمدة» تُسجَّل حتى لا تعود تلقائياً
    const keys = new Set(columns.map((c) => c.key));
    payload.removedKeys = EXTRA_COLUMNS.filter((x) => (x.key.startsWith('sys_') || x.key.startsWith('f_')) && !keys.has(x.key)).map((x) => x.key);
  }
  await setDoc(schemaRef(), payload, { merge: true });
}

/** إضافة أعمدة الملف غير الموجودة في الجدول (بنهاية الأعمدة) وتسجيل وقت آخر استيراد */
export async function ensureSheetColumns(headers: string[], importAt: string) {
  const snap = await getDoc(schemaRef()).catch(() => null);
  const saved = cleanColumns(snap && snap.exists() ? snap.data()?.columns : null);
  const cols = saved.length ? saved : [...DEFAULT_SHEET_COLUMNS];
  const known = new Set(cols.map((c) => c.source).filter(Boolean));
  const keys = new Set(cols.map((c) => c.key));
  headers.forEach((h) => {
    const c = columnFromHeader(h);
    if (!c.source || known.has(normHeader(h)) || keys.has(c.key)) return;
    cols.push(c);
    known.add(c.source);
    keys.add(c.key);
  });
  await saveSheetSchema(cols, { lastImportAt: importAt });
}

/** البيانات الحساسة: تُقرأ فقط لمن تسمح له القواعد (المخولون بتعديل الملاك) */
export function listenSensitive(cb: (map: Record<string, Record<string, any>>, denied: boolean) => void) {
  return onSnapshot(collection(db, SENSITIVE_COLLECTION), (snap) => {
    const map: Record<string, Record<string, any>> = {};
    snap.docs.forEach((d) => { map[d.id] = (d.data()?.values || {}) as Record<string, any>; });
    cb(map, false);
  }, () => cb({}, true));
}

export async function saveSensitiveBulk(entries: Record<string, { name: string; values: Record<string, any> }>) {
  const ids = Object.keys(entries);
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => {
      b.set(doc(db, SENSITIVE_COLLECTION, id), { name: entries[id].name, values: entries[id].values, updatedAt: serverTimestamp() }, { merge: true });
    });
    await b.commit();
  }
}
