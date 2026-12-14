import { soundEffects } from '@/lib/soundEffects';

/**
 * أصوات الدردشة العصرية بمحرك صوت واحد مشترك.
 * تستخدم نغمة بيانو رومانسية هادئة ومميزة عن نغمة الإشعارات الرسمية، وتحترم كتم الصوت.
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
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

export function isChatMuted(): boolean {
  try { return localStorage.getItem('opdc_chat_sound_muted') === 'true'; } catch { return false; }
}

export function playChatTone(kind: 'received' | 'sent' | 'pop' | 'support') {
  if (isChatMuted()) return;
  try {
    if (kind === 'support' || kind === 'received') {
      // نغمة بيانو رومانسية هادئة ومميزة للرسائل والمسجات (مختلفة عن نغمة الإشعارات الرسمية)
      soundEffects.playRomanticMessageChime();
      if (typeof navigator !== 'undefined' && typeof (navigator as any).vibrate === 'function') {
        (navigator as any).vibrate([35, 30, 50]);
      }
      return;
    }
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime + 0.01;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(kind === 'sent' ? 523.25 : 440, now);
    o.frequency.exponentialRampToValueAtTime(kind === 'sent' ? 659.25 : 523.25, now + 0.075);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    o.connect(g);
    g.connect(c.destination);
    o.start(now);
    o.stop(now + 0.11);
  } catch { /* */ }
}
