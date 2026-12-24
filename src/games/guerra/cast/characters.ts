import type { Gesture } from '../stage/actor.ts';
import { REST, type Face } from '../stage/face.ts';

export type CharacterId = 'zuleika' | 'star' | 'nami';
/** Personagens ainda feitas de uma pintura só, com o rosto desenhado por cima. A Zuleika já tem camadas. */
export type PaintedId = Exclude<CharacterId, 'zuleika'>;

export type Mood =
  | 'idle' | 'smug' | 'laugh' | 'angry' | 'shocked' | 'sad' | 'crying'
  | 'thinking' | 'flirt' | 'bored' | 'focus' | 'proud' | 'panic' | 'pout';

export interface Character {
  readonly id: CharacterId;
  readonly name: string;
  readonly short: string;
  readonly origin: string;
  readonly age: string;
  readonly traits: string;
  readonly motto: string;
  /** Cor de luz, de nomes e de partículas. */
  readonly color: string;
  /** Tom da voz, em Hz, e ritmo da fala. */
  readonly voice: { readonly pitch: number; readonly spread: number; readonly rate: number };
  /** Como joga: memória de 0 a 1 e rapidez na recolha. Não muda regras. */
  readonly play: { readonly recall: number; readonly haste: number };
  /** Como o corpo se mexe. */
  readonly body: { readonly bounce: number; readonly sway: number; readonly calm: number };
  /** Como se apresenta a quem se senta: como a câmara chega, quanto demora a reparar em ti e a cara com que fala. */
  readonly entrance: {
    readonly travel: number;
    readonly wait: number;
    readonly before: Mood;
    readonly mood: Mood;
    readonly gesture: Gesture | null;
    /** Como joga, dito por ela. */
    readonly threat: string;
  };
  /** Como celebra quando é a última com cartas. */
  readonly triumph: { readonly mood: Mood; readonly gesture: Gesture };
}

/** Expressões comuns às personagens pintadas. Cada uma ajusta as suas à maneira dela. */
const MOODS: Record<Mood, Partial<Face>> = {
  idle: {},
  smug: { lidL: 0.8, lidR: 0.8, squint: 0.5, browOne: 0.9, browTilt: 0.25, smirk: 1, smile: 0.35 },
  laugh: { happy: 1, open: 0.95, smile: 0.9, wide: 0.5, browY: 0.8, blush: 0.5 },
  angry: { lidL: 0.8, lidR: 0.8, browTilt: 1.5, browY: -0.45, open: 0.5, teeth: 1, wide: 0.35, smile: -1.2, vein: 1, iris: 0.85 },
  shocked: { lidL: 1.8, lidR: 1.8, iris: 0.62, browY: 1.5, open: 0.8, wide: -0.75, smile: -0.7, sweat: 1 },
  sad: { lidL: 0.75, lidR: 0.75, browTilt: -1.2, browY: 0.2, smile: -1.3, wide: -0.2, lookY: 0.7, gloom: 0.35 },
  crying: { lidL: 0.45, lidR: 0.45, squint: 0.6, browTilt: -1.6, browY: 0.4, open: 0.65, smile: -1.4, wide: 0.1, tears: 1, blush: 0.7 },
  thinking: { lookX: 0.8, lookY: -0.7, browOne: 0.7, smile: -0.35, wide: -0.35, smirk: 0.3 },
  flirt: { lidL: 0.85, lidR: 0, smile: 0.55, smirk: 0.7, blush: 0.55, browY: 0.4 },
  bored: { lidL: 0.42, lidR: 0.42, browY: -0.1, smile: -0.5, wide: -0.2, lookX: 0.5 },
  focus: { lidL: 0.85, lidR: 0.85, squint: 0.35, browTilt: 0.8, browY: -0.2, smile: -0.3 },
  proud: { lidL: 0.25, lidR: 0.25, browY: 0.8, smile: 0.7, smirk: 0.4, blush: 0.25 },
  panic: { lidL: 1.7, lidR: 1.7, iris: 0.55, browTilt: -1.5, browY: 1, open: 0.55, teeth: 1, wide: 0.45, smile: -0.8, sweat: 1, gloom: 0.4 },
  pout: { lidL: 0.8, lidR: 0.8, browTilt: 0.7, wide: -0.55, smile: -1, lookX: -0.9, blush: 0.6 },
};

