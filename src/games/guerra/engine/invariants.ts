import { auditArsenal } from './arsenal.ts';
import { DECK_SIZE, type CardId } from './cards.ts';
import { IntegrityError, locationKey, type Location } from './ledger.ts';
import type { GameState } from './state.ts';

/** Percorre todos os sítios onde pode haver cartas. */
export function* everyCard(state: GameState): Generator<readonly [CardId, Location]> {
  for (const card of state.deck) yield [card, { zone: 'deck' }];
  for (const [slot, entry] of state.table.entries()) {
    if (entry) yield [entry.card, { zone: 'table', slot }];
  }
  for (const player of state.players) {
    for (const card of auditArsenal(player.arsenal)) {
      yield [card, { zone: 'arsenal', player: player.id }];
    }
  }
  for (const { card } of state.pot) yield [card, { zone: 'pot' }];
  if (!state.round || state.round.collected) return;
  for (const [player, card] of state.round.plays) yield [card, { zone: 'round', player }];
  for (const { stage, plays } of state.war?.rituals ?? []) {
    for (const [player, play] of plays) {
      yield [play.visible, { zone: 'ritual', player, stage, face: 'visible' }];
      if (play.hidden) yield [play.hidden, { zone: 'ritual', player, stage, face: 'hidden' }];
    }
  }
}

/**
 * Corre depois de cada comando, antes de o confirmar: as 52 cartas existem, cada
 * uma num único sítio, e esse sítio é o que o registo diz.
 */
export function assertInvariants(state: GameState): void {
  const seen = new Set<CardId>();
  for (const [card, location] of everyCard(state)) {
    if (seen.has(card)) throw new IntegrityError(`Carta duplicada: ${card}`);
    seen.add(card);
    const registered = state.ledger.locate(card);
    if (!registered || locationKey(registered) !== locationKey(location)) {
      throw new IntegrityError(`${card} está em ${locationKey(location)} mas o registo discorda`);
    }
  }
  if (seen.size !== DECK_SIZE || state.ledger.size !== DECK_SIZE) {
    throw new IntegrityError(`Contam-se ${seen.size} cartas em vez de ${DECK_SIZE}`);
  }
  for (const player of state.players) {
    if (player.place !== null && player.place !== 1 && player.arsenal.size > 0) {
      throw new IntegrityError(`${player.id} foi eliminado mas ainda tem cartas`);
    }
  }
}
