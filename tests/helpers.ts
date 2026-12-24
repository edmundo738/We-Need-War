import { expect } from 'vitest';
import { Arsenal, auditArsenal } from '../src/games/guerra/engine/arsenal.ts';
import { FULL_DECK, type CardId, type Rank, type Suit } from '../src/games/guerra/engine/cards.ts';
import type { Command, RuleErrorCode } from '../src/games/guerra/engine/commands.ts';
import { GuerraEngine, initialState } from '../src/games/guerra/engine/engine.ts';
import type { GuerraEvent } from '../src/games/guerra/engine/events.ts';
import type { PlayerId } from '../src/games/guerra/engine/ledger.ts';
import type { GameState } from '../src/games/guerra/engine/state.ts';

const SUIT_BY_SYMBOL: Record<string, Suit> = { '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs', '♠': 'spades' };

/** 'K♥' -> 'hearts-K' */
export function id(short: string): CardId {
  const suit = SUIT_BY_SYMBOL[short.at(-1)!];
  if (!suit) throw new Error(`Carta mal escrita: ${short}`);
  return `${suit}-${short.slice(0, -1) as Rank}`;
}

/** 'K♥ 2♠' -> ['hearts-K', 'spades-2'] */
export function ids(list: string): CardId[] {
  return list.split(' ').filter(Boolean).map(id);
}

/** Acesso ao estado interno, só para montar e verificar cenários. */
export interface Scenario {
  readonly engine: GuerraEngine;
  readonly state: GameState;
}

type Arsenals = Record<PlayerId, string>;

/** Todas as cartas não mencionadas vão para o topo do arsenal de `rest`, por isso há sempre 52. */
function buildState(arsenals: Arsenals, rest: PlayerId, table: string[] = [], starter = 0): GameState {
  const named = [...Object.values(arsenals).flatMap(ids), ...table.map((card) => id(card.replace('*', '')))];
  if (new Set(named).size !== named.length) throw new Error('Cenário com cartas repetidas');
  const state = initialState(Object.keys(arsenals), [], starter);
  const others = FULL_DECK.map((card) => card.id).filter((card) => !named.includes(card));
  for (const player of state.players) {
    const cards = [...ids(arsenals[player.id]!), ...(player.id === rest ? others : [])];
    for (const card of cards) state.ledger.move(card, { zone: 'deck' }, { zone: 'arsenal', player: player.id });
    player.arsenal.addToTop(cards);
  }
  for (const [slot, text] of table.entries()) {
    const card = id(text.replace('*', ''));
    state.ledger.move(card, { zone: 'deck' }, { zone: 'table', slot });
    state.table.push({ card, faceUp: text.endsWith('*') });
  }
  return state;
}

/** Fase GUERRA!, no início da primeira ronda. Arsenais escritos do fundo para o topo. */
export function warGame(arsenals: Arsenals, rest: PlayerId): TestGame {
  const state = buildState(arsenals, rest);
  state.phase = 'PHASE_TRANSITION';
  const game = new TestGame(state);
  game.do({ type: 'ADVANCE' });
  return game;
}

/** Fase de pares com esta mesa. Um `*` no fim marca uma carta já virada para cima. */
export function pairGame(table: string, arsenals: Arsenals, rest: PlayerId, starter = 0): TestGame {
  const state = buildState(arsenals, rest, table.split(' '), starter);
  state.phase = 'PAIR_PHASE';
  const game = new TestGame(state);
  game.do({ type: 'ADVANCE' });
  return game;
}

export class TestGame {
  readonly engine: GuerraEngine;
  readonly events: GuerraEvent[] = [];

  constructor(state: GameState) {
    this.engine = new GuerraEngine(state);
  }

  get view() {
    return this.engine.view;
  }

  /** Executa e exige que o motor aceite. */
  do(command: Command): readonly GuerraEvent[] {
    const result = this.engine.dispatch(command);
    if (!result.ok) throw new Error(`${command.type} recusado: ${result.error.code} ${result.error.message}`);
    this.events.push(...result.events);
    return result.events;
  }

  /** Executa e exige que o motor recuse, sem mexer em nada. */
  refuses(command: Command, code: RuleErrorCode): void {
    const before = JSON.stringify(this.view);
    const result = this.engine.dispatch(command);
    expect(result).toMatchObject({ ok: false, error: { code } });
    expect(JSON.stringify(this.view)).toBe(before);
  }

  advance(): readonly GuerraEvent[] {
    return this.do({ type: 'ADVANCE' });
  }

  pick(playerId: PlayerId, ...slots: number[]): void {
    for (const slot of slots) this.do({ type: 'PICK_CARD', playerId, slot });
  }

  /** Todos os jogadores em falta jogam a carta da ronda. */
  playRound(): void {
    for (const { playerId, card } of this.view.round!.plays) {
      if (!card) this.do({ type: 'PLAY_OLDEST', playerId });
    }
  }

  /** Todos os participantes põem as cartas do ritual. */
  placeRitual(): void {
    for (const { playerId, visible } of this.view.war!.rituals.at(-1)!.plays) {
      if (!visible) this.do({ type: 'PLACE_RITUAL', playerId });
    }
  }

  last<T extends GuerraEvent['type']>(type: T): Extract<GuerraEvent, { type: T }> | undefined {
    return this.events.findLast((event) => event.type === type) as Extract<GuerraEvent, { type: T }> | undefined;
  }

  size(playerId: PlayerId): number {
    return this.view.players.find((player) => player.id === playerId)!.arsenalSize;
  }
}

/** Lê uma pilha do fundo para o topo, tirando as cartas uma a uma pelo fundo. */
export function drain(arsenal: Arsenal): CardId[] {
  const copy = arsenal.clone();
  return Array.from({ length: copy.size }, () => copy.drawOldest()!);
}

export { auditArsenal };
