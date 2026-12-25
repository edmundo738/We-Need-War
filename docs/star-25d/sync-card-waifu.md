# Sincronização CARD-WAIFU → We-Need-War

Análise feita em 2026-12-25 por comparação de SHA de blob entre `edmundo738/CARD-WAIFU@18730f2` (1 commit, export do Google AI Studio) e `We-Need-War@9786f24`.

## Veredicto

`CARD-WAIFU` **não é um projecto diferente**: é este jogo exportado para o AI Studio. 124 ficheiros contra 181. Dos ficheiros comuns, 14 diferem — e **em quase todos o CARD-WAIFU é mais recente**.

| Área | We-Need-War | CARD-WAIFU | Quem ganha |
|---|---|---|---|
| Áudio (`audio/sound.ts`) | 325 linhas, Web Speech | **721 linhas**: foley orgânico, perfis acústicos por sala (tóquio/casino/mansão/cidade), música adaptativa, vozes espacializadas com pan e fila | **CARD-WAIFU** |
| Vozes | sintetizador do browser | **Gemini TTS** (`gemini-3.8-flash-tts`) com três personas escritas (`Zuleika` Sulafat, `Star` Zephyr, `Nami` Despina), via `/api/tts`, com *fallback* para o browser quando não há chave | **CARD-WAIFU** |
| Director (`stage/director.ts`) | fala directa | fila de voz (`#lineSeq`, `#voiceBusyUntil`), `onStart/onEnd/onFallback`, cue urgente fura a fila, `stopVoice()` no `dispose` | **CARD-WAIFU** |
| Lounge, painéis, CSS | 199 linhas de painéis | 237 + botões de teste de voz por personagem, `.voice-tests` | **CARD-WAIFU** |
| Afinação | `acting.ts` neutra 1.08/1.2/1.4 | 0.96/0.8/1.2 (olhos menos fechados) | **CARD-WAIFU** |
| Posições de palco | zuleika -2.12, nami 0.62, star 3.12 | -2.52, -0.08, 2.32 (mais juntos) | **CARD-WAIFU** |
| Metadados | título + descrição pt | + Open Graph e Twitter card | juntar os dois |
| `vite.config.ts` | `base:'./'` (GitHub Pages), `allowedHosts:true` | scaffolding do AI Studio: tailwind, HMR desligado, sem `base` | **We-Need-War** |
| `art/star/*` | rig novo (3 poses, folhas por parte) | rig antigo rejeitado | **We-Need-War** |
| `public/assets/aistudio/` (40 MB) | — | 15 PNGs de referência gerados | **não copiado** (peso; a referência útil já está em `characters/star/reference.png`) |

## O que foi sincronizado

1. `src/games/guerra/audio/sound.ts` ← CARD-WAIFU
2. `src/games/guerra/stage/director.ts` ← CARD-WAIFU
3. `src/games/guerra/stage/lounge.ts` ← CARD-WAIFU
4. `src/games/guerra/ui/Panels.tsx` ← CARD-WAIFU
5. `src/games/guerra/ui/guerra.css` ← CARD-WAIFU
6. `src/games/guerra/cast/acting.ts` ← CARD-WAIFU
7. `src/games/guerra/stage/layout.ts` ← CARD-WAIFU
8. `server.ts` + `.env.example` ← CARD-WAIFU (proxy TTS; precisa de `GEMINI_API_KEY`)
9. `package.json` — scripts nossos (`dev`, `build`, `test`, `typecheck`, `simulate`) **mantidos**, mais `server`, `start`, `build:server`; deps `@google/genai`, `express`, `dotenv`, `tsx`, `esbuild@^0.28.2` (o `0.25` do AI Studio choca com o peer do vite 8.4.5)
10. `tsconfig.json` — `server.ts` incluído no typecheck
11. `.gitignore` — `.env*`, `!.env.example`, `.tts-cache/`, `server.js`

## O que NÃO foi sincronizado e porquê

- `vite.config.ts`: o do AI Studio tira `base: './'` (o GitHub Pages vive em `/We-Need-War/`) e desliga o `allowedHosts` de que o preview depende. Fica o nosso.
- `art/star/{atlas,rig}`: lá está o rig antigo rejeitado.
- `public/assets/aistudio/*.png`: 40 MB de duplicados; ficam no CARD-WAIFU.

## Verificação (não é opinião, é o que correu)

- `npx tsc --noEmit` → **0 erros**
- `npm run build` → **✓ built**, `dist/assets/index-*.js` 1 058 kB (303 kB gzip)
- `npm test` → **12 ficheiros, 182 testes, todos passaram**
- Arranque real servido por vite + captura do jogo (`/tmp/s/sync-mesa.jpg`): Zuleika, Nami e Star na mesa, balão novo "Star — LET'S GOO! Baralha isso!", **0 erros de consola**

## Efeito no deploy

Sem `GEMINI_API_KEY` o jogo continua a funcionar no GitHub Pages: `sound.speak()` cai no `onFallback` (voz do browser + estimativa de duração). Com o servidor (`npm run server`) e a chave, as três vozes Gemini entram sozinhas. **O servidor é opcional — a página estática não quebra.**
