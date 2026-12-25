import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAST, CHARACTERS } from '../src/games/guerra/cast/characters.ts';
import { loadHistory, rivalry, type MatchRecord } from '../src/games/guerra/profile/profile.ts';
import { layoutFor } from '../src/games/guerra/stage/layout.ts';
import { seatPlayers } from '../src/games/guerra/stage/seating.ts';

const match = (place: number, table: readonly (readonly [string, number])[], winner = 'Tu'): MatchRecord => ({
  at: 0, seed: 1, players: table.length + 1, place, winner, rounds: 10, wars: 1, fought: 0, won: 0, theme: 'toquio',
  standings: [{ name: 'Tu', place }, ...table.map(([name, at]) => ({ name, place: at }))],
});

describe('Rivais', () => {
  it('a escolhida senta-se sempre, com qualquer sorteio, e nunca aparece duas vezes', () => {
    for (const aspect of [16 / 9, 9 / 16]) {
      for (const players of [2, 3, 4, 10]) {
        for (const rival of CHARACTERS) {
          for (let seed = 0; seed < 40; seed++) {
            const { sitters, audience, rivals } = seatPlayers(players, layoutFor(aspect), seed, [rival]);
            const cast = [...sitters.values()].flatMap((sitter) => (sitter.kind === 'character' ? [sitter.id] : []));
            expect(cast).toContain(rival);
            expect(new Set([...cast, ...audience]).size).toBe(3);
            expect(rivals).toHaveLength(players - 1);
          }
        }
      }
    }
  });

  it('sem escolha, num duelo calham as três', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) for (const sitter of seatPlayers(2, layoutFor(1.7), seed).sitters.values()) if (sitter.kind === 'character') seen.add(sitter.id);
    expect(seen.size).toBe(3);
  });

  it('a rivalidade conta só as partidas em que ela esteve, e um empate não é ficar à frente', () => {
    const history = [match(1, [['Zuleika', 2]]), match(3, [['Zuleika', 1], ['Star', 2]]), match(2, [['Star', 1]]), match(2, [['Zuleika', 2], ['Nami', 1]])];
    expect(rivalry(history, 'Zuleika')).toEqual({ games: 3, ahead: 1 });
    expect(rivalry(history, 'Star')).toEqual({ games: 2, ahead: 2 });
    expect(rivalry([], 'Nami')).toEqual({ games: 0, ahead: 0 });
  });

  it('cada uma chega à sua maneira: ritmo, cara e frase próprios', () => {
    const all = CHARACTERS.map((id) => CAST[id]);
    for (const pick of [(c) => c.entrance.travel, (c) => c.entrance.wait, (c) => c.entrance.mood, (c) => c.motto, (c) => c.entrance.threat] as ((c: (typeof all)[number]) => unknown)[]) {
      expect(new Set(all.map(pick)).size).toBe(3);
    }
  });
});

describe('Histórico antigo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('junta as partidas gravadas com o nome antigo da Nami', () => {
    const old = [match(2, [['Hinami', 1]], 'Hinami')];
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(old), setItem: () => {} });
    const [first] = loadHistory();
    expect(first!.winner).toBe('Nami');
    expect(rivalry(loadHistory(), 'Nami')).toEqual({ games: 1, ahead: 1 });
  });
});
