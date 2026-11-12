'use client';

/**
 * إعدادات العرض لكل مستخدم: حجم النص (4 درجات) + تباين عالٍ.
 * تُحفظ في المتصفح وتُطبَّق قبل رسم الصفحة (سكربت في layout.tsx) فلا يحدث وميض.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Type, Check, Contrast } from 'lucide-react';

const SCALES = [
  { value: 1, label: 'عادي', sample: 'text-sm' },
  { value: 1.125, label: 'كبير', sample: 'text-base' },
  { value: 1.25, label: 'أكبر', sample: 'text-lg' },
  { value: 1.375, label: 'الأكبر', sample: 'text-xl' },
];

const readScale = () => {
  try {
    const v = parseFloat(localStorage.getItem('opdc_text_scale') || '1');
    return v >= 0.9 && v <= 1.5 ? v : 1;
  } catch { return 1; }
};

export function applyTextScale(v: number) {
  document.documentElement.style.setProperty('--ui-scale', String(v));
  try { localStorage.setItem('opdc_text_scale', String(v)); } catch { /* المتصفح يمنع التخزين */ }
}

export default function DisplaySettings({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [contrast, setContrast] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setScale(readScale());
    setContrast(document.documentElement.classList.contains('high-contrast'));
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close, { passive: true });
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const pick = (v: number) => { setScale(v); applyTextScale(v); };
  const toggleContrast = () => {
    const next = !contrast;
    setContrast(next);
    document.documentElement.classList.toggle('high-contrast', next);
    try { localStorage.setItem('opdc_high_contrast', next ? '1' : '0'); } catch { /* */ }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="إعدادات العرض: حجم الخط والتباين"
        title="حجم الخط والتباين"
        className={`${compact ? 'p-1.5 sm:p-2' : 'px-3 py-2'} rounded-full flex items-center gap-1.5 border shadow-sm bg-white border-slate-200 text-petrol-700 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-gold-300 dark:hover:bg-slate-700 active:scale-95`}
      >
        <Type className="w-4 h-4" />
        {!compact && <span className="text-sm font-bold">حجم الخط</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="إعدادات العرض"
          className="absolute z-[10000] mt-2 left-0 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-4 space-y-4"
          dir="rtl"
        >
          <div>
            <div className="text-sm font-black text-slate-800 dark:text-white mb-2">حجم النص</div>
            <div className="grid grid-cols-4 gap-1.5">
              {SCALES.map((s) => {
                const on = Math.abs(scale - s.value) < 0.01;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => pick(s.value)}
                    aria-pressed={on}
                    className={`flex flex-col items-center gap-1 py-2 rounded-xl border-2 font-black ${on
                      ? 'border-petrol-600 bg-petrol-50 text-petrol-800 dark:bg-petrol-900/40 dark:text-petrol-200 dark:border-petrol-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-petrol-300'
                      }`}
                  >
                    <span className={s.sample}>أ</span>
                    <span className="text-xs">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={toggleContrast}
            aria-pressed={contrast}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border-2 font-black text-sm ${contrast
              ? 'border-gold-500 bg-gold-50 text-gold-900 dark:bg-gold-900/30 dark:text-gold-200'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
          >
            <span className="flex items-center gap-2"><Contrast className="w-4 h-4" /> تباين عالٍ (نص أوضح)</span>
            {contrast && <Check className="w-4 h-4" />}
          </button>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-6">
            الإعداد يخص هذا الجهاز فقط ويبقى محفوظاً. يمكن أيضاً التكبير بالضغط على Ctrl و +.
          </p>
        </div>
      )}
    </div>
  );
}
