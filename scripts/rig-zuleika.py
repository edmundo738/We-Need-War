"""Constrói o esqueleto da Zuleika: separa as pinturas em camadas, tapa o que estava escondido, arruma tudo num
atlas e escreve as medidas que o motor lê.

    pip install opencv-python-headless numpy
    python scripts/rig-zuleika.py [--qa pasta]

Lê docs/arte/fonte/zuleika/*.webp, todas na mesma tela de 1024 px e alinhadas ao mestre. Escreve
src/games/guerra/art/zuleika/atlas.webp e rig.json. Com --qa grava também as folhas de verificação.
"Esquerda" (L) é sempre a esquerda de quem vê.
"""
import json, os, sys
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = f'{ROOT}/docs/arte/fonte/zuleika'
OUT = f'{ROOT}/src/games/guerra/art/zuleika'
S = 1024
AXIS = 512.6
Y, X = np.mgrid[0:S, 0:S].astype(np.float32)


# ---------- Utilidades ----------

def load(name):
    img = cv2.imread(f'{SRC}/{name}.webp', cv2.IMREAD_COLOR)
    assert img is not None and img.shape[:2] == (S, S), name
    return img.astype(np.float32)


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


def flip(points):
    return [(2 * AXIS - x, y) for x, y in points]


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


# ---------- Pinturas ----------

master, body, hair = load('mestre'), load('corpo-sem-feicoes'), load('cabelo')
chin, point = load('pose-queixo'), load('pose-aponta')
kMaster, kBody, kHair, kChin, kPoint = map(key, (master, body, hair, chin, point))
layers = {}   # nome -> BGRA na tela do mestre

# --- Rosto e pescoço: o contorno do maxilar separa-os.
jaw = []
for x in range(452, 575):
    lo, hi = 372, 424
    col = lum(body)[lo:hi, x]
    if abs(x - AXIS) > 56:
        jaw.append((x, 390))
        continue
    guess = 414 - ((x - AXIS) / 56) ** 2 * 27
    near = [y for y in range(lo, hi) if abs(y - guess) < 9]
    y = min(near, key=lambda y: col[y - lo] + abs(y - guess) * 1.5)
    jaw.append((x, y))
jaw = np.array(jaw, np.float32)
jaw[:, 1] = cv2.GaussianBlur(jaw[:, 1:2], (1, 9), 0).ravel()
below = [(float(x), float(y) + 2.6) for x, y in jaw if abs(x - AXIS) <= 57]
faceArea = poly([(380, 40), (650, 40), (650, 372), (590, 384), *reversed(below), (436, 384), (375, 372)])
earL = [(360, 236), (401, 236), (401.5, 262), (404, 284), (409, 304), (415, 324), (420, 344), (396, 344), (366, 300)]
earMask = poly(earL) + poly(flip(earL))
# O corpo sem feições saiu mais claro e com outro nariz: acerta-se o tom pelo mestre e traz-se o nariz dele.
cheeks = ((Y > 300) & (Y < 340) & (np.abs(np.abs(X - AXIS) - 55) < 18)) | ((Y > 175) & (Y < 215) & (np.abs(X - AXIS) < 34))
gain = master[cheeks].mean(0) / body[cheeks].mean(0)
tuned = kBody.copy()
tuned[..., :3] *= gain
muzzle = 1 - step(0.72, 1.0, np.hypot((X - 512) / 34, (Y - 309) / 41))
tuned[..., :3] = tuned[..., :3] * (1 - muzzle[..., None]) + master * muzzle[..., None]
head = cut(tuned, faceArea)
# A pele entre a orelha e a face só aparece quando ela vira. Fica à sombra das tranças, no mesmo tom nas duas
# peças, para não se notar onde uma acaba e a outra começa.
D = np.abs(X - AXIS)
dusk = master[cheeks].mean(0) * 0.6
edge = (step(90, 101, D) * (1 - step(322, 344, Y)))[..., None]
head[..., :3] = head[..., :3] * (1 - edge) + dusk * edge
# Raiz do cabelo na têmpora: escura até à orelha, igual nas duas peças.
root = (step(93, 97, D) * (1 - step(236, 262, Y)))[..., None]
soot = np.array([24, 24, 26], np.float32)
head[..., :3] = head[..., :3] * (1 - root) + soot * root
layers['face'] = cut(head, 1 - np.clip(earMask, 0, 1))
gap = [(396, 246), (404, 240), (416, 244), (428, 256), (436, 276), (433, 312), (422, 328), (411, 344), (396, 344)]
patch = [(399, 236), (440, 236), (440, 344), (420, 344), (415, 324), (409, 304), (404, 284), (401.5, 262)]
behind = np.maximum(poly(patch, 0.8), poly(flip(patch), 0.8))[..., None]
ears = tuned.copy()
ears[..., :3] = ears[..., :3] * (1 - behind) + (dusk * (1 - root) + soot * root) * behind
layers['earL'] = cut(ears, np.maximum(poly(earL), poly(gap)) * (X < 440))
layers['earR'] = cut(ears, np.maximum(poly(flip(earL)), poly(flip(gap))) * (X > 585))

