/**
 * Лёгкий процедурный звук на базе встроенного Web Audio API.
 * Не требует внешних аудиофайлов и сторонних библиотек.
 */

type ToneType = OscillatorType;

class SoundEffects extends EventTarget {
  private output: GainNode | null = null;
  private ctx: AudioContext | null = null;
  private _muted = false;

  get muted(): boolean {
    return this._muted;
  }

  toggleMute(): boolean {
    this._muted = !this._muted;
    if (this.output) this.output.gain.value = this._muted ? 0 : 1;
    if (!this._muted) this.unlock();
    this.dispatchEvent(new Event('change'));
    return this._muted;
  }

  unlock(): void {
    this.getContext();
  }

  private getContext(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.output = this.ctx.createGain();
      this.output.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: ToneType,
    volume: number,
    delaySec = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.output!);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  slash(): void {
    this.tone(420, 140, 0.08, 'triangle', 0.07);
  }

  hit(): void {
    this.tone(170, 70, 0.06, 'square', 0.045);
  }

  pickup(streak = 0): void {
    const base = 520 + Math.min(streak, 10) * 35;
    this.tone(base, base * 1.35, 0.07, 'sine', 0.06);
  }

  dash(): void {
    this.tone(260, 620, 0.1, 'sine', 0.07);
  }

  lightning(): void {
    this.tone(920, 160, 0.16, 'sawtooth', 0.07);
  }

  hurt(): void {
    this.tone(150, 55, 0.14, 'sawtooth', 0.09);
  }

  heal(): void {
    this.tone(520, 780, 0.11, 'sine', 0.06);
  }

  seal(): void {
    this.tone(330, 880, 0.18, 'triangle', 0.09);
  }

  dagger(): void {
    this.tone(760, 380, 0.06, 'triangle', 0.05);
  }

  parry(): void {
    this.tone(660, 1180, 0.14, 'triangle', 0.1);
  }

  chain(): void {
    this.tone(540, 290, 0.12, 'sawtooth', 0.06);
  }

  levelUp(): void {
    this.tone(440, 440, 0.09, 'triangle', 0.08, 0);
    this.tone(554, 554, 0.09, 'triangle', 0.08, 0.07);
    this.tone(659, 659, 0.16, 'triangle', 0.09, 0.14);
  }

  stageClear(): void {
    this.tone(392, 392, 0.1, 'triangle', 0.08, 0);
    this.tone(494, 494, 0.1, 'triangle', 0.08, 0.09);
    this.tone(587, 587, 0.1, 'triangle', 0.08, 0.18);
    this.tone(784, 784, 0.22, 'triangle', 0.1, 0.27);
  }
}

export const sfx = new SoundEffects();
