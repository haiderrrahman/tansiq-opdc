"use client";

/**
 * بطاقة الأقسام الموحّدة في صفحات الشعب والملف الشخصي — بنفس تصميم بطاقات الواجهة الرئيسية:
 * شريط لون علوي، رمز كبير داخل إطار بلون البطاقة، عنوان كبير واضح، وزر دخول بارز.
 * لون كل بطاقة يُستخرج من لون أيقونتها الحالي (فتبقى ألوان الشعب كما هي)، وإن كانت رمادية يُعطى لون ثابت مميز.
 * يعمل بالنهاري والليلي، حاسوب/تابلت/موبايل، عمودي وأفقي.
 */

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { isExternalEntityUser, isProgrammerRole, EXTERNAL_INTERNAL_ONLY_TABS } from '@/lib/departments';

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

// [لون النهاري (داكن ليُقرأ على الأبيض), لون الليلي (مضيء ليُقرأ على الداكن)]
const ACCENTS: Record<string, [string, string]> = {
  emerald: ['#047857', '#34d399'],
  green: ['#15803d', '#4ade80'],
  teal: ['#0f766e', '#2dd4bf'],
  cyan: ['#0e7490', '#22d3ee'],
  sky: ['#0369a1', '#38bdf8'],
  blue: ['#0f766e', '#5eead4'],
  indigo: ['#115e59', '#5eead4'],
  petrol: ['#115e59', '#5eead4'],
  violet: ['#6d28d9', '#a78bfa'],
  purple: ['#7e22ce', '#c084fc'],
  fuchsia: ['#a21caf', '#e879f9'],
  pink: ['#be185d', '#f472b6'],
  rose: ['#be123c', '#fb7185'],
  red: ['#b91c1c', '#f87171'],
  orange: ['#c2410c', '#fb923c'],
  amber: ['#b45309', '#fbbf24'],
  yellow: ['#a16207', '#facc15'],
  gold: ['#a16207', '#e6c35c'],
  lime: ['#4d7c0f', '#a3e635'],
};
const FALLBACK: [string, string][] = [ACCENTS.teal, ACCENTS.amber, ACCENTS.sky, ACCENTS.emerald, ACCENTS.violet, ACCENTS.rose, ACCENTS.orange, ACCENTS.cyan];

const COLOR_RE = /\b(?:text|bg|border|from)-(emerald|green|teal|cyan|sky|blue|indigo|petrol|violet|purple|fuchsia|pink|rose|red|orange|amber|yellow|gold|lime)-\d{2,3}\b/;

function hashIdx(s: string, n: number) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % n;
}

function pickAccent(icon: React.ReactNode, bg?: string, badgeColor?: string, accentColor?: string, title = ''): [string, string] {
  const iconClass = React.isValidElement(icon) ? String((icon.props as any)?.className || '') : '';
  for (const src of [iconClass, bg || '', badgeColor || '']) {
    const m = COLOR_RE.exec(src);
    if (m && ACCENTS[m[1]]) return ACCENTS[m[1]];
  }
  if (accentColor && accentColor !== 'cyan' && ACCENTS[accentColor]) return ACCENTS[accentColor];
  return FALLBACK[hashIdx(title, FALLBACK.length)];
}

