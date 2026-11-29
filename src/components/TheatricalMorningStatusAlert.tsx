"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, usePathname } from 'next/navigation';
import { soundEffects } from '@/lib/soundEffects';
import {
  getTodayDateString,
  isOfficialWorkday,
  isAfter8AM,
  isWithinMorningAlertWindow,
  MORNING_STATUS_DIVISIONS,
  listenDailyMorningStatus,
  findMorningDivision,
  isUserInDivision
} from '@/lib/morningStatus';
import { isExternalInquiryUser, isExternalEntityUser } from '@/lib/departments';
import {
  hasTheatricalShownOnce,
  markTheatricalShownOnce,
  markNotifAsRead,
  isNotifRead,
  isUserNotificationEnabled,
  NOTIF_STATE_EVENT, logTheatricalToBell } from '@/lib/notificationReadState';
import {
  Clock, BellRing, CheckCircle2, AlertTriangle, ArrowLeft,
  X, Volume2, ShieldAlert, Sparkles, Building2, ChevronRight
} from 'lucide-react';

export default function TheatricalMorningStatusAlert() {
  const { user, profile } = useAuth() as any;
  const router = useRouter();
  const pathname = usePathname();

  const [isOpen, setIsOpen] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, any>>({});
  const [soundEnabled, setSoundEnabled] = useState(true);

  const todayDate = useMemo(() => getTodayDateString(), []);
  const effectiveUser = useMemo(() => profile || user || {}, [profile, user]);

  // التنبيه والموقف الصباحي يخص حصراً شعب ووحدات قسم التنسيق والمتابعة الداخلي وليس للجهات الخارجية
  const isExternal = useMemo(() => {
    return Boolean(
      effectiveUser?.accountType === 'external' ||
      effectiveUser?.isExternalEntity === true ||
      effectiveUser?.externalEntity ||
      effectiveUser?.externalType === 'commission' ||
      effectiveUser?.externalType === 'custom' ||
      effectiveUser?.externalType === 'branch' ||
      effectiveUser?.assignedBranch ||
      isExternalInquiryUser(effectiveUser) ||
      isExternalEntityUser(effectiveUser)
    );
  }, [effectiveUser]);

  // تحديد الشعبة أو التشكيل التابع للمستخدم الحالي بدقة
  const userDivision = useMemo(() => {
    if (isExternal) return undefined;
    const fieldsToTry = [
      effectiveUser?.department,
      effectiveUser?.unit,
      effectiveUser?.workplace,
      effectiveUser?.division,
      effectiveUser?.section,
      effectiveUser?.departmentName,
    ];
    for (const f of fieldsToTry) {
      if (f) {
        const found = findMorningDivision(f);
        if (found) return found;
      }
    }

    for (const div of MORNING_STATUS_DIVISIONS) {
      if (isUserInDivision(effectiveUser, div.id)) {
        return div;
      }
    }

    return undefined;
  }, [effectiveUser, isExternal]);

  // التحقق من الصلاحية الإدارية المركزية (مدير النظام، المبرمج، مدير القسم، معاونو المدير، أو وحدة البصمة)
  const isCentralAdmin = useMemo(() => {
    if (isExternal) return false;
    const role = effectiveUser?.role || '';
    const unit = effectiveUser?.unit || '';
    const perms = (effectiveUser?.permissions && typeof effectiveUser?.permissions === 'object')
      ? effectiveUser.permissions
      : {};

    return (
      role === 'admin' ||
      effectiveUser?.isProgrammer === true ||
      role === 'department_manager' ||
      role === 'director' ||
      role === 'deputy_manager_1' ||
      role === 'deputy_manager_2' ||
      unit.includes('بصمة') ||
      isWriteLevel(perms.u_fingerprint) ||
      isWriteLevel(perms.fingerprint) ||
      perms.admin_morning_status_all === 'view' ||
      isWriteLevel(perms.admin_morning_status_all)
    );
  }, [effectiveUser, isExternal]);

  // الاستماع اللحظي لمواقف اليوم
  useEffect(() => {
    if (!user) return;
    const unsub = listenDailyMorningStatus(todayDate, (map) => {
      setStatuses(map);
    });
    return () => unsub();
  }, [user, todayDate]);

  // إحصائية سريعة لعدد الشعب التي أرسلت ولم ترسل
  const submittedCount = Object.keys(statuses).length;
  const totalDivisions = MORNING_STATUS_DIVISIONS.length;
  const pendingCount = totalDivisions - submittedCount;

  const morningNotifId = useMemo(() => `morning_status_${todayDate}`, [todayDate]);

  useEffect(() => {
    const handleStateSync = () => {
      if (isNotifRead(morningNotifId)) {
        setIsOpen(false);
      }
    };
    window.addEventListener(NOTIF_STATE_EVENT, handleStateSync);
    return () => window.removeEventListener(NOTIF_STATE_EVENT, handleStateSync);
  }, [morningNotifId]);

  const isMorningNotifEnabled = useMemo(() => {
    const divId = userDivision?.id || '';
    const keys = [
      'morning_status',
      'fp_morning_status',
      'admin_morning_status',
      'u_fingerprint',
      'fp_attendance',
      'fp_leaves',
      ...(divId ? [`${divId}_morning_status`, `${divId}_follow_up`] : []),
    ];
    return isUserNotificationEnabled(effectiveUser, keys);
  }, [effectiveUser, userDivision]);

  // التحقق من شروط ظهور التنبيه المسرحي الساعة 8:00 صباحاً عدا الجمعة والسبت (ومرة واحدة فقط وعند تفعيل الإشعار بالصلاحيات)
  useEffect(() => {
    if (!user || isExternal) return;
    if (!isMorningNotifEnabled) return;
    if (isNotifRead(morningNotifId)) return;

    // عدم إطلاق التنبيه التلقائي إذا كان المستخدم يتصفح داخل إحدى صفحات الشعب لتجنب إبطاء أو حجب الدخول
    if (pathname && pathname.includes('/departments/')) return;

    // 1. التحقق من يوم العمل (أحد إلى خميس - عدا الجمعة والسبت)
    const isWorkday = isOfficialWorkday();
    if (!isWorkday) return;

    // 2. التحقق من نافذة التنبيه الصباحي الإلزامي: من 7:45 إلى 8:15 صباحاً يومياً (مدة نصف ساعة)
    const isInAlertWindow = isWithinMorningAlertWindow();
    if (!isInAlertWindow) return;

    // 3. التحقق من حالة إرسال الموقف لشعبة المستخدم أو لكافة الشعب
    const targetDeptId = userDivision?.id;
    const isSubmitted = targetDeptId ? Boolean(statuses[targetDeptId]) : false;

    const shouldTrigger = isCentralAdmin
      ? (pendingCount > 0)
      : (targetDeptId ? !isSubmitted : false);

    if (shouldTrigger) {
      const targetUrl = isCentralAdmin
        ? '/departments/admin?tab=morning_status&mode=central'
        : (userDivision?.path ? `${userDivision.path}?tab=morning_status` : '/');
      logTheatricalToBell({
        id: String(morningNotifId),
        title: 'تذكير الموقف الصباحي',
        body: isCentralAdmin ? `عدد الشعب التي لم ترسل الموقف: ${pendingCount}` : 'لم يُرسل الموقف الصباحي لشعبتك اليوم بعد',
        type: 'morning_theatrical',
        targetUrl,
      });
    }
  }, [user, isExternal, isMorningNotifEnabled, morningNotifId, todayDate, statuses, userDivision, pathname, isCentralAdmin, pendingCount]);

  // الاستماع للحدث اليدوي لفتح التنبيه
  useEffect(() => {
    const handleManualOpen = () => {
      if (isExternal) return;
      setIsOpen(true);
      try {
        soundEffects.playTheatricalChime();
      } catch (e) { }
    };
    window.addEventListener('openTheatricalMorningStatusAlert', handleManualOpen);
    return () => window.removeEventListener('openTheatricalMorningStatusAlert', handleManualOpen);
  }, [isExternal]);

  const handleMarkRead = () => {
    markNotifAsRead(morningNotifId);
    setIsOpen(false);
  };

  const handleSnooze = () => {
    handleMarkRead();
  };

  const handleNavigateToDivision = (path: string) => {
    handleMarkRead();
    router.push(`${path}?tab=morning_status`);
  };

  if (!isOpen || isExternal) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xl animate-in fade-in duration-300">
      {/* خلفية التوهج الإشعاعي المستقبلي */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(14,165,233,0.15),rgba(255,255,255,0))] pointer-events-none" />

      <div
        className="relative w-full max-w-2xl bg-gradient-to-b from-[#0c1f16] via-[#091810] to-[#07110c] border border-cyan-500/30 dark:border-cyan-500/30 shadow-[0_0_80px_rgba(6,182,212,0.18)] rounded-[2rem] overflow-hidden text-right text-white animate-in zoom-in-95 duration-300"
        dir="rtl"
      >
        {/* الشعاع اللولبي العلوي فائق الأناقة */}
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-amber-400 to-emerald-400 animate-pulse" />

        {/* زر الإغلاق وتأكيد القراءة */}
        <button
          onClick={handleMarkRead}
          className="absolute top-5 left-5 p-2 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all cursor-pointer shadow-sm"
          title="إغلاق وتحديد كمقروء"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6">
          {/* الترويسة الرسمية فائقة الفخامة */}
          <div className="flex items-start sm:items-center gap-4 border-b border-white/10 pb-6">
            <div className="relative">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500/20 via-slate-800 to-amber-500/20 border border-cyan-500/40 flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/10">
                <Clock className="w-8 h-8 text-cyan-400 animate-pulse" />
              </div>
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-900 animate-ping" />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-900" />
            </div>

            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 rounded-full text-[11px] font-black bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border border-amber-500/40 shadow-sm flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>نافذة الموقف الصباحي الإلزامي: 7:45 — 8:15 صباحاً (نصف ساعة)</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/5 border border-white/10 text-slate-400">
                  {todayDate}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-snug">
                {isCentralAdmin
                  ? 'منظومة الموقف الصباحي الموحد — قسم التنسيق والمتابعة المركزي'
                  : `تنبيه الموقف الصباحي اليومي — ${userDivision?.name || 'موقف الشعبة'}`
                }
              </h2>
            </div>
          </div>

          {/* الرسالة الإدارية بأسلوب البطاقة التنفيذية الشفافة */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-cyan-950/30 via-slate-900/60 to-slate-900/40 border border-cyan-500/20 text-slate-200 text-xs sm:text-sm leading-relaxed space-y-2 backdrop-blur-sm">
            <p className="font-semibold flex items-start gap-2.5">
              <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                {isCentralAdmin ? (
                  <>السادة مسؤولو ومخولو الشعب والتشكيلات المحترمون: حانت فترة التثبيت الصباحي المعتمدة (من 7:45 إلى 8:15 صباحاً)، يرجى سرعة تثبيت موقف الحضور والإجازات والغيابات والإيفادات لشعبتكم، وإرساله فوراً إلى <strong>شعبة الإدارة - وحدة البصمة</strong> لتدقيق واعتماد الموقف الموحد للقسم.</>
                ) : (
                  <>السادة منتسبو ومسؤولو <strong>{userDivision?.name || 'التشكيل'}</strong> المحترمون: حانت فترة التثبيت الصباحي المعتمدة (من 7:45 إلى 8:15 صباحاً)، يرجى التفضل بالدخول وتثبيت موقف الحضور والإجازات والغيابات لكادر شعبتكم، وإرساله إلكترونياً إلى <strong>شعبة الإدارة - وحدة البصمة</strong> لإغلاق واعتماد الموقف الصباحي اليومي.</>
                )}
              </span>
            </p>
          </div>

          {/* بطاقة الشعبة التابعة للمستخدم */}
          {userDivision && (
            <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900/90 via-slate-900/70 to-slate-800/80 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-inner">
              <div className="flex items-center gap-3.5 w-full sm:w-auto">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0 shadow-sm">
                  <Building2 className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-base font-black text-white">{userDivision.name}</h4>
                  <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <span>حالة الموقف اليوم:</span>
                    {statuses[userDivision.id] ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> معتمد ومُرسل
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40 inline-flex items-center gap-1 animate-pulse">
                        <AlertTriangle className="w-3.5 h-3.5" /> بانتظار الإدخال والإرسال
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleNavigateToDivision(userDivision.path)}
                className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 hover:shadow-amber-500/40 transition-all cursor-pointer transform hover:-translate-y-0.5"
              >
                <span>{statuses[userDivision.id] ? `عرض وتعديل موقف ${userDivision.shortName}` : `إدخال موقف ${userDivision.shortName} الآن`}</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* شبكة مختصرة لحالة كافة الشعب والوحدات — تظهر للإدارة المركزية */}
          {isCentralAdmin && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  <span>متابعة إرسال الشعب والوحدات لليوم:</span>
                </span>
                <span className="text-cyan-300 font-mono font-black">
                  {submittedCount} مكتمل • {pendingCount} متبقي
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                {MORNING_STATUS_DIVISIONS.map((d) => {
                  const isSent = Boolean(statuses[d.id]);
                  return (
                    <button
                      key={d.id}
                      onClick={() => handleNavigateToDivision(d.path)}
                      className={`p-3 rounded-2xl border text-right transition-all flex items-center justify-between gap-2.5 cursor-pointer ${isSent
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/20'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-200 hover:bg-rose-500/20'
                        }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black truncate text-white">{d.name}</p>
                        <p className="text-[10px] opacity-80 mt-0.5">
                          {isSent ? 'تم الإرسال والاعتماد' : 'بانتظار الإرسال'}
                        </p>
                      </div>
                      {isSent ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 animate-pulse" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* أزرار الإجراءات السفلية */}
          <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-5 border-t border-white/10">
            <button
              onClick={handleMarkRead}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/40 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تم قراءتها</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
