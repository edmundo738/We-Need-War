import { describe, it, expect } from 'vitest';
import { buildDeck, rankStrength, evaluateCombination, compareCombinations, isPair } from '../src/game/engine';

describe('DESIRE WAR engine', () => {
  it('baralho tem 52 cartas únicas', () => {
    const d = buildDeck();
    expect(d.length).toBe(52);
    expect(new Set(d.map((c) => c.id)).size).toBe(52);
  });
  it('hierarquia sagrada Ás > 7 > K', () => {
    expect(rankStrength('A')).toBeGreaterThan(rankStrength('7'));
    expect(rankStrength('7')).toBeGreaterThan(rankStrength('K'));
    expect(rankStrength('K')).toBeGreaterThan(rankStrength('2'));
  });
  it('par = mesma Casa', () => {
    const d = buildDeck();
    const hearts = d.filter((c) => c.house === 'escarlate');
    expect(isPair(hearts[0], hearts[1])).toBe(true);
    expect(isPair(hearts[0], d.find((c) => c.house === 'dourada')!)).toBe(false);
  });
  it('ressonância +8 mesma Casa', () => {
    const d = buildDeck();
    const v = d.find((c) => c.id === 'hearts-5')!;
    const h = d.find((c) => c.id === 'hearts-6')!;
    const combo = evaluateCombination(v, h);
    expect(combo.familyBonus).toBe(8);
    expect(combo.points).toBe(5 + 6 + 8);
  });
  it('Ás acima de qualquer soma', () => {
    const d = buildDeck();
    const ace = d.find((c) => c.id === 'hearts-A')!;
    const k1 = d.find((c) => c.id === 'spades-K')!;
    const k2 = d.find((c) => c.id === 'spades-Q')!;
    const a = evaluateCombination(ace, null);
    const b = evaluateCombination(k1, k2);
    expect(compareCombinations(a, b)).toBeGreaterThan(0);
  });
});
