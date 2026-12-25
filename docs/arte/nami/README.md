# Nami Senji

Japonesa, 22 anos. Observadora, reservada, fria, calculista. "Hmph. Ainda achas que vais ganhar?"

**Estado:** arte, esqueleto e integração no jogo feitos e verificados. Falta a validação do dono do projeto.

O nome é **Nami**. O texto de dezembro e um pedido posterior escrevem "Hinami", mas o dono corrigiu-o antes de forma
expressa, e vale essa correção.

## Matriz de consistência

Fontes: ficha D (`referencias/nami.webp`), quadro da mesa, maquete do menu, cartaz.

| | Em todas ou quase todas | Contradição | Solução |
| --- | --- | --- | --- |
| Cara | Estreita, pele muito clara, olhar de cima | Mais nova na ficha D, mais adulta no cartaz | Queixo fino e cara de adulta; um só mestre frontal |
| Olhos | Vermelhos, rasgados, semicerrados | De abertos a quase fechados | Meio fechados em repouso. Abri-los de todo fica para a surpresa |
| Cabelo | Preto | Apanhado na ficha D e na mesa; comprido e liso na maquete e no cartaz | Comprido e liso, com franja: faz a silhueta estreita e vertical que falta às outras duas |
| Flor | Uma ou mais, no cabelo | Rosa ou vermelha; uma, várias ou um arranjo | Uma só, vermelha, com duas borlas |
| Brinco | Borla vermelha | Brinco na maquete, ausente no cartaz | As borlas passaram para a flor. Não usa brincos |
| Roupa | Preto e vermelho, corte oriental | Biquíni, decote recortado, ombros à mostra ou vestido fechado | Túnica preta fechada até ao pescoço, com três nós de prata |
| Casaco | — | Só na mesa, caído dos ombros | Comprido, cinza-violeta, vestido. Recua diante do vermelho da Zuleika |
| Luva | Comprida e sem dedos na maquete | Ausente nas outras | Uma só, curta, na mão que ela mostra |
| Gesto | Queixo na mão | — | É a pose de pensar |
| Calçado | — | — | Botim raso preto, calças largas. Só existe na ficha |
| Idade | 20 e poucos | 18 a 20, 20 a 23, 20 a 25 | 22 |

- **Confirmado pelas referências:** cabelo preto, pele clara, olhos vermelhos, flor, borla vermelha, preto e vermelho,
  queixo na mão.
- **Proposto por nós, por validar:** casaco cinza-violeta, luva única, nós de prata, borlas na flor em vez de brinco,
  delineado vermelho no canto do olho.
- **Retirado da versão antiga:** top de biquíni, ombros nus, flores cor-de-rosa em grinalda, brilho na pele.

## Em que é diferente da Zuleika

Usa o mesmo motor, mas não a mesma representação. Os números estão em `NAMI_MANNER` e as caras em `NAMI`
(`cast/acting.ts`).

| | Zuleika | Nami |
| --- | --- | --- |
| Olhar | A cabeça segue os olhos quase logo | Os olhos vão; a cabeça só os segue muito depois |
| Piscar | Normal, e pisca ao mudar de humor | Lento e raro, de 4,5 em 4,5 s ou mais. Não pisca ao mudar de humor |
| Boca | Abre, ri, mostra os dentes | Mal abre. Quem fala são as pálpebras |
| Carta | Bate com a mão | Pousa-a sem barulho |
| Provoca | Um dedo levantado | A mão aberta: "faz favor" |
| Ganha a partida | Satisfação controlada | Mostra a mão aberta, como quem mostra uma conta certa |
| Perde | Engole e baixa os olhos | Baixa os olhos e não procura ninguém |

## Ficha

