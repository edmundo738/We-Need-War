"""Constrói o esqueleto da Star: separa a pintura em camadas, tapa o que estava escondido, arruma tudo num atlas e
escreve as medidas que o motor lê.

    pip install opencv-python-headless numpy
    python scripts/rig-star.py [--qa pasta] [--grid pasta]

Lê docs/arte/fonte/star/*.webp e escreve src/games/guerra/art/star/atlas.webp e rig.json. O que é comum às
personagens está em `figura.py`.

A Star é refeita de raiz a partir da ficha que o dono mandou: cabelo longo ondulado, aros à frente do cabelo,
gargantilha com estrelas e pingente, top curto com a barriga à vista, casaco universitário fora dos ombros. Ao
contrário das outras duas, o mestre dela não está inclinado, por isso não há `level`: a cara é usada tal como está
pintada. O cabelo cai à frente dos ombros e é ele que faz a silhueta, de cima abaixo.
"""
import os

import figura
from figura import *

AXIS = 512.0
"""Eixo da cara: o meio dos dois olhos."""

if True:
    SHEAR = 0.0


def load(name):
    return figura.load('star', name)


def flip(points):
    return figura.flip(points, AXIS)


def level(image):
    return image


def solid(image):
    """Recorte do verde só com a personagem: riscos soltos no ar não fazem parte dela.

    As mãos ficam em cima da mesa, separadas do corpo pelo vão da toalha: são pedaços à parte, e grandes. Só se
    deitam fora os riscos pequenos."""
    out = key(image)
    n, label, stats, _ = cv2.connectedComponentsWithStats((out[..., 3] > 60).astype(np.uint8))
    big = stats[1:, 4].max() if n > 1 else 0
    keep = [i for i in range(1, n) if stats[i, 4] > max(1200, big * 0.02)]
    part = np.isin(label, keep).astype(np.uint8)
    out[..., 3] *= cv2.dilate(part, np.ones((3, 3)), iterations=2)
    return out


def mix(under, over, mask):
    """Pinta `over` por cima de `under` onde a máscara manda, cor e recorte."""
    m = mask[..., None]
    return under * (1 - m) + over * m


def blob(mask, seed, grow=3):
    """A mancha da máscara onde cai o ponto, engrossada para chegar ao meio da linha preta."""
    if not mask[seed[1], seed[0]]:
        ys, xs = np.where(mask)
        assert len(xs), seed
        k = int(np.argmin((xs - seed[0]) ** 2 + (ys - seed[1]) ** 2))
        seed = (int(xs[k]), int(ys[k]))
    n, label, _, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    which = label[seed[1], seed[0]]
    assert which, seed
    return cv2.dilate((label == which).astype(np.uint8), np.ones((3, 3)), iterations=grow).astype(np.float32)


def rim_of(mask, eps=1.6):
    """Contorno exterior de uma mancha, já simplificado: serve de caminho para `snap`."""
    found, _ = cv2.findContours((mask > 0.5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(found, key=cv2.contourArea)[:, 0].astype(np.float32)


def grid(image, path):
    """Folha de trabalho: a pintura com uma grelha de 16 px, para ler as coordenadas à mão."""
    out = cv2.cvtColor(np.dstack([image[..., 2], image[..., 1], image[..., 0]]).astype(np.uint8), cv2.COLOR_RGB2BGR)
    for v in range(0, S, 16):
        strong = v % 64 == 0
        cv2.line(out, (v, 0), (v, S - 1), (255, 0, 255) if strong else (180, 180, 255), 1)
        cv2.line(out, (0, v), (S - 1, v), (255, 0, 255) if strong else (180, 180, 255), 1)
        if strong:
            cv2.putText(out, str(v), (v + 1, 10), cv2.FONT_HERSHEY_SIMPLEX, 0.28, (0, 255, 255), 1)
            cv2.putText(out, str(v), (1, v + 10), cv2.FONT_HERSHEY_SIMPLEX, 0.28, (0, 255, 255), 1)
    cv2.imwrite(path, out)
    print(path)


master = load('mestre')
kMaster = solid(master)
layers = {}   # nome -> BGRA na tela do mestre
loose = {}    # peças sem lugar próprio, que o motor põe ao longo de uma linha
INK = np.array([10, 8, 8], np.float32)
trace = lambda path, image=master, **how: snap(path, lum(image), **how)
drawn = {}
side_of = lambda path, right: flip(path) if right else path


def stroke(path, width, right, soft=0.45):
    """Traço de pincel: um risco ao longo da curva, com a grossura dada ao longo dela."""
    fine, length = spline(side_of(path, right), 160)
    fine = fine[np.linspace(0, 159, max(2, int(length * 2))).astype(int)]
    half = np.interp(np.linspace(0, 1, len(fine)), np.linspace(0, 1, len(width)), width) / 2
    far = np.full((S, S), 99, np.float32)
    x0, y0 = np.floor(fine.min(0)).astype(int) - 6
    x1, y1 = np.ceil(fine.max(0)).astype(int) + 7
    for (x, y), h in zip(fine, half):
        far[y0:y1, x0:x1] = np.minimum(far[y0:y1, x0:x1], np.hypot(X[y0:y1, x0:x1] - x, Y[y0:y1, x0:x1] - y) - h)
    return 1 - step(-soft, soft, far)


def tidy(path, rim, image, **how):
    """Contorno fechado da mão, puxado para a linha e afastado 1,2 px para a levar inteira."""
    p = np.array([*path, *rim], np.float32)
    turn = np.sum(p[:-1, 0] * p[1:, 1] - p[1:, 0] * p[:-1, 1])
    return np.vstack([trace(path, image, out=1.2 if turn > 0 else -1.2, **{'reach': 3, 'stiff': 45, **how}), rim])


def seal(rgba):
    """Fecha a frincha de um ou dois pixels entre a peça e o que se pintou por baixo dela."""
    whole = cv2.morphologyEx(rgba[..., 3], cv2.MORPH_CLOSE, np.ones((5, 5)))
    return np.dstack([bleed(rgba)[..., :3], np.maximum(rgba[..., 3], whole)])


def shrink(path, by):
    """O mesmo polígono, encolhido `by` pixels."""
    m = np.zeros((S, S), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(path)).astype(np.int32)], 1)
    m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=by)
    found, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(found, key=cv2.contourArea)[:, 0].astype(np.float32) if found else np.array(path)


