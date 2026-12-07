/**
 * All sound effects are synthesized with WebAudio, so there are no audio files.
 * The AudioContext is created lazily on the first user gesture (browsers require that).
 */
export type SfxName =
  | 'shoot' | 'charge' | 'charged' | 'star' | 'throw' | 'boom' | 'bigBoom' | 'hit' | 'ping'
  | 'hurt' | 'pickup' | 'bell' | 'roll' | 'radio' | 'alarm' | 'roar' | 'splash' | 'deliver'
  | 'zap' | 'lock' | 'deny' | 'menu' | 'select' | 'boost' | 'deflect' | 'steal' | 'oops';

export class AudioBus {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfxGain!: GainNode;
  musicGain!: GainNode;
  noise!: AudioBuffer;
  muted = false;
  /** True while the window is out of focus: the AudioContext is suspended. */
  private focusSuspended = false;

  setFocusSuspended(s: boolean) {
    this.focusSuspended = s;
    if (!this.ctx) return;
    if (s) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.7;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.38;
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate * 1.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      try {
        this.muted = localStorage.getItem('sleigh-muted') === '1';
      } catch {
        /* ignore */
      }
      this.master.gain.value = this.muted ? 0 : 0.8;
    }
    if (this.ctx.state === 'suspended' && !this.focusSuspended) void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.value = m ? 0 : 0.8;
    try {
      localStorage.setItem('sleigh-muted', m ? '1' : '0');
    } catch {
      /* ignore */
    }
  }
}

export class Sfx {
  private last: Partial<Record<SfxName, number>> = {};
  constructor(private bus: AudioBus) {}

