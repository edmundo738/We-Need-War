import type { Arsenal } from './arsenal.ts';
import type { Card, CardId } from './cards.ts';
import type { CardLedger, PlayerId } from './ledger.ts';
import type { Combination } from './ranking.ts';

export type Phase =
  | 'SETUP'
  | 'PAIR_PHASE'
  | 'PAIR_TURN'
  | 'PAIR_MATCH_FOUND'
  | 'PAIR_MISS'
  | 'PAIR_LEFTOVERS'
  | 'AGREEMENT_PROPOSAL'
  | 'TAKE_WHAT_YOU_CAN'
  | 'PHASE_TRANSITION'
  | 'WAR_ROUND'
  | 'WAR_RITUAL'
  | 'WAR_REVEAL'
  | 'WAR_EXTENSION'
  | 'WAR_REWARD'
  | 'ELIMINATION'
  | 'GAME_OVER';

/** Únicas transições permitidas. Qualquer outra é um erro do motor. */
export const TRANSITIONS: Readonly<Record<Phase, readonly Phase[]>> = {
  SETUP: ['PAIR_PHASE'],
  PAIR_PHASE: ['PAIR_TURN'],
  PAIR_TURN: ['PAIR_MATCH_FOUND', 'PAIR_MISS', 'AGREEMENT_PROPOSAL'],
  PAIR_MATCH_FOUND: ['PAIR_TURN', 'PAIR_LEFTOVERS'],
  PAIR_MISS: ['PAIR_TURN', 'TAKE_WHAT_YOU_CAN'],
  PAIR_LEFTOVERS: ['AGREEMENT_PROPOSAL', 'PHASE_TRANSITION'],
  AGREEMENT_PROPOSAL: ['TAKE_WHAT_YOU_CAN', 'PHASE_TRANSITION'],
  TAKE_WHAT_YOU_CAN: ['PHASE_TRANSITION'],
  PHASE_TRANSITION: ['WAR_ROUND', 'ELIMINATION', 'GAME_OVER'],
  WAR_ROUND: ['WAR_ROUND', 'WAR_RITUAL', 'WAR_REWARD', 'ELIMINATION'],
  WAR_RITUAL: ['WAR_REVEAL', 'WAR_REWARD'],
  WAR_REVEAL: ['WAR_EXTENSION', 'WAR_REWARD', 'ELIMINATION'],
  WAR_EXTENSION: ['WAR_REVEAL', 'WAR_REWARD'],
  WAR_REWARD: ['WAR_ROUND', 'ELIMINATION'],
  ELIMINATION: ['WAR_ROUND', 'GAME_OVER'],
  GAME_OVER: [],
};

export interface Player {
  readonly id: PlayerId;
  readonly arsenal: Arsenal;
  /** Classificação final. `null` enquanto está em jogo. */
  place: number | null;
}

export interface TableCard {
  readonly card: CardId;
  /** Uma vez `true`, nunca volta a `false`. */
  faceUp: boolean;
}

export interface PairTurn {
  playerId: PlayerId;
  /** Primeira carta escolhida nesta tentativa. */
  first: { slot: number; revealedNow: boolean } | null;
  second: number | null;
}

export interface Agreement {
  readonly proposer: PlayerId;
  readonly recipient: PlayerId;
  readonly votes: Map<PlayerId, boolean>;
}

export type RoundOutcome =
  | { readonly kind: 'win'; readonly winner: PlayerId; readonly card: Card }
  | { readonly kind: 'war'; readonly contenders: readonly PlayerId[]; readonly card: Card };

export interface Round {
  readonly number: number;
  /** Quem tem de jogar, por ordem de mesa. */
  readonly expected: readonly PlayerId[];
  readonly plays: Map<PlayerId, CardId>;
  outcome: RoundOutcome | null;
  /** As cartas já saíram da mesa; o que fica aqui é só o histórico. */
  collected: boolean;
}

