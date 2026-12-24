/**
 * Superfície pública do motor. Interface e adversários importam só daqui, e por
 * aqui não passa nada que revele cartas escondidas.
 */
export { SUITS, RANKS, FULL_DECK, DECK_SIZE } from './cards.ts';
export type { Card, CardId, Rank, Suit } from './cards.ts';
export type { Command, RuleErrorCode } from './commands.ts';
export { createGame, MAX_PLAYERS, MIN_PLAYERS } from './engine.ts';
export type { DispatchResult, GameOptions, GuerraEngine } from './engine.ts';
export type { GuerraEvent } from './events.ts';
export type { PlayerId } from './ledger.ts';
export { RUSH_LIMIT } from './pairs.ts';
export { compareCombinations, evaluateCombination, FAMILY_BONUS, rankStrength } from './ranking.ts';
export type { Combination } from './ranking.ts';
export { createRandom } from './rng.ts';
export type { Random } from './rng.ts';
export type { DemandChoice, GameResult, Phase, RoundOutcome, WarStatus } from './state.ts';
export type { PlayerView, PublicView, RitualView, TableSlotView, WarView } from './view.ts';
