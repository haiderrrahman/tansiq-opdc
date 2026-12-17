"use client";

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search, FileText, Eye, Download, X, ChevronLeft, ChevronRight,
  Archive, ArrowDownToLine, ArrowUpFromLine, FolderArchive, UserCheck,
  Loader2, RefreshCw, ExternalLink
} from 'lucide-react';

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
}

const TYPE_LABELS: Record<string, { label: string; badge: string }> = {
  incoming: { label: 'وارد', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30' },
  outgoing: { label: 'صادر', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30' },
  archive_2024: { label: 'أرشفة 2024', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30' },
  archive_old: { label: 'أرشفة قديمة', badge: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30' },
  unindexed: { label: 'مرفق إضافي', badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30' },
};

export default function LogisticsArchiveExplorer({
  defaultType = 'all',
  lockType = false,
  theme = 'dark',
  title,
  externalQuery,
  externalDateFrom,
  externalDateTo,
}: Props) {
  const [activeType, setActiveType] = useState<string>(defaultType);
  const [q, setQ] = useState(externalQuery || '');
  const [chairFilter, setChairFilter] = useState('');
  const [bookNoFilter, setBookNoFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [onlyWithChair, setOnlyWithChair] = useState(false);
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
  }, [activeType, defaultType, lockType, q, chairFilter, bookNoFilter, yearFilter, onlyWithChair, externalDateFrom, externalDateTo]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      fetchArchive(1);
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [activeType, q, chairFilter, bookNoFilter, yearFilter, onlyWithChair, fetchArchive]);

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

  const isDark = theme === 'dark';

  const typeTabs = [
    { id: 'all', label: 'الأرشيف الكلي', count: (stats.incoming_rows || 0) + (stats.outgoing_rows || 0) + (stats.archive_2024_rows || 0) + (stats.archive_old_rows || 0) + (stats.unindexed_rows || 0), icon: Archive },
    { id: 'incoming', label: 'الوارد', count: stats.incoming_rows || 0, icon: ArrowDownToLine },
    { id: 'outgoing', label: 'الصادر', count: stats.outgoing_rows || 0, icon: ArrowUpFromLine },
    { id: 'archive_2024', label: 'أرشفة 2024', count: stats.archive_2024_rows || 0, icon: FolderArchive },
    { id: 'archive_old', label: 'أرشفة قديمة', count: stats.archive_old_rows || 0, icon: FolderArchive },
    { id: 'unindexed', label: 'مرفقات إضافية', count: stats.unindexed_rows || 0, icon: FileText },
  ];

  const effectiveType = lockType ? defaultType : activeType;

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
                  ? 'أرشيف البريد الوارد لشعبة المتابعة اللوجستية (المدقق والمضغوط)'
                  : effectiveType === 'outgoing'
                  ? 'أرشيف البريد الصادر لشعبة المتابعة اللوجستية (المدقق والمضغوط)'
                  : 'الأرشيف الشامل لشعبة المتابعة اللوجستية (الوارد والصادر وأرشفة 2024 والقديمة)'
              )}
            </h3>
            <p className="text-xs font-bold text-slate-400">
              {ready
                ? `إجمالي المطابق للبحث: ${total.toLocaleString('en-US')} سجل — جميع المرفقات مضغوطة ومتاحة للعرض الفوري`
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

      {/* Table */}
      <div className={`overflow-x-auto rounded-xl border ${isDark ? 'border-slate-700/70' : 'border-slate-200'}`}>
        <table className="w-full text-right text-xs border-collapse">
          <thead>
            <tr className={isDark ? 'bg-slate-900/90 text-slate-300 border-b border-slate-700' : 'bg-slate-100 text-slate-700 border-b border-slate-200'}>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">ت</th>
              {!lockType && <th className="py-2.5 px-2.5 font-black whitespace-nowrap">التصنيف</th>}
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">رقم الكتاب</th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">التاريخ</th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap text-amber-500">رئيس اللجنة</th>
              <th className="py-2.5 px-2.5 font-black min-w-[180px]">الموضوع</th>
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap">
                {effectiveType === 'outgoing' ? 'الجهة المرسل إليها' : 'الجهة المرسلة / المصدر'}
              </th>
              {effectiveType === 'outgoing' && <th className="py-2.5 px-2.5 font-black whitespace-nowrap">المحرر</th>}
              <th className="py-2.5 px-2.5 font-black whitespace-nowrap text-center">المرفق (PDF)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400 font-bold">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                  جاري البحث في الأرشيف...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-slate-400 font-bold">
                  لا توجد سجلات مطابقة لخيارات البحث الحالية.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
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
                      {(page - 1) * limit + idx + 1}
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
                    {effectiveType === 'outgoing' && (
                      <td className="py-2 px-2.5 font-bold whitespace-nowrap text-slate-400">
                        {item.author || '—'}
                      </td>
                    )}
                    <td className="py-2 px-2.5 whitespace-nowrap text-center">
                      {item.filePath ? (
                        <div className="inline-flex items-center gap-1.5">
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
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-500">بدون مرفق</span>
                      )}
                    </td>
                  </tr>
                );
              })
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
