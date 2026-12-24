import { cardById, type Card } from './cards.ts';
import { RuleError } from './commands.ts';
import type { PlayerId } from './ledger.ts';
import type { GameState, PairTurn, TableCard } from './state.ts';
import {
  addToArsenal,
  enter,
  ifSeen,
  playerOf,
  requirePhase,
  type Transaction,
} from './transaction.ts';

/** Com este número de cartas ou menos, falhar ou recusar um acordo abre a recolha. */
export const RUSH_LIMIT = 8;

/** Fase I: conquista de pares, sobras, acordo e LEVA QUEM PUDER. */

export function beginPairPhase(tx: Transaction): void {
  const { state } = tx;
  state.turn = { playerId: state.players[state.starter]!.id, first: null, second: null };
  enter(tx, 'PAIR_TURN');
  tx.events.push({ type: 'TURN_STARTED', playerId: state.turn.playerId, again: false });
}

export function pickCard(tx: Transaction, playerId: PlayerId, slot: number): void {
  playerOf(tx.state, playerId);
  requirePhase(tx, 'PAIR_TURN');
  const turn = requireTurn(tx.state, playerId);
  const entry = tableCardAt(tx.state, slot);

  if (!turn.first) {
    turn.first = { slot, revealedNow: revealOrSelect(tx, playerId, slot, entry) };
    return;
  }

  // A primeira escolha pode ser corrigida se já estava à vista: não revelou nada de novo.
  if (slot === turn.first.slot) {
    if (turn.first.revealedNow) {
      throw new RuleError('ATTEMPT_IN_PROGRESS', 'Essa carta já está escolhida. Falta a segunda.');
    }
    turn.first = null;
    tx.events.push({ type: 'SELECTION_CLEARED', playerId });
    return;
  }

  const first = cardById(tableCardAt(tx.state, turn.first.slot).card);
  const second = cardById(entry.card);
  const isPair = first.suit === second.suit;

  if (entry.faceUp && !isPair) {
    if (!turn.first.revealedNow) {
      turn.first = { slot, revealedNow: false };
      tx.events.push({ type: 'CARD_SELECTED', playerId, slot });
      return;
    }
    if (canStillSearch(tx.state, turn.first.slot, first)) {
      throw new RuleError(
        'KNOWN_MISMATCH',
        'Já se vê que essas duas não são da mesma família. Procura outra.',
      );
    }
  }

  revealOrSelect(tx, playerId, slot, entry);
  turn.second = slot;
  enter(tx, isPair ? 'PAIR_MATCH_FOUND' : 'PAIR_MISS');
  tx.events.push({
    type: isPair ? 'PAIR_FOUND' : 'PAIR_MISSED',
    playerId,
    cards: [first, second],
  });
}

/** Depois de um par: as duas cartas entram no arsenal e o jogador continua. */
export function collectPair(tx: Transaction): void {
  const { state } = tx;
  const turn = state.turn!;
  const slots = [turn.first!.slot, turn.second!];
  const cards = slots.map((slot) => cardById(tableCardAt(state, slot).card)) as [Card, Card];
  moveSlotsToArsenal(tx, turn.playerId, slots);
  tx.events.push({ type: 'PAIR_COLLECTED', playerId: turn.playerId, cards });

  state.turn = { playerId: turn.playerId, first: null, second: null };
  if (hasPossiblePair(state)) {
    enter(tx, 'PAIR_TURN');
    tx.events.push({ type: 'TURN_STARTED', playerId: turn.playerId, again: true });
  } else {
    enter(tx, 'PAIR_LEFTOVERS');
    tx.events.push({
      type: 'LEFTOVERS_REACHED',
      playerId: turn.playerId,
      count: occupiedSlots(state).length,
    });
  }
}

/** Depois de uma falha: passa a vez ou, com 8 cartas ou menos, abre a recolha. */
export function endMissedTurn(tx: Transaction): void {
  const { state } = tx;
  const playerId = state.turn!.playerId;
  if (occupiedSlots(state).length <= RUSH_LIMIT) {
    openRush(tx, 'miss', playerId);
    return;
  }
  const seat = state.players.findIndex((player) => player.id === playerId);
  const next = state.players[(seat + 1) % state.players.length]!.id;
  state.turn = { playerId: next, first: null, second: null };
  enter(tx, 'PAIR_TURN');
  tx.events.push({ type: 'TURN_STARTED', playerId: next, again: false });
}

/** Quem chega às sobras sem falhar pode simplesmente recolhê-las. */
export function collectLeftovers(tx: Transaction, playerId: PlayerId): void {
  playerOf(tx.state, playerId);
  requirePhase(tx, 'PAIR_LEFTOVERS');
  requireTurn(tx.state, playerId);
  const cards = moveSlotsToArsenal(tx, playerId, occupiedSlots(tx.state));
  tx.events.push({ type: 'LEFTOVERS_COLLECTED', playerId, cards });
  endPairPhase(tx);
}

export function proposeAgreement(
  tx: Transaction,
  playerId: PlayerId,
  recipientId: PlayerId,
): void {
  const { state } = tx;
  playerOf(state, playerId);
  playerOf(state, recipientId);
  requirePhase(tx, 'PAIR_TURN', 'PAIR_LEFTOVERS');
  const turn = requireTurn(state, playerId);
  if (turn.first) {
    throw new RuleError('ATTEMPT_IN_PROGRESS', 'Termina a tentativa antes de propor um acordo.');
  }
  const count = occupiedSlots(state).length;
  if (count > RUSH_LIMIT) {
    throw new RuleError('TOO_MANY_CARDS', `O acordo só é possível com ${RUSH_LIMIT} cartas ou menos.`);
  }
  if (!weakestPlayers(state).includes(recipientId)) {
    throw new RuleError('NOT_WEAKEST', 'O acordo só pode beneficiar o jogador mais fraco.');
  }
  state.agreement = { proposer: playerId, recipient: recipientId, votes: new Map() };
  enter(tx, 'AGREEMENT_PROPOSAL');
  tx.events.push({ type: 'AGREEMENT_PROPOSED', proposer: playerId, recipient: recipientId, count });
}

