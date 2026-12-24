import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuerraEvent } from '../src/games/guerra/engine/index.ts';
import { Bot } from '../src/games/guerra/bots/bot.ts';
import { createRandom } from '../src/games/guerra/engine/rng.ts';
import { narrate } from '../src/games/guerra/session/narrate.ts';
import { GuerraSession } from '../src/games/guerra/session/session.ts';
import { cardById } from '../src/games/guerra/engine/cards.ts';
import { evaluateCombination } from '../src/games/guerra/engine/ranking.ts';
import { id } from './helpers.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const HOUR = 3_600_000;

/** Ocupa o lugar do humano com um adversário automático, através da mesma porta que a interface usa. */
function playHuman(session: GuerraSession, until: (session: GuerraSession) => boolean): void {
  const stand = new Bot({ id: session.human, players: session.players, random: createRandom(1) });
  session.onEvents((events) => events.forEach((event) => stand.observe(event)));
  session.resume();
  for (let tick = 0; tick < 60_000 && !until(session); tick++) {
    const command = stand.decide(session.getSnapshot().view);
    if (command && command.type !== 'START' && command.type !== 'ADVANCE') session.act(command);
    vi.advanceTimersByTime(200);
  }
  expect(until(session)).toBe(true);
}

const phase = (session: GuerraSession) => session.getSnapshot().view.phase;

/** Partida em que a recolha começa por falha, com cartas na mesa para disputar. */
function reachRush(): GuerraSession {
  for (let seed = 1; seed < 40; seed++) {
    const session = new GuerraSession({ playerCount: 4, seed });
    playHuman(session, (s) => ['TAKE_WHAT_YOU_CAN', 'PHASE_TRANSITION'].includes(phase(s)));
    if (phase(session) === 'TAKE_WHAT_YOU_CAN') return session;
    session.pause();
  }
  throw new Error('Nenhuma semente chegou à recolha');
}

describe('Sessão', () => {
  it.each([2, 4, 10])('uma partida com %i jogadores chega ao fim pela mesma porta que a interface usa', (count) => {
    const session = new GuerraSession({ playerCount: count, seed: 11 });
    playHuman(session, (s) => phase(s) === 'GAME_OVER');
    expect(session.getSnapshot().view.result!.winners).toHaveLength(1);
  });

  it('espera pelo jogador: ninguém joga por ele', () => {
    const session = new GuerraSession({ playerCount: 4, seed: 11 });
    playHuman(session, (s) => phase(s) === 'WAR_ROUND');
    vi.advanceTimersByTime(HOUR);
    const { plays } = session.getSnapshot().view.round!;
    expect(plays.filter(({ card }) => card === null).map(({ playerId }) => playerId)).toEqual([session.human]);
  });

  it('"Automático" trata das cartas obrigatórias mas não decide a exigência', () => {
    const session = new GuerraSession({ playerCount: 2, seed: 5 });
    playHuman(session, (s) => phase(s) === 'WAR_ROUND');
    session.setAuto(true);
    vi.advanceTimersByTime(HOUR);
    const { view } = session.getSnapshot();
    if (view.phase !== 'GAME_OVER') {
      expect(view.phase).toBe('WAR_REWARD');
      expect(view.war!.winner).toBe(session.human);
      expect(view.war!.pendingDemands.length).toBeGreaterThan(0);
    }
    expect(view.round!.number).toBeGreaterThan(1);
  });

  it('a interface não consegue jogar por outro jogador', () => {
    const session = new GuerraSession({ playerCount: 4, seed: 11 });
    const before = session.getSnapshot();
    for (const playerId of session.players.slice(1)) session.act({ type: 'PICK_CARD', playerId, slot: 0 });
    expect(session.getSnapshot()).toBe(before);
  });

  it('uma ação recusada explica porquê e não muda o jogo', () => {
    const session = new GuerraSession({ playerCount: 4, seed: 11 });
    const { view } = session.getSnapshot();
    session.act({ type: 'PLAY_OLDEST', playerId: session.human });
    expect(session.getSnapshot().notice).toMatch(/não é possível agora/);
    expect(session.getSnapshot().view).toBe(view);
  });

  it('em pausa nada avança', () => {
    const session = new GuerraSession({ playerCount: 4, seed: 11 });
    session.resume();
    session.pause();
    const { view } = session.getSnapshot();
    vi.advanceTimersByTime(HOUR);
    expect(session.getSnapshot().view).toBe(view);
  });

  it('no LEVA QUEM PUDER os adversários apanham em paralelo e sem esperar pelo jogador', () => {
    const session = reachRush();
    const grabs: string[] = [];
    session.onEvents((events) => {
      for (const event of events) if (event.type === 'CARD_GRABBED') grabs.push(event.playerId);
    });
    const available = session.getSnapshot().view.cardsOnTable;
    vi.advanceTimersByTime(1000);
    expect(grabs).toEqual([]);
    vi.advanceTimersByTime(20_000);
    expect(grabs).toHaveLength(available);
    expect(new Set(grabs).size).toBeGreaterThan(1);
  });

  it('no LEVA QUEM PUDER um jogador rápido leva cartas antes dos adversários', () => {
    const session = reachRush();
    const { view } = session.getSnapshot();
    const mine = () => session.getSnapshot().view.players[0]!.arsenalSize;
    const before = mine();
    const slots = view.table.flatMap((entry, slot) => (entry.state === 'empty' ? [] : [slot]));
    for (const slot of slots) session.act({ type: 'GRAB_CARD', playerId: session.human, slot });
    expect(mine()).toBe(before + slots.length);
    expect(phase(session)).toBe('PHASE_TRANSITION');
  });

  it('só se pode saltar para o resultado depois de eliminado', () => {
    const session = new GuerraSession({ playerCount: 4, seed: 11 });
    session.skipToEnd();
    expect(phase(session)).toBe('PAIR_PHASE');
    const eliminated = Array.from({ length: 30 }, (_, seed) => seed + 1).some((seed) => {
      const game = new GuerraSession({ playerCount: 4, seed });
      playHuman(game, (s) => s.getSnapshot().view.players[0]!.place !== null);
      if (phase(game) === 'GAME_OVER') return false;
      game.skipToEnd();
      expect(phase(game)).toBe('GAME_OVER');
      expect(game.getSnapshot().announcement.title).toMatch(/venceu$/);
      return true;
    });
    expect(eliminated).toBe(true);
  });

  it('as guerras saltadas também contam para o histórico', () => {
    let skipped = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const game = new GuerraSession({ playerCount: 4, seed });
      let seen = 0;
      let mine = 0;
      game.onEvents((events) => {
        for (const event of events) {
          if (event.type === 'WAR_STARTED') seen += 1;
          if (event.type === 'WAR_STARTED' && event.contenders.includes(game.human)) mine += 1;
        }
      });
      playHuman(game, (s) => s.getSnapshot().view.players[0]!.place !== null || phase(s) === 'GAME_OVER');
      expect(game.tally).toMatchObject({ wars: seen, fought: mine });
      if (phase(game) === 'GAME_OVER') continue;
      game.skipToEnd();
      skipped += game.tally.wars - seen;
      expect(game.tally.fought).toBe(mine);
      expect(game.tally.won).toBeLessThanOrEqual(mine);
    }
    expect(skipped).toBeGreaterThan(0);
  });
});

