import { describe, expect, it } from 'vitest';
import { cardById } from '../src/games/guerra/engine/cards.ts';
import { compareCombinations, evaluateCombination } from '../src/games/guerra/engine/ranking.ts';
import { id, warGame } from './helpers.ts';

function combo(text: string) {
  const [visible, hidden] = text.split(' + ');
  return evaluateCombination(cardById(id(visible!)), hidden ? cardById(id(hidden)) : null);
}

function winner(a: string, b: string): 'a' | 'b' | 'empate' {
  const result = compareCombinations(combo(a), combo(b));
  return result > 0 ? 'a' : result < 0 ? 'b' : 'empate';
}

describe('10. Pontuação do ritual', () => {
  it.each([
    ['5♥ + 6♥', 19],
    ['5♥ + 2♥', 15],
    ['5♥ + K♣', 18],
    ['5♠ + 8♦', 13],
    ['J♦ + Q♦', 31],
  ])('%s = %i', (cards, points) => {
    expect(combo(cards).points).toBe(points);
  });

  it('o bónus é +8 em qualquer família e zero entre famílias diferentes', () => {
    for (const suit of '♥♦♣♠') expect(combo(`2${suit} + 3${suit}`).familyBonus).toBe(8);
    expect(combo('2♥ + 3♦').familyBonus).toBe(0);
  });

  it('o bónus ajuda mas não garante: 19 vence 18, 15 perde contra 18', () => {
    expect(winner('5♥ + 6♥', '5♠ + K♣')).toBe('a');
    expect(winner('5♥ + 2♥', '5♠ + K♣')).toBe('b');
  });
});

describe('10.4 Ás e 7 nas combinações', () => {
  it('nenhuma soma ultrapassa um 7 nem um Ás', () => {
    expect(winner('Q♦ + 7♠', 'Q♥ + K♥')).toBe('a');
    expect(winner('2♦ + A♠', 'Q♥ + K♥')).toBe('a');
  });

  it('Ás vence 7, mesmo com bónus ou com dois 7', () => {
    expect(winner('2♦ + A♠', 'K♥ + 7♥')).toBe('a');
    expect(winner('2♦ + A♠', '7♥ + 7♣')).toBe('a');
  });

  it('Ás contra Ás anulam-se: A♥+5♥ (5+8=13) vence A♠+Q♦ (12)', () => {
    expect(combo('A♥ + 5♥').points).toBe(13);
    expect(combo('A♠ + Q♦').points).toBe(12);
    expect(winner('A♥ + 5♥', 'A♠ + Q♦')).toBe('a');
  });

  it('7 contra 7 segue a mesma regra', () => {
    expect(winner('7♥ + 5♥', '7♠ + Q♦')).toBe('a');
    expect(winner('7♥ + 3♥', '7♠ + Q♦')).toBe('b');
  });

  it('com o Ás anulado, um 7 ao lado continua acima de qualquer soma', () => {
    expect(winner('A♥ + 7♠', 'A♦ + K♦')).toBe('a');
    expect(winner('A♥ + A♠', 'A♦ + 7♦')).toBe('a');
  });

  it('se tudo se anula é empate', () => {
    expect(winner('A♥ + 5♠', 'A♦ + 5♣')).toBe('empate');
    expect(winner('7♥ + 7♠', '7♦ + 7♣')).toBe('empate');
  });
});

/** P1 e P2 empatam com 9 e entram em guerra. Cada par é "escondida visível". */
function war(p1: string, p2: string, extra = '') {
  const game = warGame({ P1: `9♥ ${p1}`, P2: `9♣ ${p2}`, P3: `4♠ ${extra}` }, 'P3');
  game.playRound();
  game.advance();
  return game;
}

describe('17.5 Ritual', () => {
  it('a primeira carta a sair é a escondida, a segunda é a visível', () => {
    const game = war('2♥ K♥ 3♥', '2♣ 3♣ 5♣');
    game.placeRitual();
    expect(game.view.war!.rituals[0]!.plays[0]).toMatchObject({ visible: { id: 'hearts-K' }, hidden: 'face-down' });
  });

  it('carta visível superior vence e as escondidas nunca se mostram', () => {
    const game = war('2♥ K♥ 3♥', '2♣ 3♣ 5♣');
    game.placeRitual();
    game.advance();
    expect(game.view.war!.winner).toBe('P1');
    expect(game.last('WAR_WON')).toMatchObject({ by: 'visible', stages: 1 });
    expect(game.events.some((event) => event.type === 'HIDDEN_REVEALED')).toBe(false);
    expect(game.view.war!.rituals[0]!.plays.map((play) => play.hidden)).toEqual(['face-down', 'face-down']);
    expect(game.last('PRIZE_COLLECTED')!.cards.filter((card) => card === null)).toHaveLength(2);
  });

  it('visíveis empatadas: revelam-se as escondidas e decide a soma com o bónus', () => {
    const game = war('6♥ 5♥ 3♥', 'K♣ 5♠ 3♣');
    game.placeRitual();
    expect(game.view.war!.rituals[0]!.plays[0]!.hidden).toBe('face-down');
    game.advance();
    expect(game.view.phase).toBe('WAR_REVEAL');
    expect(game.view.war!.rituals[0]!.plays.map((play) => play.combination!.points)).toEqual([19, 18]);
    game.advance();
    expect(game.last('WAR_WON')).toMatchObject({ playerId: 'P1', by: 'combination' });
  });

  it('visíveis comparam-se pela hierarquia: 7 visível vence K visível', () => {
    const game = war('2♥ 7♥ 3♥', '2♣ K♣ 5♣');
    game.placeRitual();
    game.advance();
    expect(game.view.war!.winner).toBe('P1');
  });

  it('guerra tripla: quem mostra menos fica fora e a sua escondida continua secreta', () => {
    const game = warGame(
      { P1: '9♥ 2♠ K♥ 4♥ 4♦', P2: '9♣ 3♠ K♣ 4♣ 5♦', P3: '9♠ Q♦ 5♥ 6♥ 6♦', P4: '2♦' }, 'P4',
    );
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    const ritual = game.view.war!.rituals[0]!;
    expect(ritual.plays.map((play) => [play.playerId, play.hidden === 'face-down', play.combination?.points ?? null]))
      .toEqual([['P1', false, 15], ['P2', false, 16], ['P3', true, null]]);
    game.advance();
    expect(game.view.war!.winner).toBe('P2');
    // Perdeu na carta visível, mas guerreou: pode ser-lhe exigido.
    expect(game.view.war!.pendingDemands).toEqual(['P1', 'P3']);
  });
});

