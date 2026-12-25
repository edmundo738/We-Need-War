import * as THREE from 'three';
import type { Sound } from '../audio/sound.ts';
import { CAST, type CharacterId, type Mood } from '../cast/characters.ts';
import { BANTER, LINES, type Cue } from '../cast/lines.ts';
import { rankStrength, type Card, type Combination, type GuerraEvent, type PlayerId, type PublicView } from '../engine/index.ts';
import type { GuerraSession, SessionSnapshot } from '../session/session.ts';
import { does, listOf } from '../session/words.ts';
import { CARD_T, type CardToken, type Pose } from './cards.ts';
import { SUIT_STYLE } from './cardart.ts';
import { Guest } from './guest.ts';
import type { Seat, Spot } from './layout.ts';
import { roundSpots } from './layout.ts';
import { clamp, ease } from './motion.ts';
import { Pile } from './pile.ts';
import { seatOf, type Seating, type Sitter } from './seating.ts';
import type { Stage } from './stage.ts';

export interface Bubble {
  readonly who: PlayerId | CharacterId;
  readonly name: string;
  readonly color: string;
  readonly text: string;
  readonly key: number;
}

export interface Splash {
  readonly kind: 'title' | 'war' | 'rush' | 'victory' | 'out' | 'extension';
  readonly title: string;
  readonly detail: string;
  /** Quem aparece em grande plano. `null` é o jogador humano. */
  readonly faces: readonly { readonly id: PlayerId; readonly sitter: Sitter | null }[];
  readonly key: number;
}

export interface DirectorSnapshot {
  /** O estado que a mesa já mostrou, que pode vir atrás do motor. */
  readonly shown: SessionSnapshot;
  /** A cena acabou: pode-se jogar. */
  readonly ready: boolean;
  readonly bubble: Bubble | null;
  readonly splash: Splash | null;
  /** Carta(s) que o jogador tem na mão, à beira de a largar. */
  readonly armed: boolean;
  /** Cartas já arrancadas ao adversário, na exigência. */
  readonly taken: readonly ('top' | 'bottom')[];
  readonly over: boolean;
}

interface RitualCards {
  readonly visible: CardToken;
  readonly hidden: CardToken | null;
}

interface Batch {
  readonly events: readonly GuerraEvent[];
  readonly snapshot: SessionSnapshot;
}

const GOLD = '#e8b85c';
const CRIMSON = '#ff2f55';

/**
 * Transforma o que o motor diz que aconteceu em cena: cartas a voar, pancadas,
 * câmara, expressões e falas. Não decide nada sobre as regras.
 */
export class Director {
  readonly stage: Stage;
  readonly session: GuerraSession;
  readonly sound: Sound;
  readonly seating: Seating;
  readonly slots = new Map<number, CardToken>();
  readonly piles = new Map<PlayerId, Pile>();
  readonly guests = new Map<PlayerId, Guest>();
  readonly #round = new Map<PlayerId, CardToken>();
  readonly #ritual = new Map<PlayerId, RitualCards[]>();
  #contenders: PlayerId[] = [];
  #pot: CardToken[] = [];
  /** Cartas que o jogador já puxou com a mão e que a próxima jogada vai usar. */
  #handed: CardToken[] = [];

  readonly #queue: Batch[] = [];
  #pending: GuerraEvent[] = [];
  #playing = false;
  #release: (() => void) | null = null;
  #disposed = false;
  /** Quem ganhou, depois de a partida acabar. */
  #winner: PlayerId | null = null;
  readonly #cleanup: (() => void)[] = [];
  readonly #listeners = new Set<() => void>();
  #snapshot: DirectorSnapshot;

  readonly #moodUntil = new Map<CharacterId, number>();
  readonly #said = new Map<string, number>();
  readonly #gaze = new Map<CharacterId, { point: THREE.Vector3; until: number }>();
  #bubbleUntil = 0;
  #splashUntil = 0;
  #quiet = 0;
  #key = 0;
  #banter = Math.floor(Math.random() * BANTER.length);
  #streak = 0;
  /** O LEVA QUEM PUDER já começou para o jogador também. */
  rushOpen = false;
  #beatAt = 0;
  #lineSeq = 0;
  #voiceBusyUntil = 0;

