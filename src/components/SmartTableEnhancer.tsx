'use client';

/**
 * تعميم تجربة جدول الملاك على كل جداول النظام (المواقف، التقارير، اللجان، الاستعلامات، الصلاحيات، البريد...):
 *  - رأس الجدول ثابت أثناء التمرير، وعمود التسلسل ثابت يميناً، وعمود الإجراءات (تعديل/حذف) ثابت يساراً وظاهر دائماً
 *  - إطار تمرير بارتفاع الشاشة فيبقى الرأس والأزرار ظاهرة، مع تمرير ناعم على الموبايل والتابلت
 *  - تمييز الصف عند المرور بلون خفيف (بدون مؤثرات ثقيلة)
 * يعمل بإضافة أصناف CSS فقط (لا يغيّر بنية الجدول ولا بياناته ولا ملفات التصدير)، ويُستثنى أي جدول عليه data-no-smart.
 */
import { useEffect } from 'react';

const ACTION_HEADER = /^(إجراء|إجراءات|الإجراءات|اجراءات|خيارات|عمليات|تعديل|حذف|تعديل\s*\/\s*حذف|actions?)$/i;
const SEQ_HEADER = /^(#|ت|م|التسلسل|تسلسل)$/;
const norm = (t: string | null | undefined) => String(t || '').replace(/\s+/g, ' ').trim();

function headerCells(table: HTMLTableElement): HTMLTableCellElement[] {
  const thead = table.tHead;
  if (!thead || !thead.rows.length) return [];
  return Array.from(thead.rows[thead.rows.length - 1].cells);
}

function isTransparent(el: Element) {
  const bg = getComputedStyle(el).backgroundColor;
  return !bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
}

function enhance(table: HTMLTableElement) {
  if (table.hasAttribute('data-no-smart') || table.closest('[data-no-smart]')) return;
  // جداول التصدير/الطباعة (تُلتقط صورتها لملفات PDF) تُترك كما هي حتى لا تُقص
  if (table.closest('.print-only, [data-print-container], #print-table-container, .print-page-chunk, [id*="print"], [data-no-filter]')) return;
  const heads = headerCells(table);
  let bodyRows = 0;
  for (let b = 0; b < table.tBodies.length; b++) bodyRows += table.tBodies[b].rows.length;
  if (heads.length < 4 || bodyRows === 0) return;
  // لا إعادة معالجة لجدول لم يتغيّر عدد صفوفه (تخفيف الحمل)
  const sig = `${heads.length}:${bodyRows}`;
  const r0 = table.tBodies[0]?.rows?.[0];
  const stillApplied = table.classList.contains('opdc-smart') &&
    (table.dataset.smartStart !== '1' || Boolean(r0?.cells?.[0]?.classList.contains('opdc-stick-start'))) &&
    (table.dataset.smartEnd !== '1' || Boolean(r0?.cells?.[r0.cells.length - 1]?.classList.contains('opdc-stick-end')));
  if (table.dataset.smartSig === sig && stillApplied) return;
  table.dataset.smartSig = sig;

  table.classList.add('opdc-smart');

  // إطار التمرير: أقرب أب يمرّر أفقياً يصبح إطاراً بارتفاع الشاشة حتى يثبت الرأس داخله
  const parent = table.parentElement;
  if (parent && !parent.classList.contains('opdc-smart-wrap')) {
    const ox = getComputedStyle(parent).overflowX;
    if (ox === 'auto' || ox === 'scroll') parent.classList.add('opdc-smart-wrap');
  }

  // خلفية للرأس إن كانت شفافة (حتى لا تظهر الصفوف من خلفه عند التمرير)
  heads.forEach((th) => {
    if (!th.classList.contains('opdc-th-bg') && isTransparent(th)) {
      const tr = th.parentElement;
      if (!tr || isTransparent(tr)) th.classList.add('opdc-th-bg');
    }
  });

  // تثبيت عمود التسلسل (أول عمود) وعمود الإجراءات (آخر عمود) — فقط عند غياب الخلايا المدمجة أفقياً
  const first = heads[0];
  const last = heads[heads.length - 1];
  const stickStart = first && first.colSpan === 1 && SEQ_HEADER.test(norm(first.textContent));
  const stickEnd = last && last.colSpan === 1 && ACTION_HEADER.test(norm(last.textContent));
  if (stickStart) first.classList.add('opdc-stick-start');
  if (stickEnd) last.classList.add('opdc-stick-end');
  table.dataset.smartStart = stickStart && bodyRows <= 300 ? '1' : '';
  table.dataset.smartEnd = stickEnd && bodyRows <= 300 ? '1' : '';
  if (!stickStart && !stickEnd) return;
  // الجداول الكبيرة جداً: يكفي تثبيت الرأس (تثبيت أعمدة آلاف الصفوف يستهلك ذاكرة المتصفح ويوقفه)
  if (bodyRows > 300) return;
  const n = heads.reduce((s, c) => s + (c.colSpan || 1), 0);
  for (let b = 0; b < table.tBodies.length; b++) {
    const rows = table.tBodies[b].rows;
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i].cells;
      if (!cells.length) continue;
      const span = Array.from(cells).reduce((s, c) => s + (c.colSpan || 1), 0);
      if (span !== n) continue; // صف بخلايا مدمجة رأسياً أو صف مجموع: يُترك كما هو
      if (stickStart && cells[0].colSpan === 1) cells[0].classList.add('opdc-stick-start');
      const lc = cells[cells.length - 1];
      if (stickEnd && lc.colSpan === 1) lc.classList.add('opdc-stick-end');
    }
  }
}

export default function SmartTableEnhancer() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
    let timer: any = null;
    const run = () => {
      try {
        document.querySelectorAll('main table, [role="dialog"] table').forEach((t) => enhance(t as HTMLTableElement));
      } catch (_) {}
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if ('requestIdleCallback' in window) (window as any).requestIdleCallback(run, { timeout: 400 });
        else run();
      }, 180);
    };
    run();
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => { obs.disconnect(); clearTimeout(timer); };
  }, []);
  return null;
}
