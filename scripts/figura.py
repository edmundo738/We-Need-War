"""Oficina comum dos esqueletos: recorte do verde, remendos, tiras ao longo de curvas, atlas e medidas.

Cada personagem tem o seu guião (`rig-zuleika.py`, `rig-nami.py`), com as medidas tiradas da sua pintura mestra.
Aqui está só o que é igual para todas. As pinturas vivem em docs/arte/fonte/<nome>/, todas na mesma tela de 1024 px.
"Esquerda" (L) é sempre a esquerda de quem vê.
"""
import json, os, sys
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024
Y, X = np.mgrid[0:S, 0:S].astype(np.float32)
EYE_N = 17
"""Colunas das pálpebras, das pestanas, das sobrancelhas e dos lábios."""


def load(who, name):
    img = cv2.imread(f'{ROOT}/docs/arte/fonte/{who}/{name}.webp', cv2.IMREAD_COLOR)
    assert img is not None and img.shape[:2] == (S, S), name
    return img.astype(np.float32)


def flip(points, axis):
    return [(2 * axis - x, y) for x, y in points]


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def key(img):
    """Recorta o verde e tira o reflexo verde das bordas. Devolve BGRA de 0 a 255."""
    b, g, r = img[..., 0], img[..., 1], img[..., 2]
    top = np.maximum(r, b)
    a = 1 - np.clip((g - top - 24) / 120, 0, 1)
    # A linha de contorno é preta: na borda, a cor certa é a linha, não o verde.
    edge = np.clip((g - top) / 60, 0, 1)
    clean = np.dstack([b, np.minimum(g, top), r]) * (1 - edge)[..., None]
    a = np.clip((a - 0.12) / 0.8, 0, 1)
    return np.dstack([clean, a * 255])


def poly(points, feather=0.8):
    m = np.zeros((S * 2, S * 2), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(points, np.float32) * 2).astype(np.int32)], 255)
    m = cv2.resize(m, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    return cv2.GaussianBlur(m, (0, 0), feather) if feather else m

def cut(rgba, mask):
    out = rgba.copy()
    out[..., 3] *= mask
    return out


def lum(img):
    return img[..., :3] @ np.array([0.11, 0.59, 0.30], np.float32)


def spline(points, n):
    """Catmull-Rom, com n pontos igualmente espaçados no comprimento."""
    p = np.array(points, np.float32)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    fine = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, 24, endpoint=False):
            a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
            fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    fine = np.array(fine + [p[-1]])
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    at = np.linspace(0, length[-1], n)
    return np.stack([np.interp(at, length, fine[:, k]) for k in (0, 1)], 1), float(length[-1])


def sample(img, mx, my):
    return cv2.remap(img, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT).clip(0, 255)


def bleed(rgba, steps=6):
    """Alastra a cor para fora do recorte, para o filtro da textura não apanhar preto."""
    color, a = rgba[..., :3].copy(), rgba[..., 3:] / 255
    known = (a > 0.02).astype(np.float32)
    color *= known
    for _ in range(steps):
        w = cv2.blur(known[..., 0], (3, 3))[..., None]
        c = cv2.blur(color, (3, 3))
        fill = (known == 0) & (w > 0)
        color = np.where(fill, c / np.maximum(w, 1e-4), color)
        known = np.where(fill, 1, known).astype(np.float32)
    return np.dstack([color, rgba[..., 3]])


def fill(img, hole, dark=0.0):
    """Tapa um buraco a partir da cor à volta (membrana), sem usar as linhas escuras da fronteira."""
    known = (hole < 0.02) & (lum(img) > dark)
    out = img[..., :3].copy()
    weight = known.astype(np.float32)
    level = [(out * weight[..., None], weight)]
    while min(level[-1][1].shape) > 2:
        c, w = level[-1]
        level.append((cv2.pyrDown(c), cv2.pyrDown(w)))
    c, w = level[-1]
    guess = c / np.maximum(w, 1e-5)[..., None]
    for c, w in reversed(level[:-1]):
        guess = cv2.pyrUp(guess, dstsize=(w.shape[1], w.shape[0]))
        k = np.clip(w * 4, 0, 1)[..., None]
        guess = guess * (1 - k) + c / np.maximum(w, 1e-5)[..., None] * k
    guess = cv2.GaussianBlur(guess, (0, 0), 1.2)
    k = hole[..., None]
    return out * (1 - k) + guess * k


