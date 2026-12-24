"""Constrói o esqueleto da Star: separa as pinturas em camadas, tapa o que estava escondido, arruma tudo num
atlas e escreve as medidas que o motor lê.

    pip install opencv-python-headless numpy
    python scripts/rig-star.py [--qa pasta] [--grid pasta]

Lê docs/arte/fonte/star/*.webp e escreve src/games/guerra/art/star/atlas.webp e rig.json. O que é comum às
personagens está em `figura.py`.

A cara da Star está pintada com a cabeça ligeiramente inclinada (os olhos distavam 20 px em altura). Como as
pálpebras pintadas não podem ser simétricas e o motor assenta os olhos numa linha só, `level` desfaz a inclinação
com um cisalhamento suave que se esvai antes de chegar ao queixo e ao cabelo. As pinturas em
docs/arte/fonte/star/ não são alteradas. Ela é a única das três com o cabelo a fazer a silhueta em todo o lado:
por isso as madeixas da frente são três de cada lado, e não uma.
"""
import figura
from figura import *

AXIS = 492.0
"""Eixo da cara depois de endireitada: o meio dos dois olhos."""
SHEAR = 0.138
"""Quanto se levanta a cara por pixel de distância ao eixo (a inclinação medida na pintura)."""


def load(name):
    return figura.load('star', name)


def flip(points):
    return figura.flip(points, AXIS)