def limb(rgba, sleeve, hand, opening, lip, under, behind=None):
    """Devolve manga, antebraço e boca da manga.

    `sleeve`: máscara da manga. `hand`: contorno do antebraço com a mão. `opening`: o vão da manga, que leva forro até
    onde a mão o tapava. `lip`: a tira da frente da manga, que volta a passar por cima do braço. `under`: pixels de
    braço escondidos por baixo dela. `behind`: manga pintada de novo atrás do braço, para quando ele chega ou sai."""
    arm = poly(hand, 0.6)
    cloth = cut(rgba, sleeve)
    inside = poly(opening, 0.7)
    cloth[..., 3] *= 1 - np.clip(cv2.dilate(arm, np.ones((3, 3))), 0, 1)
    _, label, stats, _ = cv2.connectedComponentsWithStats((cloth[..., 3] > 30).astype(np.uint8))
    cloth[..., 3] *= cv2.dilate((stats[:, 4] > 150).astype(np.uint8)[label] * (label > 0).astype(np.uint8), np.ones((3, 3)))
    cloth = seal(tuck(cloth, hand, 8, 4) if behind is None else mix(behind, cloth, cloth[..., 3] / 255))
    cloth[..., 3] *= np.clip(sleeve + inside, 0, 1)
    rim = inside * (1 - poly(shrink(opening, 2), 0.7))
    beyond = np.clip(cv2.dilate(inside, np.ones((5, 5))) * poly(lip, 0) - inside, 0, 1)
    rim = np.clip(rim + beyond, 0, 1)
    lining = np.dstack([LINING * (1 - rim[..., None]) + INK * rim[..., None], np.full((S, S), 255, np.float32)])
    cloth = mix(cloth, lining, np.clip(inside + beyond, 0, 1) * np.clip(cv2.dilate(arm, np.ones((3, 3)), iterations=4), 0, 1))
    fore = seal(tuck(cut(rgba, arm), shrink(lip, 2), under, 4))
    if under < 8:
        ink = np.clip(cv2.dilate(arm, np.ones((3, 3))), 0, 1)[..., None]
        skin = arm[..., None]
        fore[..., :3] = fore[..., :3] * skin + (INK * ink + LINING * (1 - ink)) * (1 - skin)
    return cloth, fore, cut(rgba, poly(lip, 0.7))


# ---------- As folhas que faltam, tiradas do próprio mestre ----------
# Não há aqui folha "sem feições" gerada à parte: a pele sai do mestre com os olhos, as sobrancelhas e a boca
# tapados por interpolação. É a mesma pele, o mesmo sombreado e as mesmas sardas, e nunca há costura entre duas
# pinturas diferentes.

EYE_L = [(416, 262), (430, 252), (450, 248), (470, 251), (490, 258), (504, 268), (516, 280),
         (506, 292), (488, 300), (466, 303), (444, 300), (426, 292), (414, 276)]
BROW_L = [(418, 268), (438, 250), (462, 242), (486, 244), (508, 252), (520, 264),
          (516, 272), (502, 262), (482, 255), (460, 254), (438, 262), (424, 276)]


def unfeatured(image):
    """A pele do mestre sem olhos, sobrancelhas nem boca."""
    holes = np.zeros((S, S), np.uint8)
    for right in (False, True):
        cv2.fillPoly(holes, [np.round(side_of(EYE_L, right)).astype(np.int32)], 1)
        cv2.fillPoly(holes, [np.round(side_of(BROW_L, right)).astype(np.int32)], 1)
    cv2.fillPoly(holes, [np.round([(458, 360), (566, 360), (570, 386), (512, 398), (458, 386)]).astype(np.int32)], 1)
    holes = cv2.dilate(holes, np.ones((3, 3)), iterations=2)
    out = cv2.inpaint(image.astype(np.uint8), holes, 6, cv2.INPAINT_TELEA)
    return out.astype(np.float32)


