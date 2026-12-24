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
  /** Braço direito de quem vê: 0 pousado, 1 punho no queixo, 2 dedo levantado. */
  readonly arm: 0 | 1 | 2;
  /** Força da respiração. */
  readonly breath: number;
}

export const CALM: Expression = {
  lidL: 1, lidR: 1, squint: 0, lookX: 0, lookY: 0, iris: 1, browL: 0, browR: 0, tiltL: 0, tiltR: 0, arch: 0,
  open: 0, wide: 0, cornerL: 0, cornerR: 0, clench: 0, press: 0,
  yaw: 0, pitch: 0, roll: 0, lean: 0, shrug: 0, forward: 0, arm: 0, breath: 1,
};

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
