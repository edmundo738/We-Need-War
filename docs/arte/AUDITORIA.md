# Auditoria visual

Estado antes da reconstrução: commit `d8b59e5`. Só arte, animação e apresentação. As regras, as fases, os adversários
e o motor não foram analisados nem alterados.

Cada ponto diz de onde vem: **confirmado** (visto no código ou numa captura), **limitação** (o motor não consegue),
**provável** (causa mais plausível, sem prova) e **proposta**.

## Personagens

| Ponto | Estado | O que se viu |
| --- | --- | --- |
| Uma pintura, não uma personagem | Confirmado | Cada uma é um PNG de 1024 px sobre uma malha de 56 × 56 com pesos. Não há camadas: cabelo, cara e roupa são a mesma tinta. |
| Sem cotovelo, pulso nem mãos | Limitação | Os braços só sobem na vertical. Não há segunda pose. |
| Virar a cabeça é empurrar tinta | Limitação | Um único deslocamento para tudo. O nariz e a orelha andam o mesmo. |
| Brincos, anilhas e tranças presos | Limitação | Não têm movimento próprio. |
| Dois estilos na mesma cara | Confirmado | Os olhos, a boca e as sobrancelhas eram vetores de canvas por cima de um busto pintado. |
| As três são a mesma marioneta | Confirmado | Os mesmos 7 gestos e a mesma tabela de 14 estados. Só mudavam três números e pequenos ajustes de boca. |
| O corpo é a mensagem | Confirmado | Três decotes no centro do ecrã, com brilho pintado, e poses frontais quase iguais. |
| Luz pintada | Confirmado | A Zuleika tinha contraluz vermelho na própria tinta. Em salas de outra cor ficava errado. |

## Cena, câmara e interface

| Ponto | Estado | O que se viu | Situação |
| --- | --- | --- | --- |
| "Testes" no menu do jogador | Confirmado | Ferramenta de desenvolvimento ao lado de Regras | Resolvido: passou para dentro de Configurações |
| Botões do menu sobre a manga e a mão da Star | Confirmado | `antes-depois-menu.webp` | Resolvido: a lista subiu para o lado vazio |
| Não havia apresentação das rivais | Confirmado | Só apareciam sentadas | Resolvido: ecrã "Rivais" |
| Tributo corta a cabeça de quem paga | Confirmado | A câmara olhava para a pilha | Resolvido em ecrã largo, com quatro e com seis jogadores |
| Voto por cima do número de cartas | Confirmado | "Sim" e "Não" tapavam o arsenal | Resolvido |
| "RECUSO" sobre a placa e a pilha | Confirmado | Texto 3D demasiado baixo | Resolvido |
| Na vitória, a classificação tapava a cara da rival do lado | Confirmado | `antes-depois-vitoria.webp` | Resolvido: a câmara abre para o outro lado |
| A pintura da sala acabava à vista no grande plano | Confirmado | Faixa escura à direita quando ganhava a Star | Resolvido: a pintura continua em espelho |
| Moldura vazia no título "Zuleika vence a guerra" | Confirmado | O primeiro retrato chegava um instante depois | Resolvido |
| "10.º lugar" sobreposto no telemóvel | Confirmado | Partidas de dez | Em aberto |
| A sala "cidade" está abaixo das outras três | Confirmado | É desenhada em código; as outras são pinturas | Em aberto |
| Som | Provável | Os níveis foram medidos, mas ninguém o ouviu | Em aberto |

O que já estava bem e ficou: mesa com reflexo e sombra de contacto, cartas legíveis, câmara baixa no menu que sobe
para a mesa, corte dos olhos na guerra.

## Antes e depois

Cada imagem tem a versão antiga à esquerda e a nova à direita, no mesmo momento do jogo, a 1920 × 1080.

![Menu](auditoria/antes-depois-menu.webp)
![Guerra](auditoria/antes-depois-guerra.webp)
![Corte dos olhos](auditoria/antes-depois-corte.webp)
![Vitória da Zuleika](auditoria/antes-depois-vitoria.webp)
![Derrota da Zuleika](auditoria/antes-depois-derrota.webp)

A Star e a Nami são as antigas nas duas colunas. Todos os defeitos da primeira tabela continuam nelas.

## Desempenho

Medido em Chromium **sem placa gráfica**, com desenho por software em dois processadores, quatro jogadores, sala de
Tóquio. Serve para comparar as duas versões, não para dizer a quantos quadros o jogo corre numa máquina real. Isso
continua por medir.

| | Antes | Depois |
| --- | --- | --- |
| Quadro a 1920 × 1080 | 1444 e 1464 ms | 1501 e 1508 ms |
| Chamadas de desenho | 323 | 324 |
| Triângulos | 49 026 | 53 702 |
| Cálculo da Zuleika por quadro | 0,02 ms | 0,38 a 0,46 ms |
| Dados enviados à placa por quadro | — | cerca de 95 KB, os vértices dela |
| Arte da Zuleika a descarregar | 1 pintura e 1 mapa de pesos | atlas de 346 KB |

A 1366 × 768 a versão nova faz o quadro em 905 ms e o cálculo da Zuleika em 0,45 ms.

- **Camadas da Zuleika:** quase todo o custo é de processador. Num quadro de 16,7 ms leva menos de 3%. Com as três
  em camadas, contar com o triplo.
- **Contraluz e luz da sala:** duas leituras extra da textura, só nas peças da silhueta.
- **Retratos da interface:** uma leitura da placa por retrato, até 14 vezes por segundo, só enquanto estão no ecrã.
- **Pintura da sala em espelho:** 1200 triângulos, nenhuma textura nova.
- **Se o aparelho atrasar**, a cena baixa a resolução antes de perder movimento. Já era assim.

## Ordem proposta

1. Validar a Zuleika com o dono do projeto.
2. Star com arte própria, depois Nami. Nunca por recoloração da Zuleika.
3. Só então rever a composição do menu, que depende das três silhuetas novas.
