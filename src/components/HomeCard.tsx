"use client";

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export interface HomeCardProps {
  id?: string;
  href?: string;
  title: string;
  desc?: string;
  icon?: React.ReactNode;
  badge?: string;
  badgeColor?: string;
  count?: number | string;
  countLabel?: string;
  btnLabel?: string;
  accentColor?: string;
  bg?: string;
  borderC?: string;
  theme?: string;
  onClick?: () => void;
  className?: string;
}

export default function HomeCard({
  id,
  href,
  title,
  desc,
  icon,
  badge,
  badgeColor,
  count,
  countLabel,
  btnLabel,
  accentColor = 'cyan',
  bg,
  borderC,
  onClick,
  className = '',
}: HomeCardProps) {
  const targetHref = href || (id ? `?tab=${id}` : undefined);

  const cardContent = (
    <div className="relative flex flex-col justify-between h-full w-full p-4 sm:p-5 text-right z-10">
      {/* القسم العلوي: الشارات والعداد الذكي */}
      <div className="flex items-center justify-between gap-2 mb-3 w-full">
        {/* شارة العداد أو الإحصائية الذكية */}
        {count !== undefined && count !== null ? (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
            <span className="text-xs font-black font-mono text-cyan-700 dark:text-cyan-300">
              {count}
            </span>
            {countLabel && (
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate max-w-[80px]">
                {countLabel}
              </span>
            )}
          </div>
        ) : <div />}

        {/* الشارة التخصصية */}
        {badge && (
          <span
            className={`text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full border shadow-sm truncate max-w-[120px] ${
              badgeColor ||
              'bg-cyan-500/10 text-cyan-800 dark:text-cyan-300 border-cyan-500/30'
            }`}
          >
            {badge}
          </span>
        )}
      </div>

      {/* الوسط: الأيقونة والعنوان والوصف */}
      <div className="flex flex-col items-center text-center my-auto py-2">
        {icon && (
          <div className="shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center mb-3 shadow-sm transition-transform duration-150 group-hover:scale-105 bg-slate-50 border border-slate-200/80 text-cyan-600 dark:bg-[#0c1424] dark:border-slate-700/80 dark:text-cyan-400 [&>svg]:w-6 [&>svg]:h-6 sm:[&>svg]:w-7 sm:[&>svg]:h-7">
            {icon}
          </div>
        )}

        <h3 className="text-[14px] sm:text-[16px] md:text-[17px] font-black leading-snug text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
          {title}
        </h3>

        {desc && (
          <p className="mt-1.5 text-[11px] sm:text-[12px] font-medium leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
            {desc}
          </p>
        )}
      </div>

      {/* القسم السفلي: زر الدخول السريع */}
      <div className="mt-4 pt-2.5 w-full border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] font-black text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
          <span>{btnLabel || 'دخول'}</span>
          <ArrowLeft className="w-3.5 h-3.5 group-hover:translate-x-[-2px] transition-transform duration-150" />
        </span>
        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
          نشط الآن
        </span>
      </div>
    </div>
  );

  const containerClasses = `group relative rounded-2xl sm:rounded-3xl border transition-transform duration-150 ease-out hover:-translate-y-1 active:scale-[0.99] overflow-hidden flex flex-col justify-between h-full min-h-[190px] sm:min-h-[220px] bg-white/95 border-slate-200/90 shadow-sm hover:shadow-md hover:border-cyan-400/80 dark:bg-slate-900/85 dark:border-slate-800/90 dark:hover:border-cyan-500/50 dark:hover:shadow-[0_4px_25px_rgba(6,182,212,0.12)] ${className}`;

  if (targetHref) {
    return (
      <Link href={targetHref} prefetch={true} className={containerClasses}>
        {cardContent}
      </Link>
    );
  }

  return (
    <div onClick={onClick} role="button" tabIndex={0} className={`${containerClasses} cursor-pointer`}>
      {cardContent}
    </div>
  );
}
