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
     * نغمة بلّورية متطورة بطبقتين (أساسية + توافقية لامعة + Detune خفيف لإحساس مجسّم)
     */
    private playCrystalNote(
        ctx: AudioContext,
        dest: AudioNode,
        freq: number,
        start: number,
        duration: number,
        volume: number,
        overtoneGain = 0.28
    ) {
        // الطبقة الأساسية الدافئة (Sine)
        const oscMain = ctx.createOscillator();
        const gainMain = ctx.createGain();
        oscMain.type = 'sine';
        oscMain.frequency.setValueAtTime(freq, start);
        gainMain.gain.setValueAtTime(0.0001, start);
        gainMain.gain.linearRampToValueAtTime(volume, start + 0.014);
        gainMain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscMain.connect(gainMain);
        gainMain.connect(dest);
        oscMain.start(start);
        oscMain.stop(start + duration + 0.03);

        // طبقة Chorus خفيفة (Triangle مع انحراف +4 سنت لعمق الصوت ووضوحه في الغرفة)
        const oscBody = ctx.createOscillator();
        const gainBody = ctx.createGain();
        oscBody.type = 'triangle';
        oscBody.frequency.setValueAtTime(freq, start);
        oscBody.detune.setValueAtTime(4, start);
        gainBody.gain.setValueAtTime(0.0001, start);
        gainBody.gain.linearRampToValueAtTime(volume * 0.42, start + 0.012);
        gainBody.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.72);
        oscBody.connect(gainBody);
        gainBody.connect(dest);
        oscBody.start(start);
        oscBody.stop(start + duration * 0.75 + 0.03);

        // طبقة بريق زجاجي (2x Overtone) تلفت الانتباه فوراً بدون إزعاج
        if (overtoneGain > 0) {
            const oscShimmer = ctx.createOscillator();
            const gainShimmer = ctx.createGain();
            oscShimmer.type = 'sine';
            oscShimmer.frequency.setValueAtTime(freq * 2, start);
            oscShimmer.detune.setValueAtTime(-3, start);
            gainShimmer.gain.setValueAtTime(0.0001, start);
            gainShimmer.gain.linearRampToValueAtTime(volume * overtoneGain, start + 0.008);
            gainShimmer.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(duration * 0.45, 0.35));
            oscShimmer.connect(gainShimmer);
            gainShimmer.connect(dest);
            oscShimmer.start(start);
            oscShimmer.stop(start + Math.min(duration * 0.48, 0.38));
        }
    }

    /**
     * نغمة إشعارات متطورة ومميزة بنبضتين بلّوريتين (Executive Crystal Double-Pulse Chime)
     * واضحة ولافتة للانتباه فوراً عند ورود كتاب رسمي أو إشعار مهم أو تهميش مدير القسم
     */
    playTheatricalChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime + 0.01;

            // ضاغط ديناميكي ناعم لإعطاء حضور قوي ونقي بدون تشويش
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.setValueAtTime(-16, now);
            compressor.knee.setValueAtTime(18, now);
            compressor.ratio.setValueAtTime(4, now);
            compressor.attack.setValueAtTime(0.005, now);
            compressor.release.setValueAtTime(0.15, now);
            compressor.connect(ctx.destination);

            // النبضة الأولى: صعود بلّوري سريع (G5 -> B5 -> D6) يلفت السمع مباشرةً
            this.playCrystalNote(ctx, compressor, 783.99, now + 0.00, 0.42, 0.30, 0.32); // G5
            this.playCrystalNote(ctx, compressor, 987.77, now + 0.085, 0.45, 0.32, 0.32); // B5
            this.playCrystalNote(ctx, compressor, 1174.66, now + 0.17, 0.55, 0.34, 0.35); // D6

            // النبضة الثانية (تأكيد لافت للانتباه بعد وقفة قصيرة): كورد مفتوح لامع (G4 + D6 + G6)
            this.playCrystalNote(ctx, compressor, 392.00, now + 0.34, 0.95, 0.18, 0.10); // G4 (عمق دافئ)
            this.playCrystalNote(ctx, compressor, 1174.66, now + 0.34, 0.85, 0.24, 0.25); // D6
            this.playCrystalNote(ctx, compressor, 1567.98, now + 0.36, 1.05, 0.36, 0.30); // G6 (القمة البلّورية)

            // اهتزاز خفيف على الهواتف والأجهزة اللوحية
            if (typeof navigator !== 'undefined' && typeof (navigator as any).vibrate === 'function') {
                (navigator as any).vibrate([60, 45, 90]);
            }
        } catch (e) {
            console.warn('Audio not available:', e);
        }
    }

    /**
     * نغمة إنجاز ومصادقة متطورة (Crisp Glass Confirmation)
     */
    playSuccessChime() {
        try {
            const ctx = this.getContext();
            if (!ctx) return;

            const now = ctx.currentTime + 0.01;
            // صعود نقي ومبهج (C5 -> E5 -> G5 -> C6)
            this.playCrystalNote(ctx, ctx.destination, 523.25, now + 0.00, 0.28, 0.22, 0.20); // C5
            this.playCrystalNote(ctx, ctx.destination, 659.25, now + 0.07, 0.30, 0.24, 0.22); // E5
            this.playCrystalNote(ctx, ctx.destination, 783.99, now + 0.14, 0.36, 0.25, 0.25); // G5
            this.playCrystalNote(ctx, ctx.destination, 1046.50, now + 0.21, 0.55, 0.28, 0.28); // C6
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
