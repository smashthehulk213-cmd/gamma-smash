export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public playFootstep(heavy = false): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 88 : 68, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.14 : 0.08));
    gain.gain.setValueAtTime(heavy ? 0.22 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.09));
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playJump(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playSlide(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.15);
  }

  public playGammaPickup(comboCount: number, gammaCharge = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const baseFreq = 440 + Math.min(comboCount, 10) * 32;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.14);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);

    // Extra high-energy shimmer harmonic when Gamma charge is nearing Surge (>= 70%)
    if (gammaCharge >= 70) {
      const shimmer = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(baseFreq * 2.0, now + 0.03);
      shimmer.frequency.exponentialRampToValueAtTime(baseFreq * 2.8, now + 0.2);
      sGain.gain.setValueAtTime(0.09, now + 0.03);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      shimmer.connect(sGain);
      sGain.connect(this.ctx.destination);
      shimmer.start(now + 0.03);
      shimmer.stop(now + 0.23);
    }
  }

  public playGammaSurge(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Deep roaring bass + rising electric sweep
    const sub = this.ctx.createOscillator();
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    sub.type = 'sine';
    sub.frequency.setValueAtTime(62, now);
    sub.frequency.exponentialRampToValueAtTime(140, now + 0.48);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.45);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(220, now);
    osc2.frequency.exponentialRampToValueAtTime(880, now + 0.45);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(450, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.45);
    filter.Q.value = 1.4;

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    sub.connect(gain);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    sub.start(now);
    osc.start(now);
    osc2.start(now);
    sub.stop(now + 0.58);
    osc.stop(now + 0.58);
    osc2.stop(now + 0.58);

    // High-voltage Gamma chord burst
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + 0.08 + idx * 0.05;
      const cOsc = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      cOsc.type = 'sine';
      cOsc.frequency.setValueAtTime(f, t);
      cOsc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.18);
      cGain.gain.setValueAtTime(0.08, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      cOsc.connect(cGain);
      cGain.connect(this.ctx.destination);
      cOsc.start(t);
      cOsc.stop(t + 0.23);
    });
  }

  public playGammaSurgePulse(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscHigh = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(146.8, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.18);

    oscHigh.type = 'sine';
    oscHigh.frequency.setValueAtTime(587.3, now);
    oscHigh.frequency.exponentialRampToValueAtTime(740, now + 0.18);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter);
    oscHigh.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    oscHigh.start(now);
    osc.stop(now + 0.23);
    oscHigh.stop(now + 0.23);
  }

  public playSmash(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    oscGain.gain.setValueAtTime(0.28, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.22);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.25);
    }
  }

  public playCrash(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Obstacle stumble crunch + Thanos surge warning growl
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.34);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(780, now);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);

    // Metallic warning sting when Thanos closes in
    const warn = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    warn.type = 'square';
    warn.frequency.setValueAtTime(196, now + 0.08);
    warn.frequency.exponentialRampToValueAtTime(138, now + 0.32);
    wGain.gain.setValueAtTime(0.08, now + 0.08);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    warn.connect(wGain);
    wGain.connect(this.ctx.destination);
    warn.start(now + 0.08);
    warn.stop(now + 0.35);
  }

  public playCaughtByThanos(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Massive heavy ground slam
    const impact = this.ctx.createOscillator();
    const impactGain = this.ctx.createGain();
    impact.type = 'sine';
    impact.frequency.setValueAtTime(110, now);
    impact.frequency.exponentialRampToValueAtTime(22, now + 0.45);
    impactGain.gain.setValueAtTime(0.35, now);
    impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    impact.connect(impactGain);
    impactGain.connect(this.ctx.destination);
    impact.start(now);
    impact.stop(now + 0.5);

    // 2. Debris crunch burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.35);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.4);
    }

    // 3. Ominous descending cosmic Infinity Gauntlet motif
    const doomNotes = [246.94, 207.65, 164.81, 110.0];
    doomNotes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + 0.14 + idx * 0.11;
      const horn = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const hGain = this.ctx.createGain();

      horn.type = 'sawtooth';
      horn.frequency.setValueAtTime(freq, t);
      horn.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.24);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(860 - idx * 120, t);

      hGain.gain.setValueAtTime(0.14, t);
      hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      horn.connect(lpf);
      lpf.connect(hGain);
      hGain.connect(this.ctx.destination);
      horn.start(t);
      horn.stop(t + 0.3);
    });

    // 4. Gauntlet metallic snap shimmer
    const snap = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1320, now + 0.28);
    snap.frequency.exponentialRampToValueAtTime(660, now + 0.55);
    snapGain.gain.setValueAtTime(0.09, now + 0.28);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    snap.connect(snapGain);
    snapGain.connect(this.ctx.destination);
    snap.start(now + 0.28);
    snap.stop(now + 0.6);
  }

  public playEnergyBoost(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freqs = [220, 330, 440, 660];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.14);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }
}
