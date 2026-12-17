"use client";
/**
 * useArchiveDB - نظام الأرشفة الهجين
 * - Firebase Firestore → بيانات السجلات (النصوص والأرقام)
 * - IndexedDB → مقابض الملفات المحلية (FileSystemFileHandle) فقط
 * - الملفات تبقى على جهاز المستخدم ولا تُرفع للسيرفر أبداً
 */
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { useEffect, useState, useCallback, useRef } from 'react';
import { db } from '@/lib/firebase';
import { logActivity } from '@/lib/activityLog';
import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp, writeBatch, getDocs
} from 'firebase/firestore';

const COLLECTION = 'logistics_archives';

// ── IndexedDB for FileSystemFileHandle storage ────────────────────────────────
const IDB_NAME = 'opdc_archive_handles_v2';
const IDB_VER = 1;
const STORE = 'file_handles';

async function openHandleDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VER);
    req.onupgradeneeded = (e: any) => {
      e.target.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = (e: any) => resolve(e.target.result);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function saveFileHandle(id: string, handle: FileSystemFileHandle, fileName: string): Promise<void> {
  const idb = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ id, handle, fileName });
    tx.oncomplete = () => resolve();
    tx.onerror = (e: any) => reject(e.target.error);
  });
}

async function getFileHandle(id: string): Promise<{ handle: FileSystemFileHandle; fileName: string } | null> {
  const idb = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = (e: any) => resolve(e.target.result || null);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function deleteFileHandle(id: string): Promise<void> {
  const idb = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = (e: any) => reject(e.target.error);
  });
}

// ── Types ─────────────────────────────────────────────────────────────────────
export interface ArchiveRecord {
  id: string;
  serialNumber?: string;
  incomingBookNo?: string;
  incomingBookDate?: string;
  incomingSource?: string;
  incomingSection?: string;
  incomingDate?: string;
  subject?: string;
  committeeChair?: string;
  category?: string;
  referredTo?: string;
  saveLocation?: string;
  notes?: string;
  outgoingBookNo?: string;
  outgoingBookDate?: string;
  outgoingDestination?: string;
  hasOutgoing?: boolean;
  isStandaloneOutgoing?: boolean;
  needsFollowUp?: boolean;
  // Local file references (stored in IndexedDB, not Firebase)
  incomingFileRef?: string;   // IndexedDB key
  incomingFileName?: string;  // Display name
  outgoingFileRef?: string;
  outgoingFileName?: string;
  // Legacy support
  localFileName?: string;     // For imported records (just filename, no handle)
  createdAt?: any;
  updatedAt?: any;
}

