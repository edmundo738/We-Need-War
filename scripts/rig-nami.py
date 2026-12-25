"""Constrói o esqueleto da Nami: separa as pinturas em camadas, tapa o que estava escondido, arruma tudo num
atlas e escreve as medidas que o motor lê.

    pip install opencv-python-headless numpy
    python scripts/rig-nami.py [--qa pasta]

Lê docs/arte/fonte/nami/*.webp e escreve src/games/guerra/art/nami/atlas.webp e rig.json. O que é comum às
personagens está em `figura.py`. Os contornos foram marcados à mão sobre o mestre e depois puxados para o meio da
linha preta por `snap`. Com --qa grava também as folhas de verificação.
"""
import figura
from figura import *

AXIS = 511.6


def load(name):
    return figura.load('nami', name)


def flip(points):
    return figura.flip(points, AXIS)


def solid(image):
    """Recorte do verde só com a personagem: as pétalas soltas no ar não fazem parte dela."""
    out = key(image)
    _, label, stats, _ = cv2.connectedComponentsWithStats((out[..., 3] > 60).astype(np.uint8))
    out[..., 3] *= cv2.dilate((label == 1 + np.argmax(stats[1:, 4])).astype(np.uint8), np.ones((3, 3)), iterations=2)
    return out


def mix(under, over, mask):
    """Pinta `over` por cima de `under` onde a máscara manda, cor e recorte."""
    m = mask[..., None]
    return under * (1 - m) + over * m


master, body, hair = load('mestre'), load('corpo-sem-feicoes'), load('cabelo')
chin, palm = load('pose-queixo'), load('pose-mao-aberta')
kMaster, kBody, kHair, kChin, kPalm = map(solid, (master, body, hair, chin, palm))
# As pétalas caídas nas mangas do mestre não são da roupa: ficavam coladas ao pano quando o braço mexe.
fallen = np.zeros((S, S), np.float32)
for x0, y0, x1, y1 in ((122, 838, 186, 890), (58, 906, 124, 956), (846, 832, 912, 884), (906, 906, 968, 956)):
    fallen = np.maximum(fallen, poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 3))
kMaster = np.dstack([mix(kMaster, kBody, fallen)[..., :3], kMaster[..., 3]])
layers = {}   # nome -> BGRA na tela do mestre
INK = np.array([10, 8, 8], np.float32)
LINING = np.array([38, 17, 74], np.float32)
trace = lambda path, image=master, **how: snap(path, lum(image), **how)
# Contornos usados, para a folha de verificação.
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


# ---------- Cabeça ----------

# O contorno do queixo, no mestre: abaixo dele começa o pescoço.
JAW = [(414.5, 306), (420, 336), (432, 358), (447, 376), (470, 396), (497, 413), (511.6, 417), (527, 413), (554, 396), (577, 376), (591, 358), (603, 336), (608.5, 306)]
jaw = drawn['jaw'] = trace(JAW, reach=4, out=-1.8)
skull = [(609, 306), (640, 300), (640, 20), (380, 20), (380, 300), (414, 306)]
face = kBody.copy()
# Queixo e faces do mestre, para o contorno ser o dele; a boca e o nariz ficam do corpo sem feições.
cheeks = poly([(410, 262), (613, 262), (613, 421), (410, 421)], 0) * (1 - poly([(478, 342), (546, 342), (546, 388), (478, 388)], 3))
cheeks *= step(268, 292, Y)
cheeks *= poly(np.vstack([jaw, [(612, 262), (411, 262)]]), 0.5)
face = mix(face, kMaster, cheeks)
face = cut(face, poly(np.vstack([jaw, skull]), 0.7))
EAR = [(366, 226), (398, 226), (399.5, 250), (402, 280), (406, 300), (413, 330), (396, 344), (372, 312)]
ears = np.clip(poly(EAR) + poly(flip(EAR)), 0, 1)
layers['face'] = cut(face, 1 - ears)
# Pele à sombra entre a orelha e a cara: só se vê se a madeixa sair da frente.
DUSK = np.array([158, 149, 180], np.float32)
dusk = DUSK * 0.8
patch = [(392, 236), (440, 236), (440, 336), (420, 344), (412, 330), (406, 300), (402, 280), (399, 250)]
behind = np.maximum(poly(patch), poly(flip(patch)))[..., None]
shell = kBody.copy()
shell[..., :3] = shell[..., :3] * (1 - behind) + dusk * behind
wide = np.maximum(poly(EAR), poly(patch))
# A concha fica sempre debaixo do cabelo: só entra na folha a parte que a madeixa pode destapar.
layers['earL'] = cut(shell, wide * step(384, 388, X) * (X < 440))
layers['earR'] = cut(shell, np.maximum(poly(flip(EAR)), poly(flip(patch))) * (1 - step(635, 639, X)) * (X > 580))

