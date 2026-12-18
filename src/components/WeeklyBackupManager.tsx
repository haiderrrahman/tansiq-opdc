'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  HardDriveDownload,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Trash2,
  ShieldCheck,
  Loader2,
  Building2,
  Download,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { MORNING_STATUS_DIVISIONS } from '@/lib/morningStatus';
import { logTheatricalToBell, markNotifAsRead } from '@/lib/notificationReadState';
import { soundEffects } from '@/lib/soundEffects';
import {
  OPEN_WEEKLY_BACKUP_EVENT,
  getCurrentBackupCycle,
  isCentralBackupManager,
  isExternalAccount,
  resolveUserDivision,
  listenWeeklyBackupStatus,
  runDivisionWeeklyBackup,
  formatBytesArabic,
  formatBaghdadDateTime,
  type WeeklyBackupStatusMap,
  type BackupProgress,
  type DivisionBackupRecord,
} from '@/lib/divisionBackup';

const SNOOZE_KEY_PREFIX = 'opdc_weekly_backup_snooze_';

export default function WeeklyBackupManager() {
  const { user, profile } = useAuth() as any;
  const effectiveUser = useMemo(() => profile || user || null, [profile, user]);
  const isExternal = useMemo(() => isExternalAccount(effectiveUser), [effectiveUser]);
  const isCentral = useMemo(() => isCentralBackupManager(effectiveUser), [effectiveUser]);
  const userDivision = useMemo(() => resolveUserDivision(effectiveUser), [effectiveUser]);

  const [isOpen, setIsOpen] = useState(false);
  const [isAutoAlert, setIsAutoAlert] = useState(false);
  const [statusMap, setStatusMap] = useState<WeeklyBackupStatusMap>({});
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [cycle, setCycle] = useState(() => getCurrentBackupCycle());
  const [selectedDivId, setSelectedDivId] = useState<string>('');
  const [includeAttachments, setIncludeAttachments] = useState(true);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<BackupProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedRecord, setCompletedRecord] = useState<DivisionBackupRecord | null>(null);

  const autoTriggeredRef = useRef<string>('');

  // تحديد الشعبة الافتراضية
  useEffect(() => {
    if (!selectedDivId) {
      setSelectedDivId(userDivision?.id || (isCentral ? 'admin' : ''));
    }
  }, [userDivision, isCentral, selectedDivId]);

  // الاستماع اللحظي لحالة تنزيل النسخ الاحتياطية لجميع الشعب
  useEffect(() => {
    if (!user || isExternal) return;
    const unsub = listenWeeklyBackupStatus((map) => {
      setStatusMap(map);
      setStatusLoaded(true);
    });
    return () => unsub();
  }, [user, isExternal]);

  // تحديث الساعة/الدورة كل 60 ثانية حتى ينطلق التنبيه تلقائياً فور حلول الخميس 11:00 صباحاً
  useEffect(() => {
    if (!user || isExternal) return;
    const tick = () => setCycle(getCurrentBackupCycle());
    tick();
    const timer = window.setInterval(tick, 60 * 1000);
    const onClockSync = () => tick();
    window.addEventListener('opdc_clock_synced', onClockSync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('opdc_clock_synced', onClockSync);
    };
  }, [user, isExternal]);

  // إطلاق التنبيه الأسبوعي تلقائياً كل خميس الساعة 11:00 صباحاً بتوقيت بغداد
  useEffect(() => {
    if (!user || isExternal || !statusLoaded) return;
    if (!cycle.isDueWindowActive) return;

    const myDiv = userDivision;
    if (!myDiv && !isCentral) return;

    const doneCount = MORNING_STATUS_DIVISIONS.filter(
      (d) => statusMap[d.id]?.cycleKey === cycle.cycleKey
    ).length;
    const pendingCount = MORNING_STATUS_DIVISIONS.length - doneCount;

    const myDone = myDiv ? statusMap[myDiv.id]?.cycleKey === cycle.cycleKey : pendingCount === 0;
    const shouldRemind = myDiv ? !myDone : (isCentral && pendingCount > 0 && cycle.isThursdayAfter11);

    if (!shouldRemind) return;

    const triggerKey = `${myDiv?.id || 'central'}_${cycle.cycleKey}_${cycle.todayDate}`;
    const notifId = `weekly_backup_${myDiv?.id || 'central'}_${cycle.cycleKey}`;

    // تسجيل التبليغ في جرس الإشعارات دائماً
    logTheatricalToBell({
      id: notifId,
      title: 'موعد النسخة الاحتياطية الأسبوعية (الخميس 11:00 صباحاً)',
      body: myDiv
        ? `يرجى تنزيل النسخة الاحتياطية الخاصة بـ ${myDiv.shortName} الآن على حاسوب الشعبة، ومسح النسخة السابقة والاعتماد على هذه النسخة الجديدة.`
        : `تبقّى ${pendingCount} شعبة/وحدة لم تُنزّل النسخة الاحتياطية لهذا الأسبوع بعد.`,
      type: 'backup_theatrical',
      timestamp: Date.now(),
    });

    // عدم إعادة فتح النافذة تلقائياً إذا أُغلقت اليوم لنفس الدورة
    if (autoTriggeredRef.current === triggerKey) return;
    try {
      if (sessionStorage.getItem(`${SNOOZE_KEY_PREFIX}${triggerKey}`) === '1') return;
    } catch { /* */ }

    // على يوم الخميس بعد 11:00 صباحاً نفتح النافذة تلقائياً لجميع الشعب؛ وفي الأيام التالية (إن فاتهم) نفتحها مرة واحدة في الجلسة
    autoTriggeredRef.current = triggerKey;
    if (myDiv) setSelectedDivId(myDiv.id);
    setIsAutoAlert(true);
    setIsOpen(true);
    try {
      soundEffects.playTheatricalChime();
    } catch { /* */ }
  }, [user, isExternal, statusLoaded, cycle, userDivision, isCentral, statusMap]);

  // فتح النافذة يدوياً من زر الشريط العلوي أو من جرس الإشعارات
  useEffect(() => {
    const handleOpen = (ev: Event) => {
      if (isExternal) return;
      const custom = ev as CustomEvent<{ divisionId?: string }>;
      if (custom?.detail?.divisionId) {
        setSelectedDivId(custom.detail.divisionId);
      } else if (userDivision?.id && !selectedDivId) {
        setSelectedDivId(userDivision.id);
      }
      setErrorMsg(null);
      setIsAutoAlert(false);
      setIsOpen(true);
    };
    window.addEventListener(OPEN_WEEKLY_BACKUP_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_WEEKLY_BACKUP_EVENT, handleOpen);
  }, [isExternal, userDivision, selectedDivId]);

  const activeDivId = isCentral
    ? (selectedDivId || userDivision?.id || 'admin')
    : (userDivision?.id || '');
  const activeDiv = useMemo(
    () => MORNING_STATUS_DIVISIONS.find((d) => d.id === activeDivId),
    [activeDivId]
  );

  const lastRecord = activeDivId ? statusMap[activeDivId] : undefined;
  const isCurrentCycleDone = Boolean(lastRecord && lastRecord.cycleKey === cycle.cycleKey);

  const completedDivisionsCount = useMemo(
    () => MORNING_STATUS_DIVISIONS.filter((d) => statusMap[d.id]?.cycleKey === cycle.cycleKey).length,
    [statusMap, cycle.cycleKey]
  );

  const handleClose = () => {
    if (running) return;
    if (isAutoAlert) {
      const triggerKey = `${userDivision?.id || 'central'}_${cycle.cycleKey}_${cycle.todayDate}`;
      try {
        sessionStorage.setItem(`${SNOOZE_KEY_PREFIX}${triggerKey}`, '1');
      } catch { /* */ }
    }
    setIsOpen(false);
    setIsAutoAlert(false);
  };

  const handleStartBackup = async () => {
    if (!activeDiv || running) return;
    setRunning(true);
    setErrorMsg(null);
    setCompletedRecord(null);
    setProgress({ percent: 2, stage: 'جاري تهيئة النسخة الاحتياطية...', detail: activeDiv.name });

    try {
      const userName =
        effectiveUser?.displayName ||
        effectiveUser?.fullName ||
        effectiveUser?.name ||
        effectiveUser?.username ||
        'موظف';
      const rec = await runDivisionWeeklyBackup({
        divisionId: activeDiv.id,
        includeAttachments,
        userName: String(userName),
        userUid: String(effectiveUser?.uid || user?.uid || ''),
        previousFileName: lastRecord?.fileName,
        onProgress: (p) => setProgress(p),
      });
      setCompletedRecord(rec);
      // تحديد الإشعار كمقروء تلقائياً بعد إتمام التنزيل
      markNotifAsRead(`weekly_backup_${activeDiv.id}_${cycle.cycleKey}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ غير متوقع أثناء تجهيز النسخة الاحتياطية.');
    } finally {
      setRunning(false);
    }
  };

  if (!isOpen || !user || isExternal) return null;

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xl animate-in fade-in duration-200 overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-3xl my-auto bg-gradient-to-b from-[#0c1f16] via-[#091810] to-[#07110c] border border-emerald-500/35 shadow-[0_0_80px_rgba(16,185,129,0.2)] rounded-[2rem] overflow-hidden text-right text-white">
        {/* الشريط العلوي المتوهج */}
        <div
          className={`h-1.5 w-full ${
            isCurrentCycleDone
              ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400'
              : 'bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-400 animate-pulse'
          }`}
        />

        {/* زر الإغلاق */}
        <button
          type="button"
          onClick={handleClose}
          disabled={running}
          className="absolute top-5 left-5 p-2 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all disabled:opacity-40 cursor-pointer"
          title="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-5 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto custom-scrollbar">
          {/* الترويسة */}
          <div className="flex items-start gap-4 border-b border-white/10 pb-5 pl-10">
            <div className="relative shrink-0">
              <div
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center border shadow-lg ${
                  isCurrentCycleDone
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                }`}
              >
                <HardDriveDownload className={`w-7 h-7 sm:w-8 sm:h-8 ${!isCurrentCycleDone && 'animate-bounce'}`} />
              </div>
              {!isCurrentCycleDone && cycle.isDueWindowActive && (
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-[#091810] animate-ping" />
              )}
            </div>

            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-500/20 border border-amber-400/40 text-amber-200">
                  <Clock className="w-3.5 h-3.5" />
                  كل يوم خميس • الساعة 11:00 صباحاً
                </span>
                {isAutoAlert && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/25 border border-rose-400/40 text-rose-200 animate-pulse">
                    تبليغ أسبوعي إلزامي
                  </span>
                )}
                {isCurrentCycleDone && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تم التنزيل لهذا الأسبوع
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-white leading-tight">
                النسخة الاحتياطية الأسبوعية للشعبة
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 font-medium">
                {activeDiv ? activeDiv.name : 'اختر الشعبة المطلوبة أدناه'} •{' '}
                <span className="text-emerald-300 font-bold">دورة الخميس: {cycle.cycleKey}</span>
              </p>
            </div>
          </div>

          {/* تحذير مهم بمسح النسخة السابقة */}
          <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-l from-amber-500/15 via-amber-500/10 to-orange-500/10 p-4 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 shrink-0 mt-0.5">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs sm:text-sm leading-relaxed">
              <p className="font-black text-amber-200">
                تنبيه مهم: يرجى مسح النسخة الاحتياطية السابقة والاعتماد على هذه النسخة الجديدة
              </p>
              <p className="text-amber-100/90">
                بعد حفظ ملف النسخة الجديدة على حاسوب الشعبة، قُم بحذف الملف المضغوط الخاص بالأسبوع الماضي والاحتفاظ بهذه النسخة المحدثة فقط للحفاظ على عملكم من الضياع ومنع تراكم الملفات أو اختلاطها.
              </p>
              {lastRecord?.fileName && !completedRecord && (
                <p className="text-[11px] sm:text-xs font-bold text-amber-300 bg-black/25 rounded-lg px-2.5 py-1.5 inline-block mt-1 border border-amber-400/25">
                  النسخة السابقة المسجّلة: <span className="font-mono dir-ltr inline-block">{lastRecord.fileName}</span>
                </p>
              )}
            </div>
          </div>

          {/* اختيار الشعبة للإدارة العليا / المدير / المبرمج */}
          {isCentral && (
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="text-xs sm:text-sm font-black text-emerald-200 flex items-center gap-2 shrink-0">
                <Building2 className="w-4 h-4" />
                الشعبة / الوحدة المراد نسخها:
              </label>
              <select
                value={activeDivId}
                onChange={(e) => {
                  setSelectedDivId(e.target.value);
                  setCompletedRecord(null);
                  setErrorMsg(null);
                }}
                disabled={running}
                className="flex-1 rounded-xl bg-[#07140d] border border-emerald-500/35 px-3 py-2 text-xs sm:text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                {MORNING_STATUS_DIVISIONS.map((d) => {
                  const done = statusMap[d.id]?.cycleKey === cycle.cycleKey;
                  return (
                    <option key={d.id} value={d.id}>
                      {done ? '✅' : '⏳'} {d.name}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* حالة آخر تنزيل للشعبة المختارة */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-1">
              <span className="text-slate-400 font-bold">آخر نسخة احتياطية للشعبة:</span>
              {lastRecord ? (
                <>
                  <p className="font-black text-emerald-300 text-sm">
                    {formatBaghdadDateTime(lastRecord.downloadedAtMs)}
                  </p>
                  <p className="text-slate-300">
                    بواسطة: <span className="font-bold text-white">{lastRecord.downloadedBy}</span> •{' '}
                    {formatBytesArabic(lastRecord.fileSizeBytes)}
                  </p>
                </>
              ) : (
                <p className="font-bold text-amber-300 text-sm">لم يتم تسجيل أي تنزيل بعد</p>
              )}
            </div>
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-1">
              <span className="text-slate-400 font-bold">الموعد الأسبوعي القادم:</span>
              <p className="font-black text-cyan-300 text-sm">{cycle.nextDueLabel}</p>
              <p className="text-slate-300">التوقيت المعتمد: ساعة الخادم (بغداد)</p>
            </div>
          </div>

          {/* محتويات النسخة */}
          <div className="space-y-2">
            <p className="text-xs font-black text-slate-300">ما الذي تتضمنه النسخة الاحتياطية (ملف ZIP واحد مرتّب):</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] sm:text-xs font-bold">
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                البريد الوارد والصادر (Excel)
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                المواقف الصباحية والملاك
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100">
                <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                التبليغات واللجان والتقييمات
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100">
                <FolderArchive className="w-4 h-4 text-amber-400 shrink-0" />
                التقارير التخصصية للشعبة
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100">
                <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                ملفات PDF والمرفقات
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100">
                <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                نسخة بيانات خام (JSON)
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none text-xs sm:text-sm font-bold text-slate-200">
              <input
                type="checkbox"
                checked={includeAttachments}
                onChange={(e) => setIncludeAttachments(e.target.checked)}
                disabled={running}
                className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
              />
              تضمين جميع ملفات PDF والصور المرفقة داخل النسخة المضغوطة (موصى به)
            </label>
          </div>

          {/* شريط التقدم أثناء التجهيز */}
          {running && progress && (
            <div className="rounded-2xl bg-emerald-950/60 border border-emerald-400/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
                <span className="flex items-center gap-2 text-emerald-200">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  {progress.stage}
                </span>
                <span className="text-emerald-300 font-mono">{progress.percent}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-black/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-l from-emerald-400 to-cyan-400 transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              {progress.detail && (
                <p className="text-[11px] text-slate-300 truncate">{progress.detail}</p>
              )}
            </div>
          )}

          {/* رسالة خطأ */}
          {errorMsg && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-400/40 p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-rose-200">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
              {errorMsg}
            </div>
          )}

          {/* رسالة النجاح بعد التنزيل */}
          {completedRecord && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-200 font-black text-sm sm:text-base">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                تم تنزيل النسخة الاحتياطية بنجاح على حاسوبك!
              </div>
              <p className="text-xs text-emerald-100/90 leading-relaxed">
                اسم الملف: <span className="font-mono font-bold text-white">{completedRecord.fileName}</span> ({formatBytesArabic(completedRecord.fileSizeBytes)})
              </p>
              <div className="flex flex-wrap gap-2 text-[11px] font-bold text-emerald-100">
                <span className="px-2 py-0.5 rounded-lg bg-black/25">وارد: {completedRecord.summary.incomingMail.toLocaleString('en-US')}</span>
                <span className="px-2 py-0.5 rounded-lg bg-black/25">صادر: {completedRecord.summary.outgoingMail.toLocaleString('en-US')}</span>
                {completedRecord.summary.archiveRecords > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-black/25">فهرس الأرشيف: {completedRecord.summary.archiveRecords.toLocaleString('en-US')}</span>
                )}
                <span className="px-2 py-0.5 rounded-lg bg-black/25">مواقف صباحية: {completedRecord.summary.morningStatuses.toLocaleString('en-US')}</span>
                <span className="px-2 py-0.5 rounded-lg bg-black/25">ملاك: {completedRecord.summary.staffCount.toLocaleString('en-US')}</span>
                <span className="px-2 py-0.5 rounded-lg bg-black/25">تقارير/سجلات: {completedRecord.summary.specializedRecords.toLocaleString('en-US')}</span>
                <span className="px-2 py-0.5 rounded-lg bg-black/25">مرفقات PDF/صور: {completedRecord.summary.attachmentsSaved.toLocaleString('en-US')}</span>
              </div>
              <div className="rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-2 text-xs font-black text-amber-200 flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" />
                تذكير الآن: يرجى مسح النسخة الاحتياطية السابقة من حاسوبك والاعتماد على هذه النسخة الجديدة فقط.
              </div>
            </div>
          )}

          {/* أزرار التنزيل */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleStartBackup}
              disabled={running || !activeDiv}
              className="flex-1 flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-emerald-500/25 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري التجهيز...
                </>
              ) : (
                <>
                  <Download className="w-5 h-5" />
                  {isCurrentCycleDone ? 'إعادة تنزيل نسخة احتياطية محدثة الآن' : 'تنزيل النسخة الاحتياطية الآن (ZIP)'}
                </>
              )}
            </button>

            {!running && (
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-bold text-sm transition-all cursor-pointer"
              >
                {isAutoAlert ? 'تذكيري لاحقاً' : 'إغلاق'}
              </button>
            )}
          </div>

          {/* زر خاص بشعبة المتابعة اللوجستية لتنزيل حزمة الـ 6,216 ملف PDF التاريخية (1.3 GB) مباشرة من الخادم */}
          {activeDiv?.id === 'logistics' && (
            <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-black text-cyan-200">
                  حزمة ملفات PDF الكاملة للأرشيف الإلكتروني اللوجستي (~1.3 جيجابايت)
                </p>
                <p className="text-cyan-100/80">
                  فهرس الإكسل الكامل (6,282+ سجل) مُضمّن تلقائياً في الزر الأخضر أعلاه؛ ولتنزيل جميع ملفات الـ PDF المؤرشفة دفعة واحدة من الخادم استخدم هذا الزر:
                </p>
              </div>
              <a
                href="/api/archives/logistics/backup-bundle"
                download
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 font-black text-xs transition-all"
              >
                <FolderArchive className="w-4 h-4" />
                تنزيل حزمة PDF الكاملة
              </a>
            </div>
          )}

          {/* جدول متابعة جميع الشعب للإدارة العليا / المدير / المبرمج */}
          {isCentral && (
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-emerald-400" />
                  موقف تنزيل النسخ الاحتياطية لجميع الشعب (دورة {cycle.cycleKey})
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                  {completedDivisionsCount} / {MORNING_STATUS_DIVISIONS.length} مكتمل
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MORNING_STATUS_DIVISIONS.map((d) => {
                  const rec = statusMap[d.id];
                  const done = Boolean(rec && rec.cycleKey === cycle.cycleKey);
                  return (
                    <div
                      key={d.id}
                      onClick={() => !running && setSelectedDivId(d.id)}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-all ${
                        done
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
                          : 'bg-white/[0.02] border-white/10 text-slate-300 hover:border-amber-400/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-black truncate">{d.shortName}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {rec
                            ? `${done ? 'بواسطة' : 'آخر نسخة:'} ${rec.downloadedBy} • ${formatBaghdadDateTime(rec.downloadedAtMs)}`
                            : 'لم تُنزّل أي نسخة بعد'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-black ${
                          done
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {done ? 'تم ✓' : 'قيد الانتظار'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
