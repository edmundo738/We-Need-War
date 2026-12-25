import type { Combination, DemandChoice, GuerraEvent } from '../engine/index.ts';
import { cardName, cards, does, listOf, rankName, SUIT_NAMES, to, type Speaker } from './words.ts';

export interface Announcement {
  readonly title: string;
  readonly detail: string;
}

/** Explica o que acabou de acontecer e porquê. `null` se não há nada de novo a dizer. */
export function narrate(events: readonly GuerraEvent[], speaker: Speaker): Announcement | null {
  let latest = null as Announcement | null;
  let carriedOver = '';
  for (const event of events) {
    const next = describe(event, speaker);
    if (!next) continue;
    // Quem ficou com as últimas cartas importa mais do que o fim da fase, que acontece na mesma jogada.
    if (event.type === 'PAIR_PHASE_ENDED' && latest) {
      latest = { ...latest, detail: `${latest.detail} Segue-se a GUERRA!` };
      continue;
    }
    // Uma guerra sem vencedor acaba sempre em eliminação: as duas notícias saem juntas.
    if (event.type === 'WAR_UNRESOLVED') carriedOver = `${next.detail} `;
    latest = event.type === 'PLAYERS_ELIMINATED' ? { ...next, detail: carriedOver + next.detail } : next;
  }
  return latest;
}

function describe(event: GuerraEvent, speaker: Speaker): Announcement | null {
  const { human } = speaker;
  const act = (id: string, you: string, other: string) => does(speaker, id, you, other);

  switch (event.type) {
    case 'CARDS_DEALT':
      return {
        title: `${event.count} cartas na mesa`,
        detail: `Duas da mesma família fazem par. ${act(event.starter, 'começas tu', 'começa')}.`,
      };
    case 'TURN_STARTED':
      if (event.playerId === human) {
        return event.again
          ? { title: 'Continuas a jogar', detail: 'Procura outro par da mesma família.' }
          : { title: 'É a tua vez', detail: 'Escolhe duas cartas da mesma família. O número não conta.' };
      }
      return {
        title: `Vez de ${speaker.name(event.playerId)}`,
        detail: event.again ? 'Acertou, por isso continua.' : 'Repara nas cartas que ficam à vista.',
      };
    case 'PAIR_FOUND': {
      const [first, second] = event.cards;
      return {
        title: `Par de ${SUIT_NAMES[first.suit]}`,
        detail: `${rankName(first.rank)} e ${rankName(second.rank)}. ${act(event.playerId, 'recolhes', 'recolhe')} as duas e ${event.playerId === human ? 'continuas' : 'continua'}.`,
      };
    }
    case 'PAIR_MISSED': {
      const [first, second] = event.cards;
      return {
        title: 'Sem par',
        detail: `${SUIT_NAMES[first.suit]} e ${SUIT_NAMES[second.suit]} são famílias diferentes. As cartas ficam à vista de todos.`,
      };
    }
    case 'LEFTOVERS_REACHED':
      return {
        title: `Restam ${event.count} sobras`,
        detail:
          event.playerId === human
            ? 'Já não há pares possíveis. Podes recolhê-las, ou pedir votação para as dar ao mais fraco.'
            : `Já não há pares possíveis. ${speaker.name(event.playerId)} decide o que fazer com elas.`,
      };
    case 'LEFTOVERS_COLLECTED':
      return {
        title: act(event.playerId, 'recolhes as sobras', 'recolhe as sobras'),
        detail: `${cards(event.cards.length)} para o arsenal.`,
      };
    case 'AGREEMENT_PROPOSED':
      return {
        title: 'Votação',
        detail: `${act(event.proposer, 'propões', 'propõe')} dar as ${event.count} cartas a ${to(speaker, event.recipient)}. Têm de aceitar todos, senão é LEVA QUEM PUDER.`,
      };
    case 'AGREEMENT_ACCEPTED':
      return {
        title: 'Acordo aceite por todos',
        detail: `${act(event.recipient, 'recebes', 'recebe')} ${cards(event.cards.length)}.`,
      };
    case 'RUSH_STARTED':
      return {
        title: 'Leva quem puder!',
        detail: `${
          event.reason === 'miss'
            ? act(event.playerId, 'falhaste', 'falhou')
            : act(event.playerId, 'recusaste o acordo', 'recusou o acordo')
        }. Apanha o que conseguires.`,
      };
    case 'PAIR_PHASE_ENDED':
      return { title: 'Acabaram os pares', detail: 'Cada um vai à GUERRA! com o arsenal que conquistou.' };
    case 'ROUND_STARTED':
      return {
        title: `Ronda ${event.number}`,
        detail:
          event.pot > 0
            ? `Quem vencer leva também as ${event.pot} cartas acumuladas.`
            : 'Todos jogam a carta mais antiga do arsenal.',
      };
    case 'ROUND_WON':
      return {
        title: act(event.playerId, 'vences a ronda', 'vence a ronda'),
        detail: `${cardName(event.card)} é a carta mais alta e leva ${cards(event.count)}.`,
      };
    case 'WAR_STARTED':
      return {
        title: 'Guerra!',
        detail: `${contenders(event.contenders, speaker)} empatam na carta mais alta: ${rankName(event.card.rank)}.`,
      };
    case 'RITUAL_OPENED':
      return event.stage === 1
        ? { title: 'O ritual', detail: 'Cada um põe uma carta escondida e uma visível.' }
        : {
            title: 'A guerra prolonga-se',
            detail: 'É o mesmo confronto. Mais uma carta escondida e uma visível para quem ainda está empatado.',
          };
    case 'VISIBLE_COMPARED':
      return event.leaders.length === 1
        ? {
            title: `${rankName(event.card.rank)} é a visível mais alta`,
            detail: 'Há vencedor claro. As escondidas ficam por mostrar.',
          }
        : {
            title: 'Empate nas visíveis',
            detail: `${contenders(event.leaders, speaker)} mostram ${rankName(event.card.rank)}. Vão revelar as escondidas.`,
          };
    case 'COMBINATIONS_COMPARED': {
      if (event.leaders.length > 1) {
        return { title: 'Continua empatado', detail: 'As combinações valem o mesmo.' };
      }
      const winner = event.leaders[0]!;
      const best = event.combinations.find(({ playerId }) => playerId === winner)!.combination;
      const others = event.combinations.filter(({ playerId }) => playerId !== winner);
      return {
        title: act(winner, 'tens a melhor combinação', 'tem a melhor combinação'),
        detail: explainCombinations(best, others.map(({ combination }) => combination)),
      };
    }
    case 'WAR_WON':
      return {
        title: act(event.playerId, 'vences a guerra', 'vence a guerra'),
        detail:
          event.by === 'exhaustion'
            ? 'O adversário não tem cartas para continuar.'
            : `${event.playerId === human ? 'Levas' : 'Leva'} todas as cartas em disputa${event.stages > 1 ? ', incluindo as dos prolongamentos' : ''}.`,
      };
    case 'WAR_UNRESOLVED':
      return {
        title: 'Guerra sem vencedor',
        detail: `${contenders(event.contenders, speaker)} empataram e ficaram sem cartas. ${event.pot} cartas acumulam para a próxima ronda.`,
      };
    case 'CARDS_DEMANDED':
      return {
        title:
          event.choice === 'waive'
            ? act(event.playerId, 'não exiges cartas', 'não exige cartas')
            : `${act(event.playerId, 'exiges', 'exige')} ${cards(event.taken.length)}`,
        detail:
          event.choice === 'waive'
            ? `${speaker.name(event.opponentId)} fica com o arsenal intacto.`
            : `Tiradas a ${to(speaker, event.opponentId)}: ${DEMAND_NAMES[event.choice]}.`,
      };
    case 'PLAYERS_ELIMINATED': {
      const several = event.players.length > 1;
      return {
        title: several
          ? `${contenders(event.players, speaker)} ficam de fora`
          : act(event.players[0]!, 'ficas de fora', 'fica de fora'),
        detail: `Arsenal a zero: ${event.place}.º lugar${several ? ' partilhado' : ''}.`,
      };
    }
    case 'GAME_ENDED': {
      const mine = event.result.winners[0] === human;
      return {
        title:
          event.result.kind === 'nobody-left'
            ? 'Ninguém sobreviveu'
            : act(event.result.winners[0]!, 'venceste', 'venceu'),
        detail:
          event.result.kind === 'full-deck'
            ? `${mine ? 'Conquistaste' : 'Conquistou'} as 52 cartas logo na fase dos pares.`
            : event.result.kind === 'nobody-left'
              ? 'Os últimos caíram juntos e partilham a vitória.'
              : `Só ${act(event.result.winners[0]!, 'tu ainda tens', 'ainda tem')} cartas no arsenal.`,
      };
    }
    default:
      return null;
  }
}

