// Original synthesized sound effects via Web Audio (no audio files, no streaming).
// AudioContext is created/resumed only from a user gesture.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.paused = false;
    this.noise = null;
  }

  /** Call from a user gesture (pointerup/click/keydown). Safe to call repeatedly. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.7;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.ratio.value = 4;
        this.master.connect(comp).connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 0.5;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.02);
  }

  /** Silence while paused / hidden. */
  suspend() {
    this.paused = true;
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    this.paused = false;
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  // ---------- primitives ----------
  tone(type, f0, f1, dur, gain, when = 0, attack = 0.004) {
    const c = this.ctx;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noiseHit(dur, gain, filterType, f0, f1 = f0, q = 1, when = 0) {
    const c = this.ctx;
    const t = c.currentTime + when;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  // ---------- named sounds ----------
  play(name, opt = {}) {
    if (!this.ready) return;
    const v = opt.volume ?? 1;
    switch (name) {
      case 'punch':
        this.tone('sine', 170, 60, 0.12, 0.6 * v);
        this.noiseHit(0.07, 0.45 * v, 'bandpass', 1600, 700, 1.2);
        break;
      case 'kick':
        this.tone('sine', 120, 42, 0.2, 0.75 * v);
        this.noiseHit(0.1, 0.4 * v, 'lowpass', 2200, 400, 0.8);
        break;
      case 'heavy':
        this.tone('sine', 95, 30, 0.38, 0.9 * v);
        this.tone('triangle', 220, 60, 0.25, 0.25 * v);
        this.noiseHit(0.22, 0.5 * v, 'lowpass', 3000, 200, 0.7);
        break;
      case 'block':
        this.tone('triangle', 1900, 1700, 0.07, 0.18 * v);
        this.tone('square', 2600, 2400, 0.05, 0.06 * v);
        this.noiseHit(0.05, 0.25 * v, 'highpass', 3000, 3000, 0.7);
        break;
      case 'armor':
        this.tone('square', 300, 200, 0.12, 0.12 * v);
        this.noiseHit(0.08, 0.3 * v, 'bandpass', 900, 500, 2);
        break;
      case 'dash':
        this.noiseHit(0.16, 0.16 * v, 'bandpass', 300, 1200, 1.2);
        this.tone('sine', 140, 90, 0.08, 0.12 * v);
        break;
      case 'land':
        this.tone('sine', 70, 35, 0.3, 0.75 * v);
        this.noiseHit(0.18, 0.35 * v, 'lowpass', 900, 150, 0.7);
        break;
      case 'finisher':
        this.tone('sine', 130, 40, 0.3, 0.85 * v);
        this.tone('triangle', 330, 110, 0.18, 0.18 * v);
        this.noiseHit(0.16, 0.5 * v, 'bandpass', 2000, 500, 1);
        break;
      case 'whoosh':
        this.noiseHit(0.14, 0.18 * v, 'bandpass', 500, 2200, 1.5);
        break;
      case 'special': {
        const pitch = opt.pitch || 1;
        this.tone('sawtooth', 160 * pitch, 620 * pitch, 0.32, 0.12 * v, 0, 0.03);
        this.tone('sine', 320 * pitch, 1240 * pitch, 0.32, 0.12 * v, 0, 0.03);
        this.noiseHit(0.3, 0.12 * v, 'bandpass', 800, 4000, 3);
        break;
      }
      case 'ko':
        this.tone('sine', 80, 26, 0.9, 1.0 * v);
        this.tone('sawtooth', 420, 70, 0.8, 0.12 * v);
        this.noiseHit(0.5, 0.45 * v, 'lowpass', 2400, 120, 0.7);
        break;
      case 'round':
        this.tone('sine', 196, 196, 1.2, 0.35 * v, 0, 0.01);
        this.tone('sine', 294, 294, 1.0, 0.2 * v, 0, 0.01);
        this.tone('triangle', 392, 392, 0.7, 0.08 * v, 0, 0.01);
        break;
      case 'fight':
        this.tone('sawtooth', 523, 523, 0.25, 0.14 * v);
        this.tone('sawtooth', 659, 659, 0.25, 0.12 * v);
        this.tone('sawtooth', 784, 784, 0.35, 0.12 * v);
        this.noiseHit(0.2, 0.2 * v, 'highpass', 2000, 6000, 0.7);
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.2 * v, i * 0.11));
        break;
      case 'lose':
        [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.4, 0.18 * v, i * 0.16));
        break;
      case 'ui':
        this.tone('sine', 880, 1100, 0.06, 0.12 * v);
        break;
      case 'select':
        this.tone('triangle', 660, 990, 0.09, 0.14 * v);
        break;
      case 'confirm':
        this.tone('triangle', 523, 523, 0.12, 0.16 * v);
        this.tone('triangle', 784, 784, 0.2, 0.16 * v, 0.06);
        break;
      case 'denied':
        this.tone('square', 140, 110, 0.09, 0.06 * v);
        break;
      case 'ready':
        this.tone('sine', 988, 1318, 0.14, 0.12 * v);
        break;
      case 'tick':
        this.tone('sine', 1200, 1200, 0.04, 0.08 * v);
        break;
      default:
        break;
    }
  }
}