# ---------- Corpo ----------

# A costura entre o ombro e a manga, num sítio onde as três poses pintam o mesmo. As mangas vêm por cima.
SEAM = [(703, 440), (703, 560), (724, 604), (741.5, 660), (741.5, 1040)]
torso = kBody.copy()
throat = [(458.5, 336), (565, 336), (565, 410), (548, 420), (511.6, 440), (476, 420), (458.5, 410)]
# O queixo do mestre está pintado no pescoço, com a linha: levantada a cabeça, viam-se dois queixos.
chinned = cv2.GaussianBlur(cv2.dilate(poly(np.vstack([jaw, [(612, 262), (411, 262)]]), 0), np.ones((9, 9))), (0, 0), 0.8)
neck = poly(throat, 0.8) * np.maximum(1 - step(388, 395, Y), chinned)
shade = np.median(body[404:410, 474:482].reshape(-1, 3), axis=0)
torso[..., 3] *= step(384, 390, Y)
torso = np.dstack([torso[..., :3] * (1 - neck[..., None]) + shade * neck[..., None], np.maximum(torso[..., 3], 255 * neck)])
line = np.zeros((S, S), np.float32)
for x in (458.3, 565.2):
    line = np.maximum(line, np.exp(-((X - x) / 1.8) ** 2) * (Y > 336) * (Y < 404))
torso[..., :3] *= (1 - line)[..., None]
torso[..., 3] = np.maximum(torso[..., 3], line * 255)
# Sobra 14 a 17 px por baixo da manga até ao vão do sovaco; daí para baixo o painel acaba no seu próprio contorno.
edge = [(717, 330), (717, 556), (738, 598), (752, 640), (758, 700), (758, 745), (741.5, 776), (741.5, 1040)]
torso[..., 3] *= poly([*edge, *reversed(flip(edge))], 0.6)
# Por trás das mãos e do tampo a roupa continua: cada coluna desce a partir da última linha à vista.
for x in range(275, 750):
    under = 866 if (x < 304 or x > 719) else 889 if (x < 421 or x > 603) else 909
    column = torso[:under, x, 3]
    if column[under - 4:under].min() < 128:
        # Aqui já não há painel: o que se vê em baixo é a manga e a mão, que têm peça própria.
        torso[under - 1:, x, 3] = 0
        continue
    color = torso[under - 6:under - 1, x, :3].mean(0)
    torso[under - 1:, x, :3] = color * np.linspace(1, 0.45, S - under + 1)[:, None]
    torso[under - 1:, x, 3] = column[-1]
layers['body'] = torso

# ---------- Braços ----------
# Cada pose tem três peças: a manga com o forro, o antebraço com a mão, e a boca da manga outra vez por cima.

RIM_L = [(192, 943.5), (213, 923), (233, 902), (253, 887), (267, 883), (283, 883.5), (298, 895)]
HAND_L = [(298, 895), (333, 900), (373, 904.5), (400, 906), (420, 917), (450, 934), (467, 952), (497, 983), (498, 988), (492, 996), (485, 1002), (465, 1003), (453, 1006.5), (440, 1003),
          (417, 987), (393, 973), (373, 966), (366, 967), (383, 978), (400, 992), (415, 1003), (414, 1009), (403, 1011.5), (383, 1003), (367, 993), (343, 983), (320, 980), (297, 978), (280, 970), (263, 957), (227, 950), (192, 943.5)]
RIM_R = [(832, 943), (811, 923), (790, 902), (776, 890), (760, 884), (748, 883), (736, 886), (725, 895)]
HAND_R = [(725, 895), (690, 899), (650, 903), (626, 905), (600, 921), (573, 936), (552, 957), (527, 982), (526, 989), (532, 998), (540, 1002), (558, 1003), (570, 1006), (583, 1004), (605, 989),
          (630, 975), (648, 967.5), (657, 968), (640, 978), (622, 991), (610, 1002), (609, 1008), (618, 1011), (640, 1004), (660, 993), (681, 983), (706, 980), (728, 978), (742, 970), (760, 957), (793, 950), (832, 943)]
RIM_1 = [(717, 638), (715, 660), (709, 690), (702, 706), (685, 740), (657.5, 785.5)]
HAND_1 = [(657.5, 785.5), (649, 755), (642, 710), (640, 680), (632, 620), (624, 552), (621.5, 546), (614.5, 530), (607, 520), (590, 514), (565, 505), (548, 492), (530, 486.5), (513, 487), (508, 489),
          (500, 494), (490, 505), (475, 519), (468, 519.5), (462, 511), (457, 520), (449, 522), (443, 516), (440, 509), (434, 512), (427, 510), (426, 504), (435, 485), (437, 466), (447, 450), (430, 453), (413, 454.5),
          (412, 450), (418, 443), (430, 434), (455, 421), (485, 416), (500, 419), (520, 412.5), (545, 415), (570, 422.5), (600, 437.5), (635, 452.5), (655, 465), (667.5, 482.5), (676, 502), (683, 512.5), (678, 523.5),
          (695, 570), (709, 605), (717, 638)]