export const DEMAND_NAMES: Record<Exclude<DemandChoice, 'waive'>, string> = {
  'top-top': 'as de cima',
  'bottom-bottom': 'as do fundo',
  'top-bottom': 'uma de cima e uma do fundo',
};

function contenders(ids: readonly string[], speaker: Speaker): string {
  const names = ids.map((id) => (id === speaker.human ? 'Tu' : speaker.name(id)));
  return listOf(names.sort((a, b) => Number(b === 'Tu') - Number(a === 'Tu')));
}

function explainCombinations(best: Combination, others: readonly Combination[]): string {
  if (others.every((other) => other.aces < best.aces)) {
    return 'O Ás está acima de qualquer soma.';
  }
  if (others.every((other) => other.aces < best.aces || other.sevens < best.sevens)) {
    return 'O 7 está acima de qualquer soma de cartas normais.';
  }
  const cancelled = best.aces > 0 ? 'Os Ases anulam-se: ' : best.sevens > 0 ? 'Os 7 anulam-se: ' : '';
  const rival = Math.max(
    ...others.filter((o) => o.aces === best.aces && o.sevens === best.sevens).map((o) => o.points),
  );
  return `${cancelled}${best.points} contra ${rival}${best.familyBonus ? `, com +${best.familyBonus} de família` : ''}.`;
}
