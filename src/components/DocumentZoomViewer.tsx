"use client";

import React, { useState, useRef, useEffect } from 'react';
import { 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Maximize2, 
  Minimize2, 
  RefreshCw, 
  Download, 
  Move,
  FileText,
  Stamp
} from 'lucide-react';

export interface DocumentStampInfo {
  type: 'incoming' | 'outgoing';
  number: string;
  date: string;
  time?: string;
  department?: string;
  unit?: string;
  party?: string;
}

interface DocumentZoomViewerProps {
  src: string;
  alt?: string;
  filename?: string;
  className?: string;
  maxHeight?: string;
  stamp?: DocumentStampInfo;
}

export default function DocumentZoomViewer({
  src,
  alt = "مستند الكتاب الرسمي",
  filename = "document_attachment",
  className = "",
  maxHeight = "max-h-[550px]",
  stamp
}: DocumentZoomViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showStamp, setShowStamp] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const isPdf = typeof src === 'string' && (src.startsWith('data:application/pdf') || src.toLowerCase().endsWith('.pdf'));

  // Reset view
  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });
  };

  // Zoom in
  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.25, 4));
  };

  // Zoom out
  const handleZoomOut = () => {
    setZoom(prev => {
      const next = Math.max(prev - 0.25, 0.5);
      if (next <= 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  };

  // Rotate 90 deg clockwise
  const handleRotate = () => {
    setRotation(prev => (prev + 90) % 360);
  };

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    if (isPdf) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      setZoom(prev => Math.min(prev + 0.15, 4));
    } else {
      setZoom(prev => {
        const next = Math.max(prev - 0.15, 0.5);
        if (next <= 1) setPosition({ x: 0, y: 0 });
        return next;
      });
    }
  };

  // Drag to pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1 || isPdf) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || zoom <= 1 || isPdf) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Double click toggles between 100% and 200%
  const handleDoubleClick = () => {
    if (isPdf) return;
    if (zoom > 1.2) {
      handleReset();
    } else {
      setZoom(2);
    }
  };

  // Close fullscreen on ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  if (!src) {
    return (
      <div className="p-8 text-center text-slate-400 border border-dashed rounded-2xl flex flex-col items-center justify-center gap-2">
        <FileText className="w-8 h-8 text-slate-500" />
        <p className="text-sm font-bold">لا يوجد مرفق صوري متوفر لهذا الكتاب</p>
      </div>
    );
  }

  // Stamp badge renderer
  const renderStampBadge = () => {
    if (!stamp || !showStamp || !stamp.number || stamp.number === 'بلا') return null;

    if (stamp.type === 'incoming') {
      return (
        <div className="absolute top-3 right-3 z-30 pointer-events-auto select-none bg-blue-50/95 dark:bg-slate-900/95 border-2 border-dashed border-blue-600 dark:border-blue-400 p-2.5 rounded-xl shadow-2xl backdrop-blur-md text-right font-sans min-w-[200px] max-w-[260px] transform -rotate-1 hover:rotate-0 transition-transform">
          <div className="text-[10px] font-black text-blue-900 dark:text-blue-300 border-b border-blue-300 dark:border-blue-700/60 pb-1 mb-1 text-center leading-tight">
            شركة توزيع المنتجات النفطية
            <div className="text-[9px] font-bold text-blue-700 dark:text-blue-400">قسم التنسيق والمتابعة المركزي</div>
            <div className="text-[8px] font-bold text-slate-500">وحدة الوارد / شعبة الإدارة</div>
          </div>
          <div className="space-y-0.5 text-[10px] font-black text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-blue-700 dark:text-blue-400">الواردة / الرقم:</span>
              <span className="font-mono text-sm text-blue-950 dark:text-white font-black">{stamp.number}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">التاريخ:</span>
              <span className="font-mono text-[10px]">{stamp.date}</span>
            </div>
            {stamp.time && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">الوقت:</span>
                <span className="font-mono text-[10px]">{stamp.time}</span>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (stamp.type === 'outgoing') {
      return (
        <div className="absolute top-3 right-3 z-30 pointer-events-auto select-none bg-white/95 dark:bg-slate-900/95 border-2 border-rose-500 p-2.5 rounded-2xl shadow-2xl backdrop-blur-md text-right font-sans min-w-[170px] max-w-[230px] ring-4 ring-rose-500/20">
          <div className="text-[10px] font-black text-rose-600 dark:text-rose-400 border-b border-rose-200 dark:border-rose-800 pb-1 mb-1 text-center">
            رقم وتاريخ الصادر الرسمي
          </div>
          <div className="space-y-1 text-[11px] font-black text-slate-900 dark:text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">العدد:</span>
              <span className="font-mono text-sm text-rose-600 dark:text-rose-400 font-black">{stamp.number}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">التاريخ:</span>
              <span className="font-mono text-xs">{stamp.date}</span>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  // Render controls toolbar
  const renderToolbar = (isFull: boolean) => (
    <div className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border backdrop-blur-md transition-all ${
      isFull 
        ? 'bg-slate-900/90 border-slate-700/80 shadow-2xl text-white' 
        : 'bg-white/80 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 shadow-sm'
    }`}>
      {/* Zoom controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          title="تقريب (Zoom In)"
          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center"
        >
          <ZoomIn className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
        </button>
        <span className="text-xs font-mono font-black min-w-[45px] text-center select-none">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={handleZoomOut}
          title="تبعيد (Zoom Out)"
          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center"
        >
          <ZoomOut className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
        </button>
        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />
        <button
          type="button"
          onClick={handleReset}
          title="إعادة ضبط الحجم الأصلي (100%)"
          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1 text-xs font-bold"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span className="hidden sm:inline">100%</span>
        </button>
      </div>

      {/* Stamp toggle & Rotation & Fullscreen & Download */}
      <div className="flex items-center gap-1.5">
        {stamp && stamp.number && stamp.number !== 'بلا' && (
          <button
            type="button"
            onClick={() => setShowStamp(!showStamp)}
            title={showStamp ? "إخفاء الختم عن المستند" : "إظهار الختم على المستند"}
            className={`p-1.5 rounded-lg transition-colors flex items-center gap-1 text-xs font-black ${
              showStamp 
                ? (stamp.type === 'incoming' ? 'bg-blue-600 text-white shadow-sm' : 'bg-rose-600 text-white shadow-sm')
                : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500'
            }`}
          >
            <Stamp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{stamp.type === 'incoming' ? 'ختم الوارد' : 'رقم الصادر'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleRotate}
          title="تدوير 90 درجة"
          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1 text-xs font-bold"
        >
          <RotateCw className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          <span className="hidden sm:inline">تدوير</span>
        </button>

        <button
          type="button"
          onClick={() => setIsFullscreen(!isFullscreen)}
          title={isFull ? "تصغير الشاشة" : "ملء الشاشة"}
          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1 text-xs font-bold"
        >
          {isFull ? (
            <Minimize2 className="w-4 h-4 text-amber-500" />
          ) : (
            <Maximize2 className="w-4 h-4 text-amber-500" />
          )}
          <span className="hidden sm:inline">{isFull ? "تصغير" : "ملء الشاشة"}</span>
        </button>

        <a
          href={src}
          download={filename}
          title="تحميل المستند"
          className="p-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-colors flex items-center gap-1 text-xs font-black shadow-sm"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">تحميل</span>
        </a>
      </div>
    </div>
  );

  return (
    <>
      <div className={`space-y-2 select-none ${className}`}>
        {/* Main Toolbar */}
        {!isPdf && renderToolbar(false)}

        {/* Document Frame */}
        <div 
          ref={containerRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          className={`relative border rounded-2xl overflow-hidden bg-slate-900/90 dark:bg-black/90 flex items-center justify-center p-2 min-h-[300px] ${maxHeight} ${
            zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
          }`}
        >
          {/* Stamp Badge */}
          {renderStampBadge()}

          {isPdf ? (
            <iframe 
              src={src} 
              className="w-full h-[500px] rounded-xl border border-slate-700 bg-white"
              title="مرفق PDF"
            />
          ) : (
            <div
              className="transition-transform duration-100 ease-out origin-center"
              style={{
                transform: `translate(${position.x}px, ${position.y}px) scale(${zoom}) rotate(${rotation}deg)`
              }}
            >
              <img
                ref={imageRef}
                src={src}
                alt={alt}
                draggable={false}
                className="max-w-full max-h-[500px] object-contain rounded-lg shadow-2xl pointer-events-auto"
              />
            </div>
          )}

          {/* Quick Helper Badge */}
          {!isPdf && zoom > 1 && (
            <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5 pointer-events-none shadow-lg">
              <Move className="w-3 h-3 text-cyan-400" />
              <span>اسحب للتحريك في أرجاء المستند</span>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Modal View */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[99999] flex flex-col bg-black/95 backdrop-blur-2xl p-4 sm:p-6 animate-in fade-in duration-200">
          {/* Header Controls */}
          <div className="w-full max-w-5xl mx-auto mb-4 flex-shrink-0">
            {renderToolbar(true)}
          </div>

          {/* Document container */}
          <div 
            className="flex-1 w-full max-w-6xl mx-auto flex items-center justify-center relative overflow-hidden rounded-2xl border border-slate-800 bg-black/60 p-4"
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            {renderStampBadge()}

            {isPdf ? (
              <iframe 
                src={src} 
                className="w-full h-full rounded-xl border border-slate-700 bg-white"
                title="مرفق PDF"
              />
            ) : (
              <div
                className="transition-transform duration-100 ease-out origin-center"
                style={{
                  transform: `translate(${position.x}px, ${position.y}px) scale(${zoom}) rotate(${rotation}deg)`
                }}
              >
                <img
                  src={src}
                  alt={alt}
                  draggable={false}
                  className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl pointer-events-auto"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
