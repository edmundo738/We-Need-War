import { describe, expect, it } from 'vitest';
import { pairGame } from './helpers.ts';

/** Mesa de 10 cartas: acima do limite de 8, por isso falhar só passa a vez. */
const TEN = '5♥ K♥ 5♠ 2♠ K♣ 9♣ 7♦ A♦ 7♠ 3♥';

describe('17.2 Fase de pares', () => {
  it('duas cartas da mesma família com valores diferentes formam par', () => {
    const game = pairGame(TEN, { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 1);
    expect(game.view.phase).toBe('PAIR_MATCH_FOUND');
    game.advance();
    expect(game.size('P1')).toBe(2);
    expect(game.view.table[0]).toEqual({ state: 'empty' });
    expect(game.view.cardsOnTable).toBe(8);
  });

  it.each([
    ['5♥ + 5♠', 0, 2],
    ['K♥ + K♣', 1, 4],
    ['7♦ + 7♠', 6, 8],
  ])('mesmo valor com famílias diferentes não é par: %s', (_, first, second) => {
    const game = pairGame(TEN, { P1: '', P2: '' }, 'P2');
    game.pick('P1', first, second);
    expect(game.view.phase).toBe('PAIR_MISS');
  });

  it('depois de um par o mesmo jogador continua', () => {
    const game = pairGame(TEN, { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 1);
    game.advance();
    expect(game.view.turn).toMatchObject({ playerId: 'P1', selected: [] });
    game.pick('P1', 2, 3);
    game.advance();
    expect(game.size('P1')).toBe(4);
  });

  it('depois de falhar a vez passa e as cartas ficam à vista', () => {
    const game = pairGame(TEN, { P1: '', P2: '', P3: '' }, 'P3');
    game.pick('P1', 0, 2);
    game.advance();
    expect(game.view.turn?.playerId).toBe('P2');
    expect(game.view.table[0]).toMatchObject({ state: 'up', card: { id: 'hearts-5' } });
    expect(game.view.table[2]).toMatchObject({ state: 'up', card: { id: 'spades-5' } });
    expect(game.size('P1')).toBe(0);
  });

  it('a vez dá a volta à mesa', () => {
    const game = pairGame(TEN, { P1: '', P2: '', P3: '' }, 'P3', 2);
    expect(game.view.turn?.playerId).toBe('P3');
    game.pick('P3', 0, 2);
    game.advance();
    expect(game.view.turn?.playerId).toBe('P1');
  });

  it('o jogador seguinte pode usar uma carta já revelada', () => {
    const game = pairGame(TEN, { P1: '', P2: '' }, 'P1');
    game.pick('P1', 0, 2);
    game.advance();
    game.pick('P2', 1, 0);
    expect(game.view.phase).toBe('PAIR_MATCH_FOUND');
    game.advance();
    expect(game.size('P2')).toBe(2);
  });

  it('uma carta revelada nunca volta a ficar tapada', () => {
    const game = pairGame(TEN, { P1: '', P2: '' }, 'P2');
    const seen = new Set<number>();
    for (const [player, a, b] of [['P1', 0, 2], ['P2', 4, 6]] as const) {
      game.pick(player, a, b);
      seen.add(a).add(b);
      for (const slot of seen) expect(game.view.table[slot]!.state).toBe('up');
      game.advance();
      for (const slot of seen) expect(game.view.table[slot]!.state).toBe('up');
    }
  });

  it('uma carta já visível pode ser trocada; uma acabada de virar não', () => {
    const game = pairGame('5♥* K♥ 5♠* 2♠ K♣ 9♣ 7♦ A♦ 7♠ 3♥', { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 2);
    expect(game.view.turn?.selected).toEqual([2]);
    game.pick('P1', 2);
    expect(game.view.turn?.selected).toEqual([]);
    game.pick('P1', 1);
    game.refuses({ type: 'PICK_CARD', playerId: 'P1', slot: 1 }, 'ATTEMPT_IN_PROGRESS');
  });

  it('não deixa passar a vez de propósito com duas cartas que já se vê que não são par', () => {
    const game = pairGame('5♥ K♥ 5♠* 2♠ K♣ 9♣ 7♦ A♦ 7♠ 3♥', { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0);
    game.refuses({ type: 'PICK_CARD', playerId: 'P1', slot: 2 }, 'KNOWN_MISMATCH');
  });
});

describe('17.2 LEVA QUEM PUDER', () => {
  const EIGHT = '5♥ K♥ 5♠ 2♠ K♣ 9♣ 7♦ A♦';

  it('ter 8 cartas na mesa não chega: quem acerta continua a jogar', () => {
    const game = pairGame(EIGHT, { P1: '', P2: '' }, 'P2');
    expect(game.view.phase).toBe('PAIR_TURN');
    game.pick('P1', 0, 1);
    game.advance();
    expect(game.view).toMatchObject({ phase: 'PAIR_TURN', cardsOnTable: 6, turn: { playerId: 'P1' } });
  });

  it('falhar com 8 cartas abre a recolha', () => {
    const game = pairGame(EIGHT, { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 2);
    game.advance();
    expect(game.view.phase).toBe('TAKE_WHAT_YOU_CAN');
    expect(game.last('RUSH_STARTED')).toMatchObject({ reason: 'miss', count: 8 });
  });

  it('falhar com 10 cartas não abre a recolha', () => {
    const game = pairGame(TEN, { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 2);
    game.advance();
    expect(game.view.phase).toBe('PAIR_TURN');
  });

  it('todos podem recolher, sem pares e sem ordem, até a mesa ficar vazia', () => {
    const game = pairGame(EIGHT, { P1: '', P2: '', P3: '' }, 'P3');
    game.pick('P1', 0, 2);
    game.advance();
    const before = game.size('P3');
    const grabs = [['P2', 7], ['P2', 0], ['P1', 3], ['P3', 1], ['P2', 2], ['P1', 6], ['P3', 5], ['P2', 4]] as const;
    for (const [playerId, slot] of grabs) game.do({ type: 'GRAB_CARD', playerId, slot });
    expect(game.view.phase).toBe('PHASE_TRANSITION');
    expect([game.size('P1'), game.size('P2'), game.size('P3') - before]).toEqual([2, 4, 2]);
  });

  it('dois jogadores na mesma carta: só o primeiro a leva', () => {
    const game = pairGame(EIGHT, { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 2);
    game.advance();
    const before = game.size('P2');
    game.do({ type: 'GRAB_CARD', playerId: 'P1', slot: 7 });
    game.refuses({ type: 'GRAB_CARD', playerId: 'P2', slot: 7 }, 'CARD_ALREADY_TAKEN');
    expect([game.size('P1'), game.size('P2')]).toEqual([1, before]);
  });

  it('a identidade de uma carta apanhada virada para baixo não é divulgada', () => {
    const game = pairGame(EIGHT, { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 2);
    game.advance();
    expect(game.do({ type: 'GRAB_CARD', playerId: 'P2', slot: 7 })[0]).toMatchObject({ card: null });
    expect(game.do({ type: 'GRAB_CARD', playerId: 'P2', slot: 0 })[0]).toMatchObject({ card: { id: 'hearts-5' } });
  });
});

describe('17.2 Acordo para o mais fraco', () => {
  const EIGHT = '5♥ K♥ 5♠ 2♠ K♣ 9♣ 7♦ A♦';
  const arsenals = { P1: '2♥ 4♥', P2: '', P3: '' };
  const propose = { type: 'PROPOSE_AGREEMENT', playerId: 'P1', recipientId: 'P2' } as const;

  it('com votos de todos, incluindo quem propôs, o mais fraco recebe tudo e segue para a GUERRA!', () => {
    const game = pairGame(EIGHT, arsenals, 'P3');
    game.do(propose);
    game.do({ type: 'VOTE', playerId: 'P2', accept: true });
    game.do({ type: 'VOTE', playerId: 'P3', accept: true });
    expect(game.view.phase).toBe('AGREEMENT_PROPOSAL');
    game.do({ type: 'VOTE', playerId: 'P1', accept: true });
    expect(game.view.phase).toBe('PHASE_TRANSITION');
    expect(game.size('P2')).toBe(8);
    game.advance();
    expect(game.view.phase).toBe('WAR_ROUND');
    expect(game.view.round!.plays.map(({ playerId }) => playerId)).toContain('P2');
  });

  it.each(['P1', 'P2', 'P3'])('basta %s recusar para abrir logo a recolha', (refuser) => {
    const game = pairGame(EIGHT, arsenals, 'P3');
    game.do(propose);
    for (const playerId of ['P1', 'P2', 'P3'].filter((player) => player !== refuser)) {
      game.do({ type: 'VOTE', playerId, accept: true });
    }
    game.do({ type: 'VOTE', playerId: refuser, accept: false });
    expect(game.view).toMatchObject({ phase: 'TAKE_WHAT_YOU_CAN', cardsOnTable: 8 });
    expect(game.size('P2')).toBe(0);
  });

  it('só pode beneficiar quem tem menos cartas', () => {
    const game = pairGame(EIGHT, arsenals, 'P3');
    game.refuses({ ...propose, recipientId: 'P3' }, 'NOT_WEAKEST');
    game.refuses({ ...propose, recipientId: 'P1' }, 'NOT_WEAKEST');
  });

  it('não é possível com mais de 8 cartas, a meio de uma tentativa, nem fora da vez', () => {
    pairGame(TEN, arsenals, 'P3').refuses(propose, 'TOO_MANY_CARDS');
    const game = pairGame(EIGHT, arsenals, 'P3');
    game.refuses({ ...propose, playerId: 'P3' }, 'NOT_YOUR_TURN');
    game.pick('P1', 0);
    game.refuses(propose, 'ATTEMPT_IN_PROGRESS');
  });

  it('ninguém vota duas vezes', () => {
    const game = pairGame(EIGHT, arsenals, 'P3');
    game.do(propose);
    game.do({ type: 'VOTE', playerId: 'P3', accept: true });
    game.refuses({ type: 'VOTE', playerId: 'P3', accept: false }, 'ALREADY_VOTED');
  });
});

describe('5. Sobras e vitória imediata', () => {
  /** Um par de Copas e as quatro cartas que ficam sempre sem par. */
  const SIX = '5♥ K♥ 3♥ 2♠ K♣ 7♦';

  function reachLeftovers(rest: 'P1' | 'P2') {
    const game = pairGame(SIX, { P1: '', P2: '' }, rest);
    game.pick('P1', 0, 1);
    game.advance();
    return game;
  }

  it('quem chega às 4 sobras sem falhar pode recolhê-las', () => {
    const game = reachLeftovers('P2');
    expect(game.view).toMatchObject({ phase: 'PAIR_LEFTOVERS', cardsOnTable: 4 });
    game.refuses({ type: 'COLLECT_LEFTOVERS', playerId: 'P2' }, 'NOT_YOUR_TURN');
    game.do({ type: 'COLLECT_LEFTOVERS', playerId: 'P1' });
    expect(game.size('P1')).toBe(6);
    expect(game.view.phase).toBe('PHASE_TRANSITION');
  });

  it('não pode recolher enquanto houver pares por fazer', () => {
    const game = pairGame(SIX, { P1: '', P2: '' }, 'P2');
    game.refuses({ type: 'COLLECT_LEFTOVERS', playerId: 'P1' }, 'WRONG_PHASE');
  });

  it('em vez de recolher pode pedir votação; se falhar é LEVA QUEM PUDER', () => {
    const game = reachLeftovers('P2');
    game.do({ type: 'PROPOSE_AGREEMENT', playerId: 'P1', recipientId: 'P1' });
    game.do({ type: 'VOTE', playerId: 'P2', accept: false });
    expect(game.view).toMatchObject({ phase: 'TAKE_WHAT_YOU_CAN', cardsOnTable: 4 });
  });

  it('quem junta as 52 cartas vence logo, sem haver GUERRA!', () => {
    const game = reachLeftovers('P1');
    game.do({ type: 'COLLECT_LEFTOVERS', playerId: 'P1' });
    expect(game.size('P1')).toBe(52);
    game.advance();
    expect(game.view).toMatchObject({
      phase: 'GAME_OVER',
      round: null,
      result: { kind: 'full-deck', winners: ['P1'] },
    });
    expect(game.view.players.map(({ place }) => place)).toEqual([1, 2]);
  });

  it('com 24 pares mas uma sobra perdida não há vitória imediata', () => {
    const game = reachLeftovers('P1');
    game.do({ type: 'PROPOSE_AGREEMENT', playerId: 'P1', recipientId: 'P2' });
    game.do({ type: 'VOTE', playerId: 'P1', accept: false });
    for (const [playerId, slot] of [['P1', 2], ['P1', 3], ['P2', 4], ['P1', 5]] as const) {
      game.do({ type: 'GRAB_CARD', playerId, slot });
    }
    game.advance();
    expect(game.view.phase).toBe('WAR_ROUND');
  });
});
