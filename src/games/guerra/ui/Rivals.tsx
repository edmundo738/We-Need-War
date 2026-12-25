import { useEffect, useState, type CSSProperties } from 'react';
import type { Sound } from '../audio/sound.ts';
import { CAST, CHARACTERS, type CharacterId } from '../cast/characters.ts';
import { rivalry, type MatchRecord } from '../profile/profile.ts';
import type { Stage } from '../stage/stage.ts';
import { Icon } from './icons.tsx';
import { Portrait } from './Portrait.tsx';

/** A mão mais rápida das três serve de medida às outras. */
const QUICKEST = Math.min(...CHARACTERS.map((id) => CAST[id].play.haste));

/** Quem te quer eliminar. A câmara vai ter com cada uma ao lugar dela; aqui fica só o que se lê. */
export function Rivals({ stage, sound, history, onFeature, onChallenge, onClose }: {
  stage: Stage;
  sound: Sound;
  history: readonly MatchRecord[];
  onFeature: (id: CharacterId | null) => void;
  onChallenge: (id: CharacterId) => void;
  onClose: () => void;
}) {
  const [who, setWho] = useState<CharacterId>('zuleika');
  useEffect(() => {
    onFeature(who);
  }, [who, onFeature]);
  useEffect(() => () => onFeature(null), [onFeature]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
      if (step) setWho((id) => CHARACTERS[(CHARACTERS.indexOf(id) + step + CHARACTERS.length) % CHARACTERS.length]!);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const { short, name, origin, traits, motto, color, play, entrance } = CAST[who];
  const { games, ahead } = rivalry(history, short);
  const surname = name.slice(short.length).trim();
  return (
    <main className="rivals" data-who={who} style={{ '--who': color, '--wait': `${entrance.wait}s` } as CSSProperties}>
      <article key={who} className="rival" aria-live="polite">
        <h2><span>{short}</span> <small>{surname}</small></h2>
        <p className="rival-motto">“{motto}”</p>
        <div className="rival-file">
          <p className="rival-traits"><b>{origin}.</b> {traits}.</p>
          <p className="rival-threat">{entrance.threat}</p>
          <dl>
            <dt>Memória</dt>
            <dd><i style={{ scale: `${play.recall} 1` }} /></dd>
            <dt>Mão rápida</dt>
            <dd><i style={{ scale: `${QUICKEST / play.haste} 1` }} /></dd>
          </dl>
          <p className="rival-score">
            {games === 0 ? 'Ainda não se sentou contigo.' : `Acabou à tua frente em ${ahead} de ${games} ${games === 1 ? 'partida' : 'partidas'}.`}
          </p>
          <button type="button" className="big" onClick={() => onChallenge(who)}>Desafiar</button>
        </div>
      </article>
      <nav className="lineup" aria-label="Rivais">
        {CHARACTERS.map((id) => (
          <button
            key={id} type="button" aria-pressed={id === who} style={{ '--who': CAST[id].color } as CSSProperties}
            onClick={() => {
              sound.unlock();
              sound.button();
              setWho(id);
            }}
            onPointerEnter={() => sound.tick()}
          >
            <Portrait stage={stage} sitter={{ kind: 'character', id }} crop="bust" width={86} height={86} rate={5} bare />
            <b>{CAST[id].short}</b>
          </button>
        ))}
      </nav>
      <button type="button" className="rivals-back small" onClick={onClose}><Icon name="exit" /> Voltar</button>
    </main>
  );
}
