"""Compõe uma pose do braço da Star a partir do atlas, como o motor a desenha.

`python3 scripts/pose-star.py 1 /tmp/pose-1.png` — 0 mãos na mesa, 1 mão no queixo, 2 palma aberta.
Serve para ver uma pose sem abrir o jogo: as peças são as do `rig.json`, postas no lugar que lá têm.
"""
import json
import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = f'{ROOT}/src/games/guerra/art/star'


def main() -> None:
    pose = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    out = sys.argv[2] if len(sys.argv) > 2 else f'/tmp/pose-{pose}.png'
    atlas = cv2.imread(f'{ART}/atlas.webp', cv2.IMREAD_UNCHANGED).astype(np.float32)
    rig = json.load(open(f'{ART}/rig.json'))
    size = rig['canvas']
    width, height = (size, size) if isinstance(size, int) else size
    canvas = np.zeros((height, width, 4), np.float32)

    def over(src, x, y):
        h, w = src.shape[:2]
        x0, y0, x1, y1 = max(0, x), max(0, y), min(width, x + w), min(height, y + h)
        if x1 <= x0 or y1 <= y0:
            return
        s, d = src[y0 - y:y1 - y, x0 - x:x1 - x], canvas[y0:y1, x0:x1]
        sa, da = s[..., 3:4] / 255.0, d[..., 3:4] / 255.0
        oa = sa + da * (1 - sa)
        d[..., :3] = (s[..., :3] * sa + d[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
        d[..., 3:4] = oa * 255

    seen = []
    for part in rig['parts']:
        name = part['piece']
        piece = rig['pieces'][name]
        if 'at' not in piece:
            continue
        # As três poses do braço direito vivem no mesmo sítio: só uma entra de cada vez.
        if name[-1:] in '012' and name[:-1] in ('jackR', 'foreR', 'cuffR') and int(name[-1]) != pose:
            continue
        x, y, w, h = piece['uv']
        at = piece['at']
        over(atlas[y:y + h, x:x + w], at[0], at[1])
        seen.append(name)

    back = np.full((height, width, 3), 30, np.float32)
    alpha = canvas[..., 3:4] / 255.0
    cv2.imwrite(out, (canvas[..., :3] * alpha + back * (1 - alpha)).astype(np.uint8))
    print(f'{out}: {len(seen)} peças')


if __name__ == '__main__':
    main()
