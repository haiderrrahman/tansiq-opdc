"use client";
import { useEffect, useState, useCallback } from 'react';

const DB_NAME = 'opdc_archive_db';
const DB_VERSION = 2;
const RECORDS_STORE = 'archive_records';
const FILES_STORE = 'archive_files';

// Open IndexedDB
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e: any) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(RECORDS_STORE)) {
        const store = db.createObjectStore(RECORDS_STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('type', 'type', { unique: false });
        store.createIndex('date', 'incomingBookDate', { unique: false });
        store.createIndex('serialNumber', 'serialNumber', { unique: false });
      }
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = (e: any) => resolve(e.target.result);
    request.onerror = (e: any) => reject(e.target.error);
  });
}

async function getAllRecords(): Promise<any[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECORDS_STORE, 'readonly');
    const req = tx.objectStore(RECORDS_STORE).getAll();
    req.onsuccess = (e: any) => resolve(e.target.result || []);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function addRecord(record: any): Promise<number> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECORDS_STORE, 'readwrite');
    const req = tx.objectStore(RECORDS_STORE).add({ ...record, createdAt: new Date().toISOString() });
    req.onsuccess = (e: any) => resolve(e.target.result);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function updateRecord(id: number, record: any): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECORDS_STORE, 'readwrite');
    const req = tx.objectStore(RECORDS_STORE).put({ ...record, id, updatedAt: new Date().toISOString() });
    req.onsuccess = () => resolve();
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function deleteRecord(id: number): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECORDS_STORE, 'readwrite');
    const req = tx.objectStore(RECORDS_STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function saveFile(fileId: string, file: File): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const tx = db.transaction(FILES_STORE, 'readwrite');
      const req = tx.objectStore(FILES_STORE).put({
        id: fileId,
        name: file.name,
        type: file.type,
        size: file.size,
        data: e.target?.result,
        savedAt: new Date().toISOString(),
      });
      req.onsuccess = () => resolve();
      req.onerror = (ev: any) => reject(ev.target.error);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function getFile(fileId: string): Promise<any> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILES_STORE, 'readonly');
    const req = tx.objectStore(FILES_STORE).get(fileId);
    req.onsuccess = (e: any) => resolve(e.target.result || null);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function deleteFile(fileId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILES_STORE, 'readwrite');
    const req = tx.objectStore(FILES_STORE).delete(fileId);
    req.onsuccess = () => resolve();
    req.onerror = (e: any) => reject(e.target.error);
  });
}

// Main Hook
export function useArchiveDB() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await getAllRecords();
      data.sort((a, b) => {
        const da = a.incomingBookDate || a.createdAt || '';
        const db2 = b.incomingBookDate || b.createdAt || '';
        return db2.localeCompare(da);
      });
      setRecords(data);
    } catch (err) {
      console.error('Archive DB error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const addEntry = useCallback(async (data: any, incomingFile?: File, outgoingFile?: File) => {
    const entry = { ...data };
    if (incomingFile) {
      const fid = `inc_${Date.now()}`;
      await saveFile(fid, incomingFile);
      entry.incomingFileId = fid;
      entry.incomingFileName = incomingFile.name;
    }
    if (outgoingFile) {
      const fid = `out_${Date.now()}`;
      await saveFile(fid, outgoingFile);
      entry.outgoingFileId = fid;
      entry.outgoingFileName = outgoingFile.name;
    }
    const newId = await addRecord(entry);
    await refresh();
    return newId;
  }, [refresh]);

  const editEntry = useCallback(async (id: number, data: any, incomingFile?: File, outgoingFile?: File) => {
    const entry = { ...data };
    if (incomingFile) {
      if (data.incomingFileId) await deleteFile(data.incomingFileId).catch(() => {});
      const fid = `inc_${Date.now()}`;
      await saveFile(fid, incomingFile);
      entry.incomingFileId = fid;
      entry.incomingFileName = incomingFile.name;
    }
    if (outgoingFile) {
      if (data.outgoingFileId) await deleteFile(data.outgoingFileId).catch(() => {});
      const fid = `out_${Date.now()}`;
      await saveFile(fid, outgoingFile);
      entry.outgoingFileId = fid;
      entry.outgoingFileName = outgoingFile.name;
    }
    await updateRecord(id, entry);
    await refresh();
  }, [refresh]);

  const removeEntry = useCallback(async (record: any) => {
    if (record.incomingFileId) await deleteFile(record.incomingFileId).catch(() => {});
    if (record.outgoingFileId) await deleteFile(record.outgoingFileId).catch(() => {});
    await deleteRecord(record.id);
    await refresh();
  }, [refresh]);

  const openFile = useCallback(async (fileId: string) => {
    const f = await getFile(fileId);
    if (!f?.data) return;
    const win = window.open('', '_blank');
    if (!win) return;
    if (f.type === 'application/pdf') {
      win.document.write(`<html><body style="margin:0"><embed src="${f.data}" type="application/pdf" width="100%" height="100%"/></body></html>`);
    } else {
      win.document.write(`<html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh"><img src="${f.data}" style="max-width:100%;max-height:100vh"/></body></html>`);
    }
  }, []);

  const exportAllJSON = useCallback(async () => {
    const all = await getAllRecords();
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `archive_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const importFromJSON = useCallback(async (file: File) => {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error('Invalid format');
    for (const r of data) {
      const { id, createdAt, updatedAt, ...rest } = r;
      await addRecord(rest);
    }
    await refresh();
  }, [refresh]);

  return { records, loading, refresh, addEntry, editEntry, removeEntry, openFile, exportAllJSON, importFromJSON };
}
