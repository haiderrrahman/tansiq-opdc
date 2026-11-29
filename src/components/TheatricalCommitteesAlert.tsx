"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import React, { useEffect, useState, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { loadCommitteesForNotif } from '@/lib/committeesNotifFeed';
import { useAuth } from '@/modules/auth/AuthContext';
import { soundEffects } from '@/lib/soundEffects';
import {
  ShieldAlert,
  Clock,
  Users,
  FileText,
  X,
  Printer,
  Copy,
  Check,
  Sparkles,
  AlertTriangle,
  Building,
  ArrowRight,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { normalizeDepartmentName, isSameDepartment, isExecutiveMarginRole } from '@/lib/departments';
const loadSeedCommittees = (): Promise<any[]> => import('@/data/committees_2026_seed.json').then((m: any) => (m.default || m) as any[]).catch(() => []);
import { CommitteeItem } from '@/lib/committeesReports';
import {
  hasTheatricalShownOnce,
  markTheatricalShownOnce,
  markNotifAsRead,
  isNotifRead,
  NOTIF_STATE_EVENT, logTheatricalToBell } from '@/lib/notificationReadState';

const normalizeStatus = (status: any) => {
  const s = String(status || '').trim();
  if (s.includes('منجز') || s.includes('مكتمل')) return 'منجز';
  if (s.includes('متأخر') || s.includes('متاخر')) return 'متأخر';
  if (s.includes('ملغاة') || s.includes('ملغاه')) return 'ملغاة';
  return 'مستمر';
};

// حساب الأيام المنقضية منذ تاريخ معين
function getDaysPassed(dateStr?: string): number {
  if (!dateStr) return 15; // افتراضي إذا لم يوجد تاريخ
  try {
    // التعامل مع صيغ التواريخ العراقية مثل 4/1/2026 أو 2026-01-04
    let parts: number[] = [];
    if (dateStr.includes('/')) {
      const p = dateStr.split('/').map(Number);
      if (p.length === 3) {
        // D/M/YYYY
        parts = [p[2], p[1] - 1, p[0]];
      }
    } else if (dateStr.includes('-')) {
      const p = dateStr.split('-').map(Number);
      if (p.length === 3) {
        // YYYY-MM-DD
        parts = [p[0], p[1] - 1, p[2]];
      }
    }
    if (parts.length === 3) {
      const targetDate = new Date(parts[0], parts[1], parts[2]);
      const diffMs = Date.now() - targetDate.getTime();
      const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      return days > 0 ? days : 0;
    }
  } catch {}
  return 15;
}

export default function TheatricalCommitteesAlert() {
  const { user, profile } = useAuth() as any;
  const router = useRouter();

  const [committees, setCommittees] = useState<CommitteeItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCommitteeForLetter, setSelectedCommitteeForLetter] = useState<CommitteeItem | null>(null);
  const [copiedSuccess, setCopiedSuccess] = useState(false);
  const [expandedList, setExpandedList] = useState(false);

  const currentRole = profile?.role || user?.role || '';
  const currentDept = normalizeDepartmentName(profile?.department || user?.department || '');
  // التحقق الصارم من الصلاحيات:
  // تنبيه دوري خاص حصراً بموظفي شعبة المتابعة اللوجستية، ولا يظهر لمدير القسم أو الإدارة العليا نهائياً،
  // ويشترط أن يتم تفعيل الإشعار صراحة له من إدارة الصلاحيات والمستخدمين
  const isAuthorized = useMemo(() => {
    if (!user) return false;

    // استثناء مدير القسم، الإدارة العليا، وكلاء القسم من ظهور تنبيه متابعة اللجان نهائياً
    if (
      ['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || 
      isExecutiveMarginRole(currentRole)
    ) {
      return false;
    }

    const perms = profile?.permissions || user?.permissions || {};
    const notifs = profile?.notifications || user?.notifications || {};

    // التحقق الصارم من تفعيل جرس الإشعار صراحةً في الصلاحيات (حتى للأدمن والمبرمج)
    const isNotificationEnabled = Boolean(
      notifs['committees'] === true || notifs['committees'] === 'true' ||
      notifs['committees_alert'] === true || notifs['committees_alert'] === 'true' ||
      notifs['u_investigative_committees'] === true || notifs['u_investigative_committees'] === 'true' ||
      notifs['logistics_follow_up'] === true || notifs['logistics_follow_up'] === 'true'
    );

    // إذا لم يكن الإشعار مفعلاً صراحة في الصلاحيات للمستخدم فلا يظهر التنبيه
    if (!isNotificationEnabled) {
      return false;
    }

    // خاص بموظفي شعبة المتابعة اللوجستية أو من يملك صلاحية اللجان (مع شرط تفعيل الجرس أعلاه)
    const isLogisticsStaff = isSameDepartment(currentDept, 'شعبة المتابعة اللوجستية') || isSameDepartment(currentDept, 'اللوجستية');
    const hasCommitteesAccess = perms['committees'] === 'view' || isWriteLevel(perms['committees']) || perms['committees'] === 'delete' || perms['committees'] === true;

    if (profile?.isProgrammer === true || currentRole === 'admin' || currentRole === 'programmer') {
      return true;
    }

    return (isLogisticsStaff || hasCommitteesAccess) && hasCommitteesAccess;
  }, [user, currentRole, currentDept, profile?.permissions, user?.permissions, profile?.notifications, user?.notifications, profile?.isProgrammer]);

  // استماع لبيانات اللجان من Firestore مع fallback إلى seedCommitteesRaw
  useEffect(() => {
    if (!isAuthorized) return;

    let cancelled = false;
    loadCommitteesForNotif()
      .then((items) => {
        if (cancelled) return;
        if (items.length) setCommittees(items as CommitteeItem[]);
        else loadSeedCommittees().then((seed) => { if (!cancelled) setCommittees(seed as CommitteeItem[]); });
      })
      .catch(() => {
        loadSeedCommittees().then((seed) => { if (!cancelled) setCommittees(seed as CommitteeItem[]); });
      });

    return () => { cancelled = true; };
  }, [isAuthorized]);

  // تصفية اللجان قيد الإنجاز والغير مكتملة
  const incompleteCommittees = useMemo(() => {
    return committees.filter((c) => {
      const s = normalizeStatus(c.status || c.statusRaw);
      return s !== 'منجز' && s !== 'ملغاة';
    });
  }, [committees]);

  const currentCycleNotifId = useMemo(() => {
    const today = new Date();
    const day = today.getDate();
    const cycleNumber = Math.floor((day - 1) / 10) + 1;
    return `comm_10day_${today.getFullYear()}_${today.getMonth() + 1}_cycle_${cycleNumber}`;
  }, []);

  useEffect(() => {
    const handleStateSync = () => {
      if (isNotifRead(currentCycleNotifId)) {
        setIsOpen(false);
      }
    };
    window.addEventListener(NOTIF_STATE_EVENT, handleStateSync);
    return () => window.removeEventListener(NOTIF_STATE_EVENT, handleStateSync);
  }, [currentCycleNotifId]);

  // إطلاق الإشعار المسرحي تلقائياً لمرة واحدة فقط عند وجود لجان غير مكتملة ولم يُقرأ أو يظهر سابقاً
  useEffect(() => {
    if (!isAuthorized) return;
    if (incompleteCommittees.length === 0) return;

    if (typeof window !== 'undefined') {
      if (!isNotifRead(currentCycleNotifId)) {
        const timer = setTimeout(() => {
          logTheatricalToBell({ id: String(currentCycleNotifId), title: 'متابعة اللجان غير المنجزة', body: `عدد اللجان قيد الإنجاز أو المتأخرة: ${incompleteCommittees.length}`, type: 'committees_theatrical', targetUrl: '/departments/logistics?tab=committees' });
          // لا نافذة كاملة: يذهب للجرس ويظهر منبثقاً صغيراً مرة واحدة
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthorized, incompleteCommittees.length, currentCycleNotifId]);

  // السماح بفتح الإشعار يدوياً عبر CustomEvent من أي مكان في النظام للمخولين فقط
  useEffect(() => {
    if (!isAuthorized) return;
    const handleOpenManual = () => {
      setIsOpen(true);
      soundEffects.playTheatricalChime();
    };
    window.addEventListener('openTheatricalCommitteesAlert', handleOpenManual);
    return () => window.removeEventListener('openTheatricalCommitteesAlert', handleOpenManual);
  }, [isAuthorized]);

  const handleDismiss = () => {
    markNotifAsRead([currentCycleNotifId, `comm_10day_seed_${new Date().getMonth() + 1}`]);
    setIsOpen(false);
  };

  const handleGoToCommittees = () => {
    handleDismiss();
    router.push('/departments/logistics?tab=committees&smartCategory=uncompleted');
  };

  // توليد نص كتاب المخاطبة الرسمي لرئيس اللجنة (كل 10 أيام)
  const generateOfficialLetterText = (item: CommitteeItem) => {
    const headName = item.headName || (item.headAndMembers ? item.headAndMembers.split('/')[0] : 'المحترم');
    const orderInfo = item.adminOrderNumberAndDate || (item.adminOrderNumber ? `المرقم (${item.adminOrderNumber})` : 'الصادر بحق تشكيل لجنتكم');
    const workplace = item.workplace || 'مقر عمله';
    const subject = item.subject || item.name || 'أعمال وموضوع اللجنة';

    return `وزارة النفط
شركة توزيع المنتجات النفطية
قسم التنسيق والمتابعة المركزي
شعبة المتابعة اللوجستية / وحدة اللجان

العدد: م.ل /                    
التاريخ:    /    / 2026

إلى / السيد رئيس اللجنة المحترم (${headName} / ${workplace})
م / متابعة دورية لأعمال اللجنة (كل 10 أيام)

تحية طيبة...
إشارةً إلى الأمر الإداري الخاص بتشكيل لجنتكم الموقرة ${orderInfo}، وموضوعها:
(${subject}).

بالنظر لمرور مدة (10 أيام) على متابعة أعمال اللجنة دون استكمال الإجراءات وحسم الموضوع، ولمقتضيات العمل الرقابي وضرورة الالتزام بالتوقيتات المحددة في إنجاز اللجان التحقيقية والدائمية؛
يرجى التفضل ببيان الموقف النهائي لما توصلت إليه أعمال لجنتكم، وموافاتنا بتقرير الإنجاز النهائي أو الأسباب والمعوقات الموجبة لتأخير الحسم بالسرعة الممكنة ليتسنى لنا عرض الموقف أمام أنظار الإدارة العليا لاتخاذ التوجيه اللازم أصولياً.

شاكرين تعاونكم... مع التقدير.



مسؤول وحدة اللجان التحقيقية
شعبة المتابعة اللوجستية
قسم التنسيق والمتابعة المركزي`;
  };

  const handleCopyLetter = (item: CommitteeItem) => {
    const text = generateOfficialLetterText(item);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedSuccess(true);
      setTimeout(() => setCopiedSuccess(false), 2500);
    }
  };

  const handlePrintLetter = (item: CommitteeItem) => {
    const text = generateOfficialLetterText(item).replace(/\n/g, '<br/>');
    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>كتاب مخاطبة رئيس اللجنة</title>
  <style>
    @page { size: A4 portrait; margin: 20mm; }
    body { direction: rtl; font-family: 'Traditional Arabic', 'Arial', sans-serif; font-size: 16px; line-height: 1.8; color: #000; padding: 20px; }
    .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 15px; margin-bottom: 25px; font-weight: bold; }
    .header h2 { margin: 0; font-size: 20px; }
    .header h3 { margin: 5px 0; font-size: 17px; }
    .content { white-space: normal; text-align: justify; font-size: 16px; }
  </style>
</head>
<body>
  <div class="content">${text}</div>
  <script>
    window.onload = function() { window.print(); window.close(); };
  </script>
</body>
</html>`;
    const w = window.open('', '_blank', 'width=800,height=900');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    }
  };

  if (!isAuthorized || !isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-300">
        <div className="relative w-full max-w-3xl bg-gradient-to-b from-slate-950 via-[#0c2016] to-[#060f0b] border-2 border-amber-500/70 rounded-[2.5rem] shadow-[0_0_70px_rgba(245,158,11,0.35)] overflow-hidden p-5 sm:p-8 animate-in zoom-in-95 duration-300 max-h-[92vh] flex flex-col">
          {/* خلفيات جمالية نيونية مشعة */}
          <div className="absolute top-0 right-0 -mr-24 -mt-24 w-72 h-72 bg-amber-500/20 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-0 left-0 -ml-24 -mb-24 w-72 h-72 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none"></div>

          {/* زر الإغلاق / التأجيل */}
          <button
            onClick={handleDismiss}
            className="absolute top-5 left-5 p-2 rounded-2xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 transition-colors z-20"
            title="تأجيل الإشعار لهذه الجلسة"
          >
            <X className="w-5 h-5" />
          </button>

          {/* رأس الإشعار المسرحي الفاخر */}
          <div className="flex items-start gap-4 mb-5 flex-shrink-0">
            <div className="relative">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-gradient-to-tr from-amber-600 via-orange-600 to-amber-500 flex items-center justify-center shadow-xl shadow-amber-500/40 border-2 border-amber-400/50">
                <ShieldAlert className="w-9 h-9 sm:w-11 sm:h-11 text-white animate-pulse" />
              </div>
              <div className="absolute -bottom-1 -right-1 p-1.5 bg-cyan-500 rounded-xl text-white shadow-md animate-bounce">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="flex-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border mb-2 bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                <span>🎭 إشعار مسرحي ملزم | وحدة اللجان - شعبة المتابعة اللوجستية</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                تنبيه دوري (كل 10 أيام): وجوب مخاطبة رؤساء اللجان غير المكتملة
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                تنفيذاً للضوابط الرقابية لشعبة المتابعة اللوجستية، يتوجب على كوادر وحدة اللجان مخاطبة ومتابعة رئيس كل لجنة
                قيد الإنجاز أو متأخرة <span className="text-amber-400 font-black">كل 10 أيام</span> لاستبيان موقف الإنجاز أو معوقات الحسم.
              </p>
            </div>
          </div>

          {/* إحصائيات سريعة للجان غير المكتملة */}
          <div className="grid grid-cols-3 gap-3 mb-4 flex-shrink-0">
            <div className="bg-amber-950/40 border border-amber-500/30 rounded-2xl p-3 text-center">
              <div className="text-[11px] font-bold text-amber-200">اللجان قيد الإنجاز</div>
              <div className="text-2xl sm:text-3xl font-black text-amber-400 mt-0.5">{incompleteCommittees.length}</div>
              <div className="text-[10px] text-amber-300/70 font-bold">غير مكتملة</div>
            </div>
            <div className="bg-cyan-950/40 border border-cyan-500/30 rounded-2xl p-3 text-center">
              <div className="text-[11px] font-bold text-cyan-200">دورة المتابعة</div>
              <div className="text-xl sm:text-2xl font-black text-cyan-400 mt-1">كل 10 أيام</div>
              <div className="text-[10px] text-cyan-300/70 font-bold">مخاطبة دورية ملزمة</div>
            </div>
            <div className="bg-rose-950/40 border border-rose-500/30 rounded-2xl p-3 text-center">
              <div className="text-[11px] font-bold text-rose-200">الإجراء المطلوب</div>
              <div className="text-xl sm:text-2xl font-black text-rose-400 mt-1">مخاطبة فورية</div>
              <div className="text-[10px] text-rose-300/70 font-bold">لرئيس كل لجنة</div>
            </div>
          </div>

          {/* قائمة مصغرة باللجان التي تستوجب المخاطبة */}
          <div className="overflow-y-auto custom-scrollbar flex-1 mb-4 space-y-2.5 bg-slate-900/60 p-3 sm:p-4 rounded-2xl border border-slate-800">
            <div className="flex items-center justify-between text-xs font-black text-slate-300 pb-2 border-b border-slate-800">
              <span className="flex items-center gap-1.5 text-amber-400">
                <Clock className="w-4 h-4" />
                أبرز اللجان المستمرة التي تجاوزت 10 أيام بانتظار الإنجاز:
              </span>
              <span className="text-[11px] text-slate-400 font-normal">عرض ({Math.min(incompleteCommittees.length, expandedList ? incompleteCommittees.length : 4)}) من {incompleteCommittees.length}</span>
            </div>

            {incompleteCommittees.slice(0, expandedList ? incompleteCommittees.length : 4).map((c, idx) => {
              const headName = c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0] : 'غير محدد');
              const days = getDaysPassed(c.adminOrderDate);
              return (
                <div
                  key={c.id || idx}
                  className="bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 hover:border-amber-500/40 rounded-xl p-3 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold text-[10px]">
                        ت {c.seq || idx + 1}
                      </span>
                      <h4 className="font-black text-white line-clamp-1">{c.name || c.subject || 'لجنة بدون عنوان'}</h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-400 text-[11px]">
                      <span className="flex items-center gap-1 text-slate-300">
                        <Users className="w-3.5 h-3.5 text-cyan-400" />
                        رئيس اللجنة: <b className="text-white">{headName}</b>
                      </span>
                      <span className="flex items-center gap-1">
                        <Building className="w-3.5 h-3.5 text-slate-400" />
                        {c.workplace || 'الفرع/الهيأة'}
                      </span>
                      <span className="text-amber-400 font-bold">
                        أمر التشكيل: {c.adminOrderNumberAndDate || c.adminOrderNumber || '-'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      onClick={() => setSelectedCommitteeForLetter(c)}
                      className="px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 font-black text-xs flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
                      title="توليد كتاب مخاطبة رسمي لرئيس اللجنة"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>كتاب مخاطبة</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {incompleteCommittees.length > 4 && (
              <button
                onClick={() => setExpandedList(!expandedList)}
                className="w-full py-2 text-center text-xs font-bold text-amber-400 hover:text-amber-300 transition-colors flex items-center justify-center gap-1"
              >
                {expandedList ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>طي القائمة المصغرة</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span>عرض باقي اللجان قيد الإنجاز ({incompleteCommittees.length - 4}) إضافية</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* الأزرار التفاعلية المسرحية */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800 flex-shrink-0">
            <button
              onClick={handleDismiss}
              className="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-lg shadow-emerald-600/20 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>تم قراءتها</span>
            </button>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                onClick={handleGoToCommittees}
                className="w-full sm:w-auto px-6 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <span>الانتقال لموقف اللجان وقيد الإنجاز</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* نافذة معاينة كتاب مخاطبة رئيس اللجنة المخصص */}
      {selectedCommitteeForLetter && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
              <div className="flex items-center gap-2 text-cyan-400 font-black text-sm">
                <FileText className="w-5 h-5" />
                <span>نموذج كتاب مخاطبة رئيس اللجنة (دوري كل 10 أيام)</span>
              </div>
              <button
                onClick={() => setSelectedCommitteeForLetter(null)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar bg-slate-950/70 p-4 rounded-2xl border border-slate-800/80 text-xs sm:text-sm font-mono text-slate-200 whitespace-pre-wrap leading-relaxed select-all">
              {generateOfficialLetterText(selectedCommitteeForLetter)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800 mt-4">
              <span className="text-[11px] text-slate-400">
                جاهز للطباعة أو النسخ الفوري للتوجيه الرسمي
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopyLetter(selectedCommitteeForLetter)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  {copiedSuccess ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedSuccess ? 'تم النسخ بنجاح' : 'نسخ النص'}</span>
                </button>
                <button
                  onClick={() => handlePrintLetter(selectedCommitteeForLetter)}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-cyan-600/30"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة رسمية</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
