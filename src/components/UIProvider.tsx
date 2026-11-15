"use client";
import { enrichErrorMessage } from '@/lib/smartErrors';

import React, { createContext, useContext, useState, ReactNode } from 'react';
import dynamic from 'next/dynamic';

// التنبيه الذكي (الإنترنت/الحفظ/الأخطاء) يُحمَّل في المتصفح فقط بعد فتح الصفحة
const SmartStatus = dynamic(() => import('@/components/SmartStatus'), { ssr: false });
const TableColumnFilters = dynamic(() => import('@/components/TableColumnFilters'), { ssr: false });
const ScannerSetupDialog = dynamic(() => import('@/components/ScannerSetupDialog'), { ssr: false });
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, X, ShieldAlert, Sparkles, HelpCircle } from 'lucide-react';

type AlertType = 'success' | 'error' | 'info' | 'warning';

interface ConfirmOptions {
  title?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info' | 'primary';
}

interface PromptOptions {
  title?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
}

interface UIContextType {
  showAlert: (message: string, type?: AlertType, title?: string) => void;
  showConfirm: (
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    options?: ConfirmOptions
  ) => void;
  showPrompt: (
    message: string,
    defaultValue: string,
    onConfirm: (value: string) => void,
    onCancel?: () => void,
    options?: PromptOptions
  ) => void;
}

const UIContext = createContext<UIContextType>({
  showAlert: () => {},
  showConfirm: () => {},
  showPrompt: () => {}
});

export const useUI = () => useContext(UIContext);

// Global fallbacks (initially no-op or queued, will be assigned inside UIProvider)
export let globalShowAlert: (message: string, type?: AlertType, title?: string) => void = () => {};
export let globalShowConfirm: (
  message: string,
  onConfirm: () => void,
  onCancel?: () => void,
  options?: ConfirmOptions
) => void = (_m, onC) => { onC(); };
export let globalShowPrompt: (
  message: string,
  defaultValue: string,
  onConfirm: (value: string) => void,
  onCancel?: () => void,
  options?: PromptOptions
) => void = () => {};


