"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

import React, {
  useState, useMemo, useRef, useCallback, useEffect
} from 'react';
import type * as XLSX from 'xlsx';
import { loadXLSX } from '@/lib/lazyLibs';
import {
  Archive, Plus, Trash2, Edit, X, Printer,
  Search, FileText, ArrowDownToLine, ArrowUpFromLine,
  Filter, Eye, Download, Upload, AlertCircle,
  CheckCircle2, Clock, BarChart3, ChevronDown, ChevronUp,
  FolderOpen, FileDown, RefreshCw, Database, Scan,
  Paperclip, Link2, FolderSync, AlertTriangle, Info
} from 'lucide-react';
import { useArchiveDB, type ArchiveRecord } from '@/hooks/useArchiveDB';
import { useLocalFolder } from '@/hooks/useLocalFolder';
import BranchMailSystem from '@/components/BranchMailSystem';
import LogisticsArchiveExplorer from '@/components/LogisticsArchiveExplorer';
import { useAuth } from '@/modules/auth/AuthContext';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (d: any) => {
  if (!d) return '-';
  const s = typeof d === 'string' ? d : d.toISOString?.()?.split('T')[0] || String(d);
  const parts = s.split(/[\/\-]/);
  if (parts.length === 3) {
    const [a, b, c] = parts;
    // Try to detect dd/mm/yyyy vs yyyy-mm-dd
    if (a.length === 4) return `${c}/${b}/${a}`; // ISO → dd/mm/yyyy display
    return `${a}/${b}/${c}`;
  }
  return s;
};
const today = () => new Date().toISOString().split('T')[0];
const esc = (v: any) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SOURCES = [
  'مقر الشركة','الأمانة العامة لمجلس الوزراء','وزارة النفط',
  'دائرة التقطير','دائرة التوزيع','مكتب الوزير','مكتب الوكيل',
  'الإدارة العامة','قسم الشؤون الإدارية','مديرية الفروع',
  'بغداد','البصرة','واسط','نينوى','الغربية','الجنوبية','ميسان',
  'ذي قار','صلاح الدين','الأنبار','القانونية','المالية','الادارة',
];
const CATEGORIES = ['عام','إداري','مالي','قانوني','فني','سري','عاجل'];
const SECTIONS = ['الشعبة اللوجستية','المتابعة المركزية','قسم الوقود','قسم التخطيط','الشؤون القانونية'];

// ─── Components ───────────────────────────────────────────────────────────────

function StatCard({ icon, label, value, color }: any) {
  return (
    <div className={`relative overflow-hidden rounded-2xl p-4 border ${color} flex items-center gap-3 group hover:-translate-y-0.5 transition-transform duration-200`}>
      <div className="p-2 rounded-xl bg-white/10 flex-shrink-0">{icon}</div>
      <div>
        <p className="text-[10px] font-bold opacity-70">{label}</p>
        <p className="text-2xl font-black">{value.toLocaleString()}</p>
      </div>
    </div>
  );
}

function Tooltip({ text, children }: any) {
  return (
    <span className="relative group/tooltip">
      {children}
      <span className="absolute bottom-full right-0 mb-1 hidden group-hover/tooltip:block bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white text-[10px] font-bold px-2 py-1 rounded-lg whitespace-nowrap z-50 border border-slate-300 dark:border-slate-600">
        {text}
      </span>
    </span>
  );
}

function Field({ label, name, type = 'text', defaultValue, required, list, readOnly }: any) {
  return (
    <div>
      <label className="text-[10px] text-slate-400 mb-1 block font-bold">
        {label} {required && <span className="text-rose-400">*</span>}
      </label>
      <input
        type={type} name={name} required={required}
        defaultValue={defaultValue ?? ''} list={list}
        readOnly={readOnly}
        className="w-full h-10 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl px-3 text-sm text-slate-800 dark:text-white font-bold focus:outline-none focus:border-emerald-400 disabled:opacity-50"
      />
    </div>
  );
}

function Modal({ title, onClose, onSubmit, children, wide }: any) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className={`bg-[#0f271b]/97 rounded-[2rem] shadow-2xl flex flex-col border border-slate-300/50 dark:border-slate-600/50 max-h-[94vh] ${wide ? 'w-full max-w-5xl' : 'w-full max-w-4xl'}`}>
        <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center flex-shrink-0">
          <h3 className="text-sm sm:text-lg font-black text-slate-800 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-700 transition-all"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {children}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
            <button type="button" onClick={onClose} className="px-5 py-2.5 font-bold border border-slate-300 dark:border-slate-600 rounded-xl text-slate-300 hover:bg-slate-700 transition-all">إلغاء</button>
            <button type="submit" className="px-7 py-2.5 font-black rounded-xl text-white bg-emerald-600 hover:bg-emerald-500 shadow-lg transition-all">حفظ البيانات</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Scanner Folder Panel ─────────────────────────────────────────────────────