def level(image):
    """Desfaz a inclinação da cara: mexe só dentro da elipse da cara, e cada vez menos até à borda."""
    inside = np.hypot((X - AXIS) / 178, (Y - 292) / 200)
    weight = 1 - step(0.72, 1.18, inside)
    return cv2.remap(image, X, Y - SHEAR * (X - AXIS) * weight, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def solid(image):
    """Recorte do verde só com a personagem: riscos soltos no ar não fazem parte dela."""
    out = key(image)
    _, label, stats, _ = cv2.connectedComponentsWithStats((out[..., 3] > 60).astype(np.uint8))
    out[..., 3] *= cv2.dilate((label == 1 + np.argmax(stats[1:, 4])).astype(np.uint8), np.ones((3, 3)), iterations=2)
    return out


def mix(under, over, mask):
    """Pinta `over` por cima de `under` onde a máscara manda, cor e recorte."""
    m = mask[..., None]
    return under * (1 - m) + over * m


def blob(mask, seed, grow=3):
    """A mancha da máscara onde cai o ponto, engrossada para chegar ao meio da linha preta.

    Se o ponto cair numa linha preta, vai para o pixel mais próximo que seja da mancha."""
    if not mask[seed[1], seed[0]]:
        ys, xs = np.nonzero(mask)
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


def paint(image, mask, color, edge=None):
    """Pinta uma cor chapada dentro da máscara, com contorno escuro opcional."""
    out = mix(image, np.dstack([np.zeros((S, S, 3), np.float32) + color, np.full((S, S), 255, np.float32)]), mask)
    if edge is not None:
        line = np.clip(mask - cv2.erode((mask > 0.5).astype(np.uint8), np.ones((3, 3)), iterations=2).astype(np.float32), 0, 1)
        out = mix(out, np.dstack([np.zeros((S, S, 3), np.float32) + edge, np.full((S, S), 255, np.float32)]), line)
    return out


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


master, body, hair = level(load('mestre')), level(load('corpo-sem-feicoes')), load('cabelo')
chin, palm = load('pose-queixo'), load('pose-mao-aberta')
kMaster, kBody, kChin, kPalm = map(solid, (master, body, chin, palm))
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



if __name__ == '__main__' and '--grid' in sys.argv:
    import os
    where = sys.argv[sys.argv.index('--grid') + 1]
    os.makedirs(where, exist_ok=True)
    for name, image in (('mestre', master), ('corpo', body), ('cabelo', hair)):
        grid(image, f'{where}/{name}.png')
    sys.exit()

def tidy(path, rim, image, **how):
    """Contorno fechado da mão, puxado para a linha e afastado 1,2 px para a levar inteira."""
    p = np.array([*path, *rim], np.float32)
    turn = np.sum(p[:-1, 0] * p[1:, 1] - p[1:, 0] * p[:-1, 1])
    return np.vstack([trace(path, image, out=1.2 if turn > 0 else -1.2, **{'reach': 3, 'stiff': 45, **how}), rim])


def seal(rgba):
    """Fecha a frincha de um ou dois pixels entre a peça e o que se pintou por baixo dela."""
    whole = cv2.morphologyEx(rgba[..., 3], cv2.MORPH_CLOSE, np.ones((5, 5)))
    return np.dstack([bleed(rgba)[..., :3], np.maximum(rgba[..., 3], whole)])


def limb(rgba, sleeve, hand, opening, lip, under, behind=None):
    """Devolve manga, antebraço e boca da manga.

    `sleeve`: máscara da manga. `hand`: contorno do antebraço com a mão. `opening`: o vão da manga, que leva forro até
    onde a mão o tapava. `lip`: a tira da frente da manga, que volta a passar por cima do braço. `under`: pixels de
    braço escondidos por baixo dela. `behind`: manga pintada de novo atrás do braço, para quando ele chega ou sai."""
    arm = poly(hand, 0.6)
    # No cimo do ombro o cabelo de trás espreita: ali vale o contorno do corpo sem cabelo.
    cloth = cut(rgba, sleeve * np.where(Y < 516, kBody[..., 3] / 255, 1))
    inside = poly(opening, 0.7)
    # Sem o braço, o pano continua um pouco por baixo dele; dentro do vão há forro, com contorno.
    cloth[..., 3] *= 1 - np.clip(cv2.dilate(arm, np.ones((3, 3))), 0, 1)
    # Riscos soltos do contorno do braço que ficaram do lado de fora.
    _, label, stats, _ = cv2.connectedComponentsWithStats((cloth[..., 3] > 30).astype(np.uint8))
    cloth[..., 3] *= cv2.dilate((stats[:, 4] > 400).astype(np.uint8)[label] * (label > 0).astype(np.uint8), np.ones((3, 3)))
    cloth = seal(tuck(cloth, hand, 8, 4) if behind is None else mix(behind, cloth, cloth[..., 3] / 255))
    cloth[..., 3] *= np.clip(sleeve + inside, 0, 1)
    rim = inside * (1 - poly(shrink(opening, 2), 0.7))
    # Por baixo da boca da manga o forro continua mais dois pixels: com as duas bordas no mesmo sítio via-se o fundo.
    beyond = np.clip(cv2.dilate(inside, np.ones((5, 5))) * poly(lip, 0) - inside, 0, 1)
    rim = np.clip(rim + beyond, 0, 1)
    lining = np.dstack([LINING * (1 - rim[..., None]) + INK * rim[..., None], np.full((S, S), 255, np.float32)])
    cloth = mix(cloth, lining, np.clip(inside + beyond, 0, 1) * np.clip(cv2.dilate(arm, np.ones((3, 3)), iterations=4), 0, 1))
    fore = seal(tuck(cut(rgba, arm), shrink(lip, 2), under, 4))
    if under < 8:
        # O braço levantado roda e descobre o que tinha escondido: um pixel de contorno e depois forro, nunca pele.
        ink = np.clip(cv2.dilate(arm, np.ones((3, 3))), 0, 1)[..., None]
        skin = arm[..., None]
        fore[..., :3] = fore[..., :3] * skin + (INK * ink + LINING * (1 - ink)) * (1 - skin)
    return cloth, fore, cut(rgba, poly(lip, 0.7))


def shrink(path, by):
    """O mesmo polígono, encolhido `by` pixels."""
    m = np.zeros((S, S), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(path)).astype(np.int32)], 1)
    m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=by)
    found, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(found, key=cv2.contourArea)[:, 0].astype(np.float32) if found else np.array(path)


