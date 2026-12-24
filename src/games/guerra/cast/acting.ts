import type { Crop, Frame, Gesture } from '../stage/actor.ts';
import type { Mood } from './characters.ts';

/** Expressão de uma personagem em camadas: rosto, cabeça e postura, tudo em desvios do repouso. */
export interface Expression {
  /** Pálpebras: 0 fechadas, 1 em repouso, acima arregalam. */
  readonly lidL: number;
  readonly lidR: number;
  readonly squint: number;
  /** Para onde os olhos fogem, somado ao que está a ver. */
  readonly lookX: number;
  readonly lookY: number;
  readonly iris: number;
  /** Sobrancelhas: altura e inclinação. Positivo franze. */
  readonly browL: number;
  readonly browR: number;
  readonly tiltL: number;
  readonly tiltR: number;
  readonly arch: number;
  readonly open: number;
  readonly wide: number;
  readonly cornerL: number;
  readonly cornerR: number;
  readonly clench: number;
  readonly press: number;
  /** Cabeça. */
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  /** Corpo: inclina-se de lado, encolhe os ombros, chega-se à mesa. */
  readonly lean: number;
  readonly shrug: number;
  readonly forward: number;
  /** Braço direito de quem vê: 0 pousado, 1 mão no queixo, 2 mão levantada. */
  readonly arm: 0 | 1 | 2;
  /** Força da respiração. */
  readonly breath: number;
}

export const CALM: Expression = {
  lidL: 1, lidR: 1, squint: 0, lookX: 0, lookY: 0, iris: 1, browL: 0, browR: 0, tiltL: 0, tiltR: 0, arch: 0,
  open: 0, wide: 0, cornerL: 0, cornerR: 0, clench: 0, press: 0,
  yaw: 0, pitch: 0, roll: 0, lean: 0, shrug: 0, forward: 0, arm: 0, breath: 1,
};

/** Empurrões que um gesto dá ao corpo. Cada um é uma mola: volta sozinha ao sítio. */
interface Push {
  /** Cabeça: positivo levanta o queixo, ou vira para a direita de quem vê. */
  readonly pitch?: number;
  readonly yaw?: number;
  /** Cabeça para baixo, em pixels por segundo. */
  readonly headY?: number;
  readonly squash?: number;
  /** Afasta-se para o lado. */
  readonly away?: number;
  /** Fecha os olhos durante estes segundos. */
  readonly blink?: number;
}

/** A maneira de ser no corpo: o mesmo esqueleto, com outra pessoa lá dentro. */
export interface Manner {
  readonly moods: Readonly<Record<Mood, Expression>>;
  readonly frames: Readonly<Record<Crop, Frame>>;
  /** Mola do pescoço: força e travão. */
  readonly neck: readonly [number, number];
  /** Rapidez com que a cabeça decide ir atrás dos olhos. */
  readonly heed: number;
  /** Quanto a cabeça acompanha o olhar, de lado e em altura. */
  readonly follow: readonly [number, number];
  /** Saltos do olhar parado: pequeno, grande, pausa mínima e quanto pode crescer, em segundos. */
  readonly glance: readonly [small: number, large: number, rest: number, more: number];
  /** Piscar: duração, intervalo, probabilidade de repetir, e se pisca ao mudar de cara ou de alvo. */
  readonly blink: { readonly time: number; readonly rest: number; readonly more: number; readonly twice: number; readonly turn: boolean };
  /** Velocidade dos dedos a tamborilar. */
  readonly tempo: number;
  /** Peso da mão a bater na mesa, de 0 a 1. */
  readonly force: number;
  /** Segundos com a mão levantada. */
  readonly show: number;
  readonly gestures: Readonly<Record<Gesture, Push>>;
}

const act = (own: Partial<Expression>): Expression => ({ ...CALM, ...own });

/**
 * As doze expressões da Zuleika. Ela manda com pouco: uma sobrancelha, uma pálpebra, um grau de cabeça.
 * O sorriso é sempre só de um lado; a boca só abre de verdade no riso e no espanto.
 */