/** يضيف is-scrolling لوسم html أثناء التمرير في أي حاوية (لإيقاف المؤثرات الثقيلة مؤقتاً) */
function ScrollSmoother() {
  // إرسال تلقائي في الخلفية لأي موقف حُفظ على الجهاز ولم يصل لقاعدة البيانات
  React.useEffect(() => {
    let stop = () => {};
    import('@/lib/pendingSync').then((m) => { stop = m.startPendingSync(); }).catch(() => {});
    return () => stop();
  }, []);
  React.useEffect(() => {
    let t: number | undefined;
    let on = false;
    const root = document.documentElement;
    const onScroll = (e: Event) => {
      // إيقاف تأثيرات الفأرة فقط عند تمرير الصفحة نفسها (وليس جدولاً أو قائمة داخلية)
      const tgt = e.target as any;
      const isPage = tgt === document || tgt === document.documentElement || tgt === document.body || (tgt && tgt.tagName === 'MAIN');
      if (!on) { on = true; root.classList.add('is-scrolling'); }
      root.classList.toggle('is-scrolling-page', isPage);
      window.clearTimeout(t);
      t = window.setTimeout(() => { on = false; root.classList.remove('is-scrolling', 'is-scrolling-page'); }, 140);
    };
    // التقاط تمرير أي عنصر (scroll لا ينتشر للأعلى، لكن مرحلة الالتقاط تراه)
    document.addEventListener('scroll', onScroll, { capture: true, passive: true } as any);
    return () => { document.removeEventListener('scroll', onScroll, { capture: true } as any); window.clearTimeout(t); root.classList.remove('is-scrolling', 'is-scrolling-page'); };
  }, []);
  return null;
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    message: string;
    type: AlertType;
    title?: string;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    message: string;
    onConfirm: () => void;
    onCancel?: () => void;
    options?: ConfirmOptions;
  } | null>(null);

  const [promptState, setPromptState] = useState<{
    isOpen: boolean;
    message: string;
    value: string;
    onConfirm: (val: string) => void;
    onCancel?: () => void;
    options?: PromptOptions;
  } | null>(null);

  const showAlert = (message: string, type: AlertType = 'info', title?: string) => {
    if (type === 'error') message = enrichErrorMessage(message);
    setAlertState({ isOpen: true, message, type, title });
    if (type === 'success' || type === 'info') {
      setTimeout(() => {
        setAlertState(prev => (prev?.message === message ? null : prev));
      }, 4000);
    }
  };

  const showConfirm = (
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    options?: ConfirmOptions
  ) => {
    setConfirmState({ isOpen: true, message, onConfirm, onCancel, options });
  };

  const showPrompt = (
    message: string,
    defaultValue: string,
    onConfirm: (value: string) => void,
    onCancel?: () => void,
    options?: PromptOptions
  ) => {
    setPromptState({
      isOpen: true,
      message,
      value: defaultValue,
      onConfirm,
      onCancel,
      options
    });
  };

  React.useEffect(() => {
    globalShowAlert = showAlert;
    globalShowConfirm = showConfirm;
    globalShowPrompt = showPrompt;
  }, []);

  const handleConfirm = () => {
    if (confirmState?.onConfirm) confirmState.onConfirm();
    setConfirmState(null);
  };

  const handleCancelConfirm = () => {
    if (confirmState?.onCancel) confirmState.onCancel();
    setConfirmState(null);
  };

  const handleConfirmPrompt = () => {
    if (promptState?.onConfirm) promptState.onConfirm(promptState.value);
    setPromptState(null);
  };

  const handleCancelPrompt = () => {
    if (promptState?.onCancel) promptState.onCancel();
    setPromptState(null);
  };

  return (
    <UIContext.Provider value={{ showAlert, showConfirm, showPrompt }}>
      {children}
      <SmartStatus />
      <ScrollSmoother />
      <TableColumnFilters />
      <ScannerSetupDialog />

      <AnimatePresence>
        {/* ================= Modern Global Alert Modal ================= */}
        {alertState?.isOpen && (
          <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in duration-200" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 15 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d2419] dark:via-[#0a1912] dark:to-[#06100b] rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.5)] p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 text-center overflow-hidden"
            >
              {/* Radial Glow Halo */}
              {alertState.type === 'success' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />}
              {alertState.type === 'error' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-rose-500/20 rounded-full blur-3xl pointer-events-none" />}
              {alertState.type === 'warning' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />}
              {alertState.type === 'info' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />}

              <button
                onClick={() => setAlertState(null)}
                aria-label="إغلاق" className="absolute top-4 left-4 p-2 text-slate-600 dark:text-slate-300 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex justify-center mb-4 mt-2 relative">
                {alertState.type === 'success' && (
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/30 border border-emerald-500/40 flex items-center justify-center text-emerald-500 shadow-xl shadow-emerald-500/20">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>
                )}
                {alertState.type === 'error' && (
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-rose-500/20 to-red-500/30 border border-rose-500/40 flex items-center justify-center text-rose-500 shadow-xl shadow-rose-500/20">
                    <AlertTriangle className="w-10 h-10" />
                  </div>
                )}
                {alertState.type === 'warning' && (
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-yellow-500/30 border border-amber-500/40 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/20">
                    <AlertTriangle className="w-10 h-10" />
                  </div>
                )}
                {alertState.type === 'info' && (
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-indigo-500/20 to-cyan-500/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-xl shadow-indigo-500/20">
                    <Info className="w-10 h-10" />
                  </div>
                )}
              </div>

              <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">
                {alertState.title || (alertState.type === 'success' ? 'تمت العملية بنجاح' : alertState.type === 'error' ? 'تنبيه خطأ' : 'إشعار من النظام')}
              </h3>

              <p className="text-slate-800 dark:text-slate-100 text-lg font-bold leading-8 mb-6 whitespace-pre-line">
                {alertState.message}
              </p>

              <button
                onClick={() => setAlertState(null)}
                className="w-full h-14 bg-petrol-700 hover:bg-petrol-800 text-white rounded-2xl font-black text-lg shadow-md active:scale-[0.99]"
              >
                حسناً، فهمت
              </button>
            </motion.div>
          </div>
        )}

        {/* ================= Modern Global Confirm Modal ================= */}
        {confirmState?.isOpen && (
          <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 animate-in fade-in duration-200" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 15 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d2419] dark:via-[#0a1912] dark:to-[#06100b] rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.6)] p-6 sm:p-8 border border-slate-200 dark:border-slate-800 text-center overflow-hidden"
            >
              {/* Radial glow */}
              <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-20 w-48 h-48 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

              <div className="flex justify-center mb-5">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-rose-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/20">
                  <ShieldAlert className="w-10 h-10" />
                </div>
              </div>

              <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2">
                {confirmState.options?.title || 'تأكيد الإجراء'}
              </h3>

              <p className="text-slate-800 dark:text-slate-100 font-bold text-lg mb-7 leading-8 whitespace-pre-line">
                {confirmState.message}
              </p>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelConfirm}
                  className="flex-1 h-14 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-2xl font-black text-lg border-2 border-slate-300 dark:border-slate-600"
                >
                  {confirmState.options?.cancelText || 'إلغاء'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 h-14 bg-rose-700 hover:bg-rose-800 text-white rounded-2xl font-black text-lg shadow-md active:scale-[0.98]"
                >
                  {confirmState.options?.confirmText || 'تأكيد'}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ================= Modern Global Prompt Modal ================= */}
        {promptState?.isOpen && (
          <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 animate-in fade-in duration-200" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 15 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d2419] dark:via-[#0a1912] dark:to-[#06100b] rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.6)] p-6 sm:p-8 border border-slate-200 dark:border-slate-800 overflow-hidden text-right"
            >
              <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-20 w-48 h-48 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shadow-lg shadow-indigo-500/20">
                  <Sparkles className="w-6 h-6 text-indigo-500" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">
                    {promptState.options?.title || 'تعديل البيانات'}
                  </h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {promptState.message}
                  </p>
                </div>
              </div>

              <div className="my-5">
                <input
                  type="text"
                  value={promptState.value}
                  onChange={(e) => setPromptState(prev => prev ? { ...prev, value: e.target.value } : null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleConfirmPrompt();
                    if (e.key === 'Escape') handleCancelPrompt();
                  }}
                  autoFocus
                  placeholder={promptState.options?.placeholder || 'اكتب هنا...'}
                  className="w-full h-12 px-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/80 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelPrompt}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-2xl font-black text-sm transition-all border border-slate-200 dark:border-slate-700/60"
                >
                  {promptState.options?.cancelText || 'إلغاء'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPrompt}
                  disabled={!promptState.value.trim()}
                  className="flex-1 py-3 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white rounded-2xl font-black text-sm shadow-lg shadow-indigo-500/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                >
                  {promptState.options?.confirmText || 'حفظ التعديل'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </UIContext.Provider>
  );
}
