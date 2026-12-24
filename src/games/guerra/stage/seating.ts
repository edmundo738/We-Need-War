import { CAST, CHARACTERS, type CharacterId } from '../cast/characters.ts';
import { createRandom, type PlayerId } from '../engine/index.ts';
import type { Rival } from '../session/session.ts';
import type { Layout, Seat, Spot } from './layout.ts';

/** Quem está em que lugar. As três ocupam os seus; a partir do quinto jogador entram os gatos da casa. */
export type Sitter = { readonly kind: 'character'; readonly id: CharacterId } | { readonly kind: 'guest'; readonly index: number };

export const CAT_NAMES = ['Kwanza', 'Yen', 'Dólar', 'Ginga', 'Sakura', 'Pipoca'] as const;

export interface Seating {
  readonly sitters: ReadonlyMap<PlayerId, Sitter>;
  readonly rivals: readonly Rival[];
  /** Personagens sentadas só a ver, quando jogam menos de quatro. */
  readonly audience: readonly CharacterId[];
}

const angle = (spot: Spot): number => {
  const a = Math.atan2(-spot.x, spot.z);
  return a < 0 ? a + Math.PI * 2 : a;
};

/** Senta os adversários pela ordem dos ponteiros do relógio, a começar à esquerda do jogador. */
export function seatPlayers(playerCount: number, layout: Layout, seed: number, wanted: readonly CharacterId[] = []): Seating {
  const random = createRandom(seed ^ 0xca57);
  const rest = CHARACTERS.filter((id) => !wanted.includes(id)).sort(() => random() - 0.5);
  const cast = [...wanted, ...rest].slice(0, Math.min(3, playerCount - 1));
  const sitters: Sitter[] = [
    ...cast.map((id) => ({ kind: 'character', id }) as const),
    ...Array.from({ length: Math.max(0, playerCount - 4) }, (_, index) => ({ kind: 'guest', index }) as const),
  ].sort((a, b) => angle(seatOf(a, layout)) - angle(seatOf(b, layout)));
  return {
    sitters: new Map(sitters.map((sitter, i) => [`P${i + 2}`, sitter])),
    rivals: sitters.map((sitter) =>
      sitter.kind === 'character'
        ? { name: CAST[sitter.id].short, ...CAST[sitter.id].play }
        : { name: CAT_NAMES[sitter.index % CAT_NAMES.length]!, recall: 0.5, haste: 1.05 },
    ),
    audience: CHARACTERS.filter((id) => !cast.includes(id)),
  };
}

export function seatOf(sitter: Sitter, layout: Layout): Seat {
  return sitter.kind === 'character' ? layout.cast[sitter.id] : layout.guests[sitter.index]!;
}
