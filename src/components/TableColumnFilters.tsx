'use client';

/**
 * فلتر أعمدة موحّد لكل جداول النظام (الصلاحيات، المواقف، البريد، اللجان، السجلات...).
 * يضيف زر فلتر صغير بجانب عنوان كل عمود في أي جدول يظهر على الشاشة، ويعرض قائمة بقيم العمود
 * مع عدد كل قيمة وبحث داخلها، فيُخفي الصفوف غير المطابقة فوراً.
 *  - لا يغيّر البيانات ولا ملفات Excel/Word/PDF المصدَّرة؛ هو عرض فقط.
 *  - يعمل تلقائياً على أي جدول جديد يُضاف للنظام. لاستثناء جدول: data-no-filter على وسم table.
 *  - يعمل على كروم/إيدج/فايرفوكس/سفاري، حاسوب وموبايل، وويندوز 7 فما فوق.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Filter, X, Search, Check, Eraser } from 'lucide-react';

type ColFilter = Set<string> | null; // null = بلا فلتر
type TableState = Map<number, ColFilter>;

const states = new WeakMap<HTMLTableElement, TableState>();
const EMPTY = '(فارغ)';
const SKIP_HEADERS = /^(#|ت|م|إجراء|إجراءات|الإجراءات|خيارات|عمليات|actions?|تحديد|اختيار)$/i;
const FUNNEL = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/></svg>';

const norm = (t: string) => (t || '').replace(/\s+/g, ' ').trim();

function headerRow(table: HTMLTableElement): HTMLTableRowElement | null {
  const thead = table.tHead;
  if (!thead || !thead.rows.length) return null;
  return thead.rows[thead.rows.length - 1];
}

/** موقع العمود المنطقي مع مراعاة الخلايا المدمجة (colSpan) */
function colIndexOf(cell: HTMLTableCellElement): number {
  let idx = 0;
  let prev = cell.previousElementSibling as HTMLTableCellElement | null;
  while (prev) { idx += prev.colSpan || 1; prev = prev.previousElementSibling as HTMLTableCellElement | null; }
  return idx;
}

function cellAt(row: HTMLTableRowElement, idx: number): HTMLTableCellElement | null {
  let pos = 0;
  for (let i = 0; i < row.cells.length; i++) {
    const c = row.cells[i];
    const span = c.colSpan || 1;
    if (idx >= pos && idx < pos + span) return span === 1 ? c : null; // خلية مدمجة (عنوان مجموعة) لا تُفلتر
    pos += span;
  }
  return null;
}

function dataRows(table: HTMLTableElement): HTMLTableRowElement[] {
  const out: HTMLTableRowElement[] = [];
  for (let b = 0; b < table.tBodies.length; b++) {
    const rows = table.tBodies[b].rows;
    for (let i = 0; i < rows.length; i++) out.push(rows[i]);
  }
  return out;
}

function cellValue(cell: HTMLTableCellElement | null): string {
  if (!cell) return EMPTY;
  const explicit = cell.getAttribute('data-filter-value');
  if (explicit !== null) return norm(explicit) || EMPTY;
  // قيم الحقول المدخلة (مثل قائمة الحالة في الموقف الصباحي) لها الأولوية على النص
  const field = cell.querySelector('select, input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea') as HTMLInputElement | HTMLSelectElement | null;
  if (field) {
    if (field instanceof HTMLSelectElement) {
      const opt = field.options[field.selectedIndex];
      const v = norm(opt ? opt.text : field.value);
      if (v) return v;
    } else if (norm(field.value)) return norm(field.value);
  }
  return norm(cell.textContent || '') || EMPTY;
}

function applyFilters(table: HTMLTableElement) {
  const st = states.get(table);
  const active = st ? Array.from(st.entries()).filter(([, f]) => f) as [number, Set<string>][] : [];
  const rows = dataRows(table);
  let shown = 0;
  for (const row of rows) {
    let hide = false;
    if (active.length) {
      for (const [idx, allowed] of active) {
        const c = cellAt(row, idx);
        if (!c) { hide = false; break; } // صفوف العناوين المدمجة تبقى ظاهرة
        if (!allowed.has(cellValue(c))) { hide = true; break; }
      }
    }
    if (hide) row.setAttribute('data-tf-hidden', ''); else { row.removeAttribute('data-tf-hidden'); shown++; }
  }
  // مؤشّر على الأزرار
  const hr = headerRow(table);
  if (hr) {
    for (let i = 0; i < hr.cells.length; i++) {
      const btn = hr.cells[i].querySelector(':scope > .tf-btn') as HTMLElement | null;
      if (btn) btn.toggleAttribute('data-active', !!st?.get(colIndexOf(hr.cells[i])));
    }
  }
  table.toggleAttribute('data-tf-filtered', active.length > 0);
  table.setAttribute('data-tf-count', `${shown}/${rows.length}`);
}

