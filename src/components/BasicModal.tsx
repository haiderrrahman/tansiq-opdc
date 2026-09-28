import React from 'react';
import { motion } from 'motion/react';
import { X, Save } from 'lucide-react';

export default function BasicModal({ title, icon, onClose, onSubmit, btnColor, children }: any) {
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 print:hidden">
            <motion.div initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
            <motion.div initial={{opacity:0, scale:0.9, y:20}} animate={{opacity:1, scale:1, y:0}} exit={{opacity:0, scale:0.9, y:20}} className="relative bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-[2rem] shadow-2xl border border-white/20 dark:border-slate-700/50 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
                <div className={`p-6 border-b border-slate-200/50 dark:border-slate-700/50 flex items-center justify-between bg-${btnColor}-50/50 dark:bg-${btnColor}-900/10`}>
                    <div className="flex items-center gap-3">
                        <div className={`p-2 bg-${btnColor}-100 dark:bg-${btnColor}-500/20 rounded-xl`}>{icon}</div>
                        <h3 className={`text-xl font-black text-${btnColor}-700 dark:text-${btnColor}-300`}>{title}</h3>
                    </div>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors"><X className="w-5 h-5"/></button>
                </div>
                <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                    <form id={`form-${title}`} onSubmit={onSubmit} className="space-y-4">
                        {children}
                    </form>
                </div>
                <div className="p-6 border-t border-slate-200/50 dark:border-slate-700/50 bg-slate-50/50 dark:bg-slate-800/30 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-6 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">إلغاء</button>
                    <button type="submit" form={`form-${title}`} className={`px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-${btnColor}-600 hover:bg-${btnColor}-500 shadow-lg shadow-${btnColor}-500/30 transition-all flex items-center gap-2`}><Save className="w-4 h-4"/>حفظ</button>
                </div>
            </motion.div>
        </div>
    );
}
