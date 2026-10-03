"use client";

import React, { useState } from 'react';
import BranchMailSystem from '@/components/BranchMailSystem';
import { Mail, Send, Archive, FileText, FolderArchive } from 'lucide-react';

interface BranchAdminArchiveHubProps {
  departmentName: string;
  theme?: string;
  title?: string;
  initialSubTab?: 'incoming' | 'outgoing' | 'archive';
}

export default function BranchAdminArchiveHub({
  departmentName,
  theme = 'dark',
  title = 'الإدارة والأرشفة',
  initialSubTab = 'incoming'
}: BranchAdminArchiveHubProps) {
  const [subTab, setSubTab] = useState<'incoming' | 'outgoing' | 'archive'>(initialSubTab);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header and Sub-tabs */}
      <div className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl p-4 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700/60">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <FolderArchive className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
                {title}
              </h2>
              <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                البريد الوارد، البريد الصادر، الأرشفة، والمراسلات الرسمية لـ ({departmentName})
              </p>
            </div>
          </div>

          {/* Sub-tab Switcher */}
          <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-x-auto">
            <button
              onClick={() => setSubTab('incoming')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                subTab === 'incoming'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Mail className="w-4 h-4" />
              <span>البريد الوارد</span>
            </button>

            <button
              onClick={() => setSubTab('outgoing')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                subTab === 'outgoing'
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>البريد الصادر</span>
            </button>

            <button
              onClick={() => setSubTab('archive')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                subTab === 'archive'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Archive className="w-4 h-4" />
              <span>الأرشفة والمراسلات</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tab Contents */}
      {subTab === 'incoming' && (
        <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
          <BranchMailSystem departmentName={departmentName} mode="incoming" theme={theme} />
        </div>
      )}

      {subTab === 'outgoing' && (
        <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
          <BranchMailSystem departmentName={departmentName} mode="outgoing" theme={theme} />
        </div>
      )}

      {subTab === 'archive' && (
        <div className="space-y-4">
          <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
            <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-3">
              <Archive className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <p className="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                سجل المراسلات والأرشيف الكامل لشعبة ({departmentName}): استعراض وبحث الكتب الإدارية الواردة والمنجزة ومتابعة أرقام الإجابات
              </p>
            </div>
            <BranchMailSystem departmentName={departmentName} mode="incoming" theme={theme} />
          </div>
        </div>
      )}
    </div>
  );
}
