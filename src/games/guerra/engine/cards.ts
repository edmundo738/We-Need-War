export const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Rank = (typeof RANKS)[number];

export type CardId = `${Suit}-${Rank}`;

export interface Card {
  readonly id: CardId;
  readonly suit: Suit;
  readonly rank: Rank;
}

/** As 52 cartas. Imutáveis: família e valor nunca mudam durante o jogo. */
export const FULL_DECK: readonly Card[] = Object.freeze(
  SUITS.flatMap((suit) =>
    RANKS.map((rank) => Object.freeze({ id: `${suit}-${rank}` as CardId, suit, rank })),
  ),
);

export const DECK_SIZE = FULL_DECK.length;

const byId = new Map<CardId, Card>(FULL_DECK.map((card) => [card.id, card]));

export function cardById(id: CardId): Card {
  const card = byId.get(id);
  if (!card) throw new Error(`Carta desconhecida: ${id}`);
  return card;
}
