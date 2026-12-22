"use client";

import React from 'react';
import Link from 'next/link';
import { Home, Mail, Bell, UserCheck, Menu, Building2 } from 'lucide-react';

interface MobileBottomNavProps {
  pathname: string;
  isHomePage: boolean;
  mailHref: string;
  myDivisionHref?: string | null;
  unreadNotifsCount: number;
  pendingMailCount?: number;
  displayPhoto?: string | null;
  isMobileMenuOpen: boolean;
  onOpenNotifications: () => void;
  onToggleMenu: () => void;
}

export default function MobileBottomNav({
  pathname,
  isHomePage,
  mailHref,
  myDivisionHref,
  unreadNotifsCount,
  pendingMailCount = 0,
  displayPhoto,
  isMobileMenuOpen,
  onOpenNotifications,
  onToggleMenu,
}: MobileBottomNavProps) {
  const isProfileActive = pathname === '/employee-profile';
  const isMyDivisionActive = Boolean(myDivisionHref && pathname === myDivisionHref);
  const isMailActive =
    pathname.includes('department-followup') ||
    (isProfileActive && typeof window !== 'undefined' && window.location.search.includes('employee_forwarded_mail'));

  return (
    <nav
      aria-label="شريط التنقل السفلي للهواتف"
      dir="rtl"
      className="flex md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0a1912]/95 backdrop-blur-2xl border-t-2 border-slate-200 dark:border-slate-800 shadow-[0_-6px_24px_rgba(0,0,0,0.14)] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] items-stretch justify-around print:hidden gap-1"
    >
      {/* 1. الرئيسية */}
      <Link
        href="/"
        prefetch={true}
        className={`flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl transition-all active:scale-95 ${
          isHomePage
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-bold'
        }`}
      >
        <Home className="w-5 h-5 shrink-0" />
        <span className="text-[11px] leading-none">الرئيسية</span>
      </Link>

      {/* 2. شعبتي */}
      {myDivisionHref && (
        <Link
          href={myDivisionHref}
          prefetch={true}
          className={`flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl transition-all active:scale-95 ${
            isMyDivisionActive
              ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 font-black'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-bold'
          }`}
        >
          <Building2 className="w-5 h-5 shrink-0" />
          <span className="text-[11px] leading-none">شعبتي</span>
        </Link>
      )}

      {/* 3. البريد */}
      <Link
        href={mailHref}
        prefetch={true}
        className={`relative flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl transition-all active:scale-95 ${
          isMailActive
            ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-black'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-bold'
        }`}
      >
        <div className="relative">
          <Mail className="w-5 h-5 shrink-0" />
          {pendingMailCount > 0 && (
            <span className="absolute -top-1.5 -left-2 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center shadow">
              {pendingMailCount > 99 ? '99+' : pendingMailCount}
            </span>
          )}
        </div>
        <span className="text-[11px] leading-none">البريد</span>
      </Link>

      {/* 3. الإشعارات */}
      <button
        type="button"
        onClick={onOpenNotifications}
        className="relative flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-bold transition-all active:scale-95 cursor-pointer"
      >
        <div className="relative">
          <Bell className="w-5 h-5 shrink-0" />
          {unreadNotifsCount > 0 && (
            <span className="absolute -top-1.5 -left-2 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow animate-pulse">
              {unreadNotifsCount > 99 ? '99+' : unreadNotifsCount}
            </span>
          )}
        </div>
        <span className="text-[11px] leading-none">الإشعارات</span>
      </button>

      {/* 4. ملفي */}
      <Link
        href="/employee-profile"
        prefetch={true}
        className={`flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl transition-all active:scale-95 ${
          isProfileActive && !isMailActive
            ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 font-black'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-bold'
        }`}
      >
        <div className="h-5 w-5 rounded-full overflow-hidden border border-teal-500/50 flex items-center justify-center bg-teal-500/10 shrink-0">
          {displayPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={displayPhoto} alt="" className="w-full h-full object-cover" />
          ) : (
            <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          )}
        </div>
        <span className="text-[11px] leading-none">ملفي</span>
      </Link>

      {/* 5. القائمة الجانبية */}
      <button
        type="button"
        onClick={onToggleMenu}
        aria-label="فتح القائمة"
        className={`flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl transition-all active:scale-95 cursor-pointer ${
          isMobileMenuOpen
            ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-bold'
        }`}
      >
        <Menu className="w-5 h-5 shrink-0" />
        <span className="text-[11px] leading-none">القائمة</span>
      </button>
    </nav>
  );
}
