import { cardById, DECK_SIZE, type CardId } from './cards.ts';
import { RuleError } from './commands.ts';
import type { GuerraEvent } from './events.ts';
import type { Location, PlayerId } from './ledger.ts';
import {
  compareCombinations,
  evaluateCombination,
  leaders,
  rankStrength,
} from './ranking.ts';
import type { DemandChoice, GameState, RitualOutcome, WarRitual } from './state.ts';
import {
  activePlayers,
  addToArsenal,
  drawOldestTo,
  enter,
  ifSeen,
  playerOf,
  requirePhase,
  type Transaction,
} from './transaction.ts';

/** Fase II: rondas, guerras, prémios e eliminações. */

/** Fim da Fase I: quem ficou com zero cartas sai; com as 52, vence logo ali. */
export function leavePairPhase(tx: Transaction): void {
  const { state } = tx;
  const fullDeck = state.players.find((player) => player.arsenal.size === DECK_SIZE);
  if (!fullDeck) {
    settle(tx);
    return;
  }
  const others = state.players.filter((player) => player !== fullDeck);
  for (const player of others) player.place = 2;
  fullDeck.place = 1;
  state.eliminations.push({ players: others.map(({ id }) => id), place: 2, round: 0 });
  enter(tx, 'GAME_OVER');
  state.result = { kind: 'full-deck', winners: [fullDeck.id] };
  tx.events.push({ type: 'GAME_ENDED', result: state.result });
}

export function playOldest(tx: Transaction, playerId: PlayerId): void {
  const { state } = tx;
  const player = playerOf(state, playerId);
  requirePhase(tx, 'WAR_ROUND');
  const round = state.round!;
  if (!round.expected.includes(playerId)) {
    throw new RuleError('NOT_PARTICIPATING', 'Esse jogador já não está em jogo.');
  }
  if (round.plays.has(playerId)) {
    throw new RuleError('ALREADY_PLAYED', 'Esse jogador já jogou a carta desta ronda.');
  }
  const card = drawOldestTo(tx, player, { zone: 'round', player: playerId });
  round.plays.set(playerId, card);
  tx.events.push({ type: 'CARD_PLAYED', playerId, card: cardById(card) });
  if (round.plays.size === round.expected.length) compareRound(tx);
}

function compareRound(tx: Transaction): void {
  const round = tx.state.round!;
  const plays = round.expected.map((playerId) => ({
    playerId,
    card: cardById(round.plays.get(playerId)!),
  }));
  const best = leaders(plays, (a, b) => rankStrength(a.card.rank) - rankStrength(b.card.rank));
  const top = best[0]!;
  if (best.length === 1) {
    round.outcome = { kind: 'win', winner: top.playerId, card: top.card };
    tx.events.push({
      type: 'ROUND_WON',
      playerId: top.playerId,
      card: top.card,
      count: plays.length + tx.state.pot.length,
    });
  } else {
    const contenders = best.map(({ playerId }) => playerId);
    round.outcome = { kind: 'war', contenders, card: top.card };
    tx.events.push({ type: 'WAR_STARTED', contenders, card: top.card });
  }
}

/** Resolve a ronda já comparada: entrega as cartas ou abre a guerra. */
export function resolveRound(tx: Transaction): void {
  const { state } = tx;
  const outcome = state.round!.outcome;
  if (!outcome) throw unresolved('Ainda há jogadores por jogar.');
  if (outcome.kind === 'win') {
    collectPrize(tx, outcome.winner);
    settle(tx);
    return;
  }
  state.war = {
    participants: outcome.contenders.map((playerId) => ({ playerId, status: 'contending' })),
    rituals: [],
    winner: null,
    pendingDemands: [],
  };
  openRitual(tx, outcome.contenders);
}