export const ZULEIKA = {
  neutra: act({ lidL: 0.94, lidR: 0.94 }),
  confiante: act({ lidL: 0.82, lidR: 0.82, browR: 2.4, cornerR: 3.4, cornerL: 1, pitch: 0.3, roll: -0.035, forward: 0.15, shrug: -3 }),
  sorrisoDiscreto: act({ lidL: 0.8, lidR: 0.76, squint: 0.35, browR: 3.4, arch: 0.3, cornerR: 6, cornerL: 2.2, wide: 0.15, yaw: -0.12, roll: 0.05, forward: 0.35 }),
  sorrisoIronico: act({ lidL: 0.66, lidR: 0.86, squint: 0.3, browL: -1.2, browR: 7.5, tiltL: 0.35, arch: 0.4, cornerR: 8, cornerL: -0.6, wide: 0.1, yaw: 0.14, pitch: 0.18, roll: -0.075, lean: 5 }),
  riso: act({ lidL: 0.12, lidR: 0.1, squint: 0.8, browL: 4.5, browR: 6, arch: 0.8, open: 0.56, wide: 0.5, cornerL: 6.5, cornerR: 8.5, pitch: 0.5, roll: -0.05, shrug: 5, breath: 2.2 }),
  irritada: act({ lidL: 0.74, lidR: 0.74, squint: 0.4, iris: 0.92, browL: -3.4, browR: -3.4, tiltL: 1.35, tiltR: 1.35, open: 0.17, clench: 1, wide: 0.2, cornerL: -5, cornerR: -5, pitch: -0.3, forward: 0.75, shrug: 4, breath: 1.7 }),
  surpresa: act({ lidL: 1.75, lidR: 1.75, iris: 0.76, browL: 9.5, browR: 11, arch: 0.8, tiltL: -0.2, tiltR: -0.2, open: 0.32, wide: -0.7, cornerL: -1, cornerR: -1, pitch: 0.22, forward: -0.6, shrug: 6 }),
  desconfiada: act({ lidL: 0.52, lidR: 0.7, squint: 0.75, browL: -2, browR: 4.5, tiltL: 0.65, tiltR: 0.1, press: 0.5, wide: -0.12, cornerL: -2.4, cornerR: -0.6, yaw: 0.34, lookX: -0.4, roll: 0.055, lean: -4 }),
  concentrada: act({ lidL: 0.72, lidR: 0.72, squint: 0.55, lookY: 0.42, browL: -2.6, browR: -2, tiltL: 0.8, tiltR: 0.7, press: 0.55, cornerL: -1.4, cornerR: -1.4, pitch: -0.3, roll: 0.03, forward: 0.45 }),
  frustrada: act({ lidL: 0.42, lidR: 0.42, browL: -1, browR: -0.4, tiltL: 0.6, tiltR: 0.45, press: 0.9, wide: 0.1, cornerL: -5.5, cornerR: -4, lookX: -0.75, lookY: 0.25, yaw: -0.4, pitch: -0.12, roll: -0.04, shrug: 3, breath: 1.9 }),
  satisfeita: act({ lidL: 0.34, lidR: 0.3, squint: 0.5, browL: 3.2, browR: 4.6, arch: 0.55, cornerL: 4, cornerR: 6.4, wide: 0.2, pitch: 0.6, roll: -0.045, shrug: -5, breath: 1.3 }),
  derrotaContida: act({ lidL: 0.36, lidR: 0.36, browL: 1.4, browR: 1.4, tiltL: -0.22, tiltR: -0.22, press: 0.75, cornerL: -3, cornerR: -3, lookY: 0.65, pitch: -0.62, roll: 0.035, shrug: -7, forward: -0.35, breath: 1.4 }),
} as const satisfies Record<string, Expression>;

/** Estados do jogo na representação dela. Não há lágrimas nem corações: a derrota engole-se, a vitória saboreia-se. */
export const ZULEIKA_MOODS: Readonly<Record<Mood, Expression>> = {
  idle: ZULEIKA.neutra,
  smug: ZULEIKA.sorrisoIronico,
  laugh: ZULEIKA.riso,
  angry: ZULEIKA.irritada,
  shocked: ZULEIKA.surpresa,
  sad: ZULEIKA.frustrada,
  crying: ZULEIKA.derrotaContida,
  thinking: { ...ZULEIKA.concentrada, arm: 1, yaw: 0.1, roll: 0.05, lookX: -0.35, lookY: 0.15, browR: 1.6, tiltR: 0.2 },
  flirt: { ...ZULEIKA.sorrisoDiscreto, arm: 2 },
  bored: ZULEIKA.desconfiada,
  focus: ZULEIKA.concentrada,
  proud: ZULEIKA.satisfeita,
  panic: { ...ZULEIKA.surpresa, open: 0.1, clench: 1, wide: 0.1, tiltL: -0.4, tiltR: -0.4 },
  pout: { ...ZULEIKA.desconfiada, yaw: -0.3, lookX: 0.35 },
};

