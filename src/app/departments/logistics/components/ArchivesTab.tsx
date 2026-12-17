"use client";

import React, { useState, useEffect } from 'react';
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import BranchMailSystem from '@/components/BranchMailSystem';
import LogisticsArchiveExplorer from '@/components/LogisticsArchiveExplorer';

export default function ArchivesTab({
  dbUser,
  departmentName = 'شعبة المتابعة اللوجستية',
  theme: themeProp,
}: any) {
  const isLogisticsDept = !departmentName || departmentName === 'شعبة المتابعة اللوجستية';
  const hasIncomingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_incoming_mail || !isLogisticsDept;
  const hasOutgoingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_outgoing_mail || !isLogisticsDept;
  const hasLocalArchivePerm = dbUser?.role === 'admin' || dbUser?.permissions?.archive || dbUser?.permissions?.logistics_incoming_mail || dbUser?.permissions?.logistics_outgoing_mail;

  const [view, setView] = useState<'incoming' | 'outgoing'>('incoming');
  const [theme, setTheme] = useState<string>(themeProp || 'dark');

  useEffect(() => {
    if (themeProp) {
      setTheme(themeProp);
      return;
    }
    if (typeof window !== 'undefined') {
      setTheme(localStorage.getItem('opdc_theme') || 'dark');
      const handleThemeChange = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
      window.addEventListener('themeChange', handleThemeChange);
      return () => window.removeEventListener('themeChange', handleThemeChange);
    }
  }, [themeProp]);

  return (
    <div className="space-y-5" dir="rtl">
      {!isLogisticsDept && (
        <>
          <div className={`flex w-full sm:w-auto rounded-xl p-1 border ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
            {[
              { k: 'incoming', l: 'البريد الوارد', i: <ArrowDownToLine className="w-4 h-4" /> },
              { k: 'outgoing', l: 'البريد الصادر', i: <ArrowUpFromLine className="w-4 h-4" /> },
            ].map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setView(t.k as any)}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-black transition-all ${
                  view === t.k
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'
                    : theme === 'dark'
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-white'
                }`}
              >
                {t.i} {t.l}
              </button>
            ))}
          </div>

          {view === 'incoming' && hasIncomingSystemPerm && (
            <div className={`rounded-3xl p-4 sm:p-6 shadow-xl border ${theme === 'dark' ? 'bg-[#0a1c13]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
              <BranchMailSystem departmentName={departmentName} mode="incoming" theme={theme} allowAddIncoming={true} hideArchiveExplorer={true} />
            </div>
          )}
          {view === 'outgoing' && hasOutgoingSystemPerm && (
            <div className={`rounded-3xl p-4 sm:p-6 shadow-xl border ${theme === 'dark' ? 'bg-[#0a1c13]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
              <BranchMailSystem departmentName={departmentName} mode="outgoing" theme={theme} allowAddIncoming={true} hideArchiveExplorer={true} />
            </div>
          )}
        </>
      )}

      {isLogisticsDept && hasLocalArchivePerm && (
        <LogisticsArchiveExplorer defaultType="all" lockType={false} theme={theme} />
      )}
    </div>
  );
}
