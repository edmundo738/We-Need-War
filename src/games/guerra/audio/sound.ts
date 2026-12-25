import type { Character, CharacterId, Mood } from '../cast/characters.ts';
import type { Theme, ThemeId } from '../stage/themes.ts';

/** Som cinematográfico: foley orgânico de cartas/madeira, acústica e ambiente por sala, música adaptativa e vozes expressivas espacializadas. */

export type Tension = 'menu' | 'pairs' | 'rush' | 'round' | 'war' | 'end';

interface Levels {
  readonly music: number;
  readonly effects: number;
  readonly voices: number;
}

interface RoomProfile {
  readonly tailSeconds: number;
  readonly damp: number;
  readonly voiceWet: number;
  readonly earlyDelayMs: number;
  readonly earlyGain: number;
  readonly airFreq: number;
  readonly airQ: number;
  readonly airGain: number;
  readonly humFreq: number;
  readonly humGain: number;
}

const ROOM_PROFILES: Readonly<Record<ThemeId, RoomProfile>> = {
  toquio: {
    tailSeconds: 1.18, damp: 0.62, voiceWet: 0.25, earlyDelayMs: 19, earlyGain: 0.14,
    airFreq: 2100, airQ: 0.55, airGain: 0.042, humFreq: 86, humGain: 0.014,
  },
  casino: {
    tailSeconds: 1.85, damp: 0.68, voiceWet: 0.32, earlyDelayMs: 28, earlyGain: 0.17,
    airFreq: 1050, airQ: 0.7, airGain: 0.028, humFreq: 74, humGain: 0.018,
  },
  mansao: {
    tailSeconds: 1.55, damp: 0.64, voiceWet: 0.28, earlyDelayMs: 24, earlyGain: 0.15,
    airFreq: 1650, airQ: 0.8, airGain: 0.024, humFreq: 92, humGain: 0.01,
  },
  cidade: {
    tailSeconds: 1.25, damp: 0.52, voiceWet: 0.22, earlyDelayMs: 34, earlyGain: 0.12,
    airFreq: 920, airQ: 0.45, airGain: 0.036, humFreq: 68, humGain: 0.022,
  },
};

export interface SpeakOptions {
  /** Posição estéreo de -1 (esquerda) a +1 (direita), vinda da cadeira em 3D. */
  readonly pan?: number;
  /** Chamado no instante exacto em que o áudio real começa a tocar. */
  readonly onStart?: (seconds: number) => void;
  /** Chamado quando a fala real termina. */
  readonly onEnd?: () => void;
  /** Chamado se não houver áudio (silenciado, erro ou limite temporário) para mostrar o balão sem bloquear o jogo. */
  readonly onFallback?: () => void;
}

const STEPS = 16;
const MAX_VOICE_CACHE = 220;

export class Sound {
  #context: AudioContext | null = null;
  #master!: GainNode;
  #music!: GainNode;
  #ambience!: GainNode;
  #effects!: GainNode;
  #voices!: GainNode;
  #voiceSend!: GainNode;
  #room!: ConvolverNode;
  #roomWet!: GainNode;
  #noise!: AudioBuffer;
  #airSource: AudioBufferSourceNode | null = null;
  #airFilter: BiquadFilterNode | null = null;
  #airGain: GainNode | null = null;
  #humOsc: OscillatorNode | null = null;
  #humGain: GainNode | null = null;

  #levels: Levels = { music: 0.5, effects: 0.8, voices: 0.7 };
  #themeId: ThemeId = 'toquio';
  #theme: Theme['music'] = { root: 220, tempo: 90, scale: [0, 3, 5, 7, 10] };
  #tension: Tension = 'menu';
  #step = 0;
  #nextAt = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  readonly #voiceCache = new Map<string, AudioBuffer>();
  readonly #voiceInFlight = new Map<string, Promise<AudioBuffer | null>>();
  #activeVoice: AudioBufferSourceNode | null = null;
  /** Sílabas da voz de recurso, quando não há áudio do servidor. */
  #talk: OscillatorNode[] = [];
  #talkTimer: ReturnType<typeof setTimeout> | undefined;
  #voiceAbort: AbortController | null = null;
  #voiceRun = 0;
  #voiceCooldownUntil = 0;
  #duckTimer: ReturnType<typeof setTimeout> | undefined;
  #lastVoiceError: string | null = null;

