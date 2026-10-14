"use client";

import React from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import DeveloperSupportChat from '@/components/DeveloperSupportChat';
import { MessageSquareCode, ShieldCheck, Sparkles, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function DevChatPage() {
  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950/80 to-slate-900 border border-slate-700/80 shadow-xl">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
              <MessageSquareCode className="w-7 h-7 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white">
                  المحادثة الفنية الخاصة مع المبرمج
                </h1>
                <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  قناة خاصة
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 font-medium mt-1">
                تشخيص المشاكل، الإبلاغ عن الأخطاء في المواقف والصفحات، ومتابعة إعادة التصميم مباشرة مع المبرمج (حيدر رحمن).
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="self-start sm:self-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للرئيسية</span>
          </Link>
        </div>

        {/* عرض نافذة المحادثة مفتوحة دائماً داخل الصفحة */}
        <div className="relative min-h-[680px] rounded-3xl overflow-hidden shadow-2xl border border-slate-700/80">
          <DeveloperSupportChat isOpen={true} embedded={true} />
        </div>
      </div>
    </DashboardLayout>
  );
}
