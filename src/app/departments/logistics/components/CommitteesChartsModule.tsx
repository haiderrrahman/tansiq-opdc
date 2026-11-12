'use client';

import React from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { PieChart as PieIcon, BarChart3 } from 'lucide-react';

export interface PieDataItem {
  name: string;
  value: number;
  color: string;
}

export interface TopEntityItem {
  name: string;
  total: number;
  inProgress: number;
  completed: number;
  delayed: number;
  compPct?: number;
}

export interface CommitteesChartsModuleProps {
  statusPieData: PieDataItem[];
  completedPct: number;
  uncompletedPct: number;
  delayedPct: number;
  stats: {
    completed: number;
    inProgress: number;
    delayed: number;
    total: number;
    [key: string]: any;
  };
  statusFilter: string;
  setStatusFilter: (st: string) => void;
  onlyDelayed: boolean;
  setOnlyDelayed: (val: boolean) => void;
  topEntitiesBarData: { name: string; 'قيد الإجراء': number; 'منجز': number }[];
  topEntitiesList: TopEntityItem[];
  entityFilter: string;
  setEntityFilter: (ent: string) => void;
}

export default function CommitteesChartsModule({
  statusPieData,
  completedPct,
  uncompletedPct,
  delayedPct,
  stats,
  statusFilter,
  setStatusFilter,
  onlyDelayed,
  setOnlyDelayed,
  topEntitiesBarData,
  topEntitiesList,
  entityFilter,
  setEntityFilter,
}: CommitteesChartsModuleProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60">
      {/* 1. التوزيع الإحصائي لموقف اللجان */}
      <div className="lg:col-span-5 bg-slate-50/70 dark:bg-slate-900/50 p-5 sm:p-6 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 flex flex-col justify-between h-auto min-h-[320px]">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-black text-slate-800 dark:text-white text-sm flex items-center gap-2">
              <PieIcon className="w-4 h-4 text-cyan-500" />
              <span>التوزيع الإحصائي لموقف اللجان</span>
            </h4>
            <span className="text-[11px] text-slate-500 font-bold">
              {entityFilter !== 'all' ? `مفلتر: ${entityFilter}` : 'حسب الحالة الفعلية'}
            </span>
          </div>

          {/* المخطط الدائري الاحترافي */}
          <div className="relative h-48 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={4}
                  dataKey="value"
                  stroke="none"
                >
                  {statusPieData.map((entry, index) => (
                    <Cell key={`pie-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#12201a',
                    borderRadius: '12px',
                    border: '1px solid #334155',
                    color: '#fff',
                    fontWeight: 'bold',
                    fontSize: '11px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* قراءة مركزية بنسبة الإنجاز الكلية */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-black text-slate-800 dark:text-white leading-none">
                {completedPct}%
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                إنجاز كلي
              </span>
            </div>
          </div>
        </div>

        {/* تفاصيل الحالات بأشرطة ملونة وأزرار فلترة سريعة */}
        <div className="space-y-2 mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/60">
          <div
            onClick={() => setStatusFilter(statusFilter === 'منجز' ? 'all' : 'منجز')}
            className="flex items-center justify-between text-xs p-2 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800/50 cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
              <span className="font-bold text-slate-700 dark:text-slate-300">منجز (مكتمل)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-20 sm:w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${completedPct}%` }}></div>
              </div>
              <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono text-left w-16">
                {stats.completed} ({completedPct}%)
              </span>
            </div>
          </div>

          <div
            onClick={() => setStatusFilter(statusFilter === 'مستمر' ? 'all' : 'مستمر')}
            className="flex items-center justify-between text-xs p-2 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800/50 cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
              <span className="font-bold text-slate-700 dark:text-slate-300">مستمر (قيد الإجراء)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-20 sm:w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${uncompletedPct}%` }}></div>
              </div>
              <span className="font-black text-amber-600 dark:text-amber-400 font-mono text-left w-16">
                {stats.inProgress} ({uncompletedPct}%)
              </span>
            </div>
          </div>

          <div
            onClick={() => {
              setOnlyDelayed(!onlyDelayed);
              setStatusFilter('all');
            }}
            className="flex items-center justify-between text-xs p-2 rounded-xl hover:bg-rose-100/50 dark:hover:bg-rose-950/30 cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 animate-ping"></span>
              <span className="font-bold text-rose-700 dark:text-rose-300">متأخر (تجاوز المدة)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-20 sm:w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-rose-500 rounded-full" style={{ width: `${delayedPct}%` }}></div>
              </div>
              <span className="font-black text-rose-600 dark:text-rose-400 font-mono text-left w-16">
                {stats.delayed} ({delayedPct}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً */}
      <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-900/50 p-5 sm:p-6 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 flex flex-col justify-between h-auto min-h-[320px]">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-black text-slate-800 dark:text-white text-sm flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-500" />
              <span>توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً</span>
            </h4>
            <span className="text-[11px] text-cyan-500 font-bold">
              {entityFilter !== 'all' ? `مفلتر: ${entityFilter === 'hq_all' ? 'مقر الشركة' : entityFilter}` : 'أعلى تشكيلات الشركة مسجلة'}
            </span>
          </div>

          {/* المخطط الشريطي */}
          <div className="w-full overflow-x-auto custom-scrollbar pb-1">
            <div className="h-60 sm:h-64 min-w-[500px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topEntitiesBarData} margin={{ top: 10, right: 15, left: -15, bottom: 45 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" opacity={0.25} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fontWeight: 'bold', fill: 'currentColor' }}
                    angle={-32}
                    textAnchor="end"
                    interval={0}
                    height={55}
                    tickMargin={12}
                  />
                  <YAxis tick={{ fontSize: 11, fontWeight: 'bold' }} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#12201a',
                      borderRadius: '12px',
                      border: '1px solid #334155',
                      color: '#fff',
                      fontWeight: 'bold',
                      fontSize: '11px',
                    }}
                  />
                  <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                  <Bar dataKey="قيد الإجراء" fill="#c9951a" radius={[4, 4, 0, 0]} barSize={16} />
                  <Bar dataKey="منجز" fill="#10b981" radius={[4, 4, 0, 0]} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* جدول التوزيع السريع للهيئات مع أزرار فلترة بنقرة واحدة */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 print:hidden">
          {topEntitiesList.slice(0, 4).map((ent, idx) => (
            <div
              key={idx}
              onClick={() => setEntityFilter(entityFilter === ent.name ? 'all' : ent.name)}
              className={`p-2 rounded-xl border text-center cursor-pointer transition-all ${
                entityFilter === ent.name
                  ? 'bg-cyan-500/20 border-cyan-500 text-cyan-700 dark:text-cyan-300 ring-2 ring-cyan-500/40'
                  : 'bg-white/80 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
              }`}
            >
              <div className="text-[11px] font-black truncate" title={ent.name}>{ent.name}</div>
              <div className="text-xs font-black text-cyan-600 dark:text-cyan-400 mt-0.5">{ent.total} لجنة</div>
              <div className="text-[9.5px] text-slate-500 font-bold mt-0.5">
                منجز: <span className="text-emerald-600 font-black">{ent.completed}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

