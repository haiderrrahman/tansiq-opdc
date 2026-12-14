// Web Audio API Synthesizer for Modern Executive Alerts & Harmonic Glass Chimes
// Fully native, zero dependencies, works offline on desktop & mobile browsers

class SoundEffectsManager {
    private audioCtx: AudioContext | null = null;
    private unlockBound = false;

    constructor() {
        if (typeof window !== 'undefined') {
            this.bindUnlock();
        }
    }

    private bindUnlock() {
        if (this.unlockBound || typeof window === 'undefined') return;
        this.unlockBound = true;
        const unlock = () => {
            const c = this.getContext();
            if (c && c.state === 'running') {
                ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'].forEach((ev) =>
                    window.removeEventListener(ev, unlock, true)
                );
            }
        };
        ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'].forEach((ev) =>
            window.addEventListener(ev, unlock, true)
        );
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this.audioCtx && this.audioCtx.state !== 'running') {
                this.audioCtx.resume().catch(() => {});
            }
        });
    }

    private getContext(): AudioContext | null {
        if (typeof window === 'undefined') return null;
        try {
            if (!this.audioCtx) {
                const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
                if (AudioContextClass) {
                    this.audioCtx = new AudioContextClass();
                }
            }
            if (this.audioCtx && this.audioCtx.state !== 'running') {
                this.audioCtx.resume().catch(() => {});
            }
            return this.audioCtx;
        } catch {
            return null;
        }
    }

    /**
     * نغمة بيانو دافئة وهادئة (Acoustic Soft Piano Note) بمرشّح تردد ناعم وتوافقية طبيعية
     */
    private playPianoNote(
        ctx: AudioContext,
        dest: AudioNode,
        freq: number,
        start: number,
        duration: number,
        volume: number,
        warmthHz = 2100
    ) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(warmthHz, start);
        filter.frequency.exponentialRampToValueAtTime(Math.max(420, warmthHz * 0.35), start + duration);
        filter.connect(dest);

        // الطبقة الأساسية الدافئة (Sine)
        const osc1 = ctx.createOscillator();
        const g1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, start);
        g1.gain.setValueAtTime(0.0001, start);
        g1.gain.linearRampToValueAtTime(volume, start + 0.012);
        g1.gain.exponentialRampToValueAtTime(volume * 0.45, start + Math.min(0.28, duration * 0.3));
        g1.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc1.connect(g1);
        g1.connect(filter);
        osc1.start(start);
        osc1.stop(start + duration + 0.04);

        // طبقة جسم البيانو الناعم (Triangle مع Detune +2.5 سنت لإحساس طبيعي)
        const osc2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq, start);
        osc2.detune.setValueAtTime(2.5, start);
        g2.gain.setValueAtTime(0.0001, start);
        g2.gain.linearRampToValueAtTime(volume * 0.34, start + 0.01);
        g2.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.65);
        osc2.connect(g2);
        g2.connect(filter);
        osc2.start(start);
        osc2.stop(start + duration * 0.7 + 0.04);

        // توافقية البيانو الثانية (2x) بلمسة ناعمة جداً لوضوح النغمة
        const osc3 = ctx.createOscillator();
        const g3 = ctx.createGain();
        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(freq * 2, start);
        g3.gain.setValueAtTime(0.0001, start);
        g3.gain.linearRampToValueAtTime(volume * 0.14, start + 0.008);
        g3.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(duration * 0.42, 0.5));
        osc3.connect(g3);
        g3.connect(filter);
        osc3.start(start);
        osc3.stop(start + Math.min(duration * 0.46, 0.55));
    }

    /**
     * نغمة إشعارات النظام — بيانو هادئ وواضح وجميل (Calm Clear Piano Cmaj9)
     */
    playTheatricalChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime + 0.01;
            const master = ctx.createGain();
            master.gain.setValueAtTime(0.9, now);
            master.connect(ctx.destination);

            // تآلف بيانو هادئ وواضح: C4 (قاعدة دافئة) + C5 -> E5 -> G5 -> D6
            this.playPianoNote(ctx, master, 261.63, now + 0.00, 1.35, 0.12, 1600); // C4
            this.playPianoNote(ctx, master, 523.25, now + 0.00, 1.15, 0.24, 2400); // C5
            this.playPianoNote(ctx, master, 659.25, now + 0.13, 1.15, 0.24, 2400); // E5
            this.playPianoNote(ctx, master, 783.99, now + 0.26, 1.25, 0.25, 2500); // G5
            this.playPianoNote(ctx, master, 1174.66, now + 0.40, 1.45, 0.22, 2600); // D6

            if (typeof navigator !== 'undefined' && typeof (navigator as any).vibrate === 'function') {
                (navigator as any).vibrate([45, 40, 65]);
            }
        } catch (e) {
            console.warn('Audio not available:', e);
        }
    }

    /**
     * نغمة رسائل الدردشة والمسجات — بيانو رومانسي هادئ ومميز (Romantic Soft Piano Fmaj7)
     * مختلفة وواضحة التمييز عن نغمة الإشعارات، أكثر دفئاً وهدوءاً ورومانسية
     */
    playRomanticMessageChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime + 0.01;
            const master = ctx.createGain();
            master.gain.setValueAtTime(0.88, now);
            master.connect(ctx.destination);

            // تآلف بيانو رومانسي دافئ (Fmaj7): F3 -> F4 -> A4 -> C5 -> E5
            this.playPianoNote(ctx, master, 174.61, now + 0.00, 1.65, 0.11, 1200); // F3 (دفء عميق)
            this.playPianoNote(ctx, master, 349.23, now + 0.04, 1.45, 0.19, 1700); // F4
            this.playPianoNote(ctx, master, 440.00, now + 0.18, 1.45, 0.20, 1800); // A4
            this.playPianoNote(ctx, master, 523.25, now + 0.32, 1.50, 0.21, 1900); // C5
            this.playPianoNote(ctx, master, 659.25, now + 0.47, 1.75, 0.22, 2000); // E5 (لمسة رومانسية ناعمة)
        } catch (e) {
            console.warn('Audio not available:', e);
        }
    }

    /**
     * نغمة إنجاز ومصادقة — بيانو ناعم ومبهج
     */
    playSuccessChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime + 0.01;
            this.playPianoNote(ctx, ctx.destination, 523.25, now + 0.00, 0.65, 0.18, 2200); // C5
            this.playPianoNote(ctx, ctx.destination, 659.25, now + 0.10, 0.70, 0.19, 2200); // E5
            this.playPianoNote(ctx, ctx.destination, 783.99, now + 0.20, 0.85, 0.20, 2300); // G5
            this.playPianoNote(ctx, ctx.destination, 1046.50, now + 0.30, 1.05, 0.21, 2400); // C6
        } catch (e) {
            console.warn('Audio error:', e);
        }
    }

    /**
     * نغمة نقر واختيار عصرية ناعمة
     */
    playBlipSound() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(720, now);
            osc.frequency.exponentialRampToValueAtTime(1020, now + 0.045);
            gain.gain.setValueAtTime(0.09, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.06);
        } catch {}
    }

    /**
     * نغمة إشعار وارد (Notification Chime)
     */
    playNotificationChime() {
        this.playTheatricalChime();
    }

    /**
     * الاسم البديل لنغمة النجاح
     */
    playSuccess() {
        this.playSuccessChime();
    }
}

export const soundEffects = new SoundEffectsManager();
