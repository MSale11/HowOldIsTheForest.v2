export class Soundscape {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.lastTick = 0;
  }

  start() {
    if (this.context) {
      this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.context.destination);
    const length = this.context.sampleRate * 3;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let previous = 0;
    for (let index = 0; index < length; index += 1) {
      previous = previous * 0.985 + (Math.random() * 2 - 1) * 0.015;
      data[index] = previous * 3;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    const gain = this.context.createGain();
    gain.gain.value = 0.12;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.context) this.master.gain.setTargetAtTime(muted ? 0 : 0.7, this.context.currentTime, 0.03);
  }

  tone(frequency, duration = 0.12, type = 'sine', volume = 0.08, endFrequency = null) {
    if (!this.context || !this.master || this.muted) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  noise(duration = 0.12, volume = 0.08, frequency = 900) {
    if (!this.context || !this.master || this.muted) return;
    const length = Math.ceil(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  ping() {
    this.tone(740, 0.18, 'sine', 0.07, 1120);
    setTimeout(() => this.tone(1040, 0.16, 'sine', 0.04), 90);
  }

  tick() {
    const now = performance.now();
    if (now - this.lastTick < 45) return;
    this.lastTick = now;
    this.tone(1250, 0.025, 'square', 0.018);
  }

  mark() {
    this.tone(420, 0.12, 'triangle', 0.08, 620);
    setTimeout(() => this.tone(840, 0.28, 'sine', 0.06), 80);
  }

  saw(hit) {
    this.noise(0.14, hit ? 0.12 : 0.07, hit ? 1250 : 620);
    this.tone(hit ? 180 : 110, 0.09, 'sawtooth', 0.025);
  }

  fall() {
    this.noise(0.65, 0.2, 180);
    this.tone(70, 0.5, 'sine', 0.16, 38);
  }

  build() {
    this.noise(0.07, 0.07, 1500);
    this.tone(330, 0.08, 'triangle', 0.05, 440);
  }

  delivery() {
    this.tone(523, 0.16, 'sine', 0.07);
    setTimeout(() => this.tone(659, 0.18, 'sine', 0.07), 100);
    setTimeout(() => this.tone(784, 0.3, 'sine', 0.08), 200);
  }

  launch() {
    this.noise(0.8, 0.09, 300);
    this.tone(110, 0.8, 'sawtooth', 0.05, 440);
    setTimeout(() => this.delivery(), 500);
  }

  error() {
    this.tone(150, 0.16, 'square', 0.035, 120);
  }
}
