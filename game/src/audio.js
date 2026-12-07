// Striker Bay — every sound is synthesised live with WebAudio: no audio
// files, no network. A kick is a filtered thump, a whistle is two
// oscillators, a cheer is shaped noise, and the crowd hums underneath the
// match at a volume tied to how excited the stadium is.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.crowdGain = null;
    this.crowdSrc = null;
    this.muted = false;
    this.unlocked = false;
  }

  /** Create the context on the first user gesture; browsers demand that. */
  unlock() {
    if (this.unlocked) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.startCrowdBed();
      this.unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
    }
  }

  /** The crowd bed: looped filtered noise whose level follows excitement. */
  startCrowdBed() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.96 + white * 0.04;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    src.connect(filter);
    filter.connect(this.crowdGain);
    this.crowdGain.connect(this.master);
    src.start();
    this.crowdSrc = src;
  }

  /** Raise or lower the crowd bed; 0 is a murmur, 1 is a roar. */
  setExcitement(level) {
    if (!this.ctx || !this.crowdGain) return;
    const target = 0.04 + level * 0.16;
    this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  /** A short noise burst, the crowd erupting for a goal. */
  cheer(big = true) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = big ? 2.2 : 0.9;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const env = Math.min(1, i / (ctx.sampleRate * 0.12)) * (1 - i / data.length);
      data[i] = (Math.random() * 2 - 1) * env * 0.9;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = big ? 900 : 700;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = big ? 0.9 : 0.45;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    // A little goal horn under the big cheer.
    if (big) this.horn();
  }

  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    [220, 277, 330].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.08 + i * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 1.2);
    });
  }

  /** A boot on the ball: low thump, sharper the harder the kick. */
  kick(power = 0.5) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160 + power * 120, t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5 + power * 0.4, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.16);
  }

  pass() {
    this.kick(0.25);
  }

  /** A referee whistle: one blast, or two short blasts, or a long one. */
  whistle(kind = 'short') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const blasts = kind === 'full' ? [[0, 0.9]] : kind === 'half' ? [[0, 0.28], [0.4, 0.28]] : [[0, 0.22]];
    blasts.forEach(([delay, dur]) => {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 2480;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
      gain.gain.setValueAtTime(0.08, t0 + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
      osc2.start(t0);
      osc2.stop(t0 + dur + 0.02);
    });
  }

  /** A soft UI blip for menu moves. */
  blip(freq = 660) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.1);
  }

  /** A dull thud for a save or a tackle. */
  thud() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t0);
    osc.frequency.exponentialRampToValueAtTime(40, t0 + 0.1);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }
}