body = unfeatured(master)
kBody = solid(body)

LINING = np.array([34, 20, 62], np.float32)

# ---------- Olhos ----------
# Medidos no mestre: a íris esquerda em (458, 278), o direito é o espelho.
UPPER = [(421, 231), (430, 229), (440, 227), (452, 226), (464, 227), (474, 229), (484, 233), (492, 239)]
LOWER = [(421, 231), (430, 236), (440, 241), (452, 245), (464, 248), (474, 249), (484, 247), (492, 239)]
IRIS, IRIS_R = (471.0, 241.0), 16.0
BROW = [(436, 202), (448, 195), (462, 191), (478, 191), (494, 195), (510, 200)]
CREASE = [(425, 216), (438, 210), (452, 207), (466, 208), (480, 212), (492, 218)]
BLUE, DEEP, GLOW = (np.array(c, np.float32) for c in ([196, 122, 40], [120, 66, 18], [230, 176, 86]))

# ---------- Cabeça ----------
# O queixo, medido no mestre: abaixo desta linha começa o pescoço.
JAW = [(428, 288), (440, 308), (456, 323), (474, 332), (492, 337), (508, 339), (524, 337), (542, 332),
       (560, 323), (576, 308), (588, 288)]
jaw = drawn['jaw'] = trace(JAW, reach=4, out=-1.8)
skull = [(588, 288), (600, 268), (600, 140), (416, 140), (416, 268), (428, 288)]
MOUTH = [(482, 305), (492, 301), (508, 300), (524, 301), (543, 305)]
line, _ = spline(MOUTH, 200)

# A cara é a do mestre, com o sombreado, as sardas, as pestanas e o nariz dele. Não se reconstrói o olho: as
# pestanas e o branco do olho são os da pintura, e só a íris sai — é o que o motor tem de poder mover. O buraco
# da íris enche-se com o branco que a rodeia, por interpolação. A sobrancelha e a boca saem pelos mesmos motivos:
# o motor move-as e a pintada ficava para trás a fazer uma segunda.
iris_hole = np.zeros((S, S), np.uint8)
for right in (False, True):
    cv2.circle(iris_hole, (int(2 * AXIS - IRIS[0]) if right else int(IRIS[0]), int(IRIS[1]) - 1), 19, 1, -1)

def clone(face, mask, dy=0, dx=0):
    """Enche uma zona com pele copiada de outro sítio da mesma pintura, em vez de inventar cor.

    A interpolação de buracos grandes deixa uma mancha acinzentada, e a pele pintada não é lisa: tem sombreado,
    sardas e brilho. Copiar de 12 px acima é a mesma pele, com a mesma luz.
    """
    m = cv2.GaussianBlur(mask, (0, 0), 2.2)[..., None]
    src = np.roll(master, (dy, dx), axis=(0, 1))
    face[..., :3] = face[..., :3] * (1 - m) + src[..., :3] * m
    return face


face = kMaster.copy()
# A sobrancelha pintada sai: o motor move a dele, e a pintada ficava para trás a fazer uma segunda.
brows = np.zeros((S, S), np.float32)
for right in (False, True):
    brows = np.maximum(brows, poly(side_of(BROW_L, right), 7.0))
# A sobrancelha é a da pintura: sai da cara e volta como peça móvel, amostrada ao longo da própria linha. Assim
# a expressão (surpresa, troça, concentração) mexe a sobrancelha desenhada, em vez de uma segunda por cima.
browMask = brows.copy()
# A sobrancelha sai com pele lisa da própria cara (a média da testa e da maçã), e não copiada de mais acima:
# ali está a sombra da pala do boné, e trazia-se uma faixa fria para cima dos olhos.
tone = np.median(master[184:200, 490:522].reshape(-1, 3), axis=0)
m = cv2.GaussianBlur(brows, (0, 0), 3.0)[..., None]
face[..., :3] = face[..., :3] * (1 - m) + tone * m
# A boca pintada sai toda (a pintada vai de x421 a x600): os lábios do motor, mais largos, põem-se no lugar dela.
face = clone(face, poly([(474, 309), (484, 297), (500, 292), (516, 292), (534, 296), (551, 308), (547, 323),
                         (528, 332), (508, 334), (488, 331), (477, 321)], 3.0), dy=30)
face = clone(face, np.clip(iris_hole.astype(np.float32), 0, 1), dy=-9)
layers['face'] = cut(face, poly(np.vstack([jaw, skull]), 0.7))

