/**
 * Joga muitas partidas completas e resume o que aconteceu.
 *
 *   npm run simulate -- 500        500 partidas por número de jogadores
 */
import { playToTheEnd } from '../src/games/guerra/bots/autoplay.ts';
import { Bot } from '../src/games/guerra/bots/bot.ts';
import { createGame, createRandom } from '../src/games/guerra/engine/index.ts';

const games = Number(process.argv[2] ?? 200);
const rows: Record<string, Record<string, number>> = {};

for (const count of [2, 3, 4, 5, 6, 8, 10]) {
  const players = Array.from({ length: count }, (_, index) => `P${index + 1}`);
  const rounds: number[] = [];
  const total = { unfinished: 0, wars: 0, extensions: 0, unresolved: 0, fullDeck: 0 };

  for (let seed = 0; seed < games; seed++) {
    const engine = createGame({ players, seed: seed * 31 + count });
    const bots = players.map((id, i) => new Bot({ id, players, random: createRandom(seed * 1000 + i) }));
    const finished = playToTheEnd(engine, bots, {
      onEvent: (event) => {
        if (event.type === 'WAR_STARTED') total.wars++;
        if (event.type === 'RITUAL_OPENED' && event.stage > 1) total.extensions++;
        if (event.type === 'WAR_UNRESOLVED') total.unresolved++;
        if (event.type === 'GAME_ENDED' && event.result.kind === 'full-deck') total.fullDeck++;
      },
    });
    if (finished) rounds.push(engine.view.round?.number ?? 0);
    else total.unfinished++;
  }

  rounds.sort((a, b) => a - b);
  rows[`${count} jogadores`] = {
    'rondas (mediana)': rounds[Math.floor(rounds.length / 2)] ?? 0,
    'rondas (máximo)': rounds.at(-1) ?? 0,
    'guerras por partida': Number((total.wars / games).toFixed(1)),
    prolongamentos: total.extensions,
    'guerras sem vencedor': total.unresolved,
    'vitórias com 52 cartas': total.fullDeck,
    'partidas por acabar': total.unfinished,
  };
}

console.log(`${games} partidas por linha`);
console.table(rows);
