import { describe, expect, it } from 'vitest';
import { Arsenal } from '../src/games/guerra/engine/arsenal.ts';
import * as publicApi from '../src/games/guerra/engine/index.ts';
import { drain, ids, pairGame, warGame } from './helpers.ts';

describe('17.3 Arsenais', () => {
  it('a primeira carta conquistada fica no fundo e as novas entram no topo', () => {
    const arsenal = new Arsenal();
    arsenal.addToTop(ids('5♥ K♥'));
    arsenal.addToTop(ids('2♠'));
    expect(drain(arsenal)).toEqual(ids('5♥ K♥ 2♠'));
  });

  it('a retirada normal é sempre pelo fundo', () => {
    const arsenal = new Arsenal(ids('5♥ K♥ 2♠'));
    expect(arsenal.drawOldest()).toBe('hearts-5');
    arsenal.addToTop(ids('A♦'));
    expect(arsenal.drawOldest()).toBe('hearts-K');
  });

  it('a exigência tira só das pontas', () => {
    const arsenal = new Arsenal(ids('5♥ K♥ 2♠ A♦'));
    expect(arsenal.takeFromTop()).toBe('diamonds-A');
    expect(arsenal.takeFromBottom()).toBe('hearts-5');
    expect(drain(arsenal)).toEqual(ids('K♥ 2♠'));
  });

  it('não expõe nenhuma forma de espreitar, reordenar ou tirar do meio', () => {
    const arsenal = new Arsenal(ids('5♥ K♥ 2♠'));
    expect(Object.getOwnPropertyNames(Arsenal.prototype).sort()).toEqual(
      ['addToTop', 'clone', 'constructor', 'drawOldest', 'size', 'takeFromBottom', 'takeFromTop'].sort(),
    );
    expect(Object.keys(arsenal)).toEqual([]);
    expect(JSON.stringify(arsenal)).toBe('{}');
  });

  it('mexer na lista usada para criar o arsenal não o altera', () => {
    const cards = ids('5♥ K♥');
    const arsenal = new Arsenal(cards);
    cards.reverse();
    expect(arsenal.drawOldest()).toBe('hearts-5');
  });

  it('a leitura interna das pilhas não faz parte da API pública do motor', () => {
    expect(publicApi).not.toHaveProperty('auditArsenal');
    expect(publicApi).not.toHaveProperty('Arsenal');
    expect(publicApi).not.toHaveProperty('GuerraEngine');
  });

  it('os pares entram pela ordem de conquista e saem pela mesma ordem na GUERRA!', () => {
    const game = pairGame('5♥ K♥ 2♠ 9♠ 3♥ 4♠ K♣ 7♦', { P1: '', P2: '' }, 'P2');
    game.pick('P1', 1, 0);
    game.advance();
    game.pick('P1', 2, 3);
    game.advance();
    game.do({ type: 'COLLECT_LEFTOVERS', playerId: 'P1' });
    game.advance();
    game.do({ type: 'PLAY_OLDEST', playerId: 'P1' });
    expect(game.last('CARD_PLAYED')?.card.id).toBe('hearts-K');
  });

  it('as cartas ganhas numa ronda só voltam a sair depois das que já lá estavam', () => {
    const game = warGame({ P1: 'K♥ 2♣ 3♣', P2: '4♠ 5♠ 6♠' }, 'P2');
    game.playRound();
    game.advance();
    const order: string[] = [];
    // P1 perde as rondas seguintes, por isso o arsenal dele só esvazia.
    while (game.view.phase === 'WAR_ROUND' && order.length < 4) {
      game.playRound();
      order.push(game.view.round!.plays.find(({ playerId }) => playerId === 'P1')!.card!.id);
      game.advance();
    }
    expect(order).toEqual(ids('2♣ 3♣ K♥ 4♠'));
  });
});
