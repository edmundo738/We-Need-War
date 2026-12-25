import type { PlayerId } from './ledger.ts';
import type { DemandChoice } from './state.ts';

export type Command =
  /** Começa a partida: distribui as 52 cartas pela mesa. */
  | { type: 'START' }
  /** Avança um estado que não espera decisão de nenhum jogador. */
  | { type: 'ADVANCE' }
  | { type: 'PICK_CARD'; playerId: PlayerId; slot: number }
  | { type: 'COLLECT_LEFTOVERS'; playerId: PlayerId }
  | { type: 'PROPOSE_AGREEMENT'; playerId: PlayerId; recipientId: PlayerId }
  | { type: 'VOTE'; playerId: PlayerId; accept: boolean }
  | { type: 'GRAB_CARD'; playerId: PlayerId; slot: number }
  | { type: 'PLAY_OLDEST'; playerId: PlayerId }
  | { type: 'PLACE_RITUAL'; playerId: PlayerId }
  | { type: 'DEMAND'; playerId: PlayerId; opponentId: PlayerId; choice: DemandChoice };

export type RuleErrorCode =
  | 'WRONG_PHASE'
  | 'NOT_YOUR_TURN'
  | 'UNKNOWN_PLAYER'
  | 'EMPTY_SLOT'
  | 'CARD_ALREADY_TAKEN'
  | 'KNOWN_MISMATCH'
  | 'ATTEMPT_IN_PROGRESS'
  | 'TOO_MANY_CARDS'
  | 'NOT_WEAKEST'
  | 'ALREADY_VOTED'
  | 'ALREADY_PLAYED'
  | 'NOT_PARTICIPATING'
  | 'CARDS_UNRESOLVED'
  | 'NOT_WAR_WINNER'
  | 'NOT_WAR_OPPONENT';

/** Ação recusada pelas regras. O estado do jogo não muda. */
export class RuleError extends Error {
  override name = 'RuleError';
  readonly code: RuleErrorCode;

  constructor(code: RuleErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