/** 'exhausted' = ficou sem cartas para continuar e por isso perdeu o confronto. */
export type WarStatus = 'contending' | 'beaten' | 'exhausted' | 'winner';

export interface WarParticipant {
  readonly playerId: PlayerId;
  status: WarStatus;
}

export interface RitualPlay {
  readonly visible: CardId;
  /** `null` quando só havia uma carta no arsenal. */
  readonly hidden: CardId | null;
  hiddenRevealed: boolean;
}

export type RitualOutcome =
  | { readonly kind: 'win'; readonly winner: PlayerId }
  | { readonly kind: 'tie'; readonly players: readonly PlayerId[] };

export interface WarRitual {
  /** 1 = ritual inicial; 2 ou mais = prolongamentos da mesma guerra. */
  readonly stage: number;
  readonly contenders: readonly PlayerId[];
  readonly plays: Map<PlayerId, RitualPlay>;
  visibleOutcome: RitualOutcome | null;
  combinations: Map<PlayerId, Combination>;
  combinationOutcome: RitualOutcome | null;
}

/** Um prolongamento é um ritual que continua a guerra existente. */
export type WarContinuation = WarRitual;

export type DemandChoice = 'top-top' | 'bottom-bottom' | 'top-bottom' | 'waive';

export interface War {
  readonly participants: WarParticipant[];
  /** O ritual inicial seguido dos prolongamentos. */
  readonly rituals: (WarRitual | WarContinuation)[];
  winner: PlayerId | null;
  /** Adversários a quem o vencedor ainda pode exigir cartas. */
  pendingDemands: PlayerId[];
}

export interface PotCard {
  readonly card: CardId;
  /** Se chegou a estar virada para cima. */
  readonly seen: boolean;
}

export interface EliminationGroup {
  readonly players: readonly PlayerId[];
  readonly place: number;
  /** Ronda em que ficaram sem cartas; 0 = não chegaram à fase GUERRA!. */
  readonly round: number;
}

export interface GameResult {
  /** 'full-deck' = vitória imediata na Fase I, com as 52 cartas. */
  readonly kind: 'survivor' | 'full-deck' | 'nobody-left';
  readonly winners: readonly PlayerId[];
}

export interface GameState {
  phase: Phase;
  /** Por ordem de mesa. */
  readonly players: readonly Player[];
  readonly ledger: CardLedger;
  deck: CardId[];
  /** Cada posição da mesa; `null` depois de a carta sair. */
  readonly table: (TableCard | null)[];
  starter: number;
  turn: PairTurn | null;
  agreement: Agreement | null;
  roundNumber: number;
  round: Round | null;
  war: War | null;
  /** Cartas de uma guerra sem vencedor, à espera de quem vencer a ronda seguinte. */
  pot: PotCard[];
  readonly eliminations: EliminationGroup[];
  result: GameResult | null;
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({ ...player, arsenal: player.arsenal.clone() })),
    ledger: state.ledger.clone(),
    deck: [...state.deck],
    table: state.table.map((entry) => entry && { ...entry }),
    turn: state.turn && { ...state.turn, first: state.turn.first && { ...state.turn.first } },
    agreement: state.agreement && { ...state.agreement, votes: new Map(state.agreement.votes) },
    round: state.round && { ...state.round, plays: new Map(state.round.plays) },
    war: state.war && {
      ...state.war,
      participants: state.war.participants.map((participant) => ({ ...participant })),
      rituals: state.war.rituals.map(cloneRitual),
      pendingDemands: [...state.war.pendingDemands],
    },
    pot: [...state.pot],
    eliminations: [...state.eliminations],
  };
}

function cloneRitual(ritual: WarRitual): WarRitual {
  return {
    ...ritual,
    plays: new Map([...ritual.plays].map(([id, play]) => [id, { ...play }])),
    combinations: new Map(ritual.combinations),
  };
}
