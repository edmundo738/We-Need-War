import * as THREE from 'three';
import type { Sound } from '../audio/sound.ts';
import { CAST, CHARACTERS, type CharacterId } from '../cast/characters.ts';
import { BANTER, LINES } from '../cast/lines.ts';
import { FULL_DECK } from '../engine/index.ts';
import type { Bubble } from './director.ts';
import { lookFrom } from './director.ts';
import { Pile } from './pile.ts';
import type { Stage } from './stage.ts';

/** O menu também é a mesa: elas estão sentadas à espera, seguem-te com os olhos e metem conversa. */
export class Lounge {
  readonly #stage: Stage;
  readonly #sound: Sound;
  readonly #onBubble: (bubble: Bubble | null) => void;
  readonly #undo: (() => void)[] = [];
  readonly #pointer = new THREE.Vector3(0, 2.4, 6);
  #nextLine = 1.6;
  #bubbleUntil = 0;
  #moodUntil = new Map<CharacterId, number>();
  #key = 0;
  #turn = Math.floor(Math.random() * 12);
  #gone = false;
  #pokedAt = -9;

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
      stage.canvas.style.cursor = event.target === stage.canvas && stage.hitPuppet(event.clientX, event.clientY) ? 'pointer' : '';
    };
    const down = (event: PointerEvent) => {
      const id = stage.hitPuppet(event.clientX, event.clientY);
      if (!id || stage.time - this.#pokedAt < 1.2) return;
      this.#pokedAt = stage.time;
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

  say(id: CharacterId, cue: 'menu' | 'poke'): void {
    const options = LINES[id][cue];
    const [text, mood] = options[this.#turn++ % options.length]!;
    this.#line(id, text, mood);
  }

  #line(id: CharacterId, text: string, mood: (typeof BANTER)[number][number]['mood']): number {
    const stage = this.#stage;
    const hold = 1.4 + text.length * 0.055;
    stage.puppets[id].feel(mood);
    stage.puppets[id].talk(Math.min(hold - 0.4, this.#sound.speak(CAST[id], text)));
    this.#moodUntil.set(id, stage.time + hold + 0.8);
    this.#bubbleUntil = stage.time + hold;
    this.#nextLine = stage.time + hold + 3 + Math.random() * 3;
    this.#onBubble({ who: id, name: CAST[id].short, color: CAST[id].color, text, key: ++this.#key });
    return hold;
  }

  async #chat(): Promise<void> {
    for (const beat of BANTER[this.#turn++ % BANTER.length]!) {
      if (this.#gone) return;
      await this.#stage.timeline.wait(this.#line(beat.who, beat.text, beat.mood) + 0.1);
    }
  }

  #frame(time: number): void {
    if (this.#bubbleUntil && time > this.#bubbleUntil) {
      this.#bubbleUntil = 0;
      this.#onBubble(null);
    }
    if (time > this.#nextLine) {
      this.#nextLine = time + 60;
      if (Math.random() < 0.4) void this.#chat();
      else this.say(CHARACTERS[this.#turn % 3]!, 'menu');
    }
    for (const id of CHARACTERS) {
      const until = this.#moodUntil.get(id);
      if (until && time > until) {
        this.#moodUntil.delete(id);
        this.#stage.puppets[id].feel('idle');
      }
      lookFrom(this.#stage, id, this.#pointer);
    }
  }

  dispose(): void {
    this.#gone = true;
    for (const undo of this.#undo) undo();
    this.#stage.canvas.style.cursor = '';
    this.#onBubble(null);
    this.#stage.clear();
  }
}