function eligible(table: HTMLTableElement): boolean {
  // جداول الطباعة والتصدير (PDF/صورة) لا تأخذ أزرار التصفية حتى لا تظهر أيقوناتها في الملف
  if (table.hasAttribute('data-no-filter') || table.closest('[data-no-filter], .print-only, .only-print, [id*="print"], [class*="print-page"], [data-export], [data-pdf]')) return false;
  const hr = headerRow(table);
  if (!hr || hr.cells.length < 2) return false;
  return dataRows(table).length >= 2;
}

type Open = { table: HTMLTableElement; col: number; title: string; anchor: DOMRect } | null;

export default function TableColumnFilters() {
  const [open, setOpen] = useState<Open>(null);
  const [q, setQ] = useState('');
  const [, force] = useState(0);
  const openRef = useRef<Open>(null);
  openRef.current = open;

  // ── مسح الصفحة وإضافة الأزرار ──
  const scan = useCallback(() => {
    const tables = document.querySelectorAll('table');
    tables.forEach((node) => {
      const table = node as HTMLTableElement;
      if (!eligible(table)) return;
      const hr = headerRow(table)!;
      for (let i = 0; i < hr.cells.length; i++) {
        const th = hr.cells[i];
        if (th.querySelector(':scope > .tf-btn')) continue;
        const title = norm(th.textContent || '');
        if (!title || title.length > 60 || SKIP_HEADERS.test(title)) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tf-btn';
        btn.setAttribute('data-html2canvas-ignore', 'true'); // لا تظهر في أي تصدير PDF/صورة
        btn.setAttribute('aria-label', `تصفية عمود ${title}`);
        btn.title = `تصفية: ${title}`;
        btn.innerHTML = FUNNEL;
        btn.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const cell = btn.parentElement as HTMLTableCellElement;
          const tbl = cell.closest('table') as HTMLTableElement;
          setQ('');
          setOpen({ table: tbl, col: colIndexOf(cell), title: norm(cell.textContent || ''), anchor: btn.getBoundingClientRect() });
        });
        th.appendChild(btn);
      }
      if (table.hasAttribute('data-tf-filtered') || states.get(table)) applyFilters(table);
    });
  }, []);

  useEffect(() => {
    let t: number | undefined;
    const schedule = () => { window.clearTimeout(t); t = window.setTimeout(scan, 350); };
    scan();
    const mo = new MutationObserver((muts) => {
      // تجاهل تغييراتنا نحن (الأزرار وسمات الإخفاء)
      for (const m of muts) {
        const el = m.target as HTMLElement;
        if (m.type === 'attributes') continue;
        if (el && el.classList && el.classList.contains('tf-btn')) continue;
        schedule(); return;
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); window.clearTimeout(t); };
  }, [scan]);

  // إغلاق بالـ Esc أو عند تدوير الشاشة أفقياً فقط (لا يُغلق عند فتح كيبورد الآيباد/التابلت الذي يغيّر الارتفاع فقط)
  useEffect(() => {
    if (!open) return;
    const initialW = window.innerWidth;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const onResize = () => {
      if (Math.abs(window.innerWidth - initialW) > 120) setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); };
  }, [open]);

  // ── قيم العمود المفتوح ──
  const values = useMemo(() => {
    if (!open) return [] as { v: string; n: number }[];
    const counts = new Map<string, number>();
    for (const row of dataRows(open.table)) {
      const c = cellAt(row, open.col);
      if (!c) continue;
      const v = cellValue(c);
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([v, n]) => ({ v, n }))
      .sort((a, b) => a.v.localeCompare(b.v, 'ar', { numeric: true }));
  }, [open]);

  if (!open) return null;

  const st = states.get(open.table) || new Map<number, ColFilter>();
  const current = st.get(open.col) || null;
  const isOn = (v: string) => !current || current.has(v);
  const shownValues = q ? values.filter((x) => x.v.toLowerCase().includes(q.toLowerCase())) : values;

  const commit = (next: ColFilter) => {
    const s = states.get(open.table) || new Map<number, ColFilter>();
    if (!next || next.size === values.length) s.delete(open.col); else s.set(open.col, next);
    states.set(open.table, s);
    applyFilters(open.table);
    force((x) => x + 1);
  };
  const toggle = (v: string) => {
    const base = current ? new Set(current) : new Set(values.map((x) => x.v));
    if (base.has(v)) base.delete(v); else base.add(v);
    commit(base);
  };
  const only = (list: string[]) => commit(new Set(list));
  const clearCol = () => commit(null);
  const clearAll = () => { states.delete(open.table); applyFilters(open.table); force((x) => x + 1); };

  const activeCount = Array.from(st.values()).filter(Boolean).length;
  const count = open.table.getAttribute('data-tf-count') || '';

  // تموضع: نافذة منبثقة بجانب الزر على الحاسوب والآيباد، ولوحة سفلية على الموبايل
  const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
  const isTouchDevice = typeof window !== 'undefined' && (Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) || 'ontouchstart' in window);
  const W = 320;
  const style: React.CSSProperties = isSmall ? {} : {
    top: Math.max(12, Math.min(open.anchor.bottom + 6, window.innerHeight - 430)),
    left: Math.max(8, Math.min(open.anchor.right - W, window.innerWidth - W - 8)),
    width: W,
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[10070] bg-black/20 sm:bg-transparent" onClick={() => setOpen(null)} aria-hidden />
      <div
        role="dialog"
        aria-label={`تصفية عمود ${open.title}`}
        dir="rtl"
        style={style}
        className={`fixed z-[10071] flex flex-col bg-white dark:bg-[#0c1a13] border-2 border-slate-200 dark:border-slate-700 shadow-2xl print:hidden ${isSmall ? 'inset-x-0 bottom-0 rounded-t-3xl max-h-[75dvh] pb-[env(safe-area-inset-bottom)]' : 'rounded-2xl max-h-[420px]'}`}
      >
        <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-slate-200 dark:border-slate-700">
          <Filter className="w-5 h-5 text-petrol-700 dark:text-petrol-300 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-base font-black text-slate-900 dark:text-white truncate">تصفية: {open.title}</div>
            {count && <div className="text-xs font-bold text-slate-600 dark:text-slate-300">يُعرض {count.replace('/', ' من ')} صف</div>}
          </div>
          <button type="button" onClick={() => setOpen(null)} aria-label="إغلاق" className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10">
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>

        <div className="p-3 space-y-2">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" aria-hidden />
            <input
              autoFocus={!isSmall && !isTouchDevice}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث داخل القيم"
              className="w-full h-10 pr-9 pl-3 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={clearCol} className="h-8 px-3 rounded-lg text-xs font-black bg-petrol-700 text-white hover:bg-petrol-800">الكل</button>
            <button type="button" onClick={() => only(shownValues.map((x) => x.v))} className="h-8 px-3 rounded-lg text-xs font-black bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-200">
              {q ? 'المطابقة للبحث فقط' : 'تحديد الكل'}
            </button>
            <button type="button" onClick={() => only([])} className="h-8 px-3 rounded-lg text-xs font-black bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-200">إلغاء الكل</button>
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto px-2 pb-2 overscroll-contain" role="listbox" aria-multiselectable="true">
          {shownValues.slice(0, 400).map(({ v, n }) => {
            const on = isOn(v);
            return (
              <li key={v}>
                <button type="button" role="option" aria-selected={on} onClick={() => toggle(v)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-right hover:bg-slate-50 dark:hover:bg-white/5">
                  <span className={`w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center ${on ? 'bg-petrol-700 border-petrol-700 text-white' : 'border-slate-400 dark:border-slate-500'}`}>
                    {on && <Check className="w-3.5 h-3.5" aria-hidden />}
                  </span>
                  <span className="flex-1 min-w-0 text-sm font-bold text-slate-900 dark:text-slate-100 break-words">{v}</span>
                  <span className="shrink-0 text-xs font-black px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 tabular-nums">{n}</span>
                </button>
              </li>
            );
          })}
          {shownValues.length === 0 && <li className="p-4 text-center text-sm font-bold text-slate-600 dark:text-slate-300">لا توجد قيم مطابقة</li>}
        </ul>

        {activeCount > 0 && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-700">
            <button type="button" onClick={clearAll} className="w-full h-10 rounded-xl flex items-center justify-center gap-2 text-sm font-black text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100">
              <Eraser className="w-4 h-4" aria-hidden /> مسح كل فلاتر هذا الجدول ({activeCount})
            </button>
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}
