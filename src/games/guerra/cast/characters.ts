import type { Gesture } from '../stage/actor.ts';

export type CharacterId = 'zuleika' | 'star' | 'nami';
/** Personagens construídas em camadas. */
export type LayeredId = 'zuleika' | 'nami' | 'star';
/** Personagens ainda feitas de uma pintura só, com o rosto desenhado por cima. */
export type PaintedId = Exclude<CharacterId, LayeredId>;
/** Já não há ninguém pintado de uma vez: a Star foi a última. */
export const isPainted = (_id: CharacterId): _id is PaintedId => false;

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
    age: '22',
    traits: 'Observadora, reservada, fria, calculista',
    motto: 'Hmph. Ainda achas que vais ganhar?',
    color: '#ff7fa8',
    voice: { pitch: 226, spread: 30, rate: 28 },
    play: { recall: 0.82, haste: 1.18 },
    body: { bounce: 0.6, sway: 0.8, calm: 1.5 },
    // Nem um festejo: a mão aberta, como quem mostra uma conta certa.
    triumph: { mood: 'flirt', gesture: 'nod' },
    // Demora. Já te tinha visto, mas só levanta os olhos quando lhe apetece.
    entrance: { travel: 2.6, wait: 2.7, before: 'bored', mood: 'focus', gesture: null, threat: 'Não tenho pressa. Lembro-me de quase tudo.' },
  },
};

export const CHARACTERS: readonly CharacterId[] = ['zuleika', 'nami', 'star'];