RIM_2 = [(782, 710), (777, 745), (777, 785), (785, 820), (805, 860), (830, 880.5), (852, 898)]
HAND_2 = [(852, 898), (869, 862), (876.5, 800), (870, 755), (862, 710), (857.5, 660), (851.5, 597), (858, 590), (857, 566), (862, 560), (858, 552), (900, 529), (921, 518), (944, 488), (960, 477), (975, 458),
          (1013, 424), (1012, 419), (995, 418), (973, 431), (980, 415), (984, 396), (975, 396), (958, 412), (948, 438), (934, 456), (932, 415), (929, 408), (920, 412), (913, 430), (909, 456), (890, 465), (869, 471),
          (875, 455), (892, 430), (888, 415), (878, 413), (866, 424), (852, 449), (820, 474), (803, 495), (796, 520), (795, 540), (790, 547), (792, 560), (788, 580), (794, 590), (791, 640), (785, 690), (782, 710)]
MOUTH_1 = [(712, 606.5), (638, 673), (625, 700), (612, 735), (600, 780), (594.5, 815), (594, 838)]
SIDE_1 = [(594, 838), (603, 849), (620, 868), (635, 884), (629, 900), (624, 920), (618.5, 940), (622, 952)]
SIDE_2 = [(741.5, 770), (736, 790), (725, 805), (716, 832), (718, 855), (725, 875), (712, 900), (699, 920), (697, 932)]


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


outer = lambda seam: poly([*seam, (1040, 1040), (1040, 440)], 0.7)
r = lambda path: [tuple(p) for p in path]
rimL, rimR = trace(RIM_L, reach=3), trace(RIM_R, reach=3)
rim1, rim2 = trace(RIM_1, chin, reach=3), trace(RIM_2, palm, reach=3)
handL, handR = tidy(HAND_L, rimL, master), tidy(HAND_R, rimR, master)
hand1, hand2 = tidy(HAND_1, rim1, chin), tidy(HAND_2, rim2, palm)
drawn.update(handL=handL, handR=handR)
mouth1 = trace(MOUTH_1[1:], chin, reach=3, out=-1.2)

# A boca da manga: do vão para fora, com pano que chegue para o braço rodar sem mostrar o corte.
lipL = [*r(rimL), (303, 897), (299.3, 888), (294.5, 880.5), (285, 873.5), (270, 864), (258, 862), (236, 866), (208, 884), (184, 908), (158, 936), (128, 956), (108, 976), (121, 986), (140, 984), (150, 970)]
lipR = [*r(rimR), (720.5, 897), (724.5, 888), (729, 880.5), (738, 873.5), (753, 864), (765, 862), (788, 866), (816, 884), (840, 908), (866, 936), (896, 956), (917, 976), (904, 986), (885, 984), (874, 970)]
lip1 = [*r(rim1), (645, 803), (620, 826), (604, 832), (596, 842), (622, 868), (664, 850), (706, 800), (735, 740), (748, 690), (738, 630), (722, 604), (711, 604)]
lip2 = [*r(rim2), (880, 912), (905, 917), (900, 934), (860, 934), (806, 912), (770, 868), (752, 810), (752, 760), (766, 716), (778, 704)]
openL = [*r(rimL), (302, 897), (292, 928), (264, 957), (230, 971), (190, 981), (146, 987), (138, 981), (146, 971)]
openR = [*r(rimR), (722, 897), (732, 928), (760, 957), (795, 971), (834, 981), (879, 987), (887, 981), (879, 971)]
open1 = [*r(rim1), (640, 815), (612, 831), (601, 832), (598, 815), (603, 780), (615, 737), (628, 702), (640, 677), (712, 607.5)]
open2 = [*r(rim2), (878, 911), (905, 914), (916, 900), (917, 865), (910, 830), (890, 785), (868, 738), (860, 716), (846, 701), (826, 694), (806, 696), (792, 703), (783, 713)]
right = outer(SEAM)
left = outer(SEAM)[:, ::-1]
left = cv2.warpAffine(left, np.float32([[1, 0, 2 * AXIS - (S - 1)], [0, 1, 0]]), (S, S), borderValue=1)
# O canto da manga passa por cima do painel do casaco, para lá da costura.
left, right = np.maximum(left, poly(lipL, 0.7)), np.maximum(right, poly(lipR, 0.7))
layers['jackL'], layers['foreL'], layers['cuffL'] = limb(kMaster, left, handL, openL, lipL, 15)
layers['jackR0'], layers['foreR0'], layers['cuffR0'] = limb(kMaster, right, handR, openR, lipR, 15)
one = poly([(703, 440), (703, 598), (711, 604), *r(mouth1), *SIDE_1[1:], (600, 990), (600, 1040), (1040, 1040), (1040, 440)], 0.7)
layers['jackR1'], layers['foreR1'], layers['cuffR1'] = limb(kChin, one, hand1, open1, lip1, 3)
two = poly([*SEAM[:4], (741.5, 768), *r(trace(SIDE_2, palm, reach=3, out=-1.2)), (690, 1040), (1040, 1040), (1040, 440)], 0.7)
# De mão levantada o antebraço tapa meia manga: do ombro ao cotovelo pinta-se o que lá estaria, com a luz e o contorno do mestre.
OUTER_2 = [(762, 522), (775, 542), (787, 566), (803, 598), (820, 630), (838, 662), (853, 686), (866, 706), (880, 728)]
fold, light = (np.median(palm[y0:y1, x0:x1].reshape(-1, 3), 0) for x0, y0, x1, y1 in ((752, 600, 772, 660), (770, 543, 776, 552)))
whole = poly([(741, 505), *OUTER_2, (880, 780), (741, 780)], 0.7)
back = np.dstack([np.zeros((S, S, 3), np.float32) + fold, 255 * whole])
for color, width, inset in ((light, 8, 7), (INK, 6, 1)):
    edge = stroke([(x - inset, y + inset * 0.4) for x, y in OUTER_2], [width] * 3, False)
    back = np.dstack([back[..., :3] * (1 - edge[..., None]) + color * edge[..., None], np.maximum(back[..., 3], 255 * edge * whole)])