/** Abre o ritual inicial ou um prolongamento da mesma guerra. */
function openRitual(tx: Transaction, contenders: readonly PlayerId[]): void {
  const { state } = tx;
  const war = state.war!;
  const stage = war.rituals.length + 1;

  const able = contenders.filter((id) => playerOf(state, id).arsenal.size > 0);
  for (const playerId of contenders) {
    if (able.includes(playerId)) continue;
    setStatus(state, playerId, 'exhausted');
    tx.events.push({ type: 'CONTENDER_EXHAUSTED', playerId, stage });
  }

  if (able.length === 0) {
    leaveWarUnresolved(tx, contenders);
    return;
  }
  if (able.length === 1) {
    winWar(tx, able[0]!, 'exhaustion');
    return;
  }
  war.rituals.push({
    stage,
    contenders: able,
    plays: new Map(),
    visibleOutcome: null,
    combinations: new Map(),
    combinationOutcome: null,
  });
  enter(tx, stage === 1 ? 'WAR_RITUAL' : 'WAR_EXTENSION');
  tx.events.push({ type: 'RITUAL_OPENED', stage, contenders: [...able] });
}

/** Põe a carta escondida e a visível. Com uma só carta no arsenal, vai a visível. */
export function placeRitual(tx: Transaction, playerId: PlayerId): void {
  const { state } = tx;
  const player = playerOf(state, playerId);
  requirePhase(tx, 'WAR_RITUAL', 'WAR_EXTENSION');
  const ritual = currentRitual(state);
  if (!ritual.contenders.includes(playerId)) {
    throw new RuleError('NOT_PARTICIPATING', 'Esse jogador não participa nesta guerra.');
  }
  if (ritual.plays.has(playerId)) {
    throw new RuleError('ALREADY_PLAYED', 'Esse jogador já pôs as cartas do ritual.');
  }
  const { stage } = ritual;
  const at = (face: 'hidden' | 'visible'): Location => ({ zone: 'ritual', player: playerId, stage, face });
  const hidden = player.arsenal.size >= 2 ? drawOldestTo(tx, player, at('hidden')) : null;
  const visible = drawOldestTo(tx, player, at('visible'));
  ritual.plays.set(playerId, { visible, hidden, hiddenRevealed: false });
  tx.events.push({
    type: 'RITUAL_PLACED',
    playerId,
    stage,
    visible: cardById(visible),
    hasHidden: hidden !== null,
  });
  if (ritual.plays.size === ritual.contenders.length) compareVisible(tx, ritual);
}

function compareVisible(tx: Transaction, ritual: WarRitual): void {
  const plays = ritual.contenders.map((playerId) => ({
    playerId,
    card: cardById(ritual.plays.get(playerId)!.visible),
  }));
  const best = leaders(plays, (a, b) => rankStrength(a.card.rank) - rankStrength(b.card.rank));
  ritual.visibleOutcome = outcomeOf(best.map(({ playerId }) => playerId));
  dropBeaten(tx.state, ritual.contenders, best);
  tx.events.push({
    type: 'VISIBLE_COMPARED',
    stage: ritual.stage,
    card: best[0]!.card,
    leaders: best.map(({ playerId }) => playerId),
  });
}

/** Cartas visíveis comparadas: há vencedor, ou os empatados revelam as escondidas. */
export function resolveRitual(tx: Transaction): void {
  const { state } = tx;
  const ritual = currentRitual(state);
  const outcome = ritual.visibleOutcome;
  if (!outcome) throw unresolved('Ainda há participantes por pôr as cartas do ritual.');
  if (outcome.kind === 'win') {
    winWar(tx, outcome.winner, 'visible');
    return;
  }

  enter(tx, 'WAR_REVEAL');
  for (const playerId of outcome.players) {
    const play = ritual.plays.get(playerId)!;
    if (play.hidden) {
      play.hiddenRevealed = true;
      tx.events.push({
        type: 'HIDDEN_REVEALED',
        stage: ritual.stage,
        playerId,
        card: cardById(play.hidden),
      });
    }
    ritual.combinations.set(
      playerId,
      evaluateCombination(cardById(play.visible), play.hidden && cardById(play.hidden)),
    );
  }
  const scored = [...ritual.combinations].map(([playerId, combination]) => ({ playerId, combination }));
  const best = leaders(scored, (a, b) => compareCombinations(a.combination, b.combination));
  ritual.combinationOutcome = outcomeOf(best.map(({ playerId }) => playerId));
  dropBeaten(state, outcome.players, best);
  tx.events.push({
    type: 'COMBINATIONS_COMPARED',
    stage: ritual.stage,
    combinations: scored,
    leaders: best.map(({ playerId }) => playerId),
  });
}

