import type { CharacterId } from './characters.ts';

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
  /** Zonas em que há pele à vista entre a franja. Sem isto, a sobrancelha vê-se inteira. */
  readonly browWindows?: readonly (readonly Point[])[];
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

export const RIGS: Record<CharacterId, FaceRig> = {
  zuleika: {
    box: [392, 188, 242, 206],
    eyes: eyes(513, {
      inner: [484, 273], outer: [427, 258], wing: [406, 246], iris: [457, 262], radius: 15.5, up: 11, down: 8,
    }),
    brows: (() => {
      const left: Point[] = [[491, 236], [462, 221], [438, 212], [414, 220]];
      return [left, mirror(left, 513)] as const;
    })(),
    browWeight: [12, 9],
    mouth: { center: [514, 351], half: 43, upper: 11, lower: 20, smile: 0.45 },
    colors: {
      lash: '#0d0608', white: '#f1dfe2', shade: '#6b3f63', iris: ['#2a1108', '#8a5416', '#c98a34'],
      brow: '#2b1318', lip: ['#7d2430', '#a43a3c', '#2c0a14', '#ffd9cc'], blush: '#c0303f',
    },
  },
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
  hinami: {
    box: [398, 208, 236, 212],
    eyes: eyes(516, {
      inner: [486, 299], outer: [429, 287], wing: [404, 279], iris: [457, 292], radius: 16, up: 13, down: 8,
    }),
    brows: (() => {
      const left: Point[] = [[487, 261], [466, 253], [446, 250], [424, 253]];
      return [left, mirror(left, 516)] as const;
    })(),
    browWeight: [6, 6],
    browWindows: (() => {
      const left: Point[] = [[467, 222], [474, 240], [480, 262], [486, 276], [434, 274], [448, 254]];
      return [left, mirror(left, 516)];
    })(),
    mouth: { center: [516, 382], half: 25, upper: 10, lower: 15, smile: -0.05 },
    colors: {
      lash: '#0b0509', white: '#f6e9ea', shade: '#8c6f92', iris: ['#2b0a18', '#a51f35', '#ee5a63'],
      brow: '#1c0f14', lip: ['#c4536a', '#dd7486', '#3d0a1c', '#ffe9ec'], blush: '#e4485c',
    },
  },
};
