'use client';

/**
 * رفع ملف SPSS (.sav) أو Excel/CSV من حاسبة الدائرة وقراءته داخل المتصفح (بدون فلاش ولا برنامج SPSS):
 *  - معاينة الأعمدة والسجلات
 *  - تحميله ملف Excel مباشرة
 *  - حفظه مؤقتاً في النظام لتنزيله من حاسبة أخرى (ثم حذفه)
 * الملف الأصلي لا يُخزَّن: تُحفظ البيانات المستخرجة فقط.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, Download, Trash2, Loader2, Database, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { collection, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { readSpssFile, spssToTable } from '@/lib/spssReader';

type Table = { header: string[]; rows: string[][]; fileName: string; source: 'spss' | 'excel' };
const CHUNK_ROWS = 150;
const COL = 'staff_import_files';

async function readExcelOrCsv(file: File): Promise<{ header: string[]; rows: string[][] }> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
  const clean = aoa.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  const header = (clean[0] || []).map((c: any) => String(c ?? '').trim());
  const rows = clean.slice(1).map((r) => header.map((_, i) => String(r[i] ?? '').trim()));
  return { header, rows };
}

async function downloadXlsx(t: { header: string[]; rows: string[][] }, name: string) {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('البيانات', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  ws.addRow(t.header);
  t.rows.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2F0EA' } };
  t.header.forEach((h, i) => {
    const longest = Math.max(h.length, ...t.rows.slice(0, 200).map((r) => String(r[i] ?? '').length));
    ws.getColumn(i + 1).width = Math.min(60, Math.max(10, longest + 2));
  });
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/\.(sav|xlsx|xls|csv)$/i, '')}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export default function SpssImportModal({ onClose, userName }: { onClose: () => void; userName: string }) {
  const [table, setTable] = useState<Table | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, COL), orderBy('createdAt', 'desc')), (s) => {
      setSaved(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => setSaved([]));
    return () => unsub();
  }, []);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(''); setNotice(''); setTable(null);
    setBusy('جاري قراءة الملف...');
    try {
      if (/\.sav$/i.test(f.name)) {
        const data = await readSpssFile(f);
        const t = spssToTable(data, true);
        setTable({ ...t, fileName: f.name, source: 'spss' });
      } else if (/\.(xlsx|xls|csv)$/i.test(f.name)) {
        const t = await readExcelOrCsv(f);
        setTable({ ...t, fileName: f.name, source: 'excel' });
      } else {
        throw new Error('نوع الملف غير مدعوم — المدعوم: SPSS (.sav) أو Excel أو CSV');
      }
    } catch (e: any) {
      setError(e?.message || 'تعذرت قراءة الملف');
    } finally {
      setBusy('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const saveTemp = async () => {
    if (!table) return;
    setBusy('جاري الحفظ في النظام...'); setError('');
    try {
      const id = `imp_${Date.now()}`;
      const chunks = Math.ceil(table.rows.length / CHUNK_ROWS) || 1;
      for (let c = 0; c < chunks; c++) {
        const part = table.rows.slice(c * CHUNK_ROWS, (c + 1) * CHUNK_ROWS);
        await setDoc(doc(db, COL, id, 'chunks', String(c).padStart(3, '0')), { index: c, rows: JSON.stringify(part) });
      }
      await setDoc(doc(db, COL, id), {
        fileName: table.fileName, source: table.source,
        header: table.header, rowCount: table.rows.length, chunks,
        createdBy: userName || '', createdByUid: auth.currentUser?.uid || '', createdAt: serverTimestamp(),
      });
      setNotice('تم الحفظ مؤقتاً في النظام — يمكن تنزيله الآن من أي حاسبة من هذه النافذة. احذفه بعد التنزيل.');
    } catch (e: any) {
      setError(e?.code === 'permission-denied' ? 'لا تملك صلاحية الحفظ المؤقت — اطلب الصلاحية من مدير النظام.' : (e?.message || 'تعذر الحفظ'));
    } finally { setBusy(''); }
  };

  const loadSaved = async (item: any) => {
    const snap = await getDocs(collection(db, COL, item.id, 'chunks'));
    const rows: string[][] = [];
    snap.docs.sort((a, b) => (a.data().index ?? 0) - (b.data().index ?? 0)).forEach((d) => {
      try { rows.push(...JSON.parse(d.data().rows || '[]')); } catch { /* */ }
    });
    return { header: item.header || [], rows };
  };

  const downloadSaved = async (item: any) => {
    setBusy('جاري التنزيل...'); setError('');
    try { await downloadXlsx(await loadSaved(item), item.fileName || 'بيانات'); }
    catch (e: any) { setError(e?.code === 'permission-denied' ? 'لا تملك صلاحية تنزيل هذا الملف.' : (e?.message || 'تعذر التنزيل')); }
    finally { setBusy(''); }
  };

  const deleteSaved = async (item: any) => {
    if (!window.confirm(`حذف «${item.fileName}» من النظام نهائياً؟`)) return;
    setBusy('جاري الحذف...');
    try {
      const snap = await getDocs(collection(db, COL, item.id, 'chunks'));
      const b = writeBatch(db);
      snap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
      await deleteDoc(doc(db, COL, item.id));
    } catch (e: any) { setError(e?.message || 'تعذر الحذف'); }
    finally { setBusy(''); }
  };

  const preview = useMemo(() => table?.rows.slice(0, 25) || [], [table]);

  return (
    <div dir="rtl" className="fixed inset-0 z-[10050] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-6xl max-h-[92vh] overflow-hidden rounded-3xl bg-white dark:bg-[#0b1a12] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-300 flex items-center justify-center"><Database className="w-5 h-5" /></div>
            <div>
              <div className="font-black text-slate-900 dark:text-white">رفع ملف SPSS أو Excel</div>
              <div className="text-xs font-bold text-slate-500">يُقرأ الملف داخل المتصفح — لا حاجة لفلاش ولا لبرنامج SPSS</div>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center" aria-label="إغلاق"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-auto">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept=".sav,.xlsx,.xls,.csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black flex items-center gap-2 disabled:opacity-60">
              <Upload className="w-4 h-4" /> اختيار ملف (.sav / Excel)
            </button>
            {table && (
              <>
                <button onClick={() => downloadXlsx(table, table.fileName)} disabled={!!busy} className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black flex items-center gap-2 disabled:opacity-60">
                  <Download className="w-4 h-4" /> تحميل كملف Excel
                </button>
                <button onClick={saveTemp} disabled={!!busy} className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-sm font-black flex items-center gap-2 disabled:opacity-60">
                  <UploadCloud className="w-4 h-4" /> حفظ مؤقت في النظام (لتنزيله من حاسبة أخرى)
                </button>
              </>
            )}
            {busy && <span className="text-sm font-bold text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {busy}</span>}
          </div>

          {error && <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-3 text-sm font-black text-rose-700 dark:text-rose-300">{error}</div>}
          {notice && <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 p-3 text-sm font-black text-emerald-700 dark:text-emerald-300">{notice}</div>}

          {table && (
            <div className="space-y-2">
              <div className="text-sm font-black text-slate-700 dark:text-slate-200">
                {table.fileName} — {table.header.length} حقل، {table.rows.length} سجل
                <span className="text-xs font-bold text-slate-400"> (معاينة أول {preview.length} سجل)</span>
              </div>
              <div className="overflow-auto rounded-xl border border-slate-200 dark:border-white/10 max-h-[45vh]">
                <table data-no-filter="true" className="min-w-full text-xs">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="p-2 font-black text-slate-500">#</th>
                      {table.header.map((h, i) => <th key={i} className="p-2 font-black whitespace-nowrap text-slate-800 dark:text-slate-100">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((r, i) => (
                      <tr key={i} className="border-t border-slate-100 dark:border-white/5">
                        <td className="p-2 text-slate-400 font-bold">{i + 1}</td>
                        {r.map((c, j) => <td key={j} className="p-2 whitespace-nowrap text-slate-700 dark:text-slate-200 max-w-[260px] truncate" title={c}>{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2"><FileSpreadsheet className="w-4 h-4" /> ملفات محفوظة مؤقتاً</div>
            {saved.length === 0 ? (
              <div className="text-xs font-bold text-slate-400">لا توجد ملفات محفوظة.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5 rounded-xl border border-slate-200 dark:border-white/10">
                {saved.map((it) => (
                  <div key={it.id} className="flex flex-wrap items-center gap-2 p-3">
                    <div className="flex-1 min-w-[200px]">
                      <div className="text-sm font-black text-slate-800 dark:text-slate-100">{it.fileName}</div>
                      <div className="text-xs font-bold text-slate-500">{it.rowCount} سجل · {(it.header || []).length} حقل · {it.createdBy || '—'}</div>
                    </div>
                    <button onClick={() => downloadSaved(it)} disabled={!!busy} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60"><Download className="w-3.5 h-3.5" /> تنزيل Excel</button>
                    <button onClick={() => deleteSaved(it)} disabled={!!busy} className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60"><Trash2 className="w-3.5 h-3.5" /> حذف</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