# ---------- Olhos ----------
# Medidos no olho esquerdo do mestre já endireitado; o direito é o espelho.
UPPER = [(389, 275), (396, 266), (405, 261), (416, 259), (427, 260), (437, 263), (444, 267), (451, 272)]
LOWER = [(389, 275), (396, 288), (405, 296), (416, 301), (427, 302), (437, 300), (444, 295), (451, 272)]
IRIS, IRIS_R = (421, 278), 18.6
BROW = [(404, 244), (415, 239), (430, 236), (445, 236), (458, 240), (466, 244)]
CREASE = [(395, 264), (405, 258), (420, 255), (435, 257), (445, 261), (450, 266)]
BLUE, DEEP, GLOW = (np.array(c, np.float32) for c in ([196, 122, 40], [120, 66, 18], [230, 176, 86]))

# ---------- Cabeça ----------

# O queixo, medido no mestre: abaixo desta linha começa o pescoço.
JAW = [(372, 300), (378, 336), (390, 368), (408, 390), (432, 400), (462, 403), (492, 403), (524, 400), (552, 391),
       (578, 376), (598, 352), (610, 322), (614, 300)]
jaw = drawn['jaw'] = trace(JAW, reach=4, out=-1.8)
skull = [(614, 300), (648, 288), (648, 120), (336, 120), (336, 288), (372, 300)]
# A cara é a do mestre, com o sombreado e as sardas dele: a folha sem feições é mais clara 30 a 60 níveis e,
# colada em retângulos, deixava uma faixa lisa na testa e costuras à vista. Só se apaga o que o motor anima.
MOUTH = [(459, 370), (470, 372), (482, 372), (494, 371), (506, 370), (518, 370), (530, 369), (541, 367), (553, 363)]
line, _ = spline(MOUTH, 200)
face = kMaster.copy()
skin = cv2.GaussianBlur(body[..., :3], (0, 0), 7)
erase = np.zeros((S, S), np.float32)


def gone(mask, feather=2.0):
    """Troca a pintura por pele lisa, para o motor poder pôr lá uma peça sua sem ficarem duas."""
    global erase
    erase = np.maximum(erase, mask)


# O globo dos olhos sai, a linha da pálpebra fica: é ela que dá o desenho do olho.
for right in (False, True):
    eye = np.array([*UPPER, *LOWER[::-1]], np.float32)
    gone(poly(side_of(eye, right), 3.0), 1.4)
# A sobrancelha sai: a peça do motor move-se, e a pintada ficava para trás a fazer uma segunda.
for right in (False, True):
    gone(poly(side_of([(396, 246), (430, 234), (466, 246), (466, 254), (430, 243), (396, 254)], right), 9.0), 2.6)
# A boca também: as peças dos lábios põem-se por cima do que lá estava.
gone(poly([(450, 356), (556, 350), (560, 372), (548, 392), (492, 400), (452, 390), (446, 370)], 6.0), 3.0)
face[..., :3] = face[..., :3] * (1 - erase[..., None]) + skin * erase[..., None]
face = cut(face, poly(np.vstack([jaw, skull]), 0.7))
layers['face'] = face

# ---------- Corpo ----------

torso = kBody.copy()
throat = [(452, 388), (532, 388), (542, 408), (492, 432), (442, 408)]
# O queixo do mestre está pintado no pescoço, com a linha: levantada a cabeça, viam-se dois queixos.
chinned = cv2.GaussianBlur(cv2.dilate(poly(np.vstack([jaw, [(582, 292), (406, 292)]]), 0), np.ones((9, 9))), (0, 0), 0.8)
neck = poly(throat, 0.8) * np.maximum(1 - step(392, 400, Y), chinned)
shade = np.median(body[400:406, 466:474].reshape(-1, 3), axis=0)
# Só a cabeça sai do corpo: os ombros dela são mais altos do que o queixo, e uma linha direita cortava-os.
torso[..., 3] *= 1 - poly(np.vstack([jaw, [(648, 100), (336, 100)]]), 0.4)
torso = np.dstack([torso[..., :3] * (1 - neck[..., None]) + shade * neck[..., None], np.maximum(torso[..., 3], 255 * neck)])