# ---------- Corpo ----------
torso = kBody.copy()
# O queixo do mestre está pintado no pescoço, com a linha: levantada a cabeça, viam-se dois queixos.
throat = [(468, 338), (548, 338), (558, 360), (508, 382), (458, 360)]
chinned = cv2.GaussianBlur(cv2.dilate(poly(np.vstack([jaw, [(588, 272), (428, 272)]]), 0), np.ones((9, 9))), (0, 0), 0.8)
neck = poly(throat, 0.8) * np.maximum(1 - step(336, 346, Y), chinned)
# A cor do pescoço é a pele do próprio pescoço pintado (y470 é a gargantilha, preta: daí saía um pescoço de sombra).
shade = np.median(master[348:364, 484:532].reshape(-1, 3), axis=0) * 0.93
# Só a cabeça sai do corpo: os ombros dela são mais altos do que o queixo, e uma linha direita cortava-os.
torso[..., 3] *= 1 - poly(np.vstack([jaw, [(608, 140), (410, 140)]]), 0.4)
torso = np.dstack([torso[..., :3] * (1 - neck[..., None]) + shade * neck[..., None],
                   np.maximum(torso[..., 3], 255 * neck)])
layers['body'] = torso

# ---------- Cabelo ----------
# O cabelo cai solto dos dois lados e passa dos ombros: a cortina de trás leva a silhueta toda, e as madeixas da
# frente são o que fica à frente da cara e do casaco.
b, g, r = master[..., 0], master[..., 1], master[..., 2]
blonde = ((r > 165) & (g - b > 55)).astype(np.float32)
navy = ((b > 40) & (b - r > 20) & (b > g - 6) & (r < 150)).astype(np.float32)
solidart = (kMaster[..., 3] > 40).astype(np.float32)
head_zone = 1 - poly([(404, 140), (616, 140), (626, 300), (600, 372), (420, 372), (394, 300)], 0.5)
curtainMask = np.clip(cv2.morphologyEx(np.clip(blob(blonde, (320, 320), 6) + blob(blonde, (700, 320), 6), 0, 1),
                                       cv2.MORPH_CLOSE, np.ones((13, 13))), 0, 1)
curtainMask *= solidart * head_zone
curtain = cut(kMaster, curtainMask)
curtain[..., 3] = np.maximum(curtain[..., 3], 200 * curtainMask * (Y > 200))
layers['curtain'] = curtain

for side, seed, box in (('L', (330, 430), (250, 200, 452, 790)), ('R', (686, 430), (556, 200, 780, 790))):
    x0, y0, x1, y1 = box
    lockMask = np.clip(cv2.morphologyEx(blob(blonde, seed, 6), cv2.MORPH_CLOSE, np.ones((11, 11))), 0, 1)
    lockMask *= solidart
    lockMask *= poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 0)
    layers[f'lock{side}'] = cut(kMaster, lockMask)
    drawn[f'lock{side}'] = rim_of(lockMask, 3)

# ---------- Pálpebras, pestanas, sobrancelhas ----------


def closed(k=0.88):
    """A abertura do olho encolhida para dentro: a pálpebra fechada, que tem de caber por baixo do globo."""
    up, low = np.array(UPPER, np.float32), np.array(LOWER, np.float32)
    mid = (up + low) / 2
    a, b = up * k + mid * (1 - k), low * k + mid * (1 - k)
    return [tuple(p) for p in np.vstack([a, b[::-1]])]


def lids(right):
    """Pálpebra fechada: a pele que fica por baixo do globo do olho.

    O olho do motor tapa-a toda enquanto está aberto; quando fecha, o globo recolhe e é esta peça que aparece.
    Por isso tem de ser um pouco mais pequena do que a abertura: maior, ficava uma orla de pele à volta do olho
    que se lia como uma faixa cinzenta na cara.
    """
    base = np.zeros((S, S, 3), np.float32)
    base[:] = np.median(body[250:300, 470:500].reshape(-1, 3), axis=0)
    shut = poly(side_of(closed(), right), 0.8)[..., None]
    base = base * (1 - shut * 0.30) + base * 0.9 * shut * 0.30
    ink = stroke(CREASE, [0.5, 1.4, 1.6, 1.4, 1.0, 0.3], right) * 0.85
    base = base * (1 - ink[..., None]) + INK * ink[..., None]
    return np.dstack([base, 255 * poly(side_of(closed(0.96), right), 0.6)])


layers['lidL'], layers['lidR'] = lids(False), lids(True)