def tuck(rgba, area, reach, line=5):
    """Continua a pintura por baixo da peça vizinha, para não abrir fresta quando as duas se afastam.
    A cor vem de dentro, para não alastrar a linha de contorno."""
    core = rgba.copy()
    core[..., 3] = cv2.erode(np.where(rgba[..., 3] > 200, 255, 0).astype(np.uint8), np.ones((3, 3)), iterations=line)
    core[..., :3] *= core[..., 3:] / 255
    spread = bleed(core, line + reach + 2)[..., :3]
    solid = cv2.dilate((core[..., 3] > 0).astype(np.uint8), np.ones((3, 3)), iterations=line + reach) > 0
    under = np.where(solid & (poly(area, 0) > 0.5), 255, 0).astype(np.float32)
    a = rgba[..., 3:] / 255
    return np.dstack([spread * (1 - a) + rgba[..., :3] * a, np.maximum(rgba[..., 3], under)])


def snap(path, light, reach=5, stiff=60, out=0.0, closed=False, grain=2.0):
    """Puxa um contorno desenhado à mão para o meio da linha preta mais próxima e devolve-o a cada `grain` pixels.

    Programação dinâmica ao longo do caminho: escolhe em cada ponto o desvio, até `reach` px, que soma menos luz, e
    paga por cada mudança brusca de desvio. `out` afasta depois o contorno para fora da linha (à esquerda de quem anda)."""
    p = np.array(path, np.float32)
    if closed:
        p = np.vstack([p, p[:1]])
    walk = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    n = max(3, int(walk[-1] / grain) + 1)
    at = np.linspace(0, walk[-1], n)
    q = np.stack([np.interp(at, walk, p[:, k]) for k in (0, 1)], 1)
    bell = np.exp(-np.arange(-8, 9) ** 2 / (2 * 2.2 ** 2))
    bell /= bell.sum()
    around = np.vstack([q[-9:-1], q, q[1:9]]) if closed else np.vstack([2 * q[0] - q[8:0:-1], q, 2 * q[-1] - q[-2:-10:-1]]) if n > 9 else np.vstack([np.repeat(q[:1], 8, 0), q, np.repeat(q[-1:], 8, 0)])
    soft = np.stack([np.convolve(around[:, k], bell, 'valid') for k in (0, 1)], 1)
    t = np.gradient(soft, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-6)
    normal = np.stack([t[:, 1], -t[:, 0]], 1)
    steps = np.arange(-reach * 2, reach * 2 + 1) / 2
    where = q[:, None] + normal[:, None] * steps[None, :, None]
    cost = cv2.remap(cv2.GaussianBlur(light, (0, 0), 0.7), where[..., 0].astype(np.float32), where[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderValue=255)
    cost = cost + np.abs(steps)[None] * 3
    jump = np.abs(steps[:, None] - steps[None]) * stiff
    best, back = cost[0], []
    for row in cost[1:]:
        total = best[:, None] + jump
        back.append(total.argmin(0))
        best = total.min(0) + row
    k = [int(best.argmin())]
    for b in reversed(back):
        k.append(int(b[k[-1]]))
    move = steps[np.array(k[::-1])] + out
    return q + normal * move[:, None]


def alongside(rgba, path, n, up, down, dark, scale=2):
    """Tira de tinta escura ao longo de uma curva, com a opacidade tirada da própria escuridão."""
    fine, _ = spline(path, int(spline(path, n)[1] * scale))
    v = np.arange(int((up + down) * scale)) / scale - up
    strip = sample(rgba, np.repeat(fine[None, :, 0], len(v), 0), fine[None, :, 1] + v[:, None])
    strip[..., 3] = 255 * (1 - step(dark[0], dark[1], lum(strip)))
    return strip


def disc(size, paint):
    c = (size - 1) / 2
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    return paint((x - c) / (size / 2), (y - c) / (size / 2))


def white(tone=(214, 224, 240), edge=26):
    def paint(x, y):
        c = np.array(tone, np.float32) - edge * step(0.35, 1, np.abs(x))[..., None]
        return np.dstack([c, np.full_like(x, 255)])
    return disc(32, paint)


def lip(rgba, line, x0, x1, up, down, dark):
    """Um lábio, ao longo da linha da boca. O brilho é claro como a pele: fecha-se o buraco que ele deixa."""
    fine = np.linspace(x0, x1, int((x1 - x0) * 2))
    y = np.interp(fine, line[:, 0], line[:, 1])
    v = np.arange(int((up + down) * 2)) / 2 - up
    s = sample(rgba, np.repeat(fine[None], len(v), 0), y[None] + v[:, None])
    a = 1 - step(dark[0], dark[1], lum(s))
    outline, _ = cv2.findContours((a > 0.5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    solid = np.zeros(a.shape, np.uint8)
    cv2.drawContours(solid, [max(outline, key=cv2.contourArea)], -1, 1, -1)
    s[..., 3] = 255 * np.maximum(a, cv2.erode(solid, np.ones((3, 3))))
    return s


def inside(teeth):
    """Interior da boca, com dentes cerrados ou com a língua à vista."""
    def paint(x, y):
        c = np.zeros((*x.shape, 3), np.float32) + np.array([20, 8, 46])
        tongue = 1 - step(0.8, 1.0, np.hypot(x / 0.62, (y - 0.85) / 0.5))
        c = c * (1 - tongue)[..., None] + np.array([84, 66, 172]) * tongue[..., None]
        c = c * (1 - 0.35 * step(0.55, 0.2, y) * tongue)[..., None]
        edge = -0.5 + 0.10 * np.sqrt(np.clip(1 - (x / 0.85) ** 2, 0, 1))
        rows = [1 - step(edge, edge + 0.05, y)]
        if teeth:
            rows = [1 - step(0.04, 0.08, y), step(0.10, 0.14, y)]
        for k, t in enumerate(rows):
            t = t * (1 - step(0.84, 0.92, np.abs(x)))
            white = np.array([222, 236, 246]) - 40 * step(0.35, 0.85, np.abs(x))[..., None]
            gap = np.exp(-((((x * 5.2) % 1) - 0.5) / 0.05) ** 2)[..., None] * 34
            c = c * (1 - t)[..., None] + (white - gap) * t[..., None]
        return np.dstack([c, np.full_like(x, 255)])
    return paint


# ---------- Atlas e medidas ----------

number = lambda v: round(float(v), 2)
points = lambda path: [[number(x), number(y)] for x, y in path]


def columns(path):
    """A curva nas mesmas colunas para as duas pálpebras: é o que as deixa fechar sem frincha."""
    fine, _ = spline(path, 400)
    xs = np.linspace(path[0][0], path[-1][0], EYE_N)
    return points(np.stack([xs, np.interp(xs, fine[:, 0], fine[:, 1])], 1))


def part(name, piece, move, cols, rows, **more):
    """Uma folha da figura: que pintura leva, que conta a mexe e em quantos bocados se dobra. A ordem é a de desenho."""
    return {'name': name, 'piece': piece, 'move': move, 'cols': cols, 'rows': rows, **more}


def features():
    """Olhos, boca e sobrancelhas: iguais em todas."""
    pair = lambda name, piece, move, cols, rows, own=True, **more: [
        part(f'{name}{side}', f'{piece}{side}' if own else piece, move, cols, rows, **({'mirror': True} if side == 'R' and move != 'head' else {}), **more) for side in 'LR']
    return [*pair('lid', 'lid', 'head', 6, 5, depth=1), *pair('eye', 'white', 'eye', 16, 3, own=False), *pair('under', 'under', 'lid', 16, 1),
            *pair('lash', 'lash', 'lid', 16, 1), part('cave', 'cave', 'mouth', 16, 3), part('lipB', 'lipB', 'lip', 16, 2), part('lipT', 'lipT', 'lip', 16, 2),
            *pair('brow', 'brow', 'brow', 16, 1)]


def pack(who, layers, loose, rig, soft=()):
    """Arruma as peças no atlas e grava-o com o `rig.json`.

    `layers`: peças na tela do mestre. `loose`: peças sem lugar próprio, que o motor põe ao longo de uma linha.
    `soft`: as soltas cuja borda se esbate e por isso precisam de cor à volta. Com --qa grava as provas."""
    out = f'{ROOT}/src/games/guerra/art/{who}'
    pieces = {}   # nome -> (imagem, retângulo na tela ou None)
    for name, img in layers.items():
        ys, xs = np.where(img[..., 3] > 6)
        x0, y0, x1, y1 = max(0, xs.min() - 2), max(0, ys.min() - 2), min(S, xs.max() + 3), min(S, ys.max() + 3)
        pieces[name] = (bleed(img[y0:y1, x0:x1]), [int(x0), int(y0), int(x1 - x0), int(y1 - y0)])
    for name, img in loose.items():
        pieces[name] = (bleed(img) if name in soft else img, None)

    W, PAD = 2048, 8
    order = sorted(pieces, key=lambda n: -pieces[n][0].shape[0])
    sky = np.zeros(W, int)
    spots = {}
    for name in order:
        h, w = pieces[name][0].shape[:2]
        w, h = w + PAD, h + PAD
        best = min(range(0, W - w + 1, 2), key=lambda x: (sky[x:x + w].max(), x))
        y = int(sky[best:best + w].max())
        spots[name] = (best, y)
        sky[best:best + w] = y + h
    H = int(np.ceil(sky.max() / 64) * 64)
    atlas = np.zeros((H, W, 4), np.float32)
    for name, (x, y) in spots.items():
        img = pieces[name][0]
        atlas[y:y + img.shape[0], x:x + img.shape[1]] = img

    os.makedirs(out, exist_ok=True)
    cv2.imwrite(f'{out}/atlas.webp', atlas.clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 95])
    where = {n: {'uv': [*spots[n], int(p[0].shape[1]), int(p[0].shape[0])], **({'at': p[1]} if p[1] else {})} for n, p in pieces.items()}
    with open(f'{out}/rig.json', 'w') as f:
        json.dump({'canvas': S, 'atlas': [W, H], 'table': 1010, 'pieces': where, **rig}, f, separators=(',', ':'))
        f.write('\n')
    print(f'{who}: atlas {W}x{H}, {len(pieces)} peças, {os.path.getsize(out + "/atlas.webp") // 1024} KB; ocupação '
          f'{sum(p[0].shape[0] * p[0].shape[1] for p in pieces.values()) / (W * H):.0%}')

    if '--qa' in sys.argv:
        qa = sys.argv[sys.argv.index('--qa') + 1]
        os.makedirs(qa, exist_ok=True)
        grid = ((np.indices((H, W)).sum(0) // 16) % 2 * 26 + 200).astype(np.float32)[..., None].repeat(3, 2)
        a = atlas[..., 3:] / 255
        cv2.imwrite(f'{qa}/atlas.png', (grid * (1 - a) + atlas[..., :3] * a).clip(0, 255).astype(np.uint8))
        np.savez_compressed(f'{qa}/camadas.npz', **{n: v.clip(0, 255).astype(np.uint8) for n, v in layers.items()})
