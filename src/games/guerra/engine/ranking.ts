import type { Card, Rank } from './cards.ts';

/** Da mais fraca para a mais forte. O 7 e o Ás estão acima de todas as normais. */
const HIERARCHY: readonly Rank[] = ['2', '3', '4', '5', '6', '8', '9', '10', 'J', 'Q', 'K', '7', 'A'];

export const FAMILY_BONUS = 8;

/** Posição na hierarquia. Serve só para comparar cartas; não é uma pontuação. */
export function rankStrength(rank: Rank): number {
  return HIERARCHY.indexOf(rank);
}

const FACE_POINTS: Partial<Record<Rank, number>> = { J: 11, Q: 12, K: 13 };

function normalPoints(card: Card): number {
  return FACE_POINTS[card.rank] ?? Number(card.rank);
}

/**
 * Avaliação das duas cartas de um ritual.
 *
 * O Ás e o 7 ficam fora da soma: contam-se à parte e comparam-se primeiro, por
 * isso nenhuma soma nem bónus os ultrapassa. Quando os dois lados têm os mesmos,
 * anulam-se, e decide o que sobra: a outra carta mais o bónus de família.
 */
export interface Combination {
  readonly visible: Card;
  /** `null` quando o jogador só tinha uma carta para pôr no ritual. */
  readonly hidden: Card | null;
  readonly aces: number;
  readonly sevens: number;
  readonly familyBonus: number;
  /** Soma das cartas normais mais o bónus de família. */
  readonly points: number;
}

export function evaluateCombination(visible: Card, hidden: Card | null): Combination {
  const cards = hidden ? [visible, hidden] : [visible];
  const normal = cards.filter((card) => card.rank !== 'A' && card.rank !== '7');
  const familyBonus = hidden !== null && hidden.suit === visible.suit ? FAMILY_BONUS : 0;
  return {
    visible,
    hidden,
    aces: cards.filter((card) => card.rank === 'A').length,
    sevens: cards.filter((card) => card.rank === '7').length,
    familyBonus,
    points: normal.reduce((sum, card) => sum + normalPoints(card), 0) + familyBonus,
  };
}

/** Positivo se `a` vence `b`, negativo se perde, zero se empatam. */
export function compareCombinations(a: Combination, b: Combination): number {
  return a.aces - b.aces || a.sevens - b.sevens || a.points - b.points;
}

/** Todos os elementos empatados no máximo. Um só elemento significa vencedor claro. */
export function leaders<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  let best: T[] = [];
  for (const item of items) {
    const versus = best.length === 0 ? 1 : compare(item, best[0]!);
    if (versus > 0) best = [item];
    else if (versus === 0) best.push(item);
  }
  return best;
}
