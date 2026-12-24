import { describe, expect, it } from 'vitest';
import { rankStrength } from '../src/games/guerra/engine/ranking.ts';
import type { Rank } from '../src/games/guerra/engine/cards.ts';
import { ids, warGame } from './helpers.ts';

describe('7.2 Hierarquia', () => {
  it('Ás > 7 > K > Q > J > 10 > 9 > 8 > 6 > 5 > 4 > 3 > 2', () => {
    const order: Rank[] = ['A', '7', 'K', 'Q', 'J', '10', '9', '8', '6', '5', '4', '3', '2'];
    const sorted = [...order].sort().sort((a, b) => rankStrength(b) - rankStrength(a));
    expect(sorted).toEqual(order);
  });
});

describe('17.4 GUERRA!', () => {
  it('a maior carta vence e leva todas as cartas da ronda para o topo', () => {
    const game = warGame({ P1: '5♥ 2♥', P2: 'K♣ 3♥', P3: '9♠ 4♥', P4: '3♦' }, 'P4');
    game.playRound();
    expect(game.view.round!.outcome).toMatchObject({ kind: 'win', winner: 'P2' });
    game.advance();
    expect(game.size('P2')).toBe(5);
    expect(game.last('PRIZE_COLLECTED')?.cards.map((card) => card!.id)).toEqual(ids('K♣ 9♠ 3♦ 5♥'));
  });

  it('Ás vence 7, e 7 vence K', () => {
    const first = warGame({ P1: '7♥ 2♥', P2: 'A♣ 3♥', P3: 'K♠' }, 'P3');
    first.playRound();
    expect(first.view.round!.outcome).toMatchObject({ winner: 'P2' });
    const second = warGame({ P1: '7♥ 2♥', P2: 'Q♣ 3♥', P3: 'K♠' }, 'P3');
    second.playRound();
    expect(second.view.round!.outcome).toMatchObject({ winner: 'P1' });
  });

  it.each([
    ['5, 5, K, 3: vence K', { P1: '5♥ 2♥', P2: '5♣ 2♣', P3: 'K♠ 2♠', P4: '3♦' }, 'P3'],
    ['A, 10, 10, 7: vence A', { P1: 'A♥ 2♥', P2: '10♣ 2♣', P3: '10♠ 2♠', P4: '7♦' }, 'P1'],
  ])('empate abaixo da maior carta não é guerra. %s', (_, arsenals, winner) => {
    const game = warGame(arsenals, 'P4');
    game.playRound();
    expect(game.view.round!.outcome).toMatchObject({ kind: 'win', winner });
    game.advance();
    expect(game.events.some((event) => event.type === 'WAR_STARTED')).toBe(false);
  });

  it.each([
    ['dois', { P1: '7♥ 2♥ 3♥', P2: '7♣ 2♣ 3♣', P3: 'K♠ 2♠', P4: '3♦' }, ['P1', 'P2']],
    ['três', { P1: 'K♥ 2♥ 3♥', P2: 'K♣ 2♣ 3♣', P3: 'K♠ 2♠ 3♠', P4: '9♦' }, ['P1', 'P2', 'P3']],
    ['quatro', { P1: 'A♥ 2♥ 3♥', P2: 'A♣ 2♣ 3♣', P3: 'A♠ 2♠ 3♠', P4: 'A♦ 2♦ 3♦' }, ['P1', 'P2', 'P3', 'P4']],
  ])('empate na maior carta: guerra entre %s jogadores', (_, arsenals, contenders) => {
    const game = warGame(arsenals, 'P4');
    game.playRound();
    expect(game.view.round!.outcome).toMatchObject({ kind: 'war', contenders });
    game.advance();
    expect(game.view.phase).toBe('WAR_RITUAL');
    expect(game.view.war!.participants.map(({ playerId }) => playerId)).toEqual(contenders);
  });

  it('quem não está empatado não entra no ritual, mas a sua carta faz parte do prémio', () => {
    const game = warGame({ P1: '9♥ 2♥ K♥ 4♥ 4♠', P2: '9♣ 2♣ 3♣ 4♣ 5♣', P3: '3♠ 2♠', P4: '4♦' }, 'P4');
    game.playRound();
    game.advance();
    game.refuses({ type: 'PLACE_RITUAL', playerId: 'P3' }, 'NOT_PARTICIPATING');
    game.placeRitual();
    game.advance();
    // 4 da ronda + 4 do ritual + 2 que já tinha
    expect(game.size('P1')).toBe(10);
    expect(game.last('PRIZE_COLLECTED')?.cards.filter(Boolean).map((card) => card!.id)).toEqual(
      expect.arrayContaining(ids('9♥ 9♣ 3♠ 4♦')),
    );
  });
});

