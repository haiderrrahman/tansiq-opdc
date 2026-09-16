"use client";
/**
 * useLocalFolder - File System Access API hook
 * يتيح اختيار مجلد محلي مرة واحدة والاحتفاظ بصلاحية الوصول إليه
 * الملفات تبقى على الجهاز ولا تُرفع للسيرفر أبداً
 */

import { useState, useCallback, useEffect } from 'react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

const IDB_NAME = 'opdc_fs_handles';
const IDB_VERSION = 1;
const STORE = 'directory_handles';

async function openHandleDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = (e: any) => {
      e.target.result.createObjectStore(STORE);
    };
    req.onsuccess = (e: any) => resolve(e.target.result);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

async function saveHandle(key: string, handle: FileSystemDirectoryHandle) {
  const db = await openHandleDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(handle, key);
    tx.oncomplete = () => resolve();
    tx.onerror = (e: any) => reject(e.target.error);
  });
}

async function loadHandle(key: string): Promise<FileSystemDirectoryHandle | null> {
  const db = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = (e: any) => resolve(e.target.result || null);
    req.onerror = (e: any) => reject(e.target.error);
  });
}

export interface LocalFile {
  name: string;
  handle: FileSystemFileHandle;
  size: number;
  lastModified: number;
  isNew?: boolean;
}

export function useLocalFolder(folderKey: string = 'scan_folder') {
  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [folderName, setFolderName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);

  // Load saved handle on mount
  useEffect(() => {
    (async () => {
      try {
        const saved = await loadHandle(folderKey);
        if (saved) {
          // Check permission
          const perm = await (saved as any).queryPermission({ mode: 'read' });
          if (perm === 'granted') {
            setDirHandle(saved);
            setFolderName(saved.name);
            await refreshFiles(saved);
          } else {
            // Need to re-request permission
            setDirHandle(saved);
            setFolderName(saved.name);
            setPermissionDenied(true);
          }
        }
      } catch (e) {
        // ignore
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderKey]);

  const refreshFiles = useCallback(async (handle?: FileSystemDirectoryHandle) => {
    const dh = handle || dirHandle;
    if (!dh) return;
    setLoading(true);
    try {
      const result: LocalFile[] = [];
      for await (const [name, entry] of (dh as any).entries()) {
        if (entry.kind === 'file' && (name.endsWith('.pdf') || name.match(/\.(jpg|jpeg|png|tif|tiff)$/i))) {
          const file = await (entry as FileSystemFileHandle).getFile();
          result.push({
            name,
            handle: entry as FileSystemFileHandle,
            size: file.size,
            lastModified: file.lastModified,
          });
        }
      }
      result.sort((a, b) => b.lastModified - a.lastModified);
      setFiles(result);
    } catch (err) {
      console.error('Error reading folder:', err);
    } finally {
      setLoading(false);
    }
  }, [dirHandle]);

  const selectFolder = useCallback(async () => {
    if (!('showDirectoryPicker' in window)) {
      globalShowAlert('المتصفح الحالي لا يدعم هذه الميزة.\n\nعلى Windows: استخدم Google Chrome أو Microsoft Edge (الإصدار 86 أو أحدث).\nعلى Mac: استخدم Google Chrome أو Safari 15.2+.\n\nلا تستخدم Firefox لأنه لا يدعم File System Access API.');
      return;
    }
    try {
      const handle = await (window as any).showDirectoryPicker({ mode: 'read' });
      await saveHandle(folderKey, handle);
      setDirHandle(handle);
      setFolderName(handle.name);
      setPermissionDenied(false);
      await refreshFiles(handle);
    } catch (e: any) {
      if (e.name !== 'AbortError') console.error(e);
    }
  }, [folderKey, refreshFiles]);

  const requestPermission = useCallback(async () => {
    if (!dirHandle) return;
    try {
      const perm = await (dirHandle as any).requestPermission({ mode: 'read' });
      if (perm === 'granted') {
        setPermissionDenied(false);
        await refreshFiles();
      }
    } catch (e) {
      console.error(e);
    }
  }, [dirHandle, refreshFiles]);

  const openLocalFile = useCallback(async (fileHandle: FileSystemFileHandle) => {
    try {
      const file = await fileHandle.getFile();
      const url = URL.createObjectURL(file);
      const win = window.open('', '_blank');
      if (!win) return;
      if (file.type === 'application/pdf') {
        win.document.write(`<html><body style="margin:0"><embed src="${url}" type="application/pdf" width="100%" height="100%"/></body></html>`);
      } else {
        win.document.write(`<html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh"><img src="${url}" style="max-width:100%;max-height:100vh" onload="URL.revokeObjectURL(this.src)"/></body></html>`);
      }
    } catch (e) {
      console.error('Cannot open file:', e);
      globalShowAlert('تعذر فتح الملف. يرجى إعادة اختيار المجلد.');
    }
  }, []);

  const getFileByName = useCallback(async (name: string): Promise<FileSystemFileHandle | null> => {
    if (!dirHandle) return null;
    try {
      return await (dirHandle as any).getFileHandle(name);
    } catch {
      return null;
    }
  }, [dirHandle]);

  return {
    dirHandle,
    files,
    folderName,
    loading,
    permissionDenied,
    selectFolder,
    requestPermission,
    refreshFiles: () => refreshFiles(),
    openLocalFile,
    getFileByName,
    isSupported: 'showDirectoryPicker' in window,
  };
}
