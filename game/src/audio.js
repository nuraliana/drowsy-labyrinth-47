// Tiny WebAudio synth: every sound is an oscillator, no audio files, works offline.
const NOTE = {
  step: [330, 0.03, 'triangle', 0.015],
  bump: [110, 0.07, 'square', 0.03],
  gem: [1180, 0.12, 'sine', 0.05],
  key: [880, 0.18, 'sine', 0.06],
  trap: [180, 0.22, 'sawtooth', 0.045],
  hurt: [140, 0.3, 'sawtooth', 0.06],
  locked: [220, 0.14, 'square', 0.04],
  chalk: [660, 0.06, 'triangle', 0.03],
  compass: [990, 0.2, 'sine', 0.045],
  blast: [90, 0.35, 'sawtooth', 0.07],
  freeze: [1560, 0.25, 'sine', 0.04],
  reveal: [1320, 0.25, 'sine', 0.04],
  phase: [520, 0.18, 'triangle', 0.05],
  phaseReady: [740, 0.14, 'triangle', 0.04],
  denied: [200, 0.1, 'square', 0.03],
  win: [1046, 0.5, 'sine', 0.06],
  start: [587, 0.16, 'triangle', 0.04],
};

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  play(name) {
    if (this.muted || !this.ctx) return;
    const spec = NOTE[name];
    if (!spec) return;
    const [freq, seconds, wave, gain] = spec;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    if (name === 'win' || name === 'key' || name === 'gem') {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, t + seconds);
    }
    if (name === 'blast' || name === 'hurt') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.5), t + seconds);
    }
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
