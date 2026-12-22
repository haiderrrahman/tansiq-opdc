"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { db } from '@/lib/firebase';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { Zap, PenTool, Send, Mail, CheckCircle2, ArrowLeft } from 'lucide-react';
import { isSameDepartment, isProgrammerRole } from '@/lib/departments';
import { isAwaitingDirectorStage, isAwaitingDivisionHeadStage } from '@/components/mail/shared/mailAudit';

interface UrgentManagerBarProps {
  effectiveUser: any;
}

function getDivisionRouteForName(deptName: string): { route: string; incomingTab: string; outgoingTab: string } {
  const n = String(deptName || '');
  if (isSameDepartment(n, 'الإدارة والحاسبة')) return { route: '/departments/admin', incomingTab: 'incoming_mail', outgoingTab: 'outgoing_mail' };
  if (isSameDepartment(n, 'شعبة المتابعة اللوجستية')) return { route: '/departments/logistics', incomingTab: 'incoming_mail', outgoingTab: 'outgoing_mail' };
  if (isSameDepartment(n, 'شعبة متابعة النقل الأهلي')) return { route: '/departments/private-transport', incomingTab: 'incoming_mail', outgoingTab: 'outgoing_mail' };
  if (isSameDepartment(n, 'شعبة متابعة الجنوبية وواسط')) return { route: '/departments/southern', incomingTab: 'archive', outgoingTab: 'archive' };
  if (isSameDepartment(n, 'شعبة متابعة الفرات الاوسط')) return { route: '/departments/middle-euphrates', incomingTab: 'archive', outgoingTab: 'archive' };
  if (isSameDepartment(n, 'المتابعة المركزية')) return { route: '/departments/central', incomingTab: 'archive', outgoingTab: 'archive' };
  if (isSameDepartment(n, 'متابعة الغربية وكركوك')) return { route: '/departments/western', incomingTab: 'archive', outgoingTab: 'archive' };
  if (isSameDepartment(n, 'شعبة متابعة الحوضيات')) return { route: '/departments/tankers', incomingTab: 'archive', outgoingTab: 'archive' };
  if (isSameDepartment(n, 'وحدة تقييم الأداء')) return { route: '/departments/performance', incomingTab: 'archive', outgoingTab: 'archive' };
  return { route: '/departments/admin', incomingTab: 'incoming_mail', outgoingTab: 'outgoing_mail' };
}

