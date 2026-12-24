import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playToTheEnd } from '../src/games/guerra/bots/autoplay.ts';
import { Bot } from '../src/games/guerra/bots/bot.ts';
import { ArsenalMemory } from '../src/games/guerra/bots/memory.ts';
import { cardById, FULL_DECK } from '../src/games/guerra/engine/cards.ts';
import type { Command } from '../src/games/guerra/engine/commands.ts';
import { createGame, GuerraEngine, initialState } from '../src/games/guerra/engine/engine.ts';
import { everyCard } from '../src/games/guerra/engine/invariants.ts';
import { TRANSITIONS, type Phase } from '../src/games/guerra/engine/state.ts';
import { createRandom, shuffled } from '../src/games/guerra/engine/rng.ts';

const seats = (count: number) => Array.from({ length: count }, (_, index) => `P${index + 1}`);

const makeBots = (players: string[], seed: number, recall?: number) =>
  players.map((id, index) => new Bot({ id, players, random: createRandom(seed * 100 + index), recall }));

describe('Partidas completas', () => {
  // As 52 cartas são verificadas pelo motor depois de cada comando: se uma se
  // perdesse ou duplicasse, a partida rebentava aqui.
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10])('%i jogadores: 40 partidas do início ao fim', (count) => {
    const players = seats(count);
    for (let seed = 1; seed <= 40; seed++) {
      const engine = createGame({ players, seed });
      expect(playToTheEnd(engine, makeBots(players, seed))).toBe(true);
      const { result, players: final } = engine.view;
      expect(result!.winners).toHaveLength(1);
      expect(final.filter(({ place }) => place === 1).map(({ id }) => id)).toEqual(result!.winners);
      expect(final.find(({ id }) => id === result!.winners[0])!.arsenalSize).toBe(52);
      expect(final.every(({ place }) => place !== null)).toBe(true);
    }
  });

  it('a mesma semente dá exatamente a mesma partida', () => {
    const run = () => {
      const events: unknown[] = [];
      const engine = createGame({ players: seats(4), seed: 99 });
      playToTheEnd(engine, makeBots(seats(4), 99), { onEvent: (event) => events.push(event) });
      return JSON.stringify(events);
    };
    expect(run()).toBe(run());
  });

  it('com comandos ao acaso pelo meio, o jogo passa por todas as fases e nunca se corrompe', () => {
    const random = createRandom(2024);
    const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
    const players = seats(4);
    const visited = new Set<Phase>();
    const noise = (): Command => {
      const playerId = pick(players);
      const slot = Math.floor(random() * 54) - 1;
      return pick<Command>([
        { type: 'ADVANCE' },
        { type: 'START' },
        { type: 'PICK_CARD', playerId, slot },
        { type: 'COLLECT_LEFTOVERS', playerId },
        { type: 'PROPOSE_AGREEMENT', playerId, recipientId: pick(players) },
        { type: 'VOTE', playerId, accept: random() < 0.7 },
        { type: 'GRAB_CARD', playerId, slot },
        { type: 'PLAY_OLDEST', playerId },
        { type: 'PLACE_RITUAL', playerId },
        { type: 'DEMAND', playerId, opponentId: pick(players), choice: pick(['top-top', 'bottom-bottom', 'top-bottom', 'waive']) },
      ]);
    };
    for (let seed = 0; seed < 80; seed++) {
      const engine = createGame({ players, seed });
      const bots = makeBots(players, seed);
      engine.dispatch({ type: 'START' });
      while (engine.view.phase !== 'GAME_OVER') {
        for (let i = 0; i < 3; i++) engine.dispatch(noise());
        const { view } = engine;
        visited.add(view.phase);
        // A memória dos adversários fica desatualizada com o ruído; aqui só interessa que o jogo avance.
        const next = view.canAdvance
          ? ({ type: 'ADVANCE' } as const)
          : bots.map((bot) => bot.decide(view)).find((command) => command !== null);
        if (next) engine.dispatch(next);
      }
    }
    const expected = Object.keys(TRANSITIONS).filter((phase) => phase !== 'SETUP' && phase !== 'GAME_OVER');
    expect(expected.filter((phase) => !visited.has(phase as Phase))).toEqual([]);
  });
});

describe('Informação oculta', () => {
  it('nem a vista nem os eventos mostram uma carta que ninguém viu', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const players = seats(4);
      const random = createRandom(seed);
      const state = initialState(players, shuffled(FULL_DECK, random).map((card) => card.id), 0);
      const engine = new GuerraEngine(state);
      // Cartas viradas para cima em algum momento, segundo os eventos oficiais de revelação.
      const everSeen = new Set<string>();
      const bots = makeBots(players, seed);
      playToTheEnd(engine, bots, {
        onEvent: (event) => {
          if (event.type === 'CARD_REVEALED' || event.type === 'CARD_PLAYED' || event.type === 'HIDDEN_REVEALED') {
            everSeen.add(event.card.id);
          }
          if (event.type === 'RITUAL_PLACED') everSeen.add(event.visible.id);
          const mentioned = JSON.stringify([event, engine.view]).match(/(hearts|diamonds|clubs|spades)-(\d+|[JQKA])/g) ?? [];
          for (const card of mentioned) expect(everSeen, `${event.type} revelou ${card}`).toContain(card);
        },
      });
    }
  });

  it('os arsenais só mostram o tamanho', () => {
    const engine = createGame({ players: seats(4), seed: 5 });
    engine.dispatch({ type: 'START' });
    for (const player of engine.view.players) expect(Object.keys(player).sort()).toEqual(['arsenalSize', 'id', 'place']);
  });

  it('quem vê tudo e não esquece nada reconstrói a ordem certa das pilhas', () => {
    // Confirma que a ordem de entrada documentada é a que o motor usa.
    const players = seats(4);
    const state = initialState(players, shuffled(FULL_DECK, createRandom(3)).map((card) => card.id), 0);
    const memory = new ArsenalMemory(players, 1, () => 0);
    let checks = 0;
    const engine = new GuerraEngine(state);
    playToTheEnd(engine, makeBots(players, 3), {
      onEvent: (event) => {
        memory.observe(event);
        for (const { id, arsenalSize } of engine.view.players) {
          if (event.type !== 'ROUND_STARTED') continue;
          expect(memory.pileOf(id)).toHaveLength(arsenalSize);
          checks++;
        }
        if (event.type === 'CARD_PLAYED') expect(cardById(event.card.id)).toBe(event.card);
      },
    });
    expect(checks).toBeGreaterThan(50);
    expect([...everyCard(state)]).toHaveLength(52);
  });
});

describe('Separação entre regras e interface', () => {
  const read = (dir: string) =>
    readdirSync(new URL(`../src/games/guerra/${dir}/`, import.meta.url)).map((name) => ({
      name: `${dir}/${name}`,
      source: readFileSync(new URL(`../src/games/guerra/${dir}/${name}`, import.meta.url), 'utf8'),
    }));

  it('o motor não importa nada de fora da sua pasta', () => {
    for (const { name, source } of read('engine')) {
      for (const [, path] of source.matchAll(/from '([^']+)'/g)) expect(path, name).toMatch(/^\.\/[\w-]+\.ts$/);
    }
  });

  it('interface, sessão e adversários só usam a API pública do motor', () => {
    for (const { name, source } of [...read('bots'), ...read('session'), ...read('ui')]) {
      for (const [, path] of source.matchAll(/from '([^']*engine[^']*)'/g)) {
        expect(path, name).toBe('../engine/index.ts');
      }
    }
  });
});
