import type { MiniGame } from '../../shell/minigame.ts';
import { GuerraGame } from './ui/GuerraGame.tsx';

export const guerra: MiniGame = {
  id: 'guerra',
  title: 'Guerra!',
  description:
    'Conquista pares da mesma família, decora o que guardaste e sobrevive até seres o último com cartas.',
  Component: GuerraGame,
};