# O debrum dá a volta por cima, atrás do braço.
TOP_2 = [(778, 722), (786, 705), (804, 691), (826, 688), (848, 696), (864, 713), (874, 736)]
for color, width in ((INK, 15), (np.median(palm[770:800, 768:772].reshape(-1, 3), 0), 8.5)):
    edge = stroke(TOP_2, [width] * 3, False)
    back = np.dstack([back[..., :3] * (1 - edge[..., None]) + color * edge[..., None], np.maximum(back[..., 3], 255 * edge)])
layers['jackR2'], layers['foreR2'], layers['cuffR2'] = limb(kPalm, np.maximum(two, back[..., 3] / 255), hand2, open2, lip2, 3, back)

# ---------- Cabelo ----------

# A flor e as borlas saem do mestre; por baixo delas fica o cabelo da folha que não as tem.
FLOWER = [(380.6, 104), (371, 117), (365, 131), (364.4, 140), (366, 147.4), (360, 143), (352, 141), (342, 142), (336.6, 143.6), (340, 153), (344, 164), (350, 171), (354, 173.4), (348, 179), (343, 187),
          (340, 199), (337.6, 210.4), (346, 210), (356, 208), (362, 204), (367, 201), (371, 211), (375, 216), (381, 219), (386, 211), (391, 201), (392.6, 191), (390, 181), (388.4, 176), (396, 177.4),
          (404, 172), (410, 160), (414, 142.4), (404, 141), (396, 143), (391, 146), (393, 135), (391, 125), (387, 114)]
TASSEL_A = [(363.2, 206), (362, 222), (359.5, 240), (357.2, 249), (358, 256), (356, 262), (352.6, 285), (348.6, 310), (344.5, 333), (348, 336.7), (356, 336.7), (358.8, 320), (361.8, 290), (363.4, 262), (364.2, 254), (363.7, 246), (366, 225), (368, 206)]
TASSEL_B = [(368.2, 213), (368.2, 235), (368, 258), (365.4, 267), (367, 273), (365, 290), (362.3, 320), (359.4, 360), (362, 363.4), (370, 364.2), (376.2, 362.7), (376.2, 340), (375, 300), (374.2, 273), (375.4, 267), (373.2, 259), (373.8, 235), (374.2, 213)]
bloom = np.array(FLOWER, np.float32)
bloom = bloom.mean(0) + (bloom - bloom.mean(0)) * 1.008
layers['flower'] = cut(kMaster, poly(bloom, 0.6))


def tassel(path):
    """O fio continua por baixo da flor, para não se ver onde está preso."""
    out = cut(kMaster, poly(path, 0.6))
    y0 = int(path[0][1]) + 4
    out[y0 - 16:y0] = out[y0]
    return out