/** Manda. A cabeça vai logo atrás dos olhos, a mão cai com peso, os dedos não têm paciência. */
export const ZULEIKA_MANNER: Manner = {
  moods: ZULEIKA_MOODS,
  frames: { face: [512, 262, 420], eyes: [512, 262, 330], bust: [512, 512, 1024] },
  neck: [62, 14], heed: Infinity, follow: [0.68, 0.55], glance: [0.06, 0.16, 0.7, 2.2],
  blink: { time: 0.2, rest: 2.4, more: 4.2, twice: 0.14, turn: true },
  tempo: 17, force: 1, show: 1.9,
  gestures: {
    nod: { pitch: -4.4 }, shake: { yaw: 6.5 }, slam: { pitch: 1.8 },
    // Ela não salta: endireita-se e levanta o queixo.
    hop: { pitch: 3.4, headY: -46, squash: 0.45 },
    recoil: { pitch: 2.6, away: 70, squash: -0.5 }, tap: {}, lean: { pitch: -2, squash: 0.3 },
  },
};

/**
 * As doze expressões da Nami. Ela esconde: a cara quase não muda e tudo se passa nas pálpebras e no olhar.
 * Já tem os olhos meio fechados em repouso (1 é isso). O sorriso é dos dois lados e a boca nunca abre de verdade:
 * nem ao rir, nem na raiva. Os dentes não se veem.
 */
export const NAMI = {
  neutra: act({}),
  confiante: act({ lidL: 0.9, lidR: 0.9, browL: 1.4, browR: 1.4, cornerL: 1.2, cornerR: 1.2, pitch: 0.42, yaw: -0.1, breath: 0.8 }),
  sorrisoDiscreto: act({ lidL: 0.84, lidR: 0.84, squint: 0.45, browL: 1, browR: 1, arch: 0.25, cornerL: 3.2, cornerR: 3.2, wide: 0.08, roll: -0.055, yaw: 0.1, forward: 0.2 }),
  sorrisoIronico: act({ lidL: 0.92, lidR: 0.6, squint: 0.35, lookX: 0.34, browL: 4.2, browR: -0.6, tiltR: 0.2, arch: 0.2, cornerL: 4.4, cornerR: 0.6, yaw: -0.24, roll: 0.07 }),
  riso: act({ lidL: 0.05, lidR: 0.05, squint: 1, browL: 2.4, browR: 2.4, arch: 0.5, open: 0.12, wide: 0.22, cornerL: 4.8, cornerR: 4.8, pitch: -0.34, roll: -0.05, shrug: 3, breath: 1.6 }),
  irritada: act({ lidL: 0.78, lidR: 0.78, squint: 0.8, iris: 0.86, browL: -2.6, browR: -2.6, tiltL: 0.85, tiltR: 0.85, press: 0.7, cornerL: -2.4, cornerR: -2.4, pitch: -0.36, forward: 0.4, breath: 1.3 }),
  surpresa: act({ lidL: 1.78, lidR: 1.78, iris: 0.76, browL: 5.4, browR: 5.4, arch: 0.4, open: 0.15, wide: -0.55, pitch: 0.1, forward: -0.3, breath: 0.3 }),
  desconfiada: act({ lidL: 0.62, lidR: 0.86, squint: 0.7, lookX: -0.62, browL: -1.4, browR: 1.6, tiltL: 0.5, press: 0.25, cornerL: -1.2, cornerR: -0.4, yaw: 0.36, roll: 0.03 }),
  concentrada: act({ lidL: 0.8, lidR: 0.8, squint: 0.4, lookY: 0.4, browL: -1.4, browR: -1.4, tiltL: 0.42, tiltR: 0.42, press: 0.35, cornerL: -0.6, cornerR: -0.6, pitch: -0.24, forward: 0.3, breath: 0.6 }),
  frustrada: act({ lidL: 0.52, lidR: 0.52, lookX: 0.6, lookY: 0.2, browL: -0.8, browR: 0.6, tiltL: 0.5, tiltR: 0.2, press: 0.85, cornerL: -2.8, cornerR: -2, yaw: 0.2, pitch: -0.1, roll: -0.03, breath: 1.7 }),
  satisfeita: act({ lidL: 0.1, lidR: 0.1, squint: 0.4, browL: 2.2, browR: 2.2, arch: 0.35, cornerL: 2.6, cornerR: 2.6, pitch: 0.36, roll: 0.045, shrug: -3, breath: 1.2 }),
  derrotaContida: act({ lidL: 0.46, lidR: 0.46, lookY: 0.7, browL: 0.8, browR: 0.8, tiltL: -0.26, tiltR: -0.26, press: 0.55, cornerL: -1.6, cornerR: -1.6, pitch: -0.6, yaw: -0.12, shrug: -5, forward: -0.25, breath: 1.4 }),
} as const satisfies Record<string, Expression>;