describe('16.4 Explicação dos resultados', () => {
  const speaker = { human: 'P1', name: (player: string) => (player === 'P1' ? 'Tu' : `Jogador ${player.slice(1)}`) };
  const card = (text: string) => cardById(id(text));
  const compared = (mine: [string, string], theirs: [string, string], leaders: string[]): GuerraEvent => ({
    type: 'COMBINATIONS_COMPARED',
    stage: 1,
    combinations: [
      { playerId: 'P1', combination: evaluateCombination(card(mine[0]), card(mine[1])) },
      { playerId: 'P2', combination: evaluateCombination(card(theirs[0]), card(theirs[1])) },
    ],
    leaders,
  });

  it.each<[string, GuerraEvent[], string, string]>([
    ['ronda', [{ type: 'ROUND_WON', playerId: 'P2', card: card('K♥'), count: 4 }], 'Jogador 2 vence a ronda', 'Rei de Copas é a carta mais alta e leva 4 cartas.'],
    ['guerra', [{ type: 'WAR_STARTED', contenders: ['P2', 'P1'], card: card('7♥') }], 'Guerra!', 'Tu e Jogador 2 empatam na carta mais alta: 7.'],
    ['soma com bónus', [compared(['5♥', '6♥'], ['5♠', 'K♣'], ['P1'])], 'Tens a melhor combinação', '19 contra 18, com +8 de família.'],
    ['Ases anulados', [compared(['A♥', '5♥'], ['A♠', 'Q♦'], ['P1'])], 'Tens a melhor combinação', 'Os Ases anulam-se: 13 contra 12, com +8 de família.'],
    ['Ás escondido', [compared(['K♥', 'Q♥'], ['K♠', 'A♦'], ['P2'])], 'Jogador 2 tem a melhor combinação', 'O Ás está acima de qualquer soma.'],
    ['7 escondido', [compared(['K♥', 'Q♥'], ['K♠', '7♦'], ['P2'])], 'Jogador 2 tem a melhor combinação', 'O 7 está acima de qualquer soma de cartas normais.'],
  ])('%s', (_, events, title, detail) => {
    expect(narrate(events, speaker)).toEqual({ title, detail });
  });

  it('uma guerra sem vencedor não fica por explicar', () => {
    const news = narrate(
      [
        { type: 'WAR_UNRESOLVED', contenders: ['P2', 'P3'], pot: 8 },
        { type: 'PLAYERS_ELIMINATED', players: ['P2', 'P3'], place: 3 },
      ],
      speaker,
    );
    expect(news?.detail).toContain('8 cartas acumulam para a próxima ronda');
    expect(news?.detail).toContain('3.º lugar partilhado');
  });

  it('o fim da fase dos pares não esconde quem ficou com as últimas cartas', () => {
    const rest = ['K♥', '2♠', '9♦', '4♣'].map(card);
    const ended: GuerraEvent = { type: 'PAIR_PHASE_ENDED' };
    expect(narrate([{ type: 'AGREEMENT_ACCEPTED', recipient: 'P2', cards: rest }, ended], speaker)).toEqual({
      title: 'Acordo aceite por todos',
      detail: 'Jogador 2 recebe 4 cartas. Segue-se a GUERRA!',
    });
    expect(narrate([{ type: 'LEFTOVERS_COLLECTED', playerId: 'P3', cards: rest }, ended], speaker)).toEqual({
      title: 'Jogador 3 recolhe as sobras',
      detail: '4 cartas para o arsenal. Segue-se a GUERRA!',
    });
    expect(narrate([ended], speaker)?.title).toBe('Acabaram os pares');
  });
});
