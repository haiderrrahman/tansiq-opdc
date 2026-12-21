'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { Activity, Clock, FileSpreadsheet, RefreshCw, Search, X } from 'lucide-react';

export interface UserLogsModalProps {
  mounted: boolean;
  showLogsModal: boolean;
  viewingLogsUser: any;
  setShowLogsModal: (v: boolean) => void;
  setViewingLogsUser: (u: any) => void;
  handleExportUserLogsExcel: () => void;
  todayUserLogsCount: number;
  userLogs: any[];
  lastUserLog: any;
  formatLogTimeFull: (log: any) => string;
  logsSearchQuery: string;
  setLogsSearchQuery: (v: string) => void;
  logsTimeFilter: 'today' | '3days' | '7days' | 'all';
  setLogsTimeFilter: (v: 'today' | '3days' | '7days' | 'all') => void;
  logsLoading: boolean;
  filteredUserLogs: any[];
  isLogToday: (log: any) => boolean;
  getLogActionStyle: (action: string) => string;
  getLogActionIcon: (action: string) => React.ReactNode;
  formatLogStamp: (log: any) => { time: string; date: string; relative: string };
}

export default function UserLogsModal({
  mounted,
  showLogsModal,
  viewingLogsUser,
  setShowLogsModal,
  setViewingLogsUser,
  handleExportUserLogsExcel,
  todayUserLogsCount,
  userLogs,
  lastUserLog,
  formatLogTimeFull,
  logsSearchQuery,
  setLogsSearchQuery,
  logsTimeFilter,
  setLogsTimeFilter,
  logsLoading,
  filteredUserLogs,
  isLogToday,
  getLogActionStyle,
  getLogActionIcon,
  formatLogStamp,
}: UserLogsModalProps) {
  if (!mounted || !showLogsModal || !viewingLogsUser) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6" dir="rtl">
      <div className="w-full max-w-5xl max-h-[94vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200 overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center border border-teal-500/25 shadow-sm">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  سجل العمليات والحركات: {viewingLogsUser.name}
                </h3>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${viewingLogsUser.accountType === 'external'
                  ? 'bg-amber-500/10 text-amber-600 border-amber-500/30'
                  : 'bg-indigo-500/10 text-indigo-600 border-indigo-500/30'
                  }`}>
                  {viewingLogsUser.accountType === 'external' ? 'جهة خارجية' : 'كادر القسم'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                {viewingLogsUser.jobTitle || 'موظف'} • {viewingLogsUser.department || 'عام'} • اسم المستخدم: <span className="font-mono text-slate-700 dark:text-slate-300">{viewingLogsUser.username || viewingLogsUser.email}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportUserLogsExcel}
              className="px-3.5 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1.5 shadow-sm shadow-emerald-600/20"
              title="تصدير السجل إلى Excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span className="hidden sm:inline">تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowLogsModal(false);
                setViewingLogsUser(null);
              }}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick Statistics Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-100/60 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 text-right shrink-0">
          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              <span>عمليات اليوم</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {todayUserLogsCount}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              نشاط مسجل لهذا اليوم
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              إجمالي الحركات
            </div>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
              {userLogs.length}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              في السجل المسجل
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm col-span-2">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              آخر حركة مسجلة
            </div>
            <div className="text-sm font-black text-slate-800 dark:text-white truncate">
              {lastUserLog ? (lastUserLog.action || lastUserLog.activity || 'نشاط عام') : 'لا يوجد نشاط سابق'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-bold flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{lastUserLog ? formatLogTimeFull(lastUserLog) : '—'}</span>
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={logsSearchQuery}
              onChange={(e) => setLogsSearchQuery(e.target.value)}
              placeholder="بحث في تفاصيل العمليات والحركات..."
              className="w-full pr-9 pl-4 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:border-teal-500 shadow-inner"
            />
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setLogsTimeFilter('today')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${logsTimeFilter === 'today'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-teal-500'
                }`}
            >
              اليوم (الافتراضي) ({todayUserLogsCount})
            </button>
            <button
              type="button"
              onClick={() => setLogsTimeFilter('3days')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${logsTimeFilter === '3days'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-teal-500'
                }`}
            >
              آخر 3 أيام
            </button>
            <button
              type="button"
              onClick={() => setLogsTimeFilter('7days')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${logsTimeFilter === '7days'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-teal-500'
                }`}
            >
              آخر أسبوع
            </button>
            <button
              type="button"
              onClick={() => setLogsTimeFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${logsTimeFilter === 'all'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-teal-500'
                }`}
            >
              كافة الفترات ({userLogs.length})
            </button>
          </div>
        </div>

        {/* Logs Content List */}
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-2 bg-slate-50/50 dark:bg-slate-950/40 min-h-[300px]">
          {logsLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
              <RefreshCw className="w-8 h-8 animate-spin text-teal-500" />
              <span className="text-xs font-bold">جاري تحميل سجل العمليات...</span>
            </div>
          ) : filteredUserLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <Activity className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-700 dark:text-slate-300">لا توجد عمليات مسجلة</h4>
                <p className="text-xs text-slate-500 mt-1">
                  {logsTimeFilter === 'today'
                    ? 'لم يقم هذا المستخدم بأي عمليات مسجلة اليوم.'
                    : 'لا تتوفر أي سجلات مطابقة للبحث أو التصفية الحالية.'}
                </p>
                {logsTimeFilter === 'today' && userLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLogsTimeFilter('all')}
                    className="mt-3.5 px-4 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 border border-teal-500/30 text-xs font-black transition-all flex items-center gap-2 mx-auto shadow-sm"
                  >
                    <Clock className="w-4 h-4" />
                    <span>عرض كافة الحركات السابقة للموظف ({userLogs.length} حركة)</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            filteredUserLogs.map((log: any, idx: number) => {
              const isTodayLog = isLogToday(log);
              return (
                <div
                  key={log.id || idx}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-teal-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${getLogActionStyle(log.action || log.activity || '')}`}>
                      {getLogActionIcon(log.action || log.activity || '')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {log.action || log.activity || 'عملية غير مسماة'}
                        </h4>
                        {isTodayLog && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            اليوم
                          </span>
                        )}
                        {log.department && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {log.department}
                          </span>
                        )}
                      </div>
                      {log.details && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 font-medium leading-relaxed break-words">
                          {log.details}
                        </p>
                      )}
                      {log.targetName && (
                        <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mt-1">
                          على الموظف: {log.targetName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-right sm:text-left shrink-0 self-end sm:self-center">
                    {(() => {
                      const st = formatLogStamp(log);
                      return (
                        <div className="text-right sm:text-left px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                          <time dateTime={new Date(log._timeMs || Date.now()).toISOString()} className="block text-base font-black text-slate-900 dark:text-white" dir="ltr">
                            {st.time}
                          </time>
                          <div className="text-sm font-bold text-slate-700 dark:text-slate-300">{st.date}</div>
                          <div className="text-xs text-slate-600 dark:text-slate-400">{st.relative}</div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-500 dark:text-slate-400 font-bold">
            عدد العمليات المعروضة: <strong className="text-teal-600 dark:text-teal-400">{filteredUserLogs.length}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setShowLogsModal(false);
              setViewingLogsUser(null);
            }}
            className="px-5 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-black transition"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