  constructor(stage: Stage, sound: Sound, session: GuerraSession, seating: Seating) {
    this.stage = stage;
    this.sound = sound;
    this.session = session;
    this.seating = seating;
    this.#snapshot = {
      shown: session.getSnapshot(), ready: false, bubble: null, splash: null, armed: false, taken: [], over: false,
    };
    this.#cleanup.push(
      session.onEvents((events) => void this.#pending.push(...events)),
      session.subscribe(() => this.#onSession()),
      stage.onFrame((dt, time) => this.#frame(dt, time)),
      stage.onLayout(() => this.#relayout()),
    );
    stage.gather(false);
    this.#buildPiles();
    this.#placeGuests();
  }

  /** Levanta a câmara e começa a dar cartas. */
  begin(): void {
    const { view } = this.session.getSnapshot();
    this.#queue.push({ events: [{ type: 'CARDS_DEALT', count: 52, starter: view.players[0]!.id }], snapshot: this.session.getSnapshot() });
    void this.#play();
  }

  readonly getSnapshot = (): DirectorSnapshot => this.#snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  publish(changes: Partial<DirectorSnapshot>): void {
    this.#snapshot = { ...this.#snapshot, ...changes };
    for (const listener of this.#listeners) listener();
  }

  dispose(): void {
    this.#disposed = true;
    this.sound.stopVoice();
    for (const undo of this.#cleanup) undo();
    this.#release?.();
    this.stage.clear();
    this.stage.war(0);
    for (const puppet of Object.values(this.stage.puppets)) {
      puppet.slump(false);
      puppet.feel('idle');
    }
  }

  // ---------- Fila ----------

  #onSession(): void {
    const snapshot = this.session.getSnapshot();
    this.stage.timeline.pace = snapshot.speed;
    if (this.#pending.length > 0) {
      this.#queue.push({ events: this.#pending, snapshot });
      this.#pending = [];
      void this.#play();
    } else if (!this.#playing && this.#queue.length === 0) {
      this.publish({ shown: snapshot });
    } else {
      // Velocidade, automático e avisos aparecem já; o resto espera pela cena.
      const { speed, auto, notice } = snapshot;
      this.publish({ shown: { ...this.#snapshot.shown, speed, auto, notice } });
    }
  }

  async #play(): Promise<void> {
    if (this.#playing) return;
    this.#playing = true;
    this.#release = this.session.hold();
    this.publish({ ready: false });
    while (this.#queue.length > 0 && !this.#disposed) {
      const batch = this.#queue.shift()!;
      for (const event of batch.events) {
        await this.#perform(event, batch.snapshot.view);
        if (this.#disposed) return;
      }
      for (const { id, arsenalSize } of batch.snapshot.view.players) this.piles.get(id)?.set(arsenalSize);
      this.publish({ shown: batch.snapshot });
    }
    this.#playing = false;
    this.#quiet = 0;
    this.publish({ ready: true });
    this.#release?.();
    this.#release = null;
  }

  // ---------- Lugares ----------

  sitter(id: PlayerId): Sitter | null {
    return this.seating.sitters.get(id) ?? null;
  }

  character(id: PlayerId): CharacterId | null {
    const sitter = this.sitter(id);
    return sitter?.kind === 'character' ? sitter.id : null;
  }

  playerOf(character: CharacterId): PlayerId | null {
    for (const [id, sitter] of this.seating.sitters) if (sitter.kind === 'character' && sitter.id === character) return id;
    return null;
  }

  pileSpot(id: PlayerId): Spot {
    const sitter = this.sitter(id);
    return sitter ? seatOf(sitter, this.stage.layout).pile : this.stage.layout.human.pile;
  }

  #buildPiles(): void {
    const { stage } = this;
    const { tall } = stage.layout;
    this.session.players.forEach((id, index) => {
      const sitter = this.sitter(id);
      const scale = sitter === null ? (tall ? 1.15 : 1.05) : sitter.kind === 'guest' ? 0.62 : tall ? 0.72 : 0.85;
      const pile = new Pile(stage.library, this.pileSpot(id), scale, index + 1);
      this.piles.set(id, pile);
      stage.addPile(pile);
    });
  }

  #placeGuests(): void {
    for (const [id, sitter] of this.seating.sitters) {
      if (sitter.kind !== 'guest') continue;
      const seat: Seat = seatOf(sitter, this.stage.layout);
      let guest = this.guests.get(id);
      if (!guest) {
        guest = new Guest(sitter.index);
        this.guests.set(id, guest);
        this.stage.addGuest(guest);
      }
      guest.root.position.set(seat.x, 0, seat.z);
      guest.root.rotation.y = seat.yaw;
      guest.root.scale.setScalar(seat.scale);
    }
  }

  /** O ecrã rodou: tudo muda de sítio sem perder a partida. */
  #relayout(): void {
    const counts = new Map([...this.piles].map(([id, pile]) => [id, pile.count]));
    for (const pile of this.piles.values()) this.stage.removePile(pile);
    this.piles.clear();
    this.#buildPiles();
    this.#placeGuests();
    for (const [id, pile] of this.piles) pile.set(counts.get(id) ?? 0);
    for (const [slot, token] of this.slots) void token.fly(this.slotPose(slot), { time: 0.4 });
    // Espera que se sentem nos lugares novos.
    if (this.#winner !== null) return void this.stage.timeline.after(0.9, () => this.#showWinner(0.6));
    if (this.#contenders.length > 0) return this.#arrangeWar(0.4);
    for (const [id, token] of this.#round) void token.fly(this.#playPose(id), { time: 0.4 });
  }

  slotPose(slot: number): Partial<Pose> {
    const { slots, slotScale } = this.stage.layout;
    const spot = slots[slot]!;
    return { x: spot.x, y: (CARD_T / 2) * slotScale, z: spot.z, yaw: spot.yaw, tiltX: 0, tiltZ: 0, scale: slotScale };
  }

  #playPose(id: PlayerId): Partial<Pose> {
    const { layout } = this.stage;
    const expected = this.#expected();
    if (expected.length <= 4) {
      const sitter = this.sitter(id);
      const spot = sitter ? seatOf(sitter, layout).play : layout.human.play;
      const scale = layout.tall ? 1.35 : 1.4;
      return { x: spot.x, y: (CARD_T / 2) * scale, z: spot.z, yaw: spot.yaw, scale, tiltX: 0, tiltZ: 0 };
    }
    const { spots, scale } = roundSpots(layout, expected.length);
    const spot = spots[Math.max(0, expected.indexOf(id))]!;
    return { x: spot.x, y: (CARD_T / 2) * scale, z: spot.z, yaw: spot.yaw, scale, tiltX: 0, tiltZ: 0 };
  }

  #expected(): readonly PlayerId[] {
    return this.session.getSnapshot().view.round?.plays.map(({ playerId }) => playerId) ?? this.session.players;
  }

  // ---------- Acontecimentos ----------

  async #perform(event: GuerraEvent, view: PublicView): Promise<void> {
    const { stage, sound, session } = this;
    const { timeline, camera, fx } = stage;
    const { human } = session;

    switch (event.type) {
      case 'CARDS_DEALT':
        return this.#deal();

      case 'TURN_STARTED': {
        this.#streak = event.again ? this.#streak + 1 : 0;
        const spot = this.pileSpot(event.playerId);
        stage.aim(spot.x, spot.z);
        this.watch(new THREE.Vector3(0, 0, 0.3), 9);
        this.#lookAtPlayer(event.playerId, 1.1);
        if (event.playerId === human) sound.tick();
        else if (!event.again) this.say(event.playerId, 'myTurn', { chance: 0.42 });
        return timeline.wait(0.12);
      }

      case 'CARD_REVEALED': {
        const token = this.slots.get(event.slot)!;
        token.show(event.card);
        this.#act(event.playerId, 'lean');
        this.watch(token.root.position, 1.4);
        sound.flip();
        token.lift = 1;
        token.glow(token.suitColor(), 0.75);
        await token.fly({ ...this.slotPose(event.slot), face: 1 }, { time: 0.36, arc: 0.5, ease: ease.inOut });
        sound.land(0.35);
        if (event.card.rank === 'A' || event.card.rank === '7') {
          sound.special();
          this.#sparkle(token, 16);
        }
        return timeline.wait(0.18);
      }

      case 'CARD_SELECTED': {
        const token = this.slots.get(event.slot)!;
        this.#act(event.playerId, 'lean');
        this.watch(token.root.position, 1.2);
        token.lift = 1;
        token.glow(token.suitColor(), 0.75);
        sound.slide(0.8);
        return timeline.wait(0.24);
      }

      case 'SELECTION_CLEARED':
        for (const token of this.slots.values()) this.#lower(token);
        return;

      case 'PAIR_FOUND':
        return this.#pairFound(event.playerId, event.cards);

      case 'PAIR_COLLECTED':
        return this.#pairCollected(event.playerId, event.cards);

      case 'PAIR_MISSED':
        return this.#pairMissed(event.playerId, event.cards, view);

      case 'LEFTOVERS_REACHED':
        this.#splash('title', event.playerId === human ? 'O resto pode ser teu' : `${session.name(event.playerId)} chegou ao fim sem falhar`, `Já não há pares nas últimas ${event.count} cartas.`, 1.5);
        sound.special();
        this.say(event.playerId, 'leftovers');
        return timeline.wait(1.3);

      case 'LEFTOVERS_COLLECTED':
        sound.win();
        await this.#gather([...this.slots.values()], event.playerId, 0.05);
        this.slots.clear();
        return timeline.wait(0.3);

      case 'AGREEMENT_PROPOSED':
        return this.#proposed(event.proposer, event.recipient);

      case 'VOTE_CAST': {
        this.#lookAtPlayer(event.playerId, 1.4);
        this.say(event.playerId, event.accept ? 'voteYes' : 'voteNo');
        if (event.playerId === human && !event.accept) this.#audienceSays('youVoteNo');
        const seat = this.pileSpot(event.playerId);
        sound.land(1);
        void fx.text(event.accept ? 'ACEITO' : 'RECUSO', { at: [seat.x, event.playerId === human ? 0.75 : 1.3, seat.z + (event.playerId === human ? -0.7 : 0.4)], color: event.accept ? '#9dffb8' : CRIMSON, size: 0.62, hold: 0.8 });
        this.#act(event.playerId, event.accept ? 'nod' : 'slam');
        return timeline.wait(event.playerId === human ? 0.4 : 0.95);
      }

      case 'AGREEMENT_ACCEPTED':
        this.#splash('title', 'Tratado assinado', `${does(session, event.recipient, 'recebes', 'recebe')} o resto da mesa.`, 1.6);
        sound.win();
        void camera.back(1);
        await this.#gather([...this.slots.values()], event.recipient, 0.06);
        this.slots.clear();
        this.#audienceSays('dealDone', 0.6, event.recipient);
        return timeline.wait(0.5);

      case 'AGREEMENT_REFUSED':
        stage.impact(0, 0, 0.7, CRIMSON);
        sound.slam(0.8);
        return timeline.wait(0.35);

      case 'RUSH_STARTED':
        return this.#rushStarted();

      case 'CARD_GRABBED': {
        const token = this.slots.get(event.slot);
        if (!token) return;
        this.slots.delete(event.slot);
        token.tremble = 0;
        token.glow(event.playerId === human ? GOLD : CRIMSON, 0.8);
        this.#act(event.playerId, 'lean');
        this.watch(token.root.position, 0.5);
        sound.slide(1.3);
        fx.burst({ kind: 'glow', count: 8, at: [token.pose.x, 0.15, token.pose.z], colors: [event.playerId === human ? GOLD : CRIMSON], speed: 2.4, life: 0.5, size: 0.16 });
        void this.#toPile([token], event.playerId, { time: 0.34, arc: 0.7 });
        if (this.slots.size === 0) return timeline.wait(0.5);
        return;
      }

      case 'PAIR_PHASE_ENDED':
        return this.#toWar(view);

      case 'ROUND_STARTED':
        this.#contenders = [];
        stage.war(0);
        sound.setTension('round');
        stage.aim(0, 0);
        this.watch(new THREE.Vector3(0, 0, 0), 2);
        void camera.go('round', 0.7);
        this.#comments(view);
        return timeline.wait(0.1);

      case 'CARD_PLAYED':
        return this.#cardPlayed(event.playerId, event.card);

      case 'ROUND_WON':
        return this.#roundWon(event.playerId, event.card);

      case 'PRIZE_COLLECTED': {
        const tokens = this.#allInPlay(event.playerId);
        const big = tokens.length > 8;
        await this.#gather(tokens, event.playerId, big ? 0.045 : 0.02);
        this.#clearPlay();
        return timeline.wait(big ? 0.4 : 0.06);
      }

      case 'WAR_STARTED':
        return this.#warStarted(event.contenders, event.card);

      case 'RITUAL_OPENED':
        this.#contenders = [...event.contenders];
        if (event.stage > 1) {
          this.#splash('extension', 'Prolongamento', 'O mesmo confronto. Mais uma escondida, mais uma à vista.', 1.3);
          sound.war();
          stage.impact(0, 0, 0.6, CRIMSON);
          this.#contenders.forEach((id) => this.say(id, 'tied', { chance: 0.7 }));
        }
        this.#arrangeWar(0.45);
        return timeline.wait(event.stage > 1 ? 1.1 : 0.35);

      case 'CONTENDER_EXHAUSTED': {
        const at = this.column(event.playerId);
        void fx.text('SEM CARTAS', { at: [at.x, 0.9, at.z], color: '#c9c2e0', size: 0.55 });
        sound.lose();
        this.#mood(event.playerId, 'panic', 3);
        return timeline.wait(0.9);
      }

      case 'RITUAL_PLACED':
        return this.#ritualPlaced(event.playerId, event.visible, event.hasHidden);

      case 'VISIBLE_COMPARED':
        return this.#visibleCompared(event.leaders);

      case 'HIDDEN_REVEALED':
        return this.#hiddenRevealed(event.playerId, event.card);

      case 'COMBINATIONS_COMPARED':
        return this.#combinations(event.combinations, event.leaders);

      case 'WAR_WON':
        return this.#warWon(event.playerId);

      case 'WAR_UNRESOLVED': {
        this.#splash('extension', 'Ninguém venceu', `${event.pot} cartas ficam na mesa para quem ganhar a próxima ronda.`, 1.9);
        const tokens = this.#allInPlay(null);
        this.#pot = tokens;
        this.#round.clear();
        this.#ritual.clear();
        tokens.forEach((token, i) => void token.fly(this.#asidePose(i), { time: 0.5, delay: i * 0.03, arc: 0.4 }));
        return timeline.wait(1.8);
      }

      case 'CARDS_DEMANDED':
        return this.#demanded(event.playerId, event.opponentId, event.taken);

      case 'PLAYERS_ELIMINATED':
        return this.#eliminated(event.players, event.place);

      case 'GAME_ENDED':
        return this.#ended(event.result.winners, view);
    }
  }

  // ---------- Fase I ----------

  async #deal(): Promise<void> {
    const { stage, sound } = this;
    const { timeline, camera } = stage;
    sound.setTension('pairs');
    void camera.go('pairs', 2.3);
    const deck = new Pile(stage.library, { x: 0, z: stage.layout.center.z, yaw: 0 }, 1.1, 99);
    deck.set(52);
    stage.addPile(deck);
    this.#splash('title', 'Conquista de pares', 'Duas cartas da mesma família. Decora tudo o que vires.', 2.4);
    await timeline.wait(1);
    this.#audienceSays('sit', 1);
    const order = Array.from({ length: 52 }, (_, i) => i).sort(() => Math.random() - 0.5);
    const flights: Promise<void>[] = [];
    for (const [i, slot] of order.entries()) {
      const token = stage.spawn();
      Object.assign(token.pose, { x: 0, y: deck.height + 0.02, z: stage.layout.center.z, scale: 1.1 });
      this.slots.set(slot, token);
      deck.set(51 - i);
      if (i % 2 === 0) sound.slide(0.55);
      flights.push(token.fly(this.slotPose(slot), { time: 0.5, arc: 0.55, ease: ease.out, spin: i % 3 === 0 ? 1 : 0 }));
      await timeline.wait(0.03);
    }
    await Promise.all(flights);
    stage.removePile(deck);
    stage.impact(0, 0, 0.35);
    sound.land(1);
    await timeline.wait(0.25);
  }

  #tokenOf(card: Card): CardToken {
    for (const token of this.slots.values()) if (token.card?.id === card.id) return token;
    throw new Error(`Carta fora da mesa: ${card.id}`);
  }

  #lower(token: CardToken): void {
    token.lift = 0;
    token.tremble = 0;
    token.glow(null);
  }

  async #pairFound(id: PlayerId, cards: readonly [Card, Card]): Promise<void> {
    const { stage, sound } = this;
    const [a, b] = cards.map((card) => this.#tokenOf(card)) as [CardToken, CardToken];
    const mid = { x: clamp((a.pose.x + b.pose.x) / 2, -2.4, 2.4) * (stage.layout.tall ? 0.4 : 1), z: (a.pose.z + b.pose.z) / 2 - 0.1 };
    const color = SUIT_STYLE[cards[0].suit].neon;
    const left = a.pose.x <= b.pose.x ? a : b;
    const right = left === a ? b : a;
    sound.slide();
    // Levantam-se, encontram-se no ar e batem uma na outra.
    await Promise.all([left, right].map((token, i) =>
      token.fly({ x: mid.x + (i ? 0.42 : -0.42), y: 1.25, z: mid.z, yaw: i ? -0.08 : 0.08, tiltX: 0.62, scale: 1.35 }, { time: 0.34, ease: ease.out }),
    ));
    sound.pair();
    stage.camera.punch(0.07);
    stage.impact(mid.x, mid.z, 0.22, color);
    stage.fx.burst({ kind: 'glow', count: 26, at: [mid.x, 1.3, mid.z], colors: [color, '#fff2c4'], speed: 3.4, up: 1.6, life: 0.7, size: 0.2 });
    stage.fx.burst({ kind: cards[0].suit === 'hearts' ? 'heart' : cards[0].suit === 'spades' ? 'petal' : 'star', count: 12, at: [mid.x, 1.3, mid.z], colors: [color, GOLD], speed: 2.6, up: 3.2, life: 1.2, size: 0.2, bounce: true });
    this.#mood(id, 'proud', 2.4);
    this.#act(id, 'hop');
    if (this.#streak >= 2) {
      void stage.fx.text(`x${this.#streak}`, {
        at: [mid.x, 1.9, mid.z], color: this.#streak >= 4 ? GOLD : color, size: this.#streak >= 4 ? 1.15 : 0.85, hold: 0.9,
      });
      sound.special();
    }
    if (id === this.session.human) {
      this.#audienceSays('yourPair', this.#streak > 1 ? 0.7 : 0.4);
      this.#reply('otherPair', 0.5, id);
    } else if (this.#streak >= 2) {
      this.say(id, 'myStreak', { chance: 0.7 });
      this.#reply(this.#streak >= 3 ? 'yourPair' : 'otherPair', 0.6, id);
    } else if (Math.random() < 0.45) {
      this.say(id, 'myPair');
      this.#reply('otherPair', 0.5, id);
    } else {
      this.#audienceSays('otherPair', 0.35, id);
    }
    await stage.timeline.wait(0.42);
  }

  async #pairCollected(id: PlayerId, cards: readonly [Card, Card]): Promise<void> {
    const tokens = cards.map((card) => this.#tokenOf(card));
    for (const [slot, token] of this.slots) if (tokens.includes(token)) this.slots.delete(slot);
    for (const token of tokens) this.#lower(token);
    await this.#toPile(tokens, id, { time: 0.44, arc: 0.5, gap: 0.07 });
  }

  async #pairMissed(id: PlayerId, cards: readonly [Card, Card], view: PublicView): Promise<void> {
    const { stage, sound } = this;
    const tokens = cards.map((card) => this.#tokenOf(card));
    for (const token of tokens) {
      token.glow(CRIMSON, 0.9);
      token.tremble = 1;
    }
    sound.miss();
    const at = this.pileSpot(id);
    stage.impact(at.x, at.z, 0.3, CRIMSON);
    stage.camera.shake(0.12);
    this.#mood(id, 'pout', 2.2);
    this.#act(id, 'shake');
    if (id === this.session.human) {
      this.#audienceSays('yourMiss', 0.75);
      this.#reply('otherMiss', 0.55, id);
    } else if (Math.random() < 0.5) {
      this.say(id, 'myMiss');
      this.#reply('otherMiss', 0.55, id);
    } else {
      this.#audienceSays('otherMiss', 0.6, id);
    }
    if (id === this.session.human) for (const other of this.#castPlaying()) this.#express(other, Math.random() < 0.5 ? 'laugh' : 'smug', 1.8);
    await stage.timeline.wait(view.cardsOnTable <= 8 ? 0.5 : 0.75);
    for (const token of tokens) this.#lower(token);
  }

  async #proposed(proposer: PlayerId, recipient: PlayerId): Promise<void> {
    const { stage, session } = this;
    this.sound.special();
    this.#splash('title', 'Votação', `${does(session, proposer, 'queres', 'quer')} dar o resto a ${recipient === session.human ? 'ti' : proposer === recipient ? 'si' : session.name(recipient)}. Basta um não.`, 2);
    const x = recipient === session.human ? 'ti' : session.name(recipient);
    if (proposer !== session.human) {
      void stage.camera.focus(this.#headOf(proposer), 0.34, 1);
      this.say(proposer, proposer === recipient ? 'proposeMe' : 'propose', { x });
    } else {
      this.#audienceSays('againstDeal', 1, recipient);
    }
    for (const token of this.slots.values()) token.glow(GOLD, 0.45);
    await stage.timeline.wait(1.9);
    void stage.camera.back(0.8);
  }

  async #rushStarted(): Promise<void> {
    const { stage, sound } = this;
    this.#splash('rush', 'Leva quem puder!', 'Arrasta por cima das cartas e apanha todas as que conseguires.', 1.2);
    sound.alarm();
    sound.setTension('rush');
    stage.war(0.45);
    stage.impact(0, 0, 0.8, GOLD);
    void stage.camera.go('pairs', 0.8);
    for (const id of this.#castPlaying()) {
      this.#express(id, id === 'nami' ? 'focus' : 'panic', 6);
      stage.puppets[id].gesture('hop');
    }
    const speakers = this.#castPlaying();
    const someone = speakers[Math.floor(Math.random() * speakers.length)];
    if (someone) this.say(this.playerOf(someone)!, 'rush');
    for (const token of this.slots.values()) {
      token.tremble = 0.7;
      token.lift = 0.35;
      token.glow(GOLD, 0.8);
    }
    await stage.timeline.wait(1.25);
    this.rushOpen = true;
  }

  async #toWar(view: PublicView): Promise<void> {
    const { stage, sound, session } = this;
    this.rushOpen = false;
    stage.war(0);
    const most = Math.max(...view.players.map(({ arsenalSize }) => arsenalSize));
    const leader = view.players.find(({ arsenalSize }) => arsenalSize === most)!;
    if (this.character(leader.id)) this.say(leader.id, 'rushWin', { chance: 0.6 });
    await stage.timeline.wait(0.8);
    if (view.phase === 'GAME_OVER') return;
    sound.war();
    stage.impact(0, 0, 1, CRIMSON);
    this.#splash('title', 'Agora é guerra', `${does(session, session.human, 'entras', 'entra')} com ${view.players[0]!.arsenalSize} cartas. A mais antiga joga primeiro.`, 2.3);
    void stage.camera.go('round', 1.9);
    this.#audienceSays('toWar', 1);
    await stage.timeline.wait(1.9);
  }

  // ---------- Fase II ----------

  /** Tira uma carta do fundo do arsenal. As que o jogador já puxou à mão vêm de onde ele as largou. */
  #draw(id: PlayerId): CardToken {
    if (id === this.session.human && this.#handed.length > 0) return this.#handed.shift()!;
    const pile = this.piles.get(id)!;
    const token = this.stage.spawn();
    Object.assign(token.pose, { x: pile.spot.x, y: 0.02, z: pile.spot.z, yaw: pile.spot.yaw, scale: pile.scale, face: 0 });
    pile.set(pile.count - 1, -0.4);
    return token;
  }

  hand(tokens: CardToken[]): void {
    this.#handed = tokens;
  }

  /** A jogada foi recusada: as cartas voltam ao fundo do arsenal. */
  takeBack(): CardToken[] {
    return this.#handed.splice(0);
  }

  async #cardPlayed(id: PlayerId, card: Card): Promise<void> {
    const { stage, sound } = this;
    const token = this.#draw(id);
    this.#round.set(id, token);
    const pose = this.#playPose(id);
    const special = card.rank === 'A' || card.rank === '7';
    token.show(card);
    this.#act(id, special ? 'slam' : 'lean');
    sound.slide();
    const expected = this.#expected();
    const land = token
      .fly({ ...pose, face: 1 }, { time: special ? 0.46 : 0.34, arc: special ? 1.5 : 0.75, ease: special ? ease.in : ease.inOut })
      .then(() => {
        const [x, z] = [pose.x!, pose.z!];
        if (special) {
          stage.impact(x, z, 0.75, SUIT_STYLE[card.suit].neon);
          sound.slam(0.8);
          sound.special();
          this.#sparkle(token, 26);
          stage.timeline.freeze(0.05);
          if (this.character(id)) this.say(id, 'highCard', { chance: 0.35 });
        } else {
          sound.land(0.4 + rankStrength(card.rank) * 0.04);
          stage.fx.burst({ kind: 'smoke', count: 4, at: [x, 0.05, z], colors: [0x8a7aa0], speed: 1.2, up: 0.3, life: 0.4, size: 0.4, gravity: 0 });
        }
      });
    // As últimas cartas caem mais devagar: é aí que se sente a pressão.
    const last = this.#round.size === expected.length;
    if (last || special) await land;
    else await stage.timeline.wait(0.15);
    if (last) await stage.timeline.wait(0.12);
  }

