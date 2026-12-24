import type { Card, GuerraEvent, PlayerId, Random } from '../engine/index.ts';

/**
 * O que um jogador consegue recordar dos arsenais, só a partir do que viu.
 * Cada pilha vai do fundo para o topo; `null` é uma carta que nunca viu ou que
 * esqueceu.
 */
export class ArsenalMemory {
  readonly #piles = new Map<PlayerId, (Card | null)[]>();
  readonly #recall: number;
  readonly #random: Random;

  /** `recall`: probabilidade (0 a 1) de fixar cada carta que entra num arsenal. */
  constructor(players: readonly PlayerId[], recall: number, random: Random) {
    for (const player of players) this.#piles.set(player, []);
    this.#recall = recall;
    this.#random = random;
  }

  pileOf(player: PlayerId): readonly (Card | null)[] {
    return this.#pile(player);
  }

  observe(event: GuerraEvent): void {
    switch (event.type) {
      case 'PAIR_COLLECTED':
      case 'LEFTOVERS_COLLECTED':
      case 'PRIZE_COLLECTED':
        this.#store(event.playerId, event.cards);
        break;
      case 'AGREEMENT_ACCEPTED':
        this.#store(event.recipient, event.cards);
        break;
      case 'CARD_GRABBED':
        this.#store(event.playerId, [event.card]);
        break;
      case 'CARD_PLAYED':
        this.#pile(event.playerId).shift();
        break;
      case 'RITUAL_PLACED':
        this.#pile(event.playerId).splice(0, event.hasHidden ? 2 : 1);
        break;
      case 'CARDS_DEMANDED': {
        const from = this.#pile(event.opponentId);
        const moved = event.taken.map((end) => (end === 'top' ? from.pop() : from.shift()) ?? null);
        this.#pile(event.playerId).push(...moved);
        break;
      }
    }
  }

  #store(player: PlayerId, cards: readonly (Card | null)[]): void {
    this.#pile(player).push(...cards.map((card) => (this.#random() < this.#recall ? card : null)));
  }

  #pile(player: PlayerId): (Card | null)[] {
    return this.#piles.get(player)!;
  }
}
