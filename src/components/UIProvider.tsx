"use client";
import { enrichErrorMessage } from '@/lib/smartErrors';
import { installGlobalQuotaSafeStorage, cleanupBloatedStorage } from '@/lib/safeStorage';

if (typeof window !== 'undefined') {
  installGlobalQuotaSafeStorage();
}

import React, { createContext, useContext, useState, ReactNode } from 'react';
import dynamic from 'next/dynamic';

// التنبيه الذكي (الإنترنت/الحفظ/الأخطاء) يُحمَّل في المتصفح فقط بعد فتح الصفحة
const SmartStatus = dynamic(() => import('@/components/SmartStatus'), { ssr: false });
const OnlineGate = dynamic(() => import('@/components/OnlineGate'), { ssr: false });
const TableColumnFilters = dynamic(() => import('@/components/TableColumnFilters'), { ssr: false });
const SmartTableEnhancer = dynamic(() => import('@/components/SmartTableEnhancer'), { ssr: false });
const ScannerSetupDialog = dynamic(() => import('@/components/ScannerSetupDialog'), { ssr: false });
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, X, ShieldAlert, Sparkles, ShieldCheck, Database, Lock } from 'lucide-react';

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
  React.useEffect(() => {
    installGlobalQuotaSafeStorage();
    cleanupBloatedStorage();
  }, []);

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    message: string;
    type: AlertType;
    title?: string;
    timestamp?: string;
    id?: number;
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

  const resolveSmartSuccessTitle = (message: string, customTitle?: string): string => {
    if (customTitle && customTitle !== 'تمت العملية بنجاح' && customTitle !== 'نجاح') {
      return customTitle;
    }
    const text = `${customTitle || ''} ${message || ''}`;
    if (text.includes('الموقف الصباحي') || text.includes('موقف الدوام')) {
      return 'تم إرسال الموقف الصباحي وتم الاعتماد عليه رسمياً';
    }
    if (text.includes('إدخال يدوي') || text.includes('الإدخال اليدوي') || text.includes('قيد') || text.includes('إضافة السجل')) {
      return 'تم إرسال الإدخال اليدوي وتم الاعتماد عليه رسمياً';
    }
    if (text.includes('موقف') || text.includes('تقرير') || text.includes('شعبة') || text.includes('الشعب')) {
      return 'تم إرسال الموقف وتم الاعتماد عليه في قاعدة البيانات';
    }
    if (text.includes('لجن') || text.includes('اللجنة') || text.includes('اللجان')) {
      return 'تم حفظ بيانات اللجنة وتم الاعتماد عليها رسمياً';
    }
    return 'تم الإرسال والحفظ وتم الاعتماد عليه رسمياً';
  };

  const showAlert = (message: string, type: AlertType = 'info', title?: string) => {
    if (type === 'error') message = enrichErrorMessage(message);
    const nowTime = new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const alertId = Date.now();
    setAlertState({
      isOpen: true,
      message,
      type,
      title: type === 'success' ? resolveSmartSuccessTitle(message, title) : title,
      timestamp: nowTime,
      id: alertId,
    });
    if (type === 'success' || type === 'info') {
      setTimeout(() => {
        setAlertState(prev => (prev?.id === alertId ? null : prev));
      }, 4800);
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
      <OnlineGate />
      <ScrollSmoother />
      <TableColumnFilters />
      <SmartTableEnhancer />
      <ScannerSetupDialog />

      <AnimatePresence>
        {/* ================= Smart Verified Notification / Alert ================= */}
        {alertState?.isOpen && (
          alertState.type === 'success' ? (
            <div
              role="status"
              aria-live="polite"
              className="fixed top-5 inset-x-0 z-[9999] flex justify-center px-4 pointer-events-none"
              dir="rtl"
            >
              <motion.div
                key={alertState.id}
                initial={{ opacity: 0, y: -32, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -24, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 420, damping: 28 }}
                className="pointer-events-auto relative w-full max-w-xl bg-gradient-to-br from-slate-900 via-[#07261c] to-slate-950 text-white rounded-3xl shadow-[0_24px_70px_rgba(5,150,105,0.38)] border border-emerald-500/45 p-5 sm:p-6 overflow-hidden"
              >
                {/* Glow Halo */}
                <div className="absolute -top-16 -right-16 w-48 h-48 bg-emerald-500/25 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-16 -left-16 w-44 h-44 bg-teal-500/20 rounded-full blur-3xl pointer-events-none" />

                {/* Top Header Row */}
                <div className="relative flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/30 shrink-0">
                      <ShieldCheck className="w-7 h-7 stroke-[2.4]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          إشعار ذكي موثّق • اعتماد وحفظ رسمي
                        </span>
                        {alertState.timestamp && (
                          <span className="text-[11px] font-bold text-emerald-200/75 font-mono">
                            {alertState.timestamp}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-black text-white mt-1 leading-snug">
                        {alertState.title}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAlertState(null)}
                    aria-label="إغلاق الإشعار"
                    className="p-1.5 text-emerald-200/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Message Body */}
                <p className="relative text-sm sm:text-base font-bold text-emerald-50/95 leading-7 mb-4 whitespace-pre-line bg-white/5 border border-white/10 rounded-2xl px-4 py-3">
                  {alertState.message}
                </p>

                {/* Verification Pills */}
                <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] sm:text-xs font-black">
                  <div className="flex items-center gap-1.5 bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 px-3 py-2 rounded-xl">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>تم الإرسال والاعتماد ✓</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 px-3 py-2 rounded-xl">
                    <Database className="w-4 h-4 text-teal-400 shrink-0" />
                    <span>وصل لقاعدة البيانات ✓</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 px-3 py-2 rounded-xl">
                    <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>محفوظ ومؤمّن دائماً ✓</span>
                  </div>
                </div>

                {/* Auto-dismiss Progress Bar */}
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 4.8, ease: "linear" }}
                  style={{ transformOrigin: 'right' }}
                  className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-l from-emerald-400 via-teal-300 to-emerald-500"
                />
              </motion.div>
            </div>
          ) : (
            <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 animate-in fade-in duration-200" dir="rtl">
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 15 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d2419] dark:via-[#0a1912] dark:to-[#06100b] rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.5)] p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 text-center overflow-hidden"
              >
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
                  {alertState.title || (alertState.type === 'error' ? 'تنبيه من النظام' : 'إشعار ذكي')}
                </h3>

                <p className="text-slate-800 dark:text-slate-100 text-lg font-bold leading-8 mb-6 whitespace-pre-line">
                  {alertState.message}
                </p>

                <button
                  onClick={() => setAlertState(null)}
                  className="w-full h-12 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-2xl font-black text-base shadow-md active:scale-[0.99]"
                >
                  إغلاق الإشعار
                </button>
              </motion.div>
            </div>
          )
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