/** Combinações comparadas: há vencedor, ou a mesma guerra prolonga-se. */
export function resolveReveal(tx: Transaction): void {
  const outcome = currentRitual(tx.state).combinationOutcome!;
  if (outcome.kind === 'win') winWar(tx, outcome.winner, 'combination');
  else openRitual(tx, outcome.players);
}

function winWar(
  tx: Transaction,
  winner: PlayerId,
  by: Extract<GuerraEvent, { type: 'WAR_WON' }>['by'],
): void {
  const { state } = tx;
  const war = state.war!;
  enter(tx, 'WAR_REWARD');
  war.winner = winner;
  setStatus(state, winner, 'winner');
  tx.events.push({ type: 'WAR_WON', playerId: winner, by, stages: war.rituals.length });
  collectPrize(tx, winner);
  war.pendingDemands = war.participants
    .map(({ playerId }) => playerId)
    .filter((id) => id !== winner && playerOf(state, id).arsenal.size > 0);
}

/** Exigência do vencedor: até duas cartas por adversário, uma só vez por guerra. */
export function demand(
  tx: Transaction,
  playerId: PlayerId,
  opponentId: PlayerId,
  choice: DemandChoice,
): void {
  const { state } = tx;
  const winner = playerOf(state, playerId);
  const opponent = playerOf(state, opponentId);
  requirePhase(tx, 'WAR_REWARD');
  const war = state.war!;
  if (war.winner !== playerId) {
    throw new RuleError('NOT_WAR_WINNER', 'Só quem venceu a guerra pode exigir cartas.');
  }
  if (!war.pendingDemands.includes(opponentId)) {
    throw new RuleError(
      'NOT_WAR_OPPONENT',
      'Só se exige a adversários desta guerra, uma única vez, e se ainda tiverem cartas.',
    );
  }
  war.pendingDemands = war.pendingDemands.filter((id) => id !== opponentId);

  const wanted: ('top' | 'bottom')[] =
    choice === 'waive' ? [] : (choice.split('-') as ('top' | 'bottom')[]);
  const cards: CardId[] = [];
  const taken: ('top' | 'bottom')[] = [];
  for (const end of wanted) {
    const card = end === 'top' ? opponent.arsenal.takeFromTop() : opponent.arsenal.takeFromBottom();
    if (!card) break;
    cards.push(card);
    taken.push(end);
  }
  addToArsenal(
    tx,
    winner,
    cards.map((card) => ({ card, from: { zone: 'arsenal', player: opponentId } })),
  );
  tx.events.push({ type: 'CARDS_DEMANDED', playerId, opponentId, choice, taken });
}

export function finishWar(tx: Transaction): void {
  if (tx.state.war!.pendingDemands.length > 0) {
    throw unresolved('O vencedor ainda tem cartas a exigir.');
  }
  settle(tx);
}

export function leaveElimination(tx: Transaction): void {
  const { state } = tx;
  const alive = activePlayers(state);
  if (alive.length > 1) {
    startRound(tx);
    return;
  }
  const survivor = alive[0];
  if (survivor) {
    // Cartas de uma guerra sem vencedor ficam para o único jogador que resta.
    if (state.pot.length > 0) givePot(tx, survivor.id);
    survivor.place = 1;
  }
  enter(tx, 'GAME_OVER');
  state.result = survivor
    ? { kind: 'survivor', winners: [survivor.id] }
    : { kind: 'nobody-left', winners: state.eliminations.at(-1)!.players };
  tx.events.push({ type: 'GAME_ENDED', result: state.result });
}

/** Fim de uma ronda: elimina quem ficou a zero ou começa a ronda seguinte. */
function settle(tx: Transaction): void {
  const { state } = tx;
  const alive = activePlayers(state);
  const out = alive.filter((player) => player.arsenal.size === 0);
  if (out.length === 0) {
    startRound(tx);
    return;
  }
  // Quem sai ao mesmo tempo partilha a posição.
  const place = alive.length - out.length + 1;
  for (const player of out) player.place = place;
  const players = out.map(({ id }) => id);
  state.eliminations.push({ players, place, round: state.roundNumber });
  enter(tx, 'ELIMINATION');
  tx.events.push({ type: 'PLAYERS_ELIMINATED', players, place });
}

