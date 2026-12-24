import type { Card } from './cards.ts';
import type { PlayerId } from './ledger.ts';
import type { Combination } from './ranking.ts';
import type { DemandChoice, GameResult } from './state.ts';

/**
 * O que aconteceu, tal como qualquer pessoa sentada à mesa o veria.
 * Uma carta que ninguém viu aparece como `null`, nunca com a sua identidade.
 */
export type GuerraEvent =
  | { type: 'CARDS_DEALT'; count: number; starter: PlayerId }
  | { type: 'TURN_STARTED'; playerId: PlayerId; again: boolean }
  | { type: 'CARD_REVEALED'; playerId: PlayerId; slot: number; card: Card }
  | { type: 'CARD_SELECTED'; playerId: PlayerId; slot: number }
  | { type: 'SELECTION_CLEARED'; playerId: PlayerId }
  | { type: 'PAIR_FOUND'; playerId: PlayerId; cards: [Card, Card] }
  | { type: 'PAIR_MISSED'; playerId: PlayerId; cards: [Card, Card] }
  | { type: 'PAIR_COLLECTED'; playerId: PlayerId; cards: [Card, Card] }
  | { type: 'LEFTOVERS_REACHED'; playerId: PlayerId; count: number }
  | { type: 'LEFTOVERS_COLLECTED'; playerId: PlayerId; cards: (Card | null)[] }
  | { type: 'AGREEMENT_PROPOSED'; proposer: PlayerId; recipient: PlayerId; count: number }
  | { type: 'VOTE_CAST'; playerId: PlayerId; accept: boolean }
  | { type: 'AGREEMENT_ACCEPTED'; recipient: PlayerId; cards: (Card | null)[] }
  | { type: 'AGREEMENT_REFUSED'; by: PlayerId }
  | { type: 'RUSH_STARTED'; reason: 'miss' | 'refusal'; playerId: PlayerId; count: number }
  | { type: 'CARD_GRABBED'; playerId: PlayerId; slot: number; card: Card | null }
  | { type: 'PAIR_PHASE_ENDED' }
  | { type: 'ROUND_STARTED'; number: number; pot: number }
  | { type: 'CARD_PLAYED'; playerId: PlayerId; card: Card }
  | { type: 'ROUND_WON'; playerId: PlayerId; card: Card; count: number }
  | { type: 'WAR_STARTED'; contenders: PlayerId[]; card: Card }
  | { type: 'RITUAL_OPENED'; stage: number; contenders: PlayerId[] }
  | { type: 'CONTENDER_EXHAUSTED'; playerId: PlayerId; stage: number }
  | { type: 'RITUAL_PLACED'; playerId: PlayerId; stage: number; visible: Card; hasHidden: boolean }
  | { type: 'VISIBLE_COMPARED'; stage: number; card: Card; leaders: PlayerId[] }
  | { type: 'HIDDEN_REVEALED'; stage: number; playerId: PlayerId; card: Card }
  | {
      type: 'COMBINATIONS_COMPARED';
      stage: number;
      combinations: { playerId: PlayerId; combination: Combination }[];
      leaders: PlayerId[];
    }
  | {
      type: 'WAR_WON';
      playerId: PlayerId;
      by: 'visible' | 'combination' | 'exhaustion';
      stages: number;
    }
  | { type: 'WAR_UNRESOLVED'; contenders: PlayerId[]; pot: number }
  /** `cards` pela ordem de entrada no arsenal, do fundo para o topo. */
  | { type: 'PRIZE_COLLECTED'; playerId: PlayerId; cards: (Card | null)[] }
  | {
      type: 'CARDS_DEMANDED';
      playerId: PlayerId;
      opponentId: PlayerId;
      choice: DemandChoice;
      /** De onde saiu cada carta, por ordem. As cartas mudam de mãos sem serem vistas. */
      taken: ('top' | 'bottom')[];
    }
  | { type: 'PLAYERS_ELIMINATED'; players: PlayerId[]; place: number }
  | { type: 'GAME_ENDED'; result: GameResult };
