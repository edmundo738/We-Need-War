import type { CharacterId } from '../cast/characters.ts';

/** Onde fica cada coisa. A mesa muda de forma entre ecrãs largos e altos. */

export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface Seat extends Spot {
  readonly scale: number;
  readonly pile: Spot;
  /** Onde cai a carta da ronda. */
  readonly play: Spot;
}

export interface Layout {
  readonly tall: boolean;
  readonly rx: number;
  readonly rz: number;
  readonly cast: Readonly<Record<CharacterId, Seat>>;
  /** No menu chegam-se umas às outras e ao jogador. */
  readonly lounge: Readonly<Record<CharacterId, Spot & { readonly scale: number }>>;
  /** Lugares para quem não é uma das três, por ordem de ocupação. */
  readonly guests: readonly Seat[];
  readonly human: { readonly pile: Spot; readonly play: Spot };
  readonly center: { readonly x: number; readonly z: number };
  readonly slots: readonly Spot[];
  readonly slotScale: number;
}

/** Tremor fixo por posição: as cartas parecem pousadas à mão. */
function hand(index: number, amount: number): number {
  const n = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return (n - Math.floor(n) - 0.5) * 2 * amount;
}

function grid(columns: number, pitchX: number, pitchZ: number, cz: number): Spot[] {
  const rows = Math.ceil(52 / columns);
  return Array.from({ length: 52 }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === rows - 1 ? 52 - columns * (rows - 1) : columns;
    return {
      x: ((i % columns) - (inRow - 1) / 2) * pitchX + hand(i, 0.02),
      z: cz + (row - (rows - 1) / 2) * pitchZ + hand(i + 90, 0.02),
      yaw: hand(i + 200, 0.05),
    };
  });
}

export function layoutFor(aspect: number): Layout {
  if (aspect < 0.95) {
    return {
      tall: true,
      rx: 2.95,
      rz: 5,
      cast: {
        zuleika: { x: -1.95, z: -4.65, yaw: 0.12, scale: 0.76, pile: { x: -1.75, z: -3.85, yaw: 0.06 }, play: { x: -1.2, z: -1.6, yaw: 0.06 } },
        hinami: { x: 0, z: -5.1, yaw: 0, scale: 0.74, pile: { x: 0, z: -3.95, yaw: 0 }, play: { x: 0, z: -2, yaw: -0.03 } },
        star: { x: 1.95, z: -4.65, yaw: -0.12, scale: 0.74, pile: { x: 1.75, z: -3.85, yaw: -0.06 }, play: { x: 1.2, z: -1.6, yaw: -0.05 } },
      },
      lounge: {
        zuleika: { x: -1.68, z: -4.3, yaw: 0.14, scale: 0.8 },
        hinami: { x: 0.05, z: -5.05, yaw: 0, scale: 0.74 },
        star: { x: 1.74, z: -4.35, yaw: -0.14, scale: 0.76 },
      },
      guests: [
        [-2.75, -2.6], [2.75, -2.6], [-2.75, -0.9], [2.75, -0.9], [-2.75, 0.8], [2.75, 0.8],
      ].map(([x, z]) => ({
        x: x! * 1.08, z: z!, yaw: -Math.sign(x!) * 0.5, scale: 0.3,
        pile: { x: x! * 0.83, z: z! + 0.55, yaw: 0 }, play: { x: x! * 0.45, z: z! + 0.4, yaw: 0 },
      })),
      human: { pile: { x: 0, z: 4.25, yaw: 0 }, play: { x: 0, z: 1.1, yaw: 0.04 } },
      center: { x: 0, z: -0.4 },
      slots: grid(7, 0.68, 0.88, 0.35),
      slotScale: 1,
    };
  }
  return {
    tall: false,
    rx: 5.7,
    rz: 3.55,
    cast: {
      zuleika: { x: -4.15, z: -2.55, yaw: 0.3, scale: 1.04, pile: { x: -3.7, z: -2, yaw: 0.16 }, play: { x: -2.1, z: -0.55, yaw: 0.12 } },
      hinami: { x: 0, z: -3.5, yaw: 0, scale: 0.96, pile: { x: 0, z: -2.42, yaw: 0 }, play: { x: 0, z: -0.95, yaw: -0.04 } },
      star: { x: 4.15, z: -2.55, yaw: -0.3, scale: 1, pile: { x: 3.7, z: -2, yaw: -0.16 }, play: { x: 2.1, z: -0.55, yaw: -0.1 } },
    },
    lounge: {
      zuleika: { x: -2.12, z: -2.95, yaw: 0.16, scale: 1.1 },
      hinami: { x: 0.62, z: -3.75, yaw: -0.04, scale: 0.93 },
      star: { x: 3.12, z: -2.95, yaw: -0.2, scale: 1.02 },
    },
    guests: [
      [-5.45, -0.2], [5.45, -0.2], [-5.25, 1.3], [5.25, 1.3], [-2.05, -3.75], [2.05, -3.75],
    ].map(([x, z]) => ({
      x: x!, z: z!, yaw: -Math.sign(x!) * (z! < -2 ? 0.1 : 0.75), scale: 0.46,
      pile: { x: x! * (z! < -2 ? 1.24 : 0.91), z: z! < -2 ? -2.55 : z! + 0.55, yaw: 0 },
      play: { x: x! * 0.56, z: z! < -2 ? -1.05 : z! + 0.2, yaw: 0 },
    })),
    human: { pile: { x: 0, z: 2.66, yaw: 0 }, play: { x: 0, z: 0.75, yaw: 0.05 } },
    center: { x: 0, z: -0.1 },
    slots: grid(13, 0.71, 0.935, 0.3),
    slotScale: 1.06,
  };
}

/** Lugares em roda para a ronda, quando há mais cartas do que cabem à frente de cada um. */
export function roundSpots(layout: Layout, count: number): { spots: Spot[]; scale: number } {
  const scale = count <= 4 ? 1.45 : count <= 6 ? 1.2 : 1;
  const perRow = layout.tall ? (count <= 4 ? 2 : 3) : count <= 5 ? count : Math.ceil(count / 2);
  const rows = Math.ceil(count / perRow);
  const pitchX = 0.6 * scale * 1.28;
  const pitchZ = 0.84 * scale * 1.2;
  const { x: cx, z: cz } = layout.center;
  const spots = Array.from({ length: count }, (_, i): Spot => {
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? count - perRow * (rows - 1) : perRow;
    return {
      x: cx + ((i % perRow) - (inRow - 1) / 2) * pitchX,
      z: cz + (row - (rows - 1) / 2) * pitchZ,
      yaw: hand(i + 31, 0.05),
    };
  });
  return { spots, scale };
}