describe('13.1 Exigência do vencedor', () => {
  /** P1 vence a guerra contra P2 pela carta visível. P2 fica com 6♣ 8♣ 10♣ J♣ (fundo -> topo). */
  function wonWar(loserPile = '6♣ 8♣ 10♣ J♣') {
    const game = warGame({ P1: '9♥ 2♥ K♥', P2: `9♣ 2♣ 3♣ ${loserPile}`, P3: '3♠' }, 'P3');
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    expect(game.view.phase).toBe('WAR_REWARD');
    return game;
  }

  it.each([
    ['top-top', '6♣ 8♣'],
    ['bottom-bottom', '10♣ J♣'],
    ['top-bottom', '8♣ 10♣'],
  ] as const)('%s deixa o adversário com %s', (choice, remaining) => {
    const game = wonWar();
    game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice });
    game.advance();
    const left: string[] = [];
    for (let i = 0; i < 2; i++) {
      game.do({ type: 'PLAY_OLDEST', playerId: 'P2' });
      left.push(game.last('CARD_PLAYED')!.card.id);
      game.playRound();
      game.advance();
    }
    expect(left).toEqual(ids(remaining));
  });

  it('só atinge adversários da guerra, uma vez, e só pela mão do vencedor', () => {
    const game = wonWar();
    game.refuses({ type: 'DEMAND', playerId: 'P1', opponentId: 'P3', choice: 'top-top' }, 'NOT_WAR_OPPONENT');
    game.refuses({ type: 'DEMAND', playerId: 'P2', opponentId: 'P1', choice: 'top-top' }, 'NOT_WAR_WINNER');
    game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-top' });
    game.refuses({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-top' }, 'NOT_WAR_OPPONENT');
  });

  it('a ronda seguinte não começa com exigências por resolver', () => {
    wonWar().refuses({ type: 'ADVANCE' }, 'CARDS_UNRESOLVED');
  });

  it('as cartas exigidas passam sem ninguém as ver', () => {
    const game = wonWar();
    const [event] = game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-top' });
    expect(event).toEqual({
      type: 'CARDS_DEMANDED', playerId: 'P1', opponentId: 'P2', choice: 'top-top', taken: ['top', 'top'],
    });
  });

  it('com uma só carta o adversário entrega essa e é eliminado', () => {
    const game = wonWar('6♣');
    game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-bottom' });
    expect(game.last('CARDS_DEMANDED')?.taken).toEqual(['top']);
    game.advance();
    expect(game.last('PLAYERS_ELIMINATED')).toMatchObject({ players: ['P2'], place: 3 });
  });

  it('o direito pode não ser usado', () => {
    const game = wonWar();
    game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'waive' });
    expect(game.size('P2')).toBe(4);
    game.advance();
    expect(game.view.phase).toBe('WAR_ROUND');
  });

  it('é uma vez por guerra, mesmo com prolongamentos', () => {
    // Ritual: 5+6 contra 5+6 sem família (empate). Prolongamento: K contra 3.
    const game = warGame(
      { P1: '9♥ 6♠ 5♥ 2♥ K♥', P2: '9♣ 6♦ 5♣ 2♣ 3♣ 8♣ 10♣ J♣ Q♣', P3: '3♠' }, 'P3',
    );
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    game.advance();
    expect(game.view.phase).toBe('WAR_EXTENSION');
    game.placeRitual();
    game.advance();
    expect(game.view.war!.pendingDemands).toEqual(['P2']);
    game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-top' });
    expect(game.view.war!.pendingDemands).toEqual([]);
    expect(game.size('P2')).toBe(2);
  });
});
