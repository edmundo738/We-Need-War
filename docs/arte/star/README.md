# Star — arte em uso

**Decisão de 2026-12-25:** a arte da Star em uso no jogo é a da versão do CARD-WAIFU (a mesma família de modelo
do Gemini que produziu o concept art). Substituiu por completo o rig que aqui estava a ser reconstruído.

| ficheiro | origem |
|---|---|
| `src/games/guerra/art/star/atlas.webp` | CARD-WAIFU `18730f2` → `src/games/guerra/art/star/atlas.webp` |
| `src/games/guerra/art/star/rig.json` | idem |

O rig que aqui estava (reconstrução com folhas por parte: `braco-queixo`, `braco-onda`, `cabelo`) está guardado, intacto,
em `docs/arte/anterior/star-rig-nosso/` — nada foi apagado, e `scripts/rig-star.py` continua no repositório caso se
queira voltar a ele.

## Porque é que esta versão ganha
- A cara lê-se bem (olhos, pestanas e boca alinhados) e é isto que se vê de longe na mesa.
- As mãos assentam na borda da mesa sem dedos fundidos.
- O casaco tem volume e as estrelas estão coerentes com as do topo do boné.

## Limites conhecidos
- O design desta versão é azul-marinho e ganga; o concept art do Gemini é preto e vermelho. Se se quiser o preto e
  vermelho dentro do jogo, é preciso refazer o rig a partir desse master — o busto está em `characters/star/busto.png`.
- O rig é o do CARD-WAIFU, com as três poses de braço que já existiam (mesa, queixo, palma aberta).

Prova: `docs/arte/capturas/star-versao-gemini-mesa.jpg` (jogo a correr, 1440×900, sem erros de consola).
