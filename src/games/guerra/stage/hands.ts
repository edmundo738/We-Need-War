import * as THREE from 'three';
import type { DemandChoice, PlayerId } from '../engine/index.ts';
import { forcedPlay } from '../session/session.ts';
import type { CardToken } from './cards.ts';
import type { Director } from './director.ts';
import { clamp, ease, lerp } from './motion.ts';
import type { Pile } from './pile.ts';

/** Distância a que uma carta puxada fica pronta a largar. */
const ARM = 0.95;
const GRIP = 0.42;

export interface HandsOptions {
  /** Um toque basta para jogar, sem puxar. Para quem não consegue arrastar. */
  taps: boolean;
}

type Grip =
  | { readonly kind: 'peel'; readonly slot: number; readonly token: CardToken; readonly x: number; readonly y: number }
  | {
      readonly kind: 'pull';
      readonly pile: Pile;
      readonly tokens: CardToken[];
      readonly from: 'top' | 'bottom';
      /** `null` quando é do próprio arsenal. */
      readonly victim: PlayerId | null;
      loose: boolean;
      moved: number;
    }
  | { readonly kind: 'sweep' };

/** As mãos do jogador: puxar, levantar, varrer. Traduz gestos em jogadas; o motor decide se valem. */
export class Hands {
  readonly options: HandsOptions = { taps: false };
  readonly #director: Director;
  readonly #canvas: HTMLCanvasElement;
  readonly #undo: (() => void)[] = [];
  #grip: Grip | null = null;
  #hover: number | null = null;
  #point = new THREE.Vector3();
  #last = { x: 0, y: 0 };
  #velocity = new THREE.Vector3();
  #pokedAt = 0;
  /** Cartas já arrancadas a um adversário. */
  #loot: CardToken[] = [];
  #opened: PlayerId | null = null;

