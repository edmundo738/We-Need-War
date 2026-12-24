import type { GuerraEngine, GuerraEvent } from '../engine/index.ts';
import type { Bot } from './bot.ts';

/**
 * Joga a partida até ao fim com os adversários automáticos, sem pausas.
 * Devolve `false` se atingir o limite de comandos antes de haver vencedor.
 */
export function playToTheEnd(
  engine: GuerraEngine,
  bots: readonly Bot[],
  { maxCommands = 500_000, onEvent }: { maxCommands?: number; onEvent?: (event: GuerraEvent) => void } = {},
): boolean {
  for (let count = 0; count < maxCommands; count++) {
    const view = engine.view;
    if (view.phase === 'GAME_OVER') return true;
    const command =
      view.phase === 'SETUP'
        ? ({ type: 'START' } as const)
        : view.canAdvance
          ? ({ type: 'ADVANCE' } as const)
          : bots.map((bot) => bot.decide(view)).find((decision) => decision !== null);
    if (!command) throw new Error(`Ninguém pode agir em ${view.phase}`);
    const result = engine.dispatch(command);
    if (!result.ok) throw new Error(`${command.type} recusado: ${result.error.message}`);
    for (const event of result.events) {
      for (const bot of bots) bot.observe(event);
      onEvent?.(event);
    }
  }
  return false;
}
