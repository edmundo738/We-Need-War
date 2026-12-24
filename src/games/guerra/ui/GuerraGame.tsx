import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/caveat-brush/400.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/permanent-marker/400.css';
import type { MiniGameProps } from '../../../shell/minigame.ts';
import logo from '../art/logo.webp';
import { Sound } from '../audio/sound.ts';
import type { CharacterId } from '../cast/characters.ts';
import { clearHistory, loadHistory, loadSettings, recordMatch, saveSettings, type Settings } from '../profile/profile.ts';
import { GuerraSession } from '../session/session.ts';
import { Director, type Bubble } from '../stage/director.ts';
import { Hands } from '../stage/hands.ts';
import { Lounge } from '../stage/lounge.ts';
import { seatPlayers } from '../stage/seating.ts';
import { loadArt, Stage } from '../stage/stage.ts';
import { THEMES } from '../stage/themes.ts';
import './guerra.css';
import { Hud } from './Hud.tsx';
import { Lab } from './Lab.tsx';
import { Menu, type Panel } from './Menu.tsx';
import { HistoryPanel, RankingPanel, SettingsPanel, SetupPanel } from './Panels.tsx';
import { Rivals } from './Rivals.tsx';
import { Rules } from './Rules.tsx';

interface Match {
  readonly session: GuerraSession;
  readonly director: Director;
  readonly hands: Hands;
}

interface World {
  readonly stage: Stage;
}

