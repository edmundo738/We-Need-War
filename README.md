# We Need War

We Need War é o jogo. Lá dentro, à mesa, joga-se **GUERRA!**, um jogo de cartas de memória e sobrevivência.

Esta versão traz a GUERRA! completa, de 2 a 10 jogadores. À tua frente sentam-se a **Zuleika Zulu Zimbo**, a
**Star White Bloom** e a **Hinami Senji**; a partir de cinco juntam-se os gatos da casa. Joga-se em quatro salas:
Tóquio neon, casino luxuoso, mansão anime e cidade urbana.

![Menu](docs/arte/capturas/menu.webp)
![Guerra](docs/arte/capturas/guerra.webp)

## Como se joga com as mãos

- **Pares:** toca numa carta e depois noutra.
- **Arsenal:** agarra a carta do fundo da tua pilha, puxa até ela se soltar e larga-a, ou atira-a, na mesa.
- **Leva quem puder:** varre a mesa com o dedo ou o rato premido.
- **Tributo:** puxa do topo ou do fundo da pilha de quem perdeu a guerra, ou usa os botões.
- **Teclado:** setas e espaço. Em Configurações há "Um toque basta", para quem não quer ou não pode arrastar.

## Correr

```bash
npm install
npm run dev        # abre o jogo em http://localhost:5173
npm test           # testes das regras e da sessão
npm run simulate   # joga centenas de partidas completas e resume o resultado
npm run build      # versão final em dist/
```

## Organização

```
src/shell/            We Need War: entrada e contrato com os jogos lá de dentro
src/games/guerra/
  engine/             regras. Não conhece interface, tempo nem adversários
  bots/               adversários. Só veem o que se vê à mesa, e esquecem-se
  session/            ritmo da partida e texto que explica cada resultado
  cast/               as personagens: feitio, expressões, falas
  stage/              o mundo em 3D (three.js): sala, mesa, câmara, cartas, marionetas, efeitos
    director.ts       transforma cada evento do motor numa cena
    hands.ts          puxar, varrer, atirar
  audio/              som sintetizado na hora: não há ficheiros de áudio
  profile/            preferências, histórico e ranking, guardados no browser
  ui/                 menu, placas e janelas por cima da cena
  art/                pinturas usadas no jogo
tests/
docs/REGRAS.md        estado de cada regra e questões por validar
docs/arte/            referências, pinturas de origem e capturas
```

- **O motor decide tudo.** Recebe comandos (`dispatch`) e devolve eventos, ou recusa com um motivo. Cada comando
  corre sobre uma cópia do estado, que só é confirmada depois de se contarem as 52 cartas.
- **O que está escondido não sai do motor.** A interface e os adversários recebem a mesma vista pública, onde um
  arsenal é só um número.
- **O motor não espera pela cena; a cena é que segura a mesa.** O `Director` recebe os eventos, anima-os por ordem e
  só depois deixa a partida avançar. Trocar a cena não mexe em regra nenhuma.
- **As personagens são marionetas.** Cada pintura tem pesos de esqueleto (`*-rig.png`) para cabeça, cabelo, tronco e
  braços, e o rosto é desenhado por cima, em código, com 14 expressões. `scripts/prep-personagens.py` prepara uma nova.
- **A mesma semente repete a mesma partida**, o que permite reproduzir qualquer problema.

Para juntar outro jogo a We Need War, implementa `MiniGame` (`src/shell/minigame.ts`) e acrescenta-o à lista em
`src/shell/App.tsx`. O jogo exterior recebe a classificação no fim de cada partida.
