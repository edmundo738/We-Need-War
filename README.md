# We Need War

We Need War é o jogo. Lá dentro, à mesa, joga-se **GUERRA!**, um jogo de cartas de memória e sobrevivência.

Esta versão traz a GUERRA! completa, de 2 a 10 jogadores. À tua frente sentam-se a **Zuleika Zulu Zimbo**, a
**Star White Bloom** e a **Nami Senji**; a partir de cinco juntam-se os gatos da casa. Joga-se em quatro salas:
Tóquio neon, casino luxuoso, mansão anime e cidade urbana. Em **Rivais** conheces cada uma antes de a desafiar.

![Menu](docs/arte/capturas/menu.webp)
![Rivais](docs/arte/capturas/rivais.webp)
![Guerra](docs/arte/capturas/guerra.webp)

## Como se joga com as mãos

- **Pares:** toca numa carta e depois noutra.
- **Arsenal:** agarra a carta do fundo da tua pilha, puxa até ela se soltar e larga-a, ou atira-a, na mesa.
- **Leva quem puder:** varre a mesa com o dedo ou o rato premido.
- **Tributo:** puxa do topo ou do fundo da pilha de quem perdeu a guerra, ou usa os botões.
- **Teclado:** setas e espaço. Em Configurações há "Um toque basta", para quem não quer ou não pode arrastar.

## Jogar online

**[Jogar a GUERRA!](https://edmundo738.github.io/We-Need-War/)** — abre no browser, sem instalar nada. Funciona no
computador e no telemóvel; com dedo, rato ou teclado.

Cada envio para este repositório compila e publica o jogo em cerca de um minuto (`.github/workflows/pages.yml`).
O ambiente `github-pages` do repositório só aceita publicações de `main`, por isso o trabalho deixa o endereço no
ambiente `pre-visualizacao`, que aceita qualquer ramo.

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
docs/arte/            direcção artística, auditoria, referências e pinturas de origem
  DIRECAO.md          o que se procura, regras de desenho e decisões
  AUDITORIA.md        o que estava mal, o que se resolveu e o que falta
  zuleika/, nami/     ficha, camadas, malha, animação e verificação de cada uma
scripts/              preparação da arte: `rig-<nome>.py` recorta, `qa-figura.py` verifica
```

- **O motor decide tudo.** Recebe comandos (`dispatch`) e devolve eventos, ou recusa com um motivo. Cada comando
  corre sobre uma cópia do estado, que só é confirmada depois de se contarem as 52 cartas.
- **O que está escondido não sai do motor.** A interface e os adversários recebem a mesma vista pública, onde um
  arsenal é só um número.
- **O motor não espera pela cena; a cena é que segura a mesa.** O `Director` recebe os eventos, anima-os por ordem e
  só depois deixa a partida avançar. Trocar a cena não mexe em regra nenhuma.
- **As personagens entram pelo contrato `Actor`**, e a cena não sabe como cada uma está feita. A Zuleika e a Nami
  são figuras em camadas (`stage/figure/`, 39 e 36 peças, cada uma numa só malha). A Star ainda é uma pintura só com o
  rosto desenhado por cima (`stage/puppet.ts`), à espera de arte própria.
- **A mesma semente repete a mesma partida**, o que permite reproduzir qualquer problema.

Para juntar outro jogo a We Need War, implementa `MiniGame` (`src/shell/minigame.ts`) e acrescenta-o à lista em
`src/shell/App.tsx`. O jogo exterior recebe a classificação no fim de cada partida.
