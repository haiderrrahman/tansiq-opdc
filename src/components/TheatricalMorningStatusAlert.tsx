"use client";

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

  // تحديد الشعبة أو التشكيل التابع للمستخدم الحالي بدقة
  const userDivision = useMemo(() => {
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
  }, [effectiveUser]);

  // التحقق من الصلاحية الإدارية المركزية (مدير النظام، المبرمج، مدير القسم، معاونو المدير، أو وحدة البصمة)
  const isCentralAdmin = useMemo(() => {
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
      perms.u_fingerprint === 'edit' ||
      perms.fingerprint === 'edit' ||
      perms.admin_morning_status_all === 'view' ||
      perms.admin_morning_status_all === 'edit'
    );
  }, [effectiveUser]);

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

  // التحقق من شروط ظهور التنبيه المسرحي الساعة 8:00 صباحاً عدا الجمعة والسبت
  useEffect(() => {
    if (!user) return;

    // عدم إطلاق التنبيه التلقائي إذا كان المستخدم يتصفح داخل إحدى صفحات الشعب لتجنب إبطاء أو حجب الدخول
    if (pathname && pathname.includes('/departments/')) return;

    // 1. التحقق من يوم العمل (أحد إلى خميس - عدا الجمعة والسبت)
    const isWorkday = isOfficialWorkday();
    if (!isWorkday) return;

    // 2. التحقق من نافذة التنبيه الصباحي الإلزامي: من 7:45 إلى 8:15 صباحاً يومياً (مدة نصف ساعة)
    const isInAlertWindow = isWithinMorningAlertWindow();
    if (!isInAlertWindow) return;

    // 3. التحقق من الإغفاء / التأجيل المؤقت (Snooze)
    const snoozeKey = `opdc_morning_alert_snooze_${todayDate}`;
    const snoozedUntil = localStorage.getItem(snoozeKey);
    if (snoozedUntil && Date.now() < Number(snoozedUntil)) {
      return;
    }

    // 4. التحقق من حالة إرسال الموقف لشعبة المستخدم أو لكافة الشعب
    const targetDeptId = userDivision?.id;
    const isSubmitted = targetDeptId ? Boolean(statuses[targetDeptId]) : false;

    // إذا كان المستخدم موظفاً في شعبة: التنبيه يظهر فقط إذا لم ترسل شعبته بعد
    // إذا كان إدارة مركزية: التنبيه يظهر إذا كان هناك أي شعبة لم ترسل بعد
    const shouldTrigger = isCentralAdmin 
      ? (pendingCount > 0)
      : (targetDeptId ? !isSubmitted : false);

    if (shouldTrigger) {
      setIsOpen(true);
      try {
        soundEffects.playTheatricalChime();
      } catch (e) {}
    }
  }, [user, todayDate, statuses, userDivision, pathname, isCentralAdmin, pendingCount]);

  // الاستماع للحدث اليدوي لفتح التنبيه
  useEffect(() => {
    const handleManualOpen = () => {
      setIsOpen(true);
      try {
        soundEffects.playTheatricalChime();
      } catch (e) {}
    };
    window.addEventListener('openTheatricalMorningStatusAlert', handleManualOpen);
    return () => window.removeEventListener('openTheatricalMorningStatusAlert', handleManualOpen);
  }, []);

  const handleSnooze = (minutes: number = 30) => {
    const snoozeKey = `opdc_morning_alert_snooze_${todayDate}`;
    const snoozeTime = Date.now() + minutes * 60 * 1000;
    localStorage.setItem(snoozeKey, String(snoozeTime));
    setIsOpen(false);
  };

  const handleNavigateToDivision = (path: string) => {
    setIsOpen(false);
    router.push(`${path}?tab=morning_status`);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-300">
      <div 
        className="relative w-full max-w-2xl bg-gradient-to-b from-[#0e1628] to-[#090d18] border-2 border-amber-500/50 shadow-[0_0_60px_rgba(245,158,11,0.25)] rounded-3xl overflow-hidden text-right text-white animate-in zoom-in-95 duration-300"
        dir="rtl"
      >
        {/* شريط الإضاءة العلوي النابض */}
        <div className="h-2 w-full bg-gradient-to-r from-amber-500 via-rose-500 to-amber-500 animate-pulse" />

        {/* زر الإغلاق المؤقت */}
        <button 
          onClick={() => handleSnooze(30)}
          className="absolute top-4 left-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
          title="تذكير بعد 30 دقيقة"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6">
          {/* الترويسة والأيقونة المسرحية */}
          <div className="flex items-center gap-4 border-b border-amber-500/20 pb-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-rose-500/20 border-2 border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner shadow-amber-500/20">
              <Clock className="w-9 h-9 text-amber-400 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  ⏰ تنبيه إداري إلزامي • من 7:45 إلى 8:15 صباحاً (نصف ساعة)
                </span>
                <span className="text-[11px] font-bold text-slate-400">
                  {todayDate}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-1">
                {isCentralAdmin 
                  ? 'تنبيه الموقف الصباحي اليومي لكافة الشعب والوحدات'
                  : `تنبيه الموقف الصباحي اليومي — ${userDivision?.name || 'موقف الشعبة'}`
                }
              </h2>
            </div>
          </div>

          {/* نص التذكير الرسمي */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-100 text-sm leading-relaxed space-y-2">
            <p className="font-bold flex items-start gap-2">
              <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                {isCentralAdmin ? (
                  <>السادة مسؤولي ومخولي الشعب والوحدات المحترمون: حانت فترة التثبيت الصباحي (من 7:45 إلى 8:15 صباحاً)، يرجى التفضل بالدخول إلى خانة الموقف الصباحي لشعبتكم وتثبيت موقف الحضور والإجازات والغيابات والإيفادات لكادر الشعبة، وإرساله إلكترونياً إلى <strong>شعبة الإدارة - وحدة البصمة</strong> ليتم جمع وتدقيق الموقف الموحد للقسم.</>
                ) : (
                  <>السادة منتسبو ومسؤولو <strong>{userDivision?.name || 'الشعبة'}</strong> المحترمون: حانت فترة التثبيت الصباحي (من 7:45 إلى 8:15 صباحاً)، يرجى التفضل بالدخول وتثبيت موقف الحضور والإجازات والغيابات والإيفادات لكادر شعبتكم، وإرساله إلكترونياً إلى <strong>شعبة الإدارة - وحدة البصمة</strong> ليتم جمع وتدقيق الموقف الموحد للقسم.</>
                )}
              </span>
            </p>
          </div>

          {/* حالة الموقف للشعبة التابعة للمستخدم */}
          {userDivision && (
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-cyan-400" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">{userDivision.name}</h4>
                  <p className="text-xs text-slate-400">
                    الحالة اليوم: {statuses[userDivision.id] ? (
                      <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> تم الإرسال والاعتماد
                      </span>
                    ) : (
                      <span className="text-rose-400 font-bold inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> بانتظار الإدخال والإرسال
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <button
                onClick={() => handleNavigateToDivision(userDivision.path)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition-all"
              >
                <span>{statuses[userDivision.id] ? `عرض وتعديل موقف ${userDivision.shortName}` : `إدخال موقف ${userDivision.shortName}`}</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* شبكة مختصرة لحالة كافة الشعب والوحدات الـ 10 — تظهر للإدارة المركزية فقط */}
          {isCentralAdmin && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
                <span>حالة إرسال الشعب والوحدات لليوم:</span>
                <span className="text-amber-300 font-black">
                  {submittedCount} مكتمل • {pendingCount} متبقي
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {MORNING_STATUS_DIVISIONS.map((d) => {
                  const isSent = Boolean(statuses[d.id]);
                  return (
                    <button
                      key={d.id}
                      onClick={() => handleNavigateToDivision(d.path)}
                      className={`p-2.5 rounded-xl border text-right transition-all flex items-center justify-between gap-2 ${
                        isSent 
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20' 
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{d.shortName}</p>
                        <p className="text-[10px] opacity-75">
                          {isSent ? 'تم الاعتماد' : 'لم يُرسل بعد'}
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
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-800">
            <button
              onClick={() => handleSnooze(30)}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
            >
              تذكير بعد 30 دقيقة
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => handleSnooze(180)}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-bold transition-colors"
              >
                إغلاق التنبيه لليوم
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
