import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X, Save } from 'lucide-react';

export default function BasicModal({ title, icon, onClose, onSubmit, btnColor, children }: any) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);

    const getBtnBg = () => {
        switch (btnColor) {
            case 'teal': return 'bg-teal-600 hover:bg-teal-500 shadow-teal-500/30';
            case 'rose': return 'bg-rose-600 hover:bg-rose-500 shadow-rose-500/30';
            case 'emerald': return 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/30';
            case 'amber': return 'bg-amber-600 hover:bg-amber-500 shadow-amber-500/30';
            case 'orange': return 'bg-orange-600 hover:bg-orange-500 shadow-orange-500/30';
            case 'cyan': return 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-500/30';
            case 'pink': return 'bg-pink-600 hover:bg-pink-500 shadow-pink-500/30';
            case 'lime': return 'bg-lime-600 hover:bg-lime-500 shadow-lime-500/30';
            case 'red': return 'bg-red-600 hover:bg-red-500 shadow-red-500/30';
            default: return 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/30';
        }
    };

    const modalNode = (
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain print:hidden"
            style={{
                paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
                paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            }}
            dir="rtl"
        >
            <motion.div initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} className="absolute inset-0 bg-slate-900/75 backdrop-blur-sm overflow-hidden overscroll-contain" onClick={onClose} />
            <motion.div initial={{opacity:0, scale:0.95, y:16}} animate={{opacity:1, scale:1, y:0}} exit={{opacity:0, scale:0.95, y:16}} className="relative bg-white dark:bg-slate-900 rounded-2xl sm:rounded-[2rem] shadow-2xl border-2 border-indigo-500/40 dark:border-slate-700 w-full max-w-lg overflow-hidden flex flex-col max-h-[82vh] max-h-[82dvh] sm:max-h-[88dvh] my-auto">
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-700/70 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60 shrink-0">
                    <div className="flex items-center gap-2.5 sm:gap-3">
                        <div className="p-2 bg-indigo-500/10 dark:bg-indigo-500/20 rounded-xl">{icon}</div>
                        <h3 className="text-base sm:text-xl font-black text-slate-800 dark:text-white">{title}</h3>
                    </div>
                    <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors"><X className="w-5 h-5"/></button>
                </div>
                <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain custom-scrollbar flex-1 min-h-0">
                    <form id={`form-${title}`} onSubmit={onSubmit} className="space-y-4">
                        {children}
                    </form>
                </div>
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-t-2 border-slate-200 dark:border-slate-700/70 bg-slate-100/95 dark:bg-slate-800/80 flex items-center justify-between sm:justify-end gap-3 shrink-0 z-20">
                    <button type="submit" form={`form-${title}`} className={`flex-1 sm:flex-initial justify-center px-6 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white ${getBtnBg()} shadow-lg transition-all flex items-center gap-2 cursor-pointer`}><Save className="w-4 h-4"/>حفظ</button>
                    <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer">إلغاء</button>
                </div>
            </motion.div>
        </div>
    );

    if (!mounted || typeof document === 'undefined') return null;
    return createPortal(modalNode, document.body);
}
