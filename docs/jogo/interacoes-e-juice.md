# Interacções, conversas e "juice" — o que mudou

## Conversas
- **Resposta de outra**: nova `#reply()` no director. Depois de um par ou de uma falha, uma segunda personagem
  responde à primeira (34 % de chance, 0,34 s depois). A mesa deixou de ser um monólogo.
- **Bate-papo nos intervalos**: antes a conversa entre elas só acontecia enquanto a mesa esperava por ti. Agora
  acontece sempre que a mesa fica quieta — à espera do jogador: 6,5 a 11 s; jogo a correr: 12 a 20 s.
- **Comentário solto** (`#smallTalk`): com o jogo a correr e sem ninguém a falar, alguém comenta o estado real da
  partida — guerra a decorrer, arsenal a menos de 4 cartas, arsenal acima de 20.
- **+8 conversas** novas em `BANTER` (19 no total), incluindo trocas a três vozes.

## Game feel
- **Par encontrado**: baque na mesa (`stage.impact`, 0,22) além do já existente `punch`, mais o texto do combo.
- **Série**: com 2 ou mais pares seguidos aparece `x2`, `x3`… no ar, em ouro a partir de `x4`, com som especial.
- **Falha**: baque de 0,3 e tremor de câmara — a mesa acusa o erro.
- Quem falha leva com a expressão das outras; o público comenta.

## Câmara
Trajectória: primeiro o plano afastou-se para mostrar a mesa toda; agora **aproximou-se de novo** e ficou
com a mesa (e as cartas) a ocupar o quadro, sem cortar as caras delas.

Valores em uso (`stage/camera.ts`, 16:9 → `WIDE`):

| plano | olho (x,y,z) | alvo (x,y,z) | fov |
| --- | --- | --- | --- |
| `pairs` | 0 / 6,15 / 6,9 | 0 / 1,75 / 0,05 | 48 |
| `round` | 0 / 5,6 / 6,7 | 0 / 1,8 / 0 | 47 |
| `war` | 0 / 5,1 / 6,4 | 0 / 1,85 / −0,1 | 45 |

Duas coisas aconteceram ao mesmo tempo: a câmara desceu ~25 % em altura e ~25 % em profundidade, e o alvo
subiu de 0,5 para ~1,8 — é esse segundo passo que empurra a mesa para baixo no ecrã e corta a faixa de chão
vazio que sobrava à frente, sem decapitar ninguém. Resultado: as cartas estão ~30 % maiores no ecrã e a grelha
inteira continua visível.

Versões verticais (`TALL`, telemóvel) acompanham mas com mais contenção — em 9:19 a largura manda, por isso só
~5 % de aproximação: `pairs` 10,1/5,2 alvo 0,35 fov 56 · `round` 8,2/6,9 alvo 0,45 fov 53 · `war` 7,7/6,4 alvo
0,5 fov 51. Mais do que isto cortava a coluna da direita.

Prova: `docs/arte/capturas/mesa-perto-pares.jpg` e `mesa-perto-ronda.jpg` (antes:
`camera-antes.jpg`, `camera-depois-pares.jpg`, `camera-depois-ronda.jpg`, `mesa-clara-*.jpg`).
Verificado: `tsc` 0 erros, build ok, 182 testes a passar, duas corridas de browser a 1440×900 e uma a 430×932
sem erros de consola (só o aviso normal do `/api/tts` em 404 no vite simples).

## Segunda camada de guião (esta volta)

- **+276 falas** novas de reacção em `EXTRA` (insultos, respostas, provocações), somadas ao guião de base por
  `merge()`: cada estímulo do jogo tem agora entre 5 e 8 falas diferentes por personagem em vez de 2 ou 3.
- **+22 conversas** novas entre elas: `BANTER` passou de 9 para **31 conversas** (86 réplicas), com trocas a duas e
  três vozes, insultos e piadas que continuam de uma fala para a outra.
- **Ritmo**: a mesa fala a cada **4,6–7,8 s** quando espera por ti (era 6,5–11 s) e a cada **7,5–13 s** com o jogo a
  correr (era 12–20 s). A fala de abertura de turno das personagens subiu de 22 % para 42 %.
- **Respostas**: a segunda personagem responde em **50–60 %** dos pares e das falhas (era 30–45 %).

Medido num jogo automático de 30 s: 7 falas distintas, incluindo uma troca a três —
«Se isto acabar em guerra, eu grito.» / «Grita. Eu ouço bem.» / «Todos ouvimos.»
Captura: `docs/arte/capturas/conversas-entre-elas.jpg`.
