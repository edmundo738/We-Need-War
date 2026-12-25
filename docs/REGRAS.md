# GUERRA!: estado das regras

Os números de secção são os do documento original.

## 1. Confirmadas, implementadas e testadas

| Regra | Testes |
| --- | --- |
| Baralho de 52 cartas, identidade única, sempre contabilizadas (2) | `deck.test.ts`, `simulation.test.ts` |
| Par = mesma família; quem acerta continua; quem falha passa a vez (3) | `pairs.test.ts` |
| Carta revelada nunca volta a ficar tapada (3.3) | `pairs.test.ts` |
| LEVA QUEM PUDER só com 8 cartas ou menos **e** falha ou recusa (4) | `pairs.test.ts` |
| Uma carta só é apanhada por um jogador (4.2) | `pairs.test.ts`, `session.test.ts` |
| Acordo por unanimidade, incluindo quem propõe (4.1) | `pairs.test.ts` |
| Quem chega às 4 sobras sem falhar pode recolhê-las ou pedir votação | `pairs.test.ts` |
| Vitória imediata com as 52 cartas (5) | `pairs.test.ts` |
| Arsenal: sai do fundo, entra pelo topo, ninguém espreita (6) | `arsenal.test.ts`, `simulation.test.ts` |
| Ás > 7 > K > Q > J > 10 > 9 > 8 > 6 > 5 > 4 > 3 > 2 (7.2) | `war.test.ts` |
| Guerra só com empate na carta mais alta (8) | `war.test.ts` |
| Ritual: escondida e visível; as escondidas só se mostram em caso de empate (9) | `ritual.test.ts` |
| Soma com +8 de família (10) | `ritual.test.ts` |
| Ás e 7 acima de qualquer soma; iguais dos dois lados anulam-se e contam a outra carta e o bónus (10.4) | `ritual.test.ts` |
| Guerra tripla: só os empatados na visível fazem o desempate | `ritual.test.ts` |
| Prolongamento é a mesma guerra, com um só prémio (11) | `ritual.test.ts` |
| Uma só carta permite participar no ritual (12) | `ritual.test.ts` |
| Prémio inclui as cartas de quem não guerreou (13) | `war.test.ts` |
| Exigência de duas cartas, só a quem guerreou, uma vez por guerra (13.1) | `war.test.ts` |
| Eliminação com arsenal a zero; classificação pela ordem de saída (14) | `survival.test.ts` |

## 2. Implementadas e testadas, mas por validar

O documento não diz o que acontece nestes casos. Escolheu-se a solução que acrescenta menos regras.

| Situação | O que o jogo faz | Onde se muda |
| --- | --- | --- |
| **Guerra em que todos ficam sem cartas e empatados** (ver abaixo) | São eliminados juntos; o prémio fica para quem vencer a ronda seguinte | `leaveWarUnresolved` em `war.ts` |
| Quem é "o mais fraco" | Quem tem menos cartas. Em caso de empate, escolhe quem propõe | `weakestPlayers` em `pairs.ts` |
| Dois eliminados na mesma ronda | Partilham a posição | `settle` em `war.ts` |
| Ordem em que as cartas ganhas entram no arsenal | Primeiro a carta do vencedor, depois as outras pela ordem da mesa, depois cada ritual | `cardsInDispute` em `war.ts` |
| Só uma carta para o ritual | Vai como visível. Num empate conta só o seu valor | `placeRitual` em `war.ts` |
| Adversário com uma só carta quando lhe exigem duas | Entrega essa | `demand` em `war.ts` |
| "Pode exigir" | É um direito: o vencedor pode não o usar | `demand` em `war.ts` |
| Acabar os pares com zero cartas | Eliminado antes da primeira ronda | `leavePairPhase` em `war.ts` |
| Falhar de propósito com duas cartas à vista que não são par | Não é permitido: tem de procurar | `pickCard` em `pairs.ts` |
| Carta apanhada virada para baixo no LEVA QUEM PUDER | Ninguém a vê, nem quem a apanhou | `grabCard` em `pairs.ts` |

### A guerra em que os dois ficam a zero

É rara mas possível, porque há cartas nas mãos de quem não está na guerra. Exemplo com quatro jogadores, em que A e B
têm três cartas cada:

| | Ronda | Escondida | Visível | Total |
| --- | --- | --- | --- | --- |
| A | 9♥ | 6♠ | 5♥ | 11 |
| B | 9♣ | 6♦ | 5♣ | 11 |

Empatam na ronda, na visível e na soma, e já não têm cartas. As outras 46 estão com C e D. Em 3000 partidas simuladas
por configuração aconteceu 1 vez com 4 jogadores, 8 com 6 e 81 com 10. Com 2 e 3 jogadores não apareceu.

## 3. Incoerências no documento original

- **3.4** dá como falha "revelar duas cartas de Copas". Pela regra 3.2, duas cartas de Copas são um par. Vale a 3.2.
- **10.3** dá 5♥ aos dois jogadores ao mesmo tempo. Só existe um 5♥; nos testes, B usa 5♠. O resultado (19 contra 18)
  mantém-se.

## 4. A saber

- **A vitória com as 52 cartas é muito rara.** Em 21 000 partidas simuladas entre adversários automáticos não
  aconteceu nenhuma vez. A regra está implementada e testada num cenário montado para isso.
- **Uma partida é longa.** Com 4 jogadores, metade passa das 188 rondas. Por isso existem as velocidades 2× e 4× e o
  modo automático, que joga só as cartas em que não há escolha.
