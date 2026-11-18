'use client';

/**
 * تحية بداية ونهاية الدوام (الأحد–الخميس، 7:00 صباحاً – 1:30 ظهراً بتوقيت بغداد حسب ساعة الخادم):
 *  - أول فتح للنظام خلال الدوام: «أهلاً وسهلاً — ابتدأ الدوام» برسالة تحفيزية تتغير يومياً.
 *  - عند 1:30 والنظام مفتوح: «مع السلامة — انتهى الدوام» (والنظام يبقى يعمل).
 *  - فتح النظام بعد انتهاء الدوام: شكر على العمل الإضافي.
 * كل تحية تظهر مرة واحدة باليوم لكل مستخدم على الجهاز، وتُغلق تلقائياً.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Sun, Heart, Moon, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { nowMs, syncServerClock, baghdadDateString } from '@/lib/serverClock';
import { soundEffects } from '@/lib/soundEffects';

const START_MIN = 7 * 60;          // 7:00
const END_MIN = 13 * 60 + 30;      // 1:30 ظهراً
const WORK_DAYS = [0, 1, 2, 3, 4]; // الأحد → الخميس

type Kind = 'start' | 'end' | 'after';

const START_LINES = [
  'كل يوم جديد فرصة لإنجاز يُحسب لك. نتمنى لك دواماً موفقاً.',
  'بدايتك المنظمة اليوم هي نصف الإنجاز. أرسل موقفك مبكراً وابدأ بخطوة واثقة.',
  'عملك اليوم يصنع فرقاً في خدمة المواطنين وتوزيع المنتجات النفطية. بالتوفيق.',
  'الدقة في البيانات أمانة، والالتزام بالوقت احترام. نتمنى لك يوماً مثمراً.',
  'ابدأ بالأهم، وأنجز خطوة بخطوة. فريقك يعتمد عليك.',
  'صباح مليء بالنشاط والعطاء. لنجعل اليوم أفضل من الأمس.',
  'النجاح مجموع جهود صغيرة تتكرر كل يوم. أهلاً بك في يوم عمل جديد.',
  'روح الفريق تبدأ بابتسامة وتحية. نتمنى لك دواماً سعيداً.',
  'إنجازك اليوم سيُرى أثره غداً. ابدأ بثقة.',
  'التنظيم يختصر الوقت، والمتابعة تصنع النتائج. بالتوفيق في مهامك.',
  'كل موقف تُدخله بدقة يساعد القرار الصحيح. شكراً لالتزامك.',
  'يوم جديد، همة جديدة. أهلاً بك بين زملائك.',
];

const END_LINES = [
  'شكراً لجهودك اليوم. عُد إلى بيتك بسلامة، ونلقاك غداً بهمة جديدة.',
  'انتهى دوام اليوم، وإنجازك محفوظ. استرح جيداً فأنت تستحق.',
  'يوم آخر من العطاء اكتمل. شكراً لالتزامك، ومع السلامة.',
  'العمل المنظّم اليوم راحة للغد. نتمنى لك مساءً هادئاً.',
  'كل الشكر على ما قدمته اليوم. نلقاك على خير.',
  'أنهيت يومك بنجاح. لا تنسَ أن تحفظ عملك قبل المغادرة. مع السلامة.',
  'تعبك اليوم جزء من نجاح القسم. استمتع بوقتك مع عائلتك.',
  'الإنجاز الحقيقي أن تغادر وأنت راضٍ عن عملك. مع السلامة.',
];

const AFTER_LINES = [
  'انتهى الدوام الرسمي، ونقدّر تفانيك بالعمل الإضافي. النظام يعمل كالمعتاد.',
  'شكراً لعطائك خارج أوقات الدوام. تأكد من حفظ عملك، ولا تُجهد نفسك.',
  'العمل بعد الدوام يدل على الإخلاص. كل التقدير لجهودك.',
];

function baghdadParts(ms: number) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Baghdad', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    const days: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const h = Number(get('hour')) % 24;
    return { dow: days[get('weekday')] ?? new Date(ms).getDay(), minutes: h * 60 + Number(get('minute')) };
  } catch {
    const d = new Date(ms + 3 * 3600000);
    return { dow: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
}

function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return list[h % list.length];
}

const seenKey = (uid: string, date: string, kind: Kind) => `opdc_workday_greet_${uid}_${date}_${kind === 'after' ? 'end' : kind}`;
const wasSeen = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const markSeen = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* */ } };