  async #roundWon(id: PlayerId, card: Card): Promise<void> {
    const { stage, sound, session } = this;
    const winner = this.#round.get(id)!;
    for (const [other, token] of this.#round) {
      if (other === id) continue;
      void token.fly({ tiltZ: 0, y: CARD_T, scale: token.pose.scale * 0.92 }, { time: 0.22 });
      this.watch(winner.root.position, 1);
      if (token.card && (token.card.rank === 'A' || token.card.rank === '7')) this.say(other, 'loseBig', { chance: 0.75 });
    }
    winner.glow(winner.suitColor(), 1);
    winner.lift = 1;
    sound.pair();
    stage.fx.crown(new THREE.Vector3(winner.pose.x, 0.85, winner.pose.z - 0.4), 0.7, 0.35);
    if (id === session.human) {
      this.#audienceSays('yourRound', 0.22);
      stage.camera.punch(0.03);
    } else {
      this.#mood(id, 'smug', 1.6);
      this.say(id, 'myRound', { chance: 0.24 });
    }
    void card;
    await stage.timeline.wait(0.5);
    winner.lift = 0;
    winner.glow(null);
  }

  #allInPlay(winner: PlayerId | null): CardToken[] {
    const order = [...this.#round.keys()].sort((a, b) => Number(b === winner) - Number(a === winner));
    return [
      ...this.#pot,
      ...order.map((id) => this.#round.get(id)!),
      ...[...this.#ritual.values()].flat().flatMap(({ hidden, visible }) => (hidden ? [hidden, visible] : [visible])),
    ];
  }

  #clearPlay(): void {
    this.#round.clear();
    this.#ritual.clear();
    this.#pot = [];
  }

  // ---------- Guerra ----------

  async #warStarted(contenders: readonly PlayerId[], card: Card): Promise<void> {
    const { stage, sound, session } = this;
    const { human } = session;
    this.#contenders = [...contenders];
    for (const id of contenders) {
      const token = this.#round.get(id)!;
      token.glow(CRIMSON, 1);
      token.tremble = 1;
      token.lift = 0.6;
    }
    await stage.timeline.wait(0.32);
    stage.timeline.freeze(0.14);
    sound.war();
    sound.setTension('war');
    stage.war(1);
    stage.impact(0, 0, 1.25, CRIMSON);
    stage.fx.burst({ kind: 'shard', count: 40, at: [0, 0.2, 0], colors: [CRIMSON, '#ff8a3c', '#3a1230'], speed: 5, up: 5, life: 1.3, size: 0.2, gravity: 9, bounce: true });
    const names = contenders.map((id) => session.name(id));
    this.#splash('war', 'Guerra!', `${listOf(names)}. Empate em ${card.rank}.`, 1.9, contenders);
    for (const id of contenders) this.#mood(id, 'angry', 3.5);
    for (const id of this.#castPlaying()) if (!contenders.includes(this.playerOf(id)!)) this.#express(id, 'shocked', 2.4);
    void stage.camera.go('war', 1.1);
    this.#arrangeWar(0.7);
    const rival = contenders.find((id) => this.character(id));
    // Falam depois do corte, para os olhos aparecerem sempre em fúria.
    await stage.timeline.wait(1.75);
    const mine = contenders.includes(human);
    if (rival && (mine || Math.random() < 0.6)) this.say(rival, mine ? 'warYou' : 'warMine');
    else this.#audienceSays('warWatch', 1, ...contenders);
  }

  #columnIndex(id: PlayerId): number {
    return Math.max(0, this.#warOrder().indexOf(id));
  }

  /** Quem entrou na guerra mantém a coluna até ao fim, mesmo depois de cair. */
  #warOrder(): PlayerId[] {
    const all = new Set([...this.#contenders, ...this.#ritual.keys()]);
    return this.session.players.filter((id) => all.has(id));
  }

  #warScale(): { pitch: number; scale: number } {
    const n = this.#warOrder().length;
    if (this.stage.layout.tall) return n <= 2 ? { pitch: 2.75, scale: 1.55 } : n === 3 ? { pitch: 1.9, scale: 1.08 } : { pitch: 1.42, scale: 0.82 };
    return n <= 2 ? { pitch: 3.5, scale: 1.7 } : n === 3 ? { pitch: 2.75, scale: 1.4 } : { pitch: 2.2, scale: 1.15 };
  }

  /** Onde combate cada um, dentro da guerra. */
  column(id: PlayerId): { x: number; z: number; scale: number } {
    const { pitch, scale } = this.#warScale();
    const n = this.#warOrder().length;
    return { x: (this.#columnIndex(id) - (n - 1) / 2) * pitch, z: this.stage.layout.tall ? 0.7 : 0.75, scale };
  }

  /** Dispõe as cartas da guerra: a mais recente à frente, as anteriores atrás, o resto de lado. */
  #arrangeWar(time: number): void {
    const order = this.#warOrder();
    let aside = 0;
    for (const token of this.#pot) void token.fly(this.#asidePose(aside++), { time });
    for (const [id, token] of this.#round) {
      token.tremble = 0;
      token.lift = 0;
      token.glow(null);
      if (!order.includes(id)) {
        void token.fly(this.#asidePose(aside++), { time, arc: 0.3 });
        continue;
      }
      const { x, z, scale } = this.column(id);
      void token.fly({ x, z: z - 0.98 * scale, y: CARD_T, yaw: 0, scale: scale * 0.62 }, { time, arc: 0.4 });
    }
    for (const [id, rituals] of this.#ritual) {
      rituals.forEach((ritual, i) => {
        const past = this.#contenders.includes(id) ? rituals.length - i : rituals.length - 1 - i;
        if (past === 0) return;
        const { x, z, scale } = this.column(id);
        [ritual.hidden, ritual.visible].forEach((token, k) => {
          if (!token) return;
          token.glow(null);
          void token.fly({ x: x + (k ? 0.24 : -0.24) * scale + (i - 0.5) * 0.12, z: z - 0.98 * scale, y: CARD_T * (3 + i * 2 + k), yaw: (k ? -0.12 : 0.12) * (i + 1), scale: scale * 0.56 }, { time, arc: 0.4 });
        });
      });
    }
  }

  #asidePose(i: number): Partial<Pose> {
    const { layout } = this.stage;
    return layout.tall
      ? { x: -1.7 + i * 0.36, z: 2.55, y: CARD_T * (i + 1), yaw: 0.2 - i * 0.04, scale: 0.72 }
      : { x: -4.55 + i * 0.2, z: 0.35 + (i % 2) * 0.05, y: CARD_T * (i + 1), yaw: 0.34 - i * 0.07, scale: 0.72 };
  }

  async #ritualPlaced(id: PlayerId, card: Card, hasHidden: boolean): Promise<void> {
    const { stage, sound } = this;
    const { x, z, scale } = this.column(id);
    const gap = 0.36 * scale;
    const y = (CARD_T / 2) * scale;
    const special = card.rank === 'A' || card.rank === '7';
    const hidden = hasHidden ? this.#draw(id) : null;
    const visible = this.#draw(id);
    const list = this.#ritual.get(id) ?? [];
    this.#ritual.set(id, [...list, { hidden, visible }]);
    this.#act(id, 'slam');
    if (hidden) {
      sound.slide();
      void hidden.fly({ x: x - gap, y, z, yaw: 0.05, scale, face: 0, tiltX: 0, tiltZ: 0 }, { time: 0.32, arc: 0.5 }).then(() => sound.land(0.6));
      hidden.glow('#8538c8', 0.6);
      await stage.timeline.wait(0.2);
    }
    visible.show(card);
    await visible.fly({ x: hidden ? x + gap : x, y, z, yaw: -0.04, scale, face: 1, tiltX: 0, tiltZ: 0 }, { time: 0.4, arc: 1.5, ease: ease.in });
    stage.impact(x, z, special ? 0.95 : 0.6, special ? SUIT_STYLE[card.suit].neon : CRIMSON);
    sound.slam(special ? 1 : 0.7);
    if (special) {
      sound.special();
      this.#sparkle(visible, 26);
    }
    this.say(id, 'ritual', { chance: 0.25 });
    this.#mood(id, special ? 'smug' : 'focus', 3);
    await stage.timeline.wait(0.28);
  }

  #current(id: PlayerId): RitualCards | undefined {
    return this.#ritual.get(id)?.at(-1);
  }

  async #visibleCompared(leaders: readonly PlayerId[]): Promise<void> {
    const { stage, sound } = this;
    sound.heartbeat();
    await stage.timeline.wait(0.45);
    for (const id of this.#contenders) {
      const cards = this.#current(id);
      if (!cards) continue;
      const leading = leaders.includes(id);
      cards.visible.glow(leading ? cards.visible.suitColor() : null, 1);
      cards.visible.lift = leading ? 0.7 : 0;
      if (!leading) this.#mood(id, 'shocked', 2.4);
    }
    if (leaders.length > 1) {
      const { z, scale } = this.column(leaders[0]!);
      stage.timeline.freeze(0.08);
      sound.slam(0.7);
      stage.camera.shake(0.35);
      void stage.fx.text('EMPATE!', { at: [0, 1.4, z - 0.4 * scale], color: '#ffb35c', size: 0.85, hold: 0.6 });
      await stage.timeline.wait(0.9);
    } else {
      sound.pair();
      await stage.timeline.wait(0.5);
    }
    for (const id of this.#contenders) if (this.#current(id)) this.#current(id)!.visible.lift = 0;
  }

  async #hiddenRevealed(id: PlayerId, card: Card): Promise<void> {
    const { stage, sound } = this;
    const token = this.#current(id)?.hidden;
    if (!token) return;
    const special = card.rank === 'A' || card.rank === '7';
    this.watch(token.root.position, 1.4);
    // Suspense: a carta treme antes de se mostrar.
    token.lift = 0.8;
    token.tremble = 1.2;
    sound.riser(0.55);
    void stage.camera.focus(new THREE.Vector3(token.pose.x, 0.2, token.pose.z), 0.26, 0.5);
    await stage.timeline.wait(0.55);
    token.tremble = 0;
    token.show(card);
    token.glow(token.suitColor(), 1);
    sound.flip();
    await token.fly({ face: 1 }, { time: 0.26, arc: 0.9, ease: ease.inOut });
    token.lift = 0;
    stage.timeline.freeze(0.07);
    stage.impact(token.pose.x, token.pose.z, special ? 1 : 0.6, SUIT_STYLE[card.suit].neon);
    sound.slam(special ? 1.1 : 0.7);
    if (special) {
      sound.special();
      this.#sparkle(token, 34);
    }
    await stage.timeline.wait(0.3);
  }

  async #combinations(
    combinations: readonly { playerId: PlayerId; combination: Combination }[],
    leaders: readonly PlayerId[],
  ): Promise<void> {
    const { stage, sound } = this;
    void stage.camera.go('war', 0.6);
    const { scale } = this.#warScale();
    const size = clamp(0.5 * scale, 0.42, 0.72);
    for (const { playerId, combination } of combinations) {
      if (combination.familyBonus === 0) continue;
      const { x, z } = this.column(playerId);
      sound.special();
      const color = SUIT_STYLE[combination.visible.suit].neon;
      stage.fx.burst({ kind: 'glow', count: 18, at: [x, 0.3, z], colors: [color], speed: 2.4, up: 2, life: 0.8, size: 0.2 });
      void stage.fx.text(`+${combination.familyBonus} família`, { at: [x, 1.15, z + 0.1], color, size: size * 1.05, hold: 0.55 });
    }
    if (combinations.some(({ combination }) => combination.familyBonus > 0)) await stage.timeline.wait(0.85);
    for (const { playerId, combination } of combinations) {
      const { x, z } = this.column(playerId);
      void stage.fx.text(total(combination), { at: [x, 0.95, z + 0.1], color: leaders.includes(playerId) ? '#ffe6a8' : '#b9aecb', size: size * 1.25, hold: 1.1 });
    }
    sound.heartbeat();
    await stage.timeline.wait(1.25);
    if (leaders.length > 1) {
      sound.slam(1);
      stage.impact(0, 0.5, 0.8, '#ffb35c');
      void stage.fx.text('EMPATE!', { at: [0, 1.6, 0.4], color: '#ffb35c', size: 0.95, hold: 0.7 });
      await stage.timeline.wait(0.9);
    }
  }

  async #warWon(id: PlayerId): Promise<void> {
    const { stage, sound, session } = this;
    const { human } = session;
    const { x, z } = this.column(id);
    const losers = this.#warOrder().filter((other) => other !== id);
    stage.timeline.freeze(0.16);
    stage.impact(x, z, 1.7, GOLD);
    sound.slam(1.3);
    sound.fanfare();
    stage.fx.burst({ kind: 'crown', count: 16, at: [x, 0.5, z], colors: [GOLD, '#fff2c4'], speed: 3.4, up: 6, life: 1.9, size: 0.3, gravity: 7, bounce: true });
    stage.fx.burst({ kind: 'glow', count: 60, at: [x, 0.4, z], colors: [GOLD, CRIMSON, '#fff2c4'], speed: 6, up: 3.4, life: 1, size: 0.24 });
    this.#splash('victory', id === human ? 'Venceste a guerra' : `${session.name(id)} vence a guerra`, `Leva as ${this.#allInPlay(null).length} cartas em disputa.`, 1.7, [id]);
    for (const loser of losers) {
      this.#mood(loser, Math.random() < 0.5 ? 'shocked' : 'crying', 3.4);
      this.#act(loser, 'recoil');
    }
    if (id === human) {
      this.#audienceSays('warYouWon', 1, id);
    } else {
      this.#mood(id, 'laugh', 3);
      this.#act(id, 'slam');
      this.say(id, 'warWon');
      void stage.camera.focus(this.#headOf(id), 0.2, 0.7);
    }
    await stage.timeline.wait(1.5);
    stage.war(0.35);
    void stage.camera.go('war', 0.6);
    if (losers.includes(human)) this.#audienceSays('warYouLost', 0.7, id);
    else if (losers[0] && this.character(losers[0])) this.say(losers[0], 'warLost', { chance: 0.6 });
  }

  async #demanded(id: PlayerId, opponent: PlayerId, taken: readonly ('top' | 'bottom')[]): Promise<void> {
    const { stage, sound } = this;
    const pile = this.piles.get(opponent)!;
    pile.spread(0);
    pile.raise(0);
    this.publish({ taken: [] });
    if (taken.length === 0) return stage.timeline.wait(0.2);
    const mine = id === this.session.human ? this.takeBack() : [];
    if (mine.length === 0) {
      this.say(id, 'demand', { chance: 0.7 });
      this.#act(id, 'lean');
    }
    const tokens = taken.map((from, i) => {
      if (mine[i]) return mine[i];
      const token = stage.spawn();
      Object.assign(token.pose, { x: pile.spot.x, y: from === 'top' ? pile.height : 0.02, z: pile.spot.z, yaw: pile.spot.yaw, scale: pile.scale });
      pile.set(pile.count - 1, -0.5);
      return token;
    });
    this.#mood(opponent, 'angry', 2.2);
    this.#act(opponent, 'recoil');
    if (Math.random() < 0.7) this.say(opponent, 'demanded');
    for (const token of tokens) {
      token.glow(CRIMSON, 0.9);
      sound.slide(1.4);
      void this.#toPile([token], id, { time: 0.6, arc: 1.3 });
      await stage.timeline.wait(0.2);
    }
    await stage.timeline.wait(0.6);
  }

  // ---------- Quedas e fim ----------

  async #eliminated(players: readonly PlayerId[], place: number): Promise<void> {
    const { stage, sound, session } = this;
    const { human } = session;
    stage.war(0);
    const mine = players.includes(human);
    const names = players.map((id) => (id === human ? 'Tu' : session.name(id)));
    this.#splash('out', mine ? 'Ficaste sem cartas' : `${listOf(names)} ${players.length > 1 ? 'caem' : 'cai'}`, `Arsenal a zero. ${place}.º lugar.`, 2, players);
    sound.eliminated();
    stage.impact(this.pileSpot(players[0]!).x, this.pileSpot(players[0]!).z, 1.1, '#8a7aa0');
    for (const id of players) {
      const character = this.character(id);
      const spot = this.pileSpot(id);
      stage.fx.burst({ kind: 'petal', count: 26, at: [spot.x, 1.2, spot.z], colors: ['#6a5a80', '#3a2a4c', CRIMSON], speed: 1.8, up: 2.4, life: 2, size: 0.2, gravity: 1.8 });
      this.guests.get(id)?.feel('out');
      if (!character) continue;
      stage.puppets[character].flash('#ffffff', 0.6);
      stage.puppets[character].slump(true);
      this.#express(character, 'crying', 5);
      this.say(id, 'out');
    }
    const first = players.find((id) => id !== human);
    if (first) void stage.camera.focus(this.#headOf(first), 0.36, 0.9);
    else this.#audienceSays('youOut', 1);
    await stage.timeline.wait(2);
    if (first && !mine) this.#audienceSays('otherOut', 0.8, ...players);
    void stage.camera.go('round', 0.9);
    await stage.timeline.wait(0.5);
  }

  async #ended(winners: readonly PlayerId[], view: PublicView): Promise<void> {
    const { stage, sound, session } = this;
    const { human } = session;
    const won = winners.includes(human);
    for (const token of [...stage.tokens]) stage.release(token);
    this.slots.clear();
    this.#clearPlay();
    // Quem caiu nas jogadas saltadas também tem de aparecer caído. Se ganha o jogador, levantam-se para o ver.
    for (const { id, place, arsenalSize } of view.players) {
      const character = this.character(id);
      if (place !== 1) this.guests.get(id)?.feel('out');
      if (character) stage.puppets[character].slump(place !== 1 && !won);
      this.piles.get(id)?.set(arsenalSize);
    }
    stage.war(0);
    sound.setTension('end');
    const throne = this.pileSpot(human);
    stage.aim(0, won ? throne.z - 0.4 : 0);
    void stage.camera.go('final', 1.9).then(() => {
      this.#winner = won ? human : winners[0]!;
      this.#showWinner(won ? 1.1 : 1.6);
      if (!won) return;
      // A coroa cai em cima do arsenal e a mesa toda sente.
      stage.timeline.after(0.45, () => {
        if (this.#disposed) return;
        sound.slam(1);
        stage.impact(throne.x, throne.z, 1.3, GOLD);
        for (const kind of ['crown', 'star', 'glow'] as const) {
          stage.fx.burst({ kind, count: 34, at: [throne.x, 0.9, throne.z], colors: [GOLD, '#fff2c4', '#ffb347'], speed: 4.6, up: 5.2, life: 2.2, size: 0.24, gravity: 6, bounce: true });
        }
        for (const id of Object.keys(stage.puppets) as CharacterId[]) stage.puppets[id].gesture(id === 'star' ? 'hop' : 'recoil');
      });
    });
    if (won) sound.fanfare();
    else sound.lose();
    const rain = (at: number) => stage.timeline.after(at, () => {
      for (let i = 0; i < 5; i++) {
        stage.fx.burst({ kind: i % 2 ? 'crown' : 'star', count: 9, at: [(Math.random() - 0.5) * 9, 5, -2 + Math.random() * 3], colors: [GOLD, '#fff2c4', CRIMSON, '#a672ff'], speed: 1.4, up: 0.6, life: 3, size: 0.22, gravity: 2.2, bounce: true });
      }
    });
    for (let i = 0; i < 7; i++) rain(i * 0.45);
    const champion = winners.map((id) => this.character(id)).find((id) => id !== null);
    if (won) {
      // Cada uma perde à sua maneira: a Zuleika engole, a Star desaba, a Nami toma nota.
      this.#express('zuleika', 'crying', 30);
      this.#express('star', 'crying', 30);
      this.#express('nami', 'flirt', 30);
      this.#audienceSays('youChampion', 1);
    } else if (champion) {
      const { mood, gesture } = CAST[champion].triumph;
      this.#express(champion, mood, 30);
      stage.puppets[champion].gesture(gesture);
      const words = this.say(this.playerOf(champion)!, 'champion');
      // A fala traz a cara dela. A do triunfo volta depois, já no grande plano.
      stage.timeline.after(words + 0.5, () => {
        if (!this.#disposed) this.#express(champion, mood, 4);
      });
    } else {
      for (const id of winners) {
        const guest = this.guests.get(id);
        if (!guest) continue;
        guest.feel('happy');
      }
    }
    await stage.timeline.wait(1.6);
    this.publish({ over: true });
  }

  /** Grande plano de quem ganhou: à esquerda da classificação, ou por cima dela em ecrãs altos. */
  #showWinner(seconds: number): void {
    const id = this.#winner;
    if (this.#disposed || id === null) return;
    const { camera, fx, layout } = this.stage;
    if (id === this.session.human) {
      // Do lado do jogador: o arsenal coroado à frente, as três a olhar para ele.
      const { x, z } = this.pileSpot(id);
      fx.clearCrowns();
      // Em ecrãs altos a classificação tapa o arsenal: a coroa vai para o meio da mesa.
      fx.crown(layout.tall ? new THREE.Vector3(0, 0.8, 0.2) : new THREE.Vector3(x, 1.35, z), 1.15, Infinity);
      if (layout.tall) void camera.visit(new THREE.Vector3(0, 4.6, 9.4), new THREE.Vector3(0, -1.4, -1.4), 52, seconds);
      else void camera.visit(new THREE.Vector3(1.5, 3.6, 8.3), new THREE.Vector3(1.5, 1.15, -1), 42, seconds);
      return;
    }
    const head = this.#headOf(id);
    const guest = this.guests.get(id);
    const size = guest ? guest.root.scale.y : 0;
    fx.clearCrowns();
    fx.crown(guest ? guest.root.position.clone().add(new THREE.Vector3(0, size * 4.1, 0)) : head.clone().add(new THREE.Vector3(0, 1, 0)), guest ? size * 1.7 : 1.3, Infinity);
    const beside = (x: number, y: number, z: number) => head.clone().add(new THREE.Vector3(x, y, z));
    if (guest) {
      // Os gatos sentam-se de lado: a câmara vai pôr-se à frente deles.
      const { y: yaw } = guest.root.rotation;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      if (layout.tall) void camera.visit(beside(sin * 3.6, 0.35, cos * 3.6), beside(0, -1.15, 0), 48, seconds);
      else void camera.visit(beside(sin * 3.6, 0.45, cos * 3.6), beside(cos * 0.8, 0.1, -sin * 0.8), 38, seconds);
    } else if (layout.tall) {
      const crowd = this.session.players.length > 6;
      void camera.visit(beside(0, 0.6, crowd ? 8 : 6.4), beside(0, crowd ? -2.05 : -1.5, 0), 48, seconds);
    }
    else {
      // De frente para quem ganhou, com a cara no terço de cima. A classificação ocupa o outro lado.
      const { yaw, scale } = this.stage.layout.cast[this.character(id)!];
      // A câmara abre para a esquerda, senão a classificação tapava a cara de quem está ao lado. Ao lado da Star não há ninguém.
      const angle = yaw + (this.character(id) === 'star' ? 0.2 : -0.42);
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      void camera.visit(beside(sin * 5.8, 0, cos * 5.8), beside(cos * 1.5 * scale, -0.28 * scale, -sin * 1.5 * scale), 37, seconds);
    }
  }

  // ---------- Transporte ----------

  async #toPile(tokens: readonly CardToken[], id: PlayerId, { time, arc, gap = 0 }: { time: number; arc: number; gap?: number }): Promise<void> {
    const pile = this.piles.get(id)!;
    await Promise.all(tokens.map((token, i) => {
      token.glow(null);
      token.lift = 0;
      token.tremble = 0;
      return token
        .fly(
          { x: pile.spot.x, y: (pile.count + i + 1) * CARD_T * pile.scale, z: pile.spot.z, yaw: pile.spot.yaw, face: 0, scale: pile.scale, tiltX: 0, tiltZ: 0 },
          { time, arc, delay: i * gap, ease: ease.inOut },
        )
        .then(() => {
          pile.set(pile.count + 1, 1.3);
          this.sound.land(0.3);
          this.stage.release(token);
        });
    }));
  }

  /** Junta as cartas num monte e só depois as leva: sente-se o tamanho do prémio. */
  async #gather(tokens: readonly CardToken[], id: PlayerId, gap: number): Promise<void> {
    if (tokens.length === 0) return;
    const { stage, sound } = this;
    const spot = this.pileSpot(id);
    const center = { x: stage.layout.center.x + spot.x * 0.32, z: stage.layout.center.z + spot.z * 0.3 };
    await Promise.all(tokens.map((token, i) => {
      token.glow(null);
      token.lift = 0;
      token.tremble = 0;
      if (i % 2 === 0) stage.timeline.after(i * gap, () => sound.slide(0.8));
      return token.fly(
        { x: center.x, z: center.z, y: CARD_T * (i + 1), yaw: Math.sin(i * 7.7) * 0.22, face: 0, scale: 0.95, tiltX: 0, tiltZ: 0 },
        { time: 0.3, arc: 0.35, delay: i * gap },
      );
    }));
    const pile = this.piles.get(id)!;
    const base = pile.count;
    await Promise.all(tokens.map((token, i) =>
      token.fly(
        { x: spot.x, z: spot.z, y: (base + i + 1) * CARD_T * pile.scale, yaw: spot.yaw, scale: pile.scale },
        { time: 0.36, arc: 0.5, ease: ease.in },
      ),
    ));
    for (const token of tokens) stage.release(token);
    pile.set(base + tokens.length, 1.8 + tokens.length * 0.08);
    sound.land(Math.min(1.4, 0.6 + tokens.length * 0.05));
    stage.camera.shake(Math.min(0.3, tokens.length * 0.018));
  }

  #sparkle(token: CardToken, count: number): void {
    const color = token.suitColor();
    this.stage.fx.burst({ kind: 'glow', count, at: [token.pose.x, 0.2, token.pose.z], colors: [color, '#fff2c4'], speed: 2.8, up: 2.6, life: 0.9, size: 0.18 });
    this.stage.fx.burst({ kind: 'star', count: Math.round(count / 3), at: [token.pose.x, 0.2, token.pose.z], colors: [GOLD], speed: 2, up: 3.4, life: 1.1, size: 0.15, bounce: true });
  }

  // ---------- Personagens ----------

  /** Personagens que jogam e ainda têm cartas. */
  #castPlaying(): CharacterId[] {
    const { view } = this.session.getSnapshot();
    return [...this.seating.sitters].flatMap(([id, sitter]) =>
      sitter.kind === 'character' && view.players.find((player) => player.id === id)?.place === null ? [sitter.id] : [],
    );
  }

  #headOf(id: PlayerId): THREE.Vector3 {
    const character = this.character(id);
    if (character) return this.stage.puppets[character].head(new THREE.Vector3());
    const guest = this.guests.get(id);
    if (guest) return guest.root.position.clone().add(new THREE.Vector3(0, 0.9, 0));
    const spot = this.pileSpot(id);
    return new THREE.Vector3(spot.x, 1.1, spot.z - 0.6);
  }

  /** Onde fica o balão de quem está a falar. */
  anchor(who: PlayerId | CharacterId): THREE.Vector3 {
    if (who in CAST) return this.stage.puppets[who as CharacterId].chin(new THREE.Vector3());
    return this.#headOf(who);
  }

  #act(id: PlayerId, gesture: 'nod' | 'shake' | 'slam' | 'hop' | 'recoil' | 'lean'): void {
    const character = this.character(id);
    if (character) this.stage.puppets[character].gesture(gesture);
    this.guests.get(id)?.lean(gesture === 'lean' ? 0.6 : 0);
  }

  #mood(id: PlayerId, mood: Mood, seconds: number): void {
    const character = this.character(id);
    if (character) return this.#express(character, mood, seconds);
    const guest = this.guests.get(id);
    if (!guest) return;
    const face = ['proud', 'smug', 'laugh'].includes(mood) ? 'happy' : ['shocked', 'panic', 'crying', 'angry'].includes(mood) ? 'shocked' : 'idle';
    guest.feel(face);
    this.stage.timeline.after(seconds, () => guest.feel('idle'));
  }

  #express(character: CharacterId, mood: Mood, seconds: number): void {
    this.stage.puppets[character].feel(mood);
    this.#moodUntil.set(character, this.stage.time + seconds);
  }

  /** Expressão de repouso, conforme a partida lhe corre. */
  #resting(character: CharacterId): Mood {
    const id = this.playerOf(character);
    if (!id) return 'idle';
    const { view } = this.#snapshot.shown;
    const player = view.players.find((other) => other.id === id)!;
    if (player.place === 1) return 'smug';
    if (player.place !== null) return 'sad';
    if (view.war && this.#contenders.includes(id) && view.war.winner === null) return 'focus';
    if (view.round && player.arsenalSize <= 3) return 'panic';
    if (view.round && player.arsenalSize >= 26) return 'smug';
    return 'idle';
  }

  /** Todos olham para o mesmo sítio durante uns instantes. */
  watch(point: THREE.Vector3, seconds: number): void {
    for (const id of Object.keys(this.stage.puppets) as CharacterId[]) {
      this.#gaze.set(id, { point: point.clone(), until: this.stage.time + seconds * (0.7 + Math.random() * 0.5) });
    }
  }

  #lookAtPlayer(id: PlayerId, seconds: number): void {
    const target = id === this.session.human ? this.stage.camera.camera.position.clone() : this.#headOf(id);
    for (const other of Object.keys(this.stage.puppets) as CharacterId[]) {
      if (other !== this.character(id) && Math.random() < 0.7) this.#gaze.set(other, { point: target, until: this.stage.time + seconds });
    }
  }

  /** Devolve quanto tempo a fala fica no ar. */
  say(id: PlayerId, cue: Cue, { x = '', chance = 1 }: { x?: string; chance?: number } = {}): number {
    if (Math.random() > chance) return 0;
    const character = this.character(id);
    if (character) return this.speak(character, cue, x);
    const sitter = this.sitter(id);
    if (sitter?.kind === 'guest' && Math.random() < 0.5) {
      this.#bubble(id, this.session.name(id), '#c9b8e0', ['Miau.', 'Nyah!', 'Mrrrau?', 'Prrr...'][Math.floor(Math.random() * 4)]!, 1.3);
    }
    return 0;
  }

  /** Uma das que não estão envolvidas comenta. `x` é a primeira pessoa excluída. */
  #audienceSays(cue: Cue, chance = 1, ...about: PlayerId[]): void {
    if (Math.random() > chance) return;
    const excluded = new Set(about.map((id) => this.character(id)));
    const pool = (Object.keys(this.stage.puppets) as CharacterId[]).filter((id) => !excluded.has(id));
    const speaker = pool[Math.floor(Math.random() * pool.length)];
    if (speaker) this.speak(speaker, cue, about[0] ? this.session.name(about[0]) : '');
  }

  /** Outra responde à fala que acabou de sair: é isto que faz a mesa parecer uma conversa e não um rádio. */
  #reply(cue: Cue, chance: number, ...about: PlayerId[]): void {
    if (Math.random() > chance) return;
    const excluded = new Set(about.map((id) => this.character(id)));
    const pool = this.#castPlaying().filter((id) => !excluded.has(id));
    const speaker = pool[Math.floor(Math.random() * pool.length)];
    if (!speaker) return;
    const name = about[0] ? this.session.name(about[0]) : '';
    void this.stage.timeline.wait(0.34 + Math.random() * 0.24).then(() => {
      if (!this.#disposed) this.speak(speaker, cue, name);
    });
  }

  #isUrgent(cue: Cue): boolean {
    return cue === 'poke' || cue === 'toWar' || cue === 'warMine' || cue === 'warYou' || cue === 'warWon' || cue === 'warLost' || cue === 'rush' || cue === 'tied' || cue === 'out' || cue === 'youOut' || cue === 'champion' || cue === 'youChampion' || cue === 'demand' || cue === 'demanded';
  }

  speak(character: CharacterId, cue: Cue, x = ''): number {
    if (!this.#isUrgent(cue) && (this.sound.speaking || this.stage.time < this.#voiceBusyUntil)) return 0;
    if (x === 'Tu') x = 'ti';
    const options = LINES[character][cue].filter(([text]) => x !== '' || !text.includes('{x}'));
    if (options.length === 0) return 0;
    const key = `${character}:${cue}`;
    const turn = this.#said.get(key) ?? Math.floor(Math.random() * options.length);
    this.#said.set(key, turn + 1);
    const [text, mood] = options[turn % options.length]!;
    return this.line(character, text.replaceAll('{x}', x), mood);
  }

  #panOf(character: CharacterId): number {
    return clamp(this.stage.puppets[character].root.position.x / 6.2, -0.54, 0.54);
  }

  #showLine(character: CharacterId, text: string, mood: Mood, duration: number, seq: number): void {
    if (this.#disposed || seq !== this.#lineSeq) return;
    const { stage } = this;
    const { short, color } = CAST[character];
    const hold = Math.max(duration + 0.45, 1.9);
    stage.puppets[character].talk(Math.max(0.35, duration));
    this.#express(character, mood, hold + 0.55);
    this.#bubble(character, short, color, text, hold);
    this.#voiceBusyUntil = stage.time + duration + 0.25;
    for (const other of Object.keys(stage.puppets) as CharacterId[]) {
      if (other !== character && Math.random() < 0.72) {
        this.#gaze.set(other, { point: stage.puppets[character].head(new THREE.Vector3()), until: stage.time + hold * 0.78 });
      }
    }
  }

  line(character: CharacterId, text: string, mood: Mood, onDone?: () => void): number {
    const { sound } = this;
    const seq = ++this.#lineSeq;
    const estimate = Math.max(2.0, 1.1 + text.length * 0.058);
    let finished = false;
    const complete = () => {
      if (finished) return;
      finished = true;
      onDone?.();
    };
    sound.speak(CAST[character], text, mood, {
      pan: this.#panOf(character),
      onStart: (seconds) => {
        this.#showLine(character, text, mood, seconds, seq);
      },
      onEnd: () => {
        if (seq === this.#lineSeq) this.stage.puppets[character].talk(0);
        complete();
      },
      onFallback: () => {
        this.#showLine(character, text, mood, estimate, seq);
        void this.stage.timeline.wait(estimate).then(complete);
      },
    });
    return estimate;
  }

  #bubble(who: PlayerId | CharacterId, name: string, color: string, text: string, hold: number): void {
    this.#bubbleUntil = this.stage.time + hold;
    this.#quiet = 0;
    this.publish({ bubble: { who, name, color, text, key: ++this.#key } });
  }

  #splash(kind: Splash['kind'], title: string, detail: string, seconds: number, faces: readonly PlayerId[] = []): void {
    this.#splashUntil = this.stage.time + seconds / this.stage.timeline.pace;
    this.publish({ splash: { kind, title, detail, faces: faces.map((id) => ({ id, sitter: this.sitter(id) })), key: ++this.#key } });
  }

  /** Comentários soltos no início de uma ronda. */
  #comments(view: PublicView): void {
    for (const { id, arsenalSize, place } of view.players) {
      if (place === null && arsenalSize > 0 && arsenalSize <= 3 && this.character(id)) {
        this.say(id, 'low', { chance: 0.35 });
        return;
      }
    }
    if (this.seating.audience.length > 0 && Math.random() < 0.08) this.speak(this.seating.audience[0]!, 'watching');
  }

  /** O jogador tocou numa delas. */
  poke(character: CharacterId): void {
    this.stage.puppets[character].gesture('hop');
    this.stage.puppets[character].flash('#ffffff', 0.25);
    this.speak(character, 'poke');
  }

  // ---------- Vida ----------

  #frame(dt: number, time: number): void {
    const { stage } = this;
    if (this.#snapshot.bubble && time > this.#bubbleUntil) this.publish({ bubble: null });
    if (this.#snapshot.splash && time > this.#splashUntil) this.publish({ splash: null });

    for (const id of Object.keys(stage.puppets) as CharacterId[]) {
      const until = this.#moodUntil.get(id) ?? 0;
      if (until > 0 && time > until) {
        this.#moodUntil.delete(id);
      }
      if (!this.#moodUntil.has(id)) stage.puppets[id].feel(this.#resting(id));
      const gaze = this.#gaze.get(id);
      const point = gaze && time < gaze.until ? gaze.point : stage.camera.camera.position;
      lookFrom(stage, id, point);
    }

    // A mesa nunca fica calada: quando espera por ti, elas picam-te; quando o jogo corre sozinho, conversam.
    if (this.#snapshot.ready && !this.#snapshot.over) {
      this.#quiet += dt;
      if (this.#quiet > this.#beatAt) {
        this.#quiet = 0;
        const waiting = this.#waitingForHuman();
        this.#beatAt = waiting ? 4.6 + Math.random() * 3.2 : 7.5 + Math.random() * 5.5;
        if (waiting) this.#fidget();
        else if (Math.random() < 0.65) void this.#chat();
        else this.#smallTalk();
      }
    }
  }

  /** Um comentário solto sobre o estado da mesa, quando ninguém está à espera de nada. */
  #smallTalk(): void {
    const playing = this.#castPlaying();
    const id = playing[Math.floor(Math.random() * playing.length)];
    if (!id) return;
    const { view } = this.#snapshot.shown;
    const player = view.players.find((other) => other.id === id);
    if (!player) return;
    if (view.war) this.speak(id, 'warWatch');
    else if (player.arsenalSize <= 4) this.speak(id, 'low');
    else if (player.arsenalSize >= 20) this.speak(id, 'myStreak');
    else this.speak(id, 'waitYou');
  }

  #waitingForHuman(): boolean {
    const { view } = this.#snapshot.shown;
    if (view.canAdvance) return false;
    return view.turn?.playerId === this.session.human || view.round !== null || view.agreement !== null;
  }

  #fidget(): void {
    const playing = this.#castPlaying();
    if (playing.length > 1 && Math.random() < 0.6) {
      void this.#chat();
    } else {
      const id = playing[Math.floor(Math.random() * playing.length)];
      if (!id) return;
      this.stage.puppets[id].gesture('tap');
      this.speak(id, 'waitYou');
    }
  }

  async #chat(): Promise<void> {
    if (this.sound.speaking || this.stage.time < this.#voiceBusyUntil) return;
    const beats = BANTER[this.#banter++ % BANTER.length]!;
    for (let i = 0; i < beats.length; i++) {
      if (this.#disposed || !this.#snapshot.ready) return;
      const beat = beats[i]!;
      const next = beats[i + 1];
      if (next) this.sound.prefetchVoice(CAST[next.who], next.text, next.mood);
      await new Promise<void>((resolve) => {
        this.line(beat.who, beat.text, beat.mood, resolve);
      });
      if (this.#disposed || !this.#snapshot.ready) return;
      if (next) await this.stage.timeline.wait(0.32 + Math.random() * 0.16);
    }
  }
}

function total({ aces, sevens, points }: Combination): string {
  const special = aces > 0 ? (aces > 1 ? '2 Ases' : 'Ás') : sevens > 0 ? (sevens > 1 ? 'dois 7' : '7') : '';
  if (!special) return `${points}`;
  return points > 0 ? `${special} + ${points}` : special;
}

/** Vira os olhos e a cabeça de uma personagem para um ponto da sala. */
export function lookFrom(stage: Stage, id: CharacterId, point: THREE.Vector3): void {
  const { root } = stage.puppets[id];
  const dx = point.x - root.position.x;
  const dz = Math.max(1.2, point.z - root.position.z);
  const eyes = 3 * root.scale.y;
  const side = Math.atan2(dx, dz) - root.rotation.y;
  stage.puppets[id].look({ x: clamp(side * 1.15, -1, 1), y: clamp(((point.y - eyes) / Math.hypot(dx, dz)) * 1.1, -0.9, 0.7) });
}
