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
Mais perto e mais baixa, com o alvo na mesa em vez do fundo: a mesa e as cartas passam a ser o assunto do plano.
`pairs` 6,9/8,0 fov 46 · `round` 5,9/7,9 fov 45 · `war` 5,3/7,3 fov 43
(antes: 6,7/8,3 fov 44 · 5,1/8,6 fov 42 · 4,8/8,1 fov 41). As versões verticais acompanham.

Prova: `docs/arte/capturas/camera-antes.jpg`, `camera-depois-pares.jpg`, `camera-depois-ronda.jpg`.
Verificado: `tsc` 0 erros, build ok, 182 testes a passar.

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
