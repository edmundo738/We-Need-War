import type { PaintedId } from './characters.ts';

/** Ponto na pintura original, de 1024 por 1024. */
export type Point = readonly [x: number, y: number];

export interface EyeRig {
  readonly inner: Point;
  readonly outer: Point;
  /** Ponta do eyeliner. */
  readonly wing: Point;
  readonly iris: Point;
  readonly radius: number;
  /** Altura das pálpebras em repouso, medida a partir da linha entre os cantos. */
  readonly up: number;
  readonly down: number;
}

export interface FaceRig {
  /** Zona do rosto que é redesenhada: x, y, largura e altura. */
  readonly box: readonly [number, number, number, number];
  readonly eyes: readonly [EyeRig, EyeRig];
  readonly brows: readonly [readonly Point[], readonly Point[]];
  /** Espessura da sobrancelha: junto ao nariz e a meio. */
  readonly browWeight: readonly [number, number];
  readonly mouth: {
    readonly center: Point;
    readonly half: number;
    readonly upper: number;
    readonly lower: number;
    /** Sorriso que já faz parte da cara em repouso. */
    readonly smile: number;
  };
  readonly colors: {
    readonly lash: string;
    readonly white: string;
    readonly shade: string;
    readonly iris: readonly [dark: string, main: string, light: string];
    readonly brow: string;
    readonly lip: readonly [upper: string, lower: string, line: string, shine: string];
    readonly blush: string;
  };
}

const mirror = (points: readonly Point[], axis: number): Point[] => points.map(([x, y]) => [2 * axis - x, y]);

function eyes(axis: number, left: EyeRig): readonly [EyeRig, EyeRig] {
  const flip = ([x, y]: Point): Point => [2 * axis - x, y];
  return [
    left,
    { ...left, inner: flip(left.inner), outer: flip(left.outer), wing: flip(left.wing), iris: flip(left.iris) },
  ];
}

export const RIGS: Record<PaintedId, FaceRig> = {
  star: {
    box: [392, 198, 246, 222],
    eyes: eyes(514, {
      inner: [483, 298], outer: [421, 283], wing: [396, 269], iris: [452, 287], radius: 17.5, up: 12, down: 9,
    }),
    brows: (() => {
      const left: Point[] = [[489, 261], [462, 245], [440, 236], [427, 233]];
      return [left, mirror(left, 514)] as const;
    })(),
    browWeight: [11, 9],
    mouth: { center: [514, 377], half: 47, upper: 11, lower: 21, smile: 0.5 },
    colors: {
      lash: '#0b0710', white: '#f6e6f2', shade: '#8f79b8', iris: ['#10254f', '#3f83c4', '#9fd6f5'],
      brow: '#5e2a26', lip: ['#c23a5a', '#df5072', '#3a0a1c', '#ffe3ea'], blush: '#e2384f',
    },
  },
};