/** نزيل لون وحجم الأيقونة الأصليين حتى تأخذ لون البطاقة وحجمها الموحّد */
function normalizeIcon(icon: React.ReactNode) {
  if (!React.isValidElement(icon)) return icon;
  const cls = String((icon.props as any)?.className || '')
    .split(/\s+/)
    .filter((c) => c && !/^(?:[a-z]+:)?(?:text-|w-|h-|size-)/.test(c))
    .join(' ');
  return React.cloneElement(icon as React.ReactElement<any>, { className: cls, 'aria-hidden': true });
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
  accentColor,
  bg,
  onClick,
  className = '',
}: HomeCardProps) {
  const targetHref = href || (id ? `?tab=${id}` : undefined);
  const auth = useAuth() as any;
  // الجهات الخارجية لا ترى بطاقات كادر الشعبة الداخلي (الموقف الصباحي، بريد/تقييم/سجل الموظفين...)
  const viewer = auth?.profile || auth?.user;
  const cardTab = (() => { try { return targetHref ? new URL(targetHref, 'http://x').searchParams.get('tab') : null; } catch { return null; } })();
  if (cardTab && EXTERNAL_INTERNAL_ONLY_TABS.includes(cardTab) && viewer && !isProgrammerRole(viewer) && isExternalEntityUser(viewer)) {
    return null;
  }
  const [acc, accDark] = pickAccent(icon, bg, badgeColor, accentColor, title);
  const vars = { ['--acc' as any]: acc, ['--accd' as any]: accDark } as React.CSSProperties;
  const hasCount = count !== undefined && count !== null && count !== '';

  const content = (
    <>
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-[color:var(--acc)] dark:bg-[color:var(--accd)]" />
      <span aria-hidden className="pointer-events-none absolute -top-16 -left-16 w-44 h-44 rounded-full opacity-[0.09] dark:opacity-[0.15] blur-3xl bg-[color:var(--acc)] dark:bg-[color:var(--accd)]" />
      <span aria-hidden className="opdc-card-grid pointer-events-none absolute inset-0" />

      <div className="relative flex flex-col items-center text-center flex-1 px-2.5 pt-4 pb-3 sm:px-4 sm:pt-5 sm:pb-4">
        {(badge || hasCount) && (
          <div className="w-full flex items-center justify-between gap-1.5 mb-3 min-h-[24px]">
            {hasCount ? (
              <span className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-slate-700">
                <span className="text-[14px] sm:text-[15px] font-black tabular-nums text-[color:var(--acc)] dark:text-[color:var(--accd)]">{count}</span>
                {countLabel && <span className="hidden sm:inline text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate max-w-[90px]">{countLabel}</span>}
              </span>
            ) : <span />}
            {badge && (
              <span className="text-[11px] sm:text-[12px] font-bold px-2 py-0.5 rounded-lg border border-current text-[color:var(--acc)] dark:text-[color:var(--accd)] bg-white/70 dark:bg-white/5 truncate max-w-[60%]">
                {badge}
              </span>
            )}
          </div>
        )}

        {icon && (
          <div className="relative shrink-0 mb-3">
            <span aria-hidden className="absolute inset-0 rounded-2xl rotate-6 opacity-25 bg-[color:var(--acc)] dark:bg-[color:var(--accd)] transition-transform duration-300 group-hover:rotate-12" />
            <div className="relative w-14 h-14 sm:w-16 sm:h-16 lg:w-[4.5rem] lg:h-[4.5rem] rounded-2xl flex items-center justify-center bg-white border-2 border-[color:var(--acc)] text-[color:var(--acc)] shadow-md dark:bg-[#0f2219] dark:border-[color:var(--accd)] dark:text-[color:var(--accd)] [&>svg]:w-7 [&>svg]:h-7 sm:[&>svg]:w-8 sm:[&>svg]:h-8 lg:[&>svg]:w-9 lg:[&>svg]:h-9 [&>svg]:stroke-[2.2]">
              {normalizeIcon(icon)}
            </div>
          </div>
        )}

        <h3 className="text-[14px] sm:text-[16px] lg:text-[17px] font-black leading-snug text-slate-950 dark:text-white">
          {title}
        </h3>

        {desc && (
          <p className="mt-1.5 text-[12px] sm:text-[13px] font-medium leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
            {desc}
          </p>
        )}

        <div className="mt-auto pt-3 w-full">
          <span className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-[13px] sm:text-[14px] font-black text-white bg-[color:var(--acc)] shadow-sm transition-[filter] duration-200 group-hover:brightness-110 dark:text-[#04110b] dark:bg-[color:var(--accd)]">
            <span>{btnLabel || 'دخول'}</span>
            <ArrowLeft className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />
          </span>
        </div>
      </div>
    </>
  );

  const containerClasses = `opdc-div-card group relative flex flex-col h-full w-full ${desc ? 'min-h-[200px] sm:min-h-[230px]' : 'min-h-[180px] sm:min-h-[205px]'} rounded-[1.25rem] sm:rounded-[1.5rem] overflow-hidden border-2 border-slate-200 bg-white shadow-sm text-right transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:shadow-xl hover:border-[color:var(--acc)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--acc)] active:scale-[0.99] dark:bg-[#0a1812] dark:border-slate-700/80 dark:hover:border-[color:var(--accd)] ${className}`;

  if (targetHref) {
    return (
      <Link href={targetHref} prefetch={true} style={vars} className={containerClasses} aria-label={`${btnLabel || 'دخول'}: ${title}`}>
        {content}
      </Link>
    );
  }

  return (
    <div
      onClick={onClick}
      onKeyDown={(e) => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}
      role="button"
      tabIndex={0}
      style={vars}
      className={`${containerClasses} cursor-pointer`}
      aria-label={title}
    >
      {content}
    </div>
  );
}
