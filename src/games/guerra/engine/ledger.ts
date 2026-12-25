import { FULL_DECK, type CardId } from './cards.ts';

export type PlayerId = string;

/** Onde está uma carta. Cada carta está sempre num único sítio. */
export type Location =
  | { readonly zone: 'deck' }
  | { readonly zone: 'table'; readonly slot: number }
  | { readonly zone: 'arsenal'; readonly player: PlayerId }
  | { readonly zone: 'round'; readonly player: PlayerId }
  | {
      readonly zone: 'ritual';
      readonly player: PlayerId;
      readonly stage: number;
      readonly face: 'visible' | 'hidden';
    }
  | { readonly zone: 'pot' };

export class IntegrityError extends Error {
  override name = 'IntegrityError';
}

export function locationKey(location: Location): string {
  switch (location.zone) {
    case 'deck':
    case 'pot':
      return location.zone;
    case 'table':
      return `table:${location.slot}`;
    case 'arsenal':
    case 'round':
      return `${location.zone}:${location.player}`;
    case 'ritual':
      return `ritual:${location.player}:${location.stage}:${location.face}`;
  }
}

/**
 * Registo da localização das 52 cartas. Mover uma carta exige dizer de onde ela
 * sai; se não estiver lá, a operação falha. É isto que impede duplicações e
 * retiradas a dobrar.
 */
export class CardLedger {
  #where: Map<CardId, Location>;

  constructor(entries?: Iterable<readonly [CardId, Location]>) {
    this.#where = new Map(entries ?? FULL_DECK.map((card) => [card.id, { zone: 'deck' }]));
  }

  move(card: CardId, from: Location, to: Location): void {
    const current = this.#where.get(card);
    if (!current || locationKey(current) !== locationKey(from)) {
      throw new IntegrityError(
        `${card} devia estar em ${locationKey(from)} mas está em ${current ? locationKey(current) : 'lado nenhum'}`,
      );
    }
    this.#where.set(card, to);
  }

  locate(card: CardId): Location | undefined {
    return this.#where.get(card);
  }

  get size(): number {
    return this.#where.size;
  }

  clone(): CardLedger {
    return new CardLedger(this.#where);
  }
}
