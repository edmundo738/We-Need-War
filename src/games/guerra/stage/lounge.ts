import * as THREE from 'three';
import type { Sound } from '../audio/sound.ts';
import { CAST, CHARACTERS, type CharacterId, type Mood } from '../cast/characters.ts';
import { BANTER, LINES } from '../cast/lines.ts';
import { FULL_DECK } from '../engine/index.ts';
import type { Bubble } from './director.ts';
import { lookFrom } from './director.ts';
import { clamp } from './motion.ts';
import { Pile } from './pile.ts';
import type { Stage } from './stage.ts';

/** Onde estão as cartas viradas, no meio da mesa. */
const CARDS = new THREE.Vector3(0.6, 0.2, 0.5);

/** Enquadramento de cada apresentação: quanto se desvia para dar lugar ao texto, a que altura, a que distância. */
const SHOTS: Readonly<Record<CharacterId, { readonly side: number; readonly up: number; readonly away: number; readonly fov: number }>> = {
  zuleika: { side: -1.35, up: 2.25, away: 6.6, fov: 39 },
  star: { side: 1.12, up: 2.75, away: 5.5, fov: 37 },
  nami: { side: 0.2, up: 3.05, away: 4.3, fov: 32 },
};

/** O menu também é a mesa: elas estão sentadas à espera, seguem-te com os olhos e conversam com naturalidade. */
export class Lounge {
  readonly #stage: Stage;
  readonly #sound: Sound;
  readonly #onBubble: (bubble: Bubble | null) => void;
  readonly #undo: (() => void)[] = [];
  readonly #pointer = new THREE.Vector3(0, 2.4, 6);
  readonly #gaze = new Map<CharacterId, { point: THREE.Vector3; until: number }>();
  readonly #used = new Map<string, number>();
  #nextLine = 2.0;
  #bubbleUntil = 0;
  #moodUntil = new Map<CharacterId, number>();
  #key = 0;
  #turn = Math.floor(Math.random() * 12);
  #gone = false;
  #pokedAt = -9;
  #chatting = false;
  #seq = 0;
  /** Quem se está a apresentar, e se já reparou em ti. */
  #featured: CharacterId | null = null;
  #noticed = false;

  constructor(stage: Stage, sound: Sound, onBubble: (bubble: Bubble | null) => void) {
    this.#stage = stage;
    this.#sound = sound;
    this.#onBubble = onBubble;
    stage.timeline.pace = 1;
    stage.war(0);
    stage.gather(true);
    stage.aim(0, 0.6);
    this.#setTable();

    const move = (event: PointerEvent) => {
      const box = stage.canvas.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width) * 2 - 1;
      const y = 1 - ((event.clientY - box.top) / box.height) * 2;
      stage.camera.lean(x, y);
      this.#pointer.set(x * 7, 2.6 + y * 3, 3.4);
      stage.canvas.style.cursor = !this.#featured && event.target === stage.canvas && stage.hitPuppet(event.clientX, event.clientY) ? 'pointer' : '';
    };
    const down = (event: PointerEvent) => {
      const id = stage.hitPuppet(event.clientX, event.clientY);
      if (!id || this.#featured || stage.time - this.#pokedAt < 1.0) return;
      this.#sound.unlock();
      this.#pokedAt = stage.time;
      this.#chatting = false;
      stage.puppets[id].gesture('hop');
      stage.puppets[id].flash('#ffffff', 0.2);
      this.say(id, 'poke');
    };
    window.addEventListener('pointermove', move);
    stage.canvas.addEventListener('pointerdown', down);
    this.#undo.push(
      () => window.removeEventListener('pointermove', move),
      () => stage.canvas.removeEventListener('pointerdown', down),
      stage.onFrame((_, time) => this.#frame(time)),
      stage.onLayout(() => {
        stage.clear();
        this.#setTable();
        if (this.#featured) this.#frameUp(this.#featured, 0.01);
      }),
    );
  }

  /** O baralho ao centro e quatro cartas viradas, como quem acabou uma partida. */
  #setTable(): void {
    const { tall } = this.#stage.layout;
    const deck = new Pile(this.#stage.library, { x: 0, z: tall ? -2.5 : -0.95, yaw: 0.04 }, tall ? 1.1 : 1.2, 4);
    deck.set(24);
    this.#stage.addPile(deck);
    ['hearts-A', 'spades-7', 'diamonds-Q', 'clubs-10'].forEach((id, i) => {
      const token = this.#stage.spawn();
      token.show(FULL_DECK.find((card) => card.id === id)!);
      const x = (i - 1.5) * (tall ? 0.8 : 1.02);
      Object.assign(token.pose, { x: x * 0.3, z: -0.9, y: 0.9, face: 0, scale: tall ? 1 : 1.15 });
      void token.fly({ x, z: tall ? -1.15 : 0.5, y: 0.01, yaw: (1.5 - i) * 0.07, face: 1 }, { time: 0.6, delay: 0.5 + i * 0.12, arc: 0.6 });
    });
  }

  #panOf(id: CharacterId): number {
    return clamp(this.#stage.puppets[id].root.position.x / 6.0, -0.52, 0.52);
  }

  #othersLookAt(speaker: CharacterId, seconds: number): void {
    const target = this.#stage.puppets[speaker].head(new THREE.Vector3());
    for (const other of CHARACTERS) {
      if (other !== speaker) {
        this.#gaze.set(other, { point: target.clone(), until: this.#stage.time + seconds });
      }
    }
  }