function moods(own: Partial<Record<Mood, Partial<Face>>>): Record<Mood, Partial<Face>> {
  const all = { ...MOODS };
  for (const mood of Object.keys(own) as Mood[]) all[mood] = { ...MOODS[mood], ...own[mood] };
  return all;
}

export const CAST: Readonly<Record<CharacterId, Character>> = {
  zuleika: {
    id: 'zuleika',
    name: 'Zuleika Zulu Zimbo',
    short: 'Zuleika',
    origin: 'Angola',
    age: '20 a 24',
    traits: 'Estratega, sarcástica, autoritária, implacável',
    motto: 'Subestimas-me? Que erro delicioso.',
    color: '#e8b85c',
    voice: { pitch: 178, spread: 46, rate: 34 },
    play: { recall: 0.68, haste: 1 },
    body: { bounce: 1, sway: 1, calm: 1 },
    triumph: { mood: 'proud', gesture: 'nod' },
    // A câmara chega devagar e pára. Ela só depois levanta o olhar, e uma sobrancelha.
    entrance: { travel: 1.7, wait: 1.5, before: 'thinking', mood: 'smug', gesture: null, threat: 'Eu não adivinho. Eu conto.' },
  },
  // Star é o nome por que todos a tratam; o nome verdadeiro é Frank.
  star: {
    id: 'star',
    name: 'Star White Bloom',
    short: 'Star',
    origin: 'EUA',
    age: '19 a 22',
    traits: 'Extrovertida, sarcástica, ousada, sonhadora',
    motto: 'Haha! Vais perder, darling. Certo?',
    color: '#6fb4ff',
    voice: { pitch: 268, spread: 92, rate: 44 },
    play: { recall: 0.45, haste: 0.78 },
    body: { bounce: 1.55, sway: 1.35, calm: 0.7 },
    triumph: { mood: 'laugh', gesture: 'hop' },
    // Não espera por ninguém: já está a rir quando a câmara trava.
    entrance: { travel: 0.55, wait: 0.35, before: 'proud', mood: 'laugh', gesture: 'hop', threat: 'Não decoro nada. Chego sempre primeiro.' },
  },
  nami: {
    id: 'nami',
    name: 'Nami Senji',
    short: 'Nami',
    origin: 'Japão',
    age: '20 a 23',
    traits: 'Calma, inteligente, estratégica, provocadora',
    motto: 'Hmph. Ainda achas que vais ganhar?',
    color: '#ff7fa8',
    voice: { pitch: 226, spread: 30, rate: 28 },
    play: { recall: 0.82, haste: 1.18 },
    body: { bounce: 0.6, sway: 0.8, calm: 1.5 },
    triumph: { mood: 'laugh', gesture: 'nod' },
    // Demora. Já te tinha visto, mas só levanta os olhos quando lhe apetece.
    entrance: { travel: 2.6, wait: 2.7, before: 'bored', mood: 'focus', gesture: null, threat: 'Não tenho pressa. Lembro-me de quase tudo.' },
  },
};

const FACES: Readonly<Record<PaintedId, Readonly<Record<Mood, Partial<Face>>>>> = {
  star: moods({
    smug: { tongue: 0.9, smile: 0.7 },
    flirt: { tongue: 0.8, smile: 0.9, sparkle: 0.7 },
    laugh: { open: 1.15, wide: 0.7 },
    proud: { lidL: 1.1, lidR: 1.1, sparkle: 1, open: 0.35, smile: 0.9 },
    bored: { wide: -0.6, smirk: 0.6 },
  }),
  nami: moods({
    smug: { smirk: 0.7, smile: 0.5, lidL: 0.6, lidR: 0.6, blush: 0.2 },
    laugh: { open: 0.55, wide: 0.45, smile: 1 },
    angry: { open: 0, teeth: 0, wide: -0.1, smile: -1, gloom: 0.55, lidL: 0.7, lidR: 0.7 },
    shocked: { open: 0.45, blush: 0.6 },
    proud: { lidL: 0, lidR: 0, smile: 0.8 },
    pout: { lookX: 0.9 },
  }),
};

export const CHARACTERS: readonly CharacterId[] = ['zuleika', 'nami', 'star'];

export function faceOf(id: PaintedId, mood: Mood): Face {
  return { ...REST, ...FACES[id][mood] };
}