layers['tasselA'], layers['tasselB'] = tassel(TASSEL_A), tassel(TASSEL_B)
hidden = cv2.GaussianBlur(cv2.dilate(np.maximum.reduce([poly(p, 0) for p in (FLOWER, TASSEL_A, TASSEL_B)]), np.ones((3, 3)), iterations=3), (0, 0), 1.2)
# A sombra que a flor faz no cabelo também sai.
hidden = np.maximum(hidden, poly([(376, 150), (416, 150), (418, 176), (408, 200), (398, 222), (390, 250), (384, 280), (376, 280)], 3))
front = mix(kMaster, kHair, hidden)

# Franja, de esquerda para a direita: a borda de baixo, ponta a ponta.
FRINGE = [(414.6, 252), (420.7, 244.3), (428.6, 231.4), (435.7, 218.6), (443.4, 205.7), (442.4, 211.4), (439.3, 222.9), (435.3, 234.3), (431.4, 244.3), (428.3, 251.6), (433.6, 245), (439.3, 237.9),
          (442.9, 232.9), (447.9, 222.9), (454.3, 211.4), (460.7, 197.1), (465, 184), (466.6, 179.3), (467.9, 191.4), (470, 204.3), (473.6, 217.1), (477.9, 231.4), (482.1, 242.9), (487.9, 252.9),
          (493.6, 262.9), (496.4, 268.6), (493.3, 258.6), (489.3, 247.1), (486.4, 235.7), (485, 223.6), (488.6, 231.4), (493.6, 242.9), (500, 252.9), (507.9, 262.9), (516.4, 272.9), (525.9, 281.4),
          (522.9, 271.4), (520.4, 261.4), (518.9, 252.1), (521.4, 258.6), (525.3, 269.6), (526.7, 261.4), (529, 247.1), (530.7, 234.3), (532.1, 220), (533.9, 230), (534.3, 244.3), (533.3, 258.6),
          (532.1, 269.6), (536.4, 261.4), (540.7, 250), (544.3, 235.7), (547.1, 220), (549, 201.4), (550.7, 186.4), (555, 197.1), (561.4, 211.4), (567.9, 224.3), (574.3, 234.3), (581.4, 244.3),
          (589.7, 253.6), (586.4, 244.3), (582.9, 232.9), (579.3, 218.6), (576.4, 203), (582.1, 214.3), (590.7, 228.6), (597.9, 240), (605, 247.9), (609.6, 252.1)]
fringe = np.array(FRINGE, np.float32)
drawn['fringe'] = fringe
top = poly([*FRINGE, (700, 256), (700, 20), (320, 20), (320, 256)], 0.7)
cap = cut(front, top)
# O recorte come parte da linha das pontas: refaz-se por dentro.
hem = top * (1 - poly(shrink([*FRINGE, (700, 256), (700, 20), (320, 20), (320, 256)], 1), 0.6)) * step(178, 190, Y) * (np.abs(X - AXIS) < 97)
cap[..., :3] = cap[..., :3] * (1 - hem[..., None]) + INK * hem[..., None]
# Dos lados a capa esbate-se sobre as madeixas, que ali são a mesma pintura.
cap[..., 3] *= 1 - step(214, 246, Y) * step(96, 98.5, np.abs(X - AXIS))
layers['cap'] = cap

LOCK_L = [(374.5, 420), (374, 476), (371, 498), (369, 519), (363.5, 544), (356, 575), (349, 606.5), (343.6, 637.6), (338.6, 668.7), (336.7, 700), (337, 718), (340.5, 743), (345, 762), (350.4, 781.5),
          (350, 768), (348, 749.5), (346, 724), (347.3, 731), (351, 755.7), (359.7, 780.6), (372, 808.6), (384.6, 827), (401.7, 846.5), (394, 833), (384.6, 815), (376.8, 790), (371, 762), (368.4, 731), (369, 709),
          (372, 684), (376.8, 662.5), (385.5, 637.6), (393, 612.7), (399.5, 588), (406, 560), (410, 529), (412.6, 498), (414.2, 466.6), (414.6, 420), (414, 340), (414, 260), (416, 215), (420.5, 180)]
LOCK_R = [(644.6, 420), (649.5, 476), (652, 498), (654, 519.5), (659, 550.6), (665.7, 581.6), (673.5, 613), (681, 644), (686, 675), (687.5, 700), (685, 731), (682, 749.5), (678, 768), (673.8, 781.5),
          (672.8, 768), (674.5, 749.5), (677.4, 724), (675.6, 746), (669.4, 771), (661, 793), (648.6, 818), (634.6, 836.5), (622.8, 847), (631, 830), (642, 808), (651.7, 777), (654.5, 749), (653, 715),
          (650, 690), (643, 668.7), (634, 637.6), (626, 606.5), (619, 581.6), (615, 560), (613.5, 544), (610.7, 513), (609.4, 470), (609.6, 420), (610.4, 340), (610.6, 260), (608.5, 215), (604, 180)]