export default function UrgentManagerBar({ effectiveUser }: UrgentManagerBarProps) {
  const role = String(effectiveUser?.role || '').toLowerCase();
  const isDirectorLevel =
    ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(role) ||
    isProgrammerRole(effectiveUser);
  const isBranchHead = ['branch_manager', 'deputy_branch_manager'].includes(role);
  const userDept = String(effectiveUser?.department || '').trim();

  const [counts, setCounts] = useState({
    awaitingMargin: 0,
    awaitingDirectorSign: 0,
    readyForIssuance: 0,
    branchDraftsForSign: 0,
    branchPendingIncoming: 0,
  });
  const [loaded, setLoaded] = useState(false);

  // جلب خفيف ومقيّد بـ limit(80) لمرة واحدة لضمان سرعة فتح الصفحة الرئيسية
  useEffect(() => {
    if (!isDirectorLevel && !isBranchHead) return;
    let active = true;

    const loadUrgent = async () => {
      try {
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(80));
        const snap = await getDocs(q);
        if (!active) return;

        let awaitingMargin = 0;
        let awaitingDirectorSign = 0;
        let readyForIssuance = 0;
        let branchDraftsForSign = 0;
        let branchPendingIncoming = 0;

        snap.docs.forEach((d) => {
          const m: any = d.data();
          if (!m) return;

          const isAwaitMargin =
            m.stage === 'awaiting_director_margin' ||
            m.status === 'بانتظار تهميش الإدارة العليا' ||
            (m.type === 'وارد' && !m.directorMargin && !m.stage);

          if (isAwaitMargin) awaitingMargin += 1;
          if (isAwaitingDirectorStage(m)) awaitingDirectorSign += 1;
          if ((m.stage === 'ready_for_outgoing_issuance' || (m.managerSignature && !m.isIssued)) && !m.isIssued) {
            readyForIssuance += 1;
          }

          if (isBranchHead && userDept) {
            const fwds = Array.isArray(m.forwardedTo) ? m.forwardedTo : [];
            const myFwd = fwds.find((f: any) => isSameDepartment(typeof f === 'string' ? f : f?.department || '', userDept));
            const belongsToMyDept =
              isSameDepartment(m.sourceDepartment || '', userDept) ||
              isSameDepartment(m.targetEmployeeDepartment || '', userDept) ||
              Boolean(myFwd);

            if (belongsToMyDept && isAwaitingDivisionHeadStage(m)) {
              branchDraftsForSign += 1;
            }
            if (!isAwaitMargin && myFwd && (typeof myFwd === 'string' || myFwd.status !== 'منجز')) {
              branchPendingIncoming += 1;
            }
          }
        });

        setCounts({
          awaitingMargin,
          awaitingDirectorSign,
          readyForIssuance,
          branchDraftsForSign,
          branchPendingIncoming,
        });
      } catch {
        // فشل صامت
      } finally {
        if (active) setLoaded(true);
      }
    };

    void loadUrgent();
    return () => {
      active = false;
    };
  }, [isDirectorLevel, isBranchHead, userDept]);

  if (!isDirectorLevel && !isBranchHead) return null;

  const divLinks = getDivisionRouteForName(userDept);

  const items: Array<{
    key: string;
    label: string;
    count: number;
    href: string;
    tone: string;
    icon: React.ReactNode;
  }> = isDirectorLevel
    ? [
        {
          key: 'margin',
          label: 'وارد بانتظار التهميش',
          count: counts.awaitingMargin,
          href: '/departments/department-followup?tab=incoming_mail',
          tone: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35 hover:bg-rose-500/25',
          icon: <Mail className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'sign',
          label: 'مسودات بانتظار توقيعك',
          count: counts.awaitingDirectorSign,
          href: '/departments/department-followup?tab=outgoing_mail',
          tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 hover:bg-amber-500/25',
          icon: <PenTool className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'issue',
          label: 'جاهز لمنح رقم الصادر',
          count: counts.readyForIssuance,
          href: '/departments/admin?tab=outgoing_mail',
          tone: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25',
          icon: <Send className="w-4 h-4 shrink-0" />,
        },
      ]
    : [
        {
          key: 'branch_sign',
          label: 'مسودات بانتظار توقيعك',
          count: counts.branchDraftsForSign,
          href: `${divLinks.route}?tab=${divLinks.outgoingTab}`,
          tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 hover:bg-amber-500/25',
          icon: <PenTool className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'branch_in',
          label: 'بريد وارد قيد الإنجاز لشعبتك',
          count: counts.branchPendingIncoming,
          href: `${divLinks.route}?tab=${divLinks.incomingTab}`,
          tone: 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/35 hover:bg-indigo-500/25',
          icon: <Mail className="w-4 h-4 shrink-0" />,
        },
      ];

  const totalUrgent = items.reduce((acc, it) => acc + it.count, 0);

  return (
    <section
      aria-label="المهام العاجلة الآن"
      className="max-w-7xl mx-auto w-full px-3 sm:px-6 mb-4 sm:mb-5 relative z-10"
      dir="rtl"
    >
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white/95 dark:bg-[#0b1f17]/95 border-2 border-amber-400/40 dark:border-amber-500/30 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              المهام العاجلة الآن
            </h2>
            <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300">
              {!loaded
                ? 'جاري فحص المهام السريعة...'
                : totalUrgent > 0
                  ? `لديك ${totalUrgent} إجراء بريد يحتاج انتباهك — اضغط للدخول المباشر`
                  : 'جميع معاملات البريد العاجلة منجزة حالياً ✓'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!loaded ? (
            <span className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>جاري فحص المهام العاجلة...</span>
            </span>
          ) : totalUrgent === 0 ? (
            <span className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>لا توجد مهام عاجلة متأخرة</span>
            </span>
          ) : (
            items
              .filter((item) => item.count > 0)
              .map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  prefetch={true}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-black inline-flex items-center gap-2 transition-all ${item.tone}`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/15 font-mono text-xs font-black">
                    {item.count}
                  </span>
                  <ArrowLeft className="w-3.5 h-3.5 opacity-75" />
                </Link>
              ))
          )}
        </div>
      </div>
    </section>
  );
}
