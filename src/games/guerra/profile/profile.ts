import type { CharacterId } from '../cast/characters.ts';
import type { ThemeId } from '../stage/themes.ts';
import type { Speed } from '../session/session.ts';

/** O que fica guardado neste browser: preferências e partidas terminadas. */

export interface Settings {
  readonly players: number;
  /** Quem se senta de certeza quando não cabem as três. `null` deixa ao acaso. */
  readonly rival: CharacterId | null;
  readonly theme: ThemeId;
  readonly speed: Speed;
  readonly music: number;
  readonly effects: number;
  readonly voices: number;
  /** Puxa sozinho as cartas em que não há escolha. */
  readonly auto: boolean;
  /** Um toque joga, sem ser preciso arrastar. */
  readonly taps: boolean;
  /** Sem tremores nem deriva da câmara. */
  readonly calm: boolean;
}

export interface MatchRecord {
  readonly at: number;
  readonly seed: number;
  readonly players: number;
  readonly place: number;
  readonly winner: string;
  readonly rounds: number;
  readonly wars: number;
  /** Guerras em que o jogador entrou e as que venceu. */
  readonly fought: number;
  readonly won: number;
  readonly theme: ThemeId;
  readonly standings: readonly { readonly name: string; readonly place: number }[];
}

export const DEFAULTS: Settings = {
  players: 4, rival: null, theme: 'toquio', speed: 1, music: 0.5, effects: 0.8, voices: 0.7, auto: false, taps: false, calm: false,
};

const SETTINGS = 'guerra.settings';
const HISTORY = 'guerra.history';
const LIMIT = 100;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    // Armazenamento bloqueado ou estragado: joga-se na mesma, só não fica guardado.
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Idem.
  }
}

export function loadSettings(): Settings {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { ...DEFAULTS, calm: reduced, ...read<Partial<Settings>>(SETTINGS, {}) };
}

export function saveSettings(settings: Settings): void {
  write(SETTINGS, settings);
}

export function loadHistory(): readonly MatchRecord[] {
  const list = read<MatchRecord[]>(HISTORY, []);
  if (!Array.isArray(list)) return [];
  // Partidas guardadas antes de a Nami ter o nome certo. Sem isto apareceria duas vezes no ranking.
  return list.map((match) => ({
    ...match,
    winner: match.winner === 'Hinami' ? 'Nami' : match.winner,
    standings: match.standings.map((seat) => (seat.name === 'Hinami' ? { ...seat, name: 'Nami' } : seat)),
  }));
}

export function recordMatch(match: MatchRecord): readonly MatchRecord[] {
  const next = [match, ...loadHistory()].slice(0, LIMIT);
  write(HISTORY, next);
  return next;
}

export function clearHistory(): void {
  write(HISTORY, []);
}

export interface Standing {
  readonly name: string;
  readonly games: number;
  readonly wins: number;
  /** Lugar médio, em que 1 é o melhor. */
  readonly average: number;
}

/** Quantas partidas acabaste contra alguém, e em quantas essa pessoa ficou à tua frente. */
export function rivalry(history: readonly MatchRecord[], name: string): { games: number; ahead: number } {
  let games = 0;
  let ahead = 0;
  for (const { place, standings: table } of history) {
    const seat = table.find((entry) => entry.name === name);
    if (!seat) continue;
    games++;
    if (seat.place < place) ahead++;
  }
  return { games, ahead };
}

/** Classificação geral, contada a partir das partidas guardadas. */
export function standings(history: readonly MatchRecord[]): Standing[] {
  const totals = new Map<string, { games: number; wins: number; places: number }>();
  for (const { standings: table } of history) {
    for (const { name, place } of table) {
      const entry = totals.get(name) ?? { games: 0, wins: 0, places: 0 };
      totals.set(name, { games: entry.games + 1, wins: entry.wins + (place === 1 ? 1 : 0), places: entry.places + place });
    }
  }
  return [...totals]
    .map(([name, { games, wins, places }]) => ({ name, games, wins, average: places / games }))
    .sort((a, b) => b.wins - a.wins || a.average - b.average || b.games - a.games);
}
