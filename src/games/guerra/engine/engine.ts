import { Arsenal } from './arsenal.ts';
import { FULL_DECK, type CardId } from './cards.ts';
import { RuleError, type Command, type RuleErrorCode } from './commands.ts';
import type { GuerraEvent } from './events.ts';
import { assertInvariants } from './invariants.ts';
import { CardLedger, type PlayerId } from './ledger.ts';
import * as pairs from './pairs.ts';
import { createRandom, shuffled } from './rng.ts';
import { cloneState, type GameState } from './state.ts';
import { enter, requirePhase, type Transaction } from './transaction.ts';
import { publicView, type PublicView } from './view.ts';
import * as war from './war.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;

export type DispatchResult =
  | { readonly ok: true; readonly events: readonly GuerraEvent[] }
  | { readonly ok: false; readonly error: { readonly code: RuleErrorCode; readonly message: string } };

/**
 * Motor de regras. Não sabe nada de interface, tempo ou adversários.
 *
 * Cada comando corre sobre uma cópia do estado, que só substitui o original se
 * as regras aceitarem a ação e as 52 cartas continuarem todas no sítio. Ou
 * acontece tudo, ou não acontece nada.
 */
export class GuerraEngine {
  #state: GameState;

  constructor(state: GameState) {
    assertInvariants(state);
    this.#state = state;
  }

  get view(): PublicView {
    return publicView(this.#state);
  }

  dispatch(command: Command): DispatchResult {
    const tx: Transaction = { state: cloneState(this.#state), events: [] };
    try {
      execute(tx, command);
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      return { ok: false, error: { code: error.code, message: error.message } };
    }
    assertInvariants(tx.state);
    this.#state = tx.state;
    return { ok: true, events: tx.events };
  }
}

export interface GameOptions {
  /** Por ordem de mesa. */
  readonly players: readonly PlayerId[];
  readonly seed: number;
}

export function createGame({ players, seed }: GameOptions): GuerraEngine {
  const random = createRandom(seed);
  const deck = shuffled(FULL_DECK, random).map((card) => card.id);
  const starter = Math.floor(random() * players.length);
  return new GuerraEngine(initialState(players, deck, starter));
}

export function initialState(
  players: readonly PlayerId[],
  deck: readonly CardId[],
  starter: number,
): GameState {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RangeError(`GUERRA! joga-se com ${MIN_PLAYERS} a ${MAX_PLAYERS} jogadores.`);
  }
  if (new Set(players).size !== players.length) throw new RangeError('Há jogadores repetidos.');
  return {
    phase: 'SETUP',
    players: players.map((id) => ({ id, arsenal: new Arsenal(), place: null })),
    ledger: new CardLedger(),
    deck: [...deck],
    table: [],
    starter,
    turn: null,
    agreement: null,
    roundNumber: 0,
    round: null,
    war: null,
    pot: [],
    eliminations: [],
    result: null,
  };
}

function execute(tx: Transaction, command: Command): void {
  switch (command.type) {
    case 'START':
      return deal(tx);
    case 'ADVANCE':
      return advance(tx);
    case 'PICK_CARD':
      return pairs.pickCard(tx, command.playerId, command.slot);
    case 'COLLECT_LEFTOVERS':
      return pairs.collectLeftovers(tx, command.playerId);
    case 'PROPOSE_AGREEMENT':
      return pairs.proposeAgreement(tx, command.playerId, command.recipientId);
    case 'VOTE':
      return pairs.vote(tx, command.playerId, command.accept);
    case 'GRAB_CARD':
      return pairs.grabCard(tx, command.playerId, command.slot);
    case 'PLAY_OLDEST':
      return war.playOldest(tx, command.playerId);
    case 'PLACE_RITUAL':
      return war.placeRitual(tx, command.playerId);
    case 'DEMAND':
      return war.demand(tx, command.playerId, command.opponentId, command.choice);
  }
}

function deal(tx: Transaction): void {
  requirePhase(tx, 'SETUP');
  const { state } = tx;
  for (const [slot, card] of state.deck.entries()) {
    state.ledger.move(card, { zone: 'deck' }, { zone: 'table', slot });
    state.table.push({ card, faceUp: false });
  }
  state.deck = [];
  enter(tx, 'PAIR_PHASE');
  tx.events.push({
    type: 'CARDS_DEALT',
    count: state.table.length,
    starter: state.players[state.starter]!.id,
  });
}

function advance(tx: Transaction): void {
  switch (tx.state.phase) {
    case 'PAIR_PHASE':
      return pairs.beginPairPhase(tx);
    case 'PAIR_MATCH_FOUND':
      return pairs.collectPair(tx);
    case 'PAIR_MISS':
      return pairs.endMissedTurn(tx);
    case 'PHASE_TRANSITION':
      return war.leavePairPhase(tx);
    case 'WAR_ROUND':
      return war.resolveRound(tx);
    case 'WAR_RITUAL':
    case 'WAR_EXTENSION':
      return war.resolveRitual(tx);
    case 'WAR_REVEAL':
      return war.resolveReveal(tx);
    case 'WAR_REWARD':
      return war.finishWar(tx);
    case 'ELIMINATION':
      return war.leaveElimination(tx);
    case 'TAKE_WHAT_YOU_CAN':
      throw new RuleError('CARDS_UNRESOLVED', 'Ainda há cartas por recolher na mesa.');
    default:
      throw new RuleError('WRONG_PHASE', 'Falta a decisão de um jogador.');
  }
}