# --- Corpo: pescoço prolongado por trás do queixo, braços até onde o casaco os tapa.
torso = kBody.copy()
throat = [(457, 330), (568, 330), (568, 412), (556, 416), (512.6, 421), (470, 416), (457, 412)]
neck = poly(throat, 0.8)
shade = np.median(body[402:410, 470:476].reshape(-1, 3), axis=0)
torso[..., 3] *= 1 - step(384, 380, Y)
torso = np.dstack([torso[..., :3] * (1 - neck[..., None]) + shade * neck[..., None], np.maximum(torso[..., 3], 255 * neck)])
line = np.zeros((S, S), np.float32)
for x in (457.5, 567.5):
    line = np.maximum(line, np.exp(-((X - x) / 1.8) ** 2) * (Y > 330) * (Y < 412))
torso[..., :3] *= (1 - line)[..., None]
torso[..., 3] = np.maximum(torso[..., 3], line * 255)
# Ombros e braços do mestre, que enchem a gola do casaco; os do corpo sem feições são mais estreitos.
shoulder = [(372, 505), (330, 494), (300, 500), (268, 520), (246, 548), (228, 574), (214, 604), (206, 622), (232, 650), (262, 682), (290, 716), (316, 664), (333, 640), (352, 566)]
bare = np.maximum(poly(shoulder, 1.2), poly(flip(shoulder), 1.2))[..., None]
torso = np.dstack([torso[..., :3] * (1 - bare) + kMaster[..., :3] * bare, torso[..., 3:]])
outside = (Y > 470) & (Y < 700) & (np.abs(X - AXIS) > 160 + 32 * step(590, 650, Y))
torso[..., 3] = np.where(outside, np.minimum(kMaster[..., 3], np.maximum(bare[..., 0] * 255, torso[..., 3] * (Y < 520))), torso[..., 3])
torso[..., 3] = np.maximum(torso[..., 3], kMaster[..., 3] * bare[..., 0])
arms = poly([(150, 760), (322, 740), (330, 1024), (100, 1024)], 10) + poly(flip([(150, 760), (322, 740), (330, 1024), (100, 1024)]), 10)
inner = poly([(334, 700), (691, 700), (720, 1040), (310, 1040)], 0)
torso[..., 3] *= 1 - np.clip(arms, 0, 1) * (1 - inner)
layers['body'] = torso

# --- Braços. Cada pose tem três peças: casaco, antebraço com a mão, e o punho da manga outra vez por cima,
# para o antebraço rodar enfiado na manga sem se ver o corte. A pose 0 serve os dois lados, espelhada.
lapel = [(0, 540), (176, 540), (233, 578), (227, 592), (210, 621), (234, 646), (262, 678), (288, 717), (321, 656),
         (331, 686), (324, 706), (323, 735), (331, 768), (351, 803), (360, 840), (370, 890), (371, 901)]
