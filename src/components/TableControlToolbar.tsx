"use client";

import React, { useState, useEffect, useCallback, RefObject } from 'react';
import { 
  MoveHorizontal, 
  ChevronRight, 
  ChevronLeft, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  Minimize2, 
  RotateCcw, 
  X,
  SlidersHorizontal
} from 'lucide-react';

export interface TableControlToolbarProps {
  containerRef: RefObject<HTMLElement | null>;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  targetContentWidth?: number;
  className?: string;
  tableName?: string;
  showFullscreen?: boolean;
  showFitToWidth?: boolean;
}

export default function TableControlToolbar({
  containerRef,
  zoom: externalZoom,
  onZoomChange,
  targetContentWidth = 1600,
  className = "",
  tableName,
  showFullscreen = true,
  showFitToWidth = true
}: TableControlToolbarProps) {
  // Local states if not externally controlled
  const [internalZoom, setInternalZoom] = useState(1.0);
  const zoom = externalZoom !== undefined ? externalZoom : internalZoom;
  const setZoom = useCallback((newZoom: number) => {
    const clamped = Number(Math.max(0.45, Math.min(1.4, newZoom)).toFixed(2));
    if (onZoomChange) {
      onZoomChange(clamped);
    } else {
      setInternalZoom(clamped);
    }
  }, [onZoomChange]);

  const [scrollPercent, setScrollPercent] = useState(0);
  const [isFitToWidth, setIsFitToWidth] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sync scroll percentage when container scrolls
  const updateScrollPercent = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollPercent(0);
      return;
    }
    // Handle RTL scroll
    const current = Math.abs(el.scrollLeft);
    const p = Math.min(100, Math.max(0, (current / maxScroll) * 100));
    setScrollPercent(p);
  }, [containerRef]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    el.addEventListener('scroll', updateScrollPercent, { passive: true });
    // Initial calculation
    updateScrollPercent();

    return () => {
      el.removeEventListener('scroll', updateScrollPercent);
    };
  }, [containerRef, updateScrollPercent]);

  // Handle slider drag
  const handleSliderChange = (percent: number) => {
    setScrollPercent(percent);
    const el = containerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;
    const target = (percent / 100) * maxScroll;
    // RTL standard scroll: negative scrollLeft
    el.scrollLeft = -target;
  };

  // Step scroll right / left
  const scrollStep = (direction: 'right' | 'left') => {
    const el = containerRef.current;
    if (!el) return;
    const step = 320;
    if (direction === 'left') {
      el.scrollBy({ left: -step, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: step, behavior: 'smooth' });
    }
  };

  // Zoom controls
  const handleZoomIn = () => {
    setZoom(zoom + 0.05);
    setIsFitToWidth(false);
  };

  const handleZoomOut = () => {
    setZoom(zoom - 0.05);
    setIsFitToWidth(false);
  };

  const handleResetZoom = () => {
    setZoom(1.0);
    setIsFitToWidth(false);
  };

  // Toggle fit to width
  const handleToggleFitToWidth = () => {
    const el = containerRef.current;
    if (!el) return;

    if (isFitToWidth || zoom < 0.98) {
      handleResetZoom();
    } else {
      const containerW = el.clientWidth;
      const targetW = targetContentWidth || 1600;
      const scale = Math.min(1.0, Math.max(0.48, (containerW - 20) / targetW));
      setZoom(scale);
      setIsFitToWidth(true);
    }
  };

  // Fullscreen support & ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const parentWrapper = el.closest('.table-fullscreen-wrapper') as HTMLElement | null;
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
      if (parentWrapper) {
        parentWrapper.classList.add('fixed', 'inset-2', 'sm:inset-4', 'z-[400]', 'bg-white', 'dark:bg-[#07110c]', 'backdrop-blur-3xl', 'p-4', 'rounded-3xl', 'shadow-[0_0_80px_rgba(0,0,0,0.85)]', 'border-2', 'border-cyan-500/40', 'flex', 'flex-col');
      }
    } else {
      document.body.style.overflow = '';
      if (parentWrapper) {
        parentWrapper.classList.remove('fixed', 'inset-2', 'sm:inset-4', 'z-[400]', 'bg-white', 'dark:bg-[#07110c]', 'backdrop-blur-3xl', 'p-4', 'rounded-3xl', 'shadow-[0_0_80px_rgba(0,0,0,0.85)]', 'border-2', 'border-cyan-500/40', 'flex', 'flex-col');
      }
    }
    return () => {
      document.body.style.overflow = '';
      if (parentWrapper) {
        parentWrapper.classList.remove('fixed', 'inset-2', 'sm:inset-4', 'z-[400]', 'bg-white', 'dark:bg-[#07110c]', 'backdrop-blur-3xl', 'p-4', 'rounded-3xl', 'shadow-[0_0_80px_rgba(0,0,0,0.85)]', 'border-2', 'border-cyan-500/40', 'flex', 'flex-col');
      }
    };
  }, [isFullscreen, containerRef]);

  return (
    <div 
      className={`sticky top-2 z-30 bg-white/95 dark:bg-[#07110c]/95 backdrop-blur-2xl p-2.5 sm:p-3.5 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-xl flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5 print:hidden transition-all duration-200 overflow-hidden ${className}`}
      dir="rtl"
    >
      {/* 1. سلايد سحب الجدول الأفقي */}
      <div className="flex-1 min-w-0 flex items-center gap-2 bg-slate-50 dark:bg-slate-900/90 p-1.5 px-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-inner">
        <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200 shrink-0 whitespace-nowrap">
          <MoveHorizontal className="w-4 h-4 text-cyan-500 shrink-0" />
          <span className="hidden sm:inline">سلايد سحب الجدول:</span>
        </div>

        <button
          type="button"
          onClick={() => scrollStep('right')}
          title="تمرير يميناً (بداية الأعمدة)"
          className="p-1.5 shrink-0 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-[80px] flex items-center">
          <input
            type="range"
            min={0}
            max={100}
            value={scrollPercent}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 hover:accent-cyan-400 transition-all"
            title={`مستوى التمرير: ${Math.round(scrollPercent)}%`}
          />
        </div>

        <button
          type="button"
          onClick={() => scrollStep('left')}
          title="تمرير يساراً (نهاية الأعمدة)"
          className="p-1.5 shrink-0 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="text-[11px] font-black text-cyan-600 dark:text-cyan-400 min-w-[36px] shrink-0 text-center font-mono tabular-nums">
          {Math.round(scrollPercent)}%
        </div>
      </div>

      {/* 2. أدوات التحكم بالحجم والعرض */}
      <div className="flex items-center justify-end gap-2 shrink-0 flex-wrap">
        <span className="text-xs font-black text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap shrink-0">حجم العرض:</span>
        
        {/* أزرار التكبير والتصغير */}
        <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={handleZoomOut}
            title="تصغير الجدول"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          
          <button
            type="button"
            onClick={handleResetZoom}
            title="إعادة ضبط الحجم الافتراضي (100%)"
            className="px-2 py-1 text-xs font-black text-slate-800 dark:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors font-mono"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            type="button"
            onClick={handleZoomIn}
            title="تكبير الجدول"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* زر ملاءمة عرض الشاشة */}
        {showFitToWidth && (
          <button
            type="button"
            onClick={handleToggleFitToWidth}
            className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 transition-all shadow-sm border ${
              isFitToWidth || zoom < 0.98
                ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border-amber-500/40'
                : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
            }`}
            title={
              isFitToWidth || zoom < 0.98
                ? 'إلغاء ملاءمة العرض والرجوع للحجم الطبيعي 100%'
                : 'ملاءمة كامل أعمدة الجدول ضمن عرض شاشتك الحالية دون الحاجة للتمرير'
            }
          >
            {isFitToWidth || zoom < 0.98 ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>إلغاء الملاءمة (100%)</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>ملاءمة عرض الشاشة</span>
              </>
            )}
          </button>
        )}

        {/* زر إلغاء سريع إذا كان المقياس معدلاً */}
        {(isFitToWidth || zoom < 0.98) && (
          <button
            type="button"
            onClick={handleResetZoom}
            className="px-2.5 py-2 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-black flex items-center gap-1 transition-all"
            title="إلغاء ملاءمة العرض والعودة لـ 100%"
          >
            <X className="w-3.5 h-3.5" />
            <span>إلغاء</span>
          </button>
        )}

        {/* زر استعراض ملء الشاشة */}
        {showFullscreen && (
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className={`px-3.5 py-2 rounded-2xl border text-xs font-black transition-all flex items-center gap-1.5 shadow-sm ${
              isFullscreen
                ? 'bg-rose-500 text-white border-rose-500 shadow-rose-500/30'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
            title={isFullscreen ? 'الخروج من وضع ملء الشاشة (ESC)' : 'استعراض الجدول بملء الشاشة'}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>خروج من ملء الشاشة</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span>استعراض بملء الشاشة</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
