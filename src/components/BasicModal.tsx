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

    const formId = `shared-form-${String(title || 'default').replace(/\s+/g, '-')}`;

    const modalNode = (
        <div
            className="fixed inset-0 z-[9999999] flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4 overflow-hidden overscroll-contain print:hidden"
            dir="rtl"
        >
            <motion.div initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} className="absolute inset-0 bg-slate-900/80 backdrop-blur-md overflow-hidden overscroll-contain" onClick={onClose} />
            <motion.div initial={{opacity:0, scale:0.95, y:16}} animate={{opacity:1, scale:1, y:0}} exit={{opacity:0, scale:0.95, y:16}} className="relative z-10 bg-white dark:bg-slate-900 rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl border-t-2 sm:border-2 border-indigo-500/50 dark:border-slate-700 w-full max-w-lg h-[92dvh] sm:h-auto sm:max-h-[88dvh] overflow-hidden flex flex-col">
                <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-b-2 border-slate-200 dark:border-slate-700/70 flex items-center justify-between bg-slate-100 dark:bg-slate-800/80 shrink-0 gap-2">
                    <div className="flex items-center gap-2.5 sm:gap-3 truncate">
                        <div className="p-2 bg-indigo-500/10 dark:bg-indigo-500/20 rounded-xl">{icon}</div>
                        <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white truncate">{title}</h3>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button type="submit" form={formId} className={`px-3 py-1.5 sm:px-4 sm:py-1.5 rounded-xl text-xs font-black text-white ${getBtnBg()} shadow-md transition-all flex items-center gap-1.5 cursor-pointer active:scale-95`}><Save className="w-3.5 h-3.5"/>حفظ</button>
                        <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors"><X className="w-5 h-5"/></button>
                    </div>
                </div>
                <form id={formId} onSubmit={onSubmit} className="p-4 sm:p-6 overflow-y-auto overscroll-contain custom-scrollbar flex-1 min-h-0 space-y-4 pb-8">
                    {children}
                </form>
                <div 
                    className="px-4 py-3 sm:px-6 sm:py-3.5 border-t-2 border-slate-200 dark:border-slate-700/70 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-20 shadow-[0_-10px_25px_rgba(0,0,0,0.25)]"
                    style={{
                        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
                    }}
                >
                    <button type="submit" form={formId} className={`flex-1 justify-center h-11 px-6 rounded-xl text-xs sm:text-sm font-black text-white ${getBtnBg()} shadow-lg transition-all flex items-center gap-2 cursor-pointer active:scale-95`}><Save className="w-4 h-4"/>حفظ البيانات</button>
                    <button type="button" onClick={onClose} className="h-11 px-5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer active:scale-95">إلغاء</button>
                </div>
            </motion.div>
        </div>
    );

    if (!mounted || typeof document === 'undefined') return null;
    return createPortal(modalNode, document.body);
}