  /** Apresenta uma delas no lugar onde está sentada. Cada uma repara em ti à sua maneira. */
  feature(id: CharacterId | null): void {
    const stage = this.#stage;
    this.#featured = id;
    this.#noticed = false;
    this.#chatting = false;
    this.#seq++;
    this.#sound.stopVoice();
    this.#bubbleUntil = 0;
    this.#onBubble(null);
    stage.feature(id);
    this.#moodUntil.clear();
    for (const other of CHARACTERS) stage.puppets[other].feel('idle');
    if (!id) {
      this.#nextLine = stage.time + 3;
      void stage.camera.go('menu', stage.camera.calm ? 0.01 : 1.3);
      return;
    }
    const { travel, wait, before, mood, gesture } = CAST[id].entrance;
    stage.puppets[id].feel(before);
    // Pré-carrega o motto enquanto a câmara viaja até ela, para zero atraso quando levanta o olhar.
    this.#sound.prefetchVoice(CAST[id], CAST[id].motto, mood);
    this.#frameUp(id, stage.camera.calm ? 0.01 : travel);
    stage.timeline.after(wait, () => {
      if (this.#gone || this.#featured !== id || this.#noticed) return;
      this.#noticed = true;
      stage.puppets[id].feel(mood);
      if (gesture) stage.puppets[id].gesture(gesture);
      const seq = ++this.#seq;
      this.#sound.speak(CAST[id], CAST[id].motto, mood, {
        pan: this.#panOf(id),
        onStart: (seconds) => {
          if (!this.#gone && this.#featured === id && seq === this.#seq) {
            stage.puppets[id].talk(Math.max(0.35, seconds));
          }
        },
        onEnd: () => {
          if (seq === this.#seq) stage.puppets[id].talk(0);
        },
      });
      // Rir é um instante. O que fica é a cara de quem já te viu.
      stage.timeline.after(2.6, () => {
        if (!this.#gone && this.#featured === id && mood === 'laugh') stage.puppets[id].feel('smug');
      });
    });
  }

  /** A Zuleika de corpo inteiro, com as mãos na mesa; a Star de perto e de lado; da Nami só a cara. */
  #frameUp(id: CharacterId, seconds: number): void {
    const { layout, camera } = this.#stage;
    const { x, z, yaw, scale } = layout.lounge[id];
    const place = (right: number, up: number, away: number) =>
      new THREE.Vector3(x + Math.cos(yaw) * right + Math.sin(yaw) * away, up * scale, z - Math.sin(yaw) * right + Math.cos(yaw) * away);
    if (layout.tall) {
      void camera.visit(place(0, 3.5, 5.4), place(0, 1.75, 0), 46, seconds);
      return;
    }
    const { side, up, away, fov } = SHOTS[id];
    void camera.visit(place(side * 0.6, up + 0.12, away), place(side, up, 0), fov, seconds);
  }

  say(id: CharacterId, cue: 'menu' | 'poke'): void {
    const options = LINES[id][cue];
    const key = `${id}:${cue}`;
    const index = this.#used.get(key) ?? Math.floor(Math.random() * options.length);
    this.#used.set(key, index + 1);
    const [text, mood] = options[index % options.length]!;
    void this.#speakLine(id, text, mood);
  }

