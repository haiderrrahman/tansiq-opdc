/**
 * أصوات الدردشة العصرية بمحرك صوت واحد مشترك (المتصفحات تحدّ عدد المحركات، وإنشاء محرك لكل نغمة يُسكت الصوت بعد فترة).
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

function glassTone(c: AudioContext, freq: number, start: number, dur: number, vol: number) {
  // الطبقة الأساسية
  const o1 = c.createOscillator();
  const g1 = c.createGain();
  o1.type = 'sine';
  o1.frequency.setValueAtTime(freq, start);
  g1.gain.setValueAtTime(0.0001, start);
  g1.gain.linearRampToValueAtTime(vol, start + 0.012);
  g1.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o1.connect(g1);
  g1.connect(c.destination);
  o1.start(start);
  o1.stop(start + dur + 0.02);

  // طبقة توافقية خفيفة للوضوح والتميّز
  const o2 = c.createOscillator();
  const g2 = c.createGain();
  o2.type = 'triangle';
  o2.frequency.setValueAtTime(freq * 2, start);
  g2.gain.setValueAtTime(0.0001, start);
  g2.gain.linearRampToValueAtTime(vol * 0.24, start + 0.008);
  g2.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.45);
  o2.connect(g2);
  g2.connect(c.destination);
  o2.start(start);
  o2.stop(start + dur * 0.5);
}

export function isChatMuted(): boolean {
  try { return localStorage.getItem('opdc_chat_sound_muted') === 'true'; } catch { return false; }
}

export function playChatTone(kind: 'received' | 'sent' | 'pop' | 'support') {
  if (isChatMuted()) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + 0.01;
  try {
    if (kind === 'support') {
      // نغمة مميزة وفريدة لرسائل محادثة الموظفين والدعم (تختلف تماماً عن الإشعارات العادية ودردشة القسم)
      // E5 -> G#5 -> B5 -> E6 بنبرة واضحة وسريعة
      glassTone(c, 659.25, now, 0.16, 0.30);
      glassTone(c, 830.61, now + 0.08, 0.18, 0.32);
      glassTone(c, 987.77, now + 0.16, 0.22, 0.34);
      glassTone(c, 1318.51, now + 0.25, 0.42, 0.36);
      if (typeof navigator !== 'undefined' && typeof (navigator as any).vibrate === 'function') {
        (navigator as any).vibrate([60, 40, 80]);
      }
    } else if (kind === 'received') {
      // نغمة رسالة واردة عصرية ومميزة عن نغمة الإشعارات الرسمية (F#5 -> B5 -> D#6)
      glassTone(c, 739.99, now, 0.24, 0.28);
      glassTone(c, 987.77, now + 0.09, 0.28, 0.32);
      glassTone(c, 1244.51, now + 0.18, 0.45, 0.34);
      if (typeof navigator !== 'undefined' && typeof (navigator as any).vibrate === 'function') {
        (navigator as any).vibrate([45, 30, 55]);
      }
    } else if (kind === 'sent') {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(560, now);
      o.frequency.exponentialRampToValueAtTime(880, now + 0.075);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      o.connect(g);
      g.connect(c.destination);
      o.start(now);
      o.stop(now + 0.1);
    } else {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(740, now);
      o.frequency.exponentialRampToValueAtTime(1020, now + 0.055);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      o.connect(g);
      g.connect(c.destination);
      o.start(now);
      o.stop(now + 0.07);
    }
  } catch { /* */ }
}
