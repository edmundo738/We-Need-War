# Fase 0 — Auditoria de arquitectura (GUERRA! × Code Frames 2.5D)

Data: 2026-12-23. Âmbito: só a personagem Star. Não se alteram regras nem o motor de regras.

## 1. O que o projecto já tem

| Componente | Onde | Estado |
|---|---|---|
| Renderer | `src/games/guerra/stage/stage.ts` — `THREE.WebGLRenderer` (antialias, stencil, high-performance) | IMPLEMENTADO |
| Personagens | `stage.ts:149` — `new Figure(id, figures.get(id)!)` para cada `CharacterId` | IMPLEMENTADO |
| Geometria do rig | `stage/figure/geometry.ts` — malhas deformáveis por peça a partir de `rig.json` (colunas/linhas por peça), movers (`#face`, `#cap`, `#eye`, `#lid`, `#sleeve`, `#forearm`, `#lock`, `#pendant`), `spin()`, `#turn()`, `#bulge()`, `#shadow()` | IMPLEMENTADO |
| Material do rosto | `stage/figure/figure.ts:207` — shader próprio com `uIris`, `uWhite`, `uSpark`, `uCap`; a íris é desenhada no fragment shader e fica dentro da abertura das pálpebras por construção da malha (`#eye`) | IMPLEMENTADO |
| Dados do rig | `src/games/guerra/art/<quem>/{rig.json,atlas.webp}` — `pieces` (uv, at), `parts` (ordem de desenho, mover, colunas/linhas, depth), `head`, `hair`, `eye`, `mouth`, `jaw`, `arms`, `strips`, `strands` | IMPLEMENTADO |
| Direcção por frases | `stage/figure/figure.ts` — `manner` (moods, blink, tempo, force…), `#gaze`, `#dart`, `#blink`, `arm` state (0 mesa, 1 queixo, 2 palma) | IMPLEMENTADO |
| Ferramenta de arte | `scripts/figura.py` — `key` (verde→alfa), `poly/cut/tuck/snap/bleed/spline/lip/inside/blob/step/rim_of/trace/pack`; `pack()` escreve `atlas.webp` + `rig.json` e valida 1024² | IMPLEMENTADO |
| Rig por personagem | `scripts/rig-zuleika.py` (aceite), `scripts/rig-nami.py` (aceite), `scripts/rig-star.py` (rejeitado) | 2 de 3 aceites |
| QA | `scripts/qa-figura.py`, `scripts/pose-star.py`, testes vitest + `npm run build` | IMPLEMENTADO |

Conclusão: **o motor 2.5D do Code Frames não é preciso**. O projecto já tem um rig 2.5D próprio (malhas + movers + shader de olhos) que cobre os mesmos requisitos: peças planas, mesma tela, alfa real, profundidade por vértice, física de cabelo, olhos mascarados, boca, e direcção por `manner`. O que falta é **arte preparada para ele**.

## 2. O que o Code Frames acrescenta (e vamos usar)

- Pipeline por fases: design → split → validação → rig → expressões → cena.
- **Regras partilhadas do split** (mesma tela, transparência real, cabelo traseiro completo, não mover nem reescalar).
- **Contact sheet + reconstrução obrigatória** antes do rig (`tools/rig_check.py`): verde = fica, vermelho = refazer.
- Reconstrução como critério: a soma das peças tem de dar o MASTER.

## 3. Incompatibilidades e decisões

| Tema | Code Frames | GUERRA! hoje | Decisão |
|---|---|---|---|
| Formato das peças | PNG 3:4, 2048 px, offsets no manifesto | atlas 2048×N + `uv`/`at` no `rig.json`, tela 1024² | Manter o atlas: `uv`/`at` **são** o offset exacto exigido pela regra B. O `pack()` já garante a tela única. |
| Fundo | alfa real | `figura.key()` recorta verde | MASTER em verde puro #1AFF22 (fallback previsto na skill) e alfa real em todas as peças; validado por código. |
| Enquadramento | do cimo do cabelo à meia-coxa | busto com as mãos na mesa | MASTER canónico é **corpo inteiro** (exigência do SUPER_PROMPT). O rig do jogo usa o busto + as três poses de braço já existentes no motor. Documentado como adaptação, não como omissão. |
| Olhos | 7 camadas por olho | shader `uIris/uWhite/uSpark` + malha da abertura | Manter o shader; as peças de olho do split servem de textura (`white`, `iris`, `spark`). |
| Boca | formas separadas | `cave`, `lipT`, `lipB` + `jaw` | Manter. |
| Caminhada | não suportada | também não | Declarado BLOCKED nas duas partes. |

## 4. Riscos

1. **Perda de identidade no split** (aconteceu na tentativa anterior: o boné e o casaco saíram azuis). Mitigação: cada peça é cortada do MASTER, com a paleta verificada por código contra o `design-spec.json`.
2. **Costura visível** entre peças: mitigação — sobreposição obrigatória nas juntas e reconstrução comparada pixel a pixel com o MASTER.
3. **Cabelo atrás do rosto em falta** → buraco ao virar a cabeça: mitigação — camada traseira pintada de propósito, validada rodando a cabeça ±30°.
4. **Legs/walking**: não suportado; declarado.

## 5. Plano de integração

1. `characters/star/master.png` (corpo inteiro, A-pose, verde puro) + `design-spec.json`.
2. `characters/star/parts/*.png` + `masks/*` (mesma tela do MASTER) + `manifest.json`.
3. `validation/` — contact sheet, reconstrução, relatório por peça, métricas.
4. `scripts/rig-star.py` reescrito a partir das peças do split → `art/star/{atlas.webp,rig.json}`.
5. Expressões/animações dentro dos limites da arte; capturas.
6. Integração e testes (`vitest`, `npm run build`, capturas do jogo).

Estado: fases 0 e 1 em curso. Fase 1 depende do MASTER aprovado pelo autor.
