import { useState } from 'react';
import type { Sound } from '../audio/sound.ts';
import { CAST, CHARACTERS } from '../cast/characters.ts';
import { DEFAULTS, standings, type MatchRecord, type Settings } from '../profile/profile.ts';
import { SPEEDS } from '../session/session.ts';
import { cards } from '../session/words.ts';
import { CAT_NAMES } from '../stage/seating.ts';
import { THEME_IDS, THEMES, type ThemeId } from '../stage/themes.ts';
import { paintCity } from '../stage/city.ts';
import { Sheet } from './Sheet.tsx';

const PLAYER_COUNTS = [2, 3, 4, 5, 6, 8, 10] as const;

interface Editing {
  readonly settings: Settings;
  readonly onChange: (changes: Partial<Settings>) => void;
}

let city = '';
const preview = (id: ThemeId): string => {
  const { backdrop } = THEMES[id];
  if (typeof backdrop === 'string') return backdrop;
  city ||= paintCity().toDataURL('image/jpeg', 0.7);
  return city;
};

const withWhom = ({ players, rival }: Settings): string => {
  if (!rival) return players === 2 ? 'uma delas' : 'duas delas';
  return players === 2 ? `a ${CAST[rival].short}` : `a ${CAST[rival].short} e mais uma`;
};

