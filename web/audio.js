// Single square-wave voice matching Capybara's Paradise PWM buzzer output.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.osc = null;
    this.gain = null;
    this.enabled = true;
    this.volume = 0.6;
    this.hz = 0;
    this.started = false;
    this.mutedByPause = false;
  }

  async ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try { await this.ctx.resume(); } catch (_) { /* user gesture may be required */ }
      }
      return;
    }
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    this.osc = this.ctx.createOscillator();
    this.osc.type = 'square';
    this.osc.frequency.value = 440;
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    // A gentle low-pass keeps the buzzer from being painfully harsh on a phone.
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 7000;
    this.osc.connect(this.filter);
    this.filter.connect(this.gain);
    this.gain.connect(this.ctx.destination);
    this.osc.start();
    this.started = true;
    this.apply(0.01);
    try { await this.ctx.resume(); } catch (_) { /* ignore */ }
  }

  setEnabled(value) {
    this.enabled = !!value;
    this.apply(0.01);
  }

  setPaused(paused) {
    this.mutedByPause = !!paused;
    this.apply(0.01);
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value)));
    this.apply(0.01);
  }

  setNote(hz) {
    this.hz = Number.isFinite(hz) && hz > 0 ? hz : 0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.hz > 0) {
      this.osc.frequency.setTargetAtTime(this.hz, now, 0.003);
    }
    this.apply(0.008);
  }

  apply(time = 0.01) {
    if (!this.gain || !this.ctx) return;
    const target = this.enabled && !this.mutedByPause && this.hz > 0 ? this.volume * 0.14 : 0;
    this.gain.gain.setTargetAtTime(target, this.ctx.currentTime, time);
  }

  async resume() {
    if (!this.ctx) return;
    try { await this.ctx.resume(); } catch (_) { /* ignore */ }
  }

  suspend() {
    if (!this.ctx) return;
    // Do not suspend the context here: short page changes would require another
    // user gesture on iOS. Muting with gain keeps resume reliable.
    this.apply(0.001);
  }
}
