# Zuleika Zulu Zimbo

Angolana, 20 a 24 anos. Inteligente, estratega, sarcástica, autoritária, implacável. "Subestimas-me? Que erro delicioso."

**Estado:** arte, esqueleto e integração no jogo feitos e verificados. Falta a validação do dono do projeto.

## Matriz de consistência

Fontes: ficha A, ficha B ("Estratégista"), quadro da mesa, maquete do menu, cartaz.

| | Em todas | Contradição | Solução |
| --- | --- | --- | --- |
| Cara | Olhos estreitos e firmes, sobrancelha marcada, lábios escuros | Formato do rosto muda de imagem para imagem | Um só mestre frontal; todas as peças saem dele |
| Pele | Castanho profundo | Mais ou menos vermelha conforme a luz | Tom neutro na tinta; a sala dá a luz |
| Íris | Vermelha ou castanho-avermelhada | Vermelho puro em A e B, castanho no cartaz | Mogno: castanha de longe, vermelha quando a luz bate |
| Cabelo | Tranças pretas compridas com anilhas douradas | Risca ao lado, franja, ou tranças soltas na cara | Risca ao meio, cara limpa para se ler a expressão |
| Brincos | Grandes e dourados | Disco com símbolo, gota, losango, meia-lua | Gota facetada e vazada: lê-se de longe e balança bem |
| Pescoço | Preto e dourado | Gargantilha, colar, gola | Gola alta fechada com debrum. Sem joias penduradas |
| Tronco | Preto e vermelho | Top recortado, decote em V, gola mandarim | Malha preta fechada, com uma faixa vermelha fora do centro |
| Casaco | Vermelho e preto, caído dos ombros | Curto, ou comprido com padrão | Curto: sentada, o comprido não se vê |
| Mãos | Pulseiras douradas | De uma a várias por braço | Uma pulseira larga e lisa em cada pulso |
| Calçado | — | Ténis, botas, saltos | Botas pretas. Só existe na ficha |
| Idade | 20 e poucos | 20 a 24 ou 20 a 23 | 20 a 24 |

- **Confirmado pelas referências:** tudo o que está em "Em todas".
- **Proposto por nós, por validar:** faixa descentrada, gola fechada, gota facetada, tom da íris, risca ao meio.
- **Retirado da versão antiga:** biquíni, colar com o mapa de África, coroa ao pescoço, brilho na pele, olhos âmbar.

## Ficha

| Ficheiro | O que mostra |
| --- | --- |
| `01-voltas.webp` | Frente e costas em T-pose, lado, com as mesmas linhas de altura |
| `02-retratos.webp` | Cara em cinco ângulos |
| `03-expressoes.webp` | As doze expressões, fotografadas do motor |
| `04-detalhes.webp` | Olho, boca, raiz, brinco, gola, pulseira, punho, mão |
| `05-paleta.webp` | Cores medidas no mestre |
| `06-malha.webp` | O motor em repouso e a malha por cima |
| `07-movimento.webp` | Seis tiras de animação com tempos |
| `08-verificacao.webp` | Camadas, pontos de referência, comparação com o mestre |
| `09-de-lado.webp` | A câmara de −32° a 32° em volta dela, com a cabeça a virar |

![Voltas](01-voltas.webp)
![Expressões](03-expressoes.webp)
![Movimento](07-movimento.webp)

As folhas 01 e 02 são só para desenhar: não entram no jogo. A 02 tem três defeitos conhecidos: o casaco aparece com
bandas de blazer, os dois primeiros retratos tocam-se, e no de trás as tranças juntam-se num anel. Vale o mestre.

## Como está feita

1. **Pinturas** em `../fonte/zuleika/`, todas na mesma tela de 1024 px: mestre, corpo sem feições, cabelo de trás e
   duas poses de braço. Foram geradas por imagem e escolhidas à mão.
2. **`scripts/rig-zuleika.py`** separa as peças, pinta o que estava escondido (testa debaixo do cabelo, pescoço,
   ombro debaixo do casaco) e arruma tudo num atlas de 346 KB.
3. **`stage/figure/`** desenha 39 peças numa só malha de 3410 vértices e 5340 triângulos.

- **Cabeça:** cada peça tem profundidade. O nariz anda mais do que a cara, e o cabelo de trás anda ao contrário.
- **Olhos:** globo, íris e brilho separados; duas pálpebras que fecham sem folga.
- **Boca:** abre de verdade, com dentes e língua por dentro.
- **Física:** as tranças soltas e os brincos reagem à cabeça e ao tronco, com amortecimento.
- **Braço direito de quem vê:** mão na mesa, punho no queixo, dedo levantado.

Para refazer:

```bash
pip install opencv-python-headless numpy pillow
python scripts/rig-zuleika.py --qa /tmp/qa
python scripts/qa-figura.py zuleika /tmp/qa
npx vitest run tests/figure.test.ts
```

## Verificação

| Prova | Resultado |
| --- | --- |
| Peças sem verde, margens vazias, sem cortes na borda | 34 de 34 |
| Motor em repouso contra a pintura | Diferença média de 7 em 255; 3,8% dos píxeis acima de 40, quase todos nas tranças soltas |
| Buracos em 240 poses extremas | 0 na cabeça e nos ombros |
| Triângulos virados do avesso, 12 expressões nos extremos da cabeça | 0 |
| Os dois olhos olham para o mesmo sítio | Sim, com teste |

No jogo: [Rivais](../capturas/rivais.webp), [guerra](../capturas/guerra.webp), antes e depois em
[`AUDITORIA.md`](../AUDITORIA.md), que também tem o desempenho.

## Limites

- **A arte tem 1024 px, não os 2K a 4K pedidos.** O gerador disponível não passa daí. No grande plano a 1920 × 1080 a
  cara já aparece ligeiramente ampliada. Uma pintura maior na mesma composição entra pelo mesmo caminho.
- A cabeça roda cerca de 30° para cada lado. Não há perfil nem costas no jogo.
- Só um braço muda de pose, e o cotovelo não dobra: a passagem é um corte escondido.
- Os dedos não se mexem um a um.
- Ela não pega nas cartas: a carta parte da pilha quando a mão bate.
- Pequenos restos no recorte: um risco preto no canto exterior do casaco e um triângulo de pele junto à anilha da
  têmpora. Só se notam a ampliar.
