# Star White Bloom

Americana, 19 a 22 anos. Impulsiva, criativa, competitiva. "Haha! Vais perder, darling. Certo?"

**Estado:** arte, esqueleto e integração no jogo feitos e verificados. Falta a validação do dono do projeto.

Star é o nome por que todos a tratam. O nome verdadeiro é **Frank**, e no jogo aparece sempre como Star.

A Star foi a última das três a deixar de ser uma pintura só. Até aqui era um desenho de corpo inteiro com a cara
pintada por cima, aos saltos, e sem expressões — o oposto do que ela é. Agora tem o mesmo motor das outras duas:
camadas, três poses de braço, pálpebras que fecham, boca que abre e doze caras.

## Matriz de consistência

Fontes: a pintura antiga do jogo (`art/star.webp`, agora retirada), a maquete do menu, o quadro da mesa e o cartaz
(`docs/arte/referencias/2026-12/`).

| | Em todas ou quase todas | Contradição | Solução |
| --- | --- | --- | --- |
| Cabelo | Loiro, aos caracóis, pelo ombro | Liso e apanhado em duas fichas | Caracóis: é o que faz a silhueta dela. Ondas soltas a bater nos ombros |
| Boné | De beisebol, virado para trás | Navy na pintura antiga; vermelho na maquete; preto no cartaz | **Navy.** É o que está no jogo e nas cartas há meses, e o vermelho já é da Zuleika. O boné é uma peça só: trocar a cor é um passo |
| Estrela no boné | Branca, de cinco pontas | Uma ou duas; ao lado ou à frente | Uma, branca, do lado de quem vê |
| Top | Tem uma estrela ao peito | **Preto com estrela branca** nas referências; branco com estrela navy na pintura antiga | Branco com estrela navy: numa sala escura um top preto desaparece, e ela é a única das três que traz branco |
| Casaco | Universitário, aberto, com estrelas nas mangas | Preto e vermelho no cartaz; branco e cinza na mesa | Navy com forro claro e estrelas brancas. Fechado até ao peito: fica o decote redondo, não a pele |
| Gargantilha | Preta, com estrelas douradas e um pingente | Estrela pendurada, ou só a fita | Fita preta com estrelas pequenas e uma estrela dourada pendurada |
| Brincos | Aros grandes | Dourados na pintura antiga; ausentes noutras | Aros dourados, pintados na folha da cara. Já lá estavam; só voltaram ao sítio |
| Olhos | Grandes, azuis, muito abertos | — | Azuis, de céu, com a pálpebra alta. É a cara mais aberta das três |
| Sardas | — | Só na pintura antiga | Ficam: travessia do nariz e das maçãs. **Proposto por nós** |
| Idade | 19 a 22 | 19 a 22 em três sítios | 19 a 22 nos dados. Não aparece no jogo |
| Altura do corpo | — | Não há duas imagens com a mesma | Não se resolve com uma pintura: a proporção vem do enquadramento, e ela é a que se inclina mais sobre a mesa |

- **Confirmado pelas referências:** boné para trás com estrela, cabelo loiro aos caracóis, aros, gargantilha com
  estrela, casaco universitário com estrelas, top com estrela, mãos na mesa.
- **Proposto por nós, por validar:** sardas, aros dourados em vez de prateados, punhos listrados brancos, calções
  de ganga em vez de calças de fato de treino.
- **Contradição assumida:** as referências querem-na de top preto e boné vermelho; ficámos no navy e no branco da
  pintura que já estava no jogo. Se o dono preferir a versão do cartaz, muda-se a cor do boné e do top — são duas
  peças, não uma arte nova.

## Em que é diferente das outras duas

Usa o mesmo motor, mas não a mesma representação. Os números estão em `STAR_MANNER` e as caras em `STAR`
(`cast/acting.ts`).

| | Zuleika | Nami | Star |
| --- | --- | --- | --- |
| Olhar | A cabeça segue os olhos quase logo | Os olhos vão; a cabeça só muito depois | A cabeça e os olhos saltam ao mesmo tempo, e depressa |
| Piscar | Normal, e pisca ao mudar de humor | Lento e raro, de 4,5 em 4,5 s ou mais | Rápido e frequente: 0,16 s, de 2 em 2 s |
| Boca | Abre, ri, mostra os dentes | Mal abre | Abre a sério: é a única que se ri de boca escancarada |
| Sobrancelha | Uma, irónica | Quase parada | As duas, muito acima |
| Carta | Bate com a mão | Pousa-a sem barulho | Atira-a e bate na mesa a sério |
| Provoca | Um dedo levantado | A mão aberta: "faz favor" | Salta e abre os braços |
| Derrota | Engole-a | Engole-a | Engole-a mal, e é a única que quase chora |

## Como é feita

A pintura mestra vem da ficha do dono — não é uma interpretação nossa: cabelo longo ondulado, aros dourados à
frente do cabelo, gargantilha com estrelas e pingente, top curto com a barriga à vista, casaco universitário fora
dos ombros. As duas poses são geradas a partir dela, para o braço mudar sem a personagem mudar.