  #present(id: CharacterId, text: string, mood: Mood, duration: number, seq: number): void {
    if (this.#gone || seq !== this.#seq || this.#featured) return;
    const stage = this.#stage;
    const hold = Math.max(duration + 0.45, 1.8);
    stage.puppets[id].feel(mood);
    stage.puppets[id].talk(Math.max(0.4, duration));
    if (mood === 'laugh' || mood === 'proud') stage.puppets[id].gesture('nod');
    else if (mood === 'flirt' || mood === 'smug') stage.puppets[id].gesture('lean');
    this.#moodUntil.set(id, stage.time + hold + 0.65);
    this.#bubbleUntil = stage.time + hold;
    this.#nextLine = stage.time + hold + 3.4 + Math.random() * 2.8;
    this.#othersLookAt(id, hold * 0.85);
    this.#onBubble({ who: id, name: CAST[id].short, color: CAST[id].color, text, key: ++this.#key });
  }

  /**
   * Espera pelo arranque do áudio real antes de abrir o balão e mexer a boca,
   * garantindo sincronia perfeita (sem atraso entre texto e voz).
   */
  #speakLine(id: CharacterId, text: string, mood: Mood): Promise<void> {
    const seq = ++this.#seq;
    const estimate = Math.max(2.0, 1.1 + text.length * 0.058);
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      this.#sound.speak(CAST[id], text, mood, {
        pan: this.#panOf(id),
        onStart: (seconds) => {
          this.#present(id, text, mood, seconds, seq);
        },
        onEnd: () => {
          if (seq === this.#seq) {
            this.#stage.puppets[id].talk(0);
            this.#nextLine = Math.min(this.#nextLine, this.#stage.time + 3.2 + Math.random() * 2.6);
          }
          done();
        },
        onFallback: () => {
          this.#present(id, text, mood, estimate, seq);
          void this.#stage.timeline.wait(estimate).then(done);
        },
      });
    });
  }

  async #chat(): Promise<void> {
    if (this.#chatting || this.#featured) return;
    this.#chatting = true;
    const beats = BANTER[this.#turn++ % BANTER.length]!;
    for (let i = 0; i < beats.length; i++) {
      if (this.#gone || !this.#chatting || this.#featured) break;
      const beat = beats[i]!;
      const next = beats[i + 1];
      if (next) this.#sound.prefetchVoice(CAST[next.who], next.text, next.mood);
      await this.#speakLine(beat.who, beat.text, beat.mood);
      if (this.#gone || !this.#chatting || this.#featured) break;
      if (next) await this.#stage.timeline.wait(0.32 + Math.random() * 0.16);
    }
    this.#chatting = false;
    this.#nextLine = this.#stage.time + 4.5 + Math.random() * 3.5;
  }

  #frame(time: number): void {
    if (this.#bubbleUntil && time > this.#bubbleUntil) {
      this.#bubbleUntil = 0;
      this.#onBubble(null);
    }
    if (!this.#featured && time > this.#nextLine && !this.#chatting && !this.#sound.speaking) {
      this.#nextLine = time + 60;
      if (Math.random() < 0.48) void this.#chat();
      else this.say(CHARACTERS[this.#turn++ % 3]!, 'menu');
    }
    for (const id of CHARACTERS) {
      const until = this.#moodUntil.get(id);
      if (until && time > until) {
        this.#moodUntil.delete(id);
        this.#stage.puppets[id].feel('idle');
      }
      lookFrom(this.#stage, id, this.#target(id, time));
    }
  }

  /** Em foco: primeiro as cartas, depois tu. As outras duas olham para quem está a ser apresentada ou a falar. */
  #target(id: CharacterId, time: number): THREE.Vector3 {
    const { puppets, camera } = this.#stage;
    if (!this.#featured) {
      const gaze = this.#gaze.get(id);
      return gaze && time < gaze.until ? gaze.point : this.#pointer;
    }
    if (this.#featured !== id) return puppets[this.#featured].head(new THREE.Vector3()).setZ(1);
    return this.#noticed ? camera.camera.position : CARDS;
  }

  dispose(): void {
    this.#gone = true;
    this.#chatting = false;
    this.#seq++;
    this.#sound.stopVoice();
    this.#stage.feature(null);
    for (const undo of this.#undo) undo();
    this.#stage.canvas.style.cursor = '';
    this.#onBubble(null);
    this.#stage.clear();
  }
}
