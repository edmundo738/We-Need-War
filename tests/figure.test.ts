import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { NAMI, NAMI_MANNER, STAR, STAR_MANNER, ZULEIKA, ZULEIKA_MANNER, type Expression } from '../src/games/guerra/cast/acting.ts';
import { FIGURE_SIZE, FigureGeometry, restPose, type FigureRig, type Pose } from '../src/games/guerra/stage/figure/geometry.ts';

const load = (id: string) => JSON.parse(readFileSync(new URL(`../src/games/guerra/art/${id}/rig.json`, import.meta.url), 'utf8')) as FigureRig;
/** `edge`: contorno da cara à altura dos olhos, e quanto pode andar com a cabeça toda virada. */
const CASES = [
  { name: 'Zuleika', rig: load('zuleika'), edge: [392, 633, 20], all: ZULEIKA as Record<string, Expression>, moods: ZULEIKA_MANNER.moods },
  { name: 'Nami', rig: load('nami'), edge: [415, 609, 30], all: NAMI as Record<string, Expression>, moods: NAMI_MANNER.moods },
  { name: 'Star', rig: load('star'), edge: [380, 610, 34], all: STAR as Record<string, Expression>, moods: STAR_MANNER.moods },
] as const;

describe.each(CASES)('esqueleto: $name', ({ rig, edge: [left, right, most], all, moods }) => {
  const figure = new FigureGeometry(rig);
  const PIXEL = rig.canvas / FIGURE_SIZE;

  function posed(change: Partial<Pose>): Float32Array {
    figure.deform({ ...restPose(), ...change });
    return figure.position.slice();
  }

  /** Vértices de uma peça, já em pixels da pintura. */
  function points(position: Float32Array, name: string): [number, number][] {
    const { start, count } = figure.part(name);
    return Array.from({ length: count }, (_, i) => [
      position[(start + i) * 3]! * PIXEL + rig.axis,
      rig.table - position[(start + i) * 3 + 1]! * PIXEL,
    ]);
  }

  function acted(expression: Expression): Partial<Pose> {
    const { arm, breath: _, lookX, lookY, ...rest } = expression;
    const arms = restPose().arm;
    arms.forEach((state, i) => (state.alpha = i === arm ? 1 : 0));
    return { ...rest, gazeX: lookX, gazeY: lookY, arm: arms };
  }

  /** Pares de triângulos dobrados sobre si próprios: na pintura virariam manchas ou buracos. */
  function folded(position: Float32Array): string[] {
    const bad = new Set<string>();
    for (const part of figure.parts) {
      const p = points(position, part.name);
      if (figure.extra[part.start * 4 + 2] === 0) continue;
      const cols = part.cols + 1;
      const flip = part.mirror ? -1 : 1;
      for (let r = 0; r < part.rows; r++) {
        for (let c = 0; c < part.cols; c++) {
          const a = p[r * cols + c]!;
          const b = p[r * cols + c + 1]!;
          const d = p[(r + 1) * cols + c]!;
          const area = ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) * flip;
          if (area < -0.05) bad.add(part.name);
        }
      }
    }
    return [...bad];
  }

  it('em repouso, cada folha fica exatamente onde foi pintada', () => {
    const position = posed({});
    for (const name of ['face', 'cap', 'body', 'jackL', 'foreL', 'cuffL']) {
      const { start } = figure.part(name);
      points(position, name).forEach(([x, y], i) => {
        assert.ok(Math.abs(x - figure.rest[(start + i) * 2]!) < 0.01, `${name} em x`);
        assert.ok(Math.abs(y - figure.rest[(start + i) * 2 + 1]!) < 0.01, `${name} em y`);
      });
    }
  });

  it('o rosto roda e a silhueta fica: o nariz anda muito, o contorno pouco', () => {
    const still = points(posed({}), 'face');
    const turned = points(posed({ yaw: 1 }), 'face');
    const shift = (x: number, y: number) => {
      const near = still.map(([px, py], i) => [Math.hypot(px - x, py - y), i] as const).sort((a, b) => a[0] - b[0])[0]![1];
      return turned[near]![0] - still[near]![0];
    };
    const nose = shift(512, 322);
    assert.ok(nose > 35, `nariz ${nose}`);
    // A cara da Nami é mais estreita do que a cabeça: o contorno fica mais à frente e anda um pouco mais.
    assert.ok(shift(left, 250) < most && shift(right, 250) < most);
    assert.ok(shift(left, 250) > 0, 'a cabeça acompanha');
  });

  it('nenhuma peça se dobra, em nenhuma expressão, com a cabeça em qualquer extremo', () => {
    for (const [name, expression] of Object.entries(all)) {
      for (const yaw of [-1, 0, 1]) {
        for (const pitch of [-1, 1]) {
          const position = posed({ ...acted(expression), yaw, pitch, roll: 0.2 * yaw, tip: 26 * yaw, whip: -11 * yaw, curtain: 16 * yaw, breath: 2 });
          assert.deepEqual(folded(position), [], `${name}, yaw ${yaw}, pitch ${pitch}`);
        }
      }
    }
  });

  it('não produz valores impossíveis nos extremos', () => {
    const position = posed({ yaw: 1, pitch: -1, roll: -0.2, lidL: 0, lidR: 1.9, open: 1, wide: 1, cornerL: -9, cornerR: 9, squash: 0.05, forward: 1, liftL: 0.24, tap: 1, beat: 2 });
    assert.ok(position.every(Number.isFinite) && figure.extra.every(Number.isFinite));
  });

  it('o olho fecha por completo e a íris nunca sai da abertura', () => {
    const height = (lid: number, side: string) => {
      const p = points(posed({ lidL: lid, lidR: lid }), `eye${side}`);
      const cols = 17;
      return Math.max(...Array.from({ length: cols }, (_, c) => p[cols * 3 + c]![1] - p[c]![1]));
    };
    for (const side of ['L', 'R']) {
      assert.ok(height(0, side) < 1.6, `fechado: ${height(0, side)}`);
      assert.ok(height(1, side) > 15 && height(1.7, side) > height(1, side) + 3);
    }
  });

  it('os dois olhos olham para o mesmo lado', () => {
    const centre = (gazeX: number, side: string) => {
      const p = points(posed({ gazeX }), `eye${side}`);
      const { start, count } = figure.part(`eye${side}`);
      let best = Infinity;
      let x = 0;
      for (let i = 0; i < count; i++) {
        const d = Math.hypot(figure.extra[(start + i) * 4]!, figure.extra[(start + i) * 4 + 1]!);
        if (d < best) [best, x] = [d, p[i]![0]];
      }
      return x;
    };
    for (const side of ['L', 'R']) assert.ok(centre(1, side) > centre(-1, side) + 8, side);
  });

  it('só um braço direito está à vista em cada pose', () => {
    for (const expression of [moods.idle, moods.thinking, moods.flirt]) {
      const position = posed(acted(expression));
      [0, 1, 2].forEach((pose) => {
        const seen = points(position, `foreR${pose}`).some(([x]) => Math.abs(x - rig.axis) > 1);
        assert.equal(seen, pose === expression.arm);
      });
    }
  });

  it('o punho da manga nunca descola do casaco', () => {
    // As duas peças pintam o mesmo punho: o mesmo ponto da pintura tem de ir parar ao mesmo sítio.
    const position = posed({ liftL: 0.24, lean: 9, breath: 2, squash: 0.03, forward: 0.8 });
    const jacket = points(position, 'jackL');
    const cuff = points(position, 'cuffL');
    const at = (name: string, i: number) => [figure.rest[(figure.part(name).start + i) * 2]!, figure.rest[(figure.part(name).start + i) * 2 + 1]!] as const;
    cuff.forEach(([x, y], i) => {
      const [rx, ry] = at('cuffL', i);
      // Vértices do casaco à volta, para comparar o deslocamento médio.
      const near = jacket.map((p, k) => ({ d: Math.hypot(at('jackL', k)[0] - rx, at('jackL', k)[1] - ry), dx: p[0] - at('jackL', k)[0], dy: p[1] - at('jackL', k)[1] })).filter(({ d }) => d < 45);
      if (near.length < 3) return;
      const mean = (key: 'dx' | 'dy') => near.reduce((sum, p) => sum + p[key], 0) / near.length;
      assert.ok(Math.hypot(x - rx - mean('dx'), y - ry - mean('dy')) < 9);
    });
  });
});

describe.each(CASES)('representação: $name', ({ all: expressions, moods }) => {
  it('tem doze expressões e todas se distinguem', () => {
    const all = Object.entries(expressions);
    assert.equal(all.length, 12);
    const scale: Partial<Record<keyof Expression, number>> = { browL: 0.12, browR: 0.12, cornerL: 0.14, cornerR: 0.14, lean: 0.05, shrug: 0.05 };
    const distance = (a: Expression, b: Expression) =>
      Math.sqrt((Object.keys(a) as (keyof Expression)[]).reduce((sum, key) => sum + ((a[key] - b[key]) * (scale[key] ?? 1)) ** 2, 0));
    for (const [i, [name, a]] of all.entries()) {
      for (const [other, b] of all.slice(i + 1)) assert.ok(distance(a, b) > 0.45, `${name} e ${other}: ${distance(a, b).toFixed(2)}`);
    }
  });

  it('na derrota contém-se: a boca não abre e os olhos descem', () => {
    const { open, lookY, press } = moods.crying;
    assert.equal(open, 0);
    assert.ok(lookY > 0.4 && press > 0.5);
  });
});
