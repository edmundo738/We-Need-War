# DESIRE WAR — We Need War

Estratégia de cartas, memória, colecção de personagens, fantasia e combate cinematográfico.  
Público-alvo: Adultos (18+). Fantasia japonesa sofisticada, sensual, misteriosa, competitiva e teatral.

Re invenção de GUERRA! / WE NEED WAR. **Jogo novo nesta branch** — a branch `arena/f79268e0-we-need-war` serve apenas como referência de estrutura e game feel.

## Tech

- **WebGPU + Three.js** (`src/game/stage.ts`): tenta `WebGPURenderer`, fallback `WebGLRenderer`. Mostra `Render: WEBGPU/WEBGL · Toon` no topo.
- **Cel/toon shading anime**: `MeshToonMaterial` com `gradientMap` (4 tons), outline invertido preto, rim light frio + key quente, figuras estilizadas por Casa (cápsula + esfera + cabelo + olhos anime + acessório).
- **C++ core** (`cpp/desire_war_core.hpp`): espelho header-only do motor (hierarquia, Ressonância +8, Ás/7, pares por Casa). Pronto para nativo/WASM. Demo web usa espelho TS em `src/game/engine.ts`.
- **Director** (`src/game/director.ts`): eventos do motor → juice (shake, pulse, mood, combos). Não decide regras — como na referência.

## Jogar

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # motor: 52 cartas, hierarquia, pares, ressonância, Ás> soma
npm run build
```

Fase I: 24 cartas viradas para baixo, par = mesma Casa, reveladas ficam visíveis, conquistadas vão ao arsenal.  
Fase II: você vs 3 Casas, carta mais antiga, hierarquia `Ás > 7 > K > Q > J > 10 > 9 > 8 > 6 > 5 > 4 > 3 > 2`, guerra ritual escondida+visível, Ressonância +8, tributo 2 cartas 1x/guerra.

## Documentação

- `docs/00-visao-desire-war.md` — visão + princípios inegociáveis
- `docs/01-livro-de-regras.md` — regras v0.1
- `docs/02-casas.md` — Escarlate, Dourada, Selvagem, Véu
- `docs/03-sistema-de-cartas.md` — raridades, evolução, gacha justo
- `docs/04-direcao-artistica.md` — fantasia adulta sofisticada + toon
- `docs/05-plano-de-desenvolvimento.md` — arquitectura e etapas
- `docs/06-tech-webgpu-cpp-toon.md` — WebGPU, C++, cel shading

## Princípios

Preservar GUERRA! (memória, pares, arsenal secreto, hierarquia). Raridade ≠ vitória automática. Habilidades só com especificação e testes. Sensualidade com personalidade e sofisticação.