# De cima até à têmpora a borda de fora segue a linha entre a madeixa e o cabelo de trás.
LINE_L = [(384, 180), (379.5, 215), (378.3, 260), (379.5, 300), (381.5, 340), (381.5, 380), (377, 420)]
LINE_R = [(640.5, 180), (645, 215), (646.3, 260), (645, 300), (642.5, 340), (642, 380), (644, 420)]
for side, lock, seam in (('L', LOCK_L, LINE_L), ('R', LOCK_R, LINE_R)):
    path = trace([*seam, *lock[1:]], front, reach=2, stiff=60, out=-0.9 if side == 'L' else 0.9)
    drawn[f'lock{side}'] = path
    # Nas pontas o risco entre as duas madeixas perdia a linha preta: alarga-se um pixel e refaz-se por dentro.
    tail = step(700, 716, Y)
    whole = np.maximum(poly(path, 0.6), cv2.GaussianBlur(cv2.dilate(poly(path, 0), np.ones((3, 3))), (0, 0), 0.6) * tail)
    piece = cut(front, whole)
    line = np.clip(whole - cv2.GaussianBlur(cv2.erode(poly(path, 0), np.ones((3, 3))), (0, 0), 0.7), 0, 1) * tail
    piece[..., :3] = piece[..., :3] * (1 - line[..., None]) + INK * line[..., None]
    # A asa da pestana cruza a madeixa no mestre: não é cabelo.
    wing = poly([(400, 249), (416.5, 249), (416.5, 263), (400, 263)] if side == 'L' else flip([(400, 249), (416.5, 249), (416.5, 263), (400, 263)]), 1)
    piece = mix(piece, np.roll(piece, -18, 0), wing)
    layers[f'lock{side}'] = piece

# Cortina de trás. As madeixas da frente não fazem parte dela: ali fica o escuro de dentro.
curtain = kHair.copy()
dark = np.median(hair[300:420, 585:600].reshape(-1, 3), axis=0)
INNER = [(420, 170), (416, 215), (414, 260), (412, 340), (414, 420), (412, 520), (400, 700), (330, 700), (368, 520), (374, 440), (376, 380), (374, 340), (374, 260), (376, 215), (382, 170)]
hole = np.maximum(poly(INNER, 2.2), poly(flip(INNER), 2.2))[..., None]
curtain[..., :3] = curtain[..., :3] * (1 - hole) + dark * hole
curtain[..., 3] *= 1 - step(600, 660, Y)
layers['curtain'] = curtain

# ---------- Olhos ----------
# Medidos no olho esquerdo do mestre; o direito é o espelho. Em repouso ela já tem os olhos meio fechados.

UPPER = [(426.5, 263), (433, 262.3), (441, 262), (450, 262), (460, 262.4), (468, 263.6), (474.5, 266.4), (480, 270.6), (485.2, 275.6)]
LOWER = [(426.5, 263), (430.6, 270.6), (435, 275.6), (440, 278.2), (450, 279.6), (463, 279.7), (475, 278.4), (485.2, 275.6)]
# Bordo de cima da linha das pestanas.
LINER = [(400, 255.4), (414, 255.8), (423, 254.7), (433, 255.4), (442, 255.6), (455, 256.4), (467, 258.9), (475, 263.2), (481, 268.8), (485.2, 274.6)]
IRIS, IRIS_R = (455.4, 263.6), 14.8
BROW = [(427, 234.2), (434, 234.4), (442, 235.6), (452, 237.3), (462, 239.7), (472, 242.4), (479, 244.7), (486, 247.4)]
CREASE = [(432, 253.6), (437.5, 251.2), (450, 250.6), (461.7, 252.2), (471.7, 255.9), (480, 260.8), (484, 264.4)]
RED = np.array([48, 44, 190], np.float32)