describe('11. Prolongamento', () => {
  it('novo empate continua a mesma guerra e o vencedor leva tudo', () => {
    const game = war('6♠ 5♥ 2♥ K♥ 3♥', '6♦ 5♣ 2♣ 3♣ 8♣');
    const round = game.view.round!.number;
    game.placeRitual();
    game.advance();
    expect(game.view.war!.rituals[0]!.leaders).toEqual(['P1', 'P2']);
    game.advance();
    expect(game.view).toMatchObject({ phase: 'WAR_EXTENSION', round: { number: round } });
    expect(game.view.war!.rituals.map(({ stage }) => stage)).toEqual([1, 2]);
    game.placeRitual();
    game.advance();
    expect(game.last('WAR_WON')).toMatchObject({ playerId: 'P1', stages: 2 });
    // 3 da ronda + 4 do ritual + 4 do prolongamento
    expect(game.last('PRIZE_COLLECTED')!.cards).toHaveLength(11);
    expect(game.events.filter((event) => event.type === 'WAR_STARTED')).toHaveLength(1);
  });

  it('só continuam os que ainda estão empatados', () => {
    const game = warGame(
      { P1: '9♥ 6♠ 5♥ 2♥ K♥', P2: '9♣ 6♦ 5♣ 2♣ 3♣', P3: '9♠ 2♦ 5♠ 8♥ A♥', P4: '4♦' }, 'P4',
    );
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    game.advance();
    expect(game.view.war!.rituals[1]!.plays.map(({ playerId }) => playerId)).toEqual(['P1', 'P2']);
    game.refuses({ type: 'PLACE_RITUAL', playerId: 'P3' }, 'NOT_PARTICIPATING');
  });
});

describe('12. Poucas cartas durante a guerra', () => {
  it('com uma só carta participa, com ela à vista, e pode vencer', () => {
    const game = war('K♥', '2♣ 3♣ 5♣');
    game.do({ type: 'PLACE_RITUAL', playerId: 'P1' });
    expect(game.view.war!.rituals[0]!.plays[0]).toMatchObject({ visible: { id: 'hearts-K' }, hidden: 'none' });
    game.placeRitual();
    game.advance();
    expect(game.view.war!.winner).toBe('P1');
  });

  it('com uma só carta e empate visível, conta só o valor dessa carta', () => {
    const game = war('K♥', '2♣ K♣ 5♣');
    game.placeRitual();
    game.advance();
    expect(game.view.war!.rituals[0]!.plays.map((play) => play.combination!.points)).toEqual([13, 23]);
    game.advance();
    expect(game.view.war!.winner).toBe('P2');
  });

  it('sem cartas para o ritual perde o confronto, sem se inventarem cartas', () => {
    const game = war('', '2♣ 3♣ 5♣');
    expect(game.view.phase).toBe('WAR_REWARD');
    expect(game.last('WAR_WON')).toMatchObject({ playerId: 'P2', by: 'exhaustion', stages: 0 });
    expect(game.size('P2')).toBe(6);
    game.advance();
    expect(game.last('PLAYERS_ELIMINATED')).toMatchObject({ players: ['P1'], place: 3 });
  });

  it('sem cartas para o prolongamento perde o confronto', () => {
    const game = war('6♠ 5♥', '6♦ 5♣ 2♣');
    game.placeRitual();
    game.advance();
    game.advance();
    expect(game.last('CONTENDER_EXHAUSTED')).toMatchObject({ playerId: 'P1', stage: 2 });
    expect(game.last('WAR_WON')).toMatchObject({ playerId: 'P2', by: 'exhaustion' });
    expect(game.size('P2')).toBe(8);
  });

  it('A e B podem mesmo ficar os dois a zero e empatados: o prémio acumula para a ronda seguinte', () => {
    // Cada um tem 3 cartas: 9, depois 6 escondido e 5 visível. 11 contra 11, sem família.
    const game = warGame({ P1: '9♥ 6♠ 5♥', P2: '9♣ 6♦ 5♣', P3: '4♠ K♠', P4: '4♦ 2♦' }, 'P4');
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    game.advance();
    expect(game.last('WAR_UNRESOLVED')).toEqual({ type: 'WAR_UNRESOLVED', contenders: ['P1', 'P2'], pot: 8 });
    expect(game.last('PLAYERS_ELIMINATED')).toMatchObject({ players: ['P1', 'P2'], place: 3 });
    expect(game.view.potSize).toBe(8);
    game.advance();
    game.playRound();
    game.advance();
    expect(game.last('PRIZE_COLLECTED')).toMatchObject({ playerId: 'P3' });
    expect(game.size('P3')).toBe(10);
    expect(game.view.potSize).toBe(0);
  });
});