for name, right in (('L', False), ('R', True)):
    s = alongside(kMaster, side_of(UPPER, right), EYE_N, 9.0, 1.2, (30, 64))
    fine, _ = spline(UPPER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / 2 - 9.0
    tall = fine[:, 1] - np.interp(fine[:, 0], *zip(*LOWER))
    s[..., :3] = INK
    s[..., 3] = 255 * step(-0.6, 0.6, v + tall[None] * 0.55) * (1 - step(0.3, 1.1, v))
    loose[f'lash{name}'] = s
    s = alongside(kMaster, side_of(LOWER, right), EYE_N, 1.2, 3.6, (30, 64))
    fine, _ = spline(LOWER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / 2 - 1.2
    thick = np.interp(fine[:, 0], [414, 424, 438, 458, 478, 498, 514], [1.4, 2.2, 1.8, 1.1, 1.0, 0.6, 0.2])[None]
    s[..., :3] = INK
    s[..., 3] = 255 * step(-1.1, -0.2, v) * (1 - step(thick - 0.5, thick + 0.7, v))
    loose[f'under{name}'] = s
    # A tira da sobrancelha é a pele pintada com a sobrancelha dentro; a opacidade vem da máscara dela, para não
    # levar uma faixa de testa agarrada à linha.
    s = alongside(kMaster, side_of(BROW, right), EYE_N, 8.0, 8.0, (30, 64))
    fine, _ = spline(side_of(BROW, right), int(spline(side_of(BROW, right), EYE_N)[1] * 2))
    v = np.arange(s.shape[0])[:, None] / 2 - 8.0
    cover = sample(np.dstack([browMask] * 3), np.repeat(fine[None, :, 0], s.shape[0], 0), fine[None, :, 1] + v)[..., 0]
    s[..., 3] = 255 * np.clip(cover * 1.9, 0, 1)   # a máscara é desfocada: sem isto a sobrancelha saía a 60%
    loose[f'brow{name}'] = s

# ---------- Íris e brilho ----------


def iris(x, y):
    """Azul de céu, escuro em cima, com anel preto e pupila azul-escura."""
    far = np.hypot(x, y)
    c = DEEP + (BLUE - DEEP) * step(-0.12, 0.02, y)[..., None]
    c = c + (GLOW - c) * (step(0.4, 0.62, y) * 0.55)[..., None]
    c = c + (INK - c) * step(0.8, 0.87, far)[..., None]
    pupil = 1 - step(0.28, 0.36, np.hypot(x - 0.02, y + 0.1))
    c = c * (1 - pupil)[..., None] + np.array([16, 26, 46]) * pupil[..., None]
    return np.dstack([c, 255 * (1 - step(0.94, 0.99, far))])


def spark(x, y):
    a = (1 - step(0.2, 0.27, np.abs(x + 0.42 + y * 0.2))) * (1 - step(0.075, 0.12, np.abs(y - 0.18)))
    return np.dstack([np.full((*x.shape, 3), 250), 255 * a])


# O branco do olho é a própria pintura: o motor estica esta janela sobre a abertura das pálpebras, e por isso o
# olho fica com as pestanas e o formato que a Star tem pintados. A íris do motor fica por cima dela.
EYE_WIN = (413, 206, 500, 258)
x0, y0, x1, y1 = EYE_WIN
swatch = kMaster[y0:y1, x0:x1].copy()
swatch[..., 3] = 255
loose['iris'], loose['white'], loose['spark'] = disc(112, iris), (swatch if not os.environ.get('BRANCO') else white((250,246,244), 14)), disc(112, spark)

# ---------- Boca ----------
loose['lipT'], loose['lipB'] = (lip(kMaster, line, 476, 550, up, down, (150, 186)) for up, down in ((13, 1.6), (0.8, 24)))
# As pontas da tira caem no canto da boca, onde a pintura já é sombra: sem esbater, ficavam duas cunhas escuras
# de cada lado da boca. A tira esbate-se nos últimos 10 px de cada ponta.
for name in ('lipT', 'lipB'):
    t = loose[name]
    u = np.arange(t.shape[1]) / max(1, t.shape[1] - 1)
    fade = np.clip(np.minimum(u, 1 - u) / 0.06, 0, 1) ** 1.5
    t[..., 3] *= fade[None, :]
loose['cave'], loose['clench'] = disc(128, inside(False)), disc(128, inside(True))

# ---------- Boné ----------
# A linha por onde o boné acaba: baixo nos lados, à altura da fita ao meio.
HEM = [(378, 262), (398, 216), (418, 186), (440, 172), (470, 163), (508, 160), (546, 163), (576, 172),
       (598, 186), (618, 216), (638, 262)]
above = poly([*HEM, (720, 0), (300, 0)], 0.7)
# O boné inclui a testa que tem por baixo; essa parte não pode voltar a pintar a sobrancelha que se apagou da cara,
# senão ficavam duas — a da cara a mexer-se e a do boné fixa.
capMask = np.clip(cv2.morphologyEx(above * solidart, cv2.MORPH_CLOSE, np.ones((9, 9))), 0, 1)
cap = cut(kMaster, capMask)
solidcap = cv2.morphologyEx((cap[..., 3] > 40).astype(np.float32), cv2.MORPH_CLOSE, np.ones((15, 15)))
cap[..., 3] = np.maximum(cap[..., 3], 255 * np.clip(solidcap * capMask, 0, 1))
backing = np.array([90, 46, 16], np.float32)
under = cv2.GaussianBlur(cv2.dilate(capMask, np.ones((3, 3)), iterations=6), (0, 0), 6)
cap[..., :3] = cap[..., :3] * (1 - m) + tone * m
cap[..., :3] = cap[..., :3] + backing * (1 - cap[..., 3:] / 255) * under[..., None]
layers['cap'] = cap

# ---------- Gargantilha e pendente ----------
CHOKER = [(452, 368), (482, 362), (508, 360), (534, 362), (564, 368), (568, 392), (534, 398), (508, 400),
          (482, 398), (448, 392)]
layers['choker'] = cut(kMaster, poly(CHOKER, 0.7))
STAR = [(508, 390), (514, 402), (527, 403), (517, 412), (521, 425), (508, 417), (495, 425), (499, 412), (489, 403),
        (502, 402)]
layers['pendant'] = cut(kMaster, poly(STAR, 0.6))

# ---------- Braços ----------
# As mãos: o contorno vem da pele, puxado para o meio da linha preta.


def hand_of(image, seed, grow=4):
    """A mão (e o punho) numa das pinturas: mancha de pele com o ponto dentro, puxada ao traço."""
    bb, gg, rr = image[..., 0], image[..., 1], image[..., 2]
    skin = ((rr > 165) & (rr - bb > 50) & (gg > 120) & (rr > gg)).astype(np.float32)
    patch = blob(skin, seed, grow)
    path = rim_of(patch)
    return trace([tuple(p) for p in path[::4]], image, reach=3, stiff=40, out=0.6), patch


def navy_of(image):
    """O azul do casaco, na própria folha: cada pose tem a sua."""
    bb, gg, rr = image[..., 0], image[..., 1], image[..., 2]
    return ((bb > 40) & (bb - rr > 20) & (bb > gg - 6) & (rr < 150)).astype(np.float32)


def arm_of(image, seeds, pens=(), close=71):
    """A mão com o antebraço, numa das folhas de pose.

    As manchas de pele dos pontos dados, mais o que estiver dentro de `pens` (a pulseira listrada, que é escura e
    parte a mancha em duas), tudo fechado por cima do que separa os pedaços."""
    bb, gg, rr = image[..., 0], image[..., 1], image[..., 2]
    skin = ((rr > 165) & (rr - bb > 50) & (gg > 120) & (rr > gg)).astype(np.float32)
    m = np.zeros_like(skin)
    for seed in seeds:
        m = np.maximum(m, blob(skin, seed, 4))
    ink = (np.max(image, axis=2) < 60).astype(np.float32)
    for x0, y0, x1, y1 in pens:
        spot = np.zeros_like(m)
        spot[y0:y1, x0:x1] = 1
        m = np.maximum(m, spot * (1 - ink))
    # Fecha os buracos por dentro, mas não estica o contorno: um fecho maior engolia a manga e abria-lhe um buraco.
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    m = np.clip(cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))), 0, 1)
    # O contorno é o da mancha, tal e qual: o `snap` encolhia-o para dentro e deixava um vão entre o braço e a manga.
    return [tuple(p) for p in rim_of(m)[::3]], m


