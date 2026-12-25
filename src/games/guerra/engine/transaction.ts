import { cardById, type Card, type CardId } from './cards.ts';
import { RuleError } from './commands.ts';
import type { GuerraEvent } from './events.ts';
import { IntegrityError, type Location, type PlayerId } from './ledger.ts';
import { TRANSITIONS, type GameState, type Phase, type Player } from './state.ts';

/** Uma operação em curso sobre uma cópia do estado. Só é confirmada se correr bem. */
export interface Transaction {
  readonly state: GameState;
  readonly events: GuerraEvent[];
}

export function enter(tx: Transaction, phase: Phase): void {
  if (!TRANSITIONS[tx.state.phase].includes(phase)) {
    throw new IntegrityError(`Transição impossível: ${tx.state.phase} -> ${phase}`);
  }
  tx.state.phase = phase;
}

export function requirePhase(tx: Transaction, ...phases: Phase[]): void {
  if (!phases.includes(tx.state.phase)) {
    throw new RuleError('WRONG_PHASE', `Essa ação não é possível agora (${tx.state.phase}).`);
  }
}

export function playerOf(state: GameState, id: PlayerId): Player {
  const player = state.players.find((candidate) => candidate.id === id);
  if (!player) throw new RuleError('UNKNOWN_PLAYER', `Não existe o jogador ${id}.`);
  return player;
}

export function activePlayers(state: GameState): Player[] {
  return state.players.filter((player) => player.place === null);
}

/** Tira a carta mais antiga do arsenal e regista para onde vai. */
export function drawOldestTo(tx: Transaction, player: Player, to: Location): CardId {
  const card = player.arsenal.drawOldest();
  if (!card) throw new IntegrityError(`${player.id} não tem cartas para jogar`);
  tx.state.ledger.move(card, { zone: 'arsenal', player: player.id }, to);
  return card;
}

/** Junta cartas ao topo do arsenal, na ordem dada. */
export function addToArsenal(
  tx: Transaction,
  player: Player,
  cards: readonly { card: CardId; from: Location }[],
): void {
  for (const { card, from } of cards) {
    tx.state.ledger.move(card, from, { zone: 'arsenal', player: player.id });
  }
  player.arsenal.addToTop(cards.map(({ card }) => card));
}

/** Identidade da carta só se estava à vista de todos. */
export function ifSeen(card: CardId, seen: boolean): Card | null {
  return seen ? cardById(card) : null;
}