# ---------- Braços ----------
# As mãos: o contorno vem da pele, puxado para o meio da linha preta. Só o mestre tem a esquerda.

def hand_of(image, seed, grow=4):
    """A mão (e o punho) numa das pinturas: mancha de pele com o ponto dentro, puxada ao traço."""
    b, g, r = image[..., 0], image[..., 1], image[..., 2]
    skin = ((r > 170) & (r - b > 50) & (g > 120) & (r > g)).astype(np.float32)
    patch = blob(skin, seed, grow)
    path = rim_of(patch)
    return trace([tuple(p) for p in path[::4]], image, reach=3, stiff=40, out=0.6), patch


handL, patchL = hand_of(master, (150, 900))
handR, patchR = hand_of(master, (860, 900))
hand1, patch1 = hand_of(chin, (602, 416))
hand2, patch2 = hand_of(palm, (860, 371))
drawn.update(handL=handL, handR=handR, hand1=hand1, hand2=hand2)

layers['body'] = torso

# ---------- Cabelo ----------
# A cortina de trás: o cabelo solto da folha, encaixado no cimo da cabeça e escurecido por dentro.
WIG = (492, 240)
dark = np.median(hair[300:420, 585:600].reshape(-1, 3), axis=0)
scaled = cv2.warpAffine(hair, np.float32([[1.12, 0, -60], [0, 1.12, -34]]), (S, S), borderValue=(0, 0, 0))
curtain = solid(scaled)
curtain[..., 3] *= (Y > 120) * (np.abs(X - AXIS) < 250) * (1 - step(660, 730, Y))
hole = poly([(400, 130), (584, 130), (596, 300), (588, 440), (492, 470), (398, 440), (390, 300)], 2.4)[..., None]
curtain[..., :3] = curtain[..., :3] * (1 - hole * 0.9) + dark * hole * 0.9
layers['curtain'] = curtain


def lids(right):
    """Pálpebra já fechada por baixo: pele, vinco, sombra. O que é daqui não se mexe."""
    f = lambda path: side_of(path, right)
    area = [(384, 250), (404, 246), (426, 244), (448, 248), (458, 264), (456, 288), (444, 304), (416, 308), (396, 302), (386, 282)]
    base = master[..., :3].copy()
    fold = poly(f([(398, 262), *CREASE, (452, 270), (440, 264), (420, 260)]), 0.9)[..., None]
    base = base * (1 - fold * 0.5) + np.array([126, 158, 206], np.float32) * fold * 0.5
    shut = poly(f([*UPPER, *LOWER[::-1]]), 1.2)[..., None]
    base = base * (1 - shut * 0.5) + np.array([148, 178, 226], np.float32) * shut * 0.5
    ink = stroke(CREASE, [0.6, 1.6, 1.8, 1.6, 1.2, 0.4], right) * 0.9
    base = base * (1 - ink[..., None]) + INK * ink[..., None]
    return np.dstack([base, 255 * np.maximum(poly(f(area), 1.6), ink)])


layers['lidL'], layers['lidR'] = lids(False), lids(True)

