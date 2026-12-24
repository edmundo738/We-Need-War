import casino from '../art/sala-casino.webp';
import mansao from '../art/sala-mansao.webp';
import toquio from '../art/sala-toquio.webp';
import { paintCity } from './city.ts';

export type ThemeId = 'casino' | 'toquio' | 'mansao' | 'cidade';

export type Dust = 'gold' | 'petal' | 'firefly' | 'spark';

/** Um cenário muda a sala, a luz, a madeira, o que anda no ar e a música. */
export interface Theme {
  readonly id: ThemeId;
  readonly name: string;
  readonly line: string;
  readonly backdrop: string | (() => HTMLCanvasElement);
  /** Altura da linha do chão na pintura, de 0 (cima) a 1. */
  readonly horizon: number;
  readonly fog: number;
  readonly lamp: number;
  readonly left: number;
  readonly right: number;
  readonly wood: readonly [string, string, string];
  readonly inlay: string;
  readonly dust: Dust;
  readonly music: { readonly root: number; readonly tempo: number; readonly scale: readonly number[] };
}

export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  toquio: {
    id: 'toquio', name: 'Tóquio neon', line: 'Pétalas, chuva e letreiros que nunca dormem.',
    backdrop: toquio, horizon: 0.71, fog: 0x1a0d2c, lamp: 0xffd2b0, left: 0x8538c8, right: 0xff3f6c,
    wood: ['#241627', '#33203a', '#160c1b'], inlay: '#ff8f5a', dust: 'petal',
    music: { root: 220, tempo: 92, scale: [0, 3, 5, 7, 10] },
  },
  casino: {
    id: 'casino', name: 'Casino luxuoso', line: 'Veludo, ouro e apostas que ninguém confessa.',
    backdrop: casino, horizon: 0.7, fog: 0x160c18, lamp: 0xffd99a, left: 0xc06a2a, right: 0xe52b50,
    wood: ['#2b1420', '#3d1c28', '#180b14'], inlay: '#e8b85c', dust: 'gold',
    music: { root: 196, tempo: 84, scale: [0, 2, 3, 7, 9] },
  },
  mansao: {
    id: 'mansao', name: 'Mansão anime', line: 'Pertence à família de alguém. Ninguém diz de quem.',
    backdrop: mansao, horizon: 0.7, fog: 0x1b0f2a, lamp: 0xffc9c9, left: 0x9a5cff, right: 0xff7fa8,
    wood: ['#2c1a2e', '#3f2538', '#1a0f1e'], inlay: '#ffb3c8', dust: 'firefly',
    music: { root: 233, tempo: 76, scale: [0, 2, 4, 7, 9] },
  },
  cidade: {
    id: 'cidade', name: 'Cidade urbana', line: 'Terraço, fim de tarde, a cidade inteira a ver.',
    backdrop: paintCity, horizon: 0.7, fog: 0x1d1026, lamp: 0xffc48a, left: 0x7a3cc8, right: 0xff6a3c,
    wood: ['#2a1a20', '#3b2426', '#170d14'], inlay: '#ffb35c', dust: 'spark',
    music: { root: 207, tempo: 100, scale: [0, 3, 5, 6, 10] },
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
