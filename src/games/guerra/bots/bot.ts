import {
  rankStrength,
  type Card,
  type Command,
  type DemandChoice,
  type GuerraEvent,
  type PlayerId,
  type PublicView,
  type Random,
} from '../engine/index.ts';
import { ArsenalMemory } from './memory.ts';

const UNKNOWN_CARD_VALUE = 8;

export interface BotOptions {
  readonly id: PlayerId;
  readonly players: readonly PlayerId[];
  readonly random: Random;
  /** Qualidade da memória, de 0 a 1. */
  readonly recall?: number;
}

/**
 * Adversário automático. Decide só com a vista pública e com o que se lembra do
 * que viu; não tem acesso ao estado do motor.
 */
export class Bot {
  readonly id: PlayerId;
  readonly #random: Random;
  readonly #memory: ArsenalMemory;

  constructor({ id, players, random, recall = 0.6 }: BotOptions) {
    this.id = id;
    this.#random = random;
    this.#memory = new ArsenalMemory(players, recall, random);
  }

  observe(event: GuerraEvent): void {
    this.#memory.observe(event);
  }

  /** O comando que este jogador quer dar agora, ou `null` se não lhe cabe agir. */
  decide(view: PublicView): Command | null {
    const playerId = this.id;
    switch (view.phase) {
      case 'PAIR_TURN':
        return view.turn?.playerId === playerId ? this.#searchPair(view) : null;
      case 'PAIR_LEFTOVERS':
        return view.turn?.playerId === playerId ? { type: 'COLLECT_LEFTOVERS', playerId } : null;
      case 'AGREEMENT_PROPOSAL':
        return view.agreement?.votes.some((vote) => vote.playerId === playerId && vote.accept === null)
          ? { type: 'VOTE', playerId, accept: this.#acceptsAgreement(view) }
          : null;
      case 'TAKE_WHAT_YOU_CAN':
        return { type: 'GRAB_CARD', playerId, slot: this.#slotToGrab(view) };
      case 'WAR_ROUND':
        return view.round?.plays.some((play) => play.playerId === playerId && !play.card)
          ? { type: 'PLAY_OLDEST', playerId }
          : null;
      case 'WAR_RITUAL':
      case 'WAR_EXTENSION':
        return view.war?.rituals
          .at(-1)
          ?.plays.some((play) => play.playerId === playerId && !play.visible)
          ? { type: 'PLACE_RITUAL', playerId }
          : null;
      case 'WAR_REWARD': {
        const opponentId = view.war?.winner === playerId ? view.war.pendingDemands[0] : undefined;
        return opponentId
          ? { type: 'DEMAND', playerId, opponentId, choice: this.#bestDemand(opponentId) }
          : null;
      }
      default:
        return null;
    }
  }

  #searchPair(view: PublicView): Command {
    const playerId = this.id;
    const [selected] = view.turn!.selected;
    const visible = view.table.flatMap((entry, slot) =>
      entry.state === 'up' && slot !== selected ? [{ slot, suit: entry.card.suit }] : [],
    );
    const faceDown = view.table.flatMap((entry, slot) => (entry.state === 'down' ? [slot] : []));

    if (selected !== undefined) {
      const first = view.table[selected]!;
      const match = visible.find(({ suit }) => first.state === 'up' && suit === first.card.suit);
      const slot = match?.slot ?? this.#pick(faceDown) ?? this.#pick(visible)!.slot;
      return { type: 'PICK_CARD', playerId, slot };
    }

    const ready = visible.find(({ slot, suit }) =>
      visible.some((other) => other.slot !== slot && other.suit === suit),
    );
    if (ready) return { type: 'PICK_CARD', playerId, slot: ready.slot };
    if (view.turn!.canPropose && view.weakest.includes(playerId) && this.#random() < 0.5) {
      return { type: 'PROPOSE_AGREEMENT', playerId, recipientId: playerId };
    }
    return { type: 'PICK_CARD', playerId, slot: this.#pick(faceDown)! };
  }

  /** Aceita se ganha com isso ou se há pouco a perder na mesa. */
  #acceptsAgreement(view: PublicView): boolean {
    const { proposer, recipient } = view.agreement!;
    if (recipient === this.id || proposer === this.id) return true;
    const strongOnTable = view.table.filter(
      (entry) => entry.state === 'up' && (entry.card.rank === 'A' || entry.card.rank === '7'),
    ).length;
    return this.#random() < 0.95 - 0.06 * view.cardsOnTable - 0.25 * strongOnTable;
  }

  #slotToGrab(view: PublicView): number {
    const wanted = view.table.flatMap((entry, slot) => {
      if (entry.state === 'empty') return [];
      const value = entry.state === 'up' ? cardValue(entry.card) : UNKNOWN_CARD_VALUE;
      return [{ slot, value: value + this.#random() * 4 }];
    });
    return wanted.reduce((best, option) => (option.value > best.value ? option : best)).slot;
  }

  #bestDemand(opponent: PlayerId): DemandChoice {
    const pile = this.#memory.pileOf(opponent);
    const worth = (index: number): number => {
      const card = pile.at(index);
      return card ? cardValue(card) : UNKNOWN_CARD_VALUE;
    };
    const options: { choice: DemandChoice; value: number }[] = [
      { choice: 'top-top', value: worth(-1) + worth(-2) },
      { choice: 'bottom-bottom', value: worth(0) + worth(1) },
      { choice: 'top-bottom', value: worth(-1) + worth(0) },
    ];
    const best = Math.max(...options.map(({ value }) => value));
    return this.#pick(options.filter(({ value }) => value === best))!.choice;
  }

  #pick<T>(items: readonly T[]): T | undefined {
    return items[Math.floor(this.#random() * items.length)];
  }
}

function cardValue(card: Card): number {
  if (card.rank === 'A') return 22;
  if (card.rank === '7') return 17;
  return rankStrength(card.rank);
}
