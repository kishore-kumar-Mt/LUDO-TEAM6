const MUTE_KEY = 'tl6_muted';

class SoundFX {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.muted;
  }

  private context(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.1,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.context();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  public playRoll(): void {
    [0, 0.05, 0.1, 0.16, 0.23, 0.31].forEach((d, i) => {
      const f = 290 + ((i * 103) % 240);
      this.tone(f, 0.05, 'triangle', 0.08, d, f * 0.7);
    });
    this.tone(180, 0.1, 'sine', 0.13, 0.38, 90);
  }

  public playHop(i = 0): void {
    const f = 360 + Math.min(i, 10) * 22;
    this.tone(f, 0.065, 'sine', 0.08, 0, f * 1.18);
  }

  public playExit(): void {
    this.tone(320, 0.1, 'triangle', 0.11, 0, 560);
    this.tone(560, 0.12, 'sine', 0.09, 0.08, 720);
  }

  public playCapture(): void {
    this.tone(240, 0.16, 'sawtooth', 0.1, 0, 75);
    this.tone(520, 0.14, 'triangle', 0.09, 0.12, 820);
  }

  public playFinish(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.1, i * 0.06));
  }

  public playYourTurn(): void {
    this.tone(587.33, 0.1, 'sine', 0.075, 0);
    this.tone(880, 0.16, 'sine', 0.085, 0.08);
  }

  public playWin(): void {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, i === 5 ? 0.5 : 0.16, 'triangle', 0.12, i * 0.11),
    );
  }

  public playChat(): void {
    this.tone(740, 0.06, 'sine', 0.04, 0, 920);
  }
}

export const sound = new SoundFX();