/** Estados do jogo na representação dela. O pânico só se vê nos olhos; a vitória, de olhos fechados. */
export const NAMI_MOODS: Readonly<Record<Mood, Expression>> = {
  idle: NAMI.neutra,
  smug: NAMI.sorrisoIronico,
  laugh: NAMI.riso,
  angry: NAMI.irritada,
  shocked: NAMI.surpresa,
  sad: NAMI.frustrada,
  crying: NAMI.derrotaContida,
  thinking: { ...NAMI.concentrada, arm: 1, yaw: 0.06, pitch: -0.05, roll: 0.03, lookX: -0.4, lookY: 0.1, forward: 0.1 },
  // A mão aberta, de palma para cima: "faz favor".
  flirt: { ...NAMI.sorrisoDiscreto, arm: 2 },
  bored: { ...NAMI.desconfiada, arm: 1, lidL: 0.6, lidR: 0.6, tiltL: 0.1, yaw: 0.12, lookX: -0.7 },
  focus: NAMI.concentrada,
  proud: NAMI.satisfeita,
  panic: { ...NAMI.surpresa, lidL: 1.4, lidR: 1.4, iris: 0.68, open: 0, browL: 2.4, browR: 2.4, tiltL: -0.3, tiltR: -0.3, press: 0.5, wide: 0 },
  pout: { ...NAMI.frustrada, yaw: -0.34, lookX: 0.2, lookY: 0 },
};

/** Espera. Os olhos chegam muito antes da cabeça, pisca de longe a longe, e a mão pousa sem barulho. */
export const NAMI_MANNER: Manner = {
  moods: NAMI_MOODS,
  frames: { face: [512, 262, 420], eyes: [512, 268, 330], bust: [512, 512, 1024] },
  neck: [30, 11], heed: 1.5, follow: [0.52, 0.4], glance: [0.025, 0.09, 1.8, 4.5],
  blink: { time: 0.34, rest: 4.5, more: 6.5, twice: 0.04, turn: false },
  tempo: 6.5, force: 0.12, show: 2.6,
  gestures: {
    nod: { pitch: -1.5, blink: 0.6 }, shake: { yaw: 2, blink: 0.9 }, slam: {},
    // Onde as outras saltam, ela só levanta o queixo um grau.
    hop: { pitch: 1.6 }, recoil: { pitch: 1.1, squash: -0.15 }, tap: {}, lean: { pitch: -1.2 },
  },
};

/**
 * As doze expressões da Star. Ela não guarda nada: os olhos abrem muito, as sobrancelhas saltam e a boca abre
 * com dentes. Onde a Nami inclina uma pálpebra, a Star atira a cara toda. A boca fecha só quando ela se está a
 * rir tanto que não consegue.
 */
