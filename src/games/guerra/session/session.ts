import { playToTheEnd } from '../bots/autoplay.ts';
import { Bot } from '../bots/bot.ts';
import {
  createGame,
  createRandom,
  type Command,
  type GuerraEngine,
  type GuerraEvent,
  type Phase,
  type PlayerId,
  type PublicView,
} from '../engine/index.ts';
import { narrate, type Announcement } from './narrate.ts';
import type { Speaker } from './words.ts';

export const SPEEDS = [1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export interface SessionSnapshot {
  readonly view: PublicView;
  readonly announcement: Announcement;
  /** Porque é que a última ação do jogador foi recusada. */
  readonly notice: string | null;
  readonly speed: Speed;
  readonly auto: boolean;
}

export type EventListener = (events: readonly GuerraEvent[]) => void;

/** Pausas para se conseguir ler a mesa. Não interferem com as regras. */
const ADVANCE_DELAY: Partial<Record<Phase, number>> = {
  PAIR_PHASE: 1600,
  PAIR_MATCH_FOUND: 950,
  PAIR_MISS: 1600,
  PHASE_TRANSITION: 2000,
  WAR_ROUND: 1500,
  WAR_RITUAL: 1900,
  WAR_EXTENSION: 1900,
  WAR_REVEAL: 3000,
  WAR_REWARD: 1500,
  ELIMINATION: 2200,
};

const ACTION_DELAY: Partial<Record<Phase, number>> = {
  PAIR_TURN: 850,
  PAIR_LEFTOVERS: 1500,
  AGREEMENT_PROPOSAL: 950,
  WAR_ROUND: 170,
  WAR_RITUAL: 500,
  WAR_EXTENSION: 500,
  WAR_REWARD: 1400,
};

/** Tempo de reação dos adversários no LEVA QUEM PUDER, em ms. Não depende da velocidade. */
const RUSH_REACTION = { first: [1100, 1900], next: [550, 1100] } as const;

/** Quem ocupa um lugar automático e como joga. Não muda nenhuma regra. */
export interface Rival {
  readonly name: string;
  /** Qualidade da memória, de 0 a 1. */
  readonly recall: number;
  /** Rapidez a apanhar cartas: 1 é o normal. */
  readonly haste: number;
}

export interface SessionOptions {
  readonly playerCount: number;
  readonly seed: number;
  /** Por ordem de mesa, a seguir ao jogador humano. */
  readonly rivals?: readonly Rival[];
  /** Multiplica as pausas. Quem anima a mesa já traz as suas. */
  readonly tempo?: number;
}

/** Guerras da partida, para o histórico. */
export interface WarTally {
  readonly wars: number;
  /** Em que o jogador entrou. */
  readonly fought: number;
  /** Que o jogador ganhou. */
  readonly won: number;
}

/**
 * Uma partida com um jogador humano e adversários automáticos. Trata do ritmo e
 * de pedir jogadas aos adversários; quem decide tudo o resto é o motor.
 */
export class GuerraSession implements Speaker {
  /** A semente identifica a partida e permite repeti-la. */
  readonly id: number;
  readonly human: PlayerId = 'P1';
  readonly players: readonly PlayerId[];
  readonly #engine: GuerraEngine;
  readonly #bots: readonly Bot[];
  readonly #random: () => number;
  readonly #rivals: ReadonlyMap<PlayerId, Rival>;
  readonly #tempo: number;
  readonly #listeners = new Set<() => void>();
  readonly #eventListeners = new Set<EventListener>();
  readonly #rushTimers = new Map<PlayerId, ReturnType<typeof setTimeout>>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running = false;
  #holds = 0;
  #tally: WarTally = { wars: 0, fought: 0, won: 0 };
  #snapshot: SessionSnapshot;

  constructor({ playerCount, seed, rivals = [], tempo = 1 }: SessionOptions) {
    this.id = seed;
    this.players = Array.from({ length: playerCount }, (_, index) => `P${index + 1}`);
    this.#random = createRandom(seed ^ 0x5eed);
    this.#rivals = new Map(rivals.map((rival, index) => [`P${index + 2}`, rival]));
    this.#tempo = tempo;
    this.#engine = createGame({ players: this.players, seed });
    this.#bots = this.players
      .filter((id) => id !== this.human)
      .map((id) => new Bot({ id, players: this.players, random: this.#random, recall: this.#rivals.get(id)?.recall }));
    this.#snapshot = {
      view: this.#engine.view,
      announcement: { title: '', detail: '' },
      notice: null,
      speed: 1,
      auto: false,
    };
    this.#dispatch({ type: 'START' });
  }

  name(id: PlayerId): string {
    return id === this.human ? 'Tu' : (this.#rivals.get(id)?.name ?? `Jogador ${id.slice(1)}`);
  }

  get tally(): WarTally {
    return this.#tally;
  }

  readonly getSnapshot = (): SessionSnapshot => this.#snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Avisa antes de publicar o novo estado, para se poder animar a partir do anterior. */
  onEvents(listener: EventListener): () => void {
    this.#eventListeners.add(listener);
    return () => this.#eventListeners.delete(listener);
  }

  resume(): void {
    this.#running = true;
    this.#schedule();
  }

  pause(): void {
    this.#running = false;
    this.#clearTimers();
  }

  /**
   * Segura a mesa enquanto uma cena está a decorrer. Devolve a função que a
   * solta; só quando todas forem soltas é que a partida avança.
   */
  hold(): () => void {
    this.#holds += 1;
    clearTimeout(this.#timer);
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.#holds -= 1;
      this.#schedule();
    };
  }

  /** Uma ação do jogador humano. Só chega ao motor em nome dele. */
  act(command: Exclude<Command, { type: 'START' | 'ADVANCE' }>): void {
    if (command.playerId !== this.human) return;
    if (!this.#dispatch(command)) return;
    this.#schedule();
  }

  setSpeed(speed: Speed): void {
    this.#publish({ speed });
    this.#schedule();
  }

  /** Joga sozinho as cartas em que não há escolha. As decisões continuam a ser do jogador. */
  setAuto(auto: boolean): void {
    this.#publish({ auto });
    this.#schedule();
  }

  /** Depois de o jogador ser eliminado, joga o resto da partida de uma vez. */
  skipToEnd(): void {
    const me = this.#snapshot.view.players.find(({ id }) => id === this.human)!;
    if (me.place === null) return;
    this.#clearTimers();
    const last: GuerraEvent[] = [];
    playToTheEnd(this.#engine, this.#bots, {
      onEvent: (event) => {
        this.#count(event);
        if (event.type === 'GAME_ENDED') last.push(event);
      },
    });
    for (const listener of this.#eventListeners) listener(last);
    this.#publish({
      view: this.#engine.view,
      announcement: narrate(last, this) ?? this.#snapshot.announcement,
      notice: null,
    });
  }

  #dispatch(command: Command): boolean {
    const result = this.#engine.dispatch(command);
    if (!result.ok) {
      // Um adversário que chega tarde a uma carta não é assunto do jogador.
      if ('playerId' in command && command.playerId === this.human) {
        this.#publish({ notice: result.error.message });
      }
      return false;
    }
    for (const event of result.events) {
      this.#count(event);
      for (const bot of this.#bots) bot.observe(event);
    }
    for (const listener of this.#eventListeners) listener(result.events);
    this.#publish({
      view: this.#engine.view,
      announcement: narrate(result.events, this) ?? this.#snapshot.announcement,
      notice: null,
    });
    return true;
  }

  #count(event: GuerraEvent): void {
    const { wars, fought, won } = this.#tally;
    if (event.type === 'WAR_STARTED') {
      this.#tally = { wars: wars + 1, fought: fought + (event.contenders.includes(this.human) ? 1 : 0), won };
    } else if (event.type === 'WAR_WON' && event.playerId === this.human) {
      this.#tally = { wars, fought, won: won + 1 };
    }
  }

  #publish(changes: Partial<SessionSnapshot>): void {
    this.#snapshot = { ...this.#snapshot, ...changes };
    for (const listener of this.#listeners) listener();
  }

  #schedule(): void {
    clearTimeout(this.#timer);
    if (!this.#running || this.#holds > 0) return;
    const { view, speed } = this.#snapshot;
    if (view.phase === 'TAKE_WHAT_YOU_CAN') {
      this.#startRush();
      return;
    }
    this.#clearTimers();
    if (view.phase === 'GAME_OVER') return;
    const delays = view.canAdvance ? ADVANCE_DELAY : ACTION_DELAY;
    this.#timer = setTimeout(() => this.#step(), ((delays[view.phase] ?? 1000) * this.#tempo) / speed);
  }

  #step(): void {
    const { view } = this.#snapshot;
    const command = view.canAdvance ? ({ type: 'ADVANCE' } as const) : this.#nextAction(view);
    // Sem comando, falta a decisão do jogador: fica à espera de `act`.
    if (command && this.#dispatch(command)) this.#schedule();
  }

  #nextAction(view: PublicView): Command | null {
    for (const bot of this.#bots) {
      const command = bot.decide(view);
      if (command) return command;
    }
    return this.#snapshot.auto ? forcedPlay(view, this.human) : null;
  }

  /** Cada adversário apanha cartas ao seu ritmo, em paralelo com o jogador. */
  #startRush(): void {
    for (const bot of this.#bots) {
      if (!this.#rushTimers.has(bot.id)) this.#queueGrab(bot, RUSH_REACTION.first);
    }
  }

  #queueGrab(bot: Bot, [min, max]: readonly [number, number]): void {
    const timer = setTimeout(() => {
      const { view } = this.#snapshot;
      const command = view.phase === 'TAKE_WHAT_YOU_CAN' ? bot.decide(view) : null;
      if (!command) return;
      this.#queueGrab(bot, RUSH_REACTION.next);
      if (this.#dispatch(command)) this.#schedule();
    }, (min + this.#random() * (max - min)) / (this.#rivals.get(bot.id)?.haste ?? 1));
    this.#rushTimers.set(bot.id, timer);
  }

  #clearTimers(): void {
    clearTimeout(this.#timer);
    for (const timer of this.#rushTimers.values()) clearTimeout(timer);
    this.#rushTimers.clear();
  }
}

/** A jogada obrigatória do jogador, quando existe: não há nada para escolher nela. */
export function forcedPlay(
  view: PublicView,
  playerId: PlayerId,
): Extract<Command, { type: 'PLAY_OLDEST' | 'PLACE_RITUAL' }> | null {
  if (view.phase === 'WAR_ROUND') {
    const mine = view.round!.plays.find((play) => play.playerId === playerId);
    return mine && !mine.card ? { type: 'PLAY_OLDEST', playerId } : null;
  }
  if (view.phase === 'WAR_RITUAL' || view.phase === 'WAR_EXTENSION') {
    const mine = view.war!.rituals.at(-1)!.plays.find((play) => play.playerId === playerId);
    return mine && !mine.visible ? { type: 'PLACE_RITUAL', playerId } : null;
  }
  return null;
}