function startRound(tx: Transaction): void {
  const { state } = tx;
  state.roundNumber += 1;
  state.war = null;
  state.round = {
    number: state.roundNumber,
    expected: activePlayers(state).map(({ id }) => id),
    plays: new Map(),
    outcome: null,
    collected: false,
  };
  enter(tx, 'WAR_ROUND');
  tx.events.push({ type: 'ROUND_STARTED', number: state.roundNumber, pot: state.pot.length });
}

/** Todos ficaram sem cartas e empatados: o prémio acumula para a ronda seguinte. */
function leaveWarUnresolved(tx: Transaction, contenders: readonly PlayerId[]): void {
  const { state } = tx;
  const cards = cardsInDispute(state, contenders[0]!);
  for (const { card, from } of cards) state.ledger.move(card, from, { zone: 'pot' });
  state.pot.push(...cards.map(({ card, seen }) => ({ card, seen })));
  state.round!.collected = true;
  tx.events.push({ type: 'WAR_UNRESOLVED', contenders: [...contenders], pot: state.pot.length });
  settle(tx);
}

function collectPrize(tx: Transaction, winner: PlayerId): void {
  const { state } = tx;
  const cards = [...potCards(state), ...cardsInDispute(state, winner)];
  state.pot = [];
  state.round!.collected = true;
  addToArsenal(tx, playerOf(state, winner), cards);
  tx.events.push({
    type: 'PRIZE_COLLECTED',
    playerId: winner,
    cards: cards.map(({ card, seen }) => ifSeen(card, seen)),
  });
}

function givePot(tx: Transaction, winner: PlayerId): void {
  const cards = potCards(tx.state);
  tx.state.pot = [];
  addToArsenal(tx, playerOf(tx.state, winner), cards);
  tx.events.push({
    type: 'PRIZE_COLLECTED',
    playerId: winner,
    cards: cards.map(({ card, seen }) => ifSeen(card, seen)),
  });
}

interface DisputedCard {
  card: CardId;
  from: Location;
  seen: boolean;
}

function potCards(state: GameState): DisputedCard[] {
  return state.pot.map(({ card, seen }) => ({ card, seen, from: { zone: 'pot' } }));
}

/**
 * Cartas da ronda e da guerra pela ordem em que entram no arsenal: primeiro a
 * ronda, depois cada ritual. Dentro de cada passo começa-se em `first` e
 * segue-se a ordem da mesa.
 */
function cardsInDispute(state: GameState, first: PlayerId): DisputedCard[] {
  const round = state.round!;
  const start = round.expected.indexOf(first);
  const order = [...round.expected.slice(start), ...round.expected.slice(0, start)];
  const cards: DisputedCard[] = order.map((player) => ({
    card: round.plays.get(player)!,
    from: { zone: 'round', player },
    seen: true,
  }));
  for (const { stage, plays } of state.war?.rituals ?? []) {
    for (const player of order) {
      const play = plays.get(player);
      if (!play) continue;
      if (play.hidden) {
        cards.push({
          card: play.hidden,
          from: { zone: 'ritual', player, stage, face: 'hidden' },
          seen: play.hiddenRevealed,
        });
      }
      cards.push({
        card: play.visible,
        from: { zone: 'ritual', player, stage, face: 'visible' },
        seen: true,
      });
    }
  }
  return cards;
}

function currentRitual(state: GameState): WarRitual {
  return state.war!.rituals.at(-1)!;
}

function outcomeOf(best: readonly PlayerId[]): RitualOutcome {
  return best.length === 1 ? { kind: 'win', winner: best[0]! } : { kind: 'tie', players: best };
}

function dropBeaten(
  state: GameState,
  contenders: readonly PlayerId[],
  best: readonly { playerId: PlayerId }[],
): void {
  for (const playerId of contenders) {
    if (!best.some((leader) => leader.playerId === playerId)) setStatus(state, playerId, 'beaten');
  }
}

function setStatus(
  state: GameState,
  playerId: PlayerId,
  status: 'beaten' | 'exhausted' | 'winner',
): void {
  state.war!.participants.find((participant) => participant.playerId === playerId)!.status = status;
}

function unresolved(message: string): RuleError {
  return new RuleError('CARDS_UNRESOLVED', message);
}
