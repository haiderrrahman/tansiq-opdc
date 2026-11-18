'use client';

import { collection, doc, getDoc, onSnapshot, setDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  DEFAULT_SHEET_COLUMNS, SENSITIVE_COLLECTION, SHEET_SCHEMA_DOC, columnFromHeader, normHeader, type SheetColumn,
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
export function listenSheetSchema(cb: (cols: SheetColumn[], meta: { lastImportAt?: string; saved: boolean }) => void) {
  return onSnapshot(schemaRef(), (snap) => {
    const data = snap.exists() ? snap.data() : null;
    const cols = cleanColumns(data?.columns);
    cb(cols.length ? cols : DEFAULT_SHEET_COLUMNS, { lastImportAt: data?.lastImportAt, saved: cols.length > 0 });
  }, () => cb(DEFAULT_SHEET_COLUMNS, { saved: false }));
}

export async function saveSheetSchema(columns: SheetColumn[], extra?: Record<string, any>) {
  await setDoc(schemaRef(), { columns: cleanColumns(columns), updatedAt: new Date().toISOString(), ...(extra || {}) }, { merge: true });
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
