import type { Character } from '../cast/characters.ts';
import type { Theme } from '../stage/themes.ts';

/** Som todo sintetizado: cartas, madeira, vozes e música. Não há ficheiros para carregar. */

export type Tension = 'menu' | 'pairs' | 'rush' | 'round' | 'war' | 'end';

interface Levels {
  readonly music: number;
  readonly effects: number;
  readonly voices: number;
}

const STEPS = 16;

export class Sound {
  #context: AudioContext | null = null;
  #master!: GainNode;
  #music!: GainNode;
  #effects!: GainNode;
  #voices!: GainNode;
  #room!: ConvolverNode;
  #noise!: AudioBuffer;
  #levels: Levels = { music: 0.5, effects: 0.8, voices: 0.7 };
  #theme: Theme['music'] = { root: 220, tempo: 90, scale: [0, 3, 5, 7, 10] };
  #tension: Tension = 'menu';
  #step = 0;
  #nextAt = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  /** Os browsers só deixam tocar depois de um gesto. */
  unlock(): void {
    if (this.#context) {
      if (this.#context.state === 'suspended') void this.#context.resume();
      return;
    }
    const context = new AudioContext();
    this.#context = context;
    this.#master = context.createGain();
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.001;
    this.#master.gain.value = 0.8;
    this.#master.connect(limiter).connect(context.destination);
    this.#noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = this.#noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.#room = context.createConvolver();
    const tail = context.createBuffer(2, context.sampleRate * 1.6, context.sampleRate);
    for (const c of [0, 1]) {
      const channel = tail.getChannelData(c);
      for (let i = 0; i < channel.length; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length) ** 3.2;
    }
    this.#room.buffer = tail;
    const wet = context.createGain();
    wet.gain.value = 0.22;
    this.#room.connect(wet).connect(this.#master);
    const bus = () => {
      const gain = context.createGain();
      gain.connect(this.#master);
      gain.connect(this.#room);
      return gain;
    };
    this.#music = bus();
    this.#effects = bus();
    this.#voices = bus();
    this.levels(this.#levels);
    this.#nextAt = context.currentTime + 0.1;
    this.#timer = setInterval(() => this.#compose(), 60);
  }

  levels(levels: Levels): void {
    this.#levels = levels;
    if (!this.#context) return;
    this.#music.gain.value = levels.music * 0.5;
    this.#effects.gain.value = levels.effects;
    this.#voices.gain.value = levels.voices * 0.85;
  }

  setTheme(theme: Theme): void {
    this.#theme = theme.music;
  }

  setTension(tension: Tension): void {
    this.#tension = tension;
  }

  /** Silêncio quando o separador fica escondido. */
  sleep(asleep: boolean): void {
    if (!this.#context) return;
    if (asleep) void this.#context.suspend();
    else void this.#context.resume();
  }

  dispose(): void {
    clearInterval(this.#timer);
    void this.#context?.close();
    this.#context = null;
  }

  // ---------- Blocos ----------

  #tone(out: AudioNode, wave: OscillatorType, from: number, to: number, time: number, gain: number, delay = 0, attack = 0.004): void {
    const context = this.#context;
    if (!context) return;
    const at = context.currentTime + delay;
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + time);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, at + time);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + time + 0.05);
  }

  #hiss(out: AudioNode, type: BiquadFilterType, from: number, to: number, time: number, gain: number, delay = 0, q = 1): void {
    const context = this.#context;
    if (!context) return;
    const at = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = this.#noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + time);
    const env = context.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + time);
    source.connect(filter).connect(env).connect(out);
    source.start(at, Math.random() * 0.5);
    source.stop(at + time + 0.02);
  }

  // ---------- Efeitos ----------

  /** Carta a deslizar no tampo. */
  slide(power = 1): void {
    this.#hiss(this.#effects, 'bandpass', 2400, 900, 0.13, 0.36 * power, 0, 0.8);
  }

  flip(): void {
    this.#hiss(this.#effects, 'bandpass', 1500, 5200, 0.07, 0.26, 0, 1.4);
    this.#hiss(this.#effects, 'highpass', 3000, 2000, 0.03, 0.22, 0.07);
  }

  tick(): void {
    this.#hiss(this.#effects, 'highpass', 5000, 3000, 0.02, 0.12);
  }

  land(power = 1): void {
    this.#hiss(this.#effects, 'lowpass', 1800, 300, 0.09, 0.4 * power);
    this.#tone(this.#effects, 'sine', 150, 62, 0.13, 0.34 * power);
  }

  slam(power = 1): void {
    this.#tone(this.#effects, 'sine', 130, 34, 0.5, 0.7 * power);
    this.#tone(this.#effects, 'triangle', 240, 60, 0.16, 0.4 * power);
    this.#hiss(this.#effects, 'lowpass', 3400, 160, 0.28, 0.6 * power);
    this.#hiss(this.#effects, 'highpass', 4000, 2600, 0.05, 0.25 * power);
  }

  pull(tension: number): void {
    this.#hiss(this.#effects, 'bandpass', 700 + tension * 1500, 600 + tension * 1300, 0.05, 0.3, 0, 3);
  }

  pair(): void {
    [0, 4, 7, 12].forEach((n, i) => this.#tone(this.#effects, 'triangle', note(523, n), note(523, n), 0.32, 0.17, i * 0.055));
  }

  miss(): void {
    this.#tone(this.#effects, 'sawtooth', 196, 178, 0.2, 0.09);
    this.#tone(this.#effects, 'sawtooth', 156, 128, 0.34, 0.1, 0.15);
  }

  special(): void {
    [0, 5, 9, 12, 17].forEach((n, i) => this.#tone(this.#effects, 'sine', note(784, n), note(784, n), 0.6, 0.13, i * 0.045));
    this.#hiss(this.#effects, 'highpass', 6000, 9000, 0.7, 0.05);
  }

  win(): void {
    [0, 4, 7, 12, 16].forEach((n, i) => this.#tone(this.#effects, 'triangle', note(392, n), note(392, n), 0.45, 0.18, i * 0.07));
  }

  lose(): void {
    [0, -2, -5, -9].forEach((n, i) => this.#tone(this.#effects, 'triangle', note(330, n), note(330, n - 0.4), 0.5, 0.15, i * 0.14));
  }

  alarm(): void {
    for (let i = 0; i < 3; i++) this.#tone(this.#effects, 'square', 660, 880, 0.12, 0.1, i * 0.14);
    this.slam(0.8);
  }

  /** Entrada da guerra: taiko, metal e um acorde grave. */
  war(): void {
    this.slam(1.2);
    for (const [i, n] of [0, 1, 6].entries()) this.#tone(this.#effects, 'sawtooth', note(98, n), note(98, n), 1.5, 0.13, 0.03 * i, 0.02);
    this.#hiss(this.#effects, 'bandpass', 5200, 1800, 0.9, 0.2, 0, 6);
    this.#tone(this.#effects, 'sine', 110, 36, 0.5, 0.8, 0.24);
    this.#tone(this.#effects, 'sine', 110, 36, 0.6, 0.8, 0.44);
  }

  riser(seconds: number): void {
    this.#hiss(this.#effects, 'bandpass', 300, 3600, seconds, 0.001 + 0.12, 0, 2);
    this.#tone(this.#effects, 'sawtooth', 110, 330, seconds, 0.05, 0, seconds * 0.9);
  }

  heartbeat(): void {
    this.#tone(this.#effects, 'sine', 74, 42, 0.16, 0.65);
    this.#tone(this.#effects, 'sine', 66, 38, 0.2, 0.5, 0.17);
  }

  fanfare(): void {
    const line = [0, 0, 0, 5, 9, 12, 9, 12];
    line.forEach((n, i) => {
      this.#tone(this.#effects, 'sawtooth', note(262, n), note(262, n), i === 7 ? 1.4 : 0.24, 0.12, i * 0.15, 0.02);
      this.#tone(this.#effects, 'triangle', note(524, n), note(524, n), i === 7 ? 1.4 : 0.24, 0.12, i * 0.15);
    });
  }

  eliminated(): void {
    this.slam(0.9);
    [0, -3, -7, -12].forEach((n, i) => this.#tone(this.#effects, 'sawtooth', note(220, n), note(220, n - 1), 0.7, 0.1, 0.2 + i * 0.22, 0.03));
  }

  button(): void {
    this.#tone(this.#effects, 'triangle', 620, 880, 0.08, 0.16);
    this.#hiss(this.#effects, 'highpass', 4000, 6000, 0.04, 0.1);
  }

  /** Voz sem palavras: uma sílaba por cada par de letras, no tom de cada uma. */
  speak(character: Character, line: string): number {
    const { pitch, spread, rate } = character.voice;
    const syllables = Math.min(26, Math.max(2, Math.round(line.replace(/[^\p{L}]/gu, '').length / 2.4)));
    const gap = 3.1 / rate;
    const context = this.#context;
    if (context && this.#levels.voices > 0) {
      const question = line.trim().endsWith('?');
      for (let i = 0; i < syllables; i++) {
        const t = i / syllables;
        const at = context.currentTime + i * gap;
        const f = pitch + Math.sin(i * 2.4 + line.length) * spread * 0.5 + (question ? t * spread : -t * spread * 0.4);
        const osc = context.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, at);
        osc.frequency.linearRampToValueAtTime(f * (question && i === syllables - 1 ? 1.25 : 0.94), at + gap);
        const vowel = VOWELS[(line.charCodeAt(i % line.length) + i) % VOWELS.length]!;
        const env = context.createGain();
        env.gain.setValueAtTime(0.0001, at);
        env.gain.linearRampToValueAtTime(0.5, at + gap * 0.22);
        env.gain.linearRampToValueAtTime(0.0001, at + gap * 0.92);
        for (const formant of vowel) {
          const filter = context.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = formant * (0.86 + pitch / 1100);
          filter.Q.value = 7;
          osc.connect(filter).connect(env);
        }
        env.connect(this.#voices);
        osc.start(at);
        osc.stop(at + gap);
      }
    }
    return syllables * gap;
  }

  // ---------- Música ----------

  /** Um compasso escrito à medida que se joga: a tensão acrescenta instrumentos. */
  #compose(): void {
    const context = this.#context;
    if (!context || context.state !== 'running') return;
    const pace = { menu: 0.86, pairs: 1, rush: 1.5, round: 1.08, war: 1.3, end: 0.8 }[this.#tension];
    const beat = 60 / (this.#theme.tempo * pace) / 4;
    if (this.#nextAt < context.currentTime - 0.5) this.#nextAt = context.currentTime + 0.05;
    while (this.#nextAt < context.currentTime + 0.18) {
      this.#playStep(this.#step, this.#nextAt - context.currentTime, beat);
      this.#nextAt += beat * (this.#step % 2 ? 0.9 : 1.1);
      this.#step = (this.#step + 1) % (STEPS * 8);
    }
  }

  #playStep(step: number, delay: number, beat: number): void {
    const { root, scale } = this.#theme;
    const tension = this.#tension;
    const at = Math.max(0, delay);
    const local = step % STEPS;
    const bar = Math.floor(step / STEPS);
    const degree = [0, 0, 3, 2, 0, 4, 3, 1][bar]!;
    const chord = (n: number) => note(root / 2, scale[(degree + n) % scale.length]! + 12 * Math.floor((degree + n) / scale.length));
    const hard = tension === 'war' || tension === 'rush';
    const out = this.#music;

    if (local === 0) for (const n of [0, 2, 4]) this.#tone(out, 'triangle', chord(n), chord(n), beat * 15, hard ? 0.09 : 0.14, at, 0.12);
    if (tension !== 'menu' && tension !== 'end') {
      if (hard ? local % 4 === 0 : local === 0 || local === 7 || local === 10) this.#tone(out, 'sine', 120, 42, 0.2, 0.75, at);
      if (local === 4 || local === 12) this.#hiss(out, 'bandpass', 1900, 900, 0.14, 0.42, at, 0.8);
      if (local % 2 === 0 || hard) this.#hiss(out, 'highpass', 8000, 7000, 0.035, local % 4 === 2 ? 0.16 : 0.08, at);
    } else if (local === 0 || local === 10) {
      this.#tone(out, 'sine', 96, 44, 0.22, 0.4, at);
    }
    if (local % (hard ? 2 : 4) === 0 || local === 6) {
      this.#tone(out, hard ? 'sawtooth' : 'triangle', chord(0) / 2, chord(0) / 2, beat * 1.7, hard ? 0.24 : 0.4, at, 0.01);
    }
    const melody = [0, -1, 2, -1, 4, 3, -1, 2, 5, -1, 4, -1, 2, 3, 1, -1][(local + bar * 5) % 16]!;
    if (melody >= 0 && (tension !== 'menu' || local % 4 === 0)) {
      const f = chord(melody) * 4;
      this.#tone(out, 'sine', f, f, beat * 3, 0.1, at, 0.005);
      this.#tone(out, 'triangle', f * 2, f * 2, beat * 1.2, 0.022, at, 0.003);
    }
    if (tension === 'war' && local % 8 === 0) this.#tone(out, 'sawtooth', chord(0) * 2, chord(1) * 2, beat * 6, 0.05, at, 0.05);
  }
}

const note = (base: number, semitones: number): number => base * 2 ** (semitones / 12);

const VOWELS: readonly (readonly [number, number])[] = [
  [740, 1180], [530, 1840], [300, 2300], [460, 900], [350, 700],
];