| Ficheiro | O que mostra |
| --- | --- |
| `01-voltas.webp` | Frente e costas em T-pose, lado, com as mesmas linhas de altura |
| `02-retratos.webp` | Cara em quatro ângulos |
| `03-expressoes.webp` | As doze expressões, fotografadas do motor |
| `04-detalhes.webp` | Olho, boca, franja, flor, gola, mãos, forro |
| `05-paleta.webp` | Cores medidas no mestre |
| `06-malha.webp` | O motor em repouso e a malha por cima |
| `07-movimento.webp` | Seis tiras de animação com tempos |
| `08-verificacao.webp` | Camadas, pontos de referência, comparação com o mestre |
| `09-de-lado.webp` | A câmara de −32° a 32° em volta dela, com a cabeça a virar |

![Voltas](01-voltas.webp)
![Expressões](03-expressoes.webp)
![Movimento](07-movimento.webp)

As folhas 01 e 02 são só para desenhar: não entram no jogo. Na 01 as mangas têm pétalas que o mestre não tem, e na 02 os
retratos tocam-se e o último está cortado à direita. Vale o mestre.

## Como está feita

1. **Pinturas** em `../fonte/nami/`: mestre, corpo sem feições, cabelo de trás e duas poses de braço, todas na mesma
   tela de 1024 px. `voltas`, `costas` e `angulos` são só de consulta.
2. **`scripts/rig-nami.py`** separa as peças e pinta o que estava escondido: testa, orelhas, pescoço debaixo do queixo,
   cabelo atrás da cara, forro da manga e a manga por trás do braço levantado. O atlas tem 296 KB.
3. **`scripts/figura.py`** é a oficina comum às duas personagens; **`stage/figure/`** é o motor comum. O que é de cada
   uma vem do `rig.json` e do feitio.

O que ela obrigou o motor a aprender:

- **Madeixas largas** que seguem a cabeça em cima e pousam no peito em baixo.
- **Borlas** com peso, cada uma com o seu balanço.
- **Sombra da franja** calculada em cada quadro: quando a pálpebra desce, a sombra cai sobre ela.
- **Braço que entra a rodar pelo cotovelo**, em vez de subir de dentro da manga.
- **Mãos diferentes**: só uma tem luva, por isso nenhum braço é espelho do outro.

Para refazer:

```bash
pip install opencv-python-headless numpy pillow
python scripts/rig-nami.py --qa /tmp/qa
python scripts/qa-figura.py nami /tmp/qa
npx vitest run tests/figure.test.ts
```

## Verificação

| Prova | Resultado |
| --- | --- |
| Peças sem verde, margens vazias, sem cortes na borda | 38 de 38 |
| Motor em repouso contra a pintura | Diferença média de 3,9 em 255; 1,5% dos píxeis acima de 40 |
| Contorno em repouso contra a pintura | Igual, fora duas pétalas soltas que se tiraram e a roupa que continua por trás do tampo |
| Buracos na cabeça em 240 poses extremas | 31 pontos, o maior com 8 px |
| Buracos nos braços nas mesmas poses | 0. Só varia o vão natural entre a manga e o casaco, que já existe na pintura |
| Triângulos virados do avesso, 12 expressões nos extremos da cabeça | 0 |
| Os dois olhos olham para o mesmo sítio | Sim, com teste |

No jogo: [Rivais](../capturas/rivais-nami.webp), [vitória](../capturas/vitoria-nami.webp), [as quatro damas](../capturas/damas.webp), antes e depois em
[`AUDITORIA.md`](../AUDITORIA.md), que também tem o desempenho.

## Limites

- **A arte tem 1024 px, não os 2K a 4K pedidos.** O gerador disponível não passa daí.
- A cabeça roda cerca de 30° para cada lado. Não há perfil nem costas no jogo.
- Só um braço muda de pose, e a passagem começa com um corte. Ao contrário da Zuleika, ela não o esconde com um piscar
  de olhos: a mão entra já a rodar.
- Os dedos não se mexem um a um, e ela não pega nas cartas.
- Com o braço meio levantado há um degrau pequeno no contorno do ombro durante cerca de 60 ms.
- Os 31 pontos na cabeça são fendas de 1 a 8 px entre a orelha e a madeixa. No jogo não se veem a olho nu.
