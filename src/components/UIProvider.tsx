"use client";

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, X, ShieldAlert, Sparkles, HelpCircle } from 'lucide-react';

type AlertType = 'success' | 'error' | 'info' | 'warning';

interface ConfirmOptions {
  title?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info' | 'primary';
}

interface UIContextType {
  showAlert: (message: string, type?: AlertType, title?: string) => void;
  showConfirm: (
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    options?: ConfirmOptions
  ) => void;
}

const UIContext = createContext<UIContextType>({
  showAlert: () => {},
  showConfirm: () => {}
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

  const showAlert = (message: string, type: AlertType = 'info', title?: string) => {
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

  React.useEffect(() => {
    globalShowAlert = showAlert;
    globalShowConfirm = showConfirm;
  }, []);

  const handleConfirm = () => {
    if (confirmState?.onConfirm) confirmState.onConfirm();
    setConfirmState(null);
  };

  const handleCancelConfirm = () => {
    if (confirmState?.onCancel) confirmState.onCancel();
    setConfirmState(null);
  };

  return (
    <UIContext.Provider value={{ showAlert, showConfirm }}>
      {children}

      <AnimatePresence>
        {/* ================= Modern Global Alert Modal ================= */}
        {alertState?.isOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 15 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d1424] dark:via-[#090e1a] dark:to-[#050811] rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.5)] p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 text-center overflow-hidden"
            >
              {/* Radial Glow Halo */}
              {alertState.type === 'success' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />}
              {alertState.type === 'error' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-rose-500/20 rounded-full blur-3xl pointer-events-none" />}
              {alertState.type === 'warning' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />}
              {alertState.type === 'info' && <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-16 w-44 h-44 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />}

              <button
                onClick={() => setAlertState(null)}
                className="absolute top-4 left-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex justify-center mb-4 mt-2 relative">
                {alertState.type === 'success' && (
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/30 border border-emerald-500/40 flex items-center justify-center text-emerald-500 shadow-xl shadow-emerald-500/20">
                    <CheckCircle2 className="w-10 h-10 animate-bounce" />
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

              <p className="text-slate-600 dark:text-slate-300 text-sm font-bold leading-relaxed mb-6 whitespace-pre-line">
                {alertState.message}
              </p>

              <button
                onClick={() => setAlertState(null)}
                className="w-full py-3.5 bg-gradient-to-r from-slate-800 to-slate-900 hover:from-slate-700 hover:to-slate-800 text-white rounded-2xl font-black text-sm shadow-lg shadow-black/20 transition-all transform hover:scale-[1.01] active:scale-[0.99]"
              >
                حسناً، فهمت
              </button>
            </motion.div>
          </div>
        )}

        {/* ================= Modern Global Confirm Modal ================= */}
        {confirmState?.isOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 15 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d1424] dark:via-[#090e1a] dark:to-[#050811] rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.6)] p-6 sm:p-8 border border-slate-200 dark:border-slate-800 text-center overflow-hidden"
            >
              {/* Radial glow */}
              <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-20 w-48 h-48 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

              <div className="flex justify-center mb-5">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-rose-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/20">
                  <ShieldAlert className="w-10 h-10 animate-pulse" />
                </div>
              </div>

              <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2">
                {confirmState.options?.title || 'تأكيد الإجراء'}
              </h3>

              <p className="text-slate-600 dark:text-slate-300 font-bold text-sm sm:text-base mb-7 leading-relaxed whitespace-pre-line">
                {confirmState.message}
              </p>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelConfirm}
                  className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-2xl font-black text-sm transition-all border border-slate-200 dark:border-slate-700/60"
                >
                  {confirmState.options?.cancelText || 'إلغاء'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 py-3.5 bg-gradient-to-r from-amber-500 via-rose-500 to-red-600 hover:from-amber-600 hover:to-red-700 text-white rounded-2xl font-black text-sm shadow-lg shadow-rose-500/30 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  {confirmState.options?.confirmText || 'تأكيد'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </UIContext.Provider>
  );
}