RIM0 = [(178, 952.4), (168, 951.4), (153, 949.5), (144, 944), (138.5, 930), (137.5, 915), (139, 902), (143, 890), (150, 879), (160, 869), (170, 862), (182, 857), (194, 855), (203, 857), (213, 862), (222, 867)]
CUFF0 = RIM0 + [(214, 853), (205, 845), (190, 835), (178, 826), (160, 822), (140, 827), (120, 837), (104, 851), (93, 871), (87, 890), (86, 905), (88, 925), (95, 944), (103, 951), (125, 957), (145, 964), (158, 963.5), (168, 960), (175, 955.5)]
HAND0 = [(374, 903), (398, 904.8), (405, 908), (416, 913.6), (430, 921.8), (442, 928), (452, 933.4), (470, 946), (490, 967), (501, 986), (505, 1000), (505, 1040), (183, 1040)]
FORE0 = RIM0 + [(222, 866.8), (238, 875.4), (242, 876.6), (250, 875.1), (260, 875.8), (274, 880.8), (288, 884), (296, 887.6), (302, 893.8), (318, 898.3), (341, 900.8), (360, 902.2), *HAND0]
RIM1 = [(826, 686), (818, 694), (808, 702), (795, 710), (780, 716), (765, 721), (750, 723), (735, 724), (722, 722)]
CUFF1 = RIM1 + [(718, 709), (711, 715), (707, 722), (707, 732), (710, 745), (714, 760), (717, 778), (721, 793), (730, 800), (745, 804.5), (765, 805.5), (785, 802.5), (805, 797.5),
                (822, 789.5), (838, 778.5), (849, 769), (859, 758), (864, 748), (862, 738), (854, 722), (846, 700), (841, 687), (836, 677), (828, 673), (821, 675)]
FORE1 = [(541, 402), (546, 392), (550, 387), (560, 383.5), (580, 378.5), (598, 374.5), (608, 369.5), (616, 366.5), (628, 367), (635, 372), (646, 383), (661, 398),
         (681, 418), (702, 440), (729, 466), (739, 484), (743, 493), (750, 493), (758, 505), (774, 553), (769, 561), (782, 590), (797, 625), (812, 658), (820, 675), *RIM1,
         (717, 705), (713, 680), (710, 660), (705, 625), (700, 588), (693, 586), (687, 572), (671, 527), (673, 518), (667, 511), (640, 508), (628, 504.5), (610, 494.5),
         (597, 485), (595, 493), (590, 497), (583, 494), (570, 480.5), (556.5, 468), (550, 477), (545, 483), (540, 482), (537.5, 468), (536.5, 451), (526, 444),
         (516, 435), (513, 428), (518, 421.5), (530, 419), (536.5, 419.5), (537.5, 410)]
RIM2 = [(930, 742), (926, 747), (918, 753), (905, 759), (890, 765), (875, 768), (860, 768), (845, 765), (835, 760), (830, 754)]
CUFF2 = RIM2 + [(826, 741), (820, 745), (816.5, 752), (816.5, 762), (820, 778), (822.5, 800), (825, 816), (833, 826), (850, 835), (868, 841), (885, 843), (905, 841), (925, 834),
                (941, 822.5), (953, 809), (961, 792), (960, 782), (955, 768), (949, 748), (946, 735), (941, 723), (932, 717), (925, 715)]
FORE2 = [(794, 560), (796, 590), (802, 612), (805, 628), (812, 634), (817, 655), (820, 680), (822, 700), (825, 735), *reversed(RIM2), (931, 735), (925, 719), (918, 704),
         (980, 640), (980, 300), (770, 300), (770, 520)]


def side(rgba, area, seam):
    """Recorta um lado do casaco. `seam` é a parte da fronteira que leva a linha de contorno consigo."""
    m = poly(area)
    grown = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    out = cut(rgba, np.where(seam, grown, m))
    count, label, stats, _ = cv2.connectedComponentsWithStats((out[..., 3] > 60).astype(np.uint8))
    out[..., 3] *= cv2.dilate((label == 1 + np.argmax(stats[1:, 4])).astype(np.uint8), np.ones((3, 3)), iterations=2)
    return out


def hem(rgba, x0, x1, last=911):
    """A aba do casaco acaba na linha da mesa ou na mão que a tapa: prolonga-a para baixo do tampo."""
    for x in range(x0, x1):
        solid = np.where(rgba[840:last, x, 3] > 200)[0]
        if len(solid) == 0:
            continue
        y0 = 840 + solid[-1] - 7
        color = rgba[y0 - 5:y0, x, :3].mean(0)
        rgba[y0:, x, :3] = color * np.linspace(1, 0.4, S - y0)[:, None]
        rgba[y0:, x, 3] = 255
    return rgba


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


def ruler(rgba):
    """A linha da mesa que o desenho traz não faz parte da personagem: apaga-a onde não há nada por cima nem por baixo."""
    a = rgba[..., 3]
    lone = (np.roll(a, 8, 0) < 90) & (np.roll(a, -8, 0) < 90) & (Y > 911) & (Y < 929)
    rgba[..., 3] = np.where(lone, 0, a)
    return rgba


