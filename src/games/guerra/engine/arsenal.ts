import type { CardId } from './cards.ts';

let readCards: (arsenal: Arsenal) => readonly CardId[];

/**
 * Pilha privada de um jogador.
 *
 * Fundo = cartas mais antigas. Topo = cartas mais recentes.
 * Não há forma de consultar, reordenar ou tirar cartas do meio: a classe só
 * expõe o tamanho e as operações que as regras permitem.
 */
export class Arsenal {
  /** Índice 0 = fundo. */
  #cards: CardId[];

  static {
    readCards = (arsenal) => arsenal.#cards;
  }

  constructor(bottomToTop: readonly CardId[] = []) {
    this.#cards = [...bottomToTop];
  }

  get size(): number {
    return this.#cards.length;
  }

  /** Retirada normal: a carta mais antiga, no fundo. */
  drawOldest(): CardId | undefined {
    return this.#cards.shift();
  }

  /** Entrada de cartas, sempre no topo. A última da lista fica por cima. */
  addToTop(cards: readonly CardId[]): void {
    this.#cards.push(...cards);
  }

  /** Só para a exigência do vencedor de uma guerra. */
  takeFromTop(): CardId | undefined {
    return this.#cards.pop();
  }

  /** Só para a exigência do vencedor de uma guerra. */
  takeFromBottom(): CardId | undefined {
    return this.#cards.shift();
  }

  clone(): Arsenal {
    return new Arsenal(this.#cards);
  }
}

/**
 * Leitura interna para a verificação de integridade e para os testes.
 * Não é exportada por `engine/index.ts`, por isso a interface e os adversários
 * não têm acesso a ela.
 */
export { readCards as auditArsenal };
