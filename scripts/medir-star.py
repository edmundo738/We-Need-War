"""Mede o mestre da Star: onde estão os olhos, a boca, o queixo, a risca do cabelo, a gargantilha e as mãos.

Corre à mão para ver os números antes de os pôr no `rig-star.py`. Escreve também uma imagem com tudo o que
encontrou marcado, para se confirmar a olho que não andou a apanhar cabelo por olhos.
"""

import cv2
import numpy as np
import sys

sys.path.insert(0, '.')
import figura

S = figura.S
ROOT = figura.ROOT


def load(name):
    return cv2.imread(f'{ROOT}/docs/arte/fonte/star/{name}', cv2.IMREAD_COLOR)


def masks(im):
    b, g, r = (im[..., i].astype(np.float32) for i in range(3))
    green = (g > 120) & (g - r > 60) & (g - b > 60)
    skin = (r > 170) & (r - b > 50) & (g > 120) & (r > g) & ~green
    blonde = (r > 170) & (g - b > 70) & ~green
    navy = (b > 45) & (b - r > 25) & (b > g) & ~green
    dark = (r < 90) & (g < 90) & (b < 90) & ~green
    return skin, blonde, navy, dark, green


def blob_at(mask, seed, grow=2):
    if not mask[seed[1], seed[0]]:
        ys, xs = np.where(mask)
        k = int(np.argmin((xs - seed[0]) ** 2 + (ys - seed[1]) ** 2))
        seed = (int(xs[k]), int(ys[k]))
    n, lab, _, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    return lab == lab[seed[1], seed[0]]


def main():
    im = load('mestre.webp')
    assert im.shape[:2] == (S, S), im.shape
    skin, blonde, navy, dark, green = masks(im)
    solid = ~green

    # Eixo da cara: a média dos dois olhos.
    b, g, r = (im[..., i].astype(np.float32) for i in range(3))
    iris = (b > 140) & (b - r > 25) & (g > 110) & (g < 225)
    eyes = []
    for x0, x1 in ((300, 512), (512, 720)):
        m = np.zeros_like(iris)
        m[200:360, x0:x1] = iris[200:360, x0:x1]
        ys, xs = np.where(m)
        eyes.append((round(float(xs.mean()), 1), round(float(ys.mean()), 1),
                     int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())))
    axis = (eyes[0][0] + eyes[1][0]) / 2
    print('olhos', eyes, 'eixo', axis, 'raio', (eyes[0][3] - eyes[0][2]) / 2)

    # Boca: o brilho do batom dentro da cara baixa.
    lip = (r > 150) & (r - b > 55) & (r - g > 65) & (b < 155)
    m = np.zeros_like(lip)
    m[320:420, int(axis) - 90:int(axis) + 90] = lip[320:420, int(axis) - 90:int(axis) + 90]
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))) > 0
    ys, xs = np.where(m)
    print('boca', (int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())),
          'centro', (round(xs.mean(), 1), round(ys.mean(), 1)))

    # Queixo: por cada coluna, o último pixel de pele na cabeça.
    head = np.zeros((S, S), bool)
    head[80:470, int(axis) - 200:int(axis) + 200] = True
    jaw = []
    for x in range(int(axis) - 130, int(axis) + 131, 10):
        col = np.where(skin[:, x] & head[:, x])[0]
        if len(col):
            jaw.append((x, int(col.max())))
    print('queixo', jaw)

    # Risca do cabelo: por cada coluna, primeiro pixel de pele na testa.
    hem = []
    for x in range(int(axis) - 190, int(axis) + 191, 12):
        col = np.where(skin[120:420, x])[0]
        if len(col):
            hem.append((x, int(col.min()) + 120))
    print('risca', hem)

    # Gargantilha: a faixa escura por baixo do queixo, na coluna do eixo.
    band = np.where(dark[:, int(axis) - 40:int(axis) + 40].any(1))[0]
    band = band[(band > 330) & (band < 560)]
    print('gargantilha', (int(band.min()), int(band.max())) if len(band) else None)

    # Boné: o navy do alto da cabeça.
    ys, xs = np.where(navy[:330, :])
    print('boné bbox', (int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())))

    # Mãos: as duas manchas de pele em baixo, e os punhos por cima delas.
    low = skin.copy()
    low[:int(0.78 * S)] = False
    n, lab, st, ce = cv2.connectedComponentsWithStats(low.astype(np.uint8))
    hands = [(int(st[i, 4]), st[i, :4].tolist(), [float(v) for v in ce[i]]) for i in range(1, n) if st[i, 4] > 4000]
    hands.sort(key=lambda t: t[1][0])
    print('mãos', hands)

    # Ombros: a largura do casaco na linha dos ombros.
    for y in (560, 600, 640):
        row = np.where(solid[y])[0]
        print('largura y', y, (int(row.min()), int(row.max())) if len(row) else None)

    # Imagem de conferência: tudo o que foi encontrado marcado.
    out = im.copy()
    for x, y, xa, xb, ya, yb in eyes:
        cv2.circle(out, (int(x), int(y)), 16, (0, 0, 255), 2)
    for x, y in jaw:
        cv2.circle(out, (x, y), 3, (0, 255, 0), -1)
    for x, y in hem:
        cv2.circle(out, (x, y), 3, (255, 0, 255), -1)
    for x, y in ((int(xs.mean()), int(ys.mean())),):
        cv2.drawMarker(out, (x, y), (0, 255, 255), cv2.MARKER_CROSS, 24, 2)
    cv2.line(out, (int(axis), 0), (int(axis), S), (255, 255, 0), 1)
    for area, bb, c in hands:
        cv2.rectangle(out, (bb[0], bb[1]), (bb[0] + bb[2], bb[1] + bb[3]), (0, 128, 255), 2)
    cv2.imwrite('/tmp/s/medidas.png', out)
    print('/tmp/s/medidas.png')


main()
