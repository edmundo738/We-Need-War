import type { ComponentType } from 'react';

/**
 * We Need War é o jogo; GUERRA! é um jogo que se joga lá dentro. Este é o único
 * contrato entre os dois: o exterior abre um jogo e recebe o resultado.
 */
export interface MiniGame {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly Component: ComponentType<MiniGameProps>;
}

export interface MiniGameProps {
  /** Chamado quando uma partida chega ao fim. Pode haver várias antes de sair. */
  onFinish?(result: MiniGameResult): void;
  /** O jogador saiu do jogo. Sem isto, o menu não mostra a saída. */
  onExit?(): void;
}

export interface MiniGameResult {
  readonly ranking: readonly {
    readonly name: string;
    readonly place: number;
    readonly isPlayer: boolean;
  }[];
}