for name, right in (('L', False), ('R', True)):
    s = alongside(kMaster, side_of(UPPER, right), EYE_N, 8.5, 1.2, (30, 64))
    fine, _ = spline(UPPER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / 2 - 8.5
    tall = fine[:, 1] - np.interp(fine[:, 0], *zip(*LOWER))
    s[..., :3] = INK
    s[..., 3] = 255 * step(-0.6, 0.6, v + tall[None] * 0.55) * (1 - step(0.3, 1.1, v))
    loose[f'lash{name}'] = s
    s = alongside(kMaster, side_of(LOWER, right), EYE_N, 1.2, 3.6, (30, 64))
    fine, _ = spline(LOWER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / 2 - 1.2
    thick = np.interp(fine[:, 0], [389, 396, 405, 416, 430, 442, 451], [1.6, 2.6, 2, 1.2, 1.1, 0.7, 0.2])[None]
    s[..., :3] = INK
    s[..., 3] = 255 * step(-1.1, -0.2, v) * (1 - step(thick - 0.5, thick + 0.7, v))
    loose[f'under{name}'] = s
    u = np.linspace(0, 1, 140)[None]
    v = np.arange(28)[:, None] / 2 - 7
    half = np.interp(u, [0, 0.12, 0.3, 0.7, 0.94, 1], [0.5, 1.1, 2.2, 3.4, 3.6, 0.6])
    ink = 1 - step(half - 0.5, half + 0.5, np.abs(v))
    core = 1 - step(half - 2.1, half - 1.2, np.abs(v))
    loose[f'brow{name}'] = np.dstack([INK + (np.array([40, 60, 96]) - INK) * core[..., None], 255 * ink])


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


loose['iris'], loose['white'], loose['spark'] = disc(112, iris), white((250, 246, 244), 14), disc(112, spark)

loose['lipT'], loose['lipB'] = (lip(kMaster, line, 456, 556, up, down, (172, 194)) for up, down in ((9, 1.4), (0.6, 17)))
loose['cave'], loose['clench'] = disc(128, inside(False)), disc(128, inside(True))


# ---------- Gorro e madeixas ----------

b, g, r = master[..., 0], master[..., 1], master[..., 2]
blonde = ((r > 170) & (g - b > 70)).astype(np.float32)
navy = ((b > 50) & (b - r > 25) & (b > g)).astype(np.float32)
hat = np.clip(blob(blonde, (320, 420), 5) + blob(navy, (340, 60), 4), 0, 1)
solidart = (kMaster[..., 3] > 40).astype(np.float32)

# A linha por onde o cabelo acaba por cima da testa: mais alta ao meio, mais baixa nas fontes.
HEM = [(300, 372), (318, 300), (338, 252), (368, 220), (404, 202), (444, 186), (492, 180), (540, 186), (578, 200),
       (612, 220), (640, 252), (662, 300), (678, 372)]
above = poly([*HEM, (760, 0), (224, 0)], 0.7)
below = 1 - above
# O gorro cobre o alto da cabeça: o navy chapado e o cabelo que sai debaixo dele.
capMask = np.clip(cv2.morphologyEx(above * solidart, cv2.MORPH_CLOSE, np.ones((9, 9))), 0, 1)
cap = cut(kMaster, capMask)
# Por baixo do gorro a cor continua: rodada a cabeça, não se vê o verde.
# O que a chave do verde comeu por dentro do gorro (um brilho, um fio de cabelo) fecha-se, mas só por dentro:
# alargar a opacidade para fora punha uma fita de pele sólida a sair do boné, que ao rodar a cabeça passava
# pela testa como uma faixa clara. Era esse o defeito.
solidcap = cv2.morphologyEx((cap[..., 3] > 40).astype(np.float32), cv2.MORPH_CLOSE, np.ones((15, 15)))
cap[..., 3] = np.maximum(cap[..., 3], 255 * np.clip(solidcap * capMask, 0, 1))
# Por baixo do gorro a cor continua: pinta-se navy no que está transparente e fica como reserva do filtro.
backing = np.array([90, 46, 16], np.float32)
under = cv2.GaussianBlur(cv2.dilate(capMask, np.ones((3, 3)), iterations=6), (0, 0), 6)
cap[..., :3] = cap[..., :3] + backing * (1 - cap[..., 3:] / 255) * under[..., None]
layers['cap'] = cap

# As madeixas: os caracóis que caem à frente dos ombros, de cada lado da cara.
for side, seed, box in (('L', (300, 460), (150, 300, 440, 720)), ('R', (700, 430), (560, 300, 860, 700))):
    x0, y0, x1, y1 = box
    lockMask = np.clip(cv2.morphologyEx(blob(blonde, seed, 6), cv2.MORPH_CLOSE, np.ones((11, 11))), 0, 1)
    lockMask *= below * solidart
    lockMask *= poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 0)
    layers[f'lock{side}'] = cut(kMaster, lockMask)
    drawn[f'lock{side}'] = rim_of(lockMask, 3)

# ---------- Gargantilha, pendente e brincos ----------

CHOKER = [(436, 404), (470, 398), (492, 428), (514, 398), (548, 404), (558, 442), (520, 454), (492, 472), (462, 454), (426, 442)]
choker = cut(kMaster, poly(CHOKER, 0.7))
layers['choker'] = choker
STAR = [(492, 452), (500, 472), (522, 474), (505, 488), (511, 512), (492, 500), (473, 512), (479, 488), (462, 474), (484, 472)]
pendant = cut(kMaster, poly(STAR, 0.6))
layers['pendant'] = pendant


# ---------- Mangas ----------
# Cada pose tem três peças: a manga com o forro, o antebraço com a mão, e a boca da manga outra vez por cima.

RIM_L = [(66, 806), (92, 790), (124, 782), (158, 779), (192, 783), (214, 792)]
RIM_R = [(806, 786), (836, 768), (872, 757), (908, 758), (938, 770), (952, 786)]
RIM_1 = [(566, 528), (588, 546), (614, 556), (640, 556), (662, 546), (674, 528)]
RIM_2 = [(792, 508), (818, 520), (848, 524), (878, 518), (898, 504)]
LIP_L = [(66, 806), (92, 790), (124, 782), (158, 779), (192, 783), (214, 792), (210, 806), (176, 799), (140, 796), (104, 802), (72, 814)]
LIP_R = [(806, 786), (836, 768), (872, 757), (908, 758), (938, 770), (952, 786), (946, 800), (910, 788), (872, 785), (836, 792), (812, 800)]
LIP_1 = [(566, 528), (588, 546), (614, 556), (640, 556), (662, 546), (674, 528), (668, 514), (638, 532), (612, 533), (588, 520)]
LIP_2 = [(792, 508), (818, 520), (848, 524), (878, 518), (898, 504), (892, 490), (866, 502), (844, 504), (818, 494)]
OPEN_L = [(66, 806), (92, 790), (124, 782), (158, 779), (192, 783), (214, 792), (208, 768), (176, 760), (140, 760), (100, 770), (72, 788)]
OPEN_R = [(806, 786), (836, 768), (872, 757), (908, 758), (938, 770), (952, 786), (946, 760), (910, 742), (872, 738), (836, 750), (812, 766)]
OPEN_1 = [(566, 528), (588, 546), (614, 556), (640, 556), (662, 546), (674, 528), (666, 512), (636, 520), (608, 520), (584, 510)]
OPEN_2 = [(792, 508), (818, 520), (848, 524), (878, 518), (898, 504), (890, 486), (864, 494), (842, 492), (816, 486)]

LINING = np.array([34, 20, 62], np.float32)
SEAM = [(712, 392), (712, 560), (720, 660), (724, 1040)]
outer = lambda seam: poly([*seam, (1040, 1040), (1040, 300)], 0.7)
r = lambda path: [tuple(p) for p in path]
rimL, rimR = trace(RIM_L, reach=3), trace(RIM_R, reach=3)
rim1, rim2 = trace(RIM_1, chin, reach=3), trace(RIM_2, palm, reach=3)
mouth1 = trace(LIP_1[1:], chin, reach=3, out=-1.2)
right = outer(SEAM)
left = np.maximum(outer(SEAM)[:, ::-1].copy(), 0)
left = cv2.warpAffine(left, np.float32([[1, 0, 2 * AXIS - (S - 1)], [0, 1, 0]]), (S, S), borderValue=0)
left, right = np.maximum(left, poly(LIP_L, 0.7)), np.maximum(right, poly(LIP_R, 0.7))
layers['jackL'], layers['foreL'], layers['cuffL'] = limb(kMaster, left, handL, OPEN_L, LIP_L, 15)
layers['jackR0'], layers['foreR0'], layers['cuffR0'] = limb(kMaster, right, handR, OPEN_R, LIP_R, 15)
one = poly([(700, 392), (700, 600), (712, 606), *r(mouth1), *LIP_1[1:], (676, 620), (676, 1040), (1040, 1040), (1040, 300)], 0.7)
layers['jackR1'], layers['foreR1'], layers['cuffR1'] = limb(kChin, one, hand1, OPEN_1, LIP_1, 3)
two = poly([*SEAM[:3], (724, 640), *r(rim2), (900, 470), (1040, 470), (1040, 300)], 0.7)
layers['jackR2'], layers['foreR2'], layers['cuffR2'] = limb(kPalm, np.maximum(two, poly(LIP_2, 0.7)), hand2, OPEN_2, LIP_2, 3)

# ---------- Medidas ----------

jaws = np.linspace(456, 556, EYE_N)
arm = lambda i: [part(f'foreR{i}', f'foreR{i}', 'forearm', 14, 12, pose=i, right=True), part(f'cuffR{i}', f'cuffR{i}', 'sleeve', 6, 6, pose=i, right=True)]

pack('star', layers, loose, {
    'axis': AXIS,
    'parts': [
        part('curtain', 'curtain', 'curtain', 12, 16), part('body', 'body', 'body', 14, 20),
        part('choker', 'choker', 'body', 6, 2), part('pendant', 'pendant', 'pendant', 1, 3, hook=[492, 452], swing=0.9),
        part('face', 'face', 'face', 16, 22), *features(),
        part('lockL', 'lockL', 'lock', 3, 14, rim=0.5), part('lockR', 'lockR', 'lock', 3, 14, rim=0.5),
        part('cap', 'cap', 'cap', 14, 10),
        part('jackL', 'jackL', 'sleeve', 10, 12, pose=0), *(part(f'jackR{i}', f'jackR{i}', 'sleeve', 10, 12, pose=i, right=True) for i in range(3)),
        part('foreL', 'foreL', 'forearm', 14, 8, pose=0), part('cuffL', 'cuffL', 'sleeve', 6, 6, pose=0), *arm(0), *arm(1), *arm(2),
    ],
    'head': {'center': [AXIS, 288], 'radius': [126, 170], 'pivot': [AXIS, 420], 'nose': [492, 330], 'neck': [492, 396]},
    'hair': {'depth': [70, 200], 'back': [100, 145, 90, 190], 'drape': [230, 640], 'fall': [210, 690], 'lock': [330, 846], 'shade': [0.72, 0.66, 0.70, 8]},
    'glow': {'curtain': [200, 170, 200], 'cap': [170, 190, 200, 175], 'body': [150, 215, 690, 640], 'sleeve': [200, 330, 560, 0.35]},
    'eye': {'upper': columns(UPPER), 'lower': columns(LOWER), 'iris': list(IRIS), 'radius': IRIS_R, 'reach': [9.5, 11, 5], 'squint': 3.4, 'wide': 14},
    'mouth': points(np.stack([jaws, np.interp(jaws, line[:, 0], line[:, 1])], 1)),
    'jaw': {'gap': 11, 'drop': 7, 'from': [380, 416]},
    'strips': {
        'lash': {'line': points(spline(UPPER, EYE_N)[0]), 'up': 8.5, 'down': 1.2},
        'under': {'line': points(spline(LOWER, EYE_N)[0]), 'up': 1.2, 'down': 3.6},
        'brow': {'line': points(spline(BROW, EYE_N)[0]), 'up': 7, 'down': 7},
        'lipT': {'up': 9, 'down': 1.4}, 'lipB': {'up': 0.6, 'down': 17},
    },
    'strands': {},
    'arms': [
        {'elbow': [120, 780], 'rim': [150, 800], 'wrist': [205, 830], 'pull': [0.92, [60, 200], [690, 850]], 'near': [200, 460], 'fingers': [60, 300, 830, 1000]},
        {'elbow': [740, 860], 'rim': [640, 520], 'enter': [-0.6, 0], 'wrist': [600, 440], 'pull': [0.3, [720, 780], [930, 790], [620, 680]], 'hold': [512, 402]},
        {'elbow': [860, 880], 'rim': [846, 470], 'enter': [0.85, 0], 'wrist': [852, 470], 'pull': [0.3, [700, 790], [930, 790], [700, 760]]},
    ],
})
