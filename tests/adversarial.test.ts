import { describe, expect, it } from 'vitest';
import type { Command } from '../src/games/guerra/engine/commands.ts';
import { CardLedger, IntegrityError } from '../src/games/guerra/engine/ledger.ts';
import { id, pairGame, TestGame, warGame } from './helpers.ts';

describe('17.7 Tentativas de quebrar o jogo', () => {
  it('jogar fora da vez', () => {
    const game = pairGame('5♥ K♥ 5♠ 2♠', { P1: '', P2: '' }, 'P2');
    game.refuses({ type: 'PICK_CARD', playerId: 'P2', slot: 0 }, 'NOT_YOUR_TURN');
  });

  it('jogador que não existe', () => {
    const game = pairGame('5♥ K♥ 5♠ 2♠', { P1: '', P2: '' }, 'P2');
    game.refuses({ type: 'PICK_CARD', playerId: 'P9', slot: 0 }, 'UNKNOWN_PLAYER');
  });

  it('escolher uma posição vazia ou fora da mesa', () => {
    const game = pairGame('5♥ K♥ 5♠ 2♠ 3♣ 4♣', { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 1);
    game.advance();
    for (const slot of [0, 99, -1, 1.5, Number.NaN]) {
      game.refuses({ type: 'PICK_CARD', playerId: 'P1', slot }, 'EMPTY_SLOT');
    }
  });

  it('jogar a carta da ronda duas vezes', () => {
    const game = warGame({ P1: '2♥ 3♥', P2: '4♥' }, 'P2');
    game.do({ type: 'PLAY_OLDEST', playerId: 'P1' });
    game.refuses({ type: 'PLAY_OLDEST', playerId: 'P1' }, 'ALREADY_PLAYED');
    expect(game.size('P1')).toBe(1);
  });

  it('resolver a ronda ou a guerra sem todos os participantes', () => {
    const game = warGame({ P1: '9♥ 2♥ K♥ 3♥', P2: '9♣ 2♣ 3♣' }, 'P2');
    game.do({ type: 'PLAY_OLDEST', playerId: 'P1' });
    game.refuses({ type: 'ADVANCE' }, 'CARDS_UNRESOLVED');
    game.playRound();
    game.advance();
    game.do({ type: 'PLACE_RITUAL', playerId: 'P1' });
    game.refuses({ type: 'PLACE_RITUAL', playerId: 'P1' }, 'ALREADY_PLAYED');
    game.refuses({ type: 'ADVANCE' }, 'CARDS_UNRESOLVED');
  });

  it('resolver a mesma guerra duas vezes', () => {
    const game = warGame({ P1: '9♥ 2♥ K♥', P2: '9♣ 2♣ 3♣' }, 'P2');
    game.playRound();
    game.advance();
    game.placeRitual();
    game.advance();
    const size = game.size('P1');
    game.refuses({ type: 'ADVANCE' }, 'CARDS_UNRESOLVED');
    game.refuses({ type: 'PLACE_RITUAL', playerId: 'P1' }, 'WRONG_PHASE');
    expect(game.size('P1')).toBe(size);
  });

  it('sair da recolha com cartas na mesa', () => {
    const game = pairGame('5♥ K♥ 5♠ 2♠', { P1: '', P2: '' }, 'P2');
    game.pick('P1', 0, 2);
    game.advance();
    game.refuses({ type: 'ADVANCE' }, 'CARDS_UNRESOLVED');
  });

  it('cada fase só aceita as suas ações', () => {
    const all: Command[] = [
      { type: 'START' },
      { type: 'PICK_CARD', playerId: 'P1', slot: 0 },
      { type: 'COLLECT_LEFTOVERS', playerId: 'P1' },
      { type: 'PROPOSE_AGREEMENT', playerId: 'P1', recipientId: 'P1' },
      { type: 'VOTE', playerId: 'P1', accept: true },
      { type: 'GRAB_CARD', playerId: 'P1', slot: 0 },
      { type: 'PLACE_RITUAL', playerId: 'P1' },
      { type: 'DEMAND', playerId: 'P1', opponentId: 'P2', choice: 'top-top' },
    ];
    const game = warGame({ P1: '2♥ 3♥', P2: '4♥' }, 'P2');
    for (const command of all) game.refuses(command, 'WRONG_PHASE');
  });

  it('depois do fim nada é aceite', () => {
    const game = warGame({ P1: '2♥', P2: 'K♥' }, 'P2');
    game.playRound();
    game.advance();
    game.advance();
    expect(game.view.phase).toBe('GAME_OVER');
    game.refuses({ type: 'ADVANCE' }, 'WRONG_PHASE');
    game.refuses({ type: 'PLAY_OLDEST', playerId: 'P2' }, 'WRONG_PHASE');
  });

  it('mover uma carta de onde ela não está falha sempre', () => {
    const ledger = new CardLedger();
    ledger.move(id('A♥'), { zone: 'deck' }, { zone: 'arsenal', player: 'P1' });
    expect(() => ledger.move(id('A♥'), { zone: 'deck' }, { zone: 'arsenal', player: 'P2' })).toThrow(IntegrityError);
    expect(() =>
      ledger.move(id('A♥'), { zone: 'arsenal', player: 'P2' }, { zone: 'pot' }),
    ).toThrow(IntegrityError);
  });

  it('alterar a vista ou os eventos não altera o jogo', () => {
    const game: TestGame = warGame({ P1: '2♥ 3♥', P2: '4♥' }, 'P2');
    game.do({ type: 'PLAY_OLDEST', playerId: 'P1' });
    const view = game.view as unknown as { players: { arsenalSize: number }[]; round: { plays: unknown[] } };
    view.players[0]!.arsenalSize = 99;
    view.round.plays.length = 0;
    expect(game.size('P1')).toBe(1);
    expect(game.view.round!.plays).toHaveLength(2);
  });
});