// ── Main Hook ─────────────────────────────────────────────────────────────────
export function useArchiveDB() {
  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Real-time listener from Firebase
  useEffect(() => {
    const q = query(collection(db, COLLECTION), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setRecords(snap.docs.map(d => ({ id: d.id, ...d.data() } as ArchiveRecord)));
      setLoading(false);
    }, (err) => {
      console.error('Firestore error:', err);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // ── Add record ──────────────────────────────────────────────────────────────
  const addEntry = useCallback(async (
    data: Omit<ArchiveRecord, 'id'>,
    incomingFileHandle?: FileSystemFileHandle,
    outgoingFileHandle?: FileSystemFileHandle,
  ): Promise<string> => {
    const payload: any = { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };

    // Save file handles to IndexedDB (NOT Firebase)
    const tempId = `tmp_${Date.now()}`;
    if (incomingFileHandle) {
      const refKey = `inc_${tempId}`;
      await saveFileHandle(refKey, incomingFileHandle, incomingFileHandle.name);
      payload.incomingFileRef = refKey;
      payload.incomingFileName = incomingFileHandle.name;
    }
    if (outgoingFileHandle) {
      const refKey = `out_${tempId}`;
      await saveFileHandle(refKey, outgoingFileHandle, outgoingFileHandle.name);
      payload.outgoingFileRef = refKey;
      payload.outgoingFileName = outgoingFileHandle.name;
    }

    const docRef = await addDoc(collection(db, COLLECTION), payload);

    // Update the IndexedDB keys to use the real Firestore ID
    if (incomingFileHandle && payload.incomingFileRef) {
      const newKey = `inc_${docRef.id}`;
      const old = await getFileHandle(payload.incomingFileRef);
      if (old) {
        await saveFileHandle(newKey, old.handle, old.fileName);
        await deleteFileHandle(payload.incomingFileRef);
        await updateDoc(docRef, { incomingFileRef: newKey });
      }
    }
    if (outgoingFileHandle && payload.outgoingFileRef) {
      const newKey = `out_${docRef.id}`;
      const old = await getFileHandle(payload.outgoingFileRef);
      if (old) {
        await saveFileHandle(newKey, old.handle, old.fileName);
        await deleteFileHandle(payload.outgoingFileRef);
        await updateDoc(docRef, { outgoingFileRef: newKey });
      }
    }

    try {
      await logActivity(
        null,
        'إضافة سجل أرشفة',
        `تمت إضافة قيد أرشفة جديد (كتاب وارد: ${payload.incomingBookNo || '-'} / صادر: ${payload.outgoingBookNo || '-'} - ${payload.subject || 'بدون موضوع'})`,
        {
          recordId: docRef.id,
          incomingBookNo: payload.incomingBookNo,
          outgoingBookNo: payload.outgoingBookNo,
          subject: payload.subject,
          hasIncomingFile: Boolean(payload.incomingFileName),
          hasOutgoingFile: Boolean(payload.outgoingFileName)
        }
      );
    } catch (_) {}

    return docRef.id;
  }, []);

  // ── Edit record ─────────────────────────────────────────────────────────────
  const editEntry = useCallback(async (
    id: string,
    data: Partial<ArchiveRecord>,
    incomingFileHandle?: FileSystemFileHandle,
    outgoingFileHandle?: FileSystemFileHandle,
  ): Promise<void> => {
    const updates: any = { ...data, updatedAt: serverTimestamp() };

    if (incomingFileHandle) {
      const refKey = `inc_${id}`;
      await saveFileHandle(refKey, incomingFileHandle, incomingFileHandle.name);
      updates.incomingFileRef = refKey;
      updates.incomingFileName = incomingFileHandle.name;
    }
    if (outgoingFileHandle) {
      const refKey = `out_${id}`;
      await saveFileHandle(refKey, outgoingFileHandle, outgoingFileHandle.name);
      updates.outgoingFileRef = refKey;
      updates.outgoingFileName = outgoingFileHandle.name;
    }

    await updateDoc(doc(db, COLLECTION, id), updates);

    try {
      await logActivity(
        null,
        'تعديل سجل أرشفة',
        `تم تعديل قيد أرشفة (المعرف: ${id}) ${updates.subject ? `- الموضوع: ${updates.subject}` : ''}`,
        {
          recordId: id,
          ...updates
        }
      );
    } catch (_) {}
  }, []);

  // ── Attach local file (from folder) to existing record ──────────────────────
  const attachLocalFile = useCallback(async (
    recordId: string,
    fileHandle: FileSystemFileHandle,
    type: 'incoming' | 'outgoing',
  ): Promise<void> => {
    const refKey = `${type === 'incoming' ? 'inc' : 'out'}_${recordId}`;
    await saveFileHandle(refKey, fileHandle, fileHandle.name);
    await updateDoc(doc(db, COLLECTION, recordId), {
      [`${type}FileRef`]: refKey,
      [`${type}FileName`]: fileHandle.name,
      updatedAt: serverTimestamp(),
    });

    try {
      await logActivity(
        null,
        'إرفاق ملف في الأرشفة',
        `تم إرفاق مستند محلي (${fileHandle.name}) بالقيد ${recordId} كملف ${type === 'incoming' ? 'وارد' : 'صادر'}`,
        {
          recordId,
          fileName: fileHandle.name,
          type
        }
      );
    } catch (_) {}
  }, []);

  // ── Delete record ───────────────────────────────────────────────────────────
  const removeEntry = useCallback(async (record: ArchiveRecord): Promise<void> => {
    if (record.incomingFileRef) await deleteFileHandle(record.incomingFileRef).catch(() => {});
    if (record.outgoingFileRef) await deleteFileHandle(record.outgoingFileRef).catch(() => {});
    await deleteDoc(doc(db, COLLECTION, record.id));

    try {
      await logActivity(
        null,
        'حذف سجل أرشفة',
        `تم حذف قيد أرشفة (${record.subject || record.incomingBookNo || record.id})`,
        {
          recordId: record.id,
          subject: record.subject,
          incomingBookNo: record.incomingBookNo
        }
      );
    } catch (_) {}
  }, []);

  // ── Open local file ─────────────────────────────────────────────────────────
  const openFile = useCallback(async (
    record: ArchiveRecord,
    type: 'incoming' | 'outgoing',
    folderFiles?: Map<string, FileSystemFileHandle>,
  ): Promise<void> => {
    const refKey = type === 'incoming' ? record.incomingFileRef : record.outgoingFileRef;
    const fileName = type === 'incoming' ? record.incomingFileName : record.outgoingFileName;

    // Try IndexedDB handle first
    if (refKey) {
      const saved = await getFileHandle(refKey);
      if (saved) {
        try {
          const perm = await (saved.handle as any).queryPermission({ mode: 'read' });
          if (perm === 'granted' || await (saved.handle as any).requestPermission({ mode: 'read' }) === 'granted') {
            const file = await saved.handle.getFile();
            const url = URL.createObjectURL(file);
            openInWindow(url, file.type, saved.fileName);
            return;
          }
        } catch (e) { /* fall through */ }
      }
    }

    // Try folder files map (from useLocalFolder)
    const lookupName = fileName || record.localFileName;
    if (lookupName && folderFiles) {
      const handle = folderFiles.get(lookupName);
      if (handle) {
        try {
          const file = await handle.getFile();
          const url = URL.createObjectURL(file);
          openInWindow(url, file.type, lookupName);
          return;
        } catch (e) { /* fall through */ }
      }
    }

    globalShowAlert(`عذراً، المرفق "${lookupName || 'غير معروف'}" غير متوفر على هذا الجهاز.\nالمرفقات تُحفظ محلياً على الجهاز الذي رُفعت منه فقط لأسباب أمنية.\nإذا كنت على نفس الجهاز، يرجى ربط مجلد السكنر أولاً.`);
  }, []);

  // ── Bulk import from Excel data (Smart Upsert) ──────────────────────────────
  const bulkImport = useCallback(async (
    rows: Array<{
      subject: string;
      incomingBookNo: string;
      incomingBookDate: string;
      incomingSource: string;
      incomingDate: string;
      notes?: string;
      localFileName?: string;
    }>,
    onProgress?: (done: number, total: number) => void,
  ): Promise<number> => {
    // نجلب جميع السجلات الحالية للمقارنة لتجنب التكرار
    const q = query(collection(db, COLLECTION));
    const snap = await getDocs(q);
    const existingRecords = new Map<string, any>();
    
    // نعتمد على مفتاح مركب لضمان التفرد: رقم الكتاب + تاريخه + مصدره
    const generateKey = (no: string, date: string, source: string) => 
      `${String(no).trim()}_${String(date).trim()}_${String(source).trim()}`.toLowerCase();

    snap.docs.forEach(d => {
      const data = d.data();
      const key = generateKey(data.incomingBookNo || '', data.incomingBookDate || '', data.incomingSource || '');
      existingRecords.set(key, { id: d.id, ...data });
    });

    const BATCH_SIZE = 450;
    let count = 0;
    const total = rows.length;

    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      const chunk = rows.slice(i, i + BATCH_SIZE);
      for (const row of chunk) {
        const key = generateKey(row.incomingBookNo, row.incomingBookDate, row.incomingSource);
        const existing = existingRecords.get(key);

        if (existing) {
          // تحديث السجل الموجود مع الحفاظ على المرفقات
          const ref = doc(db, COLLECTION, existing.id);
          batch.update(ref, {
            ...row,
            updatedAt: serverTimestamp(),
            importedFromExcel: true,
          });
        } else {
          // إضافة سجل جديد
          const ref = doc(collection(db, COLLECTION));
          batch.set(ref, {
            ...row,
            serialNumber: String(i + count + 1),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            importedFromExcel: true,
          });
        }
        count++;
      }
      await batch.commit();
      onProgress?.(Math.min(i + BATCH_SIZE, total), total);
    }
    return count;
  }, []);

  return {
    records,
    loading,
    addEntry,
    editEntry,
    editRecord: editEntry,
    removeEntry,
    attachLocalFile,
    openFile,
    bulkImport,
  };
}

// ── Helper ────────────────────────────────────────────────────────────────────
function openInWindow(url: string, mimeType: string, name: string) {
  const win = window.open('', '_blank');
  if (!win) { globalShowAlert('يرجى السماح بالنوافذ المنبثقة.'); return; }
  if (mimeType === 'application/pdf' || name.endsWith('.pdf')) {
    win.document.write(`<html><head><title>${name}</title></head><body style="margin:0">
      <embed src="${url}" type="application/pdf" width="100%" height="100%"/>
    </body></html>`);
  } else {
    win.document.write(`<html><head><title>${name}</title></head><body style="margin:0;background:#1e1e1e;display:flex;align-items:center;justify-content:center;min-height:100vh">
      <img src="${url}" style="max-width:100%;max-height:100vh"/>
    </body></html>`);
  }
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