def lids(right):
    """Pálpebra já fechada por baixo: pele, vinco, sombra e o vermelho do canto de fora. O que é daqui não se mexe."""
    f = lambda path: side_of(path, right)
    area = [(404, 246), (420, 243), (440, 241), (470, 243), (489, 252), (492, 270), (488, 286), (466, 292), (436, 292), (416, 286), (406, 268)]
    base = body[..., :3].copy()
    out = lambda x: (2 * AXIS - X if right else X) - x
    # Pele à sombra, do vinco para baixo.
    fold = poly(f([(428, 257), *CREASE, (486, 270), (470, 262), (450, 258)]), 0.9)[..., None]
    base = base * (1 - fold * 0.62) + np.array([146, 134, 182], np.float32) * fold * 0.62
    # Pálpebra fechada: um tom acima da sombra, para se ler ao piscar.
    shut = poly(f([*UPPER, *LOWER[::-1]]), 1.2)[..., None]
    base = base * (1 - shut * 0.55) + np.array([168, 156, 200], np.float32) * shut * 0.55
    glow = poly(f([(410, 256), (416, 249.6), (428, 251.6), (440, 253), (452, 256), (440, 262), (426, 264)]), 1.1) * (1 - step(20, 44, out(408)))
    corner = poly(f([(410, 258), (426.5, 262), (431, 271), (429, 275.4), (421, 270), (413, 261.6)]), 0.7)
    red = np.maximum(glow, corner)[..., None]
    base = base * (1 - red) + RED * red
    ink = stroke(CREASE, [0.4, 1.5, 1.5, 1.4, 1.3, 1.1, 0.4], right) * 0.92
    # Asa e pestanas de baixo do canto de fora.
    ink = np.maximum(ink, poly(f([(403, 254.6), (414, 255.6), (422, 255), (426, 257), (429.5, 262), (427, 263.4), (432, 272), (436.5, 277), (433, 275.6), (427, 269.4), (421, 263), (412, 258.6)]), 0.5))
    for tip in ([(431, 272.5), (426, 275.8)], [(436, 277.2), (433, 281.2)]):
        ink = np.maximum(ink, stroke([tip[0], ((tip[0][0] + tip[1][0]) / 2, (tip[0][1] + tip[1][1]) / 2 + 0.5), tip[1]], [2.2, 1.4, 0.4], right))
    base = base * (1 - ink[..., None]) + INK * ink[..., None]
    return np.dstack([base, 255 * np.maximum(poly(f(area), 3.5), ink)])


layers['lidL'], layers['lidR'] = lids(False), lids(True)

