# Tech — WebGPU + Three.js + C++ + Toon Shading

## WebGPU
`src/game/stage.ts` tenta `WebGPURenderer` (three/webgpu), fallback `WebGLRenderer`. Badge no topo mostra o modo activo. Sem quebrar em browsers sem WebGPU.

## Cel / Toon Shading Anime
- `MeshToonMaterial` + `gradientMap` 4 tons (DataTexture Nearest).
- Outline: malha duplicada `BackSide` preta com escala 1.04–1.06.
- Luzes: key quente `#ffe9c9`, rim frio `#7a8cff`, ambiente ameixa, point da Casa.
- Figuras: cápsula (corpo), esfera (cabeça), cabelo, olhos + glint, acessório emissivo da Casa. Idle: respiração/balanço. Pulse na conquista/ressonância.
- Mesa: cilindro toon + felt + anel dourado. Cartas: caixa toon + faixa da Casa + gema emissiva.

## C++
`cpp/desire_war_core.hpp` — header-only, espelho exacto do TS:
- `rankStrength`, `normalPoints`, `evaluateCombination` (+8, Ás/7), `compareCombinations`, `isPair`.
- `cpp/CMakeLists.txt` para nativo; WASM via Emscripten quando necessário.
- Demo web usa TS; C++ garante paridade desktop/nativo.

## Game feel (referência f79268e0)
Director traduz eventos → shake (par 0.18, falha 0.32, guerra 0.5), pulse da Casa, mood (calm/war/win/lose), log da mesa. Motor nunca espera pela cena; cena nunca decide vencedor.
