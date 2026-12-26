// DESIRE WAR — motor de regras (espelho TS do core C++ em cpp/)
// Hierarquia sagrada: Ás > 7 > Rei > Dama > Valete > 10 > 9 > 8 > 6 > 5 > 4 > 3 > 2
import type { Card, Rank, Suit } from './types';
import { SUIT_TO_HOUSE } from './houses';
import { characterFor, rarityFor } from './cast';

const HIERARCHY: Rank[] = ['2','3','4','5','6','8','9','10','J','Q','K','7','A'];
export const FAMILY_BONUS = 8; // Ressonância de Desejo

export function rankStrength(rank: Rank): number {
  return HIERARCHY.indexOf(rank);
}

const FACE_POINTS: Partial<Record<Rank, number>> = { J: 11, Q: 12, K: 13 };
function normalPoints(c: Card): number {
  return FACE_POINTS[c.rank] ?? Number(c.rank);
}

export interface Combination {
  visible: Card;
  hidden: Card | null;
  aces: number;
  sevens: number;
  familyBonus: number;
  points: number;
}

export function evaluateCombination(visible: Card, hidden: Card | null): Combination {
  const cards = hidden ? [visible, hidden] : [visible];
  const normal = cards.filter((c) => c.rank !== 'A' && c.rank !== '7');
  const familyBonus = hidden !== null && hidden.suit === visible.suit ? FAMILY_BONUS : 0;
  return {
    visible, hidden,
    aces: cards.filter((c) => c.rank === 'A').length,
    sevens: cards.filter((c) => c.rank === '7').length,
    familyBonus,
    points: normal.reduce((s, c) => s + normalPoints(c), 0) + familyBonus,
  };
}

export function compareCombinations(a: Combination, b: Combination): number {
  return a.aces - b.aces || a.sevens - b.sevens || a.points - b.points;
}

export function leaders<T>(items: T[], compare: (a: T, b: T) => number): T[] {
  let best: T[] = [];
  for (const item of items) {
    const vs = best.length === 0 ? 1 : compare(item, best[0]);
    if (vs > 0) best = [item];
    else if (vs === 0) best.push(item);
  }
  return best;
}

const SUITS: Suit[] = ['hearts','diamonds','clubs','spades'];
const RANKS: Rank[] = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    const house = SUIT_TO_HOUSE[suit];
    RANKS.forEach((rank, i) => {
      deck.push({
        id: `${suit}-${rank}`,
        suit, rank, house,
        character: characterFor(house, rank, i),
        rarity: rarityFor(rank, house),
      });
    });
  }
  return deck;
}

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// --- Fase I: pares por Casa ---
export function isPair(a: Card, b: Card): boolean {
  return a.house === b.house;
}

// --- Fase II: arsenal (fundo = índice 0, topo = fim) ---
export class Arsenal {
  private cards: Card[] = [];
  get size() { return this.cards.length; }
  add(c: Card) { this.cards.push(c); }
  addMany(cs: Card[]) { cs.forEach((c) => this.cards.push(c)); }
  drawOldest(): Card | undefined { return this.cards.shift(); }
  drawNewest(): Card | undefined { return this.cards.pop(); }
  peekOldest(): Card | undefined { return this.cards[0]; }
  toArray() { return [...this.cards]; }
}