function ScannerPanel({ folder, onAttach }: { folder: ReturnType<typeof useLocalFolder>; onAttach: (file: FileSystemFileHandle) => void }) {
  const { files, folderName, loading, permissionDenied, selectFolder, requestPermission, refreshFiles } = folder;

  return (
    <div className="bg-white/60 dark:bg-slate-900/60 rounded-2xl border border-slate-200/40 dark:border-slate-700/40 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-cyan-500/20 rounded-xl border border-cyan-500/30">
            <Scan className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <p className="text-sm font-black text-slate-800 dark:text-white">مجلد السكنر</p>
            {folderName ? (
              <p className="text-[10px] text-cyan-400 font-bold">📁 {folderName}</p>
            ) : (
              <p className="text-[10px] text-slate-500 font-bold">لم يتم اختيار مجلد بعد</p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {permissionDenied && (
            <button onClick={requestPermission} className="px-3 py-1.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-amber-500/30">
              <AlertTriangle className="w-3 h-3" /> إذن الوصول
            </button>
          )}
          <button onClick={() => refreshFiles()} className="px-3 py-1.5 bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-slate-600">
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> تحديث
          </button>
          <button onClick={selectFolder} className="px-3 py-1.5 bg-cyan-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-cyan-500">
            <FolderOpen className="w-3 h-3" /> {folderName ? 'تغيير المجلد' : 'اختيار مجلد السكنر'}
          </button>
        </div>
      </div>

      {files.length > 0 && (
        <div className="text-[10px] text-slate-400 font-bold">
          {files.length} ملف متاح - انقر على ملف لإرفاقه بالسجل المحدد
        </div>
      )}

      {!folderName && (
        <div className="text-center py-4 text-slate-500 text-xs font-bold">
          <Scan className="w-8 h-8 mx-auto mb-2 opacity-30" />
          اختر مجلد السكنر لعرض الملفات المسحوبة
        </div>
      )}
    </div>
  );
}

// ─── Excel Import Panel ───────────────────────────────────────────────────────
function ExcelImportPanel({ onImport, onClose }: { onImport: (rows: any[]) => void; onClose: () => void }) {
  const [preview, setPreview] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    const buffer = await f.arrayBuffer();
    const XLSX = await loadXLSX();
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];

    // Skip header row, parse data
    const rows = json.slice(1).filter(r => r.some(Boolean)).map((r, i) => {
      const rawDate = r[3];
      let bookDate = '';
      if (rawDate instanceof Date) {
        bookDate = rawDate.toISOString().split('T')[0];
      } else if (typeof rawDate === 'string') {
        // try parse dd/mm/yyyy or mm/dd/yyyy
        const p = rawDate.split('/');
        if (p.length === 3) {
          if (Number(p[0]) <= 12 && Number(p[1]) <= 31) {
            bookDate = `2023-${p[0].padStart(2,'0')}-${p[1].padStart(2,'0')}`;
          } else {
            bookDate = `2023-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}`;
          }
        } else {
          bookDate = rawDate;
        }
      }
      return {
        subject: String(r[1] || '').trim(),
        incomingBookNo: String(r[2] || '').trim(),
        incomingBookDate: bookDate,
        incomingSource: String(r[4] || '').trim(),
        incomingDate: String(r[5] || '').trim(),
        notes: String(r[6] || r[7] || '').trim(),
        localFileName: String(r[8] || '').trim(),
      };
    }).filter(r => r.subject);

    setPreview(rows);
  };

  const handleImport = async () => {
    if (!preview.length) return;
    setImporting(true);
    try {
      await onImport(preview);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-[#0f271b]/97 rounded-[2rem] shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col border border-slate-300/50 dark:border-slate-600/50">
        <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center">
          <h3 className="text-sm sm:text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
            <Upload className="w-5 h-5 text-emerald-400" /> استيراد من Excel
          </h3>
          <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-700"><X className="w-5 h-5"/></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* File picker */}
          <div className="bg-blue-950/30 border border-blue-500/20 rounded-2xl p-4">
            <p className="text-sm font-black text-blue-300 mb-3">
              📋 تنسيق الأعمدة المتوقع: (فارغ، عنوان الكتاب، رقم الكتاب، تاريخه، الجهة الصادرة، تاريخ الاستلام، الهامش، الملاحظات، اسم ملف PDF)
            </p>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} />
            <button onClick={() => fileRef.current?.click()} className="px-4 py-2 bg-blue-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-blue-500">
              <FolderOpen className="w-4 h-4" /> اختيار ملف Excel
            </button>
            {fileName && <p className="mt-2 text-xs text-emerald-400 font-bold">✓ {fileName} - {preview.length} سجل جاهز للاستيراد</p>}
          </div>

          {/* Preview */}
          {preview.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200/40 dark:border-slate-700/40">
              <table className="w-full text-xs min-w-[900px]">
                <thead>
                  <tr className="bg-white/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300">
                    <th className="p-2 text-right">ت</th>
                    <th className="p-2 text-right">الموضوع</th>
                    <th className="p-2">رقم الكتاب</th>
                    <th className="p-2">التاريخ</th>
                    <th className="p-2">الجهة</th>
                    <th className="p-2">ملف PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.slice(0, 20).map((r, i) => (
                    <tr key={i} className="border-t border-slate-800 hover:bg-slate-50/30 dark:bg-slate-800/30">
                      <td className="p-2 text-slate-500">{i + 1}</td>
                      <td className="p-2 text-right text-slate-800 dark:text-white font-bold max-w-[200px] truncate">{r.subject}</td>
                      <td className="p-2 text-center text-cyan-300">{r.incomingBookNo}</td>
                      <td className="p-2 text-center">{r.incomingBookDate}</td>
                      <td className="p-2 text-center">{r.incomingSource}</td>
                      <td className="p-2 text-center text-emerald-400 text-[10px]">{r.localFileName || '-'}</td>
                    </tr>
                  ))}
                  {preview.length > 20 && (
                    <tr><td colSpan={6} className="p-2 text-center text-slate-500 text-[10px]">... و {preview.length - 20} سجل آخر</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {importing && (
            <div className="bg-white dark:bg-slate-900 rounded-xl p-4 text-center">
              <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-sm font-bold text-emerald-400">جاري الاستيراد... {progress > 0 ? `${progress}%` : ''}</p>
            </div>
          )}
        </div>
        <div className="px-5 py-4 border-t border-slate-200/50 dark:border-slate-700/50 flex justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 font-bold border border-slate-300 dark:border-slate-600 rounded-xl text-slate-300 hover:bg-slate-700">إلغاء</button>
          <button onClick={handleImport} disabled={!preview.length || importing}
            className="px-7 py-2.5 bg-emerald-600 text-white font-black rounded-xl hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed">
            استيراد {preview.length} سجل
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── File Button ──────────────────────────────────────────────────────────────
function FileBtn({ label, icon, onClick, color }: any) {
  return (
    <Tooltip text={label}>
      <button onClick={onClick} className={`p-1.5 rounded-lg transition-all ${color}`}>{icon}</button>
    </Tooltip>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function ArchivesTab({ dbUser, departmentName = "شعبة المتابعة اللوجستية" }: any) {
  const isLogisticsDept = !departmentName || departmentName === 'شعبة المتابعة اللوجستية';
  const { profile, user } = useAuth() as any;
  const hasIncomingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_incoming_mail;
  const hasOutgoingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_outgoing_mail;
  const hasLocalArchivePerm = dbUser?.role === 'admin' || dbUser?.permissions?.archive;
  const { records, loading, addEntry, editEntry, removeEntry, openFile, bulkImport } = useArchiveDB();
  const folder = useLocalFolder('logistics_scan_folder');

  // Build a fast lookup map: fileName → FileHandle
  const folderFilesMap = useMemo(() => {
    const m = new Map<string, FileSystemFileHandle>();
    folder.files.forEach(f => m.set(f.name, f.handle));
    return m;
  }, [folder.files]);

  const canEdit = dbUser?.role === 'admin' || isWriteLevel(dbUser?.permissions?.archive);

  // UI state
  const [view, setView] = useState<'incoming' | 'outgoing'>('incoming');
  const [search, setSearch] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterFollowUp, setFilterFollowUp] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showStats, setShowStats] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [showExcelImport, setShowExcelImport] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<ArchiveRecord | null>(null);
  const [formType, setFormType] = useState<'incoming' | 'outgoing' | 'both'>('incoming');
  const [selectedForAttach, setSelectedForAttach] = useState<string | null>(null);
  const [attachType, setAttachType] = useState<'incoming' | 'outgoing'>('incoming');
  const [quickSearch, setQuickSearch] = useState('');
  const [serverArchiveStats, setServerArchiveStats] = useState({ total: 0, incoming: 0, outgoing: 0 });
  useEffect(() => {
    if (!isLogisticsDept) return;
    let active = true;
    fetch('/api/archives/logistics/search?limit=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.ok || !d?.ready) return;
        setServerArchiveStats({
          total: Number(d.totalRecords || 0),
          incoming: Number(d.stats?.incoming_rows || 0),
          outgoing: Number(d.stats?.outgoing_rows || 0),
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isLogisticsDept]);
  
  const [theme, setTheme] = useState('dark');
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('opdc_theme') || 'dark';
      setTheme(savedTheme);
      const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
      window.addEventListener('themeChange', handleThemeChange);
      return () => window.removeEventListener('themeChange', handleThemeChange);
    }
  }, []);

  // File state for form
  const [incFile, setIncFile] = useState<FileSystemFileHandle | null>(null);
  const [outFile, setOutFile] = useState<FileSystemFileHandle | null>(null);

  // ── Stats ──
  const thisMonth = new Date().toISOString().slice(0, 7);
  const stats = useMemo(() => ({
    total: records.length,
    incoming: records.filter(r => !r.isStandaloneOutgoing).length,
    outgoing: records.filter(r => r.hasOutgoing || r.isStandaloneOutgoing).length,
    followUp: records.filter(r => r.needsFollowUp).length,
    withFiles: records.filter(r => r.incomingFileRef || r.localFileName).length,
    monthInc: records.filter(r => (r.incomingBookDate || '').startsWith(thisMonth)).length,
  }), [records, thisMonth]);

  // ── Filter ──
  const filtered = useMemo(() => {
    let res = records;
    if (view === 'incoming') res = res.filter(r => !r.isStandaloneOutgoing);
    if (view === 'outgoing') res = res.filter(r => r.hasOutgoing || r.isStandaloneOutgoing);
    if (filterFollowUp) res = res.filter(r => r.needsFollowUp);
    if (filterSource) res = res.filter(r => (r.incomingSource || '').includes(filterSource));
    if (dateFrom) res = res.filter(r => (r.incomingBookDate || '') >= dateFrom);
    if (dateTo) res = res.filter(r => (r.incomingBookDate || '') <= dateTo);
    if (search) {
      const norm = (v: any) =>
        String(v || '')
          .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
          .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
          .replace(/[أإآٱ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/[ىي]/g, 'ي')
          .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
      const tokens = norm(search).split(' ').filter(Boolean);
      res = res.filter(r => {
        const hay = norm([
          r.subject,
          r.committeeChair,
          r.incomingBookNo,
          r.outgoingBookNo,
          r.incomingSource,
          r.outgoingDestination,
          r.referredTo,
          r.serialNumber,
          r.localFileName,
          r.notes,
        ].filter(Boolean).join(' '));
        return tokens.every(t => hay.includes(t));
      });
    }
    return res;
  }, [records, view, search, filterSource, filterFollowUp, dateFrom, dateTo]);

  // ── Handle file pick from folder ──
  const pickFromFolder = async (): Promise<FileSystemFileHandle | null> => {
    if (folder.files.length === 0) {
      globalShowAlert('لا توجد ملفات في المجلد. اختر مجلد السكنر أولاً.');
      return null;
    }
    // Show a simple selection - for now return null and use the folder attachment flow
    return null;
  };

  // ── Handle form submit ──
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (n: string) => (fd.get(n) as string) || '';
    const payload: Omit<ArchiveRecord, 'id'> = {
      serialNumber: get('serialNumber'),
      incomingSection: get('incomingSection'),
      incomingDate: get('incomingDate'),
      incomingSource: get('incomingSource'),
      incomingBookNo: get('incomingBookNo'),
      incomingBookDate: get('incomingBookDate'),
      subject: get('subject'),
      committeeChair: get('committeeChair'),
      category: get('category'),
      referredTo: get('referredTo'),
      saveLocation: get('saveLocation'),
      notes: get('notes'),
      outgoingBookNo: get('outgoingBookNo'),
      outgoingBookDate: get('outgoingBookDate'),
      outgoingDestination: get('outgoingDestination'),
      hasOutgoing: (e.currentTarget.hasOutgoing as HTMLInputElement)?.checked ?? false,
      isStandaloneOutgoing: formType === 'outgoing',
      needsFollowUp: (e.currentTarget.needsFollowUp as HTMLInputElement)?.checked ?? false,
      incomingFileName: editingItem?.incomingFileName,
      incomingFileRef: editingItem?.incomingFileRef,
      outgoingFileName: editingItem?.outgoingFileName,
      outgoingFileRef: editingItem?.outgoingFileRef,
    };
    try {
      if (editingItem) {
        await editEntry(editingItem.id, payload,
          incFile || undefined,
          outFile || undefined,
        );
      } else {
        await addEntry(payload,
          incFile || undefined,
          outFile || undefined,
        );
      }
      setShowForm(false);
      setIncFile(null);
      setOutFile(null);
    } catch (err) {
      globalShowAlert('حدث خطأ أثناء الحفظ.');
    }
  };

  const handleDelete = async (record: ArchiveRecord) => {
    globalShowConfirm('هل أنت متأكد من حذف هذا السجل؟', async () => {
      await removeEntry(record);
    });
  };

  // ── Attach file from folder to a record ──
  const handleAttachFromFolder = useCallback(async (recordId: string, fileHandle: FileSystemFileHandle, type: 'incoming' | 'outgoing') => {
    const { attachLocalFile } = useArchiveDB as any;
    // We need to call it from the hook
  }, []);

  // ── Excel import ──
  const handleExcelImport = useCallback(async (rows: any[]) => {
    await bulkImport(rows, (done, total) => {
      // progress
    });
    setShowExcelImport(false);
    globalShowAlert(`تم استيراد ${rows.length} سجل بنجاح! الملفات المرتبطة ستظهر تلقائياً عند ربط مجلد السكنر.`);
  }, [bulkImport]);

  // Print function removed as per user request

  // Removed pickFileFromFolder to use inline select dropdowns instead

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-10 h-10 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="space-y-4" dir="rtl">

      <div className={`flex w-full sm:w-auto rounded-xl p-1 border ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
        {[
          { k: 'incoming', l: 'البريد الوارد', i: <ArrowDownToLine className="w-4 h-4"/> },
          { k: 'outgoing', l: 'البريد الصادر', i: <ArrowUpFromLine className="w-4 h-4"/> },
        ].map(t => (
          <button key={t.k} onClick={() => setView(t.k as any)}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-black transition-all ${view === t.k ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20' : theme === 'dark' ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-800 hover:bg-white'}`}>
            {t.i} {t.l}
          </button>
        ))}
      </div>

      {view === 'incoming' && hasIncomingSystemPerm && (
        <div className={`rounded-3xl p-6 shadow-xl border mb-6 ${theme === 'dark' ? 'bg-[#0a1c13]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
            <BranchMailSystem departmentName={departmentName} mode="incoming" theme={theme} allowAddIncoming={true} hideArchiveExplorer={true} />
        </div>
      )}
      {view === 'outgoing' && hasOutgoingSystemPerm && (
        <div className={`rounded-3xl p-6 shadow-xl border mb-6 ${theme === 'dark' ? 'bg-[#0a1c13]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
            <BranchMailSystem departmentName={departmentName} mode="outgoing" theme={theme} allowAddIncoming={true} hideArchiveExplorer={true} />
        </div>
      )}

      {hasLocalArchivePerm && (
        <>
          {isLogisticsDept && (
            <div className="mb-6">
              <LogisticsArchiveExplorer
                defaultType="all"
                lockType={false}
                theme={theme}
                externalQuery={search}
                externalDateFrom={dateFrom}
                externalDateTo={dateTo}
              />
            </div>
          )}

          {/* ── Header ── */}
      <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-[1.5rem] border ${theme === 'dark' ? 'bg-gradient-to-l from-emerald-900/20 to-[#0a1c13]/60 border-emerald-500/20' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-2xl border ${theme === 'dark' ? 'bg-emerald-500/20 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'}`}>
            <Archive className={`w-6 h-6 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`} />
          </div>
          <div>
            <h2 className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>نظام الأرشفة الإدارية</h2>
            <p className={`text-xs font-bold ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`}>الصادر والوارد · الملفات محلية · البيانات على السحابة</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowStats(s => !s)} className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 border ${theme === 'dark' ? 'bg-slate-700/60 text-slate-300 hover:bg-slate-600 border-slate-600/30' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-slate-200'}`}>
            <BarChart3 className="w-3.5 h-3.5" /> إحصائيات
          </button>
          <button onClick={() => setShowScanner(s => !s)} className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 border ${showScanner ? 'bg-cyan-600 text-white border-cyan-500' : theme === 'dark' ? 'bg-slate-700/60 text-slate-300 hover:bg-slate-600 border-slate-600/30' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-slate-200'}`}>
            <Scan className="w-3.5 h-3.5" /> مجلد السكنر {folder.folderName ? `(${folder.files.length})` : ''}
          </button>
          {canEdit && (
            <button onClick={() => setShowExcelImport(true)} className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 border ${theme === 'dark' ? 'bg-amber-700/40 text-amber-300 hover:bg-amber-700/60 border-amber-600/30' : 'bg-amber-100 text-amber-700 hover:bg-amber-200 border-amber-200'}`}>
              <Upload className="w-3.5 h-3.5" /> استيراد Excel
            </button>
          )}
          {canEdit && (
            <button onClick={() => { setEditingItem(null); setIncFile(null); setOutFile(null); setFormType('incoming'); setShowForm(true); }}
              className="px-4 py-1.5 bg-emerald-600 text-white rounded-xl font-black text-sm flex items-center gap-2 hover:bg-emerald-500 shadow-lg shadow-emerald-900/30">
              <Plus className="w-4 h-4" /> إضافة كتاب
            </button>
          )}
        </div>
      </div>

      {/* ── Stats ── */}
      {showStats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <StatCard icon={<Database className="w-4 h-4 text-slate-800 dark:text-white"/>} label="إجمالي السجلات" value={stats.total + serverArchiveStats.total} color="bg-slate-50/80 dark:bg-slate-800/80 border-slate-300/40 dark:border-slate-600/40 text-slate-800 dark:text-white"/>
          <StatCard icon={<ArrowDownToLine className="w-4 h-4 text-blue-300"/>} label="الوارد" value={stats.incoming + serverArchiveStats.incoming} color="bg-blue-950/60 border-blue-500/30 text-blue-200"/>
          <StatCard icon={<ArrowUpFromLine className="w-4 h-4 text-emerald-300"/>} label="الصادر" value={stats.outgoing + serverArchiveStats.outgoing} color="bg-emerald-950/60 border-emerald-500/30 text-emerald-200"/>
          <StatCard icon={<AlertCircle className="w-4 h-4 text-amber-300"/>} label="تحتاج متابعة" value={stats.followUp} color="bg-amber-950/60 border-amber-500/30 text-amber-200"/>
          <StatCard icon={<Paperclip className="w-4 h-4 text-violet-300"/>} label="بها ملفات" value={stats.withFiles} color="bg-violet-950/60 border-violet-500/30 text-violet-200"/>
          <StatCard icon={<Clock className="w-4 h-4 text-cyan-300"/>} label="هذا الشهر" value={stats.monthInc} color="bg-cyan-950/60 border-cyan-500/30 text-cyan-200"/>
        </div>
      )}

      {/* ── Scanner Panel ── */}
      {showScanner && (
        <ScannerPanel
          folder={folder}
          onAttach={(fh) => {
            if (selectedForAttach) {
              // attach file to selected record
            }
          }}
        />
      )}

      {/* ── Search & Filter ── */}
      <div className={`rounded-[1.25rem] border p-3 space-y-2 ${theme === 'dark' ? 'bg-white/60 dark:bg-[#0a1c13]/60 border-slate-700/40' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex flex-col sm:flex-row gap-2">


          {/* Search */}
          <div className="flex-1 relative">
            <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" placeholder="بحث في الموضوع، رقم الكتاب، الجهة، اسم الملف..."
              value={search} onChange={e => setSearch(e.target.value)}
              className={`w-full h-9 rounded-xl pr-9 pl-3 text-xs font-bold focus:outline-none focus:border-emerald-500 border ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700/40 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'}`}/>
          </div>
          
          <label className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl cursor-pointer self-start border ${theme === 'dark' ? 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/20' : 'bg-amber-50 border-amber-200 hover:bg-amber-100'}`}>
            <input type="checkbox" checked={filterFollowUp} onChange={e => setFilterFollowUp(e.target.checked)} className="w-3.5 h-3.5 accent-amber-500"/>
            <span className={`text-xs font-black ${theme === 'dark' ? 'text-amber-300' : 'text-amber-700'}`}>تحتاج متابعة</span>
          </label>

          <button onClick={() => setShowFilters(s => !s)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold self-start border ${theme === 'dark' ? 'bg-slate-800 border-slate-600/40 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'}`}>
            <Filter className="w-3 h-3"/> فلترة {showFilters ? <ChevronUp className="w-3 h-3"/> : <ChevronDown className="w-3 h-3"/>}
          </button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-slate-200/40 dark:border-slate-700/40">
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">الجهة</label>
              <select value={filterSource} onChange={e => setFilterSource(e.target.value)}
                className="w-full h-8 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg px-2 text-xs text-slate-800 dark:text-white font-bold focus:outline-none">
                <option value="">الكل</option>
                {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">من تاريخ</label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                className="w-full h-8 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg px-2 text-xs text-slate-600 dark:text-slate-300 font-bold focus:outline-none"/>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">إلى تاريخ</label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                className="w-full h-8 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg px-2 text-xs text-slate-600 dark:text-slate-300 font-bold focus:outline-none"/>
            </div>
            <div className="flex items-end">
              {(search||filterSource||filterFollowUp||dateFrom||dateTo) && (
                <button onClick={() => { setSearch(''); setFilterSource(''); setFilterFollowUp(false); setDateFrom(''); setDateTo(''); }}
                  className="h-8 px-3 bg-rose-500/20 text-rose-400 rounded-lg text-xs font-bold hover:bg-rose-500/40 flex items-center gap-1">
                  <X className="w-3 h-3"/> مسح
                </button>
              )}
            </div>
          </div>
        )}

        <div className="text-xs font-bold text-slate-500">
          {filtered.length} نتيجة من {records.length} سجل
          {folder.folderName && <span className="mr-3 text-cyan-500">📁 {folder.folderName} ({folder.files.length} ملف)</span>}
        </div>
      </div>

      {/* ── Table ── */}
      <div className={`overflow-x-auto rounded-2xl border shadow-xl ${theme === 'dark' ? 'border-slate-700/40 bg-white/80 dark:bg-[#0a1c13]/80' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-right text-xs min-w-[1300px]">
          <thead>
            <tr className={`border-b ${theme === 'dark' ? 'bg-slate-900/90 text-slate-300 border-slate-700/50' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
              <th className="p-2.5 text-center text-[10px] w-8">ت</th>
              <th className="p-2.5 text-[10px] font-black">التسلسل</th>
              <th className="p-2.5 text-[10px] font-black">
                <span className="flex items-center gap-1"><ArrowDownToLine className={`w-3 h-3 ${theme === 'dark' ? 'text-blue-400' : 'text-blue-600'}`}/> وارد</span>
              </th>
              {isLogisticsDept && <th className="p-2.5 text-[10px] font-black text-amber-500">رئيس اللجنة</th>}
              <th className="p-2.5 text-[10px] font-black w-1/4">الموضوع</th>
              <th className="p-2.5 text-[10px] font-black">الجهة</th>
              <th className="p-2.5 text-[10px] font-black">
                <span className="flex items-center gap-1"><ArrowUpFromLine className={`w-3 h-3 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`}/> صادر</span>
              </th>
              <th className="p-2.5 text-[10px] font-black">أحيل إلى</th>
              <th className="p-2.5 text-[10px] font-black text-center">الملف</th>
              <th className="p-2.5 text-[10px] font-black text-center">الحالة</th>
              {canEdit && <th className="p-2.5 text-[10px] font-black text-center">إدارة</th>}
            </tr>
          </thead>
          <tbody className={theme === 'dark' ? 'divide-y divide-slate-800/40' : 'divide-y divide-slate-100'}>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={(canEdit ? 10 : 9) + (isLogisticsDept ? 1 : 0)} className="py-14 text-center">
                  <FolderOpen className="w-8 h-8 sm:w-12 sm:h-12 mx-auto mb-2 text-slate-600 opacity-40"/>
                  <p className="font-bold text-slate-500">لا توجد سجلات</p>
                  <p className="text-[10px] text-slate-600 mt-1">ابدأ بإضافة كتاب أو استيراد من Excel</p>
                </td>
              </tr>
            ) : filtered.map((a, i) => {
              const hasLocalFile = !!(a.incomingFileRef || (a.localFileName && folderFilesMap.has(a.localFileName)));
              const hasOutFile = !!(a.outgoingFileRef);
              return (
                <tr key={a.id}
                  className={`transition-colors cursor-pointer ${theme === 'dark' ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'} ${a.needsFollowUp ? 'border-r-2 border-r-amber-500' : ''} ${selectedForAttach === a.id ? (theme === 'dark' ? 'bg-cyan-900/20 ring-1 ring-cyan-500' : 'bg-cyan-50 ring-1 ring-cyan-400') : ''}`}
                  onClick={() => setSelectedForAttach(a.id === selectedForAttach ? null : a.id)}>
                  <td className={`p-2.5 text-center text-[10px] ${theme === 'dark' ? 'text-slate-600' : 'text-slate-400'}`}>{i+1}</td>
                  <td className={`p-2.5 font-black text-[10px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>{a.serialNumber||'-'}</td>
                  <td className="p-2.5">
                    <div className={`font-black ${theme === 'dark' ? 'text-cyan-300' : 'text-cyan-700'}`}>{a.incomingBookNo||'-'}</div>
                    <div className={`text-[10px] mt-0.5 ${theme === 'dark' ? 'text-slate-500' : 'text-slate-500'}`}>{fmt(a.incomingBookDate)}</div>
                    {a.incomingSection && <div className={`text-[10px] ${theme === 'dark' ? 'text-slate-600' : 'text-slate-400'}`}>({a.incomingSection})</div>}
                  </td>
                  {isLogisticsDept && (
                    <td className="p-2.5 font-bold text-[11px] text-amber-500">
                      {a.committeeChair || '-'}
                    </td>
                  )}
                  <td className={`p-2.5 font-bold leading-relaxed whitespace-pre-wrap max-w-[220px] ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{a.subject||'-'}</td>
                  <td className={`p-2.5 font-bold text-[10px] ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>{a.incomingSource||'-'}</td>
                  <td className="p-2.5">
                    {a.hasOutgoing||a.outgoingBookNo ? (
                      <>
                        <div className={`font-black ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'}`}>{a.outgoingBookNo||'-'}</div>
                        <div className={`text-[10px] mt-0.5 ${theme === 'dark' ? 'text-slate-500' : 'text-slate-500'}`}>{fmt(a.outgoingBookDate)}</div>
                        {a.outgoingDestination && <div className={`text-[10px] ${theme === 'dark' ? 'text-slate-500' : 'text-slate-500'}`}>→ {a.outgoingDestination}</div>}
                      </>
                    ) : <span className={theme === 'dark' ? 'text-slate-700' : 'text-slate-300'}>-</span>}
                  </td>
                  <td className="p-2.5 text-slate-500 text-[10px]">{a.referredTo||'-'}</td>
                  <td className="p-2.5 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      {hasLocalFile && (
                        <button
                          onClick={(e: any) => { e.stopPropagation(); openFile(a, 'incoming', folderFilesMap); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-900/50 hover:bg-blue-500 hover:scale-105 transition-all"
                        >
                          <FileDown className="w-4 h-4"/> 
                          <span className="text-[11px]">فتح الملف الوارد</span>
                        </button>
                      )}
                      {hasOutFile && (
                        <button
                          onClick={(e: any) => { e.stopPropagation(); openFile(a, 'outgoing', folderFilesMap); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-900/50 hover:bg-emerald-500 hover:scale-105 transition-all"
                        >
                          <FileDown className="w-4 h-4"/> 
                          <span className="text-[11px]">فتح الملف الصادر</span>
                        </button>
                      )}
                      {!hasLocalFile && a.localFileName && (
                        <span className="text-[10px] text-amber-500 font-bold bg-amber-500/10 px-2 py-1 rounded-lg" title={`الملف: ${a.localFileName} - ربط مجلد السكنر لعرضه`}>
                          📎 مجلد السكنر غير متصل
                        </span>
                      )}
                      {!hasLocalFile && !hasOutFile && !a.localFileName && <span className="text-slate-700 text-[10px]">لا يوجد ملف</span>}
                    </div>
                  </td>
                  <td className="p-2.5 text-center">
                    <div className="flex flex-col items-center gap-1">
                      {a.needsFollowUp && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">متابعة</span>
                      )}
                      {a.category && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300">{a.category}</span>
                      )}
                    </div>
                  </td>
                  {canEdit && (
                    <td className="p-2.5" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => { setEditingItem(a); setIncFile(null); setOutFile(null); setFormType(a.isStandaloneOutgoing ? 'outgoing' : a.hasOutgoing ? 'both' : 'incoming'); setShowForm(true); }}
                          className="p-1.5 bg-sky-500/20 text-sky-400 rounded-lg hover:bg-sky-500 hover:text-slate-800 dark:text-white transition-all">
                          <Edit className="w-3 h-3"/>
                        </button>
                        <button onClick={() => handleDelete(a)} className="p-1.5 bg-rose-500/20 text-rose-400 rounded-lg hover:bg-rose-500 hover:text-white transition-all">
                          <Trash2 className="w-3 h-3"/>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

        </>
      )}

      {/* ── Folder Files Quick Attach (when row selected) ── */}
      {selectedForAttach && folder.files.length > 0 && canEdit && (
        <div className="bg-cyan-950/40 border border-cyan-500/30 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-black text-cyan-300 flex items-center gap-2">
              <Link2 className="w-4 h-4"/> إرفاق ملف بالسجل المحدد
            </p>
            <div className="flex-1 max-w-sm mx-4 relative">
              <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-cyan-500 opacity-50" />
              <input type="text" placeholder="ابحث عن ملف قديم بالاسم..." value={quickSearch} onChange={e => setQuickSearch(e.target.value)}
                className="w-full h-8 bg-cyan-950/50 border border-cyan-800 rounded-xl pr-8 pl-2 text-xs font-bold text-cyan-100 placeholder-cyan-800/50 focus:outline-none focus:border-cyan-500" />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setAttachType('incoming')} className={`px-3 py-1 rounded-lg text-xs font-bold ${attachType === 'incoming' ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'}`}>وارد</button>
              <button onClick={() => setAttachType('outgoing')} className={`px-3 py-1 rounded-lg text-xs font-bold ${attachType === 'outgoing' ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'}`}>صادر</button>
              <button onClick={() => setSelectedForAttach(null)} className="p-1 text-slate-400 hover:text-rose-400"><X className="w-4 h-4"/></button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto custom-scrollbar">
            {folder.files.filter(f => !quickSearch || f.name.toLowerCase().includes(quickSearch.toLowerCase())).slice(0, 50).map(f => (
              <button key={f.name}
                onClick={async () => {
                  try {
                    const record = records.find(r => r.id === selectedForAttach);
                    if (record) {
                      await editEntry(record.id,
                        {
                          ...record,
                          ...(attachType === 'incoming' ? { incomingFileName: f.name } : { outgoingFileName: f.name }),
                        },
                        attachType === 'incoming' ? f.handle : undefined,
                        attachType === 'outgoing' ? f.handle : undefined,
                      );
                      globalShowAlert(`تم ربط "${f.name}" بنجاح!`);
                      setSelectedForAttach(null);
                    }
                  } catch(e) { globalShowAlert('خطأ في الربط'); }
                }}
                className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-[10px] font-bold hover:bg-cyan-700 hover:text-slate-800 dark:text-white border border-slate-300/40 dark:border-slate-600/40 transition-all truncate max-w-[200px]">
                📄 {f.name}
              </button>
            ))}
            {folder.files.filter(f => !quickSearch || f.name.toLowerCase().includes(quickSearch.toLowerCase())).length === 0 && (
              <p className="text-xs text-cyan-700 font-bold p-2">لا يوجد ملف يطابق البحث</p>
            )}
          </div>
        </div>
      )}

      {/* ── Form Modal ── */}
      {showForm && (
        <Modal
          title={
            <span className="flex items-center gap-2">
              {editingItem ? <Edit className="w-5 h-5 text-amber-400"/> : <Plus className="w-5 h-5 text-emerald-400"/>}
              {editingItem ? 'تعديل السجل' : 'إضافة كتاب جديد'}
            </span>
          }
          onClose={() => { setShowForm(false); setIncFile(null); setOutFile(null); }}
          onSubmit={handleSubmit}
        >
          {/* Type */}
          <div className="flex gap-1.5 p-1 bg-white/60 dark:bg-slate-900/60 rounded-xl w-fit border border-slate-200/40 dark:border-slate-700/40">
            {[
              { k: 'incoming', l: 'وارد', i: <ArrowDownToLine className="w-3.5 h-3.5"/> },
              { k: 'both', l: 'وارد + صادر', i: <RefreshCw className="w-3.5 h-3.5"/> },
              { k: 'outgoing', l: 'صادر مستقل', i: <ArrowUpFromLine className="w-3.5 h-3.5"/> },
            ].map(t => (
              <button key={t.k} type="button" onClick={() => setFormType(t.k as any)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-black transition-all ${formType === t.k ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                {t.i} {t.l}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
            {/* Incoming */}
            {(formType === 'incoming' || formType === 'both') && (
              <div className="md:col-span-2 bg-blue-950/30 border border-blue-500/20 rounded-2xl p-4">
                <h4 className="text-blue-400 font-black mb-3 flex items-center gap-2 text-sm">
                  <ArrowDownToLine className="w-4 h-4"/> بيانات الوارد
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="التسلسل" name="serialNumber" defaultValue={editingItem?.serialNumber} required/>
                  <Field label="وارد القسم (رقم)" name="incomingSection" defaultValue={editingItem?.incomingSection}/>
                  <Field label="تاريخ وارد القسم" name="incomingDate" type="date" defaultValue={editingItem?.incomingDate||today()}/>
                  <Field label="الجهة الوارد منها" name="incomingSource" defaultValue={editingItem?.incomingSource} list="src-list" required/>
                  <datalist id="src-list">{SOURCES.map(s => <option key={s} value={s}/>)}</datalist>
                  <Field label="رقم الكتاب" name="incomingBookNo" defaultValue={editingItem?.incomingBookNo} required/>
                  <Field label="تاريخ الكتاب" name="incomingBookDate" type="date" defaultValue={editingItem?.incomingBookDate||today()} required/>
                  {isLogisticsDept && <Field label="اسم رئيس اللجنة" name="committeeChair" defaultValue={editingItem?.committeeChair}/>}
                </div>
                <div className="mt-3">
                  <label className="text-[10px] text-slate-400 mb-1 block font-bold">الموضوع <span className="text-rose-400">*</span></label>
                  <textarea name="subject" required rows={2} defaultValue={editingItem?.subject}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl p-3 text-sm text-slate-800 dark:text-white font-bold outline-none focus:border-blue-400 resize-none"/>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-3">
                  <div>
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">التصنيف</label>
                    <select name="category" defaultValue={editingItem?.category||''}
                      className="w-full h-10 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl px-2 text-sm text-slate-800 dark:text-white font-bold focus:outline-none focus:border-blue-400">
                      <option value="">غير محدد</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">أحيل إلى</label>
                    <select name="referredTo" defaultValue={editingItem?.referredTo||''}
                      className="w-full h-10 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl px-2 text-sm text-slate-800 dark:text-white font-bold focus:outline-none focus:border-blue-400">
                      <option value="">-</option>
                      {SECTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <Field label="ملف الحفظ" name="saveLocation" defaultValue={editingItem?.saveLocation}/>
                </div>

                {/* File attach */}
                <div className="mt-3 bg-white/40 dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200/30 dark:border-slate-700/30">
                  <p className="text-[10px] font-black text-slate-400 mb-2">📎 ملف الكتاب الوارد</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {incFile ? (
                      <span className="flex items-center gap-1.5 text-emerald-400 font-bold text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5"/> {incFile.name}
                        <button type="button" onClick={() => setIncFile(null)} className="text-rose-400 hover:text-rose-300"><X className="w-3 h-3"/></button>
                      </span>
                    ) : editingItem?.incomingFileName ? (
                      <span className="text-blue-400 text-xs font-bold">✓ {editingItem.incomingFileName}</span>
                    ) : null}
                    {folder.files.length > 0 && (
                      <div className="relative flex items-center">
                        <FolderSync className="w-3 h-3 absolute right-2 text-cyan-400 pointer-events-none" />
                        <select 
                          className="pl-2 pr-7 py-1.5 bg-cyan-900/30 text-cyan-400 border border-cyan-600/30 rounded-xl text-xs font-bold appearance-none outline-none focus:border-cyan-400 max-w-[200px]"
                          onChange={(e) => {
                             const name = e.target.value;
                             if (!name) return;
                             const f = folder.files.find(x => x.name === name);
                             if (f) setIncFile(f.handle);
                             e.target.value = ''; // reset after pick
                          }}
                          defaultValue=""
                        >
                          <option value="" disabled>اختر الملف المرفق من السكنر (الأحدث أولاً)</option>
                          {folder.files.slice(0, 50).map(f => (
                             <option key={f.name} value={f.name}>{f.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <label className="px-3 py-1.5 bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 hover:bg-slate-600">
                      <Upload className="w-3 h-3"/> رفع ملف
                      <input type="file" accept=".pdf,image/*" className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          // For uploaded files from picker - use legacy base64
                          // We'll treat these as blob URLs temporarily
                          // Store in IndexedDB as base64
                          const reader = new FileReader();
                          reader.onload = () => {
                            // Create a fake FileHandle-like object won't work
                            // Instead show message to use folder
                          };
                        }}/>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Outgoing */}
            {(formType === 'outgoing' || formType === 'both') && (
              <div className="md:col-span-2 bg-emerald-950/30 border border-emerald-500/20 rounded-2xl p-4">
                <h4 className="text-emerald-400 font-black mb-3 flex items-center gap-2 text-sm">
                  <ArrowUpFromLine className="w-4 h-4"/> بيانات الصادر
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="رقم الصادر" name="outgoingBookNo" defaultValue={editingItem?.outgoingBookNo}/>
                  <Field label="تاريخ الصادر" name="outgoingBookDate" type="date" defaultValue={editingItem?.outgoingBookDate}/>
                  <Field label="صادر إلى" name="outgoingDestination" defaultValue={editingItem?.outgoingDestination}/>
                </div>
                {formType === 'outgoing' && (
                  <div className="mt-3">
                    <label className="text-[10px] text-slate-400 mb-1 block font-bold">الموضوع <span className="text-rose-400">*</span></label>
                    <textarea name="subject" required rows={2} defaultValue={editingItem?.subject}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl p-3 text-sm text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-400 resize-none"/>
                  </div>
                )}
                <div className="mt-3 bg-white/40 dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200/30 dark:border-slate-700/30">
                  <p className="text-[10px] font-black text-slate-400 mb-2">📎 ملف الكتاب الصادر</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {outFile ? (
                      <span className="flex items-center gap-1.5 text-emerald-400 font-bold text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5"/> {outFile.name}
                        <button type="button" onClick={() => setOutFile(null)} className="text-rose-400 hover:text-rose-300"><X className="w-3 h-3"/></button>
                      </span>
                    ) : editingItem?.outgoingFileName ? (
                      <span className="text-emerald-400 text-xs font-bold">✓ {editingItem.outgoingFileName}</span>
                    ) : null}
                    {folder.files.length > 0 && (
                      <div className="relative flex items-center">
                        <FolderSync className="w-3 h-3 absolute right-2 text-cyan-400 pointer-events-none" />
                        <select 
                          className="pl-2 pr-7 py-1.5 bg-cyan-900/30 text-cyan-400 border border-cyan-600/30 rounded-xl text-xs font-bold appearance-none outline-none focus:border-cyan-400 max-w-[200px]"
                          onChange={(e) => {
                             const name = e.target.value;
                             if (!name) return;
                             const f = folder.files.find(x => x.name === name);
                             if (f) setOutFile(f.handle);
                             e.target.value = ''; // reset after pick
                          }}
                          defaultValue=""
                        >
                          <option value="" disabled>اختر الملف المرفق من السكنر (الأحدث أولاً)</option>
                          {folder.files.slice(0, 50).map(f => (
                             <option key={f.name} value={f.name}>{f.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {formType === 'both' && (
              <div className="md:col-span-2 flex items-center gap-2">
                <input type="checkbox" name="hasOutgoing" id="hasOutgoing" defaultChecked={editingItem?.hasOutgoing ?? true} className="w-4 h-4 accent-emerald-500"/>
                <label htmlFor="hasOutgoing" className="text-sm font-bold text-emerald-300">تم إصدار رد (صادر) على هذا الوارد</label>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="text-[10px] text-slate-400 mb-1 block font-bold">ملاحظات</label>
              <textarea name="notes" rows={2} defaultValue={editingItem?.notes||''}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500 resize-none"/>
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <input type="checkbox" name="needsFollowUp" id="nfu" defaultChecked={editingItem?.needsFollowUp??false} className="w-4 h-4 accent-amber-500"/>
              <label htmlFor="nfu" className="text-sm font-bold text-amber-300">يحتاج متابعة</label>
            </div>
          </div>
        </Modal>
      )}

      {/* ── Excel Import Panel ── */}
      {showExcelImport && (
        <ExcelImportPanel
          onImport={handleExcelImport}
          onClose={() => setShowExcelImport(false)}
        />
      )}
    </div>
  );
}