import { useEffect, useRef, useState } from 'react';
import { playToTheEnd } from '../bots/autoplay.ts';
import { Bot } from '../bots/bot.ts';
import {
  compareCombinations, createGame, createRandom, evaluateCombination, FULL_DECK, RANKS, SUITS, type Card, type Combination, type Rank, type Suit,
} from '../engine/index.ts';
import { cardName, SUIT_NAMES } from '../session/words.ts';
import { Sheet } from './Sheet.tsx';

/** Testes: experimentar um ritual com as cartas que se quiser e pôr o motor a jogar sozinho. */
export function Lab({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Testes" onClose={onClose}>
      <Bench />
      <Trials />
    </Sheet>
  );
}

type Slots = readonly [visibleA: Card, hiddenA: Card, visibleB: Card, hiddenB: Card];

const find = (id: string): Card => FULL_DECK.find((card) => card.id === id)!;

function Bench() {
  const [slots, setSlots] = useState<Slots>([find('hearts-A'), find('hearts-5'), find('spades-A'), find('diamonds-Q')]);
  const put = (index: number, card: Card) => setSlots((all) => all.map((old, i) => (i === index ? card : old)) as unknown as Slots);
  const [va, ha, vb, hb] = slots;
  const repeated = new Set(slots.map(({ id }) => id)).size < 4;
  const a = evaluateCombination(va, ha);
  const b = evaluateCombination(vb, hb);
  const tiedVisible = va.rank === vb.rank;
  const direct = compareCombinations(evaluateCombination(va, null), evaluateCombination(vb, null));
  const verdict = tiedVisible ? compareCombinations(a, b) : direct;

  return (
    <fieldset>
      <legend>Bancada do ritual</legend>
      <div className="bench">
        {(['Um lado', 'O outro'] as const).map((side, s) => (
          <div key={side} data-wins={(!repeated && (s === 0 ? verdict > 0 : verdict < 0)) || undefined}>
            <b>{side}</b>
            <CardPicker label="Visível" card={slots[s * 2]!} onChange={(card) => put(s * 2, card)} />
            <CardPicker label="Escondida" card={slots[s * 2 + 1]!} onChange={(card) => put(s * 2 + 1, card)} />
            <span className="bench-sum">{explain(s === 0 ? a : b)}</span>
          </div>
        ))}
      </div>
      <p className="note" aria-live="polite">
        {repeated
          ? 'Há cartas repetidas. O baralho só tem uma de cada.'
          : !tiedVisible
            ? `As visíveis decidem: ${cardName(direct > 0 ? va : vb)} ganha e as escondidas nem se mostram.`
            : verdict === 0
              ? 'Visíveis iguais e combinações iguais. A guerra prolonga-se.'
              : `Visíveis iguais, contam as combinações. Ganha ${verdict > 0 ? 'um lado' : 'o outro'}.`}
      </p>
    </fieldset>
  );
}

function CardPicker({ label, card, onChange }: { label: string; card: Card; onChange: (card: Card) => void }) {
  const pick = (rank: Rank, suit: Suit) => onChange(find(`${suit}-${rank}`));
  return (
    <span className="picker">
      <span>{label}</span>
      <select aria-label={`${label}: valor`} value={card.rank} onChange={(event) => pick(event.target.value as Rank, card.suit)}>
        {RANKS.map((rank) => <option key={rank}>{rank}</option>)}
      </select>
      <select aria-label={`${label}: família`} value={card.suit} onChange={(event) => pick(card.rank, event.target.value as Suit)}>
        {SUITS.map((suit) => <option key={suit} value={suit}>{SUIT_NAMES[suit]}</option>)}
      </select>
    </span>
  );
}

function explain({ aces, sevens, familyBonus, points }: Combination): string {
  const special = [aces ? `${aces} Ás` : '', sevens ? `${sevens} sete` : ''].filter(Boolean).join(' e ');
  const sum = `${points} ${points === 1 ? 'ponto' : 'pontos'}${familyBonus ? `, com +${familyBonus} de família` : ''}`;
  return special ? `${special}, mais ${sum}` : sum;
}

interface Row {
  readonly players: number;
  readonly games: number;
  readonly finished: number;
  readonly errors: number;
  readonly wars: number;
  readonly rounds: number;
}

const COUNTS = [2, 3, 4, 5, 6, 8, 10] as const;
const GAMES = 40;

function Trials() {
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  useEffect(() => () => void (stop.current = true), []);

  const run = async () => {
    stop.current = false;
    setRunning(true);
    setRows([]);
    const base = crypto.getRandomValues(new Uint32Array(1))[0]!;
    for (const players of COUNTS) {
      let row: Row = { players, games: 0, finished: 0, errors: 0, wars: 0, rounds: 0 };
      while (row.games < GAMES) {
        if (stop.current) return setRunning(false);
        const until = performance.now() + 24;
        do row = playOne(row, base + row.games * 7919); while (row.games < GAMES && performance.now() < until);
        const latest = row;
        setRows((all) => [...all.filter((other) => other.players !== players), latest]);
        await new Promise((resolve) => setTimeout(resolve));
      }
    }
    setRunning(false);
  };

  const total = rows.reduce((sum, { games }) => sum + games, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors + (row.games - row.finished - row.errors), 0);
  return (
    <fieldset>
      <legend>Prova do motor</legend>
      <p className="note">
        Joga {GAMES * COUNTS.length} partidas novas aqui, no teu browser. A cada jogada o motor confirma que as 52 cartas existem uma só vez.
      </p>
      <div className="row">
        <button type="button" className="big" disabled={running} onClick={() => void run()}>{running ? 'A jogar...' : 'Correr as partidas'}</button>
      </div>
      {rows.length > 0 && (
        <>
          <table className="standings">
            <thead><tr><th>Jogadores</th><th>Partidas</th><th>Acabaram</th><th>Erros</th><th>Guerras</th><th>Rondas</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.players}>
                  <td>{row.players}</td><td>{row.games}</td><td>{row.finished}</td><td>{row.errors}</td>
                  <td>{Math.round(row.wars / row.games)}</td><td>{Math.round(row.rounds / row.games)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!running && <p className="note">{errors === 0 ? `${total} partidas, todas até ao fim, sem erros. Guerras e rondas são médias por partida.` : `${errors} partidas com problemas em ${total}.`}</p>}
        </>
      )}
    </fieldset>
  );
}

function playOne(row: Row, seed: number): Row {
  const ids = Array.from({ length: row.players }, (_, i) => `P${i + 1}`);
  let wars = 0;
  try {
    const engine = createGame({ players: ids, seed });
    const bots = ids.map((id, i) => new Bot({ id, players: ids, random: createRandom(seed + i * 101) }));
    const done = playToTheEnd(engine, bots, { onEvent: (event) => { if (event.type === 'WAR_STARTED') wars += 1; } });
    return {
      ...row, games: row.games + 1, finished: row.finished + (done ? 1 : 0), wars: row.wars + wars, rounds: row.rounds + (engine.view.round?.number ?? 0),
    };
  } catch {
    return { ...row, games: row.games + 1, errors: row.errors + 1 };
  }
}
