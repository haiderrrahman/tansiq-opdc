"use client";
import React, { useState, useEffect, useRef } from 'react';
import { FileText, Zap } from 'lucide-react';
import SharedReportViewer from './SharedReportViewer';
import { getReportsByCategory } from '@/lib/branchReports';

const REPORTS = getReportsByCategory('stations' as any);

export default function StationsGenerators({ dbUser, DEPARTMENTS, theme, permissionKey = 'southern_follow_up', collectionPrefix = 'south' }: any) {
  const [activeReport, setActiveReport] = useState<any>(null);
  const autoLoadedRef = useRef(false);

  useEffect(() => {
    if (!autoLoadedRef.current && typeof window !== 'undefined') {
      autoLoadedRef.current = true;
      const urlReport = new URLSearchParams(window.location.search).get('report');
      const targetKey = urlReport || (dbUser?.assignedReportKey && dbUser.assignedReportKey !== 'all' ? dbUser.assignedReportKey : null);
      if (targetKey) {
        const found = REPORTS.find((r: any) => r.key === targetKey);
        if (found) {
          setActiveReport(found);
        }
      }
    }
  }, [dbUser]);

  if (activeReport) return <SharedReportViewer config={activeReport} onBack={() => setActiveReport(null)} dbUser={dbUser} DEPARTMENTS={DEPARTMENTS} theme={theme} permissionKey={permissionKey} collectionPrefix={collectionPrefix} />;
  return (
    <div className="animate-in fade-in zoom-in-95 duration-200">
      <h3 className={`text-xl font-black mb-6 flex items-center gap-2 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'}`}><Zap className="w-6 h-6"/> محطات التعبئة والكهرباء والمولدات</h3>
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {REPORTS.map((report) => <ReportCard key={report.key} theme={theme} title={report.title} desc={report.period === 'weekly' ? 'أسبوعي' : 'شهري'} onClick={() => setActiveReport(report)} />)}
      </div>
    </div>
  );
}
function ReportCard({ title, desc, onClick, theme }: any) {
  return <button type="button" onClick={onClick} className={`group p-6 rounded-[2rem] transition-all text-center flex flex-col items-center gap-4 shadow-lg border ${theme === 'dark' ? 'bg-white/60 dark:bg-[#0a0f1c]/60 border-slate-700/50 hover:bg-emerald-600/10 hover:border-emerald-500/50' : 'bg-white border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'}`}><div className={`p-4 rounded-2xl ${theme === 'dark' ? 'bg-slate-800 text-emerald-400' : 'bg-slate-50 text-emerald-600'}`}><FileText /></div><span className={`font-black text-sm ${theme === 'dark' ? 'text-slate-300 group-hover:text-white' : 'text-slate-700'}`}>{title}</span><span className="text-xs font-bold text-slate-500">{desc}</span></button>;
}
