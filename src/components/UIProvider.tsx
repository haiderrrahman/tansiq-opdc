"use client";

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle, AlertTriangle, Info, X } from 'lucide-react';

type AlertType = 'success' | 'error' | 'info' | 'warning';

interface UIContextType {
  showAlert: (message: string, type?: AlertType) => void;
  showConfirm: (message: string, onConfirm: () => void, onCancel?: () => void) => void;
}

const UIContext = createContext<UIContextType>({
  showAlert: () => {},
  showConfirm: () => {}
});

export const useUI = () => useContext(UIContext);

export let globalShowAlert: (message: string, type?: AlertType) => void = (m) => { alert(m); };
export let globalShowConfirm: (message: string, onConfirm: () => void, onCancel?: () => void) => void = (m, onC) => { if(window.confirm(m)) onC(); };

export function UIProvider({ children }: { children: ReactNode }) {
  const [alertState, setAlertState] = useState<{ isOpen: boolean; message: string; type: AlertType } | null>(null);
  const [confirmState, setConfirmState] = useState<{ isOpen: boolean; message: string; onConfirm: () => void; onCancel?: () => void } | null>(null);

  const showAlert = (message: string, type: AlertType = 'info') => {
    setAlertState({ isOpen: true, message, type });
    if (type === 'success' || type === 'info') {
      setTimeout(() => {
        setAlertState(null);
      }, 3000);
    }
  };

  const showConfirm = (message: string, onConfirm: () => void, onCancel?: () => void) => {
    setConfirmState({ isOpen: true, message, onConfirm, onCancel });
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
        {alertState?.isOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800 text-center relative overflow-hidden"
            >
              <button onClick={() => setAlertState(null)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"><X className="w-5 h-5"/></button>
              <div className="flex justify-center mb-4 mt-2">
                {alertState.type === 'success' && <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-500"><CheckCircle className="w-8 h-8" /></div>}
                {alertState.type === 'error' && <div className="w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center text-rose-500"><AlertTriangle className="w-8 h-8" /></div>}
                {alertState.type === 'warning' && <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-500"><AlertTriangle className="w-8 h-8" /></div>}
                {alertState.type === 'info' && <div className="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-500"><Info className="w-8 h-8" /></div>}
              </div>
              <h3 className="text-xl font-black text-slate-800 dark:text-white mb-2">
                {alertState.type === 'success' ? 'نجاح' : alertState.type === 'error' ? 'خطأ' : 'تنبيه'}
              </h3>
              <p className="text-slate-600 dark:text-slate-300 font-medium">{alertState.message}</p>
              
              {alertState.type === 'error' && (
                <button onClick={() => setAlertState(null)} className="mt-6 w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl font-bold transition-colors">إغلاق</button>
              )}
            </motion.div>
          </div>
        )}

        {confirmState?.isOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              className="bg-white dark:bg-[#0a0f1c] rounded-3xl shadow-2xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800"
            >
              <div className="flex justify-center mb-6">
                <div className="w-20 h-20 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center text-rose-500">
                  <AlertTriangle className="w-10 h-10" />
                </div>
              </div>
              <h3 className="text-2xl font-black text-slate-800 dark:text-white text-center mb-3">تأكيد الإجراء</h3>
              <p className="text-slate-500 dark:text-slate-400 text-center font-bold mb-8 leading-relaxed">{confirmState.message}</p>
              <div className="flex gap-3">
                <button onClick={handleCancelConfirm} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl font-black transition-all">إلغاء</button>
                <button onClick={handleConfirm} className="flex-1 py-3 bg-rose-500 hover:bg-rose-600 text-white rounded-2xl font-black shadow-lg shadow-rose-500/30 transition-all transform hover:scale-[1.02]">تأكيد</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </UIContext.Provider>
  );
}
