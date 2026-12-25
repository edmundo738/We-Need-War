import { guerra } from '../games/guerra/index.tsx';

/**
 * We Need War. Por enquanto só há um jogo lá dentro e o menu dele é a primeira coisa que se vê.
 * Quando houver mais, é aqui que se escolhe qual abrir, e `onExit` traz o jogador de volta.
 */
export function App() {
  return <guerra.Component />;
}