loose = {}
for name, right in (('L', False), ('R', True)):
    s = alongside(kMaster, side_of(UPPER, right), EYE_N, 9.5, 1.2, (30, 64))
    fine, _ = spline(UPPER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / 2 - 9.5
    tall = fine[:, 1] - np.interp(fine[:, 0], *zip(*LINER))
    s[..., :3] = INK
    s[..., 3] = 255 * step(-0.6, 0.6, v + tall[None]) * (1 - step(0.3, 1.1, v))
    loose[f'lash{name}'] = s
    s = alongside(kMaster, side_of(LOWER, right), EYE_N, 1.2, 3.4, (30, 64))
    fine, _ = spline(LOWER, s.shape[1])
    v = np.arange(s.shape[0])[:, None] / 2 - 1.2
    thick = np.interp(fine[:, 0], [426, 431, 437, 445, 460, 476, 486], [2.2, 2.6, 2, 1.1, 1.1, 0.7, 0.2])[None]
    s[..., :3] = INK
    s[..., 3] = 255 * step(-1.1, -0.2, v) * (1 - step(thick - 0.5, thick + 0.7, v))
    loose[f'under{name}'] = s
    # Sobrancelha: fio na ponta, mais cheia junto ao nariz, com o miolo cinzento do mestre.
    u = np.linspace(0, 1, 140)[None]
    v = np.arange(28)[:, None] / 2 - 7
    half = np.interp(u, [0, 0.12, 0.3, 0.7, 0.94, 1], [0.5, 1, 1.9, 2.9, 3.3, 0.6])
    ink = 1 - step(half - 0.5, half + 0.5, np.abs(v))
    core = 1 - step(half - 1.9, half - 1.1, np.abs(v))
    loose[f'brow{name}'] = np.dstack([INK + (np.array([44, 38, 38]) - INK) * core[..., None], 255 * ink])


def iris(x, y):
    """Carmim frio, escuro em cima, com anel preto e pupila cor de vinho."""
    far = np.hypot(x, y)
    main, deep, glow = (np.array(c, np.float32) for c in ([72, 44, 170], [40, 18, 92], [92, 66, 196]))
    c = deep + (main - deep) * step(-0.12, 0.02, y)[..., None]
    c = c + (glow - c) * (step(0.45, 0.6, y) * 0.6)[..., None]
    c = c + (INK - c) * step(0.8, 0.87, far)[..., None]
    pupil = 1 - step(0.27, 0.35, np.hypot(x - 0.02, y - 0.16))
    c = c * (1 - pupil)[..., None] + np.array([22, 8, 48]) * pupil[..., None]
    return np.dstack([c, 255 * (1 - step(0.94, 0.99, far))])


def spark(x, y):
    a = (1 - step(0.2, 0.27, np.abs(x + 0.5 + y * 0.2))) * (1 - step(0.075, 0.12, np.abs(y - 0.13)))
    return np.dstack([np.full((*x.shape, 3), 250), 255 * a])


loose['iris'], loose['white'], loose['spark'] = disc(112, iris), white((248, 246, 250), 14), disc(112, spark)

# ---------- Boca ----------

MOUTH = [(486.6, 364.6), (493.3, 363.2), (500, 362.1), (506.7, 362.1), (511.8, 363), (517.5, 362.1), (524, 362.1), (531.7, 363.2), (537.6, 364.6)]
line, _ = spline(MOUTH, 200)
loose['lipT'], loose['lipB'] = (lip(kMaster, line, 485, 539, up, down, (170, 200)) for up, down in ((10, 1.4), (0.6, 19)))
loose['cave'], loose['clench'] = disc(128, inside(False)), disc(128, inside(True))

# ---------- Medidas ----------

jaws = np.linspace(485, 539, EYE_N)
arm = lambda i: [part(f'foreR{i}', f'foreR{i}', 'forearm', 14, 12, pose=i, right=True), part(f'cuffR{i}', f'cuffR{i}', 'sleeve', 6, 6, pose=i, right=True)]

pack('nami', layers, loose, {
    'axis': AXIS,
    # De trás para a frente. As mangas vêm depois das madeixas: com o braço levantado passam-lhes por cima.
    'parts': [
        part('curtain', 'curtain', 'curtain', 12, 16), part('body', 'body', 'body', 14, 20),
        part('earL', 'earL', 'head', 2, 3, depth=-0.3), part('earR', 'earR', 'head', 2, 3, depth=-0.3), part('face', 'face', 'face', 16, 22),
        *features(), part('lockL', 'lockL', 'lock', 4, 22), part('lockR', 'lockR', 'lock', 4, 22), part('cap', 'cap', 'cap', 14, 10),
        part('tasselA', 'tasselA', 'pendant', 1, 5, hook=[366, 203], swing=1.15), part('tasselB', 'tasselB', 'pendant', 1, 5, hook=[371, 208], swing=0.8),
        part('flower', 'flower', 'head', 4, 5, depth=0.5, rim=0.3),
        part('jackL', 'jackL', 'sleeve', 10, 12, pose=0), *(part(f'jackR{i}', f'jackR{i}', 'sleeve', 10, 12, pose=i, right=True) for i in range(3)),
        part('foreL', 'foreL', 'forearm', 14, 8, pose=0), part('cuffL', 'cuffL', 'sleeve', 6, 6, pose=0), *arm(0), *arm(1), *arm(2),
    ],
    'head': {'center': [AXIS, 250], 'radius': [124, 178], 'pivot': [AXIS, 425], 'nose': [512, 331], 'neck': [500, 390]},
    'hair': {'depth': [70, 200], 'back': [100, 145, 90, 190], 'drape': [230, 640], 'fall': [210, 690], 'lock': [330, 846], 'shade': [0.73, 0.68, 0.71, 8]},
    'glow': {'curtain': [205, 158, 198], 'cap': [158, 198, 215, 185], 'body': [150, 215, 690, 640], 'sleeve': [200, 330, 560, 0.35]},
    'eye': {'upper': columns(UPPER), 'lower': columns(LOWER), 'iris': list(IRIS), 'radius': IRIS_R, 'reach': [8, 10, 4], 'squint': 3.4, 'wide': 13},
    'mouth': points(np.stack([jaws, np.interp(jaws, line[:, 0], line[:, 1])], 1)),
    'jaw': {'gap': 19, 'drop': 10, 'from': [354, 404]},
    'strips': {
        'lash': {'line': points(spline(UPPER, EYE_N)[0]), 'up': 9.5, 'down': 1.2},
        'under': {'line': points(spline(LOWER, EYE_N)[0]), 'up': 1.2, 'down': 3.4},
        'brow': {'line': points(spline(BROW, EYE_N)[0]), 'up': 7, 'down': 7},
        'lipT': {'up': 10, 'down': 1.4}, 'lipB': {'up': 0.6, 'down': 19},
    },
    'strands': {},
    # Ver `rig-zuleika.py`. Aqui a mão direita leva luva e a esquerda não: cada lado tem a sua pintura.
    'arms': [
        {'elbow': [104, 930], 'rim': [246, 905], 'wrist': [268, 925], 'pull': [0.92, [40, 185], [690, 850]], 'near': [190, 460], 'fingers': [395, 470, 905, 940]},
        {'elbow': [760, 890], 'rim': [660, 780], 'enter': [-0.6, 0], 'wrist': [650, 535], 'pull': [0.3, [720, 780], [930, 790], [620, 680]], 'hold': [512, 416]},
        {'elbow': [845, 900], 'rim': [848, 890], 'enter': [0.85, 0], 'wrist': [824, 590], 'pull': [0.3, [700, 790], [930, 790], [700, 760]]},
    ],
})