def arm(rgba, area, seam, fore, cuff, hems):
    hand = poly(fore, 0.7)
    jacket = side(rgba, area, seam)
    jacket[..., 3] *= 1 - poly(fore, 0)
    jacket = hem(ruler(jacket), *hems)
    return tuck(jacket, fore, 9), tuck(cut(rgba, hand), cuff, 13), cut(rgba, poly(cuff, 0.7))


r = flip(lapel)
near = (Y < 892) & (X > 205)
parts = [
    arm(kMaster, lapel + [(371, 1040), (0, 1040)], near, FORE0, CUFF0, (262, 369, 899)),
    arm(kChin, [(797, 586), (830, 578), (1024, 560), (1024, 1040), (640, 1040), *[(x, y) for x, y in reversed(r) if y > 610]], (Y > 640) & (X < 800), FORE1, CUFF1, (648, 722)),
    arm(kPoint, [(797, 586), (830, 578), (1024, 560), (1024, 1040), (640, 1040), *[(x, y) for x, y in reversed(r) if y > 610]], (Y > 640) & (X < 800), FORE2, CUFF2, (648, 764)),
]
for pose, (jacket, fore, cuff) in enumerate(parts):
    if pose == 0:
        # Esta mão levanta-se da mesa: a parte enfiada na manga leva o contorno do braço, para não espreitar.
        low = 952.8 + (X - 184) * 0.04
        above = (X > 198) & (X < 222) & (Y < 855.5 + (X - 195) * 0.42)
        fore[..., 3] = np.where((X < 186) & (Y > low) | above, 0, fore[..., 3])
        rim = (X < 186) & (Y > low - 2.2) & (Y <= low)
        fore[..., :3] *= np.where(rim, 0.05, 1)[..., None]
    layers[f'jack{pose}'], layers[f'fore{pose}'], layers[f'cuff{pose}'] = jacket, fore, cuff

# --- Cabelo: capa da frente, cortina de trás e tranças soltas endireitadas.
skin = (master[..., 2] > 78) & (master[..., 2] > master[..., 0] * 1.25) & (Y > 100) & (Y < 330)
skin &= (np.abs(X - 512) > 9) | (Y > 152)
_, label = cv2.connectedComponents(skin.astype(np.uint8), connectivity=4)
forehead = (label == label[205, 512]).astype(np.float32)
forehead = cv2.morphologyEx(forehead, cv2.MORPH_CLOSE, np.ones((5, 5)))
forehead = cv2.GaussianBlur(forehead, (0, 0), 0.9)
cap = cut(kMaster, np.clip(1.25 * (1 - forehead) - 0.12, 0, 1) * (1 - step(212, 236, Y)))
cap[..., 3] *= 1 - step(214, 219, Y) * (np.abs(X - AXIS) < 96)
braid = poly([(431, 196), (403, 196), (395, 240), (430, 240)], 1.5)
cap[..., 3] *= 1 - np.maximum(braid, braid[:, ::-1]) * step(197, 200, Y)
layers['cap'] = cap

curtain = kHair.copy()
pathA = [(421, 189), (416, 215), (411.5, 240), (409.5, 262), (407.5, 285), (405.5, 300), (402.5, 320), (399, 345), (396.5, 365), (395.5, 385),
         (397, 405), (398, 430), (400, 455), (402, 475), (403.5, 495), (402.5, 515), (400.5, 535), (399, 560), (397, 580), (394, 600),
         (392, 620), (390.5, 640), (390, 660), (389, 680), (388, 700), (388, 730), (388, 760), (388.5, 790), (389, 820), (390, 850),
         (391, 875), (392, 895), (394, 915), (396.5, 935), (396.5, 955), (393, 980)]
pathB = [(373, 392), (373, 420), (370, 450), (366, 480), (361, 505), (357, 530), (352, 555), (349.5, 580), (347, 610), (344.5, 640), (343.5, 680),
         (344, 720), (345, 760), (346.5, 800), (349.5, 840), (353, 870), (355, 890), (358, 910), (361, 930), (361.5, 950), (359, 968)]
pathC = [(359, 300), (357, 341), (352.5, 370), (350, 400), (346.5, 430), (340.5, 450), (336, 480), (332, 505), (327, 530), (322, 560), (317.5, 585),
         (315.5, 600), (312, 630), (308.5, 660), (306, 700), (306, 740), (307, 780), (308.5, 820), (311, 860), (313.5, 882), (316, 900), (320, 930), (320, 961)]
