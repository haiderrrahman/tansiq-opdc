"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { db } from '@/lib/firebase';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  Mail,
  CalendarClock,
  UserCheck,
  MessagesSquare,
  ArrowLeft,
  LayoutGrid,
  Sparkles,
  AlertCircle,
  Smartphone,
  Building2,
} from 'lucide-react';
import { isNameMatch } from '@/lib/syncEngine';
import { isStandaloneMode } from '@/components/PwaInstaller';
import { resolveEmployeeDivisionLink } from '@/lib/divisionRoutes';

interface EasyEmployeeHomePanelProps {
  effectiveUser: any;
  displayName: string;
  visibleDivisionsCount: number;
  showAllDivisions: boolean;
  onToggleShowAllDivisions: () => void;
}

export default function EasyEmployeeHomePanel({
  effectiveUser,
  displayName,
  visibleDivisionsCount,
  showAllDivisions,
  onToggleShowAllDivisions,
}: EasyEmployeeHomePanelProps) {
  const [pendingMailCount, setPendingMailCount] = useState<number>(0);
  const [returnedDraftCount, setReturnedDraftCount] = useState<number>(0);
  const [countsLoaded, setCountsLoaded] = useState(false);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(true);

  useEffect(() => {
    const syncInstalled = () => setIsPwaInstalled(isStandaloneMode());
    syncInstalled();
    window.addEventListener('appinstalled', syncInstalled);
    window.addEventListener('pwa-installed-state-changed', syncInstalled);
    return () => {
      window.removeEventListener('appinstalled', syncInstalled);
      window.removeEventListener('pwa-installed-state-changed', syncInstalled);
    };
  }, []);

  const handleOpenPwaInstall = () => {
    try {
      window.dispatchEvent(new CustomEvent('open-pwa-install'));
    } catch {}
  };

  const uid = String(effectiveUser?.uid || '');
  const myName = String(effectiveUser?.name || displayName || '').trim();
  const myUnit = String(effectiveUser?.unit || '').trim();

  // جلب خفيف ومقيّد بـ limit(60) لمرة واحدة (بدون onSnapshot مفتوح على كامل القاعدة) لضمان سرعة الموبايل
  useEffect(() => {
    if (!uid && !myName) return;
    let active = true;

    const loadLightCounts = async () => {
      try {
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(60));
        const snap = await getDocs(q);
        if (!active) return;

        let pending = 0;
        let returned = 0;

        snap.docs.forEach((d) => {
          const m: any = d.data();
          if (!m) return;
          const isAwaitingMargin =
            m.stage === 'awaiting_director_margin' ||
            m.status === 'بانتظار تهميش الإدارة العليا' ||
            (m.type === 'وارد' && !m.directorMargin && !m.stage);
          if (isAwaitingMargin) return;

          const isTargetDirectly =
            (uid && m.targetEmployeeId === uid) ||
            (myUnit && m.targetEmployeeId === `unit::${myUnit}`) ||
            (myName && m.targetEmployeeName && isNameMatch(m.targetEmployeeName, myName));

          const hasBranchAssignment =
            Array.isArray(m.forwardedTo) &&
            m.forwardedTo.some(
              (f: any) =>
                Array.isArray(f?.assignments) &&
                f.assignments.some(
                  (a: any) =>
                    a &&
                    a.status !== 'منجز' &&
                    ((uid && a.assignedToUid === uid) ||
                      (myUnit && (a.assignedToUid === `unit::${myUnit}` || a.assignedToName === myUnit)) ||
                      (myName && a.assignedToName && isNameMatch(a.assignedToName, myName)))
                )
            );

          if (!isTargetDirectly && !hasBranchAssignment) return;

          if (m.stage === 'returned_for_amendment') {
            returned += 1;
            pending += 1;
            return;
          }

          const isDone =
            m.stage === 'completed' ||
            m.employeeStatus === 'منجز' ||
            m.stage === 'awaiting_division_head_signature' ||
            m.stage === 'employee_draft_submitted';
          if (!isDone) {
            pending += 1;
          }
        });

        setPendingMailCount(pending);
        setReturnedDraftCount(returned);
      } catch {
        // فشل صامت دون إزعاج الموظف
      } finally {
        if (active) setCountsLoaded(true);
      }
    };

    void loadLightCounts();
    return () => {
      active = false;
    };
  }, [uid, myName, myUnit]);

  const handleOpenChat = () => {
    try {
      window.dispatchEvent(new CustomEvent('open-staff-chat'));
    } catch {}
  };

  const myDivision = resolveEmployeeDivisionLink(effectiveUser);

  return (
    <section
      aria-label="الوضع السهل للموظف"
      className="max-w-7xl mx-auto w-full px-3 sm:px-6 mb-5 sm:mb-6 relative z-10"
      dir="rtl"
    >
      {/* شريط الترحيب والإرشاد البسيط */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="w-1.5 h-7 rounded-full bg-gradient-to-b from-emerald-500 to-teal-600 shrink-0" aria-hidden />
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>الوصول السريع لمهامك اليومية</span>
            </h2>
            <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
              اختر الخدمة المطلوبة أدناه مباشرةً — مصممة لسهولة الاستخدام على الهاتف والحاسوب
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {!isPwaInstalled && (
            <button
              type="button"
              onClick={handleOpenPwaInstall}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-md shadow-emerald-600/25 transition-all cursor-pointer"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>تثبيت النظام على هاتفك</span>
            </button>
          )}

          {visibleDivisionsCount > 0 && (
            <button
              type="button"
              onClick={onToggleShowAllDivisions}
              className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 hover:border-emerald-500 dark:hover:border-emerald-400 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {showAllDivisions
                  ? 'إخفاء التشكيلات (الوضع السهل)'
                  : `عرض كل التشكيلات (${visibleDivisionsCount})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* بطاقة «شعبتي / وحدتي» المباشرة للدخول الفوري بنقرة واحدة */}
      {myDivision && (
        <div className="mb-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-l from-teal-600 via-emerald-600 to-teal-700 text-white shadow-lg shadow-emerald-900/20 border border-emerald-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 shadow-inner">
              <Building2 className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
            </div>
            <div className="min-w-0">
              <span className="inline-block text-[11px] font-black px-2 py-0.5 rounded-md bg-white/15 text-emerald-100 mb-1">
                شعبتي / وحدتي
              </span>
              <h3 className="text-base sm:text-xl font-black text-white leading-snug truncate">
                {myDivision.divisionName}
              </h3>
              {myDivision.unitName && (
                <p className="text-xs sm:text-sm font-bold text-emerald-100 truncate mt-0.5">
                  الوحدة: {myDivision.unitName}
                </p>
              )}
            </div>
          </div>
          <Link
            href={myDivision.href}
            prefetch={true}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-900 text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98] shrink-0"
          >
            <span>دخول مباشر إلى شعبتي</span>
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          </Link>
        </div>
      )}

      {/* 4 بطاقات كبيرة وواضحة جداً */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* 1. بريدي المحال إليّ */}
        <Link
          href="/employee-profile?tab=employee_forwarded_mail"
          prefetch={true}
          className="group relative flex flex-col justify-between min-h-[132px] p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0b1f17] border-2 border-indigo-200 dark:border-indigo-500/35 hover:border-indigo-500 dark:hover:border-indigo-400 shadow-sm hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <Mail className="w-6 h-6" />
            </div>
            {countsLoaded && pendingMailCount > 0 ? (
              <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-black shadow-sm animate-pulse">
                {pendingMailCount} جديد
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
                لا يوجد متأخر
              </span>
            )}
          </div>
          <div className="mt-3 space-y-1">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
              بريدي المحال إليّ
            </h3>
            <p className="text-xs sm:text-[13px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
              قراءة الكتب المحالة لعهدتك والرد عليها ورفع مسودات الصادر
            </p>
            {returnedDraftCount > 0 && (
              <div className="pt-1 flex items-center gap-1 text-[11px] font-black text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{returnedDraftCount} مسودة مُعادة للتعديل</span>
              </div>
            )}
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-black text-indigo-600 dark:text-indigo-400">
            <span>فتح البريد المحال</span>
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
          </div>
        </Link>

        {/* 2. إجازاتي وزمنياتي وحضوري */}
        <Link
          href="/employee-profile?tab=leaves"
          prefetch={true}
          className="group relative flex flex-col justify-between min-h-[132px] p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0b1f17] border-2 border-emerald-200 dark:border-emerald-500/35 hover:border-emerald-500 dark:hover:border-emerald-400 shadow-sm hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CalendarClock className="w-6 h-6" />
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
              يومي / شهري
            </span>
          </div>
          <div className="mt-3 space-y-1">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-300 transition-colors">
              إجازاتي وزمنياتي وحضوري
            </h3>
            <p className="text-xs sm:text-[13px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
              تقديم طلب إجازة أو زمنية ومتابعة رصيدك وحضورك اليومي
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-black text-emerald-600 dark:text-emerald-400">
            <span>فتح الإجازات والحضور</span>
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
          </div>
        </Link>

        {/* 3. ملفي الشخصي واستماراتي */}
        <Link
          href="/employee-profile?tab=forms"
          prefetch={true}
          className="group relative flex flex-col justify-between min-h-[132px] p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0b1f17] border-2 border-amber-200 dark:border-amber-500/35 hover:border-amber-500 dark:hover:border-amber-400 shadow-sm hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-black">
              استمارات وملاك
            </span>
          </div>
          <div className="mt-3 space-y-1">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
              ملفي الشخصي واستماراتي
            </h3>
            <p className="text-xs sm:text-[13px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
              تحديث بياناتك الشخصية وملء استمارات الإدارة والدراسات العليا
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-black text-amber-600 dark:text-amber-400">
            <span>فتح ملفي واستماراتي</span>
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
          </div>
        </Link>

        {/* 4. دردشة القسم */}
        <button
          type="button"
          onClick={handleOpenChat}
          className="group relative flex flex-col justify-between text-right min-h-[132px] p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0b1f17] border-2 border-teal-200 dark:border-teal-500/35 hover:border-teal-500 dark:hover:border-teal-400 shadow-sm hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-3 w-full">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              <MessagesSquare className="w-6 h-6" />
            </div>
            <span className="px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[11px] font-black">
              تواصل فوري
            </span>
          </div>
          <div className="mt-3 space-y-1 w-full">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 transition-colors">
              دردشة القسم
            </h3>
            <p className="text-xs sm:text-[13px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
              مراسلة زملاء الشعبة والمجموعات الرسمية داخل القسم بسرعة
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between w-full text-xs font-black text-teal-600 dark:text-teal-400">
            <span>فتح الدردشة الآن</span>
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
          </div>
        </button>
      </div>
    </section>
  );
}
