"use client";
import React, { forwardRef } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Button = forwardRef<HTMLButtonElement, any>(({ className, variant = 'primary', size = 'md', ...props }, ref) => {
  const variants: Record<string, string> = {
    primary: 'bg-cyan-600 text-white hover:bg-cyan-500 shadow-lg shadow-cyan-500/20 border border-cyan-400/30',
    secondary: 'bg-slate-800 text-slate-800 dark:text-white hover:bg-slate-700 border border-slate-700',
    outline: 'border-2 border-cyan-500/30 text-cyan-400 hover:bg-cyan-950/30 bg-transparent',
    danger: 'bg-rose-600 text-white hover:bg-rose-500 shadow-lg shadow-rose-500/20 border border-rose-400/30',
    success: 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-500/20 border border-emerald-400/30'
  };
  const sizes: Record<string, string> = { sm: 'px-3 py-1.5 text-xs', md: 'px-5 py-2.5 text-sm', lg: 'px-8 py-4 text-base' };
  return <button ref={ref} className={cn('inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer', variants[variant], sizes[size], className)} {...props} />;
});
Button.displayName = 'Button';

export const Input = forwardRef<HTMLInputElement, any>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn('flex h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-4 py-2 text-sm font-bold text-slate-800 dark:text-white focus:bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-cyan-500 transition-all placeholder:text-slate-500', className)} {...props} />
));
Input.displayName = 'Input';

export const Modal = ({ title, onClose, children }: any) => (
  <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
    <div className="bg-slate-50 dark:bg-[#12201a] rounded-[2rem] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-800 animate-in zoom-in-95 duration-200">
      <div className="px-6 py-4 border-b border-slate-800 flex justify-between items-center">
        <h3 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-l from-cyan-400 to-blue-400">{title}</h3>
        <button onClick={onClose} className="p-2 hover:bg-slate-50 dark:bg-slate-800 rounded-xl transition-colors text-slate-500 dark:text-slate-400 hover:text-rose-500"><X className="h-5 w-5" /></button>
      </div>
      <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-slate-50 dark:bg-[#12201a] text-slate-800 dark:text-white">{children}</div>
    </div>
  </div>
);