handL, patchL = hand_of(master, (175, 880))
handR, patchR = hand_of(master, (855, 880))

# ---------- Folhas dos braços ----------
# Cada pose tem a sua folha com UM braço só: nunca mais três braços. A folha vem desenhada maior do que o braço do
# molde e onde calha, por isso primeiro leva-se para o ombro e o punho que o corpo pede, e só depois se corta.

SHOULDER_R = (712, 552)


def arm_sheet(name, elbow_at, wrist_at, shoulder=SHOULDER_R):
    """Uma folha de braço alinhada com o corpo: ombro na ponta da manga, punho no centro da pulseira listrada.

    Devolve a folha já levada para o sítio, as máscaras (braço, pele, listras) e onde ficou o ombro, o punho e o
    cotovelo, para o motor saber por onde é que este braço dobra.
    """
    k = key(load(name))
    a = k[..., 3] > 60
    bb, gg, rr = k[..., 0], k[..., 1], k[..., 2]
    skin = ((rr > 165) & (rr - bb > 50) & (gg > 120) & (rr > gg) & a).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(skin)
    h = 1 + int(np.argmax(st[1:, 4]))
    hx, hy = st[h, 0] + st[h, 2] / 2.0, st[h, 1] + st[h, 3] / 2.0
    white = ((rr > 190) & (gg > 190) & (bb > 185) & a).astype(np.uint8)
    m, labw, stw, _ = cv2.connectedComponentsWithStats(white)
    near = min(range(1, m), key=lambda j: (stw[j, 0] + stw[j, 2] / 2 - hx) ** 2 + (stw[j, 1] + stw[j, 3] / 2 - hy) ** 2)
    wx, wy = stw[near, 0] + stw[near, 2] / 2.0, stw[near, 1] + stw[near, 3] / 2.0
    ys, xs = np.nonzero(a)
    far = int(np.argmax((xs - wx) ** 2 + (ys - wy) ** 2))
    # O cotovelo desta folha: o ponto do braço mais longe da linha ombro-punho.
    ox, oy = float(xs[far]), float(ys[far])
    ux, uy = wx - ox, wy - oy
    span = max(1.0, ux * ux + uy * uy)
    off = np.abs((xs - ox) * uy - (ys - oy) * ux) / np.sqrt(span)
    bend = int(np.argmax(off))
    # Três pontos: ombro, cotovelo e punho. Só com dois o braço encolhia — a corda ombro-punho é mais curta do que o
    # braço dobrado, e a manga saía fina como um lápis.
    src = np.float32([[ox, oy], [xs[bend], ys[bend]], [wx, wy]])
    put, _ = cv2.estimateAffinePartial2D(src, np.float32([shoulder, elbow_at, wrist_at]), method=cv2.LMEDS)
    warp = lambda img: cv2.warpAffine(img, put, (S, S), flags=cv2.INTER_AREA, borderValue=0)
    box, alpha, peel, stripe = warp(k), warp(a.astype(np.float32)), warp(skin.astype(np.float32)), warp(white.astype(np.float32))
    return box, alpha, peel, stripe, (int(hx), int(hy))


