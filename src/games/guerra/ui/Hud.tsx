import { useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import type { Sound } from '../audio/sound.ts';
import { CAST } from '../cast/characters.ts';
import type { DemandChoice, PlayerId, PublicView } from '../engine/index.ts';
import { forcedPlay, SPEEDS } from '../session/session.ts';
import type { Director } from '../stage/director.ts';
import type { Hands } from '../stage/hands.ts';
import type { StageArt } from '../stage/stage.ts';
import { Icon } from './icons.tsx';
import { Anchored, Speech, SplashView } from './Overlay.tsx';
import { Portrait } from './Portrait.tsx';
import { Sheet } from './Sheet.tsx';

interface HudProps {
  readonly director: Director;
  readonly hands: Hands;
  readonly art: StageArt;
  readonly sound: Sound;
  readonly onRules: () => void;
  readonly onSettings: () => void;
  readonly onAgain: () => void;
  readonly onLeave: () => void;
}

export function Hud({ director, hands, art, sound, onRules, onSettings, onAgain, onLeave }: HudProps) {
  const state = useSyncExternalStore(director.subscribe, director.getSnapshot);
  const [leaving, setLeaving] = useState(false);
  const { session, stage } = director;
  const { shown, bubble, splash, over, ready } = state;
  const { view, announcement, notice, speed, auto } = shown;
  const where = whereAreWe(view);
  const playing = view.players.find(({ id }) => id === session.human)!.place === null;

  if (over) {
    return (
      <>
        {bubble && <Speech stage={stage} bubble={bubble} anchor={() => director.anchor(bubble.who)} />}
        <Podium director={director} art={art} view={view} title={announcement.title} detail={announcement.detail} onAgain={onAgain} onLeave={onLeave} />
      </>
    );
  }

  return (
    <div
      className="hud"
      data-war={(view.war && !view.war.winner) || undefined}
      // Depois de um clique, o espaço volta a jogar em vez de repetir o botão.
      onClick={(event) => event.detail > 0 && event.target instanceof Element && event.target.closest('button')?.blur()}
    >
      {view.players.map(({ id }) => (
        <Tag key={id} director={director} view={view} id={id} />
      ))}
      {bubble && <Speech stage={stage} bubble={bubble} anchor={() => director.anchor(bubble.who)} />}
      {view.war?.winner === null && <Duel director={director} view={view} />}
      {where && announcement.title !== where && <p className="hud-where">{where}</p>}
      <nav className="hud-tools" aria-label="Mesa">
        <button type="button" onClick={onRules} aria-label="Regras"><Icon name="book" /></button>
        <button type="button" onClick={onSettings} aria-label="Configurações"><Icon name="gear" /></button>
        <button type="button" onClick={() => setLeaving(true)} aria-label="Sair da mesa"><Icon name="exit" /></button>
      </nav>

      <section className="news" aria-live="polite" data-notice={notice ? true : undefined}>
        <h2 key={announcement.title}>{announcement.title}</h2>
        <p>{notice ?? announcement.detail}</p>
      </section>

      <div className="hud-actions">
        <Actions director={director} hands={hands} view={view} ready={ready} sound={sound} />
      </div>

      <div className="hud-pace">
        {playing && (
          <button
            type="button"
            aria-pressed={auto}
            onClick={() => session.setAuto(!auto)}
            title="Joga sozinho as cartas em que não há escolha"
          >
            <Icon name="hand" /> Automático
          </button>
        )}
        <button
          type="button"
          aria-label={`Velocidade ${speed}×. Mudar.`}
          onClick={() => session.setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}
        >
          <Icon name="fast" /> {speed}×
        </button>
      </div>

      <Hint director={director} view={view} ready={ready} armed={state.armed} taken={state.taken.length} taps={hands.options.taps} />
      {splash && <SplashView stage={stage} art={art} splash={splash} />}
      {leaving && (
        <Sheet title="Levantar da mesa?" onClose={() => setLeaving(false)}>
          <p>Esta partida perde-se e não entra no histórico.</p>
          <div className="row">
            <button type="button" className="big" onClick={onLeave}>Sair</button>
            <button type="button" className="small" onClick={() => setLeaving(false)}>Continuar a jogar</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function whereAreWe(view: PublicView): string {
  if (view.war && view.war.winner === null) return 'Guerra';
  if (view.round) return `Ronda ${view.round.number}`;
  return view.cardsOnTable > 0 ? `${view.cardsOnTable} na mesa` : '';
}

function isActing(view: PublicView, id: PlayerId): boolean {
  if (view.phase === 'TAKE_WHAT_YOU_CAN') return true;
  if (view.agreement) return view.agreement.votes.some((vote) => vote.playerId === id && vote.accept === null);
  if (view.turn) return view.turn.playerId === id;
  if (view.war?.winner) return view.war.winner === id;
  if (view.war) return view.war.rituals.at(-1)?.plays.some((play) => play.playerId === id && !play.visible) ?? false;
  return view.round?.plays.some((play) => play.playerId === id && !play.card) ?? false;
}

/** Placa de cada jogador, pousada junto ao arsenal dele. */
function Tag({ director, view, id }: { director: Director; view: PublicView; id: PlayerId }) {
  const { session, stage } = director;
  const { arsenalSize, place } = view.players.find((player) => player.id === id)!;
  const mine = id === session.human;
  const sitter = director.sitter(id);
  const most = Math.max(...view.players.map((player) => player.arsenalSize));
  const leads = arsenalSize === most && arsenalSize > 0 && view.players.filter((player) => player.arsenalSize === most).length === 1;
  const color = sitter?.kind === 'character' ? CAST[sitter.id].color : mine ? '#fbf0e2' : '#c9b8e0';
  const vote = view.agreement?.votes.find((entry) => entry.playerId === id)?.accept;
  const small = sitter?.kind === 'guest';
  const point = () => {
    const { x, z } = director.pileSpot(id);
    // Ao lado da pilha, do lado de fora. Em ecrãs altos não há largura e as placas ficam por trás.
    if (small) return new THREE.Vector3(x, 0, z + 0.45);
    if (stage.layout.tall && !mine) return new THREE.Vector3(x, 0, z - 0.72);
    return new THREE.Vector3(x + (x < 0 ? -0.62 : 0.62) * (mine ? 1.1 : 1), 0, z);
  };
  const { x } = director.pileSpot(id);
  const align = small || (stage.layout.tall && !mine) ? 0.5 : x < 0 ? 1 : 0;
  return (
    <Anchored stage={stage} point={point} align={align} className="tag-anchor">
      <div
        className="tag"
        style={{ '--who': color }}
        data-active={(place === null && isActing(view, id)) || undefined}
        data-out={(place !== null && place !== 1) || undefined}
        data-mine={mine || undefined}
        data-small={small || undefined}
      >
        {leads && <Icon name="crown" className="tag-crown" />}
        <span className="tag-name">{session.name(id)}</span>
        {place !== null ? (
          <span className="tag-place">{place}.º lugar</span>
        ) : (
          <b key={arsenalSize} className="tag-count" aria-label={`${arsenalSize} cartas no arsenal`}>{arsenalSize}</b>
        )}
        {vote !== undefined && vote !== null && <span className="tag-vote" data-yes={vote || undefined}>{vote ? 'Sim' : 'Não'}</span>}
      </div>
    </Anchored>
  );
}

/** Nome de cada combatente por baixo das suas cartas. */
function Duel({ director, view }: { director: Director; view: PublicView }) {
  const { session, stage } = director;
  return view.war!.participants.map(({ playerId: id }) => {
    const sitter = director.sitter(id);
    return (
      <Anchored
        key={id}
        stage={stage}
        point={() => {
          const { x, z, scale } = director.column(id);
          return new THREE.Vector3(x, 0, z + 0.5 * scale);
        }}
        className="duel"
      >
        <span style={{ '--who': sitter?.kind === 'character' ? CAST[sitter.id].color : id === session.human ? '#fbf0e2' : '#c9b8e0' }}>
          {session.name(id)}
        </span>
      </Anchored>
    );
  });
}

const CHOICES: readonly { readonly choice: DemandChoice; readonly label: string }[] = [
  { choice: 'top-top', label: 'Duas de cima' },
  { choice: 'top-bottom', label: 'Uma de cada' },
  { choice: 'bottom-bottom', label: 'Duas do fundo' },
];

/** Decisões que se tomam com palavras. O resto joga-se com as mãos. */
function Actions({ director, hands, view, ready, sound }: { director: Director; hands: Hands; view: PublicView; ready: boolean; sound: Sound }) {
  const { session } = director;
  const { human } = session;
  const me = view.players.find(({ id }) => id === human)!;
  const press = (run: () => void) => () => {
    sound.button();
    run();
  };

  if (me.place !== null) {
    return <button type="button" className="big" onClick={press(() => session.skipToEnd())}>Saltar para o fim</button>;
  }
  if (!ready) return null;

  if (view.agreement?.votes.some((vote) => vote.playerId === human && vote.accept === null)) {
    return (
      <div className="treaty">
        <button type="button" className="big" onClick={press(() => session.act({ type: 'VOTE', playerId: human, accept: true }))}>Aceito</button>
        <button type="button" className="big danger" onClick={press(() => session.act({ type: 'VOTE', playerId: human, accept: false }))}>Recuso</button>
      </div>
    );
  }

  if (view.turn?.playerId === human && view.turn.canPropose) {
    return (
      <div className="treaty">
        {view.phase === 'PAIR_LEFTOVERS' && (
          <button type="button" className="big" onClick={press(() => session.act({ type: 'COLLECT_LEFTOVERS', playerId: human }))}>
            Recolher as {view.cardsOnTable}
          </button>
        )}
        <span>Pedir votação para dar o resto a</span>
        {view.weakest.map((id) => (
          <button key={id} type="button" className="small" onClick={press(() => session.act({ type: 'PROPOSE_AGREEMENT', playerId: human, recipientId: id }))}>
            {id === human ? 'Mim' : session.name(id)}
          </button>
        ))}
      </div>
    );
  }

  const victim = view.war?.winner === human ? view.war.pendingDemands[0] : undefined;
  if (victim) {
    const size = view.players.find(({ id }) => id === victim)!.arsenalSize;
    const demand = (choice: DemandChoice) => press(() => {
      hands.settle();
      session.act({ type: 'DEMAND', playerId: human, opponentId: victim, choice });
    });
    return (
      <div className="treaty">
        {(size === 1 ? [{ choice: 'top-top' as const, label: 'Levar a última' }] : CHOICES).map(({ choice, label }) => (
          <button key={choice} type="button" className="small" onClick={demand(choice)}>{label}</button>
        ))}
        <button type="button" className="small" onClick={demand('waive')}>Poupar</button>
      </div>
    );
  }
  return null;
}

/** Uma frase curta que diz o que as mãos podem fazer agora. */
function Hint({ director, view, ready, armed, taken, taps }: { director: Director; view: PublicView; ready: boolean; armed: boolean; taken: number; taps: boolean }) {
  const { session } = director;
  const { human } = session;
  const forced = forcedPlay(view, human);
  let words = '';
  if (armed) words = 'Larga!';
  else if (forced && !session.getSnapshot().auto) {
    words = forced.type === 'PLACE_RITUAL' ? 'Puxa as duas cartas do ritual' : taps ? 'Toca no teu arsenal ou puxa a carta' : 'Puxa a carta do fundo do teu arsenal';
  } else if (view.phase === 'TAKE_WHAT_YOU_CAN' && director.rushOpen) words = 'Varre a mesa!';
  else if (ready && view.phase === 'PAIR_TURN' && view.turn?.playerId === human) {
    words = view.turn.selected.length === 0 ? 'Levanta uma carta' : 'Agora outra da mesma família';
  } else if (ready && view.war?.winner === human && view.war.pendingDemands[0]) {
    words = taken === 0 ? `Arranca cartas a ${session.name(view.war.pendingDemands[0])}: do topo ou do fundo` : 'Mais uma';
  }
  if (!words) return null;
  const victim = view.war?.winner === human ? view.war.pendingDemands[0] : undefined;
  const { x, z } = director.pileSpot(victim ?? human);
  const { tall } = director.stage.layout;
  // À direita do arsenal; em ecrãs altos à esquerda, que à direita está a placa; no tributo, por baixo da pilha dela.
  const point = () => (victim ? new THREE.Vector3(x, 0, z + 0.6) : tall ? new THREE.Vector3(x - 0.6, 0, z - 0.35) : new THREE.Vector3(x + 0.68, 0, z + 0.3));
  return (
    <Anchored stage={director.stage} point={point} align={victim ? 0.5 : tall ? 1 : 0} clamp className="hint-anchor">
      <p className="hint" data-armed={armed || undefined} data-narrow={(tall && !victim) || undefined}>{words}</p>
    </Anchored>
  );
}

function Podium({ director, art, view, title, detail, onAgain, onLeave }: {
  director: Director; art: StageArt; view: PublicView; title: string; detail: string; onAgain: () => void; onLeave: () => void;
}) {
  const { session, stage } = director;
  const ranking = view.players.toSorted((a, b) => a.place! - b.place!);
  const won = view.result?.winners.includes(session.human);
  return (
    <section className="podium" data-won={won || undefined} data-crowd={ranking.length > 6 || undefined}>
      <h2>{title}</h2>
      <p>{detail}</p>
      <ol>
        {ranking.map(({ id, place }) => (
          <li key={id} data-first={place === 1 || undefined} data-me={id === session.human || undefined}>
            <b>{place}.º</b>
            {director.sitter(id) ? <Portrait stage={stage} art={art} sitter={director.sitter(id)} width={40} height={40} /> : <span className="you"><Icon name="crown" /></span>}
            <span>{session.name(id)}</span>
          </li>
        ))}
      </ol>
      <div className="row">
        <button type="button" className="big" onClick={onAgain}>Jogar outra vez</button>
        <button type="button" className="small" onClick={onLeave}>Voltar ao menu</button>
      </div>
    </section>
  );
}