export default function WorkdayGreeting({ preview }: { preview?: Kind } = {}) {
  const { user, profile } = useAuth() as any;
  const [kind, setKind] = useState<Kind | null>(preview || null);
  const [leaving, setLeaving] = useState(false);
  const uid = String(user?.uid || '');
  const firstName = String(profile?.name || user?.name || user?.displayName || '').trim().split(/\s+/)[0] || '';

  useEffect(() => {
    if (!uid || preview) return;
    let alive = true;
    const evaluate = () => {
      if (!alive) return;
      const ms = nowMs();
      const { dow, minutes } = baghdadParts(ms);
      if (!WORK_DAYS.includes(dow)) return;
      const date = baghdadDateString(ms);
      let k: Kind | null = null;
      if (minutes >= START_MIN && minutes < END_MIN) k = 'start';
      else if (minutes >= END_MIN && minutes < END_MIN + 2) k = 'end';     // لحظة انتهاء الدوام والنظام مفتوح
      else if (minutes >= END_MIN + 2 && minutes < 23 * 60) k = 'after';    // فتح النظام بعد الدوام
      if (!k) return;
      const key = seenKey(uid, date, k);
      if (wasSeen(key)) return;
      markSeen(key);
      setLeaving(false);
      setKind(k);
      try { soundEffects.playTheatricalChime(); } catch { /* */ }
    };
    syncServerClock().catch(() => {}).finally(() => setTimeout(evaluate, 1500));
    const timer = setInterval(evaluate, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [uid]);

  const close = () => {
    setLeaving(true);
    setTimeout(() => setKind(null), 450);
  };

  useEffect(() => {
    if (!kind || preview) return;
    const t = setTimeout(close, kind === 'start' ? 11000 : 12000);
    return () => clearTimeout(t);
  }, [kind]);

  const content = useMemo(() => {
    const date = baghdadDateString();
    const dayName = (() => {
      try { return new Intl.DateTimeFormat('ar-IQ', { timeZone: 'Asia/Baghdad', weekday: 'long' }).format(new Date(nowMs())); } catch { return ''; }
    })();
    if (kind === 'start') {
      return {
        Icon: Sun,
        badge: 'ابتدأ الدوام الرسمي',
        title: `أهلاً وسهلاً${firstName ? ` ${firstName}` : ''}`,
        line: pick(START_LINES, `${date}_${uid}`),
        sub: `${dayName} — الدوام من 7:00 صباحاً حتى 1:30 ظهراً`,
        button: 'لنبدأ العمل',
        grad: 'from-amber-400 via-orange-500 to-rose-500',
        glow: 'shadow-[0_0_120px_rgba(251,191,36,0.45)]',
      };
    }
    if (kind === 'end') {
      return {
        Icon: Heart,
        badge: 'انتهى الدوام اليوم',
        title: `مع السلامة${firstName ? ` ${firstName}` : ''}`,
        line: pick(END_LINES, `${date}_${uid}`),
        sub: 'النظام يبقى متاحاً لمن يكمل عمله.',
        button: 'متابعة العمل',
        grad: 'from-indigo-500 via-purple-600 to-rose-500',
        glow: 'shadow-[0_0_120px_rgba(139,92,246,0.45)]',
      };
    }
    return {
      Icon: Moon,
      badge: 'خارج الدوام الرسمي',
      title: `مساء الخير${firstName ? ` ${firstName}` : ''}`,
      line: pick(AFTER_LINES, `${date}_${uid}`),
      sub: 'الدوام الرسمي من الأحد إلى الخميس، 7:00 صباحاً – 1:30 ظهراً.',
      button: 'متابعة العمل',
      grad: 'from-slate-600 via-indigo-700 to-sky-600',
      glow: 'shadow-[0_0_120px_rgba(56,189,248,0.35)]',
    };
  }, [kind, firstName, uid]);

  if (!kind) return null;
  const { Icon } = content;

  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md transition-opacity duration-500 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      onClick={close}
    >
      <style>{`
        @keyframes wg-rise { from { transform: translateY(40px) scale(.94); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes wg-spin { from { transform: rotate(0) } to { transform: rotate(360deg) } }
        @keyframes wg-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-8px) } }
        @keyframes wg-curtain { from { transform: scaleX(1) } to { transform: scaleX(0) } }
        @keyframes wg-shine { 0% { background-position: -200% 0 } 100% { background-position: 200% 0 } }
        @keyframes wg-bar { from { width: 100% } to { width: 0% } }
      `}</style>

      {/* ستارة المسرح */}
      <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-rose-900 to-rose-700 origin-right" style={{ animation: 'wg-curtain .9s cubic-bezier(.7,0,.3,1) forwards' }} />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-rose-900 to-rose-700 origin-left" style={{ animation: 'wg-curtain .9s cubic-bezier(.7,0,.3,1) forwards' }} />

      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-xl overflow-hidden rounded-[2rem] bg-white dark:bg-[#07140e] border border-white/20 ${content.glow}`}
        style={{ animation: 'wg-rise .8s .35s cubic-bezier(.2,.8,.2,1) both' }}
      >
        <div className={`h-2 bg-gradient-to-l ${content.grad}`} />
        <button onClick={close} className="absolute top-4 left-4 w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white" aria-label="إغلاق">
          <X className="w-4 h-4" />
        </button>

        <div className="px-7 pt-8 pb-7 text-center">
          <div className="relative mx-auto mb-5 w-24 h-24" style={{ animation: 'wg-float 3s ease-in-out infinite' }}>
            <div className={`absolute inset-0 rounded-full bg-gradient-to-br ${content.grad} opacity-30 blur-xl`} />
            <div className={`absolute inset-0 rounded-full bg-gradient-to-br ${content.grad} opacity-60`} style={{ animation: 'wg-spin 12s linear infinite', maskImage: 'radial-gradient(circle, transparent 58%, black 60%)', WebkitMaskImage: 'radial-gradient(circle, transparent 58%, black 60%)' }} />
            <div className={`relative w-full h-full rounded-full bg-gradient-to-br ${content.grad} flex items-center justify-center`}>
              <Icon className="w-11 h-11 text-white drop-shadow" />
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-xs font-black text-slate-600 dark:text-slate-300 mb-3">
            <Sparkles className="w-3.5 h-3.5" /> {content.badge}
          </div>

          <h2
            className={`text-3xl sm:text-4xl font-black bg-gradient-to-l ${content.grad} bg-clip-text text-transparent mb-4`}
            style={{ backgroundSize: '200% 100%', animation: 'wg-shine 4s linear infinite' }}
          >
            {content.title}
          </h2>
          <p className="text-base sm:text-lg font-bold text-slate-700 dark:text-slate-200 leading-relaxed mb-3">{content.line}</p>
          <p className="text-xs font-bold text-slate-400 mb-6">{content.sub}</p>

          <button
            onClick={close}
            className={`h-12 px-8 rounded-2xl bg-gradient-to-l ${content.grad} text-white text-sm font-black shadow-lg hover:brightness-110 active:scale-95 transition`}
          >
            {content.button}
          </button>
        </div>
        <div className="h-1 bg-slate-100 dark:bg-white/5">
          <div className={`h-full bg-gradient-to-l ${content.grad}`} style={{ animation: `wg-bar ${kind === 'start' ? 11 : 12}s linear forwards` }} />
        </div>
      </div>
    </div>
  );
}
