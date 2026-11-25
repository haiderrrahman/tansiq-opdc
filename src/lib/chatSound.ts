/**
 * أصوات الدردشة بمحرك صوت واحد مشترك (المتصفحات تحدّ عدد المحركات، وإنشاء محرك لكل نغمة يُسكت الصوت بعد فترة).
 * يُفعَّل مع أول لمسة/نقرة في الصفحة. يحترم كتم الصوت المحفوظ في الإعدادات.
 */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as any).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    // آيفون يضع المحرك بحالة interrupted بعد قفل الشاشة/مكالمة؛ نستأنفه في أي حالة غير running
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = getCtx();
    if (c && c.state === 'running') {
      ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'].forEach((e) => window.removeEventListener(e, unlock, true));
    }
  };
  ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'].forEach((e) => window.addEventListener(e, unlock, true));
  // عند الرجوع للتطبيق بعد قفل الشاشة نعيد تفعيل الصوت
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  });
}

function tone(c: AudioContext, freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'triangle') {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(start);
  o.stop(start + dur);
}

export function isChatMuted(): boolean {
  try { return localStorage.getItem('opdc_chat_sound_muted') === 'true'; } catch { return false; }
}

export function playChatTone(kind: 'received' | 'sent' | 'pop') {
  if (isChatMuted()) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  try {
    if (kind === 'received') {
      tone(c, 587.33, now, 0.18, 0.25);
      tone(c, 880, now + 0.08, 0.3, 0.3);
      if ((navigator as any).vibrate) (navigator as any).vibrate(40);
    } else if (kind === 'sent') {
      tone(c, 700, now, 0.08, 0.18, 'sine');
    } else {
      tone(c, 620, now, 0.06, 0.14, 'sine');
    }
  } catch { /* */ }
}
