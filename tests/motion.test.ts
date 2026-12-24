import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { ZULEIKA_MANNER, NAMI_MANNER } from '../src/games/guerra/cast/acting.ts';
import { approach, Spring } from '../src/games/guerra/stage/motion.ts';

/**
 * Um passo de zero segundos acontece no browser: dois pedidos de quadro podem trazer o mesmo instante.
 * Com a pressa infinita da Zuleika, `1 - exp(-0 × Infinity)` dava NaN e o rumo da cabeça ficava envenenado
 * para sempre — a cara e o tronco desapareciam até se recarregar a página. Estes casos guardam isso.
 */
describe('approach', () => {
  it('um passo nulo não anda, nem com pressa infinita', () => {
    for (const rate of [0, 1.5, 24, 62, Infinity]) {
      const step = approach(0, rate);
      assert.equal(step, 0);
      assert.ok(Number.isFinite(step), `pressa ${rate}`);
    }
  });

  it('um passo para trás ou inválido também não anda', () => {
    assert.equal(approach(-0.016, 60), 0);
    assert.equal(approach(-0.016, Infinity), 0);
    assert.equal(approach(NaN, 60), 0);
    assert.equal(approach(0.016, NaN), 0);
  });

  it('com pressa infinita chega no primeiro passo positivo', () => {
    assert.equal(approach(1e-9, Infinity), 1);
    assert.equal(approach(0.016, Infinity), 1);
  });

  it('fica sempre entre 0 e 1 e cresce com o passo', () => {
    let before = -1;
    for (const dt of [1e-6, 0.001, 0.008, 0.016, 0.033, 0.05, 0.5, 10]) {
      const step = approach(dt, 30);
      assert.ok(step >= 0 && step <= 1, `passo ${dt}`);
      assert.ok(step >= before, `passo ${dt} tem de andar para a frente`);
      before = step;
    }
    assert.ok(approach(10, 30) > 0.999);
  });

  it('as pressas que as personagens usam dão números válidos', () => {
    for (const manner of [ZULEIKA_MANNER, NAMI_MANNER]) {
      for (const dt of [0, 1e-9, 0.016, 0.05]) {
        const step = approach(dt, manner.heed);
        assert.ok(Number.isFinite(step) && step >= 0 && step <= 1, `pressa ${manner.heed}`);
      }
    }
  });
});

describe('Spring', () => {
  it('um passo nulo não estraga a mola', () => {
    const spring = new Spring(0, 62, 14);
    spring.kick(4);
    const value = spring.update(0);
    assert.ok(Number.isFinite(value));
    assert.ok(Number.isFinite(spring.velocity));
    spring.update(0.016);
    assert.ok(Number.isFinite(spring.value));
  });

  it('chega ao alvo e não passa do razoável', () => {
    const spring = new Spring(0, 62, 14);
    spring.target = 1;
    for (let i = 0; i < 400; i++) {
      const value = spring.update(0.012);
      assert.ok(Number.isFinite(value));
      assert.ok(Math.abs(value) < 1.6, `passo ${i}: ${value}`);
    }
    assert.ok(Math.abs(spring.value - 1) < 0.01);
  });
});