| Ficheiro | O que é |
| --- | --- |
| `mestre.webp` | A pintura: frente, mãos na mesa, boné atrás, cara nivelada |
| `pose-queixo.webp` | Mão no queixo, o cotovelo na mesa (pose 1) |
| `pose-mao-aberta.webp` | Palma aberta ao lado do ombro (pose 2) |

Ao contrário da Zuleika e da Nami, **não há folhas `corpo-sem-feicoes` nem `cabelo`**. A pele que o motor precisa
sai do próprio mestre: as sobrancelhas, a boca e a íris são tapadas com pele copiada de 13, 26 e 9 px ao lado, na
mesma pintura, com o mesmo sombreado e as mesmas sardas. A interpolação de buracos grandes deixava uma mancha
acinzentada — foi o que se viu na primeira tentativa — e duas pinturas diferentes coladas dão sempre costura.

O olho também é o da pintura. O motor estica uma janela do mestre (o olho já desenhado, com pestanas) sobre a
abertura das pálpebras, e põe a íris por cima, que é a única parte que precisa de se mexer. Assim a Star tem o
olho que foi pintado, e não um olho montado com formas geométricas — que era a razão de a cara parecer de outro
traço.

Os números têm de ser os da pintura, e é aí que se estraga tudo com facilidade. Medidos no mestre: a íris tem
**12,2 px de raio** em (456,4, 269,5), o olho aberto acaba em **y 281** e a boca pintada vai de **x 474 a 560**.
Com a íris a r19 e a abertura até y295 o olho lê-se como olho de boneca; com as tiras dos lábios esticadas até
x424 e x599 as pontas caem no cabelo e desenham uma cunha escura de cada lado da boca.

A sobrancelha sai da cara e volta como peça móvel, amostrada ao longo da própria linha pintada, para a expressão
lhe mexer. Se ficasse também pintada na cara, o motor desenhava uma segunda por cima.

```bash
pip install opencv-python-headless numpy
python scripts/rig-star.py --qa /tmp/qa
python scripts/qa-figura.py star /tmp/qa
```

Sai `src/games/guerra/art/star/atlas.webp` (2048×1088, 330 KB) e `rig.json` (35 peças).

### As medidas

`scripts/medir-star.py` lê o mestre e imprime onde estão os olhos, a boca, o queixo, a risca do cabelo, a
gargantilha e as mãos, e grava `/tmp/s/medidas.png` com tudo marcado. As constantes do `rig-star.py` saem daí.

### As três poses do braço

Cada pose é uma folha inteira, pintada na mesma tela do mestre: a mão no queixo (`pose-queixo`) e a palma aberta
(`pose-mao-aberta`, guardada espelhada, porque a mão levantada está do lado esquerdo da folha). Da folha saem três
peças — a manga (`jackR`), a mão com o antebraço (`foreR`) e a boca da manga (`cuffR`) — e **nada mais**: o corpo
não leva nem as mãos nem as mangas da pose 0, senão viam-se três mãos e uma manga a mais quando ela levanta o braço.

O que parte estas peças, e o que ficou aprendido a fazer:

- A **pulseira listrada** corta a mancha de pele em duas. A mão, a pulseira e o antebraço são apanhados juntos: às
  manchas de pele somam-se os pixels dentro de uma caixa sobre a pulseira (tudo menos o traço preto), fecha-se por
  dentro e dilata-se 9 px. Sem isto o `foreR1` saía com 14×14.
- O contorno é o da mancha **tal e qual**, sem `snap`: o `snap` encolhia-o para dentro e deixava um vão entre o
  braço e a manga.
- O azul do casaco é medido **em cada folha**. Medido no mestre e usado na folha da palma, a manga saía com o
  pescoço do sítio errado — 969×960, a figura toda.
- A manga é pintada **outra vez atrás do braço** (`under`, a dilatação do braço por 41 px): no vão da boca da manga
  vê-se o braço, e não o cenário.
- As peças ficam onde a folha as pintou, por isso `enter` é `[0, 0]`: rodar a pose em volta do cotovelo do mestre
  arrancava a palma do braço. A pose do queixo guarda só o `hold`, que leva a mão com a cabeça.

`python3 scripts/pose-star.py 1 /tmp/pose-1.png` (ou `0`, ou `2`) compõe o atlas como o motor o desenha, peça a peça, e é assim que se vê
uma pose sem abrir o jogo.

## Limites, ditos antes de os perguntarem

- 1024 px por pintura, como as outras. O rosto em grande plano no ecrã "Rivais" é o sítio onde se nota mais.
- Cerca de 30° de rotação de cabeça. Mais do que isso, as camadas de trás começam a aparecer.
- Três poses de braço, trocadas de uma vez. Não há cotovelos a dobrar: o braço muda de pintura.
- A mão esquerda é sempre a mesma nas três poses; só a direita muda.
- O olho não abre e fecha como o das outras duas: o branco é pintura. A pálpebra fecha por cima, mas o olho em si não roda tanto.
- Um braço de cada vez: as duas mãos nunca se cruzam.
- O cabelo dela não abana ao ritmo da Nami nem da Zuleika: são caracóis, e ficam onde estão.
- A boca aberta usa a mesma textura interior das outras duas (dentes cerrados ou língua). Não há lábios a modelar.
