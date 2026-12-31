"use client";

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search, Eye, Download, X, ChevronLeft, ChevronRight,
  Archive, ArrowDownToLine, ArrowUpFromLine, UserCheck,
  Loader2, RefreshCw, ExternalLink, Pencil, Sparkles, Save, ArrowLeftRight, Printer, Upload,
  ArrowUpDown, ArrowUp, ArrowDown, Send, Trash2
} from 'lucide-react';
import { STAFF_DATA } from '@/lib/staffData';
import { auth } from '@/lib/firebase';
import { globalShowAlert } from '@/components/UIProvider';
import { scannerPing, scannerFetchScan, openScannerSetup, pagesToPdf } from '@/lib/scannerBridge';
import { compressDocumentScan } from '@/lib/imageCompression';

export interface LogisticsArchiveItem {
  id: string;
  type: 'incoming' | 'outgoing' | 'archive_2024' | 'archive_old' | 'unindexed';
  serial: string;
  committeeChair?: string;
  subject?: string;
  party?: string;
  bookNo?: string;
  bookDate?: string;
  prepDate?: string;
  author?: string;
  issuingDept?: string;
  referredTo?: string;
  year?: number;
  notes?: string;
  filePath?: string;
  fileName?: string;
}

interface Props {
  /** 'all' في الأرشفة المحلية، 'incoming' في البريد الوارد، 'outgoing' في البريد الصادر */
  defaultType?: 'all' | 'incoming' | 'outgoing';
  /** إخفاء أزرار تبديل النوع عند تثبيته على الوارد أو الصادر */
  lockType?: boolean;
  theme?: string;
  title?: string;
  /** نص بحث مُمرّر من مربع البحث العلوي في البريد الوارد/الصادر أو الأرشفة */
  externalQuery?: string;
  externalDateFrom?: string;
  externalDateTo?: string;
  /** الكتب الحية المسجلة حديثاً داخل الشعبة لتظهر مدمجة مباشرة في أعلى نفس الجدول */
  liveDivisionMail?: any[];
  onOpenLiveMail?: (mail: any) => void;
  onDeleteLiveMail?: (id: string, number: string) => void;
}