  get lastVoiceError(): string | null {
    return this.#lastVoiceError;
  }

  get speaking(): boolean {
    return this.#activeVoice !== null || this.#talk.length > 0;
  }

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
    limiter.threshold.value = -11;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    this.#master.gain.value = 0.88;
    this.#master.connect(limiter).connect(context.destination);

    // Ruído suave rosado (muito mais natural que ruído branco para salas e chuva).
    const noiseLen = context.sampleRate * 3;
    this.#noise = context.createBuffer(1, noiseLen, context.sampleRate);
    const data = this.#noise.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }

    this.#room = context.createConvolver();
    this.#roomWet = context.createGain();
    this.#roomWet.gain.value = 0.24;
    this.#room.connect(this.#roomWet).connect(this.#master);

    const bus = (sendLevel = 1) => {
      const gain = context.createGain();
      gain.connect(this.#master);
      const send = context.createGain();
      send.gain.value = sendLevel;
      gain.connect(send).connect(this.#room);
      return { gain, send };
    };

    const musicBus = bus(0.68);
    const ambBus = bus(0.45);
    const fxBus = bus(0.85);
    const voiceBus = bus(ROOM_PROFILES[this.#themeId].voiceWet);
    this.#music = musicBus.gain;
    this.#ambience = ambBus.gain;
    this.#effects = fxBus.gain;
    this.#voices = voiceBus.gain;
    this.#voiceSend = voiceBus.send;

    this.#buildAmbience();
    this.#applyRoom(this.#themeId);
    this.levels(this.#levels);
    this.#nextAt = context.currentTime + 0.1;
    this.#timer = setInterval(() => this.#compose(), 60);
  }

  #buildAmbience(): void {
    const context = this.#context;
    if (!context) return;

    const air = context.createBufferSource();
    air.buffer = this.#noise;
    air.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    const airGain = context.createGain();
    airGain.gain.value = 0.0001;
    air.connect(filter).connect(airGain).connect(this.#ambience);
    air.start();
    this.#airSource = air;
    this.#airFilter = filter;
    this.#airGain = airGain;

    const hum = context.createOscillator();
    hum.type = 'sine';
    const humGain = context.createGain();
    humGain.gain.value = 0.0001;
    hum.connect(humGain).connect(this.#ambience);
    hum.start();
    this.#humOsc = hum;
    this.#humGain = humGain;
  }

  #applyRoom(themeId: ThemeId): void {
    const context = this.#context;
    if (!context) return;
    const profile = ROOM_PROFILES[themeId];

    // Reconstrói a resposta ao impulso da sala (quente, amortecida, sem brilho metálico).
    const tailLength = Math.floor(context.sampleRate * profile.tailSeconds);
    const tail = context.createBuffer(2, tailLength, context.sampleRate);
    for (const c of [0, 1]) {
      const channel = tail.getChannelData(c);
      let prev = 0;
      for (let i = 0; i < channel.length; i++) {
        const progress = i / channel.length;
        const attack = Math.min(1, i / (context.sampleRate * 0.015));
        const decay = (1 - progress) ** 3.1;
        const sample = (Math.random() * 2 - 1) * attack * decay;
        prev = prev * profile.damp + sample * (1 - profile.damp);
        channel[i] = prev;
      }
    }
    this.#room.buffer = tail;
    this.#voiceSend.gain.setTargetAtTime(profile.voiceWet, context.currentTime, 0.25);

    const now = context.currentTime;
    if (this.#airFilter && this.#airGain) {
      this.#airFilter.frequency.setTargetAtTime(profile.airFreq, now, 0.4);
      this.#airFilter.Q.setTargetAtTime(profile.airQ, now, 0.4);
      this.#airGain.gain.setTargetAtTime(profile.airGain, now, 0.6);
    }
    if (this.#humOsc && this.#humGain) {
      this.#humOsc.frequency.setTargetAtTime(profile.humFreq, now, 0.4);
      this.#humGain.gain.setTargetAtTime(profile.humGain, now, 0.6);
    }
  }

  levels(levels: Levels): void {
    this.#levels = levels;
    if (!this.#context) return;
    const now = this.#context.currentTime;
    this.#music.gain.setTargetAtTime(levels.music * 0.42, now, 0.05);
    this.#ambience.gain.setTargetAtTime(Math.max(levels.music * 0.55, levels.effects * 0.28), now, 0.08);
    this.#effects.gain.value = levels.effects;
    this.#voices.gain.value = levels.voices * 1.18;
    if (levels.voices <= 0) this.stopVoice();
  }

  setTheme(theme: Theme): void {
    this.#themeId = theme.id;
    this.#theme = theme.music;
    if (this.#context) this.#applyRoom(theme.id);
  }

  setTension(tension: Tension): void {
    this.#tension = tension;
  }

  /** Silêncio quando o separador fica escondido. */
  sleep(asleep: boolean): void {
    if (!this.#context) return;
    if (asleep) {
      this.stopVoice();
      void this.#context.suspend();
    } else {
      void this.#context.resume();
    }
  }

  stopVoice(): void {
    this.#voiceRun++;
    this.#voiceAbort?.abort();
    this.#voiceAbort = null;
    if (this.#activeVoice) {
      try {
        this.#activeVoice.stop();
      } catch {
        // A fonte pode já ter terminado.
      }
      this.#activeVoice.disconnect();
      this.#activeVoice = null;
    }
    this.#stopTalk();
    this.#unduck();
  }

  /** Corta as sílabas já agendadas: sem isto, uma fala interrompida continuava a tagarelar. */
  #stopTalk(): void {
    clearTimeout(this.#talkTimer);
    this.#talkTimer = undefined;
    for (const osc of this.#talk) {
      try {
        osc.stop();
      } catch {
        // Já terminou.
      }
      osc.disconnect();
    }
    this.#talk = [];
  }

  dispose(): void {
    clearInterval(this.#timer);
    clearTimeout(this.#duckTimer);
    this.stopVoice();
    try {
      this.#airSource?.stop();
      this.#humOsc?.stop();
    } catch {
      // Ignora se já parado.
    }
    void this.#context?.close();
    this.#context = null;
  }

  // ---------- Mistura e ducking ----------

  #duck(seconds: number): void {
    const context = this.#context;
    if (!context) return;
    clearTimeout(this.#duckTimer);
    const now = context.currentTime;
    const musicTarget = Math.max(0, this.#levels.music * 0.42 * 0.36);
    const ambTarget = Math.max(0, Math.max(this.#levels.music * 0.55, this.#levels.effects * 0.28) * 0.65);
    this.#music.gain.setTargetAtTime(musicTarget, now, 0.085);
    this.#ambience.gain.setTargetAtTime(ambTarget, now, 0.11);
    this.#duckTimer = setTimeout(() => this.#unduck(), Math.max(300, Math.round(seconds * 1000) + 160));
  }

  #unduck(): void {
    const context = this.#context;
    if (!context) return;
    clearTimeout(this.#duckTimer);
    this.#duckTimer = undefined;
    const now = context.currentTime;
    this.#music.gain.setTargetAtTime(this.#levels.music * 0.42, now, 0.42);
    this.#ambience.gain.setTargetAtTime(Math.max(this.#levels.music * 0.55, this.#levels.effects * 0.28), now, 0.42);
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
    source.start(at, Math.random() * 1.5);
    source.stop(at + time + 0.02);
  }

  // ---------- Efeitos ----------

  /** Carta a deslizar no tampo de feltro/madeira. */
  slide(power = 1): void {
    this.#hiss(this.#effects, 'bandpass', 2400, 860, 0.14, 0.36 * power, 0, 0.9);
    this.#hiss(this.#effects, 'highpass', 4200, 2800, 0.032, 0.12 * power, 0.01);
  }

  /** Estalido de cartolina ao virar a carta. */
  flip(): void {
    this.#hiss(this.#effects, 'bandpass', 1500, 5200, 0.065, 0.28, 0, 1.5);
    this.#hiss(this.#effects, 'highpass', 3200, 2100, 0.032, 0.24, 0.055);
    this.#tone(this.#effects, 'triangle', 310, 175, 0.035, 0.11, 0.048);
  }

  tick(): void {
    this.#hiss(this.#effects, 'highpass', 4800, 2800, 0.018, 0.12);
    this.#tone(this.#effects, 'sine', 880, 580, 0.02, 0.04);
  }

  /** Batida seca e quente da carta na mesa. */
  land(power = 1): void {
    this.#hiss(this.#effects, 'lowpass', 1800, 260, 0.095, 0.44 * power);
    this.#tone(this.#effects, 'sine', 152, 56, 0.14, 0.4 * power);
    this.#hiss(this.#effects, 'bandpass', 2600, 1300, 0.024, 0.15 * power, 0, 1.5);
  }

  /** Pancada na mesa com corpo grave e estalo da madeira. */
  slam(power = 1): void {
    this.#tone(this.#effects, 'sine', 135, 32, 0.52, 0.78 * power);
    this.#tone(this.#effects, 'triangle', 260, 58, 0.18, 0.44 * power);
    this.#hiss(this.#effects, 'lowpass', 3600, 150, 0.3, 0.62 * power);
    this.#hiss(this.#effects, 'highpass', 4200, 2500, 0.05, 0.26 * power);
  }

  pull(tension: number): void {
    this.#hiss(this.#effects, 'bandpass', 720 + tension * 1600, 620 + tension * 1350, 0.05, 0.3, 0, 3);
  }

  /** Acorde luminoso quando se encontra um par. */
  pair(): void {
    [0, 4, 7, 12].forEach((n, i) => {
      const f = note(523.25, n);
      this.#tone(this.#effects, 'triangle', f, f, 0.38, 0.17, i * 0.055);
      this.#tone(this.#effects, 'sine', f * 2, f * 2, 0.24, 0.06, i * 0.055);
    });
  }

  miss(): void {
    this.#tone(this.#effects, 'sawtooth', 196, 174, 0.2, 0.09);
    this.#tone(this.#effects, 'sawtooth', 156, 124, 0.36, 0.1, 0.14);
    this.#hiss(this.#effects, 'lowpass', 900, 260, 0.18, 0.14, 0.02);
  }

  /** Brilho dourado para Ás e 7. */
  special(): void {
    [0, 5, 9, 12, 17].forEach((n, i) => {
      const f = note(784, n);
      this.#tone(this.#effects, 'sine', f, f, 0.68, 0.14, i * 0.045);
      this.#tone(this.#effects, 'triangle', f * 1.5, f * 1.5, 0.34, 0.045, i * 0.045 + 0.01);
    });
    this.#hiss(this.#effects, 'highpass', 5800, 9600, 0.72, 0.06);
  }

  win(): void {
    [0, 4, 7, 12, 16].forEach((n, i) => {
      const f = note(392, n);
      this.#tone(this.#effects, 'triangle', f, f, 0.5, 0.19, i * 0.07);
      this.#tone(this.#effects, 'sine', f * 2, f * 2, 0.28, 0.05, i * 0.07);
    });
  }

  lose(): void {
    [0, -2, -5, -9].forEach((n, i) => this.#tone(this.#effects, 'triangle', note(330, n), note(330, n - 0.5), 0.52, 0.16, i * 0.14));
  }

  alarm(): void {
    for (let i = 0; i < 3; i++) this.#tone(this.#effects, 'square', 660, 880, 0.12, 0.1, i * 0.14);
    this.slam(0.8);
  }

  /** Entrada da guerra: taiko, metal e acorde grave. */
  war(): void {
    this.slam(1.25);
    for (const [i, n] of [0, 1, 6].entries()) {
      this.#tone(this.#effects, 'sawtooth', note(98, n), note(98, n), 1.6, 0.13, 0.03 * i, 0.02);
    }
    this.#hiss(this.#effects, 'bandpass', 5400, 1600, 0.95, 0.22, 0, 5.5);
    this.#tone(this.#effects, 'sine', 112, 34, 0.54, 0.85, 0.24);
    this.#tone(this.#effects, 'sine', 112, 34, 0.65, 0.85, 0.44);
  }

  riser(seconds: number): void {
    this.#hiss(this.#effects, 'bandpass', 300, 3800, seconds, 0.13, 0, 2);
    this.#tone(this.#effects, 'sawtooth', 110, 340, seconds, 0.055, 0, seconds * 0.9);
  }

  heartbeat(): void {
    this.#tone(this.#effects, 'sine', 74, 40, 0.17, 0.7);
    this.#tone(this.#effects, 'sine', 66, 36, 0.21, 0.54, 0.17);
  }

  fanfare(): void {
    const line = [0, 0, 0, 5, 9, 12, 9, 12];
    line.forEach((n, i) => {
      this.#tone(this.#effects, 'sawtooth', note(262, n), note(262, n), i === 7 ? 1.5 : 0.24, 0.12, i * 0.15, 0.02);
      this.#tone(this.#effects, 'triangle', note(524, n), note(524, n), i === 7 ? 1.5 : 0.24, 0.13, i * 0.15);
    });
  }

  eliminated(): void {
    this.slam(0.95);
    [0, -3, -7, -12].forEach((n, i) => this.#tone(this.#effects, 'sawtooth', note(220, n), note(220, n - 1), 0.72, 0.1, 0.2 + i * 0.22, 0.03));
  }

  button(): void {
    this.#tone(this.#effects, 'triangle', 640, 920, 0.075, 0.14);
    this.#hiss(this.#effects, 'highpass', 4200, 6200, 0.032, 0.1);
  }

  // ---------- Vozes reais espacializadas (/api/tts) ----------

  /** Pré-carrega uma fala em silêncio para que a resposta seguinte saia sem atraso. */
  prefetchVoice(character: Character, line: string, mood: Mood = 'idle'): void {
    if (!this.#context || this.#levels.voices <= 0) return;
    if (Date.now() < this.#voiceCooldownUntil) return;
    const clean = line.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const key = `${character.id}|${mood}|${clean}`;
    if (this.#voiceCache.has(key) || this.#voiceInFlight.has(key)) return;
    void this.#loadVoice(character.id, clean, mood, key);
  }

  /**
   * Reproduz a voz natural da personagem em português (gemini-3.8-flash-tts)
   * espacializada na posição 3D da mesa e integrada à acústica da sala.
   */
  speak(character: Character, line: string, mood: Mood = 'idle', options: SpeakOptions = {}): number {
    const estimate = estimateDuration(line);
    const context = this.#context;
    const clean = line.replace(/\s+/g, ' ').trim();
    if (!clean) {
      options.onFallback?.();
      return estimate;
    }
    if (!context || this.#levels.voices <= 0) return this.#say(character, line, options.pan ?? 0, options);

    this.stopVoice();
    const run = this.#voiceRun;
    const key = `${character.id}|${mood}|${clean}`;
    const pan = Math.max(-0.6, Math.min(0.6, options.pan ?? 0));

    const cached = this.#getVoiceCache(key);
    if (cached) {
      this.#playVoiceBuffer(cached, pan, run, options);
      return cached.duration;
    }

    // Limite do Gemini esgotado: fala-se com a voz de recurso em vez de se ficar calado.
    if (Date.now() < this.#voiceCooldownUntil) return this.#say(character, line, pan, options);

    const controller = new AbortController();
    this.#voiceAbort = controller;

    void this.#loadVoice(character.id, clean, mood, key, controller.signal)
      .then((buffer) => {
        if (run !== this.#voiceRun) return;
        if (!buffer || !this.#context || this.#levels.voices <= 0) {
          this.#say(character, line, pan, options);
          return;
        }
        this.#playVoiceBuffer(buffer, pan, run, options);
      })
      .finally(() => {
        if (this.#voiceAbort === controller) this.#voiceAbort = null;
      });

    return estimate;
  }

  /**
   * Voz de recurso: uma sílaba por par de letras, no tom de cada personagem, com formantes de vogal.
   *
   * É a voz que o jogo sempre teve. Fica por baixo da voz do servidor: sem chave, sem rede ou com o limite do
   * Gemini esgotado, as personagens continuam a falar em vez de ficarem mudas.
   */
  #say(character: Character, line: string, pan: number, options: SpeakOptions): number {
    const estimate = estimateDuration(line);
    const context = this.#context;
    if (!context || this.#levels.voices <= 0) {
      options.onFallback?.();
      return estimate;
    }
    this.stopVoice();
    if (context.state === 'suspended') void context.resume();
    const { pitch, spread, rate } = character.voice;
    const clean = line.replace(/\s+/g, ' ').trim();
    const letters = clean.replace(/[^\p{L}]/gu, '').length;
    const syllables = Math.min(26, Math.max(2, Math.round(letters / 2.4)));
    const step = Math.min(0.11, Math.max(0.055, 3.1 / (rate * syllables)));
    const question = clean.endsWith('?');
    const out = context.createStereoPanner();
    out.pan.value = Math.max(-0.6, Math.min(0.6, pan));
    out.connect(this.#voices);
    const now = context.currentTime + 0.02;
    for (let i = 0; i < syllables; i++) {
      const t = i / syllables;
      const at = now + i * step;
      const f = pitch + Math.sin(i * 2.4 + clean.length) * spread * 0.5 + (question ? t * spread : -t * spread * 0.4);
      const osc = context.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, at);
      osc.frequency.linearRampToValueAtTime(f * (question && i === syllables - 1 ? 1.25 : 0.94), at + step);
      const vowel = VOWELS[(clean.charCodeAt(i % clean.length) + i) % VOWELS.length]!;
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.linearRampToValueAtTime(0.5, at + step * 0.22);
      env.gain.linearRampToValueAtTime(0.0001, at + step * 0.92);
      for (const formant of vowel) {
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = formant * (0.86 + pitch / 1100);
        filter.Q.value = 7;
        osc.connect(filter).connect(env);
      }
      env.connect(out);
      osc.start(at);
      osc.stop(at + step);
      this.#talk.push(osc);
    }
    const seconds = Math.max(estimate * 0.5, syllables * step + 0.08);
    this.#duck(seconds);
    options.onStart?.(seconds);
    this.#talkTimer = setTimeout(() => {
      this.#stopTalk();
      out.disconnect();
      this.#unduck();
      options.onEnd?.();
    }, seconds * 1000);
    return seconds;
  }

  #getVoiceCache(key: string): AudioBuffer | undefined {
    const hit = this.#voiceCache.get(key);
    if (hit) {
      this.#voiceCache.delete(key);
      this.#voiceCache.set(key, hit);
    }
    return hit;
  }

  #setVoiceCache(key: string, buffer: AudioBuffer): void {
    if (this.#voiceCache.size >= MAX_VOICE_CACHE) {
      const oldest = this.#voiceCache.keys().next().value;
      if (oldest !== undefined) this.#voiceCache.delete(oldest);
    }
    this.#voiceCache.set(key, buffer);
  }

  async #loadVoice(
    characterId: CharacterId,
    text: string,
    mood: Mood,
    key: string,
    signal?: AbortSignal,
  ): Promise<AudioBuffer | null> {
    const pending = this.#voiceInFlight.get(key);
    if (pending) return pending;

    const task = (async (): Promise<AudioBuffer | null> => {
      try {
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ characterId, text, mood }),
          ...(signal ? { signal } : {}),
        });
        if (!response.ok) {
          let detail = `HTTP ${response.status}`;
          let retryAfter = 0;
          try {
            const payload = (await response.json()) as { error?: unknown; retryAfter?: unknown };
            if (typeof payload.error === 'string' && payload.error.trim()) detail = payload.error;
            if (typeof payload.retryAfter === 'number' && payload.retryAfter > 0) retryAfter = payload.retryAfter;
          } catch {
            // Ignora erro de parse do corpo de erro.
          }
          if (response.status === 429) {
            const wait = retryAfter || 18;
            this.#voiceCooldownUntil = Date.now() + wait * 1000;
          }
          this.#lastVoiceError = detail;
          console.warn(`[voz] ${characterId}: ${detail}`);
          return null;
        }
        const context = this.#context;
        if (!context) return null;
        const wav = await response.arrayBuffer();
        const decoded = await context.decodeAudioData(wav);
        this.#lastVoiceError = null;
        this.#setVoiceCache(key, decoded);
        return decoded;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return null;
        const msg = error instanceof Error ? error.message : 'erro de rede';
        this.#lastVoiceError = msg;
        console.warn(`[voz] ${characterId}: ${msg}`);
        return null;
      } finally {
        this.#voiceInFlight.delete(key);
      }
    })();

    this.#voiceInFlight.set(key, task);
    return task;
  }

  #playVoiceBuffer(buffer: AudioBuffer, pan: number, run: number, options: SpeakOptions): void {
    const context = this.#context;
    if (!context || run !== this.#voiceRun || this.#levels.voices <= 0) return;

    if (context.state === 'suspended') void context.resume();

    const profile = ROOM_PROFILES[this.#themeId];
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 1;

    const rumble = context.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 85;
    rumble.Q.value = 0.7;

    const air = context.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 7200;
    air.gain.value = -0.9;

    const panner = context.createStereoPanner();
    panner.pan.value = pan;

    const early = context.createDelay(0.1);
    early.delayTime.value = profile.earlyDelayMs / 1000;
    const earlyFilter = context.createBiquadFilter();
    earlyFilter.type = 'lowpass';
    earlyFilter.frequency.value = 3400;
    const earlyGain = context.createGain();
    earlyGain.gain.value = profile.earlyGain;
    const earlyPan = context.createStereoPanner();
    earlyPan.pan.value = -pan * 0.45;

    source.connect(rumble).connect(air).connect(panner).connect(this.#voices);
    air.connect(early).connect(earlyFilter).connect(earlyGain).connect(earlyPan).connect(this.#voices);

    const duration = buffer.duration;
    this.#activeVoice = source;
    this.#duck(duration);
    options.onStart?.(duration);

    source.onended = () => {
      source.disconnect();
      rumble.disconnect();
      air.disconnect();
      panner.disconnect();
      early.disconnect();
      earlyFilter.disconnect();
      earlyGain.disconnect();
      earlyPan.disconnect();
      if (this.#activeVoice === source) {
        this.#activeVoice = null;
        this.#unduck();
        options.onEnd?.();
      }
    };
    source.start();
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

const estimateDuration = (line: string): number => {
  const words = line.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.3, Math.min(5.5, 0.55 + words * 0.36));
};

/** Formantes de cinco vogais, do som antigo: dão timbre de fala às sílabas. */
const VOWELS: readonly (readonly [number, number])[] = [
  [740, 1180], [530, 1840], [300, 2300], [460, 900], [350, 700],
];