def arm_parts(box, alpha, peel, stripe, n):
    """As três peças de um braço: manga (a peça toda, menos a mão), punho listrado e mão.

    A manga leva o punho dentro dela, e a mão fica por cima do punho: as peças cruzam-se nas juntas e não há vão."""
    hand = np.clip(cv2.dilate((peel > 0.3).astype(np.uint8), np.ones((5, 5))).astype(np.float32), 0, 1) * alpha
    cuff = np.clip(cv2.dilate((stripe > 0.3).astype(np.uint8), np.ones((19, 19))).astype(np.float32), 0, 1) * alpha
    hand = np.clip(hand + cuff * 0.0, 0, 1)
    sleeve = np.clip(alpha - cv2.erode(hand, np.ones((7, 7))).astype(np.float32), 0, 1)
    for tag, mask in (('jack', sleeve), ('cuff', cuff), ('fore', hand)):
        layers[f'{tag}R{n}'] = np.dstack([box[..., :3], np.clip(mask, 0, 1) * 255])


# O cotovelo fica na mesa nas duas poses; o punho sobe até à cara (queixo) ou até à altura do ombro (onda).
ELBOW_R = (768, 700)
box1, a1, p1, w1, fist1 = arm_sheet('braco-queixo', ELBOW_R, (596, 392))
arm_parts(box1, a1, p1, w1, 1)
box2, a2, p2, w2, fist2 = arm_sheet('braco-onda', ELBOW_R, (812, 392))
arm_parts(box2, a2, p2, w2, 2)
drawn.update(handL=handL, handR=handR)

SEAM = [(648, 300), (648, 620), (654, 800), (660, 1040)]
outer = lambda seam: poly([*seam, (1040, 1040), (1040, 300)], 0.7)
left = outer(SEAM)[:, ::-1].copy()
left = cv2.warpAffine(left, np.float32([[1, 0, 2 * AXIS - (S - 1)], [0, 1, 0]]), (S, S), borderValue=0)

OPEN_L = [(188, 762), (216, 750), (250, 746), (282, 754), (288, 792), (256, 804), (218, 802), (192, 796)]
LIP_L = [(188, 762), (216, 750), (250, 746), (282, 754), (290, 796), (254, 808), (216, 806), (190, 798)]
OPEN_R = [(782, 754), (814, 744), (846, 742), (880, 750), (886, 790), (850, 802), (812, 800), (786, 792)]
LIP_R = [(782, 754), (814, 744), (846, 742), (880, 750), (888, 794), (848, 806), (810, 804), (784, 794)]
# As bocas das mangas levantadas, lidas nas folhas das poses: no queixo, o punho listrado está em (500..596, 462..522);
# na palma aberta, em (636..716, 406..458). Antes eram números inventados, e o punho saía na cintura.
OPEN_1 = [(706, 700), (800, 682), (890, 706), (896, 760), (800, 786), (712, 752)]
LIP_1 = [(706, 700), (800, 682), (890, 706), (898, 764), (798, 792), (708, 756)]
OPEN_2 = [(800, 458), (860, 448), (925, 462), (930, 505), (862, 524), (806, 502)]
LIP_2 = [(800, 458), (860, 448), (925, 462), (932, 508), (860, 528), (804, 504)]

sleeveL = np.clip(blob(navy, (250, 640), 4) + poly(LIP_L, 0.7), 0, 1)
sleeveR = np.clip(blob(navy, (790, 640), 4) + poly(LIP_R, 0.7), 0, 1)
layers['jackL'], layers['foreL'], layers['cuffL'] = limb(kMaster, sleeveL * left, handL, OPEN_L, LIP_L, 15)
if os.environ.get('VER'):
    for nm in ('jackL', 'foreL', 'cuffL'):
        a = np.where(layers[nm][..., 3] > 6)
        print('VER', nm, 'alpha', (a[1].min(), a[0].min(), a[1].max(), a[0].max()) if len(a[0]) else None)
    print('VER arm area', poly(handL, 0.6).sum(), 'sleeveL', sleeveL.sum(), 'left', left.sum())
layers['jackR0'], layers['foreR0'], layers['cuffR0'] = limb(kMaster, sleeveR, handR, OPEN_R, LIP_R, 15)

# As poses 1 e 2 já vêm cortadas das folhas: ver `arm_parts` acima.