export function SetupPanel({ settings, onChange, onStart, onClose }: Editing & { onStart: () => void; onClose: () => void }) {
  const cats = Math.max(0, settings.players - 4);
  return (
    <Sheet title="Prepara a mesa" onClose={onClose}>
      <fieldset>
        <legend>Onde</legend>
        <div className="scenes">
          {THEME_IDS.map((id) => (
            <label key={id} className="scene" data-on={settings.theme === id || undefined}>
              <input type="radio" name="theme" checked={settings.theme === id} onChange={() => onChange({ theme: id })} />
              <img src={preview(id)} alt="" />
              <b>{THEMES[id].name}</b>
            </label>
          ))}
        </div>
        <p className="note">{THEMES[settings.theme].line}</p>
      </fieldset>
      <fieldset>
        <legend>Quantos à mesa</legend>
        <div className="counts">
          {PLAYER_COUNTS.map((count) => (
            <label key={count} data-on={settings.players === count || undefined}>
              <input type="radio" name="players" checked={settings.players === count} onChange={() => onChange({ players: count })} />
              {count}
            </label>
          ))}
        </div>
        <p className="note">
          {settings.players < 4
            ? `Tu e ${withWhom(settings)}. ${settings.players === 2 ? 'As outras duas ficam' : 'A outra fica'} a comentar.`
            : settings.players === 4
              ? 'Tu, a Zuleika, a Star e a Nami.'
              : `Tu, as três e ${cats === 1 ? 'o gato da casa' : `${cats} gatos da casa`}: ${CAT_NAMES.slice(0, cats).join(', ')}.`}
        </p>
      </fieldset>
      {settings.players < 4 && (
        <fieldset>
          <legend>Contra quem</legend>
          <div className="counts names">
            {[null, ...CHARACTERS].map((id) => (
              <label key={id ?? 'any'} data-on={settings.rival === id || undefined} style={id ? { color: CAST[id].color } : undefined}>
                <input type="radio" name="rival" checked={settings.rival === id} onChange={() => onChange({ rival: id })} />
                {id ? CAST[id].short : 'Ao acaso'}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="row">
        <button type="button" className="big" onClick={onStart}>Dar cartas</button>
      </div>
    </Sheet>
  );
}

export function SettingsPanel({ settings, onChange, sound, onTests, onClose }: Editing & { sound: Sound; onTests: (() => void) | null; onClose: () => void }) {
  const slider = (key: 'music' | 'effects' | 'voices', label: string, test: () => void) => (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range" min="0" max="1" step="0.05" value={settings[key]}
        onChange={(event) => onChange({ [key]: Number(event.target.value) })}
        onPointerUp={test}
      />
      <output>{Math.round(settings[key] * 100)}</output>
    </label>
  );
  const toggle = (key: 'auto' | 'taps' | 'calm', label: string, note: string) => (
    <label className="toggle">
      <input type="checkbox" checked={settings[key]} onChange={(event) => onChange({ [key]: event.target.checked })} />
      <span><b>{label}</b>{note}</span>
    </label>
  );
  return (
    <Sheet title="Configurações" onClose={onClose}>
      <fieldset>
        <legend>Som</legend>
        {slider('music', 'Música', () => {})}
        {slider('effects', 'Efeitos', () => sound.slam(0.8))}
        {slider('voices', 'Vozes', () => {
          sound.unlock();
          sound.speak(CAST.zuleika, CAST.zuleika.motto, 'smug', { pan: -0.4 });
        })}
        <div className="voice-tests">
          <button
            type="button"
            className="small"
            style={{ color: CAST.zuleika.color }}
            onClick={() => {
              sound.unlock();
              sound.speak(CAST.zuleika, CAST.zuleika.motto, 'smug', { pan: -0.42 });
            }}
          >
            Zuleika
          </button>
          <button
            type="button"
            className="small"
            style={{ color: CAST.nami.color }}
            onClick={() => {
              sound.unlock();
              sound.speak(CAST.nami, CAST.nami.motto, 'focus', { pan: 0 });
            }}
          >
            Nami
          </button>
          <button
            type="button"
            className="small"
            style={{ color: CAST.star.color }}
            onClick={() => {
              sound.unlock();
              sound.speak(CAST.star, CAST.star.motto, 'laugh', { pan: 0.42 });
            }}
          >
            Star
          </button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Ritmo</legend>
        <div className="counts">
          {SPEEDS.map((speed) => (
            <label key={speed} data-on={settings.speed === speed || undefined}>
              <input type="radio" name="speed" checked={settings.speed === speed} onChange={() => onChange({ speed })} />
              {speed}×
            </label>
          ))}
        </div>
        {toggle('auto', 'Jogar sozinho o que é obrigatório', 'Puxa por ti as cartas em que não há escolha. As decisões continuam a ser tuas.')}
      </fieldset>
      <fieldset>
        <legend>Conforto</legend>
        {toggle('taps', 'Um toque basta', 'Joga ao tocar no arsenal, sem ser preciso arrastar.')}
        {toggle('calm', 'Câmara calma', 'Sem tremores nem balanço.')}
      </fieldset>
      <div className="row">
        <button type="button" className="small" onClick={() => onChange({ ...DEFAULTS, players: settings.players, rival: settings.rival, theme: settings.theme })}>Repor</button>
        {onTests && <button type="button" className="quiet" onClick={onTests}>Ferramentas de teste</button>}
      </div>
    </Sheet>
  );
}

const when = new Intl.DateTimeFormat('pt', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function HistoryPanel({ history, onClear, onClose }: { history: readonly MatchRecord[]; onClear: () => void; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Sheet title="Histórico" onClose={onClose}>
      {history.length === 0 ? (
        <p>Ainda não acabaste nenhuma partida neste browser. Senta-te e joga a primeira.</p>
      ) : (
        <>
          <ol className="matches">
            {history.map((match) => (
              <li key={match.at} data-won={match.place === 1 || undefined}>
                <b>{match.place}.º</b>
                <div>
                  <span>{match.place === 1 ? 'Venceste' : `Venceu ${match.winner}`}, {match.players} à mesa</span>
                  <small>
                    {when.format(match.at)}. {THEMES[match.theme]?.name ?? ''}. {match.rounds} rondas, {match.wars} {match.wars === 1 ? 'guerra' : 'guerras'}
                    {match.fought > 0 ? `, ganhaste ${match.won} das ${match.fought} tuas` : ''}.
                  </small>
                </div>
              </li>
            ))}
          </ol>
          <div className="row">
            <button type="button" className="small" onClick={() => (sure ? onClear() : setSure(true))}>
              {sure ? 'Sim, apagar tudo' : 'Apagar histórico'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

export function RankingPanel({ history, onClose }: { history: readonly MatchRecord[]; onClose: () => void }) {
  const table = standings(history);
  const colors = new Map<string, string>(CHARACTERS.map((id) => [CAST[id].short, CAST[id].color]));
  return (
    <Sheet title="Ranking" onClose={onClose}>
      {table.length === 0 ? (
        <p>O ranking conta as partidas terminadas. Ainda não há nenhuma.</p>
      ) : (
        <table className="standings">
          <thead><tr><th>#</th><th>Jogador</th><th>Vitórias</th><th>Partidas</th><th>Lugar médio</th></tr></thead>
          <tbody>
            {table.map(({ name, wins, games, average }, i) => (
              <tr key={name} data-me={name === 'Tu' || undefined}>
                <td>{i + 1}</td>
                <td style={{ color: colors.get(name) }}>{name}</td>
                <td>{wins}</td>
                <td>{games}</td>
                <td>{average.toLocaleString('pt', { maximumFractionDigits: 1 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {table.length > 0 && <p className="note">Conta as últimas {history.length === 1 ? 'partida' : `${history.length} partidas`} deste browser. {cards(52)} em cada uma.</p>}
    </Sheet>
  );
}
