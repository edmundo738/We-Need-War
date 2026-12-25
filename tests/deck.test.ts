import { describe, expect, it } from 'vitest';
import { FULL_DECK, RANKS, SUITS } from '../src/games/guerra/engine/cards.ts';
import { createGame, GuerraEngine, initialState } from '../src/games/guerra/engine/engine.ts';
import { IntegrityError } from '../src/games/guerra/engine/ledger.ts';
import { createRandom, shuffled } from '../src/games/guerra/engine/rng.ts';

describe('17.1 Baralho', () => {
  it('tem 52 cartas, 4 famílias, 13 por família e nenhum identificador repetido', () => {
    expect(FULL_DECK).toHaveLength(52);
    expect(SUITS).toHaveLength(4);
    for (const suit of SUITS) {
      expect(FULL_DECK.filter((card) => card.suit === suit).map((card) => card.rank)).toEqual([...RANKS]);
    }
    expect(new Set(FULL_DECK.map((card) => card.id)).size).toBe(52);
  });

  it('não deixa alterar a família nem o valor de uma carta', () => {
    expect(() => Object.assign(FULL_DECK[0]!, { rank: 'A' })).toThrow(TypeError);
    expect(() => Object.assign(FULL_DECK[0]!, { suit: 'spades' })).toThrow(TypeError);
  });

  it('baralhar mantém as 52 cartas e muda a ordem', () => {
    const deck = shuffled(FULL_DECK, createRandom(7));
    expect(new Set(deck).size).toBe(52);
    expect(deck).not.toEqual(FULL_DECK);
  });

  it('distribui as 52 cartas viradas para baixo', () => {
    const engine = createGame({ players: ['P1', 'P2', 'P3', 'P4'], seed: 1 });
    engine.dispatch({ type: 'START' });
    expect(engine.view.table).toHaveLength(52);
    expect(engine.view.table.every((slot) => slot.state === 'down')).toBe(true);
  });

  it('recusa um estado com cartas a menos, repetidas ou fora do sítio registado', () => {
    const deck = FULL_DECK.map((card) => card.id);
    const make = (cards: typeof deck) => () => new GuerraEngine(initialState(['P1', 'P2'], cards, 0));
    expect(make(deck)).not.toThrow();
    expect(make(deck.slice(1))).toThrow(IntegrityError);
    expect(make([...deck.slice(1), deck[1]!])).toThrow(IntegrityError);

    const misplaced = initialState(['P1', 'P2'], deck, 0);
    misplaced.players[0]!.arsenal.addToTop([misplaced.deck.pop()!]);
    expect(() => new GuerraEngine(misplaced)).toThrow(IntegrityError);
  });

  it('só aceita entre 2 e 10 jogadores diferentes', () => {
    expect(() => createGame({ players: ['P1'], seed: 1 })).toThrow(RangeError);
    expect(() => createGame({ players: ['P1', 'P1'], seed: 1 })).toThrow(RangeError);
    expect(() => createGame({ players: Array.from({ length: 11 }, (_, i) => `P${i}`), seed: 1 })).toThrow(RangeError);
  });
});
