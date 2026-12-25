import { cardById, type Card } from './cards.ts';
import type { PlayerId } from './ledger.ts';
import { occupiedSlots, RUSH_LIMIT, weakestPlayers } from './pairs.ts';
import type { Combination } from './ranking.ts';
import type { GameResult, GameState, Phase, RoundOutcome, WarStatus } from './state.ts';

/**
 * Tudo o que se vê à mesa, e nada mais. É igual para todos: nem o dono de um
 * arsenal conhece as cartas que lá tem. Interface e adversários só recebem isto.
 */
export interface PublicView {
  readonly phase: Phase;
  readonly players: readonly PlayerView[];
  readonly table: readonly TableSlotView[];
  readonly cardsOnTable: number;
  readonly turn: {
    readonly playerId: PlayerId;
    readonly selected: readonly number[];
    /** A primeira carta ainda pode ser trocada, porque já estava à vista. */
    readonly canReselect: boolean;
    readonly canPropose: boolean;
  } | null;
  /** Quem pode receber as cartas num acordo. */
  readonly weakest: readonly PlayerId[];
  readonly agreement: {
    readonly proposer: PlayerId;
    readonly recipient: PlayerId;
    readonly votes: readonly { readonly playerId: PlayerId; readonly accept: boolean | null }[];
  } | null;
  readonly round: {
    readonly number: number;
    readonly plays: readonly { readonly playerId: PlayerId; readonly card: Card | null }[];
    readonly outcome: RoundOutcome | null;
    readonly collected: boolean;
  } | null;
  readonly war: WarView | null;
  /** Cartas acumuladas de uma guerra que ficou sem vencedor. */
  readonly potSize: number;
  /** Estados que só precisam de `ADVANCE`, sem decisão de nenhum jogador. */
  readonly canAdvance: boolean;
  readonly result: GameResult | null;
}

export interface PlayerView {
  readonly id: PlayerId;
  readonly arsenalSize: number;
  readonly place: number | null;
}

export type TableSlotView =
  | { readonly state: 'empty' }
  | { readonly state: 'down' }
  | { readonly state: 'up'; readonly card: Card };

export interface WarView {
  readonly participants: readonly { readonly playerId: PlayerId; readonly status: WarStatus }[];
  readonly rituals: readonly RitualView[];
  readonly winner: PlayerId | null;
  readonly pendingDemands: readonly PlayerId[];
}

export interface RitualView {
  readonly stage: number;
  readonly plays: readonly {
    readonly playerId: PlayerId;
    readonly visible: Card | null;
    readonly hidden: 'none' | 'face-down' | Card;
    readonly combination: Combination | null;
  }[];
  /** Quem está empatado ou venceu, depois da última comparação feita. */
  readonly leaders: readonly PlayerId[] | null;
}

export function publicView(state: GameState): PublicView {
  const { turn, agreement, round, war } = state;
  const cardsOnTable = occupiedSlots(state).length;
  const deciding = state.phase === 'PAIR_TURN' || state.phase === 'PAIR_LEFTOVERS';
  return {
    phase: state.phase,
    players: state.players.map(({ id, arsenal, place }) => ({ id, arsenalSize: arsenal.size, place })),
    table: state.table.map((entry) => {
      if (!entry) return { state: 'empty' };
      return entry.faceUp ? { state: 'up', card: cardById(entry.card) } : { state: 'down' };
    }),
    cardsOnTable,
    turn: turn && {
      playerId: turn.playerId,
      selected: [turn.first?.slot, turn.second].filter((slot) => slot != null),
      canReselect: turn.first !== null && !turn.first.revealedNow && turn.second === null,
      canPropose: deciding && turn.first === null && cardsOnTable <= RUSH_LIMIT,
    },
    weakest: weakestPlayers(state),
    agreement: agreement && {
      proposer: agreement.proposer,
      recipient: agreement.recipient,
      votes: state.players.map(({ id }) => ({
        playerId: id,
        accept: agreement.votes.get(id) ?? null,
      })),
    },
    round: round && {
      number: round.number,
      plays: round.expected.map((playerId) => {
        const card = round.plays.get(playerId);
        return { playerId, card: card ? cardById(card) : null };
      }),
      outcome: round.outcome,
      collected: round.collected,
    },
    war: war && {
      participants: war.participants.map((participant) => ({ ...participant })),
      rituals: war.rituals.map(({ stage, contenders, plays, combinations, visibleOutcome, combinationOutcome }) => {
        const outcome = combinationOutcome ?? visibleOutcome;
        return {
          stage,
          plays: contenders.map((playerId) => {
            const play = plays.get(playerId);
            return {
              playerId,
              visible: play ? cardById(play.visible) : null,
              hidden: !play?.hidden
                ? 'none'
                : play.hiddenRevealed
                  ? cardById(play.hidden)
                  : 'face-down',
              combination: combinations.get(playerId) ?? null,
            };
          }),
          leaders: outcome && (outcome.kind === 'win' ? [outcome.winner] : [...outcome.players]),
        };
      }),
      winner: war.winner,
      pendingDemands: [...war.pendingDemands],
    },
    potSize: state.pot.length,
    canAdvance: canAdvance(state),
    result: state.result,
  };
}

function canAdvance(state: GameState): boolean {
  switch (state.phase) {
    case 'PAIR_PHASE':
    case 'PAIR_MATCH_FOUND':
    case 'PAIR_MISS':
    case 'PHASE_TRANSITION':
    case 'WAR_REVEAL':
    case 'ELIMINATION':
      return true;
    case 'WAR_ROUND':
      return state.round!.outcome !== null;
    case 'WAR_RITUAL':
    case 'WAR_EXTENSION':
      return state.war!.rituals.at(-1)!.visibleOutcome !== null;
    case 'WAR_REWARD':
      return state.war!.pendingDemands.length === 0;
    default:
      return false;
  }
}

