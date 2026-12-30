'use client';

import React, { useEffect, useState } from 'react';
import { Eye, Lock, ShieldCheck, RefreshCw } from 'lucide-react';
import {
  PUBLIC_VIEW_LINKS,
  PublicViewKey,
  PublicViewConfig,
  DEFAULT_PUBLIC_VIEW_CONFIG,
  listenPublicViewConfig,
  ensureAnonReadSession,
} from '@/lib/publicViewLinks';

export default function PublicViewShell({
  viewKey,
  title,
  subtitle,
  onReady,
  children,
}: {
  viewKey: PublicViewKey;
  title: string;
  subtitle?: string;
  onReady?: () => void;
  children: React.ReactNode;
}) {
  const [config, setConfig] = useState<PublicViewConfig>(DEFAULT_PUBLIC_VIEW_CONFIG);
  const [authReady, setAuthReady] = useState(false);
  const [nowLabel, setNowLabel] = useState('');

  useEffect(() => {
    // فرض الوضع النهاري (الفاتح) دائماً لروابط الاطلاع المباشر
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
    setNowLabel(
      new Date().toLocaleString('ar-IQ', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
    let mounted = true;
    ensureAnonReadSession().finally(() => {
      if (mounted) {
        setAuthReady(true);
        onReady?.();
      }
    });
    const unsub = listenPublicViewConfig((cfg) => {
      if (mounted) setConfig(cfg);
    });
    return () => {
      mounted = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  const isEnabled = config[viewKey] !== false;
  const meta = PUBLIC_VIEW_LINKS.find((l) => l.key === viewKey);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 selection:bg-emerald-200">
      {/* الترويسة الرسمية لوضع الاطلاع فقط — الوضع النهاري */}
      <header className="sticky top-0 z-30 border-b border-emerald-200 bg-white/95 backdrop-blur-md shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100 border border-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-emerald-700" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-emerald-700">
                وزارة النفط • شركة توزيع المنتجات النفطية • قسم التنسيق والمتابعة المركزي
              </div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight mt-0.5">
                {title || meta?.title}
              </h1>
              {subtitle && (
                <p className="text-[11px] font-semibold text-slate-600 mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-black">
              <Eye className="w-3.5 h-3.5" />
              <span>وضع الاطلاع فقط (قراءة بدون تعديل أو إضافة)</span>
            </span>
            {nowLabel && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold">
                <RefreshCw className="w-3 h-3 text-emerald-600" />
                <span>تحديث مباشر • {nowLabel}</span>
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        {!isEnabled ? (
          <div className="max-w-lg mx-auto mt-16 p-8 rounded-3xl bg-white border border-rose-200 text-center space-y-3 shadow-xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-black text-slate-900">تم إيقاف رابط الاطلاع مؤقتاً</h2>
            <p className="text-xs sm:text-sm font-bold text-slate-600 leading-relaxed">
              قامت إدارة قسم التنسيق والمتابعة المركزي بإيقاف الوصول إلى هذا الرابط حالياً. يرجى التواصل مع القسم عند الحاجة.
            </p>
          </div>
        ) : !authReady ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-600">
            <div className="w-9 h-9 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-bold">جاري تحميل البيانات الرسمية للاطلاع...</p>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
