/*
 * Sugarslope - sound effects and a little tune, made on the fly with the
 * Web Audio API. No sound files.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Audio = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MUTE_KEY = 'sugarslope.muted';

  // A cheerful loop: four chords, eight steps each.
  const CHORDS = [
    [60, 64, 67], // C
    [57, 60, 64], // A minor
    [65, 69, 72], // F
    [67, 71, 74], // G
  ];
  const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
  const TUNE = [72, -1, 76, 74, 72, -1, 69, -1, 69, 72, -1, 76, 77, -1, 76, 74,
    77, -1, 76, 72, 74, -1, 72, -1, 74, 76, -1, 79, 76, -1, 74, -1];

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  class Sound {
    constructor(storage) {
      this.ctx = null;
      this.master = null;
      this.storage = storage || null;
      this.muted = false;
      try { this.muted = !!(storage && storage.getItem(MUTE_KEY) === '1'); } catch (e) { /* no storage */ }
      this.rollGain = null;
      this.rollFilter = null;
      this.musicOn = false;
      this.musicTimer = null;
      this.nextNote = 0;
      this.step = 0;
    }

    /** Browsers only allow sound after a click or key press. */
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      // Rolling sound: soft filtered noise, louder with speed.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let k = 0; k < len; k++) {
        last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
        data[k] = last * 4;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      this.rollFilter = this.ctx.createBiquadFilter();
      this.rollFilter.type = 'lowpass';
      this.rollFilter.frequency.value = 300;
      this.rollGain = this.ctx.createGain();
      this.rollGain.gain.value = 0;
      src.connect(this.rollFilter);
      this.rollFilter.connect(this.rollGain);
      this.rollGain.connect(this.master);
      src.start();
    }

    setMuted(m) {
      this.muted = !!m;
      try { if (this.storage) this.storage.setItem(MUTE_KEY, this.muted ? '1' : '0'); } catch (e) { /* ignore */ }
      if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
      return this.muted;
    }

    toggleMute() { return this.setMuted(!this.muted); }

    tone(freq, dur, type, vol, slideTo, when) {
      if (!this.ctx) return;
      const t = when || this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    noise(dur, vol, freq) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len);
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq || 1200;
      const g = this.ctx.createGain();
      g.gain.value = vol || 0.3;
      s.connect(f);
      f.connect(g);
      g.connect(this.master);
      s.start(t);
    }

    play(name, strength) {
      if (!this.ctx) return;
      const s = Math.min(1, (strength || 5) / 8);
      switch (name) {
        case 'bump': this.tone(140, 0.12, 'triangle', 0.15 + s * 0.2, 90); break;
        case 'thud': this.tone(110, 0.15, 'sine', 0.3, 60); break;
        case 'boing': this.tone(300, 0.25, 'sine', 0.25, 700); break;
        case 'whack': this.tone(220, 0.1, 'square', 0.12, 120); this.noise(0.08, 0.2, 800); break;
        case 'star':
          this.tone(988, 0.12, 'triangle', 0.2);
          this.tone(1319, 0.2, 'triangle', 0.2, null, this.ctx.currentTime + 0.08);
          break;
        case 'fizz': this.noise(0.5, 0.35, 3000); this.tone(400, 0.4, 'sine', 0.1, 1200); break;
        case 'crack': this.noise(0.25, 0.3, 600); break;
        case 'crunch': this.noise(0.45, 0.5, 2200); this.tone(500, 0.3, 'square', 0.1, 80); break;
        case 'fell': this.tone(900, 0.9, 'sine', 0.2, 120); break;
        case 'go': this.tone(880, 0.3, 'triangle', 0.25); break;
        case 'ready': this.tone(440, 0.15, 'triangle', 0.2); break;
        case 'tick': this.tone(1200, 0.05, 'square', 0.06); break;
        case 'clear': {
          const t = this.ctx.currentTime;
          [72, 76, 79, 84].forEach((n, k) => this.tone(midi(n), 0.25, 'triangle', 0.22, null, t + k * 0.11));
          break;
        }
        case 'timeup': {
          const t = this.ctx.currentTime;
          [67, 63, 60].forEach((n, k) => this.tone(midi(n), 0.35, 'triangle', 0.22, null, t + k * 0.22));
          break;
        }
        case 'finished': {
          const t = this.ctx.currentTime;
          [72, 76, 79, 84, 79, 84, 88].forEach((n, k) => this.tone(midi(n), 0.3, 'triangle', 0.22, null, t + k * 0.12));
          break;
        }
        default: break;
      }
    }

    /** Called every frame with the ball's speed. */
    roll(speed, grounded) {
      if (!this.ctx || !this.rollGain) return;
      const v = grounded ? Math.min(1, speed / 9) : 0;
      const t = this.ctx.currentTime;
      this.rollGain.gain.setTargetAtTime(v * 0.35, t, 0.05);
      this.rollFilter.frequency.setTargetAtTime(200 + v * 900, t, 0.05);
    }

    startMusic() {
      if (!this.ctx || this.musicOn) return;
      this.musicOn = true;
      this.nextNote = this.ctx.currentTime + 0.1;
      this.step = 0;
      const tick = () => {
        if (!this.musicOn) return;
        while (this.nextNote < this.ctx.currentTime + 0.25) {
          this.scheduleStep(this.step, this.nextNote);
          this.step = (this.step + 1) % 32;
          this.nextNote += 0.17;
        }
      };
      this.musicTimer = setInterval(tick, 60);
      tick();
    }

    stopMusic() {
      this.musicOn = false;
      if (this.musicTimer) clearInterval(this.musicTimer);
      this.musicTimer = null;
    }

    scheduleStep(step, t) {
      const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
      const n = chord[ARP[step % 8]];
      this.tone(midi(n), 0.14, 'triangle', 0.05, null, t);
      if (step % 4 === 0) this.tone(midi(chord[0] - 24), 0.3, 'sine', 0.12, null, t);
      const m = TUNE[step];
      if (m > 0) this.tone(midi(m), 0.16, 'square', 0.025, null, t);
    }
  }

  return { Sound, midi, CHORDS, TUNE };
});
