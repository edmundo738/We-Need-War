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
| A cara do triunfo nunca se via: a fala da vitória apagava-a | Confirmado | Visto quadro a quadro com a Nami | Resolvido para as três: volta depois da fala, já no grande plano |
| Olhos quase fechados quando outra ganha a guerra | Confirmado | A pálpebra de quem olha para baixo somava-se a uma cara triste | Resolvido com um limite. Medido quadro a quadro em 15 minutos de jogo e em duas guerras: a Zuleika só fecha os olhos a piscar, 175 ms no máximo. (A rir também os fecha, de propósito.) Uma captura ainda pode apanhar um piscar a meio |
| "A Zuleika ficou só com as mangas e as mãos" | Confirmado | A cara, o cabelo e o tronco sumiam e não voltavam até recarregar a página. O mesmo aconteceu à Nami, enquanto ela ainda usava a maneira da Zuleika | Resolvido: `antes-depois-some.webp` |
| "10.º lugar" sobreposto no telemóvel | Confirmado | Partidas de dez | Em aberto |
| A sala "cidade" está abaixo das outras três | Confirmado | É desenhada em código; as outras são pinturas | Em aberto |
| Som | Provável | Os níveis foram medidos, mas ninguém o ouviu | Em aberto |

O que já estava bem e ficou: mesa com reflexo e sombra de contacto, cartas legíveis, câmara baixa no menu que sobe
para a mesa, corte dos olhos na guerra.

## O corpo que desaparecia (resolvido)

A Zuleika ficava com as mangas e as mãos à mesa e mais nada. As peças que faltavam eram sempre as que passam pelo
osso da cabeça — cara, tronco, cabelo, flor, brincos. As mangas, os antebraços e os punhos não passam por lá, e por
isso ficavam.

Causa: dois pedidos de quadro podem trazer o mesmo instante, e o passo desse quadro é de zero segundos. A Zuleika
segue os olhos com pressa infinita (`heed: Infinity`), e `1 - exp(-0 × Infinity)` dá `NaN`. O rumo da cabeça ficava
`NaN`, e como as molas multiplicam o erro em vez de o largarem, a figura ficava assim para sempre. A Star não sofre
disto porque é uma pintura; a Nami só sofreu enquanto usava a maneira da Zuleika.

Correcção: `approach(dt, pressa)` em `motion.ts` devolve 0 num passo nulo, 1 com pressa infinita e sempre um número
entre 0 e 1. Ficou também uma rede de segurança em `figure.ts`: se algum valor da pose vier inválido, volta ao
repouso no mesmo quadro e deixa aviso na consola, para não ser preciso recarregar.

Como se provou: um quadro com passo nulo, cinco vezes, mais um passo negativo e um de um nanossegundo, num browser
automático com quatro jogadores. Antes da correcção a Zuleika ficava sem cara e sem tronco; depois disso as três
mantêm a cabeça no sítio, sem nenhum aviso na consola. Pixels: escondendo cada figura e comparando os quadros, a
cabeça da Zuleika muda 30,5 de diferença média, a da Nami 39,5 e a da Star 65,7 — as três estão a ser desenhadas.
O caso está em `tests/motion.test.ts` (7 testes novos, 172 no total) e reproduz-se com um `update(0)` na figura.

![A Zuleika antes e depois](auditoria/antes-depois-some.webp)

## Antes e depois

Cada imagem tem a versão antiga à esquerda e a nova à direita, no mesmo momento do jogo, a 1920 × 1080.

![Menu](auditoria/antes-depois-menu.webp)
![Guerra](auditoria/antes-depois-guerra.webp)
![Corte dos olhos](auditoria/antes-depois-corte.webp)
![Nami de perto](auditoria/antes-depois-nami.webp)
![Vitória da Zuleika](auditoria/antes-depois-vitoria.webp)
![Derrota da Zuleika](auditoria/antes-depois-derrota.webp)

Menu, guerra e "Nami de perto" já têm a Zuleika e a Nami novas. As outras três foram tiradas quando só a Zuleika estava
feita, por isso a Nami que lá aparece é a antiga. O ecrã "Rivais" não existia no início: o "antes" da Nami é a pintura
antiga nesse ecrã, no commit `53457a5`.

A Star é a antiga em todas as colunas. Os defeitos da primeira tabela continuam nela.

## Desempenho

Medido em Chromium **sem placa gráfica**, com desenho por software em dois processadores, quatro jogadores, sala de
Tóquio. Serve para comparar as duas versões, não para dizer a quantos quadros o jogo corre numa máquina real. Isso
continua por medir.

| | Antes | Só a Zuleika nova | Zuleika e Nami novas |
| --- | --- | --- | --- |
| Quadro a 1920 × 1080 | 1444 e 1464 ms | 1501 e 1508 ms | 1478 e 1486 ms |
| Quadro a 1366 × 768 | — | 905 ms | 852 e 946 ms |
| Chamadas de desenho | 323 | 324 | 325 |
| Triângulos | 49 026 | 53 702 | 57 874 |
| Cálculo da Zuleika por quadro | 0,02 ms | 0,38 a 0,46 ms | 0,46 a 0,51 ms |
| Cálculo da Nami por quadro | — | — | 0,42 a 0,50 ms |
| Arte a descarregar | pintura e mapa de pesos | atlas de 346 KB | mais um atlas de 296 KB |

As diferenças de tempo entre as duas últimas colunas são ruído da medição.

- **Duas figuras em camadas:** quase todo o custo é de processador. Num quadro de 16,7 ms levam juntas cerca de 6%.
  Com a Star, contar com 9%.
- **Contraluz e luz da sala:** duas leituras extra da textura, só nas peças da silhueta.
- **Retratos da interface:** uma leitura da placa por retrato, até 14 vezes por segundo, só enquanto estão no ecrã.
- **Pintura da sala em espelho:** 1200 triângulos, nenhuma textura nova.
- **Se o aparelho atrasar**, a cena baixa a resolução antes de perder movimento. Já era assim.

## Ordem proposta

1. Validar a Zuleika e a Nami com o dono do projeto.
2. Star com arte própria. Nunca por recoloração de uma das outras.
3. Só então rever a composição do menu, que depende das três silhuetas novas.
