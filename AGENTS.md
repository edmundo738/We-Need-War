# Para quem continuar este projeto

Lê primeiro o `README.md` (organização) e o `docs/REGRAS.md` (regras e o que falta validar). Aqui está só o que não se
percebe pelo código.

## Forma de trabalhar

- Responde ao dono do projeto em português.
- No fim de cada trabalho: `npm run build`, `npm test`, commit **e push para o GitHub**. Ele alterna entre sessões e
  agentes, e o que não estiver no GitHub perde-se.
- Não digas que um teste passou sem o correr. Separa sempre o que está confirmado, implementado, testado e em aberto.

## O que não se muda sem perguntar

- **We Need War** é o jogo de fora; **GUERRA!** é o jogo de cartas jogado lá dentro.
- A lógica manda. Interface e animação servem a lógica.
- Não inventes nem alteres regras. Se houver ambiguidade, explica o impacto e propõe uma solução para ele validar.
  - Empates abaixo da carta mais alta nunca dão guerra.
  - Não há doação de cartas entre jogadores, só a votação sobre o resto da mesa.
  - Não há cartas extra, nem bónus diferentes por família.
- Uma carta que ninguém viu nunca pode sair do motor: nem em animações, nem no DOM, nem na consola.
- Sem botões decorativos nem resultados fingidos.
- Bebidas como mecânica, penalizações narrativas e progressão de personagens ficaram de fora.

## Identidade

- Comédia, luxo, anime, luto, ação, pressão, redenção. Nada de casino genérico nem de "papel" em HTML: cada elemento
  tem personalidade e reage à partida. "Precisa de game feel, não apenas de game art."
- Referências do dono em `docs/arte/referencias/`. O menu deve ficar muito próximo de `menu.webp`.
- Paleta: preto-ameixa `#17101F`, carmesim `#E52B50`, dourado `#E8B85C`, roxo néon `#8538C8`, marfim `#F4E9DA`.
- As três são adultas: **Zuleika Zulu Zimbo** (Angola, confiante e sarcástica), **Star White Bloom** (EUA, caótica e
  extrovertida), **Hinami Senji** (Japão, calma e provocadora). Mantém expressões e falas fiéis ao feitio de cada uma.
- O texto dirigido ao jogador é neutro no género.

## Em aberto

1. Guerra em que todos ficam sem cartas e empatados: por validar (`docs/REGRAS.md`, secção 2).
2. Quem é "o mais fraco" na votação: por validar.
3. O fundo da cidade é desenhado em código (`stage/city.ts`) e está abaixo das outras três salas, que são pinturas.
4. O som é sintetizado. Os níveis foram medidos, mas ninguém o avaliou de ouvido.
5. O desempenho nunca foi medido numa placa gráfica real. `Stage` baixa a resolução quando os quadros atrasam.

## Armadilhas

- Depois de mexer na câmara ou na disposição (`camera.ts`, `layout.ts`), confirma que o arsenal do jogador fica dentro
  do ecrã em todos os planos, em largo, ao alto e com o telemóvel deitado. Fora do ecrã não se consegue puxar.
- A partida cria-se no efeito de `GuerraGame.tsx`, depois de o menu se desmontar. Criá-la no clique deixa o menu limpar
  os objetos dela.
- `art/star.webp` tem a pele corrigida à mão. O `prep-personagens.py` não a reproduz.
- Num browser sem placa gráfica o WebGL é lento e as capturas expiram. O que resulta: relógio virtual em
  `performance.now`, `requestAnimationFrame` e `setTimeout`, sem desenhar nada até ao quadro que se quer capturar.
