# DESIRE WAR — Core C++

Espelho em C++ do motor de regras (`src/game/engine.ts`). Header-only (`desire_war_core.hpp`), sem dependências.

- Hierarquia sagrada, Ressonância de Desejo +8, excepções Ás/7, pares por Casa.
- Uso web: compilar para WASM via Emscripten e ligar ao TS (o TS actual já é o espelho jogável).
- Uso nativo: `cmake -B build && cmake --build build`, incluir o header.

O motor TS continua a ser a autoridade na demo web; o C++ garante paridade para desktop/nativo e futuras builds WASM.