  play(name: SfxName, volume = 1) {
    const ctx = this.bus.ctx;
    // don't queue up sounds while audio is suspended (they'd all fire at once on refocus)
    if (!ctx || this.bus.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const minGap = name === 'shoot' ? 0.03 : name === 'hit' || name === 'ping' ? 0.04 : 0.05;
    if ((this.last[name] ?? -1) > now - minGap) return;
    this.last[name] = now;
    const out = this.bus.sfxGain;
    const v = volume;
    switch (name) {
      case 'shoot':
        this.tone('square', 900, 420, 0.08, 0.09 * v, out);
        break;
      case 'charge':
        this.tone('sawtooth', 220, 880, 0.7, 0.06 * v, out);
        break;
      case 'charged':
        this.tone('sine', 1760, 1760, 0.12, 0.12 * v, out);
        break;
      case 'star':
        [1320, 1760, 2640, 3520].forEach((f, i) => this.tone('sine', f, f, 0.12, 0.1 * v, out, i * 0.04));
        this.noiseBurst(0.25, 3000, 8000, 0.06 * v, out, 'highpass');
        break;
      case 'throw':
        this.noiseBurst(0.22, 400, 2400, 0.12 * v, out, 'bandpass');
        break;
      case 'boom':
        this.noiseBurst(0.5, 1400, 80, 0.35 * v, out, 'lowpass');
        this.tone('sine', 130, 40, 0.35, 0.35 * v, out);
        break;
      case 'bigBoom':
        this.noiseBurst(1.2, 1800, 60, 0.55 * v, out, 'lowpass');
        this.tone('sine', 90, 28, 0.9, 0.5 * v, out);
        break;
      case 'hit':
        this.tone('square', 320, 200, 0.05, 0.07 * v, out);
        this.noiseBurst(0.05, 4000, 2000, 0.08 * v, out, 'highpass');
        break;
      case 'ping':
        this.tone('triangle', 1900, 1700, 0.08, 0.06 * v, out);
        break;
      case 'hurt':
        this.tone('sawtooth', 240, 90, 0.3, 0.16 * v, out);
        this.noiseBurst(0.25, 1200, 200, 0.2 * v, out, 'lowpass');
        break;
      case 'pickup':
        [1047, 1319, 1568, 2093].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.11 * v, out, i * 0.06));
        break;
      case 'bell':
        [2093, 2637, 3136].forEach((f, i) => this.tone('sine', f, f * 0.995, 0.35, 0.06 * v, out, i * 0.02));
        break;
      case 'roll':
        this.noiseBurst(0.4, 300, 3000, 0.12 * v, out, 'bandpass');
        break;
      case 'deflect':
        this.tone('triangle', 2400, 3200, 0.07, 0.09 * v, out);
        break;
      case 'radio':
        this.tone('square', 1250, 1250, 0.04, 0.04 * v, out);
        this.tone('square', 1650, 1650, 0.04, 0.04 * v, out, 0.06);
        break;
      case 'alarm':
        for (let i = 0; i < 3; i++) {
          this.tone('square', 660, 660, 0.18, 0.07 * v, out, i * 0.4);
          this.tone('square', 495, 495, 0.18, 0.07 * v, out, i * 0.4 + 0.2);
        }
        break;
      case 'roar':
        this.tone('sawtooth', 110, 55, 1.2, 0.22 * v, out, 0, 7);
        this.noiseBurst(1.1, 900, 150, 0.2 * v, out, 'lowpass');
        break;
      case 'splash':
        this.noiseBurst(0.6, 2500, 300, 0.2 * v, out, 'lowpass');
        break;
      case 'deliver':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.12 * v, out, i * 0.07));
        [2093, 2637].forEach((f, i) => this.tone('sine', f, f, 0.3, 0.05 * v, out, 0.3 + i * 0.05));
        break;
      case 'zap':
        this.noiseBurst(0.15, 6000, 3000, 0.25 * v, out, 'highpass');
        this.noiseBurst(1.0, 500, 60, 0.3 * v, out, 'lowpass', 0.05);
        break;
      case 'lock':
        this.tone('square', 1600, 1600, 0.05, 0.05 * v, out);
        break;
      case 'deny':
        this.tone('square', 140, 120, 0.15, 0.08 * v, out);
        break;
      case 'menu':
        this.tone('triangle', 880, 880, 0.05, 0.06 * v, out);
        break;
      case 'select':
        this.tone('triangle', 988, 988, 0.08, 0.08 * v, out);
        this.tone('triangle', 1319, 1319, 0.12, 0.08 * v, out, 0.07);
        break;
      case 'boost':
        this.noiseBurst(0.5, 200, 1800, 0.1 * v, out, 'bandpass');
        break;
      case 'steal':
        this.tone('square', 600, 200, 0.25, 0.1 * v, out);
        break;
      case 'oops':
        this.tone('sawtooth', 400, 300, 0.12, 0.08 * v, out);
        this.tone('sawtooth', 300, 200, 0.2, 0.08 * v, out, 0.14);
        break;
    }
  }

  /** Rudolph's nose laser: a buzzing beam tone. Returns a function that cuts it off early. */
  laser(duration: number): () => void {
    const ctx = this.bus.ctx;
    if (!ctx || this.bus.muted || ctx.state !== 'running') return () => {};
    const t = ctx.currentTime;
    const out = this.bus.sfxGain;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14, t + 0.05);
    g.gain.setValueAtTime(0.14, t + duration - 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2600;
    f.connect(g).connect(out);
    const oscs: OscillatorNode[] = [];
    for (const [type, freq] of [['sawtooth', 110], ['square', 221], ['sawtooth', 331]] as [OscillatorType, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 24;
      lg.gain.value = freq * 0.03;
      lfo.connect(lg).connect(o.frequency);
      o.connect(f);
      o.start(t);
      lfo.start(t);
      o.stop(t + duration + 0.05);
      lfo.stop(t + duration + 0.05);
      oscs.push(o, lfo);
    }
    this.noiseBurst(0.2, 5000, 1500, 0.18, out, 'highpass');
    return () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      for (const o of oscs) o.stop(now + 0.1);
    };
  }

  private tone(
    type: OscillatorType, f0: number, f1: number, dur: number, vol: number,
    out: AudioNode, delay = 0, vibrato = 0,
  ) {
    const ctx = this.bus.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    if (vibrato) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = vibrato;
      lg.gain.value = f0 * 0.08;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noiseBurst(
    dur: number, f0: number, f1: number, vol: number, out: AudioNode,
    type: BiquadFilterType, delay = 0,
  ) {
    const ctx = this.bus.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.bus.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    f.Q.value = type === 'bandpass' ? 1.5 : 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }
}