export function GuerraGame({ onFinish, onExit }: MiniGameProps) {
  const host = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState('');
  /** Número da partida a decorrer; `null` é o menu. */
  const [table, setTable] = useState<number | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [history, setHistory] = useState(loadHistory);
  const [away, setAway] = useState(false);
  const [sound] = useState(() => new Sound());
  const latest = useRef(settings);
  latest.current = settings;
  const lounge = useRef<Lounge | null>(null);
  const finish = useRef(onFinish);
  finish.current = onFinish;

  // Monta o mundo uma vez.
  useEffect(() => {
    let stage: Stage | null = null;
    let gone = false;
    void (async () => {
      try {
        const art = await loadArt((value) => !gone && setProgress(value));
        if (gone) return;
        stage = new Stage(host.current!, art);
        await stage.setTheme(latest.current.theme);
        if (gone) return;
        stage.start();
        setWorld({ stage });
      } catch (error) {
        if (!gone) setFailure(error instanceof Error ? error.message : String(error));
      }
    })();
    const hidden = () => {
      sound.sleep(document.hidden);
      setAway(document.hidden);
    };
    const wake = () => sound.unlock();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pointerdown', wake, { once: true });
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pointerdown', wake);
      stage?.dispose();
      sound.dispose();
      setWorld(null);
    };
  }, [sound]);

  // As preferências chegam à cena, ao som e à partida que estiver a decorrer.
  useEffect(() => {
    saveSettings(settings);
    sound.levels(settings);
    if (world) world.stage.camera.calm = settings.calm;
    if (match) match.hands.options.taps = settings.taps;
  }, [settings, world, match, sound]);

  useEffect(() => {
    sound.setTheme(THEMES[settings.theme]);
    if (world && world.stage.theme.id !== settings.theme) void world.stage.setTheme(settings.theme);
  }, [settings.theme, world, sound]);

  // Sem partida, estão as três à conversa.
  useEffect(() => {
    if (!world || table !== null) return;
    sound.setTension('menu');
    void world.stage.camera.go('menu', 1.8);
    const scene = new Lounge(world.stage, sound, setBubble);
    lounge.current = scene;
    return () => {
      lounge.current = null;
      scene.dispose();
    };
  }, [world, table, sound]);

  // Uma janela aberta, ou o jogo escondido noutro separador, pára a mesa.
  useEffect(() => {
    if (!match) return;
    if (panel || away) match.session.pause();
    else match.session.resume();
  }, [match, panel, away]);

  const deal = () => {
    sound.unlock();
    setPanel(null);
    setTable((old) => (old ?? 0) + 1);
  };

  // Cada partida monta-se depois de a anterior, ou o menu, ter levantado a mesa.
  useEffect(() => {
    if (!world || table === null) return;
    const { session, director, hands } = newMatch(world.stage, sound, latest.current);
    let reported = false;
    const stop = session.subscribe(() => {
      const { view } = session.getSnapshot();
      if (reported || view.phase !== 'GAME_OVER') return;
      reported = true;
      const ranking = view.players.map(({ id, place }) => ({ name: session.name(id), place: place!, isPlayer: id === session.human }));
      setHistory(recordMatch({
        at: Date.now(), seed: session.id, players: ranking.length, place: ranking.find((entry) => entry.isPlayer)!.place,
        winner: ranking.find((entry) => entry.place === 1)!.name, rounds: view.round?.number ?? 0, ...session.tally,
        theme: latest.current.theme, standings: ranking.map(({ name, place }) => ({ name, place })),
      }));
      finish.current?.({ ranking });
    });
    setMatch({ session, director, hands });
    director.begin();
    return () => {
      stop();
      session.pause();
      hands.dispose();
      director.dispose();
      setMatch(null);
    };
  }, [world, table, sound]);

  const change = (changes: Partial<Settings>) => {
    setSettings((old) => ({ ...old, ...changes }));
    if (changes.speed) match?.session.setSpeed(changes.speed);
    if (changes.auto !== undefined) match?.session.setAuto(changes.auto);
  };
  const close = useCallback(() => setPanel(null), []);
  const feature = useCallback((id: CharacterId | null) => lounge.current?.feature(id), []);

  return (
    <div className="guerra" style={{ '--inlay': THEMES[settings.theme].inlay } as CSSProperties}>
      <div ref={host} className="world" />
      {!world && (
        <div className="loading">
          <img src={logo} alt="GUERRA! We Need War!" />
          {failure ? (
            <p role="alert">Não consegui montar a mesa. Este jogo precisa de WebGL 2 ligado no browser. ({failure})</p>
          ) : (
            <div className="loading-bar" role="progressbar" aria-label="A preparar a mesa" aria-valuenow={Math.round(progress * 100)}>
              <i style={{ scale: `${progress} 1` }} />
            </div>
          )}
        </div>
      )}
      {world && table === null && panel === 'rivals' && (
        <Rivals
          stage={world.stage}
          sound={sound}
          history={history}
          onFeature={feature}
          onChallenge={(rival) => {
            change({ rival, players: 2 });
            setPanel('play');
          }}
          onClose={close}
        />
      )}
      {world && table === null && panel !== 'rivals' && <Menu stage={world.stage} sound={sound} bubble={bubble} onOpen={setPanel} onExit={onExit} />}
      {world && match && (
        <Hud
          director={match.director}
          hands={match.hands}
          sound={sound}
          onRules={() => setPanel('rules')}
          onSettings={() => setPanel('settings')}
          onAgain={deal}
          onLeave={() => setTable(null)}
          key={match.session.id}
        />
      )}
      {panel === 'play' && <SetupPanel settings={settings} onChange={change} onStart={deal} onClose={close} />}
      {panel === 'rules' && <Rules onClose={close} />}
      {panel === 'tests' && <Lab onClose={close} />}
      {panel === 'settings' && <SettingsPanel settings={settings} onChange={change} sound={sound} onTests={match ? null : () => setPanel('tests')} onClose={close} />}
      {panel === 'history' && (
        <HistoryPanel
          history={history}
          onClear={() => {
            clearHistory();
            setHistory([]);
          }}
          onClose={close}
        />
      )}
      {panel === 'ranking' && <RankingPanel history={history} onClose={close} />}
    </div>
  );
}

function newMatch(stage: Stage, sound: Sound, { players, rival, speed, auto, taps }: Settings): Match {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const seating = seatPlayers(players, stage.layout, seed, rival ? [rival] : []);
  const session = new GuerraSession({ playerCount: players, seed, rivals: seating.rivals, tempo: 0.42 });
  session.setSpeed(speed);
  session.setAuto(auto);
  const director = new Director(stage, sound, session, seating);
  const hands = new Hands(director);
  hands.options.taps = taps;
  return { session, director, hands };
}