  constructor(director: Director) {
    this.#director = director;
    this.#canvas = director.stage.canvas;
    const on = <K extends keyof WindowEventMap>(target: EventTarget, type: K, run: (event: WindowEventMap[K]) => void) => {
      target.addEventListener(type, run as EventListener);
      this.#undo.push(() => target.removeEventListener(type, run as EventListener));
    };
    this.#canvas.style.touchAction = 'none';
    on(this.#canvas, 'pointerdown', (event) => this.#down(event));
    on(window, 'pointermove', (event) => this.#move(event));
    on(window, 'pointerup', () => this.#up());
    on(window, 'pointercancel', () => this.#cancel());
    on(window, 'keydown', (event) => this.#key(event));
    this.#undo.push(director.stage.onFrame((dt) => this.#frame(dt)));
  }

  dispose(): void {
    for (const undo of this.#undo) undo();
    this.#canvas.style.cursor = '';
  }

  get #view() {
    return this.#director.session.getSnapshot().view;
  }

  get #human(): PlayerId {
    return this.#director.session.human;
  }

  get #picking(): boolean {
    const { ready } = this.#director.getSnapshot();
    const { phase, turn } = this.#view;
    return ready && turn?.playerId === this.#human && (phase === 'PAIR_TURN' || phase === 'PAIR_LEFTOVERS');
  }

  get #sweeping(): boolean {
    return this.#view.phase === 'TAKE_WHAT_YOU_CAN' && this.#director.rushOpen;
  }

  /** Adversário a quem o jogador pode agora tirar cartas. */
  get #victim(): PlayerId | null {
    const { phase, war } = this.#view;
    if (phase !== 'WAR_REWARD' || war?.winner !== this.#human || !this.#director.getSnapshot().ready) return null;
    return war.pendingDemands[0] ?? null;
  }

  // ---------- Ponteiro ----------

  #slotAt(event: { clientX: number; clientY: number }): number | null {
    const { slots, stage } = this.#director;
    const token = stage.hitToken(event.clientX, event.clientY, slots.values());
    if (!token) return null;
    for (const [slot, other] of slots) if (other === token) return slot;
    return null;
  }

  #down(event: PointerEvent): void {
    if (event.button !== 0 || this.#grip) return;
    const { stage, piles, sound } = this.#director;
    this.#canvas.setPointerCapture?.(event.pointerId);
    this.#last = { x: event.clientX, y: event.clientY };
    this.#point = stage.ground(event.clientX, event.clientY, 0.5);
    this.#velocity.set(0, 0, 0);

    if (this.#sweeping) {
      this.#grip = { kind: 'sweep' };
      this.#grab(this.#slotAt(event));
      return;
    }
    if (this.#picking) {
      const slot = this.#slotAt(event);
      if (slot !== null) {
        const token = this.#director.slots.get(slot)!;
        this.#grip = { kind: 'peel', slot, token, x: event.clientX, y: event.clientY };
        token.hold();
        sound.slide(0.7);
        return;
      }
    }
    const victim = this.#victim;
    if (victim) {
      const pile = piles.get(victim)!;
      const index = stage.hitPile(event.clientX, event.clientY, pile);
      if (index !== null && this.#loot.length < this.#needed(victim)) {
        this.#pull(pile, index >= pile.count / 2 ? 'top' : 'bottom', 1, victim);
        return;
      }
    }
    const own = piles.get(this.#human)!;
    const forced = forcedPlay(this.#view, this.#human);
    if (forced && (stage.hitPile(event.clientX, event.clientY, own) !== null || this.#nearOwnPile())) {
      this.#pull(own, 'bottom', forced.type === 'PLACE_RITUAL' ? Math.min(2, own.count) : 1, null);
      return;
    }
    const puppet = stage.hitPuppet(event.clientX, event.clientY);
    if (puppet && stage.time - this.#pokedAt > 1.6) {
      this.#pokedAt = stage.time;
      this.#director.poke(puppet);
    }
  }

  /** Alvo generoso à volta do arsenal, para dedos em ecrãs pequenos. */
  #nearOwnPile(): boolean {
    const { x, z } = this.#director.pileSpot(this.#human);
    return Math.abs(this.#point.x - x) < 1.1 && this.#point.z > z - 0.85;
  }

  #pull(pile: Pile, from: 'top' | 'bottom', count: number, victim: PlayerId | null): void {
    const { stage, sound } = this.#director;
    const tokens = Array.from({ length: count }, (_, i) => {
      const token = stage.spawn();
      Object.assign(token.pose, {
        x: pile.spot.x, y: from === 'top' ? pile.height : 0.03 + i * 0.02, z: pile.spot.z, yaw: pile.spot.yaw, scale: pile.scale, face: 0,
      });
      return token;
    });
    pile.set(pile.count - count, -0.3);
    sound.slide(0.6);
    this.#grip = { kind: 'pull', pile, tokens, from, victim, loose: false, moved: 0 };
  }

  #move(event: PointerEvent): void {
    const { stage } = this.#director;
    const box = this.#canvas.getBoundingClientRect();
    stage.camera.lean(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    const grip = this.#grip;
    if (grip?.kind === 'sweep') {
      this.#grab(this.#slotAt(event));
    } else if (grip) {
      const next = stage.ground(event.clientX, event.clientY, 0.5);
      this.#velocity.copy(next).sub(this.#point).multiplyScalar(8);
      if (grip.kind === 'pull') grip.moved += next.distanceTo(this.#point);
      this.#point = next;
    } else if (event.target === this.#canvas) {
      this.#hoverAt(event);
    }
    this.#last = { x: event.clientX, y: event.clientY };
  }

  #hoverAt(event: PointerEvent): void {
    const { stage, piles } = this.#director;
    let cursor = '';
    if (this.#picking || this.#sweeping) {
      const slot = event.pointerType === 'touch' ? null : this.#slotAt(event);
      this.#setHover(slot);
      if (slot !== null) cursor = 'grab';
    } else {
      this.#setHover(null);
      const victim = this.#victim;
      const pile = victim ? piles.get(victim)! : forcedPlay(this.#view, this.#human) ? piles.get(this.#human)! : null;
      if (pile && stage.hitPile(event.clientX, event.clientY, pile) !== null) cursor = 'grab';
      else if (stage.hitPuppet(event.clientX, event.clientY)) cursor = 'pointer';
    }
    this.#canvas.style.cursor = cursor;
  }

  #setHover(slot: number | null): void {
    if (slot === this.#hover) return;
    const { slots, sound } = this.#director;
    const selected = this.#view.turn?.selected ?? [];
    const before = this.#hover === null ? undefined : slots.get(this.#hover);
    if (before && !selected.includes(this.#hover!)) before.lift = this.#sweeping ? 0.35 : 0;
    this.#hover = slot;
    const token = slot === null ? undefined : slots.get(slot);
    if (!token || selected.includes(slot!)) return;
    token.lift = 0.55;
    sound.tick();
    if (Math.random() < 0.5) this.#director.watch(token.root.position, 1.5);
  }

  #up(): void {
    const grip = this.#grip;
    this.#grip = null;
    if (!grip || grip.kind === 'sweep') return;
    const { session } = this.#director;
    if (grip.kind === 'peel') {
      this.#pick(grip.slot, grip.token);
      return;
    }
    const thrown = this.#velocity.length() > 5 && grip.loose;
    const tapped = grip.moved < 0.12 && this.options.taps;
    const armed = this.#distance(grip) > ARM || thrown || tapped;
    this.#director.publish({ armed: false });
    if (!armed) {
      this.#giveBack(grip);
      return;
    }
    if (grip.victim) {
      this.#keep(grip.victim, grip.from, grip.tokens[0]!);
      return;
    }
    const forced = forcedPlay(this.#view, this.#human);
    if (!forced) {
      this.#giveBack(grip);
      return;
    }
    this.#director.hand(grip.tokens);
    session.act(forced);
  }

  #cancel(): void {
    const grip = this.#grip;
    this.#grip = null;
    this.#director.publish({ armed: false });
    if (grip?.kind === 'pull') this.#giveBack(grip);
    if (grip?.kind === 'peel') void grip.token.fly(this.#director.slotPose(grip.slot), { time: 0.25 });
  }

  #giveBack(grip: Extract<Grip, { kind: 'pull' }>): void {
    const { stage, sound } = this.#director;
    const { pile, tokens, from } = grip;
    const hint = grip.moved < 0.12 ? 0.55 : 0;
    tokens.forEach((token, i) => {
      token.glow(null);
      // Um toque simples mostra o caminho: a carta espreita e volta.
      const peek = hint
        ? token.fly({ x: pile.spot.x + i * 0.2, z: pile.spot.z + (grip.victim ? hint : -hint), y: 0.12 }, { time: 0.16, ease: ease.out })
        : Promise.resolve();
      void peek
        .then(() => token.fly({ x: pile.spot.x, y: from === 'top' ? pile.height : 0.03, z: pile.spot.z, yaw: pile.spot.yaw, tiltX: 0, tiltZ: 0, scale: pile.scale }, { time: 0.2, ease: ease.out }))
        .then(() => {
          stage.release(token);
          pile.set(pile.count + 1, 0.5);
        });
    });
    sound.slide(0.5);
  }

  #distance(grip: Extract<Grip, { kind: 'pull' }>): number {
    return Math.hypot(this.#point.x - grip.pile.spot.x, this.#point.z - grip.pile.spot.z);
  }

  // ---------- Jogadas ----------

  #pick(slot: number, token: CardToken): void {
    const { session } = this.#director;
    const playerId = this.#human;
    const before = session.getSnapshot().view;
    if (before.phase === 'PAIR_LEFTOVERS') session.act({ type: 'COLLECT_LEFTOVERS', playerId });
    else session.act({ type: 'PICK_CARD', playerId, slot });
    if (session.getSnapshot().notice) {
      this.#director.sound.miss();
      token.tremble = 0.8;
      this.#director.stage.timeline.after(0.3, () => (token.tremble = 0));
      void token.fly(this.#director.slotPose(slot), { time: 0.25 });
    }
  }

  #grab(slot: number | null): void {
    if (slot === null) return;
    this.#director.session.act({ type: 'GRAB_CARD', playerId: this.#human, slot });
  }

  #needed(victim: PlayerId): number {
    return Math.min(2, this.#view.players.find(({ id }) => id === victim)!.arsenalSize);
  }

  /** A carta arrancada fica à frente do jogador até completar o tributo. */
  #keep(victim: PlayerId, from: 'top' | 'bottom', token: CardToken): void {
    const director = this.#director;
    const own = director.pileSpot(this.#human);
    this.#loot.push(token);
    const taken = [...director.getSnapshot().taken, from];
    director.publish({ taken });
    director.sound.land(0.7);
    token.glow('#e8b85c', 0.7);
    void token.fly({ x: own.x - 1.1 + this.#loot.length * 0.75, y: 0.02, z: own.z - 1.15, yaw: 0, tiltX: 0, tiltZ: 0, scale: 1.05, face: 0 }, { time: 0.3, arc: 0.4 });
    if (taken.length < this.#needed(victim)) return;
    const tops = taken.filter((where) => where === 'top').length;
    const choice: DemandChoice = this.#needed(victim) === 1 || tops === 2 ? 'top-top' : tops === 0 ? 'bottom-bottom' : 'top-bottom';
    director.hand(this.#loot.splice(0));
    director.stage.timeline.after(0.34, () =>
      director.session.act({ type: 'DEMAND', playerId: this.#human, opponentId: victim, choice }),
    );
  }

  /** Decidiu pelos botões: o que já tinha na mão volta à pilha antes. */
  settle(): void {
    const victim = this.#opened;
    if (!victim) return;
    const pile = this.#director.piles.get(victim)!;
    for (const token of this.#loot.splice(0)) {
      this.#director.stage.release(token);
      pile.set(pile.count + 1);
    }
    this.#director.publish({ taken: [] });
  }

  // ---------- Teclado ----------

  #key(event: KeyboardEvent): void {
    if ((event.target as Element | null)?.closest('button, a, input, dialog[open]')) return;
    const { session, slots } = this.#director;
    const act = event.code === 'Space' || event.code === 'Enter';
    if (act && !event.repeat) {
      const forced = forcedPlay(this.#view, this.#human);
      if (forced && !this.#grip) {
        event.preventDefault();
        session.act(forced);
      } else if (this.#hover !== null && slots.has(this.#hover)) {
        event.preventDefault();
        if (this.#sweeping) this.#grab(this.#hover);
        else if (this.#picking) this.#pick(this.#hover, slots.get(this.#hover)!);
      }
      return;
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.code];
    if (!step || !(this.#picking || this.#sweeping)) return;
    event.preventDefault();
    this.#setHover(this.#neighbour(step[0]!, step[1]!));
  }

  /** A carta mais próxima na direção da seta. */
  #neighbour(dx: number, dy: number): number | null {
    const { slots, stage } = this.#director;
    const from = this.#hover === null ? null : stage.layout.slots[this.#hover]!;
    if (!from) return slots.keys().next().value ?? null;
    let best: number | null = null;
    let score = Infinity;
    for (const slot of slots.keys()) {
      const { x, z } = stage.layout.slots[slot]!;
      const along = (x - from.x) * dx + (z - from.z) * dy;
      const off = Math.abs((x - from.x) * dy) + Math.abs((z - from.z) * dx);
      if (along < 0.2) continue;
      if (along + off * 2.5 < score) {
        score = along + off * 2.5;
        best = slot;
      }
    }
    return best ?? this.#hover;
  }

  // ---------- Ciclo ----------

  #frame(dt: number): void {
    this.#openVictim();
    const grip = this.#grip;
    if (!grip || grip.kind === 'sweep') return;
    const { stage, sound } = this.#director;
    const follow = 1 - Math.exp(-dt * 18);
    this.#velocity.multiplyScalar(Math.exp(-dt * 9));

    if (grip.kind === 'peel') {
      // A carta descola do tampo e dobra-se para o lado do dedo, sem mostrar nada.
      const { pose } = grip.token;
      const home = this.#director.slotPose(grip.slot);
      const dx = clamp((this.#last.x - grip.x) / 90, -1, 1);
      const dy = clamp((this.#last.y - grip.y) / 90, -1, 1);
      pose.x = lerp(pose.x, home.x! + dx * 0.3, follow);
      pose.z = lerp(pose.z, home.z! + dy * 0.3, follow);
      pose.y = lerp(pose.y, 0.42, follow);
      pose.tiltX = lerp(pose.tiltX, 0.28 - dy * 0.3, follow);
      pose.tiltZ = lerp(pose.tiltZ, -dx * 0.35, follow);
      return;
    }

    const { pile, tokens } = grip;
    const distance = this.#distance(grip);
    if (!grip.loose && distance > GRIP) {
      // Solta-se do peso da pilha.
      grip.loose = true;
      sound.flip();
      pile.bump(1.4);
      stage.camera.punch(0.012);
    }
    const armed = distance > ARM;
    if (armed !== this.#director.getSnapshot().armed) {
      this.#director.publish({ armed });
      if (armed) sound.tick();
    }
    if (!grip.loose && Math.random() < 0.25 && distance > 0.08) sound.pull(distance / GRIP);
    // Antes de se soltar resiste: anda menos do que o dedo.
    const give = grip.loose ? 1 : 0.45;
    tokens.forEach((token, i) => {
      const { pose } = token;
      const lag = 1 - Math.exp(-dt * (18 - i * 7));
      const tx = pile.spot.x + (this.#point.x - pile.spot.x) * give + (grip.loose ? i * 0.3 : 0);
      const tz = pile.spot.z + (this.#point.z - pile.spot.z) * give;
      pose.x = lerp(pose.x, tx, lag);
      pose.z = lerp(pose.z, tz, lag);
      const height = grip.from === 'top' ? pile.height + 0.15 : 0.03;
      pose.y = lerp(pose.y, grip.loose ? 0.55 + i * 0.04 : height, lag);
      pose.tiltX = lerp(pose.tiltX, clamp(this.#velocity.z * -0.05, -0.5, 0.5) + (grip.loose ? 0.2 : 0), lag);
      pose.tiltZ = lerp(pose.tiltZ, clamp(this.#velocity.x * -0.05, -0.55, 0.55), lag);
      pose.yaw = lerp(pose.yaw, i * -0.14, lag);
      pose.scale = lerp(pose.scale, armed ? 1.32 : 1.15, lag);
      token.glow(armed ? '#e8b85c' : null, 0.95);
    });
    if (armed && Math.random() < 0.4) stage.fx.trail(tokens[0]!.pose.x, 0.4, tokens[0]!.pose.z + 0.3, '#e8b85c');
  }

  /** Quando há tributo a cobrar, a pilha do adversário abre-se à frente da câmara. */
  #openVictim(): void {
    const victim = this.#victim;
    if (victim === this.#opened) return;
    const { piles, stage } = this.#director;
    if (this.#opened) {
      const pile = piles.get(this.#opened);
      pile?.spread(0);
      pile?.raise(0);
      if (!victim) void stage.camera.back(0.7);
    }
    this.#opened = victim;
    if (!victim) return;
    const pile = piles.get(victim)!;
    pile.spread(Math.min(0.07, 1.3 / pile.count));
    pile.raise(0.12);
    // Em ecrãs largos a câmara sobe o olhar, para a cara de quem paga não ficar cortada.
    const up = this.#director.character(victim) && !stage.layout.tall ? 2.9 : 0.7;
    void stage.camera.focus(new THREE.Vector3(pile.spot.x, up, pile.spot.z), 0.27, 0.9);
    this.#director.say(victim, 'youDemand', { chance: 0.8 });
  }
}
