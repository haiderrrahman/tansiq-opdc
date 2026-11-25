// Web Audio API Synthesizer for Administrative Alerts and Chimes
// Fully native, zero dependencies, works offline and on all modern browsers

class SoundEffectsManager {
    private audioCtx: AudioContext | null = null;

    private getContext(): AudioContext | null {
        if (typeof window === 'undefined') return null;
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
    }

    /**
     * نغمة مسرحية فاخرة (Theatrical Cinematic Chime)
     * تصدر عند ورود كتاب رسمي مهم أو تهميش مدير القسم
     */
    playTheatricalChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            
            // نغمة ثلاثية متصاعدة وفخمة (E5 -> A5 -> C#6)
            const notes = [659.25, 880.00, 1108.73];
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.12);

                gain.gain.setValueAtTime(0, now + idx * 0.12);
                gain.gain.linearRampToValueAtTime(0.18, now + idx * 0.12 + 0.04);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.9);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.95);
            });
        } catch (e) {
            console.warn('Audio not available:', e);
        }
    }

    /**
     * نغمة إنجاز ومصادقة (Success Stamp)
     */
    playSuccessChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(523.25, now); // C5
            osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.15); // G5

            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(now);
            osc.stop(now + 0.5);
        } catch (e) {
            console.warn('Audio error:', e);
        }
    }

    /**
     * نغمة نقر واختيار خفيفة
     */
    playBlipSound() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(600, now);
            osc.frequency.exponentialRampToValueAtTime(800, now + 0.05);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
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