# O corpo do mestre já traz pintadas as mãos e as mangas da pose 0. Nas outras poses quem as põe são as peças do
# braço: se ficassem no corpo, viam-se três mãos e uma manga a mais. O ombro fica, porque as três poses o pintam
# quase igual e é por baixo dele que a manga entra.
carried = np.clip(sleeveL + sleeveR + poly(OPEN_L, 0.7) + poly(OPEN_R, 0.7), 0, 1) * step(628, 640, Y)
hands0 = np.clip(cv2.dilate(np.clip(poly(handL, 0.6) + poly(handR, 0.6), 0, 1), np.ones((7, 7))), 0, 1)
layers['body'][..., 3] *= 1 - np.clip(carried + hands0, 0, 1)

# ---------- Medidas ----------

jaws = np.linspace(462, 562, EYE_N)
arm = lambda i: [part(f'foreR{i}', f'foreR{i}', 'forearm', 14, 12, pose=i, right=True),
                 part(f'cuffR{i}', f'cuffR{i}', 'sleeve', 6, 6, pose=i, right=True)]

if __name__ == '__main__' and '--grid' in sys.argv:
    import os
    where = sys.argv[sys.argv.index('--grid') + 1]
    os.makedirs(where, exist_ok=True)
    for name, image in (('mestre', master), ('corpo', body)):
        grid(image, f'{where}/{name}.png')
    sys.exit()

pack('star', layers, loose, {
    'axis': AXIS,
    'parts': [
        part('curtain', 'curtain', 'curtain', 12, 16), part('body', 'body', 'body', 14, 20),
        part('choker', 'choker', 'body', 6, 2),
        part('pendant', 'pendant', 'pendant', 1, 3, hook=[508, 396], swing=0.9),
        part('face', 'face', 'face', 16, 22),
        *[p for p in (features() if not os.environ.get('SEM_OLHOS') else []) if not set(os.environ.get('SEM', '').split(',')) & {p['name']}],
        part('lockL', 'lockL', 'lock', 3, 14, rim=0.5), part('lockR', 'lockR', 'lock', 3, 14, rim=0.5),
        part('cap', 'cap', 'cap', 14, 10),
        part('jackL', 'jackL', 'sleeve', 10, 12, pose=0),
        *(part(f'jackR{i}', f'jackR{i}', 'sleeve', 10, 12, pose=i, right=True) for i in range(3)),
        part('foreL', 'foreL', 'forearm', 14, 8, pose=0), part('cuffL', 'cuffL', 'sleeve', 6, 6, pose=0),
        *arm(0), *arm(1), *arm(2),
    ],
    'head': {'center': [AXIS, 250], 'radius': [122, 152], 'pivot': [AXIS, 340], 'nose': [AXIS, 280], 'neck': [AXIS, 342]},
    'hair': {'depth': [70, 200], 'back': [100, 145, 90, 190], 'drape': [230, 640], 'fall': [210, 690], 'lock': [330, 846],
             'shade': [0.72, 0.66, 0.70, 8]},
    'glow': {'curtain': [200, 170, 200], 'cap': [170, 190, 200, 175], 'body': [150, 215, 690, 640],
             'sleeve': [200, 330, 560, 0.35]},
    'eye': {'upper': columns(UPPER), 'lower': columns(LOWER), 'iris': list(IRIS), 'radius': IRIS_R,
            'reach': [9.5, 11, 5], 'squint': 3.4, 'wide': 14},
    'mouth': points(np.stack([jaws, np.interp(jaws, line[:, 0], line[:, 1])], 1)),
    'jaw': {'gap': 11, 'drop': 7, 'from': [508, 352]},
    'strips': {
        'lash': {'line': points(spline(UPPER, EYE_N)[0]), 'up': 9.0, 'down': 1.2},
        'under': {'line': points(spline(LOWER, EYE_N)[0]), 'up': 1.2, 'down': 3.6},
        'brow': {'line': points(spline(BROW, EYE_N)[0]), 'up': 7, 'down': 7},
        'lipT': {'up': 13, 'down': 1.6}, 'lipB': {'up': 0.8, 'down': 24},
    },
    'strands': {},
    'arms': [
        {'elbow': [200, 740], 'rim': [230, 780], 'wrist': [240, 800], 'pull': [0.92, [60, 200], [690, 850]],
         'near': [210, 520], 'fingers': [60, 300, 830, 1024]},
        # Poses 1 e 2: o braço já está pintado na pose, por isso o cotovelo e o punho são os da peça e não se inventa
        # nada. `hold` é o punho da mão, que acompanha a cabeça quando ela vira.
        {'elbow': list(ELBOW_R), 'rim': [600, 430], 'enter': [0, 0], 'wrist': [600, 396],
         'pull': [0.18, [690, 760], [900, 1000]], 'hold': list(fist1)},
        {'elbow': list(ELBOW_R), 'rim': [812, 430], 'enter': [0, 0], 'wrist': [812, 392],
         'pull': [0.18, [690, 760], [900, 1000]]},
    ],
})
