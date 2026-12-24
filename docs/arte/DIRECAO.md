# Direcção artística

**Memória. Rivalidade. Sobrevivência.**
"As três querem eliminar-me, não estão aqui para serem olhadas a todo o tempo."

## O que foi pedido

Recebido em dezembro de 2026: um texto longo com a nova direcção e cinco imagens, guardadas em
`referencias/2026-12/`. A transcrição do vídeo da Code Frames foi prometida e **ainda não chegou**. O que se sabe do
método deles vem do repositório público.

- Auditoria, reconstrução das personagens, uma de cada vez, a começar pela Zuleika. Star e Nami só depois de ela
  estar validada, cada uma com arte própria.
- Personalidade, inteligência e rivalidade antes do corpo. Serem bonitas não é problema; não pode ser a mensagem.
- As imagens contradizem-se de propósito. Servem para interpretar, não para copiar nem escolher uma como a certa.
- Regras, fases, adversários e motor ficam como estão. Sem mecânicas novas.
- 2,5D honesto: cerca de 30° de rotação de cabeça, sem prometer 3D. Tem de correr em máquinas modestas.
- Cada etapa mostra provas: antes e depois, arte, camadas, malha, quadros de animação, jogo, limites.

## Quem são

| | Zuleika | Star | Nami |
| --- | --- | --- | --- |
| Uma frase | Já decidiu o que vais fazer | Faz primeiro, pensa depois | Está a contar as tuas pausas |
| Silhueta | Triângulo largo, parado: tranças e casaco | Torta, a sair do sítio | Estreita, vertical, com vazio à volta |
| Mexe-se | Pouco. Uma sobrancelha, um grau de cabeça | Depressa e aos solavancos | Quase nada, e só depois de uma pausa |
| Olha | De frente, até o outro desviar | Para todo o lado | De lado, ou para as tuas mãos |
| Ganha | Satisfação controlada | Barulho | Um sorriso que quase não se vê |
| Perde | Engole e baixa os olhos | Exagera | Continua a contar |
| Nome no ecrã | Capitais romanas | Pincel, torto | Minúsculas finas, espaçadas |

O nome verdadeiro da Star é Frank. No jogo aparece como Star.

A coluna da Zuleika está feita. As da Star e da Nami são o ponto de partida para as fichas delas, por validar.

## Regras de desenho

- **Linha:** contorno preto de peso variável, mais grosso por fora. Nada de contornos coloridos.
- **Sombra:** duas manchas por cor, de bordo duro. Sem degradês de aerógrafo e sem brilho molhado na pele.
- **Luz:** a tinta é neutra. A cor da luz vem da sala, no motor, e o contraluz também.
- **Brilho:** só em metal e em carta especial. Um halo tem de querer dizer alguma coisa.
- **Roupa:** cada uma tem a sua lógica. O centro do peito não leva decote, joia nem logótipo.
- **Cultura:** origem não é fantasia. Nada de mapas, bandeiras, coroas ou flores como rótulo.

## Câmara

- Vai aonde está o sentido: a mão que joga, a cara de quem perdeu, a carta que decide. Nunca percorre um corpo.
- Fica quieta enquanto se decide. Cada chegada tem uma paragem.
- Os balões saem de baixo do queixo e nunca tapam a cara.

## Movimento

- Os olhos chegam primeiro; a cabeça vai atrás, menos do que os olhos.
- Um gesto curto por acontecimento, e depois pausa. A pausa é parte da representação.
- Quem está à espera olha para a mesa ou para quem joga, não para o jogador.

## Decisões

| Decisão | Porquê |
| --- | --- |
| Motor próprio em camadas, dentro do three.js que já existia | O da Code Frames é uma aplicação à parte. Dois contextos WebGL custavam mais e separavam a personagem da mesa. Não se copiou código deles; as medidas públicas serviram de guia. |
| `Actor`: o jogo não sabe como a personagem está feita | A Zuleika tem camadas, a Star e a Nami ainda são pinturas. Trocam-se uma a uma. |
| Olhos e boca recortados pela própria malha | Dispensa máscaras e mais passagens de desenho. |
| Mãos: três poses pintadas, trocadas dentro de um piscar de olhos | Dobrar um cotovelo pintado abre buracos. A troca escondida não. |
| "Rivais" é a própria sala, com a câmara a ir ter com cada uma | Uma galeria punha-as em montra. |

## Em aberto

1. **Validar a Zuleika.** Só depois se começa a Star.
2. Idade da Star e da Nami: as imagens dizem 19 a 22 para a Star e 20 a 23, ou 20 a 25, para a Nami. Está 19 a 22 e
   20 a 23 nos dados, e não aparece no jogo.
3. Boné da Star preto ou vermelho, cabelo liso ou encaracolado; cabelo da Nami preso ou solto.
4. Fundo da sala "cidade" em pintura, como as outras três.
