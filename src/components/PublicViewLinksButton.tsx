'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Check, ExternalLink, Link2, X, Eye, ToggleLeft, ToggleRight } from 'lucide-react';
import {
  PUBLIC_VIEW_LINKS,
  PublicViewConfig,
  DEFAULT_PUBLIC_VIEW_CONFIG,
  listenPublicViewConfig,
  savePublicViewConfig,
  buildPublicViewUrl,
} from '@/lib/publicViewLinks';

export default function PublicViewLinksButton({ userName }: { userName?: string }) {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<PublicViewConfig>(DEFAULT_PUBLIC_VIEW_CONFIG);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    return listenPublicViewConfig(setConfig);
  }, [open]);

  const handleCopy = async (key: string, path: string) => {
    const url = buildPublicViewUrl(path);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {}
  };

  const handleToggle = async (key: keyof PublicViewConfig) => {
    setSavingKey(key);
    try {
      const next: PublicViewConfig = { ...config, [key]: !config[key] };
      setConfig(next);
      await savePublicViewConfig(next, userName);
    } catch (e) {
      console.warn('toggle public view link failed:', e);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d4a72c]/20 hover:bg-[#d4a72c]/35 border border-[#e6c35c]/50 text-[#f8e3a3] text-xs font-black transition-colors cursor-pointer"
        title="نسخ وإدارة روابط الاطلاع المباشر للجهات (قراءة فقط)"
      >
        <Link2 className="w-3.5 h-3.5" />
        <span>روابط الاطلاع للجهات</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          dir="rtl"
          className="fixed inset-0 z-[10060] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-emerald-500/30 shadow-2xl p-5 sm:p-6 text-white space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    روابط الاطلاع المباشر للجهات (قراءة فقط)
                  </h3>
                  <p className="text-xs font-bold text-slate-400 mt-0.5">
                    روابط مباشرة للاستعراض الكلي بدون تسجيل دخول وبدون صلاحية تعديل أو إضافة، ويمكنك إيقاف أو تفعيل أي رابط بضغطة واحدة.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {PUBLIC_VIEW_LINKS.map((item) => {
                const enabled = config[item.key] !== false;
                const fullUrl = buildPublicViewUrl(item.path);
                const isCopied = copiedKey === item.key;

                return (
                  <div
                    key={item.key}
                    className={`p-4 rounded-2xl border transition ${
                      enabled
                        ? 'bg-slate-950/70 border-slate-700/80'
                        : 'bg-slate-950/40 border-rose-500/30 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-white">{item.title}</h4>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              enabled
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {enabled ? 'مفعّل' : 'موقوف'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-400 mt-0.5">{item.description}</p>
                      </div>

                      <button
                        type="button"
                        disabled={savingKey === item.key}
                        onClick={() => handleToggle(item.key)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-black text-slate-200 shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        {enabled ? (
                          <ToggleRight className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <ToggleLeft className="w-4 h-4 text-rose-400" />
                        )}
                        <span>{enabled ? 'إيقاف الرابط' : 'تفعيل الرابط'}</span>
                      </button>
                    </div>

                    <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div
                        dir="ltr"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono font-bold text-cyan-300 truncate select-all"
                      >
                        {fullUrl}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(item.key, item.path)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'تم النسخ!' : 'نسخ الرابط'}</span>
                        </button>
                        <a
                          href={item.path}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-black inline-flex items-center gap-1"
                          title="معاينة الرابط في نافذة جديدة"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>فتح</span>
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
