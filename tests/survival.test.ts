import { describe, expect, it } from 'vitest';
import { warGame } from './helpers.ts';

describe('17.6 Sobrevivência', () => {
  it('o primeiro a ficar sem cartas é o último da classificação, e assim sucessivamente', () => {
    const game = warGame({ P1: '2♥', P2: '3♥ 2♣', P3: '4♥ 3♣ 2♠', P4: 'K♥ K♣ K♠' }, 'P4');
    while (game.view.phase !== 'GAME_OVER') {
      game.playRound();
      game.advance();
      if (game.view.phase === 'ELIMINATION') game.advance();
    }
    const eliminated = game.events.flatMap((event) => (event.type === 'PLAYERS_ELIMINATED' ? [event] : []));
    expect(eliminated.map(({ players, place }) => [players, place])).toEqual([[['P1'], 4], [['P2'], 3], [['P3'], 2]]);
    expect(game.view.result).toEqual({ kind: 'survivor', winners: ['P4'] });
    expect(game.size('P4')).toBe(52);
  });

  it('quem joga a última carta e vence não é eliminado', () => {
    const game = warGame({ P1: 'A♥', P2: '3♥ 2♣', P3: '4♥' }, 'P3');
    game.playRound();
    expect(game.size('P1')).toBe(0);
    game.advance();
    expect(game.view.phase).toBe('WAR_ROUND');
    expect(game.size('P1')).toBe(3);
  });

  it('perder uma guerra não elimina quem ainda tem cartas', () => {
    const game = warGame({ P1: '9♥ 2♥ K♥', P2: '9♣ 2♣ 3♣ 4♣ 5♣ 6♣', P3: '3♠' }, 'P3');
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    game.do({ type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-top' });
    game.advance();
    expect(game.view.phase).toBe('WAR_ROUND');
    expect(game.view.players.find(({ id }) => id === 'P2')).toMatchObject({ arsenalSize: 1, place: null });
  });

  it('dois que saem na mesma ronda partilham a posição', () => {
    const game = warGame({ P1: '2♥', P2: '3♥', P3: 'K♥', P4: '4♥' }, 'P4');
    game.playRound();
    game.advance();
    expect(game.last('PLAYERS_ELIMINATED')).toMatchObject({ players: ['P1', 'P2'], place: 3 });
  });

  it('um eliminado já não joga', () => {
    const game = warGame({ P1: '2♥', P2: '3♥ 2♣', P3: 'K♥' }, 'P3');
    game.playRound();
    game.advance();
    game.advance();
    expect(game.view.round!.plays.map(({ playerId }) => playerId)).toEqual(['P2', 'P3']);
    game.refuses({ type: 'PLAY_OLDEST', playerId: 'P1' }, 'NOT_PARTICIPATING');
  });

  it('quem sai da Fase I sem cartas é eliminado antes da primeira ronda', () => {
    const game = warGame({ P1: '', P2: '3♥ 2♣', P3: 'K♥' }, 'P3');
    expect(game.view.phase).toBe('ELIMINATION');
    expect(game.last('PLAYERS_ELIMINATED')).toMatchObject({ players: ['P1'], place: 3 });
    game.advance();
    expect(game.view.round).toMatchObject({ number: 1 });
  });

  it('se só resta um jogador depois de uma guerra esgotada, o prémio fica para ele', () => {
    const game = warGame({ P1: '9♥ 6♠ 5♥', P2: '9♣ 6♦ 5♣', P3: '4♠' }, 'P3');
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    game.advance();
    game.advance();
    expect(game.view.result).toEqual({ kind: 'survivor', winners: ['P3'] });
    expect(game.size('P3')).toBe(52);
  });
});
