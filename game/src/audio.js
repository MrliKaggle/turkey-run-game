// Every sound in the game, synthesized with the Web Audio API — no audio
// files, no network. The context is created on the first user gesture, so the
// game stays silent (and error-free) until the player interacts.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  /** Create (or resume) the audio context. Call from a user gesture. */
  unlock() {
    try {
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        this.context = new AudioContext();
      }
      if (this.context.state === 'suspended') void this.context.resume();
    } catch {
      this.context = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopMusic();
    return this.muted;
  }

  /** One oscillator blip: frequency slide, shape and length. */
  blip({ from = 440, to = null, seconds = 0.12, type = 'sine', gain = 0.12, delay = 0 }) {
    if (!this.context || this.muted) return;
    try {
      const start = this.context.currentTime + delay;
      const osc = this.context.createOscillator();
      const amp = this.context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, start);
      if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(amp).connect(this.context.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    } catch {
      /* audio is decoration; never break the game */
    }
  }

  /** A burst of filtered noise, for thuds and flaps. */
  noise({ seconds = 0.15, gain = 0.15, delay = 0, low = 400 }) {
    if (!this.context || this.muted) return;
    try {
      const start = this.context.currentTime + delay;
      const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = low;
      const amp = this.context.createGain();
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      source.connect(filter).connect(amp).connect(this.context.destination);
      source.start(start);
    } catch {
      /* audio is decoration; never break the game */
    }
  }

  gobble() {
    // Two quick descending clucks, the turkey's signature — soft triangle
    // now, so it reads as a gobble instead of a buzz.
    this.blip({ from: 620, to: 320, seconds: 0.09, type: 'triangle', gain: 0.05 });
    this.blip({ from: 520, to: 260, seconds: 0.11, type: 'triangle', gain: 0.05, delay: 0.1 });
  }

  jump() {
    this.blip({ from: 280, to: 620, seconds: 0.16, type: 'triangle', gain: 0.08 });
    this.noise({ seconds: 0.12, gain: 0.025, low: 1200 }); // soft whoosh
  }

  slide() {
    this.noise({ seconds: 0.18, gain: 0.08, low: 900 });
  }

  dash() {
    this.noise({ seconds: 0.22, gain: 0.1, low: 1800 });
    this.blip({ from: 300, to: 900, seconds: 0.2, type: 'triangle', gain: 0.04 });
  }

  pickup() {
    this.blip({ from: 880, to: 1320, seconds: 0.1, type: 'sine', gain: 0.08 });
    this.blip({ from: 1760, seconds: 0.08, type: 'sine', gain: 0.03, delay: 0.03 });
  }

  wishbone() {
    [660, 880, 1100].forEach((f, i) => this.blip({ from: f, seconds: 0.12, gain: 0.07, delay: i * 0.07 }));
  }

  thud() {
    this.noise({ seconds: 0.25, gain: 0.14, low: 300 });
    this.blip({ from: 160, to: 60, seconds: 0.25, type: 'sine', gain: 0.12 });
  }

  alarm() {
    this.blip({ from: 700, to: 700, seconds: 0.12, type: 'triangle', gain: 0.05 });
    this.blip({ from: 700, to: 700, seconds: 0.12, type: 'triangle', gain: 0.05, delay: 0.18 });
  }

  /** The oven vent about to roar: a rising steam hiss, once per flare-up. */
  hiss() {
    this.noise({ seconds: 0.35, gain: 0.05, low: 2600 });
    this.blip({ from: 900, to: 1800, seconds: 0.25, type: 'sine', gain: 0.03 });
  }

  /** Ducking into the hay: a soft rustle as the stalks close over. */
  hide() {
    this.noise({ seconds: 0.25, gain: 0.06, low: 700 });
    this.blip({ from: 300, to: 180, seconds: 0.15, type: 'sine', gain: 0.03, delay: 0.05 });
  }

  /** An acorn decoy goes over the shoulder: a toss, then a thud as the
   * farmer stops to sniff it. */
  decoy() {
    this.blip({ from: 500, to: 900, seconds: 0.12, type: 'triangle', gain: 0.06 });
    this.noise({ seconds: 0.12, gain: 0.08, low: 500, delay: 0.14 });
    this.blip({ from: 220, to: 140, seconds: 0.14, type: 'sine', gain: 0.08, delay: 0.14 });
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.blip({ from: f, seconds: 0.22, type: 'triangle', gain: 0.09, delay: i * 0.13 }),
    );
  }

  sting() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.blip({ from: f, seconds: 0.25, type: 'triangle', gain: 0.05, delay: i * 0.16 }),
    );
  }

  /** A tiny plucky banjo-ish loop for the run, over a soft ambient bed:
   *  a low pad chord every bar, a breath of wind, and — outdoors — the
   *  odd distant bird. Stops itself when muted. */
  startMusic() {
    if (!this.context || this.muted || this.musicTimer !== null) return;
    const riff = [262, 330, 392, 330, 294, 330, 392, 494];
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.context) return;
      const note = riff[this.musicStep % riff.length];
      this.blip({ from: note, seconds: 0.16, type: 'triangle', gain: 0.035 });
      if (this.musicStep % 4 === 2) this.blip({ from: note / 2, seconds: 0.2, type: 'sine', gain: 0.04 });
      if (this.musicStep % 8 === 0) {
        // Soft pad: root + fifth, long and quiet.
        this.blip({ from: 131, seconds: 0.9, type: 'sine', gain: 0.025 });
        this.blip({ from: 196, seconds: 0.9, type: 'sine', gain: 0.02 });
      }
      if (this.musicStep % 16 === 8) this.noise({ seconds: 0.6, gain: 0.012, low: 320 }); // wind
      if (this.musicStep % 32 === 24) {
        // A distant bird, two quick chirps.
        this.blip({ from: 2400, to: 2900, seconds: 0.07, type: 'sine', gain: 0.018 });
        this.blip({ from: 2600, to: 3100, seconds: 0.06, type: 'sine', gain: 0.015, delay: 0.12 });
      }
      this.musicStep += 1;
    }, 210);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
