import type { Card, PlayerId, Rank, Suit } from '../engine/index.ts';

export const SUIT_NAMES: Record<Suit, string> = {
  hearts: 'Copas',
  diamonds: 'Ouros',
  clubs: 'Paus',
  spades: 'Espadas',
};

const RANK_NAMES: Partial<Record<Rank, string>> = { A: 'Ás', J: 'Valete', Q: 'Dama', K: 'Rei' };

export function rankName(rank: Rank): string {
  return RANK_NAMES[rank] ?? rank;
}

export function cardName(card: Card): string {
  return `${rankName(card.rank)} de ${SUIT_NAMES[card.suit]}`;
}

export function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

export const cards = (amount: number): string => count(amount, 'carta', 'cartas');

export function listOf(items: readonly string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
}

/** Fala com o jogador humano por "tu" e dos outros pelo nome. */
export interface Speaker {
  readonly human: PlayerId;
  name(id: PlayerId): string;
}

/** `does(id, 'vences', 'vence')` -> "Vences" ou "Jogador 2 vence". */
export function does(speaker: Speaker, id: PlayerId, you: string, other: string): string {
  return id === speaker.human
    ? you.charAt(0).toUpperCase() + you.slice(1)
    : `${speaker.name(id)} ${other}`;
}

/** "ti" ou "Jogador 2", para depois de uma preposição. */
export function to(speaker: Speaker, id: PlayerId): string {
  return id === speaker.human ? 'ti' : speaker.name(id);
}