hole = np.zeros((S, S), np.float32)
line, _ = spline(pathA, 400)
for (x, y) in line:
    if y > 236:
        cv2.circle(hole, (int(round(x)), int(round(y))), 13, 1, -1)
hole = np.maximum(hole, hole[:, ::-1])
hole = np.roll(hole, 1, axis=1)
patch = np.roll(curtain[..., :3], -30, axis=1) * (X < 512)[..., None] + np.roll(curtain[..., :3], 30, axis=1) * (X >= 512)[..., None]
hole = cv2.GaussianBlur(hole, (0, 0), 1.5)[..., None]
curtain[..., :3] = curtain[..., :3] * (1 - hole) + patch * 0.92 * hole
# A nuca está à sombra e nunca se vê para lá do peito.
curtain[..., :3] *= (1 - 0.35 * step(190, 300, Y) * np.exp(-((X - AXIS) / 90) ** 2))[..., None]
curtain[..., 3] *= 1 - step(700, 760, Y)
layers['curtain'] = curtain

STRAND_W = 34


def straighten(path, half, middle):
    """Trança endireitada: o eixo vira a vertical. Assim a malha dobra-a como quiser."""
    n = int(spline(path, 2)[1])
    line, _ = spline(path, n)
    t = np.gradient(line, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    side = np.arange(STRAND_W) - (STRAND_W - 1) / 2
    mx = line[:, :1] + t[:, 1:] * side
    my = line[:, 1:] - t[:, :1] * side
    out = sample(kHair, mx, my)
    s = np.linspace(0, 1, n)
    # O recorte ondula com os gomos, para a borda não parecer uma fita, e leva uma linha preta à volta.
    width = np.interp(s, *zip(*half))[:, None]
    ripple = 0.8 * np.sin(np.arange(n)[:, None] * (2 * np.pi / 13) + (side[None] > 0) * np.pi) * (s < 0.86)[:, None]
    far = np.abs(side[None] - np.interp(s, [0, 1], middle)[:, None]) - width - ripple
    out[..., :3] *= 1 - 0.92 * step(-1.9, -0.7, far)[..., None] * (s < 0.86)[:, None, None]
    out[..., 3] *= 1 - step(-0.7, 0.7, far)
    return out


def shorten(strand, head, tail, overlap=14):
    a, b = strand[:head], strand[-tail:]
    k = np.linspace(0, 1, overlap)[:, None, None]
    return np.concatenate([a[:-overlap], a[-overlap:] * (1 - k) + b[:overlap] * k, b[overlap:]])


tuft = [(0.85, 8.8), (0.88, 13), (1, 15)]
A = straighten(pathA, [(0, 9.4), (0.05, 8.6), *tuft], (-0.9, -0.6))
B = straighten(pathB, [(0, 9.8), *tuft], (-0.8, -0.6))
C = straighten(pathC, [(0, 9.6), *tuft], (-1.3, 0))
strands = {'braidA': shorten(A, 330, 160), 'braidB': shorten(B, 230, 190), 'braidC': shorten(C, 330, 130)}

# --- Brinco: um só, espelhado do outro lado.
ring = [(405.5, 319), (412.5, 319), (415, 329), (412.5, 338), (416, 346), (424, 366), (431, 390), (428, 398), (410, 425), (407.5, 425), (386, 394), (385, 388),
        (391, 368), (398, 352), (404.5, 338), (403.5, 329)]
hollow = [(408.6, 354), (418, 382), (417.4, 386), (408.4, 397.5), (400.2, 386), (399.8, 382)]
earring = cut(kMaster, poly(ring, 0.7) * (1 - poly(hollow, 0.6)))
glint = poly([(380, 350), (393, 350), (396, 361), (389, 382), (380, 384)], 1.4)
earring[..., 3] *= 1 - glint
layers['earring'] = earring

# --- Olhos. Contornos medidos no olho esquerdo do mestre; o direito é o espelho.
UPPER = [(429.2, 262.2), (436, 260.2), (443, 259.8), (452, 260.6), (462, 263), (471, 267), (478, 271.8), (483.6, 276.8)]
LOWER = [(429.2, 262.2), (431.4, 268.8), (436, 274.6), (441, 277.8), (447, 279.4), (457, 279.9), (468, 279.2), (477, 278), (483.6, 276.8)]
# Bordo de cima da linha das pestanas.
LINER = [(417, 254.4), (430, 253.8), (447, 254), (457, 255.6), (465, 258.4), (473, 263.4), (480, 269.6), (484, 275.6)]
IRIS = (455.6, 264.6)
IRIS_R = 14.2
BROW = [(421, 228.5), (430, 226.5), (440, 227), (452, 230.5), (466, 236), (479, 241.5), (490, 246.2), (496, 248.8)]
EYE_N = 17


def lids(right):
    """Duas tiras: a pálpebra maquilhada, já fechada por baixo, e a linha das pestanas."""
    f = flip if right else (lambda p: p)
    area = [(410, 238), (440, 236), (470, 240), (491, 248), (494, 268), (489, 286), (470, 292), (430, 292), (412, 284), (408, 262)]
    patch = kMaster.copy()
    hole = poly(f(UPPER + LOWER[::-1]), 0)
    # A asa esfumada do canto de fora fica na pálpebra: não se mexe quando o olho fecha.
    band = poly(f([(428, 252.5), (440, 251.5), (455, 252.4), (466, 255.4), (478, 262.6), (490, 279), (470, 283), (446, 284), (436, 280), (429, 270)]), 1.0)
    base = fill(patch, np.clip(band, 0, 1), 34)
    # Sombra esfumada da pálpebra, mais escura junto às pestanas.
    lid = np.array([46, 34, 74], np.float32)
    under = poly(f(LOWER + [(500, 277), (500, 330), (400, 330), (400, 262)]), 1.0)
    soft = cv2.GaussianBlur(np.maximum(hole, band * 0.8), (0, 0), 3.2)[..., None] * (1 - under[..., None])
    base = base * (1 - 0.62 * soft) + lid * 0.62 * soft
    wing = poly(f([(416.5, 255), (424, 254), (433, 253.6), (433, 264), (434, 272), (440, 278), (448, 281.4), (440, 281.6), (432, 277), (424, 269), (417.5, 261.5)]), 1.1)[..., None]
    base = base * (1 - wing) + np.array([12, 5, 16]) * wing
    out = np.dstack([base, 255 * poly(f(area), 4) * (1 - under * step(281, 287, Y))])
    brow = poly(f([(415, 230), (430, 221), (445, 220.5), (480, 231), (494, 246), (494, 254), (482, 251), (455, 241.5), (430, 233.5)]), 1.2)
    out[..., 3] *= 1 - brow
    # A trança que passa no canto do olho não pertence à pálpebra.
    out[..., 3] *= step(420, 426, (2 * AXIS - X) if right else X)
    return out


def alongside(path, n, up, down, scale, right, dark=(30, 64)):
    """Tira de tinta escura ao longo de uma curva, com a opacidade tirada da própria escuridão."""
    pts, length = spline(flip(path) if right else path, n)
    fine, _ = spline(flip(path) if right else path, int(length * scale))
    v = np.arange(int((up + down) * scale)) / scale - up
    mx = np.repeat(fine[None, :, 0], len(v), 0)
    my = fine[None, :, 1] + v[:, None]
    strip = sample(kMaster, mx, my)
    strip[..., 3] = 255 * (1 - step(dark[0], dark[1], lum(strip)))
    return strip


for name, right in (('L', False), ('R', True)):
    layers[f'lid{name}'] = lids(right)

EXTRA = 2
eye = {}
for name, right in (('L', False), ('R', True)):
    s = alongside(UPPER, EYE_N, 10.5, 1.2, EXTRA, right)
    fine, _ = spline(UPPER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / EXTRA - 10.5
    tall = fine[:, 1] - np.interp(fine[:, 0], *zip(*LINER))
    ink = np.array([12, 5, 16], np.float32)
    s[..., :3] = ink + 0.35 * np.minimum(s[..., :3], 40)
    s[..., 3] = 255 * step(-0.6, 0.6, v + tall[None]) * (1 - step(0.3, 1.2, v))
    eye[f'lash{name}'] = s
    s = alongside(LOWER, EYE_N, 1.2, 3.4, EXTRA, right)
    fine, _ = spline(LOWER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / EXTRA - 1.2
    thick = np.interp(fine[:, 0], [429, 436, 447, 457, 470, 484], [0.6, 2.4, 2.4, 1.7, 1.2, 0.5])[None]
    s[..., :3] = ink
    s[..., 3] = 255 * step(-1.1, -0.2, v) * (1 - step(thick - 0.5, thick + 0.7, v))
    eye[f'under{name}'] = s


def disc(size, paint):
    c = (size - 1) / 2
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    return paint((x - c) / (size / 2), (y - c) / (size / 2))


def iris(x, y):
    """Íris inteira, com as cores do mestre: anel quase preto e mogno, mais claro em baixo."""
    r = np.hypot(x, y)
    main = np.array([28, 18, 104], np.float32)
    deep = np.array([10, 5, 30], np.float32)
    glow = np.array([48, 40, 134], np.float32)
    c = deep + (main - deep) * step(-0.55, 0.0, y)[..., None]
    c = c + (glow - c) * (step(0.15, 0.7, y) * step(0.4, 0.6, r) * 0.8)[..., None]
    c = c + (np.array([8, 3, 12]) - c) * step(0.72, 0.8, r)[..., None]
    pupil = 1 - step(0.37, 0.44, np.hypot(x, y - 0.03))
    c = c * (1 - pupil)[..., None] + np.array([8, 3, 8]) * pupil[..., None]
    return np.dstack([c, 255 * (1 - step(0.93, 0.99, r))])


def white(x, y):
    c = np.array([214, 224, 240], np.float32) - 26 * step(0.35, 1, np.abs(x))[..., None]
    return np.dstack([c, np.full_like(x, 255)])


def spark(x, y):
    a = 1 - step(0.8, 1.05, np.hypot((x + 0.49) / 0.24, (y + 0.04) / 0.19))
    return np.dstack([np.full((*x.shape, 3), 250), 255 * a])


eye['iris'], eye['white'], eye['spark'] = disc(112, iris), disc(32, white), disc(112, spark)

# --- Sobrancelhas: tinta tirada do mestre, esticada ao longo da linha.
for name, right in (('L', False), ('R', True)):
    s = alongside(BROW, EYE_N, 9, 9, EXTRA, right, (52, 84))
    v = np.arange(s.shape[0]) / EXTRA - 9
    u = np.linspace(0, 1, s.shape[1])
    low = 4.2 + 1.8 * np.sin(np.clip(u, 0, 1) * np.pi)
    high = np.interp(u, [0, 0.12, 0.3, 0.6, 1], [2.2, 3, 5, 7, 9])
    s[..., 3] *= (1 - step(low[None], low[None] + 1.6, v[:, None])) * (1 - step(high[None], high[None] + 1.2, -v[:, None]))
    s[..., 3] *= step(0.03, 0.09, u)[None]
    eye[f'brow{name}'] = s

# --- Boca: lábio de cima, lábio de baixo e interior.
MOUTH = [(480.8, 359.8), (488, 359.2), (496, 358.7), (503, 358.3), (508, 359.2), (512.4, 360), (517, 359.2), (522, 358.3), (529, 358.7), (537, 359.2), (543.8, 359.8)]
MOUTH_N = 17
line, _ = spline(MOUTH, 200)


def lip(up, down):
    fine = np.linspace(478.5, 546, int(67.5 * EXTRA))
    y = np.interp(fine, line[:, 0], line[:, 1])
    v = np.arange(int((up + down) * EXTRA)) / EXTRA - up
    s = sample(kMaster, np.repeat(fine[None], len(v), 0), y[None] + v[:, None])
    a = 1 - step(56, 74, lum(s))
    # O brilho do lábio é claro como a pele: fecha-se o buraco que ele deixa.
    outline, _ = cv2.findContours((a > 0.5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    solid = np.zeros(a.shape, np.uint8)
    cv2.drawContours(solid, [max(outline, key=cv2.contourArea)], -1, 1, -1)
    s[..., 3] = 255 * np.maximum(a, cv2.erode(solid, np.ones((3, 3))))
    return s


eye['lipT'], eye['lipB'] = lip(15, 1.7), lip(0.6, 21)


def inside(teeth):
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


eye['cave'], eye['clench'] = disc(128, inside(False)), disc(128, inside(True))

# ---------- Atlas ----------

pieces = {}   # nome -> (imagem, retângulo na tela ou None)
for name, img in layers.items():
    ys, xs = np.where(img[..., 3] > 6)
    x0, y0, x1, y1 = max(0, xs.min() - 2), max(0, ys.min() - 2), min(S, xs.max() + 3), min(S, ys.max() + 3)
    pieces[name] = (bleed(img[y0:y1, x0:x1]), [int(x0), int(y0), int(x1 - x0), int(y1 - y0)])
for name, img in {**strands, **eye}.items():
    pieces[name] = (bleed(img) if name[:5] == 'braid' else img, None)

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

os.makedirs(OUT, exist_ok=True)
cv2.imwrite(f'{OUT}/atlas.webp', atlas.clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 95])
number = lambda v: round(float(v), 2)
points = lambda path: [[number(x), number(y)] for x, y in path]


def columns(path):
    fine, _ = spline(path, 400)
    xs = np.linspace(path[0][0], path[-1][0], EYE_N)
    return points(np.stack([xs, np.interp(xs, fine[:, 0], fine[:, 1])], 1))


def hang(path, image):
    """Linha de repouso da trança encurtada: os primeiros pixels do caminho original."""
    line, _ = spline(path, int(spline(path, 2)[1]))
    return points(line[np.linspace(0, len(image) - 1, 19).astype(int)])


rig = {
    'canvas': S, 'atlas': [W, H], 'axis': AXIS, 'table': 1010,
    'pieces': {n: {'uv': [*spots[n], int(p[0].shape[1]), int(p[0].shape[0])], **({'at': p[1]} if p[1] else {})} for n, p in pieces.items()},
    # Cabeça: oval que dá o volume à rotação. Pescoço: onde ela gira.
    'head': {'center': [AXIS, 250], 'radius': [124, 178], 'pivot': [AXIS, 425], 'nose': [512, 322]},
    # As duas pálpebras nas mesmas colunas: é o que as deixa fechar sem frincha.
    'eye': {'upper': columns(UPPER), 'lower': columns(LOWER), 'iris': list(IRIS), 'radius': IRIS_R},
    'mouth': points(np.stack([np.linspace(478.5, 546, MOUTH_N), np.interp(np.linspace(478.5, 546, MOUTH_N), line[:, 0], line[:, 1])], 1)),
    # Tiras pintadas ao longo de uma linha: quanto sobem e descem em relação a ela.
    'strips': {
        'lash': {'line': points(spline(UPPER, EYE_N)[0]), 'up': 10.5, 'down': 1.2},
        'under': {'line': points(spline(LOWER, EYE_N)[0]), 'up': 1.2, 'down': 3.4},
        'brow': {'line': points(spline(BROW, EYE_N)[0]), 'up': 9, 'down': 9},
        'lipT': {'up': 15, 'down': 1.7}, 'lipB': {'up': 0.6, 'down': 21},
    },
    'strands': {'braidA': {'line': hang(pathA, strands['braidA']), 'width': STRAND_W}, 'braidB': {'line': hang(pathB, strands['braidB']), 'width': STRAND_W},
                'braidC': {'line': hang(pathC, strands['braidC']), 'width': STRAND_W}},
    'hook': [408.5, 321],
    # Por pose do braço direito de quem vê: cotovelo e boca da manga. A pose 0 é a do lado esquerdo.
    'arms': [{'elbow': [112, 912], 'rim': [146, 905], 'wrist': [262, 925]}, {'elbow': [820, 880], 'rim': [772, 712], 'wrist': [706, 545]},
             {'elbow': [885, 890], 'rim': [879, 752], 'wrist': [858, 590]}],
}
with open(f'{OUT}/rig.json', 'w') as f:
    json.dump(rig, f, separators=(',', ':'))
    f.write('\n')
print(f'atlas {W}x{H}, {len(pieces)} peças, {os.path.getsize(OUT + "/atlas.webp") // 1024} KB; ocupação '
      f'{sum(p[0].shape[0] * p[0].shape[1] for p in pieces.values()) / (W * H):.0%}')

if '--qa' in sys.argv:
    qa = sys.argv[sys.argv.index('--qa') + 1]
    os.makedirs(qa, exist_ok=True)
    grid = ((np.indices((H, W)).sum(0) // 16) % 2 * 26 + 200).astype(np.float32)[..., None].repeat(3, 2)
    a = atlas[..., 3:] / 255
    cv2.imwrite(f'{qa}/atlas.png', (grid * (1 - a) + atlas[..., :3] * a).clip(0, 255).astype(np.uint8))
    np.savez_compressed(f'{qa}/camadas.npz', **{n: v.clip(0, 255).astype(np.uint8) for n, v in layers.items()})
