"""Builds shapes.json for words.shadow: per picture a 16x16 silhouette mask, the dominant colour bins and a zoom focus point.
Run from anywhere:  python make-shapes.py   (needs Pillow; reads ../../../../public/assets/img and ../../../../../content/words.json)
mask  m : 64 hex chars (16x16 bits, row by row) of the opaque area
bins  b : bitmask of colour bins that cover at least 6 percent of the opaque area (0-11 hue, 12 black, 13 white, 14 grey)
focus f : [x, y] in percent, centre of the most detailed fully opaque cell; lb is the dominant colour bin inside that cell
"""
import colorsys, json, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.normpath(os.path.join(HERE, '../../../../public/assets/img'))
WORDS = os.path.normpath(os.path.join(HERE, '../../../../../content/words.json'))

def colour_bin(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    if v < 0.22: return 12
    if s < 0.16: return 13 if v > 0.82 else 14
    return int(h * 12) % 12

def main():
    words = json.load(open(WORDS, encoding='utf8'))
    out = {}
    for w in words:
        pic = w['pic']
        if pic in out: continue
        p = os.path.join(IMG, pic + '.webp')
        if not os.path.exists(p): continue
        im = Image.open(p).convert('RGBA')
        a16 = im.resize((16, 16), Image.BOX).getchannel('A')
        bits = ''.join('1' if a16.getpixel((x, y)) > 40 else '0' for y in range(16) for x in range(16))
        mask = '%064x' % int(bits, 2)
        im64 = im.resize((64, 64), Image.BOX)
        px = im64.load()
        hist = [0] * 15
        opaque = 0
        for y in range(64):
            for x in range(64):
                r, g, b, a = px[x, y]
                if a > 200:
                    opaque += 1
                    hist[colour_bin(r, g, b)] += 1
        bmask = 0
        for i, c in enumerate(hist):
            if opaque and c / opaque >= 0.06: bmask |= 1 << i
        best = None
        for cy in range(1, 5):          # 6x6 cells of ~10 px, skip the outer ring
            for cx in range(1, 5):
                cell = [px[x, y] for y in range(cy * 10 + 2, cy * 10 + 12) for x in range(cx * 10 + 2, cx * 10 + 12)]
                full = sum(1 for c in cell if c[3] > 230) / len(cell)
                if full < 0.92: continue
                lum = [0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] for c in cell]
                mean = sum(lum) / len(lum)
                var = sum((l - mean) ** 2 for l in lum) / len(lum)
                if best is None or var > best[0]: best = (var, cx, cy, cell)
        if best:
            _, cx, cy, cell = best
            fx, fy = (cx * 10 + 7) / 64 * 100, (cy * 10 + 7) / 64 * 100
            lh = [0] * 15
            for c in cell: lh[colour_bin(c[0], c[1], c[2])] += 1
            lb = lh.index(max(lh))
        else:
            fx, fy, lb = None, None, None
        out[pic] = {'m': mask, 'b': bmask,  'f': [round(fx), round(fy)] if fx is not None else None, 'lb': lb}
    json.dump(out, open(os.path.join(HERE, 'shapes.json'), 'w'), separators=(',', ':'))
    print(len(out), 'pictures;', sum(1 for v in out.values() if v['f']), 'with a zoom focus')

main()
