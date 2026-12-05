// Word Quarry — procedural sound effects. No audio files: every sound is
// a tiny WebAudio synth voice. The context starts suspended until the
// player's first gesture, and resumes on it.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Picking a tile: the pitch climbs with the path length.
  pick(step) {
    this.tone(320 + step * 45, 0.09, 'triangle');
  }

  unpick() {
    this.tone(220, 0.07, 'triangle', 0, 160);
  }

  // A mined word: a bright little arpeggio, higher for longer words.
  mine(wordLength) {
    const notes = [523, 659, 784, 1047];
    notes.slice(0, Math.min(4, 2 + wordLength - 3)).forEach((f, i) => {
      this.tone(f, 0.14, 'sine', i * 0.06);
    });
  }

  // A chained word rings a fifth higher.
  chain() {
    this.tone(784, 0.12, 'sine', 0);
    this.tone(1175, 0.2, 'sine', 0.07);
  }

  invalid() {
    this.tone(160, 0.16, 'sawtooth', 0, 110);
  }

  shuffle() {
    [300, 380, 460].forEach((f, i) => this.tone(f, 0.07, 'triangle', i * 0.05));
  }

  tick() {
    this.tone(880, 0.05, 'square');
  }

  over() {
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'sine', i * 0.14));
  }
}