/** Exige unanimidade, incluindo quem propôs. A primeira recusa abre logo a recolha. */
export function vote(tx: Transaction, playerId: PlayerId, accept: boolean): void {
  const { state } = tx;
  playerOf(state, playerId);
  requirePhase(tx, 'AGREEMENT_PROPOSAL');
  const agreement = state.agreement!;
  if (agreement.votes.has(playerId)) {
    throw new RuleError('ALREADY_VOTED', 'Esse jogador já votou.');
  }
  agreement.votes.set(playerId, accept);
  tx.events.push({ type: 'VOTE_CAST', playerId, accept });

  if (!accept) {
    tx.events.push({ type: 'AGREEMENT_REFUSED', by: playerId });
    openRush(tx, 'refusal', playerId);
  } else if (agreement.votes.size === state.players.length) {
    const cards = moveSlotsToArsenal(tx, agreement.recipient, occupiedSlots(state));
    tx.events.push({ type: 'AGREEMENT_ACCEPTED', recipient: agreement.recipient, cards });
    endPairPhase(tx);
  }
}

/** LEVA QUEM PUDER: qualquer jogador, qualquer carta, uma de cada vez. O primeiro leva. */
export function grabCard(tx: Transaction, playerId: PlayerId, slot: number): void {
  const { state } = tx;
  playerOf(state, playerId);
  requirePhase(tx, 'TAKE_WHAT_YOU_CAN');
  if (state.table[slot] === null) {
    throw new RuleError('CARD_ALREADY_TAKEN', 'Tarde demais: outro jogador já a apanhou.');
  }
  tableCardAt(state, slot);
  const [card] = moveSlotsToArsenal(tx, playerId, [slot]);
  tx.events.push({ type: 'CARD_GRABBED', playerId, slot, card: card! });
  if (occupiedSlots(state).length === 0) endPairPhase(tx);
}

/** Quem tem menos cartas. Pode haver empate. */
export function weakestPlayers(state: GameState): PlayerId[] {
  const fewest = Math.min(...state.players.map((player) => player.arsenal.size));
  return state.players.filter((player) => player.arsenal.size === fewest).map(({ id }) => id);
}

export function occupiedSlots(state: GameState): number[] {
  return state.table.flatMap((entry, slot) => (entry ? [slot] : []));
}

function openRush(tx: Transaction, reason: 'miss' | 'refusal', playerId: PlayerId): void {
  enter(tx, 'TAKE_WHAT_YOU_CAN');
  tx.state.turn = null;
  tx.state.agreement = null;
  tx.events.push({ type: 'RUSH_STARTED', reason, playerId, count: occupiedSlots(tx.state).length });
}

function endPairPhase(tx: Transaction): void {
  enter(tx, 'PHASE_TRANSITION');
  tx.state.turn = null;
  tx.state.agreement = null;
  tx.events.push({ type: 'PAIR_PHASE_ENDED' });
}

function requireTurn(state: GameState, playerId: PlayerId): PairTurn {
  if (state.turn!.playerId !== playerId) {
    throw new RuleError('NOT_YOUR_TURN', 'Não é a vez desse jogador.');
  }
  return state.turn!;
}

function tableCardAt(state: GameState, slot: number): TableCard {
  const entry = state.table[slot];
  if (!entry) throw new RuleError('EMPTY_SLOT', 'Não há nenhuma carta nessa posição.');
  return entry;
}

/** Devolve `true` se a carta foi virada agora, `false` se já estava à vista. */
function revealOrSelect(
  tx: Transaction,
  playerId: PlayerId,
  slot: number,
  entry: TableCard,
): boolean {
  if (entry.faceUp) {
    tx.events.push({ type: 'CARD_SELECTED', playerId, slot });
    return false;
  }
  entry.faceUp = true;
  tx.events.push({ type: 'CARD_REVEALED', playerId, slot, card: cardById(entry.card) });
  return true;
}

/** Ainda há forma de procurar par para a primeira carta: virar outra ou usar uma visível. */
function canStillSearch(state: GameState, firstSlot: number, first: Card): boolean {
  return state.table.some(
    (entry, slot) =>
      entry !== null &&
      slot !== firstSlot &&
      (!entry.faceUp || cardById(entry.card).suit === first.suit),
  );
}

function hasPossiblePair(state: GameState): boolean {
  const suits = occupiedSlots(state).map((slot) => cardById(state.table[slot]!.card).suit);
  return new Set(suits).size < suits.length;
}

function moveSlotsToArsenal(
  tx: Transaction,
  playerId: PlayerId,
  slots: readonly number[],
): (Card | null)[] {
  const { state } = tx;
  const taken = slots.map((slot) => ({ slot, entry: tableCardAt(state, slot) }));
  for (const { slot } of taken) state.table[slot] = null;
  addToArsenal(
    tx,
    playerOf(state, playerId),
    taken.map(({ slot, entry }) => ({ card: entry.card, from: { zone: 'table', slot } })),
  );
  return taken.map(({ entry }) => ifSeen(entry.card, entry.faceUp));
}