export const STAR = {
  neutra: act({ lidL: 1.08, lidR: 1.08, browL: 1.2, browR: 1.4, arch: 0.2, cornerL: 1.8, cornerR: 2.6 }),
  confiante: act({ lidL: 0.96, lidR: 0.96, browL: 3.4, browR: 4.6, arch: 0.5, cornerL: 5, cornerR: 7, wide: 0.3, pitch: 0.5, roll: -0.05, shrug: -5, forward: 0.3, breath: 1.4 }),
  sorrisoDiscreto: act({ lidL: 0.9, lidR: 0.86, squint: 0.3, browR: 3.6, arch: 0.35, cornerR: 7, cornerL: 3.5, open: 0.1, wide: 0.3, yaw: -0.14, roll: 0.06, forward: 0.3 }),
  sorrisoIronico: act({ lidL: 0.7, lidR: 0.92, squint: 0.25, browL: -1.6, browR: 8, tiltL: 0.4, arch: 0.55, cornerR: 9, cornerL: 0.5, open: 0.16, wide: 0.35, yaw: 0.16, pitch: 0.2, roll: -0.08, lean: 5 }),
  riso: act({ lidL: 0.05, lidR: 0.05, squint: 1, browL: 5, browR: 6, arch: 0.9, open: 0.85, wide: 0.7, cornerL: 8, cornerR: 9, pitch: 0.7, roll: -0.07, shrug: 6, breath: 3.2 }),
  irritada: act({ lidL: 0.66, lidR: 0.66, squint: 0.45, iris: 0.9, browL: -4.5, browR: -4.5, tiltL: 1.5, tiltR: 1.5, open: 0.3, clench: 1, wide: 0.6, cornerL: -6, cornerR: -6, pitch: -0.35, forward: 1, shrug: 6, breath: 2.4 }),
  surpresa: act({ lidL: 1.95, lidR: 1.95, iris: 0.7, browL: 11, browR: 12, arch: 0.9, tiltL: -0.3, tiltR: -0.3, open: 0.5, wide: -0.9, cornerL: -2, cornerR: -2, pitch: 0.3, forward: -1, shrug: 8 }),
  desconfiada: act({ lidL: 0.44, lidR: 0.68, squint: 0.8, browL: -2.5, browR: 5.5, tiltL: 0.8, wide: -0.2, cornerL: -3, cornerR: 1, yaw: 0.4, lookX: -0.5, roll: 0.07, lean: -5 }),
  concentrada: act({ lidL: 0.74, lidR: 0.74, squint: 0.6, lookY: 0.5, browL: -3.4, browR: -2.6, tiltL: 1, tiltR: 0.85, press: 0.5, cornerL: -2, cornerR: -2, pitch: -0.35, forward: 0.6 }),
  frustrada: act({ lidL: 0.36, lidR: 0.36, browL: -1.5, browR: -0.5, tiltL: 0.7, tiltR: 0.5, press: 0.9, open: 0.2, clench: 1, wide: 0.4, cornerL: -7, cornerR: -5, lookX: -0.9, lookY: 0.3, yaw: -0.45, pitch: -0.2, shrug: 5, breath: 2.6 }),
  satisfeita: act({ lidL: 0.22, lidR: 0.18, squint: 0.6, browL: 4, browR: 5.5, arch: 0.7, cornerL: 6, cornerR: 8, open: 0.15, wide: 0.4, pitch: 0.8, roll: -0.06, shrug: -7, breath: 1.8 }),
  derrotaContida: act({ lidL: 0.4, lidR: 0.4, browL: 2.4, browR: 2.4, tiltL: -0.3, tiltR: -0.3, press: 0.8, cornerL: -5, cornerR: -5, lookY: 0.8, pitch: -0.8, roll: 0.05, shrug: -9, forward: -0.5, breath: 2 }),
} as const satisfies Record<string, Expression>;

/** Estados do jogo na representação dela. A derrota é a única coisa que ela engole, e engole-a a rir. */
export const STAR_MOODS: Readonly<Record<Mood, Expression>> = {
  idle: STAR.neutra,
  smug: STAR.sorrisoIronico,
  laugh: STAR.riso,
  angry: STAR.irritada,
  shocked: STAR.surpresa,
  sad: STAR.frustrada,
  crying: STAR.derrotaContida,
  thinking: { ...STAR.concentrada, arm: 1, yaw: 0.2, roll: 0.06, lookX: -0.5, lookY: 0.1, browR: 1.8, tiltR: 0.25 },
  flirt: { ...STAR.sorrisoDiscreto, arm: 2 },
  bored: STAR.desconfiada,
  focus: STAR.concentrada,
  proud: STAR.satisfeita,
  panic: { ...STAR.surpresa, open: 0.4, clench: 1, tiltL: -0.5, tiltR: -0.5, shrug: 8, lidL: 1.7, lidR: 1.7 },
  pout: { ...STAR.desconfiada, yaw: -0.35, lookX: 0.35 },
};

/** Faz primeiro. A cabeça chega antes de a ideia estar pronta, pisca depressa e bate na mesa a sério. */
export const STAR_MANNER: Manner = {
  moods: STAR_MOODS,
  frames: { face: [492, 292, 430], eyes: [492, 272, 330], bust: [512, 512, 1024] },
  neck: [80, 15], heed: 0.55, follow: [0.82, 0.66], glance: [0.05, 0.12, 0.55, 2.8],
  blink: { time: 0.16, rest: 2.2, more: 3.4, twice: 0.2, turn: true },
  tempo: 14, force: 0.9, show: 1.4,
  gestures: {
    nod: { pitch: -6 }, shake: { yaw: 9 }, slam: { pitch: 2.6 },
    // Salta a sério: o corpo todo sai do sítio. A cabeça sobe pouco: o boné dela já encosta ao topo da tela.
    hop: { pitch: 5, headY: -26, squash: 0.8 },
    recoil: { pitch: 4, away: 90, squash: -0.7 }, tap: {}, lean: { pitch: -3, squash: 0.35 },
  },
};
