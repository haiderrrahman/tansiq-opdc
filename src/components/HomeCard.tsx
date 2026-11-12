"use client";

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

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
  const hasTopMeta = (count !== undefined && count !== null) || Boolean(badge);
  const customBorder = borderC || 'border-slate-200/90 dark:border-slate-800/90';

  const cardContent = (
    <div className="relative flex flex-col justify-between h-full w-full p-3.5 sm:p-4 text-right z-10">
      {/* القسم العلوي: الشارات والعداد الذكي (يُعرض فقط إذا وُجدت شارة أو عداد لتوفير المساحة) */}
      {hasTopMeta && (
        <div className="flex items-center justify-between gap-2 mb-2 w-full">
          {count !== undefined && count !== null ? (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
              <span className="text-[11px] font-black font-mono text-cyan-700 dark:text-cyan-300">
                {count}
              </span>
              {countLabel && (
                <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate max-w-[80px]">
                  {countLabel}
                </span>
              )}
            </div>
          ) : <div />}

          {badge && (
            <span
              className={`text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full border shadow-sm truncate max-w-[120px] ${
                badgeColor ||
                'bg-cyan-500/10 text-cyan-800 dark:text-cyan-300 border-cyan-500/30'
              }`}
            >
              {badge}
            </span>
          )}
        </div>
      )}

      {/* الوسط: الأيقونة والعنوان والوصف بحجم متناسق واستغلال للمساحة */}
      <div className="flex flex-col items-center text-center my-auto py-1.5">
        {icon && (
          <div 
            className={`shrink-0 w-13 h-13 sm:w-15 sm:h-15 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center mb-2.5 shadow-md transition-all duration-300 group-hover:scale-110 ${
              bg 
                ? `${bg} ${borderC ? borderC : 'border-slate-700/60'} border` 
                : 'bg-slate-100 border border-slate-200/80 text-cyan-600 dark:bg-[#0d2318] dark:border-slate-700/80 dark:text-cyan-400'
            } [&>svg]:w-7 [&>svg]:h-7 sm:[&>svg]:w-8 sm:[&>svg]:h-8 [&>svg]:transition-transform`}
          >
            {icon}
          </div>
        )}

        <h3 className="text-[13px] sm:text-[14px] md:text-[15px] font-black leading-snug text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
          {title}
        </h3>

        {desc && (
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2 max-w-[95%]">
            {desc}
          </p>
        )}
      </div>

      {/* القسم السفلي: زر الدخول السريع بتصميم أنيق ومقتضب */}
      <div className="mt-2.5 pt-2 w-full border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-400">
        <span className="flex items-center gap-1 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
          <span>{btnLabel || 'دخول'}</span>
          <ArrowLeft className="w-3 h-3 group-hover:translate-x-[-2px] transition-transform duration-150" />
        </span>
        <span className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">
          نشط الآن
        </span>
      </div>
    </div>
  );

  const containerClasses = `group relative rounded-2xl sm:rounded-3xl border transition-all duration-200 ease-out hover:-translate-y-1 active:scale-[0.99] overflow-hidden flex flex-col justify-between h-full ${
    desc ? 'min-h-[160px] sm:min-h-[175px]' : 'min-h-[135px] sm:min-h-[148px]'
  } bg-white/95 ${customBorder} shadow-sm hover:shadow-lg hover:border-cyan-400/80 dark:bg-slate-900/85 dark:hover:border-cyan-500/50 dark:hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)] ${className}`;

  if (targetHref) {
    return (
      <Link href={targetHref} prefetch={true} className={containerClasses}>
        {bg && (
          <div 
            aria-hidden="true" 
            className={`absolute -top-6 -right-6 w-24 h-24 ${bg} rounded-full blur-2xl opacity-40 group-hover:opacity-80 group-hover:scale-125 transition-all duration-300 pointer-events-none -z-0`} 
          />
        )}
        {cardContent}
      </Link>
    );
  }

  return (
    <div onClick={onClick} role="button" tabIndex={0} className={`${containerClasses} cursor-pointer`}>
      {bg && (
        <div 
          aria-hidden="true" 
          className={`absolute -top-6 -right-6 w-24 h-24 ${bg} rounded-full blur-2xl opacity-40 group-hover:opacity-80 group-hover:scale-125 transition-all duration-300 pointer-events-none -z-0`} 
        />
      )}
      {cardContent}
    </div>
  );
}