const TYPE_LABELS: Record<string, { label: string; badge: string }> = {
  incoming: { label: 'وارد', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30' },
  outgoing: { label: 'صادر', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30' },
};

export default function LogisticsArchiveExplorer({
  defaultType = 'all',
  lockType = false,
  theme = 'dark',
  title,
  externalQuery,
  externalDateFrom,
  externalDateTo,
  liveDivisionMail = [],
  onOpenLiveMail,
  onDeleteLiveMail,
}: Props) {
  const [activeType, setActiveType] = useState<string>(defaultType);
  const [q, setQ] = useState(externalQuery || '');
  const [chairFilter, setChairFilter] = useState('');
  const [bookNoFilter, setBookNoFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [onlyWithChair, setOnlyWithChair] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'regDate' | 'bookNo'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const limit = 50;

  // مزامنة مربع البحث العلوي مباشرة مع بحث الأرشيف
  useEffect(() => {
    if (externalQuery !== undefined) {
      setQ(externalQuery);
    }
  }, [externalQuery]);

  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(true);
  const [items, setItems] = useState<LogisticsArchiveItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [years, setYears] = useState<number[]>([]);
  const [previewItem, setPreviewItem] = useState<LogisticsArchiveItem | null>(null);
  const [editItem, setEditItem] = useState<LogisticsArchiveItem | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editOcrBusy, setEditOcrBusy] = useState(false);
  const [editScanBusy, setEditScanBusy] = useState(false);
  const [editPendingFile, setEditPendingFile] = useState<{ base64: string; name: string } | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  const debounceRef = useRef<any>(null);

  const fetchArchive = useCallback(async (targetPage: number) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('type', lockType ? defaultType : activeType);
      if (q.trim()) params.set('q', q.trim());
      if (chairFilter.trim()) params.set('chair', chairFilter.trim());
      if (bookNoFilter.trim()) params.set('bookNo', bookNoFilter.trim());
      if (yearFilter) params.set('year', yearFilter);
      if (externalDateFrom) params.set('dateFrom', externalDateFrom);
      if (externalDateTo) params.set('dateTo', externalDateTo);
      if (onlyWithChair) params.set('onlyWithChair', '1');
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);
      params.set('page', String(targetPage));
      params.set('limit', String(limit));

      const res = await fetch(`/api/archives/logistics/search?${params.toString()}`);
      if (!res.ok) throw new Error('failed');
      const data = await res.json();
      setReady(Boolean(data.ready));
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(Number(data.total || 0));
      setTotalPages(Number(data.totalPages || 1));
      setStats(data.stats || {});
      setYears(Array.isArray(data.years) ? data.years : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [activeType, defaultType, lockType, q, chairFilter, bookNoFilter, yearFilter, onlyWithChair, externalDateFrom, externalDateTo, sortBy, sortDir]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      fetchArchive(1);
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [activeType, q, chairFilter, bookNoFilter, yearFilter, onlyWithChair, sortBy, sortDir, fetchArchive]);

  const toggleColumnSort = (col: 'date' | 'regDate' | 'bookNo') => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages) return;
    setPage(nextPage);
    fetchArchive(nextPage);
  };

  const fileUrl = (item: LogisticsArchiveItem, download = false) => {
    if (!item.filePath) return '';
    const p = new URLSearchParams();
    p.set('path', item.filePath);
    if (item.fileName) p.set('name', item.fileName);
    if (download) p.set('download', '1');
    return `/api/archives/logistics/file?${p.toString()}`;
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setEditSaving(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => '');
      const res = await fetch('/api/archives/logistics/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          id: editItem.id,
          type: editItem.type === 'outgoing' ? 'outgoing' : 'incoming',
          bookNo: editItem.bookNo || '',
          bookDate: editItem.bookDate || '',
          subject: editItem.subject || '',
          party: editItem.party || '',
          author: editItem.author || '',
          committeeChair: editItem.committeeChair || '',
          notes: editItem.notes || '',
          auditedByAi: Boolean((editItem as any).auditedByAi),
          ...(editPendingFile ? { fileBase64: editPendingFile.base64, fileName: editPendingFile.name } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        globalShowAlert(data?.error || 'تعذر حفظ التعديل', 'error');
        return;
      }
      globalShowAlert('تم حفظ التعديلات وتحديث التصنيف بنجاح ✓', 'success');
      setEditItem(null);
      setEditPendingFile(null);
      fetchArchive(page);
    } catch {
      globalShowAlert('حدث خطأ أثناء الحفظ', 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleEditManualFile = async (file: File) => {
    setEditScanBusy(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read_error'));
          reader.readAsDataURL(file);
        });
        setEditPendingFile({ base64: dataUrl, name: file.name });
      } else {
        const rawUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read_error'));
          reader.readAsDataURL(file);
        });
        const compressed = await compressDocumentScan(rawUrl);
        const pdfUrl = await pagesToPdf([compressed]);
        const pdfName = file.name.replace(/\.[^.]+$/, '') + '.pdf';
        setEditPendingFile({ base64: pdfUrl, name: pdfName });
      }
      globalShowAlert('تم تجهيز وضغط الملف — اضغط «حفظ التعديلات» لتثبيته ✓', 'success');
    } catch {
      globalShowAlert('تعذر قراءة الملف المختار', 'error');
    } finally {
      setEditScanBusy(false);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
    }
  };

  const handleEditScan = async () => {
    setEditScanBusy(true);
    try {
      const ping = await scannerPing();
      if (!ping?.ok) {
        openScannerSetup();
        globalShowAlert('برنامج السكنر المحلي غير متصل — يرجى تشغيله أو الإرفاق يدوياً', 'warning');
        return;
      }
      const res = await scannerFetchScan({ color: 'color' });
      if (!res.ok) throw new Error('scan_failed');
      const data = await res.json();
      const pages: string[] = Array.isArray(data?.pages) ? data.pages : (data?.image ? [data.image] : []);
      if (pages.length === 0) throw new Error('no_pages');
      const compressedPages = await Promise.all(pages.map((p) => compressDocumentScan(p)));
      const pdfUrl = await pagesToPdf(compressedPages);
      const name = `scan_${editItem?.bookNo || Date.now()}.pdf`;
      setEditPendingFile({ base64: pdfUrl, name });
      globalShowAlert(`تم سحب وضغط ${compressedPages.length} صفحة من السكنر — اضغط «حفظ التعديلات» ✓`, 'success');
    } catch {
      globalShowAlert('تعذر السحب من السكنر — يمكنك الإرفاق يدوياً', 'error');
    } finally {
      setEditScanBusy(false);
    }
  };

  const handleOcrAuditEdit = async () => {
    if (!editItem?.filePath) return;
    setEditOcrBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => '');
      const res = await fetch('/api/mail/ocr-extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          archivePath: editItem.filePath,
          direction: editItem.type === 'outgoing' ? 'outgoing' : 'incoming',
          isLogistics: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.fields) {
        globalShowAlert(data?.error || 'تعذرت القراءة التلقائية للكتاب', 'error');
        return;
      }
      const f = data.fields;
      const toDmy = (iso: string) => {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
      };
      setEditItem((prev) => prev ? ({
        ...prev,
        type: f.direction === 'outgoing' ? 'outgoing' : (f.direction === 'incoming' ? 'incoming' : prev.type),
        bookNo: f.number || prev.bookNo,
        bookDate: f.date ? toDmy(f.date) : prev.bookDate,
        party: f.party || prev.party,
        subject: f.subject || prev.subject,
        author: f.author || prev.author,
        committeeChair: f.committeeChair || prev.committeeChair,
        auditedByAi: true,
      } as any) : null);
      globalShowAlert('تمت قراءة الكتاب وتعبئة الحقول تلقائياً — راجعها ثم اضغط حفظ ✓', 'success');
    } catch {
      globalShowAlert('حدث خطأ أثناء القراءة التلقائية', 'error');
    } finally {
      setEditOcrBusy(false);
    }
  };

  const isDark = theme === 'dark';

  const typeTabs = [
    { id: 'all', label: 'الأرشيف الكلي (الوارد + الصادر)', count: (stats.incoming_rows || 0) + (stats.outgoing_rows || 0), icon: Archive },
    { id: 'incoming', label: 'البريد الوارد', count: stats.incoming_rows || 0, icon: ArrowDownToLine },
    { id: 'outgoing', label: 'البريد الصادر', count: stats.outgoing_rows || 0, icon: ArrowUpFromLine },
  ];

  const effectiveType = lockType ? defaultType : activeType;

  const getRegistrationDate = (item: LogisticsArchiveItem): { date: string; isExplicit: boolean } => {
    const notesStr = String(item.notes || '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    const mDmy = notesStr.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})/);
    if (mDmy) {
      return {
        date: `${mDmy[1].padStart(2, '0')}/${mDmy[2].padStart(2, '0')}/${mDmy[3]}`,
        isExplicit: true,
      };
    }
    const mYmd = notesStr.match(/(20\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (mYmd) {
      return {
        date: `${mYmd[3].padStart(2, '0')}/${mYmd[2].padStart(2, '0')}/${mYmd[1]}`,
        isExplicit: true,
      };
    }
    if (item.prepDate && item.prepDate.trim()) {
      return { date: item.prepDate.trim(), isExplicit: true };
    }
    if (item.bookDate && item.bookDate.trim()) {
      return { date: item.bookDate.trim(), isExplicit: false };
    }
    return { date: '—', isExplicit: false };
  };

  const showIncomingRegDateCol = effectiveType !== 'outgoing';
  const totalCols = (lockType ? 8 : 9) + (showIncomingRegDateCol ? 1 : 0);

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
        isDark
          ? 'bg-[#0a1d14]/80 border-emerald-500/25 text-white'
          : 'bg-white border-slate-200 text-slate-800 shadow-sm'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black">
              {title || (
                effectiveType === 'incoming'
                  ? 'سجل البريد الوارد لشعبة المتابعة اللوجستية'
                  : effectiveType === 'outgoing'
                  ? 'سجل البريد الصادر لشعبة المتابعة اللوجستية'
                  : 'الأرشيف الشامل لشعبة المتابعة اللوجستية (الوارد والصادر)'
              )}
            </h3>
            <p className="text-xs font-bold text-slate-400">
              {ready
                ? `إجمالي المطابق للبحث: ${(total + (liveDivisionMail?.length || 0)).toLocaleString('en-US')} سجل — جميع المرفقات مضغوطة ومتاحة للعرض الفوري`
                : 'جاري تهيئة فهرس الأرشيف على السيرفر...'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchArchive(page)}
          className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all ${
            isDark
              ? 'bg-slate-800/70 border-slate-700 text-slate-200 hover:bg-slate-700'
              : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          تحديث
        </button>
      </div>

      {/* Type Tabs (when not locked to incoming/outgoing) */}
      {!lockType && (
        <div className="flex flex-wrap gap-2">
          {typeTabs.map((t) => {
            const Icon = t.icon;
            const active = activeType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveType(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-600/20'
                    : isDark
                    ? 'bg-slate-900/60 border-slate-700/70 text-slate-300 hover:border-emerald-500/40'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-emerald-500/15 text-emerald-500'}`}>
                  {t.count.toLocaleString('en-US')}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="بحث شامل (الموضوع، الجهة، المحرر، المرسل، رئيس اللجنة، الرقم...)"
            className={`w-full h-10 pr-9 pl-3 rounded-xl border text-xs font-bold focus:outline-none focus:border-emerald-500 ${
              isDark
                ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500'
                : 'bg-slate-50 border-slate-300 text-slate-800 placeholder:text-slate-400'
            }`}
          />
        </div>

        <div className="lg:col-span-2">
          <input
            type="text"
            value={bookNoFilter}
            onChange={(e) => setBookNoFilter(e.target.value)}
            placeholder="رقم الكتاب (مفرد)"
            className={`w-full h-10 px-3 rounded-xl border text-xs font-bold focus:outline-none focus:border-emerald-500 ${
              isDark
                ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500'
                : 'bg-slate-50 border-slate-300 text-slate-800 placeholder:text-slate-400'
            }`}
          />
        </div>

        <div className="lg:col-span-3 relative">
          <UserCheck className="w-4 h-4 text-amber-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={chairFilter}
            onChange={(e) => setChairFilter(e.target.value)}
            placeholder="بحث باسم رئيس اللجنة..."
            className={`w-full h-10 pr-9 pl-3 rounded-xl border text-xs font-bold focus:outline-none focus:border-amber-500 ${
              isDark
                ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500'
                : 'bg-slate-50 border-slate-300 text-slate-800 placeholder:text-slate-400'
            }`}
          />
        </div>

        <div className="lg:col-span-1">
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className={`w-full h-10 px-2 rounded-xl border text-xs font-bold focus:outline-none focus:border-emerald-500 ${
              isDark
                ? 'bg-slate-900/80 border-slate-700 text-white'
                : 'bg-slate-50 border-slate-300 text-slate-800'
            }`}
          >
            <option value="">كل السنوات</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 flex items-center">
          <label className={`w-full h-10 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer select-none ${
            onlyWithChair
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
              : isDark
              ? 'bg-slate-900/60 border-slate-700 text-slate-300'
              : 'bg-slate-50 border-slate-300 text-slate-700'
          }`}>
            <input
              type="checkbox"
              checked={onlyWithChair}
              onChange={(e) => setOnlyWithChair(e.target.checked)}
              className="accent-amber-500"
            />
            <span>لديها رئيس لجنة فقط</span>
          </label>
        </div>
      </div>

      {/* شريط الترتيب بأسهم الأعلى والأدنى */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-black text-slate-400 flex items-center gap-1 ml-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-emerald-500" />
            ترتيب حسب:
          </span>
          {(
            [
              { id: 'date' as const, label: 'تاريخ الكتاب' },
              ...(showIncomingRegDateCol ? [{ id: 'regDate' as const, label: 'تاريخ تسجيل الوارد' }] : []),
              { id: 'bookNo' as const, label: 'رقم الكتاب' },
            ]
          ).map((opt) => {
            const active = sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleColumnSort(opt.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border inline-flex items-center gap-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                    : isDark
                    ? 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-emerald-500/50'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-emerald-400'
                }`}
              >
                <span>{opt.label}</span>
                {active ? (
                  sortDir === 'desc' ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowUpDown className="w-3 h-3 opacity-60" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          className={`px-3 py-1.5 rounded-xl text-[11px] font-black border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
            isDark
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25'
              : 'bg-cyan-50 border-cyan-300 text-cyan-700 hover:bg-cyan-100'
          }`}
          title="تبديل اتجاه الترتيب بين الأعلى/الأحدث والأدنى/الأقدم"
        >
          {sortDir === 'desc' ? (
            <>
              <ArrowDown className="w-3.5 h-3.5" />
              <span>الأحدث / الأعلى أولاً</span>
            </>
          ) : (
            <>
              <ArrowUp className="w-3.5 h-3.5" />
              <span>الأقدم / الأدنى أولاً</span>
            </>
          )}
        </button>
      </div>

      {/* Table */}
      <div className={`overflow-x-auto rounded-xl border ${isDark ? 'border-slate-700/70' : 'border-slate-200'}`}>
        <table className="w-full text-right text-xs border-collapse">
          <thead>
            <tr className={isDark ? 'bg-slate-900/90 text-slate-300 border-b border-slate-700' : 'bg-slate-100 text-slate-700 border-b border-slate-200'}>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">ت</th>
              {!lockType && <th className="py-2.5 px-2.5 font-black whitespace-nowrap">التصنيف</th>}
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleColumnSort('bookNo')}
                  className="inline-flex items-center gap-1 hover:text-emerald-400 transition-colors cursor-pointer"
                  title="ترتيب حسب رقم الكتاب"
                >
                  <span>رقم الكتاب</span>
                  {sortBy === 'bookNo' ? (
                    sortDir === 'desc' ? <ArrowDown className="w-3.5 h-3.5 text-emerald-400" /> : <ArrowUp className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <ArrowUpDown className="w-3 h-3 opacity-50" />
                  )}
                </button>
              </th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleColumnSort('date')}
                  className="inline-flex items-center gap-1 hover:text-emerald-400 transition-colors cursor-pointer"
                  title="ترتيب حسب تاريخ الكتاب"
                >
                  <span>تاريخ الكتاب</span>
                  {sortBy === 'date' ? (
                    sortDir === 'desc' ? <ArrowDown className="w-3.5 h-3.5 text-emerald-400" /> : <ArrowUp className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <ArrowUpDown className="w-3 h-3 opacity-50" />
                  )}
                </button>
              </th>
              {showIncomingRegDateCol && (
                <th className="py-2.5 px-2.5 font-black whitespace-nowrap text-cyan-500">
                  <button
                    type="button"
                    onClick={() => toggleColumnSort('regDate')}
                    className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer"
                    title="ترتيب حسب تاريخ تسجيل الوارد"
                  >
                    <span>تاريخ تسجيل الوارد</span>
                    {sortBy === 'regDate' ? (
                      sortDir === 'desc' ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    )}
                  </button>
                </th>
              )}
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap text-amber-500">رئيس اللجنة</th>
              <th className="py-2.5 px-2.5 font-black min-w-[180px]">الموضوع</th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">
                {effectiveType === 'outgoing' ? 'الجهة المرسل إليها' : 'الجهة المرسلة / المصدر'}
              </th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">المحرر</th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap text-center">المرفق / إجراء</th>
            </tr>
          </thead>
          <tbody>
            {loading && (!liveDivisionMail || liveDivisionMail.length === 0) ? (
              <tr>
                <td colSpan={totalCols} className="py-12 text-center text-slate-400 font-bold">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                  جاري البحث في الأرشيف...
                </td>
              </tr>
            ) : items.length === 0 && !(page === 1 && liveDivisionMail && liveDivisionMail.length > 0) ? (
              <tr>
                <td colSpan={totalCols} className="py-10 text-center text-slate-400 font-bold">
                  لا توجد سجلات مطابقة لخيارات البحث الحالية.
                </td>
              </tr>
            ) : (
              <>
              {page === 1 && Array.isArray(liveDivisionMail) && liveDivisionMail.map((m, lIdx) => {
                const liveRegDate = m.incomingDate || m.incomingStamp?.incomingDate || m.date || '—';
                const liveAuthor = m.incomingStamp?.registeredBy || m.author || '—';
                return (
                  <tr
                    key={`live-${m.id}`}
                    className={`border-b transition-colors ${
                      isDark
                        ? 'border-emerald-500/20 bg-emerald-950/20 hover:bg-emerald-950/40'
                        : 'border-emerald-100 bg-emerald-50/40 hover:bg-emerald-50'
                    }`}
                  >
                    <td className="py-2 px-2.5 font-bold text-emerald-400 whitespace-nowrap">
                      {lIdx + 1}
                    </td>
                    {!lockType && (
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black ${(TYPE_LABELS[effectiveType === 'outgoing' ? 'outgoing' : 'incoming']).badge}`}>
                          {m.type || (effectiveType === 'outgoing' ? 'صادر' : 'وارد')}
                        </span>
                      </td>
                    )}
                    <td className="py-2 px-2.5 font-black whitespace-nowrap text-emerald-500">
                      {m.number || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-bold whitespace-nowrap text-slate-400" dir="ltr">
                      {m.date || '—'}
                    </td>
                    {showIncomingRegDateCol && (
                      <td className="py-2 px-2.5 font-bold whitespace-nowrap" dir="ltr">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-500 border border-cyan-500/30 font-black">
                          {liveRegDate}
                        </span>
                      </td>
                    )}
                    <td className="py-2 px-2.5 font-bold">
                      {m.committeeChair ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-500 border border-amber-500/30 font-black">
                          <UserCheck className="w-3 h-3 flex-shrink-0" />
                          {m.committeeChair}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 font-bold max-w-[300px]">
                      <div className="line-clamp-2">{m.subject || '—'}</div>
                      {m.targetEmployeeName && (
                        <div className="text-[10px] text-purple-400 font-black mt-0.5">
                          👤 محال للموظف: {m.targetEmployeeName}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 font-bold max-w-[180px] truncate">
                      {m.party || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-bold whitespace-nowrap text-slate-400">
                      {liveAuthor}
                    </td>
                    <td className="py-2 px-2.5 whitespace-nowrap text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenLiveMail?.(m)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1 transition-all"
                          title="معاينة الكتاب والمرفق"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          عرض
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenLiveMail?.(m)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black inline-flex items-center gap-1 transition-all"
                          title="إحالة الكتاب لموظف داخل الشعبة"
                        >
                          <Send className="w-3 h-3" />
                          إحالة لموظف
                        </button>
                        {onDeleteLiveMail && (
                          <button
                            type="button"
                            onClick={() => onDeleteLiveMail(m.id, m.number)}
                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-600 hover:text-white border border-rose-500/30 transition-all"
                            title="حذف (صلاحية المبرمج)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {items.map((item, idx) => {
                const badge = TYPE_LABELS[item.type] || TYPE_LABELS.incoming;
                return (
                  <tr
                    key={item.id}
                    className={`border-b transition-colors ${
                      isDark
                        ? 'border-slate-800/80 hover:bg-emerald-950/30'
                        : 'border-slate-100 hover:bg-emerald-50/50'
                    }`}
                  >
                    <td className="py-2 px-2.5 font-bold text-slate-400 whitespace-nowrap">
                      {(page - 1) * limit + (page === 1 ? (liveDivisionMail?.length || 0) : 0) + idx + 1}
                    </td>
                    {!lockType && (
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black ${badge.badge}`}>
                          {badge.label}
                        </span>
                      </td>
                    )}
                    <td className="py-2 px-2.5 font-black whitespace-nowrap text-emerald-500">
                      {item.bookNo || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-bold whitespace-nowrap text-slate-400" dir="ltr">
                      {item.bookDate || '—'}
                    </td>
                    {showIncomingRegDateCol && (() => {
                      const reg = getRegistrationDate(item);
                      return (
                        <td className="py-2 px-2.5 font-bold whitespace-nowrap" dir="ltr">
                          {item.type === 'outgoing' ? (
                            <span className="text-slate-500">—</span>
                          ) : reg.isExplicit ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-500 border border-cyan-500/30 font-black">
                              {reg.date}
                            </span>
                          ) : (
                            <span className="text-slate-400">{reg.date}</span>
                          )}
                        </td>
                      );
                    })()}
                    <td className="py-2 px-2.5 font-bold">
                      {item.committeeChair ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-500 border border-amber-500/30 font-black">
                          <UserCheck className="w-3 h-3 flex-shrink-0" />
                          {item.committeeChair}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 font-bold max-w-[300px]">
                      <div className="line-clamp-2">{item.subject || '—'}</div>
                      {item.notes && (
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{item.notes}</div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 font-bold max-w-[180px] truncate">
                      {item.party || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-bold whitespace-nowrap text-slate-400">
                      {item.author || '—'}
                    </td>
                    <td className="py-2 px-2.5 whitespace-nowrap text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {item.filePath ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1 transition-all"
                              title={item.fileName || 'معاينة PDF'}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              عرض
                            </button>
                            <a
                              href={fileUrl(item, true)}
                              download
                              className={`p-1.5 rounded-lg border transition-all ${
                                isDark
                                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                              }`}
                              title="تحميل الملف"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          </>
                        ) : (
                          <span className="text-[10px] text-slate-500 px-1">بدون مرفق</span>
                        )}
                        <button
                          type="button"
                          onClick={() => { setEditPendingFile(null); setEditItem({ ...item }); }}
                          className={`p-1.5 rounded-lg border transition-all ${
                            isDark
                              ? 'bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25'
                              : 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                          }`}
                          title="تعديل البيانات أو التبديل بين الوارد والصادر"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs font-bold text-slate-400">
            صفحة <span className="text-emerald-500 font-black">{page}</span> من <span className="font-black">{totalPages.toLocaleString('en-US')}</span> ({total.toLocaleString('en-US')} سجل)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => handlePageChange(page - 1)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 disabled:opacity-40 ${
                isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              <ChevronRight className="w-4 h-4" /> السابق
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => handlePageChange(page + 1)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 disabled:opacity-40 ${
                isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              التالي <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Edit / Reclassify Modal */}
      {editItem && (
        <div
          className="fixed inset-0 z-[320] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
          onClick={() => setEditItem(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#0d1f17] border border-emerald-500/40 text-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-700/80 flex items-center justify-between bg-slate-900/90">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-black">تعديل بيانات الكتاب / تبديل الوارد والصادر</h4>
              </div>
              <div className="flex items-center gap-2">
                {editItem.filePath && (
                  <button
                    type="button"
                    disabled={editOcrBusy}
                    onClick={handleOcrAuditEdit}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-black flex items-center gap-1.5"
                  >
                    {editOcrBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{editOcrBusy ? 'جاري القراءة...' : 'تدقيق تلقائي من الكتاب (OCR)'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditItem(null)}
                  className="p-1.5 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5 text-xs">
              {/* تبديل وارد / صادر */}
              <div>
                <label className="block font-bold text-slate-300 mb-1.5 flex items-center gap-1">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" /> التصنيف (وارد / صادر)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditItem({ ...editItem, type: 'incoming' })}
                    className={`py-2.5 rounded-xl font-black border flex items-center justify-center gap-1.5 transition-all ${
                      editItem.type !== 'outgoing'
                        ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowDownToLine className="w-4 h-4" /> بريد وارد
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditItem({ ...editItem, type: 'outgoing' })}
                    className={`py-2.5 rounded-xl font-black border flex items-center justify-center gap-1.5 transition-all ${
                      editItem.type === 'outgoing'
                        ? 'bg-sky-600 border-sky-400 text-white shadow-md'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowUpFromLine className="w-4 h-4" /> بريد صادر
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">رقم الكتاب (مفرد)</label>
                  <input
                    type="text"
                    value={editItem.bookNo || ''}
                    onChange={(e) => setEditItem({ ...editItem, bookNo: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 font-bold text-white focus:border-emerald-500 outline-none"
                    placeholder="مثال: 3387"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">التاريخ (DD/MM/YYYY)</label>
                  <input
                    type="text"
                    value={editItem.bookDate || ''}
                    onChange={(e) => setEditItem({ ...editItem, bookDate: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 font-bold text-white focus:border-emerald-500 outline-none"
                    placeholder="29/07/2025"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {editItem.type === 'outgoing' ? 'الجهة المرسل إليها' : 'الجهة المرسلة'}
                  </label>
                  <input
                    type="text"
                    value={editItem.party || ''}
                    onChange={(e) => setEditItem({ ...editItem, party: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 font-bold text-white focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">المحرر (من جدول الملاك)</label>
                  <input
                    type="text"
                    list="official-staff-roster-list"
                    value={editItem.author || ''}
                    onChange={(e) => setEditItem({ ...editItem, author: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 font-bold text-white focus:border-emerald-500 outline-none"
                    placeholder="اختر أو اكتب اسم المحرر..."
                  />
                  <datalist id="official-staff-roster-list">
                    {STAFF_DATA.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-bold text-amber-400 mb-1">رئيس اللجنة (إن وجد)</label>
                <input
                  type="text"
                  value={editItem.committeeChair || ''}
                  onChange={(e) => setEditItem({ ...editItem, committeeChair: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-amber-500/40 font-bold text-white focus:border-amber-500 outline-none"
                  placeholder="اسم رئيس اللجنة..."
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">الموضوع</label>
                <textarea
                  rows={2}
                  value={editItem.subject || ''}
                  onChange={(e) => setEditItem({ ...editItem, subject: e.target.value })}
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 font-bold text-white focus:border-emerald-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">الملاحظات</label>
                <input
                  type="text"
                  value={editItem.notes || ''}
                  onChange={(e) => setEditItem({ ...editItem, notes: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 font-bold text-white focus:border-emerald-500 outline-none"
                />
              </div>

              {/* إرفاق أو استبدال المرفق (سكنر / يدوي) */}
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-300">المرفق (سكنر / إرفاق يدوي PDF أو صورة)</label>
                  {editPendingFile ? (
                    <span className="text-[11px] font-black text-emerald-400">✓ جاهز للحفظ: {editPendingFile.name}</span>
                  ) : editItem.filePath ? (
                    <span className="text-[11px] font-bold text-slate-400 truncate max-w-[200px]">الحالي: {editItem.fileName || 'مرفق PDF'}</span>
                  ) : (
                    <span className="text-[11px] font-bold text-amber-400">لا يوجد مرفق حالياً</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={editScanBusy}
                    onClick={handleEditScan}
                    className="h-10 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-50 text-indigo-300 border border-indigo-500/35 font-black flex items-center justify-center gap-1.5 transition-all"
                  >
                    {editScanBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                    <span>سحب من السكنر</span>
                  </button>
                  <input
                    ref={editFileInputRef}
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleEditManualFile(f);
                    }}
                  />
                  <button
                    type="button"
                    disabled={editScanBusy}
                    onClick={() => editFileInputRef.current?.click()}
                    className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-600 font-black flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Upload className="w-4 h-4" />
                    <span>إرفاق ملف يدوياً</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-700/80">
                <button
                  type="button"
                  onClick={() => { setEditItem(null); setEditPendingFile(null); }}
                  className="px-4 py-2 rounded-xl border border-slate-600 text-slate-300 font-bold hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black flex items-center gap-1.5"
                >
                  {editSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{editSaving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PDF Preview Modal */}
      {previewItem && previewItem.filePath && (
        <div
          className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-5xl h-[90vh] rounded-2xl bg-[#0d1f17] border border-emerald-500/40 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 text-white">
              <div className="min-w-0">
                <div className="text-sm font-black truncate">
                  {previewItem.bookNo ? `كتاب رقم (${previewItem.bookNo})` : 'مستند مؤرشف'}
                  {previewItem.committeeChair ? ` — رئيس اللجنة: ${previewItem.committeeChair}` : ''}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {previewItem.subject || previewItem.fileName} {previewItem.bookDate ? `• ${previewItem.bookDate}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={fileUrl(previewItem, false)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> فتح بنافذة جديدة
                </a>
                <a
                  href={fileUrl(previewItem, true)}
                  download
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> تحميل PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={fileUrl(previewItem, false)}
              className="flex-1 w-full bg-white"
              title={previewItem.fileName || 'PDF Preview'}
            />
          </div>
        </div>
      )}
    </div>
  );
}
