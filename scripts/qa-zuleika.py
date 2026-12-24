"""Verifica o recorte da Zuleika: transparência, margens, verde esquecido, tinta escondida e alinhamento com o mestre.

    python scripts/rig-zuleika.py --qa /tmp/qa
    python scripts/qa-zuleika.py /tmp/qa [repouso.png] [folha.webp]

`repouso.png` é a figura desenhada pelo motor, parada e com luz branca, para comparar com a pintura de onde saiu.
Sai com erro se alguma peça tiver de ser refeita.
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = f'{ROOT}/src/games/guerra/art/zuleika'
FONT = f'{ROOT}/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff'
qa, *rest = sys.argv[1:]
layers = dict(np.load(f'{qa}/camadas.npz'))
rig = json.load(open(f'{ART}/rig.json'))
atlas = np.array(Image.open(f'{ART}/atlas.webp').convert('RGBA')).astype(np.int32)
master = cv2.cvtColor(cv2.imread(f'{ROOT}/docs/arte/fonte/zuleika/mestre.webp'), cv2.COLOR_BGR2RGB).astype(np.int32)
# De trás para a frente, na pose de repouso.
ORDER = ['curtain', 'body', 'earL', 'earR', 'jack0', 'fore0', 'cuff0', 'face', 'lidL', 'lidR', 'cap', 'earring']
rows, bad = [], 0

for name, piece in rig['pieces'].items():
    x, y, w, h = piece['uv']
    box = atlas[y:y + h, x:x + w]
    a = box[..., 3]
    # Vizinhas: a calha de 4 px à volta tem de estar vazia, senão entram na peça quando a placa reduz a textura.
    gy, gx = slice(max(0, y - 4), y + h + 4), slice(max(0, x - 4), x + w + 4)
    ring = atlas[gy, gx, 3].copy()
    ring[y - gy.start:y - gy.start + h, x - gx.start:x - gx.start + w] = 0
    green = int(((box[..., 1] > np.maximum(box[..., 0], box[..., 2]) + 30) & (a > 40)).sum())
    cutoff = {}
    if 'at' in piece:
        X, Y, W, H = piece['at']
        full = layers[name][..., 3]
        # Tinta a tocar na borda da tela só é aceitável em baixo, onde o tampo tapa.
        cutoff = {'esq.': int((full[:, 0] > 40).sum()), 'dir.': int((full[:, -1] > 40).sum()), 'cima': int((full[0] > 40).sum())}
    solid = a > 200
    hidden = None
    if name in ORDER and name in layers:
        above = np.zeros((1024, 1024), bool)
        for other in ORDER[ORDER.index(name) + 1:]:
            if other in layers:
                above |= layers[other][..., 3] > 200
                if other in ('jack0', 'fore0', 'cuff0', 'earring'):
                    above |= layers[other][:, ::-1, 3] > 200
        own = layers[name][..., 3] > 200
        hidden = (own & above).sum() / max(1, own.sum())
    # O disco do olho e o interior da boca enchem a peça toda: quem os corta é a malha.
    full_disc = name in ('iris', 'white', 'cave', 'clench')
    ok = ring.max() == 0 and green == 0 and not any(cutoff.values()) and (full_disc or (a < 10).any())
    bad += not ok
    rows.append((name, 'fica' if ok else 'REFAZER', f'{w}x{h}', f'{solid.mean():.0%}', '' if hidden is None else f'{hidden:.0%}', green, int(ring.max()), sum(cutoff.values())))

head = ('peça', 'estado', 'tamanho', 'opaca', 'escondida', 'verde', 'calha', 'cortada')
for r in [head, *rows]:
    print('{:9} {:8} {:>9} {:>6} {:>10} {:>6} {:>6} {:>8}'.format(*map(str, r)))

if rest:
    shot = Image.open(rest[0]).convert('RGBA').resize((1024, 1024), Image.LANCZOS)
    got = np.array(shot).astype(np.int32)
    green = (master[..., 1] > np.maximum(master[..., 0], master[..., 2]) + 60)
    both = cv2.erode(((got[..., 3] > 250) & ~green).astype(np.uint8), np.ones((5, 5))) > 0
    gap = np.abs(got[..., :3] - master).mean(2)
    shape = ((got[..., 3] > 128) ^ ~green)
    shape[1005:] = False
    print(f'\nrepouso contra mestre: diferença média {gap[both].mean():.1f}/255; {(gap[both] > 40).mean():.1%} dos pixels acima de 40; '
          f'silhueta diferente em {shape.sum()} px ({shape.sum() / (~green).sum():.2%})')

if len(rest) > 1:
    f, small = ImageFont.truetype(FONT, 26), ImageFont.truetype(FONT, 20)
    cols, cell = 6, 300
    named = [r for r in rows if r[0] in layers]
    n = -(-len(named) // cols)
    sheet = Image.new('RGB', (cols * cell, n * (cell + 34) + 40 + 680), (24, 17, 32))
    pen = ImageDraw.Draw(sheet)
    check = Image.fromarray(np.where((np.indices((cell - 12, cell - 12)).sum(0) // 14 % 2)[..., None], 92, 70).astype(np.uint8).repeat(3, 2))
    for i, r in enumerate(named):
        x, y = (i % cols) * cell + 6, (i // cols) * (cell + 34) + 6
        X, Y, W, H = rig['pieces'][r[0]]['at']
        crop = Image.fromarray(layers[r[0]][Y:Y + H, X:X + W][..., [2, 1, 0, 3]].clip(0, 255).astype(np.uint8))
        crop.thumbnail((cell - 24, cell - 24), Image.LANCZOS)
        sheet.paste(check, (x, y))
        sheet.paste(crop, (x + (cell - 12 - crop.width) // 2, y + (cell - 12 - crop.height) // 2), crop)
        pen.text((x + 4, y + cell - 14), f'{r[0]}', font=f, fill=(244, 233, 218))
        pen.text((x + cell - 16, y + cell - 10), f'{r[1]}  {r[4] and r[4] + " por baixo"}', font=small, fill=(150, 230, 160) if r[1] == 'fica' else (255, 90, 90), anchor='ra')
    y = n * (cell + 34) + 40
    heat = cv2.applyColorMap((gap.clip(0, 80) * 3.18 * both).astype(np.uint8), cv2.COLORMAP_INFERNO)[..., ::-1]
    # Marcos sobre o mestre: onde o motor julga que estão os olhos, a boca, o pescoço e as juntas.
    marks = Image.fromarray(master.astype(np.uint8))
    m = ImageDraw.Draw(marks)
    H_, axis = rig['head'], rig['axis']
    m.ellipse([H_['center'][0] - H_['radius'][0], H_['center'][1] - H_['radius'][1], H_['center'][0] + H_['radius'][0], H_['center'][1] + H_['radius'][1]], outline=(0, 90, 255), width=3)
    dots = [H_['pivot'], H_['nose'], rig['hook'], rig['eye']['iris'], *rig['eye']['upper'][::4], *rig['eye']['lower'][::4], *rig['mouth'][::4], *(rig['arms'][0][k] for k in ('elbow', 'rim', 'wrist'))]
    for px, py in dots:
        for qx in (px, 2 * axis - px):
            m.ellipse([qx - 5, py - 5, qx + 5, py + 5], fill=(255, 0, 200))
    for line in rig['strands'].values():
        for q in (lambda v: v, lambda v: 2 * axis - v):
            m.line([(q(px), py) for px, py in line['line']], fill=(0, 230, 255), width=3)
    for i, (label, img) in enumerate((('mestre com marcos', marks), ('motor, em repouso', shot), ('diferença (claro = longe)', Image.fromarray(heat)))):
        img = img.convert('RGBA').resize((600, 600), Image.LANCZOS)
        sheet.paste(img, (i * 600, y + 40), img)
        pen.text((i * 600 + 10, y + 4), label, font=f, fill=(244, 233, 218))
    sheet.save(rest[1], quality=88)

sys.exit(1 if bad else 0)
