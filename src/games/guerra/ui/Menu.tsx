import logo from '../art/logo.webp';
import type { Sound } from '../audio/sound.ts';
import { CAST } from '../cast/characters.ts';
import type { Bubble } from '../stage/director.ts';
import type { Stage } from '../stage/stage.ts';
import * as THREE from 'three';
import { Icon, Swords, type IconName } from './icons.tsx';
import { Speech } from './Overlay.tsx';

export type Panel = 'play' | 'rivals' | 'rules' | 'tests' | 'settings' | 'history' | 'ranking';

const ITEMS: readonly { readonly panel: Panel; readonly label: string; readonly icon: IconName }[] = [
  { panel: 'rivals', label: 'Rivais', icon: 'duel' },
  { panel: 'rules', label: 'Regras', icon: 'book' },
  { panel: 'history', label: 'Histórico', icon: 'clock' },
  { panel: 'ranking', label: 'Ranking', icon: 'crown' },
  { panel: 'settings', label: 'Configurações', icon: 'gear' },
];

export function Menu({ stage, sound, bubble, onOpen, onExit }: {
  stage: Stage;
  sound: Sound;
  bubble: Bubble | null;
  onOpen: (panel: Panel) => void;
  onExit?: (() => void) | undefined;
}) {
  const open = (panel: Panel) => () => {
    sound.unlock();
    sound.button();
    onOpen(panel);
  };
  return (
    <main className="menu">
      <h1><img src={logo} alt="GUERRA! We Need War!" width="912" height="608" /></h1>
      <p className="motto">Mais que um jogo... <em>É sobrevivência!</em></p>
      {bubble && (
        <Speech
          stage={stage}
          bubble={bubble}
          anchor={() => stage.puppets[bubble.who as keyof typeof CAST].chin(new THREE.Vector3())}
        />
      )}
      <nav className="menu-list" aria-label="Menu">
        {ITEMS.map(({ panel, label, icon }) => (
          <button key={panel} type="button" onClick={open(panel)} onPointerEnter={() => sound.tick()}>
            <Icon name={icon} /> <span>{label}</span>
          </button>
        ))}
        {onExit && (
          <button type="button" onClick={onExit}><Icon name="exit" /> <span>Sair</span></button>
        )}
      </nav>
      <button type="button" className="menu-play" onClick={open('play')} onPointerEnter={() => sound.tick()}>
        <Swords />
        <span><b>Jogar!</b><i>Joga. Sobrevive. Vence.</i></span>
      </button>
    </main>
  );
}
